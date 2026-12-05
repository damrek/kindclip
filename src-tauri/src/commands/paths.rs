use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use serde::Deserialize;

use super::CommandError;

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PathKind {
    ExportDir,
    ExportFile,
    ImportFile,
    BackupFile,
    BackupOpen,
}

#[derive(Debug, Default)]
pub(crate) struct PathGrants(Mutex<Grants>);

#[derive(Debug, Default)]
struct Grants {
    export_dir: Option<PathBuf>,
    export_file: Option<FileGrant>,
    import_file: Option<PathBuf>,
    backup_file: Option<FileGrant>,
    backup_open: Option<PathBuf>,
    snapshots: Vec<PathBuf>,
    dropped: Vec<PathBuf>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct FileGrant {
    dir: PathBuf,
    name: OsString,
}

fn canonical(path: &Path) -> Result<PathBuf, String> {
    std::fs::canonicalize(path).map_err(|err| format!("cannot resolve '{}': {err}", path.display()))
}

impl FileGrant {
    fn new(path: &Path) -> Result<Self, String> {
        let name = path
            .file_name()
            .ok_or_else(|| format!("'{}' has no file name", path.display()))?;
        let parent = path
            .parent()
            .ok_or_else(|| format!("'{}' has no parent folder", path.display()))?;
        Ok(Self {
            dir: canonical(parent)?,
            name: name.to_os_string(),
        })
    }

    fn matches(&self, path: &Path) -> bool {
        path.file_name() == Some(self.name.as_os_str())
            && path
                .parent()
                .and_then(|parent| std::fs::canonicalize(parent).ok())
                .is_some_and(|dir| dir == self.dir)
    }
}

impl PathGrants {
    fn lock(&self) -> MutexGuard<'_, Grants> {
        self.0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub(crate) fn grant_export_dir(&self, dir: &Path) -> Result<(), String> {
        let dir = canonical(dir)?;
        self.lock().export_dir = Some(dir);
        Ok(())
    }

    pub(crate) fn grant_export_file(&self, path: &Path) -> Result<(), String> {
        let grant = FileGrant::new(path)?;
        self.lock().export_file = Some(grant);
        Ok(())
    }

    pub(crate) fn grant_import_file(&self, path: &Path) -> Result<(), String> {
        let path = canonical(path)?;
        self.lock().import_file = Some(path);
        Ok(())
    }

    pub(crate) fn grant_backup_file(&self, path: &Path) -> Result<(), String> {
        let grant = FileGrant::new(path)?;
        self.lock().backup_file = Some(grant);
        Ok(())
    }

    pub(crate) fn grant_backup_open(&self, path: &Path) -> Result<(), String> {
        let path = canonical(path)?;
        self.lock().backup_open = Some(path);
        Ok(())
    }

    pub(crate) fn grant_snapshots(&self, paths: &[PathBuf]) {
        let mut grants = self.lock();
        for path in paths {
            if let Ok(path) = std::fs::canonicalize(path) {
                if !grants.snapshots.contains(&path) {
                    grants.snapshots.push(path);
                }
            }
        }
    }

    pub(crate) fn grant_dropped(&self, paths: &[PathBuf]) {
        let mut grants = self.lock();
        for path in paths {
            if let Ok(path) = std::fs::canonicalize(path) {
                if !grants.dropped.contains(&path) {
                    grants.dropped.push(path);
                }
            }
        }
    }

    pub(crate) fn require_export_dir(&self, dir: &Path) -> Result<(), String> {
        let dir = canonical(dir)?;
        if self.lock().export_dir.as_deref() == Some(dir.as_path()) {
            return Ok(());
        }
        Err(format!(
            "'{}' is not the folder chosen in the export dialog",
            dir.display()
        ))
    }

    pub(crate) fn require_export_file(&self, path: &Path) -> Result<(), String> {
        match self.lock().export_file.as_ref() {
            Some(grant) if grant.matches(path) => Ok(()),
            _ => Err(format!(
                "'{}' is not the file chosen in the save dialog",
                path.display()
            )),
        }
    }

    pub(crate) fn require_import_file(&self, path: &Path) -> Result<(), String> {
        let path = std::fs::canonicalize(path)
            .map_err(|err| format!("cannot read file '{}': {err}", path.display()))?;
        let grants = self.lock();
        if grants.import_file.as_deref() == Some(path.as_path()) || grants.dropped.contains(&path) {
            return Ok(());
        }
        Err(format!(
            "'{}' was not chosen in the import dialog",
            path.display()
        ))
    }

    pub(crate) fn require_backup_file(&self, path: &Path) -> Result<(), String> {
        match self.lock().backup_file.as_ref() {
            Some(grant) if grant.matches(path) => Ok(()),
            _ => Err(format!(
                "'{}' is not the file chosen in the backup dialog",
                path.display()
            )),
        }
    }

    pub(crate) fn require_backup_path(&self, path: &Path) -> Result<(), String> {
        let path = std::fs::canonicalize(path)
            .map_err(|err| format!("cannot read file '{}': {err}", path.display()))?;
        let grants = self.lock();
        if grants.backup_open.as_deref() == Some(path.as_path()) || grants.snapshots.contains(&path)
        {
            return Ok(());
        }
        Err(format!(
            "'{}' was not chosen as a backup file",
            path.display()
        ))
    }

    fn record(&self, kind: PathKind, path: &Path) -> Result<(), String> {
        match kind {
            PathKind::ExportDir => self.grant_export_dir(path),
            PathKind::ExportFile => self.grant_export_file(path),
            PathKind::ImportFile => self.grant_import_file(path),
            PathKind::BackupFile => self.grant_backup_file(path),
            PathKind::BackupOpen => self.grant_backup_open(path),
        }
    }
}

fn pick(
    app: &tauri::AppHandle,
    kind: PathKind,
    title: Option<String>,
    filter_name: Option<String>,
    extension: Option<String>,
    default_path: Option<String>,
) -> Option<PathBuf> {
    use tauri_plugin_dialog::DialogExt;

    let mut builder = app.dialog().file();
    if let Some(title) = title {
        builder = builder.set_title(title);
    }
    if let Some(default_path) = default_path {
        let default_path = Path::new(&default_path);
        if let Some(dir) = default_path.parent() {
            builder = builder.set_directory(dir);
        }
        if let Some(name) = default_path.file_name() {
            builder = builder.set_file_name(name.to_string_lossy().into_owned());
        }
    }
    if let (Some(name), Some(extension)) = (filter_name, extension) {
        builder = builder.add_filter(name, &[extension.as_str()]);
    }
    let picked = match kind {
        PathKind::ExportDir => builder.blocking_pick_folder(),
        PathKind::ImportFile | PathKind::BackupOpen => builder.blocking_pick_file(),
        PathKind::ExportFile | PathKind::BackupFile => builder.blocking_save_file(),
    };
    picked.and_then(|path| path.into_path().ok())
}

#[tauri::command]
pub async fn pick_path(
    app: tauri::AppHandle,
    kind: PathKind,
    title: Option<String>,
    filter_name: Option<String>,
    extension: Option<String>,
    default_path: Option<String>,
) -> Result<Option<String>, CommandError> {
    use tauri::Manager;

    let Some(path) = pick(&app, kind, title, filter_name, extension, default_path) else {
        return Ok(None);
    };
    app.state::<PathGrants>()
        .record(kind, &path)
        .map_err(|err| CommandError::new("dialog", err))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::test_support::fresh_dir;

    #[test]
    fn export_dir_grant_accepts_the_chosen_folder_and_rejects_others() {
        let dir = fresh_dir("kindclip-paths-export-dir");
        let other = fresh_dir("kindclip-paths-export-other");
        let grants = PathGrants::default();

        grants.grant_export_dir(&dir).unwrap();

        assert!(grants.require_export_dir(&dir).is_ok());
        assert!(grants.require_export_dir(&other).is_err());
        std::fs::remove_dir_all(&dir).ok();
        std::fs::remove_dir_all(&other).ok();
    }

    #[test]
    fn export_file_grant_matches_the_same_name_in_the_same_folder() {
        let dir = fresh_dir("kindclip-paths-export-file");
        let other = fresh_dir("kindclip-paths-export-file-other");
        let chosen = dir.join("kindclip.md");
        let grants = PathGrants::default();

        grants.grant_export_file(&chosen).unwrap();

        assert!(grants.require_export_file(&chosen).is_ok());
        assert!(grants.require_export_file(&dir.join("other.md")).is_err());
        assert!(grants
            .require_export_file(&other.join("kindclip.md"))
            .is_err());
        std::fs::remove_dir_all(&dir).ok();
        std::fs::remove_dir_all(&other).ok();
    }

    #[test]
    fn import_grant_accepts_the_dialog_file_and_dropped_files_only() {
        let dir = fresh_dir("kindclip-paths-import");
        let chosen = dir.join("My Clippings.txt");
        let dropped = dir.join("dropped.txt");
        let foreign = dir.join("foreign.txt");
        for path in [&chosen, &dropped, &foreign] {
            std::fs::write(path, "x").unwrap();
        }
        let grants = PathGrants::default();

        grants.grant_import_file(&chosen).unwrap();
        grants.grant_dropped(std::slice::from_ref(&dropped));

        assert!(grants.require_import_file(&chosen).is_ok());
        assert!(grants.require_import_file(&dropped).is_ok());
        assert!(grants.require_import_file(&foreign).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn backup_file_grant_rejects_a_foreign_target() {
        let dir = fresh_dir("kindclip-paths-backup");
        let chosen = dir.join("backup.db");
        let grants = PathGrants::default();

        grants.grant_backup_file(&chosen).unwrap();

        assert!(grants.require_backup_file(&chosen).is_ok());
        assert!(grants.require_backup_file(&dir.join("foreign.db")).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn backup_path_rejects_traversal_into_a_foreign_file() {
        let dir = fresh_dir("kindclip-probe-backup-traversal");
        let inner = dir.join("inner");
        std::fs::create_dir_all(&inner).unwrap();
        let chosen = dir.join("chosen.db");
        let foreign = dir.join("foreign.db");
        std::fs::write(&chosen, "x").unwrap();
        std::fs::write(&foreign, "x").unwrap();
        let grants = PathGrants::default();
        grants.grant_backup_open(&chosen).unwrap();

        assert!(grants
            .require_backup_path(&inner.join("..").join("foreign.db"))
            .is_err());
        assert!(grants
            .require_backup_path(&inner.join("..").join("chosen.db"))
            .is_ok());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[cfg(unix)]
    #[test]
    fn backup_path_rejects_a_symlink_to_a_foreign_file() {
        let dir = fresh_dir("kindclip-probe-backup-symlink");
        let chosen = dir.join("chosen.db");
        let foreign = dir.join("foreign.db");
        let link = dir.join("link.db");
        std::fs::write(&chosen, "x").unwrap();
        std::fs::write(&foreign, "x").unwrap();
        std::os::unix::fs::symlink(&foreign, &link).unwrap();
        let grants = PathGrants::default();
        grants.grant_backup_open(&chosen).unwrap();

        assert!(grants.require_backup_path(&link).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn backup_path_requires_a_grant_at_all() {
        let dir = fresh_dir("kindclip-probe-backup-nogrant");
        let path = dir.join("x.db");
        std::fs::write(&path, "x").unwrap();
        assert!(PathGrants::default().require_backup_path(&path).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn backup_open_deserializes_from_the_webview_string() {
        let kind: PathKind = serde_json::from_str("\"backupOpen\"").unwrap();
        assert_eq!(kind, PathKind::BackupOpen);
    }

    #[test]
    fn backup_path_accepts_the_dialog_file_and_listed_snapshots_only() {
        let dir = fresh_dir("kindclip-paths-backup-open");
        let dialog = dir.join("chosen.db");
        let snapshot = dir.join("kindclip-backup-2026-01-01.db");
        let foreign = dir.join("foreign.db");
        for path in [&dialog, &snapshot, &foreign] {
            std::fs::write(path, "x").unwrap();
        }
        let grants = PathGrants::default();

        grants.grant_backup_open(&dialog).unwrap();
        grants.grant_snapshots(std::slice::from_ref(&snapshot));

        assert!(grants.require_backup_path(&dialog).is_ok());
        assert!(grants.require_backup_path(&snapshot).is_ok());
        assert!(grants.require_backup_path(&foreign).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }
}
