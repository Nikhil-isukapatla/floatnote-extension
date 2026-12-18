# FloatNote + Recall

> Capture anything. Remember everything. Never leave your tab.

**FloatNote** is a local-first Google Chrome extension (Manifest V3) combining an Apple Notes-inspired floating notes workspace with **Recall**, a searchable personal internet memory library for saving highlights, links, code snippets, images, and screenshots directly inside supported webpages.

## Status

Implemented **v1.0.0** across Phases 1–4 (MVP, Organization, Advanced Capture & Workspace, Hardening & Packaging). Automated TypeScript, ESLint, Prettier, Vitest (26/26), production build, and Playwright Chrome E2E tests (2/2) pass locally; live manual checks in Chrome for right-click context menus, OS-level shortcuts, visible-tab screenshots, and browser restart persistence are documented in [docs/ROADMAP.md](./docs/ROADMAP.md).

## Features

### FloatNote (Floating Notes)
- **Shadow DOM Floating Launcher**: Draggable 46 px rounded icon anchored bottom-right by default, clamping within viewport boundaries, remembering position, avoiding duplicate SPA injection, and configurable globally or per domain.
- **Floating Dashboard (`400 × 580`)**: Draggable and resizable in-page panel with Minimize pill, Fullscreen Expand, Dedicated Workspace tab (`workspace.html`), and Close without losing unsaved edits.
- **TipTap Rich-Text Editor**: Bold, italic, underline, strikethrough, headings (H1–H3), bullet/numbered/interactive checklists, text & highlight colors, blockquotes, inline code & code blocks, hyperlinks, tables, horizontal dividers, undo/redo, and clipboard/drag-and-drop/picker image attachments.
- **Notes Organization**: Auto-title from first line + manual rename, pin, favorite, duplicate, archive, shared folders/collections, tags, sort by modified/created/title, and Recently Deleted (restore or confirmed permanent delete).
- **Auto-Save & Cross-Tab Sync**: 450 ms debounced auto-save with saving indicators, draft recovery, `chrome.storage.onChanged` cross-tab sync pulses, and optimistic concurrency conflict resolution (`Keep Mine`, `Load Latest`, `Save Both`).

### Recall (Personal Internet Memory)
- **Text & Code Capture**: Right-click selected text (`Save selection to Recall`, `Save selection as New Note`, `Save selection as Code Snippet`) or `Alt+Shift+S` with automatic source title, URL, domain, and timestamp.
- **Link Capture**: Save pages/links with duplicate URL detection, descriptions, tags, and one-click source reopening.
- **Image & Screenshot Capture**: Right-click image capture (with CORS graceful fallback) and explicit visible-tab screenshot capture with interactive canvas cropping.
- **On This Page**: Automatically surfaces previously saved notes and Recall captures matching the current exact URL or domain.
- **Unified Search & Portability**: Global keyword search (`Ctrl+K`) with highlighting, type/date/domain/folder/tag filters, and search history; export `.txt`, `.md`, or full `.json` backups (with attachments) and validated JSON import.
- **Toolbar Fallback & Themes**: Full fallback UI in the Chrome toolbar popup (`popup.html`) for restricted `chrome://` / Chrome Web Store pages, plus Light (`#FFFEFA`), Dark (`#18181B`), and System themes.

## Stack

- **Platform**: Chrome Extension Manifest V3
- **Frontend**: React 18, TypeScript (strict), Tailwind CSS, Lucide React
- **Editor & Sanitization**: TipTap + DOMPurify (with allowlist Service Worker fallback)
- **State & Storage**: Zustand + Dexie.js (extension-origin IndexedDB) + Chrome Storage API
- **Build & QA**: Vite (extension pages/SW + IIFE Shadow DOM content script), ESLint, Prettier, Vitest, Playwright, GitHub Actions

## Installation & Development

```bash
npm install
npm run typecheck     # TypeScript strict checks (browser + node configs)
npm run lint          # ESLint check
npm run format:check  # Prettier formatting check
npm test              # Vitest unit & component suite (26 tests)
npm run test:e2e      # Playwright Chrome E2E extension suite (2 specs; requires built dist/)
npm run build         # Generate PNG icons and build dist/
npm run build:zip     # Build dist/ and package Chrome Web Store ZIP into release/
npm run verify        # Run typecheck, lint, format:check, test, and build
```

## Load Unpacked in Chrome

1. Run `npm run build` to generate `dist/` (containing `manifest.json` at its root).
2. Open `chrome://extensions` in Google Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `dist/` directory.
5. Pin **FloatNote** in the toolbar for restricted-page fallback and quick popup access.

## Permissions & Privacy

FloatNote is **100% local-first** with zero backend, zero accounts, zero analytics, and zero background webpage or browsing-history collection.

| Permission | Purpose |
| --- | --- |
| `storage` | Store lightweight preferences, launcher coordinates, excluded domains, and cross-tab sync pulses locally. |
| `contextMenus` | Register `"FloatNote"` right-click actions triggered strictly on user click. |
| `activeTab` | Read active tab metadata and capture visible-tab screenshots on explicit user gesture. |
| `optional_host_permissions: ["<all_urls>"]` | Optional user-granted permission for capturing screenshots directly from the in-page floating panel. |
| `content_scripts` (`http://*/*`, `https://*/*`) | Mount the Shadow DOM launcher on supported sites (exits immediately if globally disabled or domain excluded). |

See [PRIVACY.md](./PRIVACY.md), [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), and [docs/ROADMAP.md](./docs/ROADMAP.md).

## Known Limitations

- Chrome blocks content-script injection on `chrome://`, `devtools://`, and Chrome Web Store pages (covered by the toolbar popup fallback and `workspace.html`).
- Cross-origin image servers without CORS headers block local binary fetches; FloatNote falls back to storing the source URL and attribution safely.
- Local browser IndexedDB is unencrypted at rest, and uninstalling the extension removes local storage (export `.json` backups from Settings).
- Shadow DOM provides CSS/layout isolation, not a security boundary against compromised webpage scripts; use the extension-origin Workspace (`workspace.html`) for sensitive notes.

## Roadmap

See [docs/ROADMAP.md](./docs/ROADMAP.md) for implemented phases and planned future capabilities (optional encrypted vault, user-configured sync, AI summaries/semantic search, and drawing).
