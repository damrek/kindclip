---
name: release-bump
description: "Trigger: bump version, release bump, unreleased notes, release commit. Sync docs and bump the kindclip release version."
license: Apache-2.0
metadata:
  author: "damrek"
  version: "1.0"
---

# Release Bump

## Activation Contract

Load when asked to bump the project version, turn unreleased changelog notes into a
dated release, or prepare a release commit.

## Hard Rules

- Follow `agent-docs/releases.md` as the normative source.
- Derive the bump from Conventional Commits since the last tag: `feat` → minor;
  `fix`/`perf`/`refactor` → patch; `!`/`BREAKING CHANGE` → major. `chore`, `docs`,
  `ci` and test-only commits alone ship nothing.
- List only user-visible behavior in `CHANGELOG.md`; never add CI, tests, tooling
  or pure refactors as entries.
- Use today's date (`YYYY-MM-DD`) for the new changelog heading.
- Never touch signing keys, screenshots or release assets. Do not commit unless
  the user asks.

## Decision Gates

| Commits since last tag | Version change |
| --- | --- |
| At least one `feat` | minor: `X.Y.0` |
| Only `fix`/`perf`/`refactor` | patch: `X.Y.Z` |
| Breaking change | major: `X.0.0` |
| Only `chore`/`docs`/`ci`/tests | no bump: report and stop |
| Ambiguous | report commits and ask one question |

## Execution Steps

1. Run `git describe --tags --abbrev=0` and `git log --oneline <tag>..HEAD`.
   Classify every commit and decide the target version with the gate table.
2. Audit docs against branch changes: `README.md`, `MEMORY.md`, `agent-docs/*.md`,
   `AGENTS.md` and `docs/index.html`. Update stale paths, features, commands or
   version text. Leave app screenshots to the user.
3. Update `CHANGELOG.md`: review `[Unreleased]`, add any missing user-visible
   entries from the commits, and rename the heading to
   `## [<version>] - <today>`.
4. Set the new version in `package.json`, `package-lock.json` (root and
   `packages[""]`), `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
   `crates/clippings-parser/Cargo.toml`, both workspace entries in `Cargo.lock`,
   and the `data-release-version` badge and label in `docs/index.html`.
5. Set `docs/sitemap.xml` `<lastmod>` to today when `docs/index.html` changed.
6. Run `npx vitest run src/shared/release-version.test.ts`; run `npm run verify`
   when code or config beyond release metadata changed.
7. If the user asked to commit, commit all release changes as
   `chore(release): v<version>` without AI attribution. The release commit must
   be the branch's last change; never push or open a PR unless asked.

## Output Contract

Report: version transition and bump rationale, files updated, changelog entries
added or moved, checks observed (`<command>: <result>`), and commit hash or that
changes remain uncommitted. Name any docs or assets left for manual follow-up.

## References

- `agent-docs/releases.md`
- `agent-docs/commands.md`
- `CHANGELOG.md`
- `src/shared/release-version.test.ts`
