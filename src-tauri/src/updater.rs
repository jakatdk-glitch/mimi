//! Автообновление: новые версии лежат в GitHub Releases (публичный репозиторий mimi-releases).
//! Проверяем тихо через полминуты после запуска и потом раз в 6 часов; нашли — меняем пункт
//! в трее и сообщаем окну настроек. Ставим только когда пользователь согласился.

use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, Updater, UpdaterExt};

use crate::i18n::tr;

const FIRST_CHECK: Duration = Duration::from_secs(30);
const RECHECK: Duration = Duration::from_secs(6 * 60 * 60);

/// Найденное, но ещё не установленное обновление.
#[derive(Default)]
pub struct PendingUpdate(Mutex<Option<Update>>);

#[derive(Clone, Serialize)]
pub struct UpdateInfo {
    version: String,
    notes: Option<String>,
}

impl From<&Update> for UpdateInfo {
    fn from(u: &Update) -> Self {
        Self { version: u.version.clone(), notes: u.body.clone() }
    }
}

pub fn start(app: AppHandle) {
    app.manage(PendingUpdate::default());
    // в отладочной сборке не дёргаем GitHub сами, только по кнопке
    if cfg!(debug_assertions) {
        return;
    }
    std::thread::spawn(move || {
        std::thread::sleep(FIRST_CHECK);
        loop {
            let _ = tauri::async_runtime::block_on(check(&app));
            std::thread::sleep(RECHECK);
        }
    });
}

fn updater(app: &AppHandle) -> Result<Updater, String> {
    let farewell_app = app.clone();
    app.updater_builder()
        // перед запуском установщика робот машет ручкой
        .on_before_exit(move || {
            let _ = farewell_app.emit_to("main", "farewell", ());
            std::thread::sleep(crate::FAREWELL);
        })
        .build()
        .map_err(|e| e.to_string())
}

/// Спросить GitHub о новой версии. `None` — установлена последняя.
async fn check(app: &AppHandle) -> Result<Option<UpdateInfo>, String> {
    let update = updater(app)?.check().await.map_err(|e| e.to_string())?;
    let info = update.as_ref().map(UpdateInfo::from);
    *app.state::<PendingUpdate>().0.lock().unwrap() = update;
    if let Some(info) = &info {
        refresh_label(app);
        let _ = app.emit("update-available", info.clone());
    }
    Ok(info)
}

/// Скачать и запустить установщик. На Windows приложение после этого закрывается само,
/// а установщик запускает новую версию.
async fn install(app: &AppHandle) -> Result<(), String> {
    let pending = app.state::<PendingUpdate>().0.lock().unwrap().clone();
    let update = match pending {
        Some(u) => u,
        None => updater(app)?
            .check()
            .await
            .map_err(|e| e.to_string())?
            .ok_or(tr("новых версий нет", "no new versions"))?,
    };

    let tray_app = app.clone();
    let mut done: usize = 0;
    let mut last_pct = u64::MAX;
    update
        .download_and_install(
            move |chunk, total| {
                done += chunk;
                if let Some(total) = total.filter(|t| *t > 0) {
                    let pct = done as u64 * 100 / total;
                    if pct != last_pct {
                        last_pct = pct;
                        let text = tr("Mimi — скачиваю обновление", "Mimi — downloading update");
                        crate::tray::set_tooltip(&tray_app, &format!("{text}: {pct}%"));
                    }
                }
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn ask_install(app: &AppHandle, info: &UpdateInfo) {
    let mut text = if crate::i18n::english() {
        format!("Mimi {} is out. Install now?", info.version)
    } else {
        format!("Вышла Mimi {}. Установить сейчас?", info.version)
    };
    if let Some(notes) = info.notes.as_deref().filter(|n| !n.trim().is_empty()) {
        text.push_str(tr("\n\nЧто нового:\n", "\n\nWhat's new:\n"));
        text.push_str(notes.trim());
    }
    let app = app.clone();
    std::thread::spawn(move || {
        if message_box(&text, Kind::Question) {
            if let Err(e) = tauri::async_runtime::block_on(install(&app)) {
                crate::tray::set_tooltip(&app, "Mimi");
                message_box(&format!("{}\n{e}", tr("Не удалось установить обновление:", "Could not install the update:")), Kind::Error);
            }
        }
    });
}

enum Kind {
    Info,
    Question,
    Error,
}

/// Системное окно с сообщением (блокирует поток до ответа). Для вопроса — нажали ли «Да».
fn message_box(text: &str, kind: Kind) -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            MessageBoxW, IDYES, MB_ICONERROR, MB_ICONINFORMATION, MB_ICONQUESTION, MB_OK, MB_SETFOREGROUND,
            MB_TOPMOST, MB_YESNO,
        };
        let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<u16>>();
        let flags = match kind {
            Kind::Info => MB_OK | MB_ICONINFORMATION,
            Kind::Question => MB_YESNO | MB_ICONQUESTION,
            Kind::Error => MB_OK | MB_ICONERROR,
        };
        let (text, title) = (wide(text), wide(tr("Обновление Mimi", "Mimi update")));
        // SAFETY: строки живут до конца вызова и оканчиваются нулём.
        let answer = unsafe {
            MessageBoxW(std::ptr::null_mut(), text.as_ptr(), title.as_ptr(), flags | MB_TOPMOST | MB_SETFOREGROUND)
        };
        answer == IDYES
    }
    #[cfg(not(windows))]
    {
        let _ = (text, kind);
        false
    }
}

fn notify(text: String, kind: Kind) {
    std::thread::spawn(move || message_box(&text, kind));
}

/// Текст пункта обновлений в трее на текущем языке.
pub fn refresh_label(app: &AppHandle) {
    let version = app
        .try_state::<PendingUpdate>()
        .and_then(|p| p.0.lock().unwrap().as_ref().map(|u| u.version.clone()));
    let text = match version {
        Some(v) => format!("{} {v}…", tr("Обновить до", "Update to")),
        None => tr("Проверить обновления", "Check for updates").to_string(),
    };
    crate::tray::set_update_label(app, &text);
}

/// Пункт трея: если обновление уже найдено — предложить поставить, иначе проверить с ответом.
pub fn tray_clicked(app: &AppHandle) {
    let pending = app.state::<PendingUpdate>().0.lock().unwrap().as_ref().map(UpdateInfo::from);
    if let Some(info) = pending {
        ask_install(app, &info);
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        match check(&app).await {
            Ok(Some(info)) => ask_install(&app, &info),
            Ok(None) => notify(
                format!("{} {}.", tr("У вас последняя версия —", "You have the latest version,"), app.package_info().version),
                Kind::Info,
            ),
            Err(e) => notify(format!("{}\n{e}", tr("Не удалось проверить обновления:", "Could not check for updates:")), Kind::Error),
        }
    });
}

#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<UpdateInfo>, String> {
    check(&app).await
}

#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    install(&app).await
}
