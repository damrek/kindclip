# Releases

## Version bump

- Commit titles are Conventional Commits and drive the bump: `feat` → minor;
  `fix`/`perf`/`refactor` → patch; `!`/`BREAKING CHANGE` → major. `chore`,
  `docs`, `ci` and test-only commits alone ship nothing.
- A release commit updates `package.json`, `package-lock.json`,
  `src-tauri/tauri.conf.json`, both `Cargo.toml` files, `Cargo.lock`, the
  `data-release-version` badge in `docs/index.html`, and adds the `CHANGELOG.md`
  section (user-visible entries only).
- The release workflow refuses a tag whose version disagrees with the four
  checked version files. It recomputes the bump from commits since the last tag,
  so the release commit must be the branch's last change: a `feat`/`fix` after a
  `chore(release)` needs a new version with the changelog section rewritten, not
  a second section. `src/shared/release-version.test.ts` pins both lockfiles and the
  docs badge to `package.json`, so the next drift fails a test.

## Signing and updates

- Signing a local release needs `TAURI_SIGNING_PRIVATE_KEY` and
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; never commit their values. The public key
  is embedded in `tauri.conf.json`.
- The update dialog takes a pending release's notes from `latest.json` and the
  running version's changelog from the bundled `CHANGELOG.md`; the updater
  returns no notes when no newer version exists.

## Tested text

- `.github/workflows/*.yml` and `tauri.conf.json` are asserted textually by
  `src/shared/ci-workflows.test.ts`; update that test with workflow changes.
  `src/shared/comment-ratchet.test.ts` guards the comment tooling.
- The PR template asks for a one-line user-facing release note; it becomes the
  CHANGELOG entry at release time.
