use serde::Serialize;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, Manager, Wry};
use tauri_plugin_autostart::ManagerExt;

/// Пункты меню трея с галочками: их состояние синхронизируется с настройками фронтенда.
pub struct TrayItems {
    mute: CheckMenuItem<Wry>,
    dnd: CheckMenuItem<Wry>,
    focus: CheckMenuItem<Wry>,
    autostart: CheckMenuItem<Wry>,
    update: MenuItem<Wry>,
}

#[derive(Clone, Serialize)]
struct TrayEvent {
    action: &'static str,
    checked: bool,
}

pub fn setup(app: &App) -> tauri::Result<()> {
    let autostart_on = app.autolaunch().is_enabled().unwrap_or(false);

    let toggle = MenuItem::with_id(app, "toggle", "Показать / скрыть", true, None::<&str>)?;
    let mute = CheckMenuItem::with_id(app, "mute", "Без звука", true, false, None::<&str>)?;
    let dnd = CheckMenuItem::with_id(app, "dnd", "Не беспокоить", true, false, None::<&str>)?;
    let focus = CheckMenuItem::with_id(app, "focus", "Помидорка (фокус)", true, false, None::<&str>)?;
    let autostart =
        CheckMenuItem::with_id(app, "autostart", "Запускать с Windows", true, autostart_on, None::<&str>)?;
    let games = Submenu::with_items(
        app,
        "Игры",
        true,
        &[
            &MenuItem::with_id(app, "game:hand", "Угадай руку", true, None::<&str>)?,
            &MenuItem::with_id(app, "game:chase", "Поймай курсор", true, None::<&str>)?,
            &MenuItem::with_id(app, "game:ball", "Мячик", true, None::<&str>)?,
        ],
    )?;
    let settings = MenuItem::with_id(app, "settings", "Настройки…", true, None::<&str>)?;
    let update = MenuItem::with_id(app, "update", "Проверить обновления", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &toggle,
            &games,
            &PredefinedMenuItem::separator(app)?,
            &mute,
            &dnd,
            &focus,
            &autostart,
            &PredefinedMenuItem::separator(app)?,
            &settings,
            &update,
            &quit,
        ],
    )?;

    app.manage(TrayItems {
        mute: mute.clone(),
        dnd: dnd.clone(),
        focus: focus.clone(),
        autostart: autostart.clone(),
        update: update.clone(),
    });

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("Mimi")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, event| match event.id.as_ref() {
            "toggle" => crate::toggle_main_window(app),
            "mute" => emit_check(app, "mute", &mute),
            "dnd" => emit_check(app, "dnd", &dnd),
            "focus" => emit_check(app, "focus", &focus),
            "autostart" => {
                let on = autostart.is_checked().unwrap_or(false);
                let result = if on {
                    app.autolaunch().enable()
                } else {
                    app.autolaunch().disable()
                };
                if result.is_err() {
                    let _ = autostart.set_checked(!on);
                }
            }
            "settings" => {
                let _ = crate::open_settings_window(app);
            }
            "update" => crate::updater::tray_clicked(app),
            id if id.starts_with("game:") => {
                let _ = app.emit_to("main", "game", &id[5..]);
            }
            "quit" => crate::quit_with_farewell(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                crate::toggle_main_window(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

fn emit_check(app: &AppHandle, action: &'static str, item: &CheckMenuItem<Wry>) {
    let checked = item.is_checked().unwrap_or(false);
    let _ = app.emit_to("main", "tray", TrayEvent { action, checked });
}

/// Текст пункта обновлений: «Проверить обновления» или «Обновить до X…».
pub fn set_update_label(app: &AppHandle, text: &str) {
    if let Some(items) = app.try_state::<TrayItems>() {
        let _ = items.update.set_text(text);
    }
}

pub fn set_tooltip(app: &AppHandle, text: &str) {
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_tooltip(Some(text));
    }
}

/// Фронтенд сообщает актуальное состояние, чтобы галочки в трее не расходились с настройками.
#[tauri::command]
pub fn sync_tray(
    items: tauri::State<'_, TrayItems>,
    mute: Option<bool>,
    dnd: Option<bool>,
    focus: Option<bool>,
    autostart: Option<bool>,
) -> Result<(), String> {
    let set = |item: &CheckMenuItem<Wry>, v: Option<bool>| match v {
        Some(v) => item.set_checked(v).map_err(|e| e.to_string()),
        None => Ok(()),
    };
    set(&items.mute, mute)?;
    set(&items.dnd, dnd)?;
    set(&items.focus, focus)?;
    set(&items.autostart, autostart)
}
