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
- `src/lib/db.test.ts` mocks `@tauri-apps/plugin-sql`; `src/lib/db.sqlite.test.ts`
  replays its listed migrations through `node:sqlite`. Use the latter for SQL
  behavior.
