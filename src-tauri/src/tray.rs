use serde::Serialize;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, Manager, Wry};
use tauri_plugin_autostart::ManagerExt;

use crate::i18n::tr;

/// Пункты меню трея с галочками: их состояние синхронизируется с настройками фронтенда.
pub struct TrayItems {
    toggle: MenuItem<Wry>,
    games: Submenu<Wry>,
    game_hand: MenuItem<Wry>,
    game_chase: MenuItem<Wry>,
    game_ball: MenuItem<Wry>,
    settings: MenuItem<Wry>,
    quit: MenuItem<Wry>,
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

    // тексты ставит relabel() — на языке Windows, потом на языке из настроек
    let toggle = MenuItem::with_id(app, "toggle", "", true, None::<&str>)?;
    let mute = CheckMenuItem::with_id(app, "mute", "", true, false, None::<&str>)?;
    let dnd = CheckMenuItem::with_id(app, "dnd", "", true, false, None::<&str>)?;
    let focus = CheckMenuItem::with_id(app, "focus", "", true, false, None::<&str>)?;
    let autostart = CheckMenuItem::with_id(app, "autostart", "", true, autostart_on, None::<&str>)?;
    let game_hand = MenuItem::with_id(app, "game:hand", "", true, None::<&str>)?;
    let game_chase = MenuItem::with_id(app, "game:chase", "", true, None::<&str>)?;
    let game_ball = MenuItem::with_id(app, "game:ball", "", true, None::<&str>)?;
    let games = Submenu::with_items(app, "", true, &[&game_hand, &game_chase, &game_ball])?;
    let settings = MenuItem::with_id(app, "settings", "", true, None::<&str>)?;
    let update = MenuItem::with_id(app, "update", "", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "", true, None::<&str>)?;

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
        toggle: toggle.clone(),
        games: games.clone(),
        game_hand: game_hand.clone(),
        game_chase: game_chase.clone(),
        game_ball: game_ball.clone(),
        settings: settings.clone(),
        quit: quit.clone(),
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
    relabel(app.handle());
    Ok(())
}

/// Тексты меню на текущем языке.
pub fn relabel(app: &AppHandle) {
    let Some(items) = app.try_state::<TrayItems>() else { return };
    let _ = items.toggle.set_text(tr("Показать / скрыть", "Show / hide"));
    let _ = items.games.set_text(tr("Игры", "Games"));
    let _ = items.game_hand.set_text(tr("Угадай руку", "Guess the hand"));
    let _ = items.game_chase.set_text(tr("Поймай курсор", "Catch the cursor"));
    let _ = items.game_ball.set_text(tr("Мячик", "Ball"));
    let _ = items.mute.set_text(tr("Без звука", "Mute"));
    let _ = items.dnd.set_text(tr("Не беспокоить", "Do not disturb"));
    let _ = items.focus.set_text(tr("Помидорка (фокус)", "Pomodoro (focus)"));
    let _ = items.autostart.set_text(tr("Запускать с Windows", "Start with Windows"));
    let _ = items.settings.set_text(tr("Настройки…", "Settings…"));
    let _ = items.quit.set_text(tr("Выход", "Quit"));
    crate::updater::refresh_label(app);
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
