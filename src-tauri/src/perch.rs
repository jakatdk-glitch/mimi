//! Окна, на которые робот забирается: активное окно — кандидат, а за окном, на заголовке
//! которого он сидит, следим: сдвинули — шлём `perch-moved`, закрыли, свернули или
//! загородили другим окном — `perch-lost` (робот падает).

use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

/// Видимая рамка окна в физических пикселях (без невидимых краёв для растягивания).
#[derive(Clone, Copy, Serialize, PartialEq, Eq)]
pub struct WinRect {
    hwnd: isize,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
}

/// Где сидит робот: окно и точка под его ногами относительно левого верхнего угла окна
/// (проверяем, не загородили ли её).
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PerchSpot {
    hwnd: isize,
    offset_x: i32,
    offset_y: i32,
}

#[derive(Default)]
pub struct Perch(Arc<Mutex<Option<PerchSpot>>>);

pub fn start(app: AppHandle) {
    let state = Arc::new(Mutex::new(None::<PerchSpot>));
    app.manage(Perch(state.clone()));
    thread::Builder::new()
        .name("perch-watch".into())
        .spawn(move || {
            let mut last: Option<WinRect> = None;
            let mut tick = 0u32;
            loop {
                let spot = *state.lock().unwrap();
                let Some(spot) = spot else {
                    last = None;
                    thread::sleep(Duration::from_millis(250));
                    continue;
                };
                // ~60 раз в секунду: робот едет вместе с окном, которое тащат за заголовок
                thread::sleep(Duration::from_millis(16));
                tick = tick.wrapping_add(1);
                let rect = window_rect(spot.hwnd).filter(|r| {
                    // перекрытие другими окнами проверяем пореже: это обход всех окон
                    !tick.is_multiple_of(10) || !covered(spot.hwnd, r.x + spot.offset_x, r.y + spot.offset_y)
                });
                match rect {
                    Some(r) => {
                        if last != Some(r) {
                            last = Some(r);
                            let _ = app.emit_to("main", "perch-moved", r);
                        }
                    }
                    None => {
                        let mut cur = state.lock().unwrap();
                        // за это время робот мог уже пересесть
                        if cur.map(|s| s.hwnd) == Some(spot.hwnd) {
                            *cur = None;
                            last = None;
                            let _ = app.emit_to("main", "perch-lost", ());
                        }
                    }
                }
            }
        })
        .expect("не удалось запустить поток слежения за окнами");
}

#[derive(Clone, Serialize)]
struct Foreground {
    /// рамка окна, если это обычное окно (не рабочий стол, не наше)
    rect: Option<WinRect>,
    /// "code", "video" или "other" — по имени программы
    app: &'static str,
}

/// Следит, на какое окно вы переключились: робот смотрит туда, а рядом с редактором
/// кода охотнее мастерит. Шлёт `foreground` при смене активного окна.
pub fn watch_foreground(app: AppHandle) {
    thread::Builder::new()
        .name("foreground-watch".into())
        .spawn(move || {
            let mut last = 0isize;
            loop {
                thread::sleep(Duration::from_millis(400));
                #[cfg(windows)]
                let hwnd = {
                    use windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
                    // SAFETY: функция без аргументов.
                    unsafe { GetForegroundWindow() as isize }
                };
                #[cfg(not(windows))]
                let hwnd = 0isize;
                if hwnd == last {
                    continue;
                }
                last = hwnd;
                // свои окна (робот, настройки, мячик) не в счёт
                #[cfg(windows)]
                if !perchable(hwnd) {
                    continue;
                }
                let category = crate::system::window_exe(hwnd).map_or("other", |exe| crate::system::app_category(&exe));
                let _ = app.emit_to("main", "foreground", Foreground { rect: window_rect(hwnd), app: category });
            }
        })
        .expect("не удалось запустить поток слежения за активным окном");
}

/// Активное окно, если на него можно забраться (не наше, не рабочий стол, не свёрнуто).
#[tauri::command]
pub fn foreground_window() -> Option<WinRect> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
        // SAFETY: функция без аргументов.
        let hwnd = unsafe { GetForegroundWindow() } as isize;
        if !perchable(hwnd) {
            return None;
        }
        window_rect(hwnd)
    }
    #[cfg(not(windows))]
    None
}

/// Первое окно, на которое робот упадёт из точки (x, y): видимый верхний край
/// ниже этой точки, не загороженный другими окнами.
#[tauri::command]
pub fn surface_below(x: i32, y: i32) -> Option<WinRect> {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{GetTopWindow, GetWindow, GW_HWNDNEXT};
        let mut above: Vec<WinRect> = Vec::new();
        let mut best: Option<WinRect> = None;
        // SAFETY: обход окон по z-порядку сверху вниз, только чтение.
        let mut cur = unsafe { GetTopWindow(std::ptr::null_mut()) };
        while !cur.is_null() {
            if perchable(cur as isize) {
                if let Some(r) = window_rect(cur as isize) {
                    let hit = x >= r.x && x < r.x + r.w && r.y >= y;
                    let top_visible = !above.iter().any(|a| x >= a.x && x < a.x + a.w && r.y + 2 >= a.y && r.y + 2 < a.y + a.h);
                    if hit && top_visible && best.is_none_or(|b| r.y < b.y) {
                        best = Some(r);
                    }
                    above.push(r);
                }
            }
            // SAFETY: см. выше.
            cur = unsafe { GetWindow(cur, GW_HWNDNEXT) };
        }
        best
    }
    #[cfg(not(windows))]
    {
        let _ = (x, y);
        None
    }
}

/// Начать следить за окном, на котором сидит робот (`None` — слез).
#[tauri::command]
pub fn watch_perch(state: tauri::State<'_, Perch>, spot: Option<PerchSpot>) {
    *state.0.lock().unwrap() = spot;
}

#[cfg(windows)]
fn perchable(hwnd: isize) -> bool {
    use windows_sys::Win32::System::Threading::GetCurrentProcessId;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetWindowLongW, GetWindowThreadProcessId, GWL_EXSTYLE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
    };
    if hwnd == 0 {
        return false;
    }
    let h = hwnd as _;
    // SAFETY: только чтение сведений об окне, указатели на локальные буферы.
    unsafe {
        let mut pid = 0u32;
        GetWindowThreadProcessId(h, &mut pid);
        if pid == GetCurrentProcessId() {
            return false;
        }
        // панели инструментов и прозрачные для мыши оверлеи (счётчики FPS и т.п.) — не опора
        if GetWindowLongW(h, GWL_EXSTYLE) as u32 & (WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT) != 0 {
            return false;
        }
        let mut class = [0u16; 64];
        let n = GetClassNameW(h, class.as_mut_ptr(), class.len() as i32) as usize;
        let name = String::from_utf16_lossy(&class[..n.min(class.len())]);
        !matches!(name.as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd")
    }
}

/// Рамка окна, если оно существует, видно и не свёрнуто.
#[cfg(windows)]
fn window_rect(hwnd: isize) -> Option<WinRect> {
    use windows_sys::Win32::Foundation::RECT;
    use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows_sys::Win32::UI::WindowsAndMessaging::{IsIconic, IsWindow, IsWindowVisible};
    let h = hwnd as _;
    // SAFETY: только чтение сведений об окне, указатели на локальные переменные нужного размера.
    unsafe {
        if IsWindow(h) == 0 || IsWindowVisible(h) == 0 || IsIconic(h) != 0 {
            return None;
        }
        // окна на другом виртуальном рабочем столе и «спрятанные» приложения из магазина
        let mut cloaked = 0u32;
        DwmGetWindowAttribute(h, DWMWA_CLOAKED as u32, &mut cloaked as *mut u32 as *mut _, 4);
        if cloaked != 0 {
            return None;
        }
        let mut r: RECT = std::mem::zeroed();
        let size = std::mem::size_of::<RECT>() as u32;
        if DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS as u32, &mut r as *mut RECT as *mut _, size) != 0 {
            return None;
        }
        let (w, hgt) = (r.right - r.left, r.bottom - r.top);
        if w < 200 || hgt < 80 {
            return None;
        }
        Some(WinRect { hwnd, x: r.left, y: r.top, w, h: hgt })
    }
}

/// Загорожена ли точка окна другим окном, которое лежит выше по порядку.
#[cfg(windows)]
fn covered(hwnd: isize, x: i32, y: i32) -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetWindow, GW_HWNDPREV};
    // SAFETY: обход окон по z-порядку, только чтение.
    unsafe {
        let mut cur = GetWindow(hwnd as _, GW_HWNDPREV);
        while !cur.is_null() {
            if perchable(cur as isize) {
                if let Some(r) = window_rect(cur as isize) {
                    if x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h {
                        return true;
                    }
                }
            }
            cur = GetWindow(cur, GW_HWNDPREV);
        }
        false
    }
}

#[cfg(not(windows))]
fn window_rect(_hwnd: isize) -> Option<WinRect> {
    None
}

#[cfg(not(windows))]
fn covered(_hwnd: isize, _x: i32, _y: i32) -> bool {
    false
}
