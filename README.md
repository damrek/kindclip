# <img src="src/assets/icon.png" width="32" height="32" alt="kindclip logo"> kindclip

Desktop viewer for your Kindle highlights. Import `My Clippings.txt`, search and
filter, organize, export, back up and schedule reminders. Local-only and native
on Windows, Linux and macOS.

**[https://damrek.github.io/kindclip/](https://damrek.github.io/kindclip/)** ·
screenshots, palettes and downloads.

![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?logo=tauri&logoColor=white)
![Svelte](https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-stable-000000?logo=rust&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white)

<p>
  <img src="docs/og.png" width="100%" alt="kindclip social card: the app in the Tokyo Night palette beside the tagline “Your Kindle highlights, finally in one place.”">
</p>

<details>
<summary>More screenshots</summary>

<p align="center">
  <img src="docs/screens/light_theme.png" width="49%" alt="kindclip in the light theme: an always-visible search field, a book sidebar with counts and one scrollbar, removable filter chips, and cards leading with the quote, the book and the date">
  <img src="docs/screens/dark_theme.png" width="49%" alt="kindclip in the Tokyo Night palette: the same library, with favorite, reading and overflow controls in each card's top-right corner">
</p>
<p align="center">
  <img src="docs/screens/dark_theme_inline_search.png" width="49%" alt="Search in the header: typing a word filters the list to two clippings and highlights every match, with active filters shown as removable chips">
  <img src="docs/screens/dark_theme_search.png" width="49%" alt="The global palette (Ctrl/Cmd+P) over the library, showing a matching clipping with the searched word highlighted">
</p>
<p align="center">
  <img src="docs/screens/dark_theme_stats.png" width="49%" alt="Reading stats dialog: clippings per year, a kind donut with counts and shares, and the top books">
  <img src="docs/screens/preferences.png" width="49%" alt="Preferences on the Data pane: daily backups, backup and restore, the database location and the logs folder">
</p>

</details>

## Usage

1. Install from [Releases](https://github.com/damrek/kindclip/releases/latest):
   `.AppImage`/`.deb` (Linux), `.exe` (Windows), `.dmg` (macOS); see [CHANGELOG.md](CHANGELOG.md).
2. Copy `documents/My Clippings.txt` from your Kindle.
3. **Import** → pick the file, or drag a `.txt` onto the window. Re-import any
   time: duplicates are skipped by content hash and new highlights are added.
4. Search and filter (`?` lists every shortcut), read a clipping, export the
   current view, or back up from **Preferences → Data**.

## Features

### Library

- **Import**: UTF-8/16 with BOM or mid-file, six date locales, highlights, notes
  and bookmarks; duplicates skipped by content hash. Drag & drop uses the same
  parse.
- **Find**: one search field for text, title and author, accent- and
  case-insensitive, every hit highlighted; filters for book, author, type, status
  and tag with removable chips.
- **Read**: full-window view, ←/→ to move and Esc back; notes edit inline with an
  **Edited** badge and reset to the original.
- **Organize**: favorites and tags, plus book rename, merge or delete with its
  clippings; one import can be undone.
- **Undo**: resetting a note, deleting a book, an imported file or a tag, and
  removing a reminder wait five seconds behind a countdown toast; undo restores
  the previous state, and the change commits when the countdown ends.
- **Stats**: totals, clippings per year, a kind donut and the top books.

### Workflow

- **Reminders**: a system notification per clipping (tonight, tomorrow, a week or
  an exact time), delivered from the tray and caught up on launch; removing one
  can be undone during its countdown.
- **Export**: the current view as Markdown, JSON or CSV, or one Obsidian-ready
  file per book.
- **Keyboard-first**: `?` lists every shortcut; `/`, `Ctrl/Cmd+K` and `Ctrl/Cmd+F`
  focus the search field, `Ctrl/Cmd+P` searches everything, `j`/`k` move, `Enter`
  reads, `Esc` closes one layer at a time.

### Data and safety

- **Backup**: verified snapshots from **Preferences → Data**, previewed before
  restore, plus daily copies with the newest seven kept.
- **Local only**: nothing leaves the machine; logs record paths, counts and
  errors, never clipping text or queries.

### Personalization

- **Appearance**: light plus seven dark palettes, five text sizes, three densities
  and Inter or the system font, every pair above 4.5:1.
- **Preferences**: search any setting by name; the dialog scales with the text
  size.
- **Languages**: five, Spanish by default, with a macOS-style shell over the
  native frame and remembered window state.

## Development

**Requirements**: Node.js `^22.22.2 || ^24.15.0 || >=26`, and a stable Rust toolchain.

```bash
# Linux build deps (Ubuntu)
sudo apt update && sudo apt install -y libwebkit2gtk-4.1-dev build-essential \
  curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev \
  librsvg2-dev patchelf

npm install
npx tauri dev                    # not `npm run dev`: no Tauri IPC bridge
npx tauri build                  # bundles land in target/release/bundle

npm run verify                   # check + lint + test + comment ratchet
cargo test --workspace
cargo clippy --workspace --all-targets
cargo fmt --all -- --check
```

Comments are banned outside the shrinking `.comments-baseline.json`; delete one and run
`npm run comments:update`. ESLint covers JS/TS/Svelte, `npm run comments` the rest.
Component tests opt into jsdom via `// @vitest-environment jsdom` and `src/test/component.ts`;
dialogs also run axe-core checks through `src/test/a11y.ts`.

CI runs on every PR and on `main` (docs-only pushes to `main` skip it); all three matrix
jobs are required and Ubuntu also runs `npm run coverage` with the floors in
`vite.config.ts`. Releases run from `workflow_dispatch` or a `v*` tag, refuse commits
outside `main` or mismatched versions,
build every platform and publish the CHANGELOG section. Windows ships NSIS `.exe` only;
macOS and Windows artifacts are unsigned (Gatekeeper/SmartScreen warnings).

## Structure

```
src/                        # Svelte 5 + Tailwind v4 frontend
  App.svelte                # shell: layout, dialogs and list orchestration
  features/                 # one folder per feature: components, helpers and state
  shared/                   # code used by two or more features
    db/                     # data layer split by entity
    state/                  # UndoController shared by features
    components/             # HighlightedText, Icon, Modal, ScrollFadeOverlay, Switch, UndoToast
src-tauri/
  src/                      # plugin/command registration, file I/O
  migrations/               # 001 init … 007 search indexes
  capabilities/             # least privilege: sql, dialog, clipboard, opener, log, notification, updater, process
crates/clippings-parser/    # pure My Clippings.txt parser (no Tauri deps)
```

## Database location

Resolved to the per-OS config dir (identifier `app.kindclip`):

| OS | Path |
|---|---|
| Linux | `~/.config/app.kindclip/kindclip.db` |
| Windows | `%APPDATA%\app.kindclip\kindclip.db` |
| macOS | `~/Library/Application Support/app.kindclip/kindclip.db` |

Delete the file to wipe the library and note edits, then re-import. Restores keep
`kindclip.db.before-restore`; daily snapshots live in `backups/`; logs open from **Preferences → Diagnostics**.

Debug builds (`npx tauri dev`) use `kindclip-dev.db` and `backups-dev/` beside the
installed files, so development migrations never affect the installed library.

## Updates

kindclip checks for a release on launch and when you click the version in the header;
a dot means one is waiting. The dialog renders formatted release notes and offers a signed
update, or shows the installed release's changelog when you are current. Bundles are
verified against the embedded public key before install and the app restarts; nothing is
downloaded unless the version is newer and the signature matches. The AppImage updates in
place, `.deb` asks for authorization, Windows and macOS update in place.

`.rpm` is no longer published: reinstall from the AppImage or `.deb` to get updates.

Releases use minisign: the public key is in `src-tauri/tauri.conf.json`, the private key
lives in encrypted secrets. `tauri-action` builds `latest.json`, then a job checks every
entry against the published assets and `.sig` files before uploading.

## Roadmap

Planned, no dates attached:

- **Recall**: a random clipping from the current filters, plus “on this day”
  clippings from previous years.

## License

MIT — see [LICENSE](LICENSE).
