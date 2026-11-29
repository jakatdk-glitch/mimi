//! Простые датчики компьютера для реакций робота: загрузка процессора, заряд батареи,
//! сколько времени не было ввода, идёт ли печать, что открыто на весь экран.
//! Раз в 5 секунд шлёт во фронтенд событие `system-stats`. Ничего не записывает и не
//! отправляет наружу; какие клавиши нажимаются, не читает.

use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

const INTERVAL: Duration = Duration::from_secs(5);

#[derive(Clone, Serialize)]
struct SystemStats {
    /// 0..1, средняя загрузка всех ядер за последний интервал
    cpu: f32,
    /// процент заряда, если есть батарея
    battery: Option<u8>,
    charging: bool,
    /// сколько секунд не было ни клавиатуры, ни мыши
    idle: u32,
}

#[derive(Clone, Copy, Serialize, PartialEq)]
struct Fullscreen {
    full: bool,
    /// похоже на видео (браузер или плеер), а не на игру
    video: bool,
}

/// Программы, в которых «на весь экран» — это, скорее всего, видео.
const VIDEO_APPS: &[&str] = &[
    "chrome.exe", "msedge.exe", "firefox.exe", "opera.exe", "browser.exe", "brave.exe", "vivaldi.exe",
    "vlc.exe", "mpc-hc.exe", "mpc-hc64.exe", "mpc-be.exe", "mpc-be64.exe", "potplayermini.exe",
    "potplayermini64.exe", "mpv.exe", "wmplayer.exe", "video.ui.exe", "microsoft.media.player.exe",
    "kmplayer.exe", "gom.exe", "netflix.exe", "telegram.exe",
];

/// Следит, открыто ли что-то на весь экран (игра, видео). Шлёт `fullscreen` только при изменении.
pub fn watch_fullscreen(app: AppHandle) {
    thread::Builder::new()
        .name("fullscreen-watch".into())
        .spawn(move || {
            let mut last = Fullscreen { full: false, video: false };
            loop {
                thread::sleep(Duration::from_millis(1500));
                let full = foreground_fullscreen();
                let now = Fullscreen { full, video: full && foreground_is_video() };
                if now != last {
                    last = now;
                    let _ = app.emit("fullscreen", now);
                }
            }
        })
        .expect("не удалось запустить поток слежения за полноэкранными окнами");
}

/// Печатает ли человек прямо сейчас. Клавиши не читаем: ввод был (время последнего ввода
/// сдвинулось), а курсор стоит и кнопки мыши не нажаты — значит, клавиатура. Шлёт `typing`
/// при изменении. Прокрутка колёсиком тоже похожа на печать — для робота это не страшно.
pub fn watch_typing(app: AppHandle) {
    const TICK: Duration = Duration::from_millis(200);
    // окно наблюдения 3 с; печать — если клавиатура была хотя бы в 6 тиках из 15
    const WINDOW: usize = 15;
    const NEEDED: usize = 6;
    thread::Builder::new()
        .name("typing-watch".into())
        .spawn(move || {
            let mut ticks = [false; WINDOW];
            let mut i = 0;
            let mut prev = input_snapshot();
            let mut typing = false;
            loop {
                thread::sleep(TICK);
                let now = input_snapshot();
                ticks[i] = matches!((prev, now), (Some(a), Some(b)) if b.0 != a.0 && b.1 == a.1 && !b.2);
                i = (i + 1) % WINDOW;
                prev = now;
                let now_typing = ticks.iter().filter(|t| **t).count() >= NEEDED;
                if now_typing != typing {
                    typing = now_typing;
                    let _ = app.emit("typing", typing);
                }
            }
        })
        .expect("не удалось запустить поток слежения за печатью");
}

/// (время последнего ввода, позиция курсора, нажата ли кнопка мыши)
#[cfg(windows)]
fn input_snapshot() -> Option<(u32, (i32, i32), bool)> {
    use windows_sys::Win32::Foundation::POINT;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, GetLastInputInfo, LASTINPUTINFO, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos;
    // SAFETY: функции заполняют локальные структуры; кнопки мыши — простые вызовы без указателей.
    unsafe {
        let mut info = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        if GetLastInputInfo(&mut info) == 0 {
            return None;
        }
        let mut p = POINT { x: 0, y: 0 };
        GetCursorPos(&mut p);
        let pressed = |vk: u16| (GetAsyncKeyState(vk as i32) as u16 & 0x8000) != 0;
        let button = pressed(VK_LBUTTON) || pressed(VK_RBUTTON) || pressed(VK_MBUTTON);
        Some((info.dwTime, (p.x, p.y), button))
    }
}

#[cfg(not(windows))]
fn input_snapshot() -> Option<(u32, (i32, i32), bool)> {
    None
}

/// Сколько секунд не было ввода (клавиатура или мышь).
#[cfg(windows)]
fn idle_seconds() -> u32 {
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    // SAFETY: функция заполняет локальную структуру.
    unsafe {
        let mut info = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        if GetLastInputInfo(&mut info) == 0 {
            return 0;
        }
        GetTickCount().wrapping_sub(info.dwTime) / 1000
    }
}

#[cfg(not(windows))]
fn idle_seconds() -> u32 {
    0
}

/// Программы, в которых пишут код: рядом с ними робот достаёт инструменты.
const CODE_APPS: &[&str] = &[
    "code.exe", "cursor.exe", "windsurf.exe", "zed.exe", "devenv.exe", "rider64.exe", "idea64.exe",
    "pycharm64.exe", "webstorm64.exe", "clion64.exe", "goland64.exe", "phpstorm64.exe", "rustrover64.exe",
    "studio64.exe", "sublime_text.exe", "notepad++.exe", "windowsterminal.exe", "wt.exe",
];

/// Чем занято активное окно — по имени программы, ничего больше о ней не узнаём.
pub(crate) fn app_category(exe: &str) -> &'static str {
    if CODE_APPS.contains(&exe) {
        "code"
    } else if VIDEO_APPS.contains(&exe) {
        "video"
    } else {
        "other"
    }
}

/// Имя программы окна (например, "code.exe"), в нижнем регистре.
#[cfg(windows)]
pub(crate) fn window_exe(hwnd: isize) -> Option<String> {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;
    if hwnd == 0 {
        return None;
    }
    // SAFETY: открываем процесс только на чтение имени, буфер локальный, дескриптор закрываем.
    unsafe {
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd as _, &mut pid);
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return None;
        }
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(process, 0, buf.as_mut_ptr(), &mut len);
        CloseHandle(process);
        if ok == 0 {
            return None;
        }
        let path = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
        path.rsplit('\\').next().map(str::to_string)
    }
}

#[cfg(not(windows))]
pub(crate) fn window_exe(_hwnd: isize) -> Option<String> {
    None
}

/// Активное окно принадлежит браузеру или видеоплееру (по имени программы).
fn foreground_is_video() -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
        // SAFETY: функция без аргументов.
        let hwnd = unsafe { GetForegroundWindow() } as isize;
        window_exe(hwnd).is_some_and(|exe| app_category(&exe) == "video")
    }
    #[cfg(not(windows))]
    false
}

#[cfg(windows)]
fn foreground_fullscreen() -> bool {
    use windows_sys::Win32::Foundation::RECT;
    use windows_sys::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
    use windows_sys::Win32::System::Threading::GetCurrentProcessId;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetDesktopWindow, GetForegroundWindow, GetShellWindow, GetWindowRect, GetWindowThreadProcessId,
    };
    // SAFETY: только чтение сведений об окнах через WinAPI, указатели на локальные буферы.
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() || hwnd == GetDesktopWindow() || hwnd == GetShellWindow() {
            return false;
        }
        // свои окна (робот, настройки) не считаем
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == GetCurrentProcessId() {
            return false;
        }
        // затемнение «Ножниц» и других программ для снимков — не игра
        if window_exe(hwnd as isize).is_some_and(|e| crate::outside::is_snip(&e)) {
            return false;
        }
        // рабочий стол Windows
        let mut class = [0u16; 64];
        let n = GetClassNameW(hwnd, class.as_mut_ptr(), class.len() as i32) as usize;
        let name = String::from_utf16_lossy(&class[..n.min(class.len())]);
        if name == "Progman" || name == "WorkerW" {
            return false;
        }
        let mut r: RECT = std::mem::zeroed();
        if GetWindowRect(hwnd, &mut r) == 0 {
            return false;
        }
        let mon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        let mut info: MONITORINFO = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
        if GetMonitorInfoW(mon, &mut info) == 0 {
            return false;
        }
        let m = info.rcMonitor;
        r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom
    }
}

#[cfg(not(windows))]
fn foreground_fullscreen() -> bool {
    false
}

pub fn start(app: AppHandle) {
    thread::Builder::new()
        .name("system-stats".into())
        .spawn(move || {
            let mut prev = cpu_times();
            loop {
                thread::sleep(INTERVAL);
                let now = cpu_times();
                let cpu = match (prev, now) {
                    (Some((i0, t0)), Some((i1, t1))) if t1 > t0 => {
                        1.0 - (i1.saturating_sub(i0)) as f32 / (t1 - t0) as f32
                    }
                    _ => 0.0,
                };
                prev = now;
                let (battery, charging) = battery();
                let stats = SystemStats { cpu: cpu.clamp(0.0, 1.0), battery, charging, idle: idle_seconds() };
                let _ = app.emit("system-stats", stats);
            }
        })
        .expect("не удалось запустить поток датчиков");
}

/// (простой, всего) в единицах по 100 нс
#[cfg(windows)]
fn cpu_times() -> Option<(u64, u64)> {
    use windows_sys::Win32::Foundation::FILETIME;
    use windows_sys::Win32::System::Threading::GetSystemTimes;
    let zero = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
    let (mut idle, mut kernel, mut user) = (zero, zero, zero);
    // SAFETY: передаём указатели на локальные структуры, которые функция заполняет.
    let ok = unsafe { GetSystemTimes(&mut idle, &mut kernel, &mut user) };
    if ok == 0 {
        return None;
    }
    let v = |f: FILETIME| ((f.dwHighDateTime as u64) << 32) | f.dwLowDateTime as u64;
    // время ядра уже включает простой
    Some((v(idle), v(kernel) + v(user)))
}

#[cfg(not(windows))]
fn cpu_times() -> Option<(u64, u64)> {
    None
}

#[cfg(windows)]
fn battery() -> (Option<u8>, bool) {
    use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    // SAFETY: структура состоит только из чисел, нулевое значение корректно.
    let mut st: SYSTEM_POWER_STATUS = unsafe { std::mem::zeroed() };
    // SAFETY: передаём указатель на локальную структуру.
    if unsafe { GetSystemPowerStatus(&mut st) } == 0 {
        return (None, false);
    }
    // 128 — батареи нет, 255 — заряд неизвестен
    let no_battery = st.BatteryFlag & 128 != 0 || st.BatteryLifePercent == 255;
    let charging = st.ACLineStatus == 1;
    (if no_battery { None } else { Some(st.BatteryLifePercent) }, charging)
}

#[cfg(not(windows))]
fn battery() -> (Option<u8>, bool) {
    (None, false)
}
