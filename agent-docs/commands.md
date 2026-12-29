# Commands

## Toolchain

- npm is the package manager. Node `^22.22.2 || ^24.15.0 || >=26`; stable Rust
  (edition 2021, Cargo workspace with `src-tauri` and `crates/clippings-parser`).
- Frontend: Svelte 5 (runes), TypeScript 5.9 (`strict`, `noUnusedLocals`,
  `noUnusedParameters`), Vite 8, Tailwind CSS 4 via the Vite plugin.
- Tests and lint: Vitest 5 with Testing Library + jsdom; ESLint flat config and
  `svelte-check`; rustfmt and clippy.
- Tauri plugins: single-instance, dialog, clipboard-manager, opener, log,
  notification, updater, process, sql, window-state, autostart (Rust-side only);
  the tray uses the `tray-icon` feature.
- Linux system packages are listed in the README.

## Dev and build

- `npm install` — restore dependencies.
- `npx tauri dev` — run the app. `npm run dev` alone serves the UI and shows a
  message instead of running the app; there is no Tauri IPC bridge.
- `npm run build` — `vite build`. Must run before **any** `cargo build`/`test` on
  a clean tree: `dist/` is gitignored and `generate_context!` validates
  `frontendDist` at compile time.

## Quality gates

- `npm run verify` — runs `check`, `lint`, `test`, and `comments` in parallel. It
  does not build and does not cover Rust.
- Rust gates:
  - `cargo fmt --all -- --check`
  - `cargo clippy --workspace --all-targets -- -D warnings`
  - `cargo test --workspace`

## Single tests

- One frontend file: `npx vitest run src/shared/db/db.test.ts`
- One frontend test by name: `npx vitest run -t "test name"`
- One crate: `cargo test -p clippings-parser`
- One kindclip module (append a test-name filter): `cargo test -p kindclip commands::`

## Coverage

- `npm run coverage` is on demand and **not** part of `verify`: instrumentation
  costs more than the gate saves. CI's ubuntu leg runs it.
- Thresholds live in `vite.config.ts`: global 60/55/55/60 and `src/shared/**`
  85/80/75/85 (statements/branches/functions/lines). The run fails below them.
