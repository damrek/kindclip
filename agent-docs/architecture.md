# Architecture

## Layers

- **Frontend** (`src/`): Svelte 5 + TypeScript owns the UI and all application
  SQL. `src/App.svelte` orchestrates at the top. Feature code lives in
  `src/features/<feature>/`: Svelte components beside their pure helpers, with
  rune-based state and orchestration in `state/*.svelte.ts`. Code shared by two
  or more features lives in `src/shared/` (`components/`, `db/`, `state/`, and
  root utilities).
- **Deferred destructive actions**: `src/shared/state/undo.svelte.ts` owns one
  pending action at a time. Features schedule the write through `UndoPort`
  instead of running it immediately; the root-mounted `UndoToast` shows a
  five-second countdown, undo restores the optimistic state, and the write
  commits on expiry or when another action supersedes it. Conflicting edits call
  `commitKey(key)` first so ordering stays deterministic.
- **`src/shared/db/`** is the only frontend place with SQL. It calls
  `tauri-plugin-sql` through the `DbPort` seam, and everything imports from the
  `src/shared/db` barrel, never a submodule. On the Rust side, only the reminder
  scheduler and the backup command's `VACUUM INTO` execute SQL.
- **Rust** (`src-tauri/`): the Tauri 2 shell owns file I/O plus import/export and
  backup commands, not the rest of the application data. Commands reject with
  `{ code, message }` (`CommandError`), which the frontend formats with
  `describeError`/`commandError`.
- **`crates/clippings-parser/`**: a pure parser with no Tauri dependency, shared
  by the Rust import command and its own tests. Fixtures live in `tests/fixtures/`.

## Where the data lives

- SQLite via `tauri-plugin-sql`; the database is `kindclip.db` in the per-OS
  config dir for identifier `app.kindclip`. Debug builds use `kindclip-dev.db`
  (and `backups-dev/`) so development migrations never touch an installed
  library. The app opens one shared connection, runs migrations on first load,
  backfills search folding, and a restore closes and reopens it.

## Rust-owned subsystems

- **Reminder delivery** lives in `src-tauri/src/reminders.rs`, not the frontend.
  It is the one exception to the frontend owning application SQL: it polls every
  second against the plugin-sql pool, marks `notified_at` before showing the
  notification, and emits `reminders-delivered` so the UI refreshes. The pool
  only exists after the frontend calls `Database.load`, so delivery starts one
  tick after boot. The frontend only schedules and lists.
- **Tray**: built in Rust; its labels arrive through `set_tray_labels`, because
  Rust never owns UI language. Close-to-tray is opt-in: only while
  `prefs.closeToTray` is on and the tray exists does closing hide the window;
  otherwise the window is destroyed and the app quits. A second launch goes
  through `tauri-plugin-single-instance` (registered first) and shows the
  running window instead of starting another process and tray icon.
- **Window geometry**: `src-tauri/src/window_geometry.rs` validates against the
  work area because `tauri-plugin-window-state` cannot restore the main window
  alone on Linux (it saves the decorated GTK surface size but `set_size` takes
  the content size, so the window grows by the shadow/titlebar each launch;
  upstream `tauri-apps/plugins-workspace#3553`). Its restore is skipped and the
  decoration extent compensated.
- **Autostart**: opt-in (`set_autostart`), launches the app with `--hidden`, and
  Linux registers it through the autostart plugin's desktop entry.

## Docs site

- `docs/` is the hand-written GitHub Pages site, published as-is with no build
  step; edit its HTML and CSS directly. It is dark-first with its own Tokyo Night
  tokens in `docs/site.css` and a light variant via `data-theme="light"`; the
  remembered choice is the `kindclip-site-theme` localStorage key.
