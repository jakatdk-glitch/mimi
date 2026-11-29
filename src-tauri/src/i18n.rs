//! Язык меню трея и системных окон: русский или английский.
//! При запуске — по языку Windows, потом фронтенд сообщает выбор из настроек.

use std::sync::atomic::{AtomicBool, Ordering};

use tauri::AppHandle;

static ENGLISH: AtomicBool = AtomicBool::new(false);

pub fn english() -> bool {
    ENGLISH.load(Ordering::Relaxed)
}

/// Строка на текущем языке.
pub fn tr(ru: &'static str, en: &'static str) -> &'static str {
    if ENGLISH.load(Ordering::Relaxed) {
        en
    } else {
        ru
    }
}

/// Язык по умолчанию — как у Windows: русский только для русской системы.
pub fn init() {
    ENGLISH.store(!system_is_russian(), Ordering::Relaxed);
}

#[cfg(windows)]
fn system_is_russian() -> bool {
    use windows_sys::Win32::Globalization::GetUserDefaultUILanguage;
    // SAFETY: функция без аргументов.
    let lang = unsafe { GetUserDefaultUILanguage() };
    // младшие 10 бит — основной язык, 0x19 — русский
    lang & 0x3ff == 0x19
}

#[cfg(not(windows))]
fn system_is_russian() -> bool {
    false
}

/// Фронтенд сообщает язык из настроек ("ru" или "en"): перевести трей.
#[tauri::command]
pub fn set_language(app: AppHandle, lang: String) {
    ENGLISH.store(lang == "en", Ordering::Relaxed);
    crate::tray::relabel(&app);
}
