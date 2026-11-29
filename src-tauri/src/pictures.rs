//! Рисунки Mimi: сохранить PNG в «Изображения\Mimi» и показать папку. И сведения о файлах для кормления.

use tauri::{AppHandle, Manager};

/// Записывает присланный PNG в «Изображения\Mimi\<name>.png», открывает папку и возвращает путь.
#[tauri::command]
pub async fn save_picture(app: AppHandle, name: String, bytes: Vec<u8>) -> Result<String, String> {
    // имя только из безопасных символов: ни папок, ни расширений извне
    let safe: String = name.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(60).collect();
    if safe.is_empty() || !bytes.starts_with(b"\x89PNG") {
        return Err("bad picture".into());
    }
    let dir = app.path().picture_dir().map_err(|e| e.to_string())?.join("Mimi");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("{safe}.png"));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    // папку не открылось показать — не беда, файл уже сохранён
    let _ = crate::sounds::open_folder(&dir);
    Ok(path.to_string_lossy().into_owned())
}

#[derive(serde::Serialize)]
pub struct FileInfo {
    size: u64,
    dir: bool,
}

/// Размер и «папка ли» для файлов, которые перетащили на Mimi («распробовать»).
/// Содержимое не читается — только сведения файловой системы.
#[tauri::command]
pub fn file_info(paths: Vec<String>) -> Vec<FileInfo> {
    paths
        .iter()
        .take(50)
        .map(|p| match std::fs::metadata(p) {
            Ok(m) => FileInfo { size: m.len(), dir: m.is_dir() },
            Err(_) => FileInfo { size: 0, dir: false },
        })
        .collect()
}
