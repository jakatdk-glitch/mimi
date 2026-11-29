//! Записанные звуки: файлы в папке «sounds» в данных приложения (%APPDATA%\dev.mimi.desktop\sounds).
//! Имя файла — имя звука (например, happy.ogg, greeting.wav, bang-2.mp3); если записи нет,
//! фронтенд синтезирует звук сам.

use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

const AUDIO: &[&str] = &["ogg", "wav", "mp3", "m4a", "flac", "webm"];

fn dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().app_data_dir().map_err(|e| e.to_string())?.join("sounds");
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

/// Имена звуковых файлов в папке.
#[tauri::command]
pub fn list_sounds(app: AppHandle) -> Result<Vec<String>, String> {
    let d = dir(&app)?;
    let mut out = Vec::new();
    for entry in std::fs::read_dir(d).map_err(|e| e.to_string())?.flatten() {
        let path = entry.path();
        let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
        if path.is_file() && AUDIO.contains(&ext.as_str()) {
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                out.push(name.to_string());
            }
        }
    }
    Ok(out)
}

/// Содержимое звукового файла (только из папки звуков).
#[tauri::command]
pub fn read_sound(app: AppHandle, name: String) -> Result<tauri::ipc::Response, String> {
    // только имя файла, без путей: ничего за пределами папки звуков не читаем
    if name.contains(['/', '\\']) || name.contains("..") {
        return Err("bad name".into());
    }
    let bytes = std::fs::read(dir(&app)?.join(name)).map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Открыть папку звуков в Проводнике; рядом положить список имён, которые понимает Mimi.
#[tauri::command]
pub fn open_sounds_folder(app: AppHandle, names: Vec<String>, help: String) -> Result<(), String> {
    let d = dir(&app)?;
    let mut text = help;
    text.push_str("\r\n\r\n");
    text.push_str(&names.join("\r\n"));
    text.push_str("\r\n");
    std::fs::write(d.join("sounds.txt"), text).map_err(|e| e.to_string())?;
    open_folder(&d)
}

/// Открыть папку в Проводнике так же, как двойным щелчком. Запуск explorer.exe с путём
/// в аргументах здесь ненадёжен: Проводник отвечает «Расположение недоступно».
#[cfg(windows)]
pub(crate) fn open_folder(path: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::UI::Shell::ShellExecuteW;
    use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let wide = |s: &std::ffi::OsStr| s.encode_wide().chain(Some(0)).collect::<Vec<u16>>();
    let verb = wide("open".as_ref());
    let file = wide(path.as_os_str());
    // SAFETY: строки оканчиваются нулём и живут до конца вызова.
    let result = unsafe {
        ShellExecuteW(std::ptr::null_mut(), verb.as_ptr(), file.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL)
    };
    // по документации успех — значение больше 32
    if result as isize > 32 {
        Ok(())
    } else {
        Err(format!("ShellExecute: {}", result as isize))
    }
}

#[cfg(not(windows))]
pub(crate) fn open_folder(_path: &Path) -> Result<(), String> {
    Err("only Windows".into())
}
