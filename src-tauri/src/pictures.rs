//! Рисунки и открытки Mimi: сохранить в «Изображения\Mimi» и показать папку; прочитать
//! открытку гостя; сведения о файлах для кормления.

use tauri::{AppHandle, Manager};

/// Записывает файл в «Изображения\Mimi\<name>.<ext>», открывает папку и возвращает путь.
fn save_in_pictures(app: &AppHandle, name: &str, ext: &str, bytes: &[u8]) -> Result<String, String> {
    // имя только из безопасных символов: ни папок, ни расширений извне
    let safe: String = name.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(60).collect();
    if safe.is_empty() {
        return Err("bad name".into());
    }
    let dir = app.path().picture_dir().map_err(|e| e.to_string())?.join("Mimi");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("{safe}.{ext}"));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    // папку не открылось показать — не беда, файл уже сохранён
    let _ = crate::sounds::open_folder(&dir);
    Ok(path.to_string_lossy().into_owned())
}

/// Рисунок Mimi в PNG.
#[tauri::command]
pub async fn save_picture(app: AppHandle, name: String, bytes: Vec<u8>) -> Result<String, String> {
    if !bytes.starts_with(b"\x89PNG") {
        return Err("bad picture".into());
    }
    save_in_pictures(&app, &name, "png", &bytes)
}

/// Открытка Mimi (.mimi): небольшой JSON, который можно отправить другу.
#[tauri::command]
pub async fn save_card(app: AppHandle, name: String, text: String) -> Result<String, String> {
    if text.len() > MAX_CARD {
        return Err("card too big".into());
    }
    save_in_pictures(&app, &name, "mimi", text.as_bytes())
}

const MAX_CARD: usize = 64 * 1024;

/// Прочитать открытку, которую перетащили на Mimi. Читаем только файлы .mimi и только маленькие:
/// всё остальное, что бросают на робота, — «еда», её содержимое не открывается.
#[tauri::command]
pub fn read_card(path: String) -> Result<String, String> {
    let p = std::path::Path::new(&path);
    let is_card = p.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("mimi"));
    if !is_card {
        return Err("not a card".into());
    }
    let meta = std::fs::metadata(p).map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() as usize > MAX_CARD {
        return Err("not a card".into());
    }
    std::fs::read_to_string(p).map_err(|e| e.to_string())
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
