//! Простые датчики компьютера для реакций робота: загрузка процессора и заряд батареи.
//! Раз в 5 секунд шлёт во фронтенд событие `system-stats`. Ничего не записывает и не
//! отправляет наружу.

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
}

/// Следит, открыто ли что-то на весь экран (игра, видео). Шлёт `fullscreen` только при изменении.
pub fn watch_fullscreen(app: AppHandle) {
    thread::Builder::new()
        .name("fullscreen-watch".into())
        .spawn(move || {
            let mut last = false;
            loop {
                thread::sleep(Duration::from_millis(1500));
                let now = foreground_fullscreen();
                if now != last {
                    last = now;
                    let _ = app.emit("fullscreen", now);
                }
            }
        })
        .expect("не удалось запустить поток слежения за полноэкранными окнами");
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
                let _ = app.emit("system-stats", SystemStats { cpu: cpu.clamp(0.0, 1.0), battery, charging });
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
