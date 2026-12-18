use std::path::Path;

use serde::Serialize;
use tauri::State;

use super::{CommandError, PathGrants, PathUse};
use sha2::{Digest, Sha256};

#[derive(Debug, Serialize)]
pub struct ParsedFile {
    pub path: String,
    pub file_hash: String,
    pub clippings: Vec<clippings_parser::Clipping>,
    /// Blocks the parser discarded; zero clippings with a non-zero count is
    /// still a successful read.
    pub skipped: usize,
}

/// Read `My Clippings.txt` from disk, hash it (dedupe key) and parse it.
#[tauri::command]
pub async fn parse_clippings_file(
    grants: State<'_, PathGrants>,
    path: String,
) -> Result<ParsedFile, CommandError> {
    let grants = grants.inner().clone();
    super::run_blocking("parse", move || parse_clippings_file_at(&grants, &path)).await
}

pub(crate) fn parse_clippings_file_at(
    grants: &PathGrants,
    path: &str,
) -> Result<ParsedFile, CommandError> {
    grants.check(PathUse::ImportFile, Path::new(path), "parse")?;
    let bytes = std::fs::read(path).map_err(|err| {
        log::warn!("import: cannot read '{path}': {err}");
        CommandError::new("parse", format!("cannot read file '{path}': {err}"))
    })?;
    let file_hash: String = Sha256::digest(&bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    let text = clippings_parser::decode_bytes(&bytes);
    let parsed = clippings_parser::parse_clippings_with_stats(&text);
    log::info!(
        "import: read '{path}' ({} bytes) into {} clippings with {} skipped blocks",
        bytes.len(),
        parsed.clippings.len(),
        parsed.skipped
    );
    Ok(ParsedFile {
        path: path.to_string(),
        file_hash,
        clippings: parsed.clippings,
        skipped: parsed.skipped,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commands::test_support::fresh_dir;

    #[test]
    fn parses_a_real_file_from_disk() {
        let path = std::env::temp_dir().join("kindclip-t4-test.txt");
        std::fs::write(
            &path,
            "Title (Author)\n- Your Highlight on page 1 | Location 1-2 | Added on Monday, January 6, 2020 10:15:00 AM\n\nHi.\n==========\n",
        )
        .unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::ImportFile, &path).unwrap();
        let parsed = parse_clippings_file_at(&grants, &path.to_string_lossy()).unwrap();
        assert_eq!(parsed.clippings.len(), 1);
        assert_eq!(parsed.clippings[0].title, "Title");
        assert_eq!(parsed.file_hash.len(), 64);
        assert_eq!(parsed.skipped, 0);
        std::fs::remove_file(&path).ok();
    }

    #[test]
    fn reports_skipped_blocks_next_to_the_clippings() {
        let path = std::env::temp_dir().join("kindclip-t1-skipped.txt");
        std::fs::write(
            &path,
            "Title (Author)\n- Your Highlight on page 1 | Location 1-2 | Added on Monday, January 6, 2020 10:15:00 AM\n\nHi.\n==========\n\
             broken block without a meta line\n==========\n\n==========\n",
        )
        .unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::ImportFile, &path).unwrap();
        let parsed = parse_clippings_file_at(&grants, &path.to_string_lossy()).unwrap();
        assert_eq!(parsed.clippings.len(), 1);
        assert_eq!(parsed.skipped, 1);
        std::fs::remove_file(&path).ok();
    }

    #[test]
    fn zero_clippings_with_skips_is_a_successful_result() {
        let path = std::env::temp_dir().join("kindclip-t1-all-skipped.txt");
        std::fs::write(
            &path,
            "broken block without a meta line\n==========\njust some text\n==========\n",
        )
        .unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::ImportFile, &path).unwrap();
        let parsed = parse_clippings_file_at(&grants, &path.to_string_lossy()).unwrap();
        assert!(parsed.clippings.is_empty());
        assert_eq!(parsed.skipped, 2);
        std::fs::remove_file(&path).ok();
    }

    #[test]
    fn missing_file_is_an_error() {
        let dir = fresh_dir("kindclip-t4-parse-missing");
        let path = dir.join("clippings.txt");
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::ImportFile, &path).unwrap();

        let error = parse_clippings_file_at(&grants, &path.to_string_lossy()).unwrap_err();

        assert!(error.message.contains("cannot read file"), "{error}");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn rejects_a_file_outside_the_dialog_grant() {
        let dir = fresh_dir("kindclip-t4-parse-grant");
        let chosen = dir.join("chosen.txt");
        let foreign = dir.join("foreign.txt");
        std::fs::write(&chosen, "chosen").unwrap();
        std::fs::write(&foreign, "secret").unwrap();
        let grants = PathGrants::default();
        grants.grant_for_test(PathUse::ImportFile, &chosen).unwrap();

        let result = parse_clippings_file_at(&grants, &foreign.to_string_lossy());

        assert!(result.is_err());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn accepts_a_file_dropped_on_the_window() {
        let dir = fresh_dir("kindclip-t4-parse-drop");
        let dropped = dir.join("My Clippings.txt");
        std::fs::write(
            &dropped,
            "Title (Author)\n- Your Highlight on page 1 | Location 1-2 | Added on Monday, January 6, 2020 10:15:00 AM\n\nHi.\n==========\n",
        )
        .unwrap();
        let grants = PathGrants::default();
        grants.grant_dropped(std::slice::from_ref(&dropped));

        let parsed = parse_clippings_file_at(&grants, &dropped.to_string_lossy()).unwrap();

        assert_eq!(parsed.clippings.len(), 1);
        std::fs::remove_dir_all(&dir).ok();
    }
}
