//! Сигналы снаружи: что происходит в мире за экраном.
//!
//! Перемены: подключили флешку, экранов стало больше, пропал интернет, очистили корзину,
//! делают снимок экрана. Только сам факт — ни файлов, ни адресов, ни картинок.
//!
//! Созвон: микрофон или камера заняты какой-то программой. Узнаём это из того же списка
//! Windows, по которому в трее загорается значок микрофона (CapabilityAccessManager). Звук
//! и изображение не получаем, из списка берём только, какая программа держит устройство.

use std::collections::HashSet;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Clone, Default, Serialize, PartialEq)]
pub struct Call {
    active: bool,
    /// какие программы держат микрофон или камеру (имена файлов или пакетов)
    apps: Vec<String>,
}

static CALL: Mutex<Option<Call>> = Mutex::new(None);

/// Текущее состояние: окно робота спрашивает при запуске, настройки — чтобы показать, кто занял микрофон.
#[tauri::command]
pub fn call_state() -> Call {
    CALL.lock().ok().and_then(|c| c.clone()).unwrap_or_default()
}

/// Раз в 2 секунды смотрит, заняты ли микрофон или камера. Шлёт `call` при изменении.
pub fn watch_call(app: AppHandle) {
    thread::Builder::new()
        .name("call-watch".into())
        .spawn(move || {
            let mut stale = HashSet::new();
            loop {
                let apps = devices_in_use(&mut stale);
                let now = Call { active: !apps.is_empty(), apps };
                let changed = CALL.lock().map(|mut c| {
                    let changed = c.as_ref() != Some(&now);
                    *c = Some(now.clone());
                    changed
                });
                if changed.unwrap_or(false) {
                    let _ = app.emit("call", now);
                }
                thread::sleep(Duration::from_secs(2));
            }
        })
        .expect("не удалось запустить поток слежения за микрофоном");
}

/// Кто держит устройство: обычная программа (полный путь) или приложение из Store (имя пакета).
#[derive(Clone, PartialEq, Eq, Hash)]
enum Holder {
    Path(String),
    Package(String),
}

impl Holder {
    fn label(&self) -> String {
        match self {
            Holder::Path(p) => p.rsplit('\\').next().unwrap_or(p).to_string(),
            // «Microsoft.WindowsCamera_8wekyb3d8bbwe» → «Microsoft.WindowsCamera»
            Holder::Package(p) => p.split('_').next().unwrap_or(p).to_string(),
        }
    }
}

/// Запись «начал пользоваться в start и ещё не закончил».
#[derive(Clone, PartialEq, Eq, Hash)]
struct Use {
    holder: Holder,
    start: u64,
}

/// Программы, которые сейчас держат микрофон или камеру. `stale` — записи, которые Windows
/// не закрыла (программа упала или закрылась посреди записи): их больше не проверяем.
#[cfg(windows)]
fn devices_in_use(stale: &mut HashSet<Use>) -> Vec<String> {
    let mut open: Vec<Use> = ["microphone", "webcam"]
        .iter()
        .flat_map(|d| reg::open_uses(d))
        .filter(|u| !stale.contains(u))
        .collect();
    if open.is_empty() {
        return Vec::new();
    }
    let me = std::env::current_exe().ok().map(|p| p.to_string_lossy().to_lowercase());
    open.retain(|u| !matches!(&u.holder, Holder::Path(p) if Some(p) == me.as_ref()));
    let alive = procs::alive(&open);
    let mut apps: Vec<String> = Vec::new();
    for u in open {
        if alive.contains(&u) {
            let label = u.holder.label();
            if !apps.contains(&label) {
                apps.push(label);
            }
        } else {
            stale.insert(u);
        }
    }
    apps.sort();
    apps
}

#[cfg(not(windows))]
fn devices_in_use(_stale: &mut HashSet<Use>) -> Vec<String> {
    Vec::new()
}

#[cfg(windows)]
mod reg {
    use super::{Holder, Use};
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegEnumKeyExW, RegGetValueW, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, KEY_READ, RRF_RT_REG_QWORD,
    };

    const STORE: &str = r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore";

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    struct Key(HKEY);

    impl Key {
        fn open(parent: HKEY, path: &str) -> Option<Key> {
            let mut h: HKEY = std::ptr::null_mut();
            // SAFETY: путь — строка с нулём на конце, дескриптор закрывается в Drop.
            let err = unsafe { RegOpenKeyExW(parent, wide(path).as_ptr(), 0, KEY_READ, &mut h) };
            (err == 0).then_some(Key(h))
        }

        fn subkeys(&self) -> Vec<String> {
            let mut out = Vec::new();
            let mut buf = [0u16; 512];
            for i in 0.. {
                let mut len = buf.len() as u32;
                // SAFETY: буфер локальный, его длина передаётся вместе с ним.
                let err = unsafe {
                    RegEnumKeyExW(
                        self.0,
                        i,
                        buf.as_mut_ptr(),
                        &mut len,
                        std::ptr::null(),
                        std::ptr::null_mut(),
                        std::ptr::null_mut(),
                        std::ptr::null_mut(),
                    )
                };
                if err != 0 {
                    break;
                }
                out.push(String::from_utf16_lossy(&buf[..len as usize]));
            }
            out
        }

        fn qword(&self, sub: &str, value: &str) -> Option<u64> {
            let mut v = 0u64;
            let mut size = std::mem::size_of::<u64>() as u32;
            // SAFETY: строки с нулём на конце, данные пишутся в локальное u64 нужного размера.
            let err = unsafe {
                RegGetValueW(
                    self.0,
                    wide(sub).as_ptr(),
                    wide(value).as_ptr(),
                    RRF_RT_REG_QWORD,
                    std::ptr::null_mut(),
                    &mut v as *mut u64 as *mut _,
                    &mut size,
                )
            };
            (err == 0).then_some(v)
        }

        /// Начал пользоваться устройством и не закончил: LastUsedTimeStop = 0.
        fn open_use(&self, sub: &str, holder: Holder) -> Option<Use> {
            let start = self.qword(sub, "LastUsedTimeStart")?;
            let stop = self.qword(sub, "LastUsedTimeStop")?;
            (start != 0 && stop == 0).then_some(Use { holder, start })
        }
    }

    impl Drop for Key {
        fn drop(&mut self) {
            // SAFETY: дескриптор получен от RegOpenKeyExW и закрывается один раз.
            unsafe { RegCloseKey(self.0) };
        }
    }

    pub(super) fn open_uses(device: &str) -> Vec<Use> {
        let Some(root) = Key::open(HKEY_CURRENT_USER, &format!(r"{STORE}\{device}")) else {
            return Vec::new();
        };
        let mut out = Vec::new();
        for name in root.subkeys() {
            if name == "NonPackaged" {
                let Some(np) = Key::open(root.0, &name) else { continue };
                for exe in np.subkeys() {
                    // «C:#Program Files#Zoom#bin#Zoom.exe» — путь, где «\» заменены на «#»
                    let path = exe.replace('#', "\\").to_lowercase();
                    out.extend(np.open_use(&exe, Holder::Path(path)));
                }
            } else {
                out.extend(root.open_use(&name, Holder::Package(name.to_lowercase())));
            }
        }
        out
    }
}

#[cfg(windows)]
mod procs {
    use super::{Holder, Use};
    use std::collections::HashSet;
    use windows_sys::Win32::Foundation::{CloseHandle, FILETIME, HANDLE, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::Storage::Packaging::Appx::GetPackageFamilyName;
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows_sys::Win32::System::Threading::{
        GetProcessTimes, OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };

    /// Небольшой запас на случай, если Windows записала время начала чуть раньше запуска процесса.
    const SLACK: u64 = 10_000_000; // 1 с в единицах по 100 нс

    struct Process(HANDLE);

    impl Process {
        fn open(pid: u32) -> Option<Process> {
            // SAFETY: открываем процесс только на чтение сведений, дескриптор закрывается в Drop.
            let h = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
            (!h.is_null()).then_some(Process(h))
        }

        fn path(&self) -> Option<String> {
            let mut buf = [0u16; 1024];
            let mut len = buf.len() as u32;
            // SAFETY: буфер локальный, длина передаётся вместе с ним.
            let ok = unsafe { QueryFullProcessImageNameW(self.0, 0, buf.as_mut_ptr(), &mut len) };
            (ok != 0).then(|| String::from_utf16_lossy(&buf[..len as usize]).to_lowercase())
        }

        fn package(&self) -> Option<String> {
            let mut buf = [0u16; 256];
            let mut len = buf.len() as u32;
            // SAFETY: буфер локальный, длина передаётся вместе с ним; у обычных программ пакета нет.
            let err = unsafe { GetPackageFamilyName(self.0, &mut len, buf.as_mut_ptr()) };
            (err == 0).then(|| String::from_utf16_lossy(&buf[..(len as usize).saturating_sub(1)]).to_lowercase())
        }

        fn created(&self) -> Option<u64> {
            let zero = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
            let (mut c, mut e, mut k, mut u) = (zero, zero, zero, zero);
            // SAFETY: передаём указатели на локальные структуры.
            let ok = unsafe { GetProcessTimes(self.0, &mut c, &mut e, &mut k, &mut u) };
            (ok != 0).then(|| ((c.dwHighDateTime as u64) << 32) | c.dwLowDateTime as u64)
        }
    }

    impl Drop for Process {
        fn drop(&mut self) {
            // SAFETY: дескриптор получен от OpenProcess и закрывается один раз.
            unsafe { CloseHandle(self.0) };
        }
    }

    /// Какие записи живые: программа запущена и запущена раньше, чем начала запись.
    /// Если процесс перезапустили, старая незакрытая запись к нему уже не относится.
    pub(super) fn alive(uses: &[Use]) -> HashSet<Use> {
        let mut out = HashSet::new();
        let names: HashSet<String> = uses
            .iter()
            .filter_map(|u| match &u.holder {
                Holder::Path(p) => p.rsplit('\\').next().map(str::to_string),
                Holder::Package(_) => None,
            })
            .collect();
        let packaged = uses.iter().any(|u| matches!(u.holder, Holder::Package(_)));
        // SAFETY: снимок процессов закрывается в конце; структура заполняется функциями WinAPI.
        unsafe {
            let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if snap == INVALID_HANDLE_VALUE {
                return out;
            }
            let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
            let mut more = Process32FirstW(snap, &mut e) != 0;
            while more {
                let len = e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len());
                let exe = String::from_utf16_lossy(&e.szExeFile[..len]).to_lowercase();
                // путь и пакет спрашиваем только у тех, кто может подойти
                if names.contains(&exe) || packaged {
                    if let Some(p) = Process::open(e.th32ProcessID) {
                        let created = p.created().unwrap_or(u64::MAX);
                        let path = names.contains(&exe).then(|| p.path()).flatten();
                        let package = if packaged { p.package() } else { None };
                        for u in uses {
                            let same = match &u.holder {
                                Holder::Path(want) => path.as_ref() == Some(want),
                                Holder::Package(want) => package.as_ref() == Some(want),
                            };
                            if same && created <= u.start + SLACK {
                                out.insert(u.clone());
                            }
                        }
                    }
                }
                more = Process32NextW(snap, &mut e) != 0;
            }
            CloseHandle(snap);
        }
        out
    }
}

/// Программы для снимков экрана: их затемнение на весь экран — не игра, прятаться не надо.
const SNIP_APPS: &[&str] = &[
    "screenclippinghost.exe", "snippingtool.exe", "sharex.exe", "lightshot.exe", "greenshot.exe", "flameshot.exe",
];

pub(crate) fn is_snip(exe: &str) -> bool {
    SNIP_APPS.contains(&exe)
}

#[derive(Clone, Serialize)]
struct Signal {
    /// usbIn, usbOut — подключили или вынули диск (флешку); monitorIn, monitorOut — экранов
    /// стало больше или меньше; offline, online — пропал или вернулся интернет;
    /// binAdded, binEmptied — что-то ушло в корзину или её очистили; snip, snipDone — начали и
    /// закончили снимок экрана
    kind: &'static str,
}

/// Следит за переменами снаружи и шлёт `outside`. Первое измерение — точка отсчёта, без событий.
pub fn watch_signals(app: AppHandle) {
    thread::Builder::new()
        .name("outside-watch".into())
        .spawn(move || {
            let emit = |kind: &'static str| {
                let _ = app.emit("outside", Signal { kind });
            };
            let mut tick = 0u64;
            let mut drives = signals::Drives::default();
            let mut monitors = signals::monitors();
            let mut net = signals::Net::default();
            let mut bin = signals::bin_items();
            let mut snipping = false;
            loop {
                thread::sleep(Duration::from_millis(500));
                tick += 1;
                // затемнение «Ножниц» закрывает и робота, поэтому позирует он, когда снимок готов
                let snip = signals::foreground_is_snip();
                if snip != snipping {
                    emit(if snip { "snip" } else { "snipDone" });
                }
                snipping = snip;
                if tick % 2 == 0 {
                    for kind in drives.changes() {
                        emit(kind);
                    }
                    let m = signals::monitors();
                    if m != monitors {
                        emit(if m > monitors { "monitorIn" } else { "monitorOut" });
                        monitors = m;
                    }
                }
                if tick % 4 == 0 {
                    if let Some(kind) = net.change() {
                        emit(kind);
                    }
                }
                if tick % 12 == 0 {
                    let now = signals::bin_items();
                    if let (Some(a), Some(b)) = (bin, now) {
                        if b > a {
                            emit("binAdded");
                        } else if a > 0 && b == 0 {
                            emit("binEmptied");
                        }
                    }
                    bin = now.or(bin);
                }
            }
        })
        .expect("не удалось запустить поток сигналов снаружи");
}

#[cfg(windows)]
mod signals {
    use windows_sys::Win32::Storage::FileSystem::{GetDriveTypeW, GetLogicalDrives};
    use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
    use windows_sys::Win32::UI::Shell::{SHQueryRecycleBinW, SHQUERYRBINFO};
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetSystemMetrics, SM_CMONITORS};

    const DRIVE_REMOVABLE: u32 = 2;
    const DRIVE_FIXED: u32 = 3;

    /// Буквы дисков. Флешки — съёмные, внешние диски часто числятся «несъёмными».
    #[derive(Default)]
    pub struct Drives {
        raw: Option<u32>,
        ours: u32,
    }

    impl Drives {
        pub fn changes(&mut self) -> Vec<&'static str> {
            // SAFETY: функция без аргументов.
            let now = unsafe { GetLogicalDrives() };
            let Some(prev) = self.raw.replace(now) else {
                self.ours = (0..26).filter(|&i| now & (1 << i) != 0 && Self::counts(i)).fold(0, |m, i| m | (1 << i));
                return Vec::new();
            };
            let mut out = Vec::new();
            for i in 0..26u32 {
                let bit = 1 << i;
                if now & bit != 0 && prev & bit == 0 && Self::counts(i) {
                    self.ours |= bit;
                    out.push("usbIn");
                } else if now & bit == 0 && self.ours & bit != 0 {
                    self.ours &= !bit;
                    out.push("usbOut");
                }
            }
            out
        }

        fn counts(i: u32) -> bool {
            let root: Vec<u16> = format!("{}:\\", (b'A' + i as u8) as char).encode_utf16().chain(std::iter::once(0)).collect();
            // SAFETY: строка с нулём на конце.
            let t = unsafe { GetDriveTypeW(root.as_ptr()) };
            t == DRIVE_REMOVABLE || t == DRIVE_FIXED
        }
    }

    pub fn monitors() -> i32 {
        // SAFETY: простой вызов WinAPI.
        unsafe { GetSystemMetrics(SM_CMONITORS) }
    }

    /// NL_NETWORK_CONNECTIVITY_HINT: уровень, стоимость и три флага BOOLEAN.
    #[repr(C)]
    #[derive(Default)]
    struct Hint {
        level: i32,
        cost: i32,
        approaching: u8,
        over: u8,
        roaming: u8,
    }
    const LEVEL_INTERNET: i32 = 3;
    const LEVEL_CONSTRAINED: i32 = 4;

    type HintFn = unsafe extern "system" fn(*mut Hint) -> u32;

    /// Есть ли интернет — по оценке самой Windows (тот же значок сети в трее). Перемену
    /// принимаем, только если она держится три проверки подряд, чтобы не дёргаться от помех.
    #[derive(Default)]
    pub struct Net {
        func: Option<Option<HintFn>>,
        online: Option<bool>,
        streak: u8,
    }

    impl Net {
        pub fn change(&mut self) -> Option<&'static str> {
            let f = (*self.func.get_or_insert_with(load_hint))?;
            let mut h = Hint::default();
            // SAFETY: функция из iphlpapi.dll заполняет локальную структуру нужного вида.
            if unsafe { f(&mut h) } != 0 {
                return None;
            }
            let now = h.level == LEVEL_INTERNET || h.level == LEVEL_CONSTRAINED;
            let Some(was) = self.online else {
                self.online = Some(now);
                return None;
            };
            if now == was {
                self.streak = 0;
                return None;
            }
            self.streak += 1;
            if self.streak < 3 {
                return None;
            }
            self.streak = 0;
            self.online = Some(now);
            Some(if now { "online" } else { "offline" })
        }
    }

    /// GetNetworkConnectivityHint есть только с Windows 10 2004: ищем её на ходу,
    /// чтобы на старой системе приложение всё равно запускалось.
    fn load_hint() -> Option<HintFn> {
        let lib: Vec<u16> = "iphlpapi.dll".encode_utf16().chain(std::iter::once(0)).collect();
        // SAFETY: системная библиотека; указатель на функцию приводится к её настоящей сигнатуре.
        unsafe {
            let m = LoadLibraryW(lib.as_ptr());
            if m.is_null() {
                return None;
            }
            let p = GetProcAddress(m, c"GetNetworkConnectivityHint".as_ptr() as *const u8)?;
            Some(std::mem::transmute::<unsafe extern "system" fn() -> isize, HintFn>(p))
        }
    }

    /// Сколько всего в корзине на всех дисках.
    pub fn bin_items() -> Option<i64> {
        let mut info = SHQUERYRBINFO { cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32, i64Size: 0, i64NumItems: 0 };
        // SAFETY: null — все диски; структура локальная, её размер записан в cbSize.
        let hr = unsafe { SHQueryRecycleBinW(std::ptr::null(), &mut info) };
        (hr >= 0).then_some(info.i64NumItems)
    }

    pub fn foreground_is_snip() -> bool {
        // SAFETY: функция без аргументов.
        let hwnd = unsafe { GetForegroundWindow() } as isize;
        crate::system::window_exe(hwnd).is_some_and(|e| super::is_snip(&e))
    }
}

#[cfg(not(windows))]
mod signals {
    #[derive(Default)]
    pub struct Drives;
    impl Drives {
        pub fn changes(&mut self) -> Vec<&'static str> {
            Vec::new()
        }
    }
    pub fn monitors() -> i32 {
        1
    }
    #[derive(Default)]
    pub struct Net;
    impl Net {
        pub fn change(&mut self) -> Option<&'static str> {
            None
        }
    }
    pub fn bin_items() -> Option<i64> {
        None
    }
    pub fn foreground_is_snip() -> bool {
        false
    }
}
