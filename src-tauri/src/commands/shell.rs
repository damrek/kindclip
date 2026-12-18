use tauri::{AppHandle, State};
use tauri_plugin_autostart::ManagerExt;

use super::CommandError;
use crate::tray::TrayState;

#[tauri::command]
pub fn set_tray_labels(
    open: String,
    quit: String,
    tooltip: String,
    state: State<'_, TrayState>,
) -> Result<(), CommandError> {
    let Some(tray) = &state.0 else {
        return Ok(());
    };
    tray.open
        .set_text(open)
        .map_err(|error| CommandError::new("tray", error.to_string()))?;
    tray.quit
        .set_text(quit)
        .map_err(|error| CommandError::new("tray", error.to_string()))?;
    tray.icon
        .set_tooltip(Some(tooltip))
        .map_err(|error| CommandError::new("tray", error.to_string()))?;
    Ok(())
}

#[tauri::command]
pub fn tray_available(state: State<'_, TrayState>) -> bool {
    state.0.is_some()
}

#[tauri::command]
pub fn autostart_enabled(app: AppHandle) -> Result<bool, CommandError> {
    app.autolaunch()
        .is_enabled()
        .map_err(|error| CommandError::new("autostart", error.to_string()))
}

#[tauri::command(async)]
pub fn set_autostart(app: AppHandle, enabled: bool) -> Result<(), CommandError> {
    let manager = app.autolaunch();
    let result = if enabled {
        manager.enable()
    } else {
        manager.disable()
    };
    result.map_err(|error| CommandError::new("autostart", error.to_string()))
}
