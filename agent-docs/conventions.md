# Conventions

## Comments

- Comments are banned except for the per-file allowance in
  `.comments-baseline.json`, which may only shrink. New comments fail `npm run
  lint` (JS/TS/Svelte) or `npm run comments` (Rust, SQL, CSS, HTML, YAML, TOML,
  shell). After deleting a comment run `npm run comments:update`; the baseline
  must shrink too or the gate fails. Never run `scripts/comments.mjs --init` here.
- Tool directives (`@vitest-environment`, `svelte-ignore`, `eslint-disable`,
  `@ts-expect-error`, `<reference>`) are not treated as comments.

## i18n

- Every UI string goes through `src/shared/i18n/` (logic in `index.ts`, one `<locale>.json` per locale) in five locales — `es`
  (default), `en`, `fr`, `de`, `it`. Every locale needs identical keys and no
  empty values.
- Plural keys such as `library.confirmDeleteTag` rely on `translate` seeing a
  numeric `params.count`; pass the number, not a preformatted string, or the
  plural variant is skipped and the placeholder stays literal.
- Native dialogs are no exception: `tauriImportDeps(t)` receives the active
  translate function for the picker title and filter name.

## Database and migrations

- Migrations are append-only numbered files in `src-tauri/migrations/`,
  registered in the migration vector in `src-tauri/src/lib.rs`. Never edit an
  applied migration. When a query depends on a new migration, add it to the
  SQLite test's migration list.
- Application SQL belongs only in `src/shared/db/`, except the Rust reminder
  scheduler (`src-tauri/src/reminders.rs`), which must survive a hidden window,
  and the Rust backup command's `VACUUM INTO` (`src-tauri/src/commands/backup.rs`).

## Tauri surface

- New commands go in `invoke_handler!` in `src-tauri/src/lib.rs`. A new plugin
  also needs its permissions in `src-tauri/capabilities/default.json`; a missing
  capability fails at runtime, not at build time.

## Filesystem safety

- Filesystem commands never trust a webview path: the native dialog runs in Rust
  through `pick_path`, which records the chosen path as a grant in `PathGrants`
  (`src-tauri/src/commands/paths.rs`). A command names its purpose (`PathUse`)
  and calls `PathGrants::check`; `parse_clippings_file`, `write_export_file`,
  `check_export_targets`, `write_export_files`, `write_backup_file`,
  `clear_backup_target`, `validate_backup_file` and `restore_database_file`
  reject a target outside it.
- The grant store owns the source map: a path dropped on the window is an import
  source, and a snapshot listed by `list_auto_backups` is a backup source. A
  dialog pick replaces the previous grant for its purpose; source grants
  accumulate for the session.
- Native drops are granted from `Builder::on_window_event`
  (`WindowEvent::DragDrop`, not the webview event, for config-created windows).
  `capabilities/default.json` must keep `core:window:allow-destroy` beside
  `core:window:allow-hide`; a missing one fails only at runtime and leaves the
  close button dead.

## Injected dependencies

- Pure modules accept injected dependencies (`DbPort`, `tauriImportDeps()`,
  `DbLocationDeps`) so most tests run in the node environment.

## Best-effort side effects

- Logging and localStorage are best-effort: failures are swallowed so they never
  break the operation. Logs never include clipping text, notes or queries.

## Design tokens

- Styling tokens live in `src/app.css`: semantic palette colors, typography
  (`--text-micro`, `--text-caption`, `--text-small`, `--text-ui`, `--text-editor`,
  `--text-quote`, `--text-code`, `--tracking-caps`), radii (`--radius-chip`,
  `--radius-control`) and `--control-size` for icon buttons.
- Components use those tokens instead of arbitrary `text-[…]`, `rounded-[…]` or
  numeric spacing/dimension utilities; intentional layout caps (dialog `max-h`,
  container widths, offsets) stay arbitrary. `src/shared/design-tokens.test.ts`
  enforces the guard.
- Typography tokens are rem/em so the root font-size preference scales them.
- `data-mode` controls light vs dark, `data-palette` selects the palette and
  `data-density` selects the list spacing scale.

## UI patterns

- Preferences is one wide modal with a vertical `tablist` (General, Appearance,
  Data, Shortcuts), grouped setting rows (icon, title, trailing control) and a
  search box that filters options across panes. The shortcut list has its own
  pane, and `?` opens Preferences there instead of a separate dialog.
- Anything that must stay reachable while a modal is open carries
  `data-focus-trap-include`; the trap stack in `src/shared/focus.ts` includes
  those nodes. The root `UndoToast` uses it so undo works with a confirmation
  dialog still open.
- Destructive actions with undo schedule through the shared `UndoPort`
  (`src/shared/state/undo.svelte.ts`) and hide affected rows optimistically via
  hidden-id props instead of writing before the countdown ends.
