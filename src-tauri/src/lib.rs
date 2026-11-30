mod audio;
mod i18n;
mod outside;
mod perch;
mod pictures;
mod sounds;
mod system;
mod tray;
mod updater;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;

/// Включён ли анализ системного звука (выключается в «не беспокоить» и в настройках).
pub struct AudioEnabled(pub Arc<AtomicBool>);

/// Отладка: окна одного приложения обязаны иметь одинаковые аргументы WebView2, поэтому
/// в отладочной сборке настройки и мячик берут их из MIMI_WEBVIEW_ARGS — тех же, что даны
/// окну робота через `tauri dev --config` (например, порт удалённой отладки).
fn dev_webview_args<'a>(b: WebviewWindowBuilder<'a, tauri::Wry, AppHandle>) -> WebviewWindowBuilder<'a, tauri::Wry, AppHandle> {
    #[cfg(debug_assertions)]
    if let Ok(args) = std::env::var("MIMI_WEBVIEW_ARGS") {
        return b.additional_browser_args(&args);
    }
    b
}

pub(crate) fn open_settings_window(app: &AppHandle) -> tauri::Result<()> {
    open_settings_at(app, None)
}

/// Настройки, прокрученные к разделу (например, `diary` — дневник Mimi).
fn open_settings_at(app: &AppHandle, section: Option<&str>) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window("settings") {
        w.unminimize()?;
        w.show()?;
        w.set_focus()?;
        if let Some(section) = section {
            let _ = app.emit_to("settings", "settings-section", section);
        }
        return Ok(());
    }
    let url = match section {
        Some(section) => format!("settings.html#{section}"),
        None => "settings.html".into(),
    };
    dev_webview_args(WebviewWindowBuilder::new(app, "settings", WebviewUrl::App(url.into())))
        .title(i18n::tr("Mimi — настройки", "Mimi — settings"))
        .inner_size(400.0, 640.0)
        .min_inner_size(360.0, 400.0)
        .resizable(true)
        .center()
        .build()?;
    Ok(())
}

/// Сколько длится сценка прощания, прежде чем окно спрячется или приложение закроется.
pub(crate) const FAREWELL: std::time::Duration = std::time::Duration::from_millis(1500);

/// Показать или спрятать робота. Спрятанное окно продолжает жить, поэтому фронтенду
/// сообщаем об этом: в трее Mimi молчит и не затевает занятий.
pub(crate) fn set_main_visible(app: &AppHandle, visible: bool) {
    let Some(w) = app.get_webview_window("main") else { return };
    if visible {
        // сначала снять тишину, иначе приветствие после показа будет беззвучным
        let _ = app.emit_to("main", "main-visible", true);
        let _ = w.show();
    } else {
        let _ = w.hide();
        let _ = app.emit_to("main", "main-visible", false);
    }
}

pub(crate) fn toggle_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        if w.is_visible().unwrap_or(true) {
            // сначала робот машет ручкой, потом прячется
            let _ = app.emit_to("main", "farewell", ());
            let app = app.clone();
            std::thread::spawn(move || {
                std::thread::sleep(FAREWELL);
                set_main_visible(&app, false);
                show_decor_window(&app, false);
            });
        } else {
            set_main_visible(app, true);
            show_decor_window(app, true);
            let _ = app.emit_to("main", "hello", ());
        }
    }
}

/// Выход с прощанием (если робот виден).
pub(crate) fn quit_with_farewell(app: &AppHandle) {
    let visible = app
        .get_webview_window("main")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    if !visible {
        app.exit(0);
        return;
    }
    let _ = app.emit_to("main", "farewell", ());
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(FAREWELL);
        app.exit(0);
    });
}

// Обязательно async: на Windows создание окна из синхронной команды подвешивает WebView2.
#[tauri::command]
async fn open_settings(app: AppHandle, section: Option<String>) -> Result<(), String> {
    open_settings_at(&app, section.as_deref()).map_err(|e| e.to_string())
}

/// Спрятать робота в трей (из его меню) — с прощанием, как из трея.
#[tauri::command]
async fn hide_main(app: AppHandle) {
    if app.get_webview_window("main").is_some_and(|w| w.is_visible().unwrap_or(false)) {
        toggle_main_window(&app);
    }
}

/// Меню по правому клику: прозрачное окно вокруг робота с кнопками «играть», «потанцуем»…
/// Создаётся заранее и прячется между показами; размер, место и фокус меню ставит само.
#[tauri::command]
async fn open_menu(app: AppHandle) -> Result<(), String> {
    if app.get_webview_window("menu").is_some() {
        return Ok(());
    }
    dev_webview_args(WebviewWindowBuilder::new(&app, "menu", WebviewUrl::App("menu.html".into())))
        .title("Mimi")
        .inner_size(600.0, 600.0)
        .transparent(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .focused(false)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Мячик для мини-игры: маленькое прозрачное окно поверх всех. x, y — где центр мячика,
/// физические пиксели.
#[tauri::command]
async fn open_ball(app: AppHandle, x: i32, y: i32) -> Result<(), String> {
    let w = match app.get_webview_window("ball") {
        Some(w) => w,
        None => {
            let w = dev_webview_args(WebviewWindowBuilder::new(&app, "ball", WebviewUrl::App("ball.html".into())))
                .title("Mimi — мячик")
                // Windows не даёт окну быть уже ~136 px, поэтому окно больше мячика, а мячик в центре
                .inner_size(144.0, 144.0)
                .transparent(true)
                .decorations(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .resizable(false)
                .shadow(false)
                .focused(false)
                .visible(false)
                .build()
                .map_err(|e| e.to_string())?;
            let handle = app.clone();
            w.on_window_event(move |event| {
                if let WindowEvent::Destroyed = event {
                    let _ = handle.emit_to("main", "ball-closed", ());
                }
            });
            w
        }
    };
    let size = w.outer_size().map_err(|e| e.to_string())?;
    let (half_w, half_h) = (size.width as i32 / 2, size.height as i32 / 2);
    w.set_position(tauri::PhysicalPosition::new(x - half_w, y - half_h)).map_err(|e| e.to_string())?;
    w.show().map_err(|e| e.to_string())
}

/// Облачко с репликами над роботом: прозрачное окно, сквозь которое проходят клики.
/// Создаётся один раз и прячется между репликами; позицию и текст задаёт само облачко.
#[tauri::command]
async fn open_bubble(app: AppHandle) -> Result<(), String> {
    if app.get_webview_window("bubble").is_some() {
        return Ok(());
    }
    dev_webview_args(WebviewWindowBuilder::new(&app, "bubble", WebviewUrl::App("bubble.html".into())))
        .title("Mimi")
        .inner_size(260.0, 130.0)
        .transparent(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .focused(false)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Двойник-голограмма: прозрачное окно размером с окно робота, сквозь которое проходят клики.
/// x, y — левый верхний угол, size — сторона окна; всё в физических пикселях.
#[tauri::command]
async fn open_twin(app: AppHandle, x: i32, y: i32, size: u32) -> Result<(), String> {
    let w = match app.get_webview_window("twin") {
        Some(w) => w,
        None => dev_webview_args(WebviewWindowBuilder::new(&app, "twin", WebviewUrl::App("twin.html".into())))
            .title("Mimi")
            .inner_size(300.0, 300.0)
            .transparent(true)
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .shadow(false)
            .focused(false)
            .visible(false)
            .build()
            .map_err(|e| e.to_string())?,
    };
    w.set_size(tauri::PhysicalSize::new(size, size)).map_err(|e| e.to_string())?;
    w.set_position(tauri::PhysicalPosition::new(x, y)).map_err(|e| e.to_string())?;
    w.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
    w.show().map_err(|e| e.to_string())
}

/// Гость — другой Mimi по открытке: прозрачное окно рядом с роботом, сквозь которое проходят клики.
#[tauri::command]
async fn open_guest(app: AppHandle, x: i32, y: i32, size: u32) -> Result<(), String> {
    let w = match app.get_webview_window("guest") {
        Some(w) => w,
        None => dev_webview_args(WebviewWindowBuilder::new(&app, "guest", WebviewUrl::App("guest.html".into())))
            .title("Mimi")
            .inner_size(300.0, 300.0)
            .transparent(true)
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .shadow(false)
            .focused(false)
            .visible(false)
            .build()
            .map_err(|e| e.to_string())?,
    };
    w.set_size(tauri::PhysicalSize::new(size, size)).map_err(|e| e.to_string())?;
    w.set_position(tauri::PhysicalPosition::new(x, y)).map_err(|e| e.to_string())?;
    w.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
    w.show().map_err(|e| e.to_string())
}

#[tauri::command]
async fn close_guest(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("guest") {
        w.destroy().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn close_twin(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("twin") {
        w.destroy().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Уголок Mimi на панели задач (снеговик): прозрачное окно, сквозь которое проходят клики.
/// Стоит на месте, пока робот гуляет. x, y — левый верхний угол, size — сторона; физические пиксели.
#[tauri::command]
async fn open_decor(app: AppHandle, x: i32, y: i32, size: u32) -> Result<(), String> {
    let w = match app.get_webview_window("decor") {
        Some(w) => w,
        None => dev_webview_args(WebviewWindowBuilder::new(&app, "decor", WebviewUrl::App("decor.html".into())))
            .title("Mimi")
            .inner_size(300.0, 300.0)
            .transparent(true)
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .shadow(false)
            .focused(false)
            .visible(false)
            .build()
            .map_err(|e| e.to_string())?,
    };
    w.set_size(tauri::PhysicalSize::new(size, size)).map_err(|e| e.to_string())?;
    w.set_position(tauri::PhysicalPosition::new(x, y)).map_err(|e| e.to_string())?;
    w.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
    show_decor_window(&app, true);
    Ok(())
}

/// Показать или спрятать уголок вместе с роботом. Робот всегда остаётся впереди снеговика.
pub(crate) fn show_decor_window(app: &AppHandle, visible: bool) {
    let Some(w) = app.get_webview_window("decor") else { return };
    if !visible {
        let _ = w.hide();
        return;
    }
    let _ = w.show();
    // поверх всех окон тот, кого подняли последним: поднимаем робота над уголком
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.set_always_on_top(true);
    }
}

#[tauri::command]
async fn show_decor(app: AppHandle, visible: bool) {
    show_decor_window(&app, visible);
}

#[tauri::command]
async fn close_decor(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("decor") {
        w.destroy().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn close_ball(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window("ball") {
        w.destroy().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Зажата ли левая кнопка мыши (нужно, чтобы понять, что перенос окна закончился).
#[tauri::command]
fn mouse_down() -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
        // SAFETY: простой вызов WinAPI без указателей.
        let state = unsafe { GetAsyncKeyState(VK_LBUTTON as i32) };
        (state as u16 & 0x8000) != 0
    }
    #[cfg(not(windows))]
    {
        false
    }
}

#[tauri::command]
fn set_audio_enabled(state: tauri::State<'_, AudioEnabled>, enabled: bool) {
    state.0.store(enabled, Ordering::Relaxed);
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| set_main_visible(app, true)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            open_settings,
            hide_main,
            open_menu,
            open_ball,
            close_ball,
            open_bubble,
            open_twin,
            close_twin,
            open_guest,
            close_guest,
            open_decor,
            show_decor,
            close_decor,
            mouse_down,
            set_audio_enabled,
            tray::sync_tray,
            updater::check_update,
            updater::install_update,
            perch::foreground_window,
            perch::watch_perch,
            perch::surface_below,
            i18n::set_language,
            sounds::list_sounds,
            sounds::read_sound,
            sounds::open_sounds_folder,
            outside::call_state,
            pictures::save_picture,
            pictures::save_card,
            pictures::read_card,
            pictures::file_info
        ])
        .setup(|app| {
            i18n::init();
            updater::start(app.handle().clone());
            tray::setup(app)?;

            let enabled = Arc::new(AtomicBool::new(true));
            app.manage(AudioEnabled(enabled.clone()));
            audio::start(app.handle().clone(), enabled);
            system::start(app.handle().clone());
            system::watch_fullscreen(app.handle().clone());
            system::watch_typing(app.handle().clone());
            outside::watch_call(app.handle().clone());
            outside::watch_signals(app.handle().clone());
            perch::start(app.handle().clone());
            perch::watch_foreground(app.handle().clone());

            // Alt+F4 по роботу прячет его в трей, а не закрывает приложение.
            if let Some(main) = app.get_webview_window("main") {
                let handle = app.handle().clone();
                main.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        set_main_visible(&handle, false);
                    }
                });
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("не удалось запустить приложение");
}
