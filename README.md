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
  <img src="docs/screens/light_theme.png" width="49%" alt="kindclip in the light theme: book sidebar with book search, one sort menu and clipping counts, removable filter chips, and clipping cards with page, date and tags">
  <img src="docs/screens/dark_theme.png" width="49%" alt="kindclip in the Tokyo Night palette: the same library view with the sidebar and clipping cards">
</p>
<p align="center">
  <img src="docs/screens/dark_theme_search.png" width="49%" alt="Global search palette (Ctrl/Cmd+P) open over the library, matching two clippings and highlighting the searched word">
  <img src="docs/screens/dark_theme_stats.png" width="49%" alt="Reading stats dialog: clippings per year, a kind donut with counts and shares, and the top books">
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

- **Import**: UTF-8/16 (BOM or mid-file), six date locales, highlight/note/bookmark
  kinds; drag & drop uses the same parse, hash dedupe and progress report.
- **Read**: full-window reading view moved with ←/→, Esc returns to your place.
  Notes edit inline with an **Edited** badge, reset to the original and filter as
  edited; the Kindle file is never modified.
- **Organize**: favorites in SQLite; inline tags filter (AND) and are renamed,
  merged or deleted from **Library → Tags**. Books filter by title or author,
  rename/merge/delete with their clippings; one import can be undone. Destructive
  actions confirm.
- **Search**: content, title and author, accent- and case-insensitive, all words
  required and hits highlighted. Combine with book, author, type, status and tag
  filters; chips remove them, sorting persists, pages hold 20/50/100 rows.
- **Stats**: totals, clippings per year, an interactive kind donut (hover for
  counts, click to filter) and top books; undated clippings group as “no date”.

### Workflow

- **Reminders**: a notification per clipping (tonight, tomorrow, a week or a time)
  from a background task while the window sits in the tray; caught up on launch and
  managed from the sidebar (confirm before deleting). Quitting stops them; autostart
  is opt-in.
- **Export**: filtered view as Markdown, JSON or CSV grouped by book, with favorites
  and tags; Markdown can write one Obsidian-ready file per book. Field names stay in
  English; other labels follow the app language.
- **Keyboard-first**: `?` Shortcuts, `/` and `Ctrl/Cmd+K/F` search,
  `Ctrl/Cmd+P` global search; `j`/`k` select, `Enter`/`o` read, `*` favorite, `c`
  copy, `q` quote, `s`/`f` sidebar/filters, `n`/`p` page, `Ctrl/Cmd+,` preferences.
  Esc closes one layer at a time.

### Data and safety

- **Backup**: verified `kindclip.db` snapshots from **Preferences → Data**, previewed
  before restore; keeps `kindclip.db.before-restore`. Daily snapshots: `backups/`, newest seven.
- **Local only**: rotating diagnostic logs record paths, counts, sizes and
  errors, never clipping text, notes or queries. Nothing is uploaded.

### Personalization

- **Appearance**: seven dark palettes plus light, five text sizes and three list
  densities; every text pairing clears 4.5:1.
- **Preferences**: search finds any setting across General, Appearance, Data and
  Shortcuts; the shortcut list has its own pane.
- **5 languages** (Spanish default), the bundled Inter font, custom icons, a
  macOS-style shell over the native frame and remembered window state.

## Development

**Requirements**: Node.js 22.22+, 24.15+ or 26+, and a stable Rust toolchain.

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

CI runs on every PR and `main`; all three matrix jobs are required and Ubuntu also runs
`npm run coverage` with the floors in `vite.config.ts`. Releases run from
`workflow_dispatch` or a `v*` tag, refuse commits outside `main` or mismatched versions,
build every platform and publish the CHANGELOG section. Windows ships NSIS `.exe` only;
macOS and Windows artifacts are unsigned (Gatekeeper/SmartScreen warnings).

## Structure

```
src/                        # Svelte 5 + Tailwind v4 frontend
  App.svelte                # shell: layout, dialogs and list orchestration
  lib/                      # domain modules (filters, sorting, library, reading, …)
    db/                     # data layer split by entity
  components/               # BookSidebar, ClippingCard, dialogs, …
src-tauri/
  src/                      # plugin/command registration, file I/O
  migrations/               # 001 init … 006 reminders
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
