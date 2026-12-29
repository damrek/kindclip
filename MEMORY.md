# MEMORY.md

Durable, verified project memory: decisions and gotchas that are costly to
rediscover. Rules, commands and how-to reference live in `agent-docs/`; this file
records only the why and the failure modes. Keep it short, and correct it when
the code contradicts it.

## Decisions

- The Svelte 5 frontend owns the UI and all application SQL; Rust owns file I/O
  plus import/export/backup. The Rust reminder scheduler is the deliberate
  exception, because delivery must survive a hidden window.
- No router or state library: `src/App.svelte` orchestrates, feature code lives
  in `src/features/<feature>/` (state in `state/*.svelte.ts`), and code used by
  two or more features lives in `src/shared/`.
- Destructive actions share one `UndoController` (`src/shared/state/undo.svelte.ts`)
  and root `UndoToast`: writes stay deferred for five seconds, undo restores the
  optimistic state, and a superseding action or conflicting edit commits the
  pending one first (`commitKey`). This is why rows hide through hidden-id props
  instead of being removed from state before the write.
- No Prettier and no `tailwind.config`; Tailwind CSS 4 runs through the Vite
  plugin.
- `docs/` is the hand-written GitHub Pages site, published as-is with no build.
- Design tokens live in `src/app.css`: semantic palette colors plus typography
  (`--text-*`), radii (`--radius-*`) and `--control-size`.
  `src/shared/design-tokens.test.ts` guards against arbitrary font-size, radius
  and spacing/dimension utilities returning to components.
- Signing keys (`TAURI_SIGNING_PRIVATE_KEY*`) are never committed; only the
  public key is embedded in `tauri.conf.json`.
- The workspace dev profile keeps `line-tables-only` debug info for workspace
  crates and drops it for dependencies (`Cargo.toml`). Dependency debug info was
  the cold-build bottleneck: `cargo build --timings` dropped from 86s to 76s and
  the `kindclip` lib from 10.7s to 6.0s. Release builds use a separate profile.
- `odd/`, `.atl/`, `.svelte-check/` and logs are local or generated — never treat
  them as source.

## Gotchas

- `dist/` is gitignored; a missing build makes Rust compilation fail before any
  test runs, so run `npm run build` before cargo.
- A missing Tauri capability fails at runtime, not at build time.
- The window-state plugin cannot restore the main window alone on Linux
  (decorated GTK size vs content size), so its restore is skipped and
  `window_geometry.rs` compensates.
- Close-to-tray must keep `core:window:allow-destroy` beside `allow-hide`; a
  missing capability leaves the close button dead at runtime.
- `tauri-plugin-single-instance` must stay the first plugin registered. Its
  second-launch callback shows the running window; without it, opening the app
  again while it sits in the tray creates a second process and tray icon.
- The release workflow recomputes the bump from commits since the last tag, so
  the release commit must be the branch's last change; a later `feat`/`fix`
  needs a new version with the changelog section rewritten, not a second
  section.
- Dev builds must keep their own database (`kindclip-dev.db`) and auto-backup
  folder (`backups-dev/`). `sqlx` rejects a database whose `_sqlx_migrations`
  version is unknown to the running binary (`VersionMissing`), so a dev-only
  migration on the shared file stops an older installed release from opening.
- Reminder delivery starts one tick after boot: the plugin-sql pool only exists
  after the frontend calls `Database.load`.
- A path grant binds a directory entry (canonical parent plus file name), with
  the resolved target only as a second check. Matching on the canonical target
  alone lets a grant on a symlink authorise its target; requiring the path to
  still exist refuses a save target deleted after the pick.
- Path-granted commands run on blocking threads by cloning `PathGrants`; its
  `Arc<Mutex<Grants>>` keeps dialog, drop and snapshot grants in one shared
  store. A plain mutex would make each cloned command copy a separate grant set.
- `npm run dev` alone shows a placeholder instead of the app; use `npx tauri dev`.
- The font-size preference scales the root font, so rem-sized UI (`w-56`, `text-sm`)
  grows with it; px constants used to size or place such UI drift at every
  non-default scale. Anchor popovers to trigger edges or derive pixels from the
  root font size — never hardcode the rendered width. Typography, radius and
  control-size tokens are rem-based so they follow the preference.
- Stubbing `window.getComputedStyle` with a bare `{ fontSize }` breaks Testing
  Library's role queries: the a11y name computation calls
  `style.getPropertyValue`. Return a stub that also exposes `getPropertyValue`.
- `translate` only selects a plural key's `.one` variant when `params.count` is a
  number. Passing a preformatted count string left `{count}` literal in the tag
  deletion confirmation; plural templates receive the raw number.
