use std::collections::HashMap;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use serde::Deserialize;

use super::CommandError;

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub enum PathUse {
    ExportDir,
    ExportFile,
    ImportFile,
    #[serde(rename = "backupFile")]
    BackupTarget,
    #[serde(rename = "backupOpen")]
    BackupSource,
}

impl PathUse {
    fn refusal(self, path: &Path) -> String {
        let chosen = match self {
            PathUse::ExportDir => "the folder chosen in the export dialog",
            PathUse::ExportFile => "the file chosen in the save dialog",
            PathUse::ImportFile => "the file chosen in the import dialog",
            PathUse::BackupTarget => "the file chosen in the backup dialog",
            PathUse::BackupSource => "the file chosen as a backup source",
        };
        format!("'{}' is not {chosen}", path.display())
    }
}

#[derive(Debug, Clone, Default)]
pub(crate) struct PathGrants(Arc<Mutex<Grants>>);

#[derive(Debug, Default)]
struct Grants {
    chosen: HashMap<PathUse, PathGrant>,
    offered: HashMap<PathUse, Vec<PathGrant>>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct PathGrant {
    resolved: Option<PathBuf>,
    dir: Option<PathBuf>,
    name: Option<OsString>,
}

impl PathGrant {
    fn new(path: &Path) -> Result<Self, String> {
        let resolved = std::fs::canonicalize(path).ok();
        let name = path.file_name().map(|name| name.to_os_string());
        let dir = path
            .parent()
            .and_then(|parent| std::fs::canonicalize(parent).ok());
        if resolved.is_none() && (dir.is_none() || name.is_none()) {
            return Err(format!("cannot resolve '{}'", path.display()));
        }
        Ok(Self {
            resolved,
            dir,
            name,
        })
    }

    fn matches(&self, path: &Path) -> bool {
        if let (Some(dir), Some(name)) = (&self.dir, &self.name) {
            let same_entry = path.file_name() == Some(name.as_os_str())
                && path
                    .parent()
                    .and_then(|parent| std::fs::canonicalize(parent).ok())
                    .as_deref()
                    == Some(dir.as_path());
            if !same_entry {
                return false;
            }
        }
        match (&self.resolved, std::fs::canonicalize(path)) {
            (Some(stored), Ok(actual)) => actual == *stored,
            _ => true,
        }
    }
}

impl Grants {
    fn remember(&mut self, use_: PathUse, path: &Path) -> Result<(), String> {
        let grant = PathGrant::new(path)?;
        self.chosen.insert(use_, grant);
        Ok(())
    }

    fn offer(&mut self, use_: PathUse, paths: &[PathBuf]) {
        let offered = self.offered.entry(use_).or_default();
        for path in paths {
            if let Ok(grant) = PathGrant::new(path) {
                if !offered.contains(&grant) {
                    offered.push(grant);
                }
            }
        }
    }

    fn accepts(&self, use_: PathUse, path: &Path) -> bool {
        self.chosen
            .get(&use_)
            .is_some_and(|grant| grant.matches(path))
            || self
                .offered
                .get(&use_)
                .is_some_and(|offered| offered.iter().any(|grant| grant.matches(path)))
    }
}

impl PathGrants {
    fn lock(&self) -> MutexGuard<'_, Grants> {
        self.0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn grant_dialog(&self, use_: PathUse, path: &Path) -> Result<(), String> {
        self.lock().remember(use_, path)
    }

    pub(crate) fn grant_dropped(&self, paths: &[PathBuf]) {
        self.lock().offer(PathUse::ImportFile, paths);
    }

    pub(crate) fn grant_snapshots(&self, paths: &[PathBuf]) {
        self.lock().offer(PathUse::BackupSource, paths);
    }

    pub(crate) fn grant_offered(&self, use_: PathUse, paths: &[PathBuf]) {
        self.lock().offer(use_, paths);
    }

    pub(crate) fn require(&self, use_: PathUse, path: &Path) -> Result<(), String> {
        if self.lock().accepts(use_, path) {
            return Ok(());
        }
        Err(use_.refusal(path))
    }

    pub(crate) fn check(
        &self,
        use_: PathUse,
        path: &Path,
        code: &'static str,
    ) -> Result<(), CommandError> {
        self.require(use_, path).map_err(|err| {
            log::warn!("{code}: rejected '{}': {err}", path.display());
            CommandError::new(code, err)
        })
    }

    #[cfg(test)]
    pub(crate) fn grant_for_test(&self, use_: PathUse, path: &Path) -> Result<(), String> {
        self.grant_dialog(use_, path)
    }
}

fn pick(
    app: &tauri::AppHandle,
    use_: PathUse,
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
    let picked = match use_ {
        PathUse::ExportDir => builder.blocking_pick_folder(),
        PathUse::ImportFile | PathUse::BackupSource => builder.blocking_pick_file(),
        PathUse::ExportFile | PathUse::BackupTarget => builder.blocking_save_file(),
    };
    picked.and_then(|path| path.into_path().ok())
}

#[tauri::command]
pub async fn pick_path(
    app: tauri::AppHandle,
    kind: PathUse,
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
        .grant_dialog(kind, &path)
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

        grants.grant_for_test(PathUse::ExportDir, &dir).unwrap();

        assert!(grants.require(PathUse::ExportDir, &dir).is_ok());
        assert!(grants.require(PathUse::ExportDir, &other).is_err());
        std::fs::remove_dir_all(&dir).ok();
        std::fs::remove_dir_all(&other).ok();
    }

    #[test]
    fn export_file_grant_accepts_the_same_name_in_the_same_folder() {
        let dir = fresh_dir("kindclip-paths-export-file");
        let other = fresh_dir("kindclip-paths-export-file-other");
        let chosen = dir.join("kindclip.md");
        let grants = PathGrants::default();

        grants.grant_for_test(PathUse::ExportFile, &chosen).unwrap();

        assert!(grants.require(PathUse::ExportFile, &chosen).is_ok());
        assert!(grants
            .require(PathUse::ExportFile, &dir.join("other.md"))
            .is_err());
        assert!(grants
            .require(PathUse::ExportFile, &other.join("kindclip.md"))
            .is_err());
        std::fs::remove_dir_all(&dir).ok();
        std::fs::remove_dir_all(&other).ok();
    }

    #[test]
    fn export_file_grant_accepts_a_target_that_does_not_exist_yet() {
        let dir = fresh_dir("kindclip-paths-export-missing");
        let chosen = dir.join("new.md");
        let grants = PathGrants::default();

        grants.grant_for_test(PathUse::ExportFile, &chosen).unwrap();
        std::fs::write(&chosen, "# written after the dialog").unwrap();

        assert!(grants.require(PathUse::ExportFile, &chosen).is_ok());
        assert!(grants
            .require(PathUse::ExportFile, &dir.join("elsewhere.md"))
            .is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn a_second_dialog_choice_replaces_the_previous_grant() {
        let dir = fresh_dir("kindclip-paths-replace");
        let first = dir.join("first.md");
        let second = dir.join("second.md");
        let grants = PathGrants::default();

        grants.grant_for_test(PathUse::ExportFile, &first).unwrap();
        grants.grant_for_test(PathUse::ExportFile, &second).unwrap();

        assert!(grants.require(PathUse::ExportFile, &first).is_err());
        assert!(grants.require(PathUse::ExportFile, &second).is_ok());
        std::fs::remove_dir_all(&dir).ok();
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

        grants.grant_for_test(PathUse::ImportFile, &chosen).unwrap();
        grants.grant_dropped(std::slice::from_ref(&dropped));

        assert!(grants.require(PathUse::ImportFile, &chosen).is_ok());
        assert!(grants.require(PathUse::ImportFile, &dropped).is_ok());
        assert!(grants.require(PathUse::ImportFile, &foreign).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn dropped_files_do_not_authorise_a_backup_source() {
        let dir = fresh_dir("kindclip-paths-drop-boundary");
        let dropped = dir.join("dropped.txt");
        std::fs::write(&dropped, "x").unwrap();
        let grants = PathGrants::default();

        grants.grant_dropped(std::slice::from_ref(&dropped));

        assert!(grants.require(PathUse::ImportFile, &dropped).is_ok());
        assert!(grants.require(PathUse::BackupSource, &dropped).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn listed_snapshots_do_not_authorise_an_import() {
        let dir = fresh_dir("kindclip-paths-snapshot-boundary");
        let snapshot = dir.join("kindclip-backup-2026-01-01.db");
        std::fs::write(&snapshot, "x").unwrap();
        let grants = PathGrants::default();

        grants.grant_snapshots(std::slice::from_ref(&snapshot));

        assert!(grants.require(PathUse::BackupSource, &snapshot).is_ok());
        assert!(grants.require(PathUse::ImportFile, &snapshot).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn backup_target_grant_rejects_a_foreign_target() {
        let dir = fresh_dir("kindclip-paths-backup");
        let chosen = dir.join("backup.db");
        let grants = PathGrants::default();

        grants
            .grant_for_test(PathUse::BackupTarget, &chosen)
            .unwrap();

        assert!(grants.require(PathUse::BackupTarget, &chosen).is_ok());
        assert!(grants
            .require(PathUse::BackupTarget, &dir.join("foreign.db"))
            .is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn backup_source_rejects_traversal_into_a_foreign_file() {
        let dir = fresh_dir("kindclip-probe-backup-traversal");
        let inner = dir.join("inner");
        std::fs::create_dir_all(&inner).unwrap();
        let chosen = dir.join("chosen.db");
        let foreign = dir.join("foreign.db");
        std::fs::write(&chosen, "x").unwrap();
        std::fs::write(&foreign, "x").unwrap();
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupSource, &chosen)
            .unwrap();

        assert!(grants
            .require(PathUse::BackupSource, &inner.join("..").join("foreign.db"))
            .is_err());
        assert!(grants
            .require(PathUse::BackupSource, &inner.join("..").join("chosen.db"))
            .is_ok());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[cfg(unix)]
    #[test]
    fn backup_source_rejects_a_symlink_to_a_foreign_file() {
        let dir = fresh_dir("kindclip-probe-backup-symlink");
        let chosen = dir.join("chosen.db");
        let foreign = dir.join("foreign.db");
        let link = dir.join("link.db");
        std::fs::write(&chosen, "x").unwrap();
        std::fs::write(&foreign, "x").unwrap();
        std::os::unix::fs::symlink(&foreign, &link).unwrap();
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupSource, &chosen)
            .unwrap();

        assert!(grants.require(PathUse::BackupSource, &link).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn backup_source_requires_a_grant_at_all() {
        let dir = fresh_dir("kindclip-probe-backup-nogrant");
        let path = dir.join("x.db");
        std::fs::write(&path, "x").unwrap();
        assert!(PathGrants::default()
            .require(PathUse::BackupSource, &path)
            .is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn path_use_deserializes_from_the_webview_string() {
        let wire: PathUse = serde_json::from_str("\"backupOpen\"").unwrap();
        assert_eq!(wire, PathUse::BackupSource);
        let target: PathUse = serde_json::from_str("\"backupFile\"").unwrap();
        assert_eq!(target, PathUse::BackupTarget);
        let folder: PathUse = serde_json::from_str("\"exportDir\"").unwrap();
        assert_eq!(folder, PathUse::ExportDir);
    }

    #[test]
    fn backup_source_accepts_the_dialog_file_and_listed_snapshots_only() {
        let dir = fresh_dir("kindclip-paths-backup-open");
        let dialog = dir.join("chosen.db");
        let snapshot = dir.join("kindclip-backup-2026-01-01.db");
        let foreign = dir.join("foreign.db");
        for path in [&dialog, &snapshot, &foreign] {
            std::fs::write(path, "x").unwrap();
        }
        let grants = PathGrants::default();

        grants
            .grant_for_test(PathUse::BackupSource, &dialog)
            .unwrap();
        grants.grant_snapshots(std::slice::from_ref(&snapshot));

        assert!(grants.require(PathUse::BackupSource, &dialog).is_ok());
        assert!(grants.require(PathUse::BackupSource, &snapshot).is_ok());
        assert!(grants.require(PathUse::BackupSource, &foreign).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn refusal_names_the_dialog_that_issued_the_grant() {
        let dir = fresh_dir("kindclip-paths-refusal");
        let path = dir.join("x.md");

        let folder = PathGrants::default()
            .require(PathUse::ExportDir, &path)
            .unwrap_err();
        let source = PathGrants::default()
            .require(PathUse::BackupSource, &path)
            .unwrap_err();

        assert!(folder.contains("export dialog"), "{folder}");
        assert!(source.contains("backup source"), "{source}");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[cfg(unix)]
    #[test]
    fn export_grant_on_a_symlink_does_not_authorise_its_target() {
        use std::os::unix::fs::symlink;

        let dir = fresh_dir("kindclip-paths-export-symlink-target");
        let target = dir.join("target.md");
        std::fs::write(&target, "original").unwrap();
        let link = dir.join("link.md");
        symlink(&target, &link).unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::ExportFile, &link).unwrap();

        let result = crate::commands::export::write_export_file_at(
            &grants,
            &target.to_string_lossy(),
            "pwned".to_string(),
        );

        assert!(result.is_err(), "{result:?}");
        assert_eq!(std::fs::read_to_string(&target).unwrap(), "original");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[cfg(unix)]
    #[test]
    fn backup_target_grant_on_a_symlink_does_not_authorise_its_target() {
        use std::os::unix::fs::symlink;

        let dir = fresh_dir("kindclip-paths-backup-symlink-target");
        let target = dir.join("real.db");
        std::fs::write(&target, "keep").unwrap();
        let link = dir.join("link.db");
        symlink(&target, &link).unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::BackupTarget, &link).unwrap();

        let result =
            crate::commands::backup::clear_backup_target_at(&grants, &target.to_string_lossy());

        assert!(result.is_err(), "{result:?}");
        assert!(target.exists());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn save_target_deleted_after_the_grant_still_matches() {
        let dir = fresh_dir("kindclip-paths-save-target-deleted");
        let chosen = dir.join("chosen.md");
        std::fs::write(&chosen, "old").unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::ExportFile, &chosen).unwrap();
        std::fs::remove_file(&chosen).unwrap();

        let result = crate::commands::export::write_export_file_at(
            &grants,
            &chosen.to_string_lossy(),
            "new".to_string(),
        );

        assert!(result.is_ok(), "{result:?}");
        assert!(chosen.exists());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[cfg(unix)]
    #[test]
    fn a_source_replaced_by_a_symlink_is_rejected() {
        use std::os::unix::fs::symlink;

        let dir = fresh_dir("kindclip-paths-source-swap");
        let chosen = dir.join("chosen.db");
        let foreign = dir.join("foreign.db");
        std::fs::write(&chosen, "x").unwrap();
        std::fs::write(&foreign, "x").unwrap();
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupSource, &chosen)
            .unwrap();
        std::fs::remove_file(&chosen).unwrap();
        symlink(&foreign, &chosen).unwrap();

        assert!(grants.require(PathUse::BackupSource, &chosen).is_err());
        std::fs::remove_dir_all(&dir).ok();
    }
}
