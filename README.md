# FloatNote — Your Personal Internet Memory

> **"Capture anything. Remember everything. Never leave your tab."**

**FloatNote** is a privacy-first, local-first Google Chrome extension (Manifest V3) combining an Apple Notes-inspired floating notes editor with **Recall**, a searchable personal internet memory library for saving highlights, links, code snippets, images, and screenshots directly inside any webpage.

---

## Key Features

### FloatNote (Floating Notes)
- **Shadow DOM Floating Launcher**: Draggable 46px icon anchored bottom-right by default, clamping inside viewport bounds, remembering preferred position, avoiding duplicate injection on SPAs, and configurable per-site or globally.
- **Draggable & Resizable Floating Panel**: 400 × 580 px default floating workspace over any supported webpage with Minimize, In-Page Fullscreen Expand, Dedicated Full-Page Workspace Tab, and Close without losing unsaved edits.
- **TipTap Rich-Text Editor**: Bold, italic, underline, strikethrough, headings (H1–H3), bullet lists, numbered lists, interactive checklists, text & highlight colors, blockquotes, inline code, code blocks, hyperlinks, tables, horizontal dividers, undo/redo, and clipboard/drag-and-drop image attachments.
- **Apple Notes-Inspired Organization**: Auto-generated titles from first line (plus manual rename), pin notes, favorites, archives, custom collections/folders, tags, sort by modified/created/title, and Recently Deleted (restore or confirmed permanent delete).
- **Reliable Auto-Save & Sync**: 450 ms debounced auto-save with saving indicators, unfinished draft recovery, cross-tab synchronization via `chrome.storage.onChanged`, and optimistic concurrency conflict detection (`Keep Mine`, `Load Latest`, `Save Both`).

### Recall (Personal Internet Memory)
- **Text Capture**: Right-click selected text (`Save selection to Recall`, `Save selection as New Note`) or use `Alt+Shift+S`. Preserves source URL, title, domain, and capture timestamp.
- **Link Capture**: Save pages/links with duplicate URL detection, descriptions, tags, and one-click source reopening.
- **Code Snippet Capture**: Save formatted code with programming language selection, monospace rendering, and one-click Copy Code.
- **Image Capture**: Right-click images (`Save image to Recall`) with graceful CORS fallback if a site blocks local binary fetching.
- **Visible-Tab Screenshot & Cropping**: Capture visible viewport on explicit user click with interactive canvas cropper; insert into notes or save to Recall.
- **On This Page**: Automatically surfaces relevant previously saved notes and Recall captures matching the current exact URL or domain.

### Unified Search, Backup & Privacy
- **Global Search (`Ctrl+K`)**: Instant local keyword search across titles, body content, URLs, domains, tags, captions, code snippets, and personal comments—with keyword highlighting, type/date/domain/folder/tag filters, keyboard navigation, and recent search history.
- **Import & Export**: Export individual items as `.txt` or `.md`, or export/import complete structured `.json` backups including attachments.
- **Toolbar Fallback & Dedicated Workspace**: Full interactive fallback in the Chrome toolbar popup on restricted pages (`chrome://`, Chrome Web Store) and a dedicated multi-pane `workspace.html` page.

---

## Technology Stack

- **Extension Platform**: Chrome Manifest V3
- **Frontend**: React 18, TypeScript (`strict: true`), Tailwind CSS, Lucide React
- **Rich-Text Engine**: TipTap + DOMPurify HTML sanitization
- **State & Persistence**: Zustand + Dexie.js (extension-origin IndexedDB) + Chrome Storage API
- **Build & QA**: Vite (dual bundle: extension pages/SW + self-contained IIFE Shadow DOM content script), ESLint, Prettier, Vitest, Playwright, GitHub Actions

---

## Installation & Development

### Prerequisites
- Node.js 20 LTS or 22 LTS (`node -v`) and `npm`
- Google Chrome (for loading the unpacked extension)

### Setup
```bash
npm install
```

### Commands
```bash
npm run typecheck     # Run TypeScript strict checking (browser + node configs)
npm run lint          # Run ESLint across all TypeScript/React files
npm run format:check  # Check Prettier formatting
npm test              # Run Vitest unit & component tests
npm run test:e2e      # Run Playwright Chromium extension integration tests (after build)
npm run build         # Generate extension PNG icons and build dist/
npm run build:zip     # Build dist/ and package Chrome Web Store ZIP into release/
```

---

## Load Unpacked in Google Chrome

1. Run `npm run build` to produce the `dist/` directory.
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the generated `dist/` folder inside this repository.
5. Pin **FloatNote** in the Chrome toolbar for one-click fallback access on restricted pages (`chrome://`, Chrome Web Store).

---

## Permissions & Privacy

FloatNote is **100% local-first**—no accounts, no backend servers, no analytics, and no automatic webpage scraping or browsing history collection.

| Permission | Purpose |
| --- | --- |
| `storage` | Persist lightweight user preferences, launcher coordinates, excluded domains, and cross-tab sync pulses locally. |
| `contextMenus` | Provide right-click actions (`Save selection to Recall`, `Save image to Recall`, etc.) triggered only when you click them. |
| `activeTab` | Read active tab title/URL and capture visible-tab screenshots strictly on explicit user action (popup/command/menu). |
| `optional_host_permissions: ["<all_urls>"]` | Optional user-granted permission enabling screenshot capture directly from the in-page floating panel button. |
| `content_scripts` (`http://*/*`, `https://*/*`) | Injects the Shadow DOM floating launcher on supported pages (exits immediately if disabled globally or domain is excluded). |

See [PRIVACY.md](./PRIVACY.md) and [ARCHITECTURE.md](./ARCHITECTURE.md) for security boundaries, Shadow DOM isolation notes, and local storage limitations.

---

## Known Limitations

- Chrome blocks content-script injection on internal pages (`chrome://*`, `edge://*`, `devtools://*`, `about:*`) and the Chrome Web Store; use the **Toolbar Popup** or **Full-Page Workspace** (`workspace.html`) on those pages.
- Cross-origin image servers without CORS headers may prevent storing a local binary blob copy via context-menu image fetch; FloatNote safely falls back to storing the source URL and attribution instead of bypassing browser security.
- Local IndexedDB storage is unencrypted at rest on the user's OS profile, and uninstalling the extension removes local browser storage. Regularly export `.json` backups from Settings.
- Shadow DOM provides CSS/DOM isolation rather than a security sandbox against a malicious host webpage script. Use the dedicated extension-origin **Workspace** for highly sensitive notes.

---

## Roadmap

- Optional end-to-end encrypted local vault / passphrase lock
- Optional user-configured sync adapter (WebDAV / cloud drive)
- Optional local or user-supplied AI summarization & semantic search
- Canvas / handwriting sketch attachments
