# Testing

- Tests are co-located as `*.test.ts`.
- Vitest defaults to the node environment, runs on threads, and persists its
  module cache in `node_modules` (a reinstall invalidates it naturally).
- A component test opts into jsdom with `// @vitest-environment jsdom` as its
  first line and uses `src/test/component.ts` (`installDomStubs`, `testI18n`).
  Cleanup is manual because `autoCleanup` is off.
- Dialogs also run `axe-core` structural checks through `src/test/a11y.ts`
  (color contrast is off because jsdom has no canvas), and `app.css` disables
  motion under `prefers-reduced-motion`.
- `src/shared/design-tokens.test.ts` parses `src/app.css` to pin the typography,
  radius and control-size token values and scans `.svelte` sources for arbitrary
  typography, radius and spacing/dimension utilities.
- `src/shared/db/db.test.ts` covers pure helpers and racing rename paths with a
  fake `DbPort`; `src/shared/db/db.sqlite.test.ts` runs real SQL through
  `src/test/sqlite.ts`, which replays `src-tauri/migrations` into `node:sqlite`.
  Use the latter for SQL behavior.
- `src/test/sqlite.ts` binds `$N` by name like sqlx, so a repeated name reuses
  one value. Batched inserts whose names are exactly 1..N are rewritten to
  positional `?`, because node:sqlite resolves large named-parameter objects
  extremely slowly.
