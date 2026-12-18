use std::path::Path;
use std::time::Duration;

use rusqlite::{Connection, OpenFlags};
use tauri::State;

use super::diagnostics::db_path;
use super::{CommandError, PathGrants, PathUse};

/// Every SQLite database starts with this 16-byte header.
const SQLITE_MAGIC: &[u8] = b"SQLite format 3\0";

/// Check that `path` is a regular file with the SQLite header and return its
/// size. Rejecting the file before plugin-sql loads it keeps a wrong path from
/// being silently created as an empty database.
pub(crate) fn read_sqlite_magic(path: &Path) -> Result<u64, String> {
    use std::io::Read;

    let metadata = std::fs::metadata(path)
        .map_err(|err| format!("cannot read file '{}': {err}", path.display()))?;
    if !metadata.is_file() {
        return Err(format!("'{}' is not a file", path.display()));
    }
    let mut file = std::fs::File::open(path)
        .map_err(|err| format!("cannot read file '{}': {err}", path.display()))?;
    let mut header = [0u8; 16];
    if file.read_exact(&mut header).is_err() || header.as_slice() != SQLITE_MAGIC {
        return Err(format!("'{}' is not a SQLite database", path.display()));
    }
    Ok(metadata.len())
}

#[tauri::command]
pub async fn validate_backup_file(
    grants: State<'_, PathGrants>,
    path: String,
) -> Result<u64, CommandError> {
    let grants = grants.inner().clone();
    super::run_blocking("invalid-backup", move || {
        validate_backup_file_at(&grants, &path)
    })
    .await
}

pub(crate) fn validate_backup_file_at(
    grants: &PathGrants,
    path: &str,
) -> Result<u64, CommandError> {
    grants.check(PathUse::BackupSource, Path::new(path), "invalid-backup")?;
    let size = read_sqlite_magic(Path::new(path)).map_err(|err| {
        log::warn!("backup: rejected '{path}': {err}");
        CommandError::new("invalid-backup", err)
    })?;
    log::info!("backup: validated '{path}' ({size} bytes)");
    Ok(size)
}

/// Remove the target of a new backup so `VACUUM INTO` can write it.
///
/// The native save dialog already asked the user to confirm an overwrite;
/// this only clears a regular file or accepts a path that does not exist yet.
#[tauri::command]
pub async fn clear_backup_target(
    grants: State<'_, PathGrants>,
    path: String,
) -> Result<(), CommandError> {
    let grants = grants.inner().clone();
    super::run_blocking("backup-target", move || {
        clear_backup_target_at(&grants, &path)
    })
    .await
}

pub(crate) fn clear_backup_target_at(grants: &PathGrants, path: &str) -> Result<(), CommandError> {
    let target = Path::new(path);
    grants.check(PathUse::BackupTarget, target, "backup-target")?;
    match std::fs::symlink_metadata(target) {
        Ok(metadata) if !metadata.is_file() => {
            return Err(CommandError::new(
                "backup-target",
                format!("'{}' is not a regular file", target.display()),
            ));
        }
        Ok(_) => {}
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
        Err(err) => {
            return Err(CommandError::new(
                "backup-target",
                format!("cannot inspect '{}': {err}", target.display()),
            ));
        }
    }
    match std::fs::remove_file(target) {
        Ok(()) => {
            log::info!("backup: cleared existing target '{}'", target.display());
            Ok(())
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(err) => {
            log::warn!("backup: cannot clear '{}': {err}", target.display());
            Err(CommandError::new(
                "backup-target",
                format!("cannot clear '{}': {err}", target.display()),
            ))
        }
    }
}

#[tauri::command]
pub async fn write_backup_file(
    app: tauri::AppHandle,
    grants: State<'_, PathGrants>,
    path: String,
) -> Result<(), CommandError> {
    let grants = grants.inner().clone();
    super::run_blocking("backup", move || {
        let source = db_path(&app).map_err(|err| CommandError::new("diagnostics", err))?;
        write_backup_file_at(&grants, &source, &path)
    })
    .await
}

pub(crate) fn write_backup_file_at(
    grants: &PathGrants,
    source: &str,
    path: &str,
) -> Result<(), CommandError> {
    grants.check(PathUse::BackupTarget, Path::new(path), "backup")?;
    if std::fs::symlink_metadata(path)
        .map(|meta| meta.file_type().is_symlink())
        .unwrap_or(false)
    {
        return Err(CommandError::new(
            "backup",
            format!("'{path}' is a symbolic link"),
        ));
    }
    let conn = Connection::open_with_flags(source, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|err| CommandError::new("backup", format!("cannot open database: {err}")))?;
    conn.busy_timeout(Duration::from_secs(5))
        .map_err(|err| CommandError::new("backup", format!("cannot open database: {err}")))?;
    conn.execute("VACUUM INTO ?1", [path]).map_err(|err| {
        log::warn!("backup: cannot write '{path}': {err}");
        CommandError::new("backup", format!("cannot write backup '{path}': {err}"))
    })?;
    log::info!("backup: wrote snapshot to '{path}'");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::test_support::{backup_dir, write_sqlite};

    fn write_real_database(path: &Path, note: &str) {
        let conn = rusqlite::Connection::open(path).unwrap();
        conn.execute("CREATE TABLE clippings (note TEXT)", [])
            .unwrap();
        conn.execute("INSERT INTO clippings (note) VALUES (?1)", [note])
            .unwrap();
    }

    #[test]
    fn validate_backup_file_accepts_a_sqlite_file() {
        let dir = backup_dir("validate-ok");
        let path = dir.join("backup.db");
        write_sqlite(&path, b"payload");
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::BackupSource, &path).unwrap();
        let size = validate_backup_file_at(&grants, &path.to_string_lossy()).unwrap();
        assert_eq!(size, 23);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn validate_backup_file_rejects_a_text_file() {
        let dir = backup_dir("validate-text");
        let path = dir.join("notes.txt");
        std::fs::write(&path, b"not a database at all").unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::BackupSource, &path).unwrap();
        let error = validate_backup_file_at(&grants, &path.to_string_lossy()).unwrap_err();
        assert!(error.message.contains("SQLite"), "{error}");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn validate_backup_file_rejects_a_file_outside_the_grant() {
        let dir = backup_dir("validate-foreign");
        let chosen = dir.join("chosen.db");
        let foreign = dir.join("foreign.db");
        write_sqlite(&chosen, b"chosen");
        write_sqlite(&foreign, b"foreign");
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupSource, &chosen)
            .unwrap();

        let error = validate_backup_file_at(&grants, &foreign.to_string_lossy()).unwrap_err();

        assert!(error.message.contains("is not the file chosen"), "{error}");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn validate_backup_file_rejects_a_missing_file() {
        let dir = backup_dir("validate-missing");
        let path = dir.join("definitely-missing.db");
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::BackupSource, &path).unwrap();
        let error = validate_backup_file_at(&grants, &path.to_string_lossy()).unwrap_err();
        assert!(error.message.contains("cannot read file"), "{error}");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn clear_backup_target_removes_an_existing_file() {
        let dir = backup_dir("clear-existing");
        let path = dir.join("backup.db");
        std::fs::write(&path, b"old").unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::BackupTarget, &path).unwrap();
        clear_backup_target_at(&grants, &path.to_string_lossy()).unwrap();
        assert!(!path.exists());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn clear_backup_target_accepts_a_missing_file() {
        let dir = backup_dir("clear-missing");
        let path = dir.join("backup.db");
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::BackupTarget, &path).unwrap();
        clear_backup_target_at(&grants, &path.to_string_lossy()).unwrap();
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn clear_backup_target_rejects_a_file_outside_the_dialog_grant() {
        let dir = backup_dir("clear-foreign");
        let chosen = dir.join("chosen.db");
        let foreign = dir.join("foreign.db");
        std::fs::write(&foreign, b"keep").unwrap();
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupTarget, &chosen)
            .unwrap();

        let result = clear_backup_target_at(&grants, &foreign.to_string_lossy());

        assert!(result.is_err());
        assert_eq!(std::fs::read(&foreign).unwrap(), b"keep");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn clear_backup_target_rejects_a_directory_target() {
        let dir = backup_dir("clear-directory");
        let target = dir.join("folder.db");
        std::fs::create_dir_all(&target).unwrap();
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupTarget, &target)
            .unwrap();

        let result = clear_backup_target_at(&grants, &target.to_string_lossy());

        assert!(result.is_err());
        assert!(target.is_dir());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[cfg(unix)]
    #[test]
    fn clear_backup_target_rejects_a_symlink_target() {
        use std::os::unix::fs::symlink;

        let dir = backup_dir("clear-symlink");
        let file = dir.join("real.db");
        std::fs::write(&file, b"keep").unwrap();
        let link = dir.join("link.db");
        symlink(&file, &link).unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::BackupTarget, &link).unwrap();

        let result = clear_backup_target_at(&grants, &link.to_string_lossy());

        assert!(result.is_err());
        assert!(link.exists());
        assert_eq!(std::fs::read(&file).unwrap(), b"keep");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn write_backup_file_writes_a_snapshot_of_the_database() {
        let dir = backup_dir("write-ok");
        let db = dir.join("live.db");
        write_real_database(&db, "hi");
        let target = dir.join("snapshot.db");
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupTarget, &target)
            .unwrap();

        write_backup_file_at(&grants, &db.to_string_lossy(), &target.to_string_lossy()).unwrap();

        assert!(read_sqlite_magic(&target).is_ok());
        let snapshot = rusqlite::Connection::open(&target).unwrap();
        let count: i64 = snapshot
            .query_row("SELECT COUNT(*) FROM clippings", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 1);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn write_backup_file_rejects_a_target_outside_the_dialog_grant() {
        let dir = backup_dir("write-foreign");
        let db = dir.join("live.db");
        write_real_database(&db, "hi");
        let chosen = dir.join("chosen.db");
        let foreign = dir.join("foreign.db");
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupTarget, &chosen)
            .unwrap();

        let result =
            write_backup_file_at(&grants, &db.to_string_lossy(), &foreign.to_string_lossy());

        assert!(result.is_err());
        assert!(!foreign.exists());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[cfg(unix)]
    #[test]
    fn write_backup_file_rejects_a_symlink_target() {
        use std::os::unix::fs::symlink;

        let dir = backup_dir("write-symlink");
        let db = dir.join("live.db");
        write_real_database(&db, "hi");
        let real = dir.join("real.db");
        std::fs::write(&real, b"keep").unwrap();
        let link = dir.join("link.db");
        symlink(&real, &link).unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::BackupTarget, &link).unwrap();

        let result = write_backup_file_at(&grants, &db.to_string_lossy(), &link.to_string_lossy());

        assert!(result.is_err());
        assert_eq!(std::fs::read(&real).unwrap(), b"keep");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn write_backup_file_rejects_an_existing_target() {
        let dir = backup_dir("write-existing");
        let db = dir.join("live.db");
        write_real_database(&db, "hi");
        let target = dir.join("snapshot.db");
        std::fs::write(&target, b"keep").unwrap();
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupTarget, &target)
            .unwrap();

        let result =
            write_backup_file_at(&grants, &db.to_string_lossy(), &target.to_string_lossy());

        assert!(result.is_err());
        assert_eq!(std::fs::read(&target).unwrap(), b"keep");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn write_backup_file_accepts_the_prepared_auto_backup_temp() {
        let dir = backup_dir("write-auto-temp");
        let db = dir.join("live.db");
        write_real_database(&db, "hi");
        let temp = dir.join("kindclip-auto-123-456.tmp");
        let grants = PathGrants::default();
        grants.grant_offered(PathUse::BackupTarget, std::slice::from_ref(&temp));

        write_backup_file_at(&grants, &db.to_string_lossy(), &temp.to_string_lossy()).unwrap();

        assert!(read_sqlite_magic(&temp).is_ok());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn probe_write_backup_rejects_without_any_grant() {
        let dir = backup_dir("probe-write-nogrant");
        let db = dir.join("live.db");
        write_real_database(&db, "hi");
        let target = dir.join("anywhere.db");

        let result = write_backup_file_at(
            &PathGrants::default(),
            &db.to_string_lossy(),
            &target.to_string_lossy(),
        );

        let error = result.unwrap_err();
        assert!(
            error
                .message
                .contains("is not the file chosen in the backup dialog"),
            "{error}"
        );
        assert!(!target.exists());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn probe_import_and_backup_source_grants_do_not_authorise_a_write() {
        let dir = backup_dir("probe-write-crossuse");
        let db = dir.join("live.db");
        write_real_database(&db, "hi");
        let target = dir.join("listed.db");
        let grants = PathGrants::default();
        grants.grant_dropped(std::slice::from_ref(&target));
        grants.grant_snapshots(std::slice::from_ref(&target));

        let result =
            write_backup_file_at(&grants, &db.to_string_lossy(), &target.to_string_lossy());

        let error = result.unwrap_err();
        assert!(
            error
                .message
                .contains("is not the file chosen in the backup dialog"),
            "{error}"
        );
        assert!(!target.exists());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn probe_offered_auto_temp_does_not_authorise_the_dated_final_path() {
        let dir = backup_dir("probe-write-offer-boundary");
        let db = dir.join("live.db");
        write_real_database(&db, "hi");
        let temp = dir.join("kindclip-auto-123-456.tmp");
        let final_path = dir.join("kindclip-backup-2026-12-05.db");
        let grants = PathGrants::default();
        grants.grant_offered(PathUse::BackupTarget, std::slice::from_ref(&temp));

        let result = write_backup_file_at(
            &grants,
            &db.to_string_lossy(),
            &final_path.to_string_lossy(),
        );

        let error = result.unwrap_err();
        assert!(
            error
                .message
                .contains("is not the file chosen in the backup dialog"),
            "{error}"
        );
        assert!(!final_path.exists());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn probe_rejected_write_leaves_the_live_database_byte_identical() {
        let dir = backup_dir("probe-write-invariant");
        let db = dir.join("live.db");
        write_real_database(&db, "hi");
        let before = std::fs::read(&db).unwrap();
        let chosen = dir.join("chosen.db");
        let foreign = dir.join("foreign.db");
        let grants = PathGrants::default();
        grants
            .grant_for_test(PathUse::BackupTarget, &chosen)
            .unwrap();

        let result =
            write_backup_file_at(&grants, &db.to_string_lossy(), &foreign.to_string_lossy());

        assert!(result.is_err());
        assert_eq!(std::fs::read(&db).unwrap(), before);
        assert!(!foreign.exists());
        std::fs::remove_dir_all(&dir).ok();
    }
}
