//! Data layer: schema migrations run automatically when the
//! `sqlite:kindclip.db` pool is (pre)loaded. All SQL goes through the
//! frontend data layer (`src/lib/db/`); Rust owns parsing and the import and
//! export entry points.

use tauri::{LogicalSize, Manager, WebviewEvent, WindowEvent};
use tauri_plugin_log::{RotationStrategy, Target, TargetKind, TimezoneStrategy};
use tauri_plugin_sql::{Migration, MigrationKind};
use tauri_plugin_window_state::StateFlags;

mod commands;
mod reminders;
mod tray;
mod window_geometry;

pub(crate) const DB_URL: &str = "sqlite:kindclip.db";
const LOG_MAX_BYTES: u128 = 1_000_000;
const LOG_FILES_KEPT: usize = 3;

/// Development runs use their own file so `tauri dev` output never mixes with
/// the log an installed build keeps for a bug report.
fn log_file_name() -> String {
    if cfg!(debug_assertions) {
        "kindclip-dev".into()
    } else {
        "kindclip".into()
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "init_kindclip_schema",
            sql: include_str!("../migrations/001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "user_settings",
            sql: include_str!("../migrations/002_settings.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "note_editing",
            sql: include_str!("../migrations/003_note_editing.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "clipping_tags",
            sql: include_str!("../migrations/004_tags.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "search_folding",
            sql: include_str!("../migrations/005_search_folding.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "clipping_reminders",
            sql: include_str!("../migrations/006_reminders.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "search_indexes",
            sql: include_str!("../migrations/007_search_indexes.sql"),
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if args.iter().any(|arg| arg.as_str() == "--hidden") {
                return;
            }
            tray::show_main(app);
        }))
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(if cfg!(debug_assertions) {
                    log::LevelFilter::Debug
                } else {
                    log::LevelFilter::Info
                })
                // sqlx logs bound parameters at debug level; clipping and note
                // text must never reach the diagnostic file.
                .level_for("sqlx", log::LevelFilter::Warn)
                .level_for("tauri_plugin_sql", log::LevelFilter::Info)
                .targets([
                    Target::new(TargetKind::Stdout),
                    Target::new(TargetKind::LogDir {
                        file_name: Some(log_file_name()),
                    }),
                ])
                .rotation_strategy(RotationStrategy::KeepSome(LOG_FILES_KEPT))
                .max_file_size(LOG_MAX_BYTES)
                .timezone_strategy(TimezoneStrategy::UseLocal)
                .build(),
        )
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .skip_initial_state("main")
                .with_state_flags(
                    StateFlags::SIZE
                        | StateFlags::POSITION
                        | StateFlags::MAXIMIZED
                        | StateFlags::VISIBLE,
                )
                .build(),
        )
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(DB_URL, migrations)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        // Signed auto-update. The frontend drives the check; the plugins only
        // expose the commands and the relaunch that follows an install.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .arg("--hidden")
                .app_name("kindclip")
                .build(),
        )
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                if let Some(grants) = window.try_state::<commands::PathGrants>() {
                    grants.grant_dropped(paths);
                }
            }
        })
        .on_webview_event(|webview, event| {
            if let WebviewEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                if let Some(grants) = webview.try_state::<commands::PathGrants>() {
                    grants.grant_dropped(paths);
                }
            }
        })
        .setup(|app| {
            app.manage(commands::PathGrants::default());
            let tray = tray::create(app.handle());
            let has_tray = tray.is_some();
            app.manage(tray::TrayState(tray));

            let default_size = app
                .config()
                .app
                .windows
                .iter()
                .find(|config| config.label == "main")
                .map(|config| LogicalSize::new(config.width, config.height))
                .unwrap_or(LogicalSize::new(1120.0, 760.0));
            if let Some(window) = app.get_webview_window("main") {
                window_geometry::show_restored_window(app.handle(), &window, default_size)?;
                if has_tray && std::env::args().any(|arg| arg == "--hidden") {
                    window.hide()?;
                }
            }

            let db_path = app.path().app_config_dir()?.join("kindclip.db");
            log::info!(
                "kindclip {} started on {} {} (db: {})",
                app.package_info().version,
                std::env::consts::OS,
                std::env::consts::ARCH,
                db_path.display()
            );
            reminders::start(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::pick_path,
            commands::parse_clippings_file,
            commands::db_file_path,
            commands::open_logs_dir,
            commands::open_db_dir,
            commands::write_export_file,
            commands::export_default_path,
            commands::check_export_targets,
            commands::write_export_files,
            commands::validate_backup_file,
            commands::clear_backup_target,
            commands::write_backup_file,
            commands::restore_database_file,
            commands::backup_file_name,
            commands::prepare_auto_backup,
            commands::list_auto_backups,
            commands::commit_auto_backup,
            commands::prune_auto_backups,
            commands::set_tray_labels,
            commands::tray_available,
            commands::autostart_enabled,
            commands::set_autostart
        ])
        .run(tauri::generate_context!())
        .expect("error while running kindclip");
}
