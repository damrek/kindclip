# AGENTS.md

kindclip is a Tauri 2 desktop app for Kindle `My Clippings.txt`: a Svelte 5 +
TypeScript UI in `src/`, a Rust shell in `src-tauri/`, and a pure parser crate in
`crates/clippings-parser/`. Package manager: npm (Node `^22.22.2 || ^24.15.0 || >=26`).

## Run and gate

- Run the app with `npx tauri dev`. `npm run dev` alone has no Tauri IPC bridge.
- Run `npm run build` before **any** `cargo build`/`test` on a clean tree: `dist/`
  is gitignored and `generate_context!` validates `frontendDist` at compile time.
- Frontend gates: `npm run verify` (check + lint + test + comment ratchet, run in
  parallel). Rust gates: `cargo fmt --all -- --check`,
  `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`.

## Rules that apply to every edit

- **No new comments.** The ratchet in `.comments-baseline.json` may only shrink.
  After deleting a comment, run `npm run comments:update`.
- **Every UI string goes through `src/shared/i18n/`** (logic in `index.ts`, translations in one `<locale>.json` per locale) in all five locales — `es`
  (default), `en`, `fr`, `de`, `it`; identical key sets, no empty values.

## Where to look next

Read these on demand — none is auto-loaded:

- [Commands](agent-docs/commands.md) — full command reference, single-test runners, coverage thresholds, toolchain versions.
- [Architecture](agent-docs/architecture.md) — layer boundaries, Tauri wiring, parser crate, docs site.
- [Conventions](agent-docs/conventions.md) — comments, i18n, migrations, error shape, path grants, injected deps.
- [Testing](agent-docs/testing.md) — Vitest environments, component and SQLite tests, a11y checks.
- [Releases](agent-docs/releases.md) — Conventional Commits to version bump, release files, signing.
- [Release bump skill](.opencode/skills/release-bump/SKILL.md) — sync docs, date changelog notes and bump the version.
- `MEMORY.md` — living project memory: verified gotchas and recurring fixes, updated as they are learned.
