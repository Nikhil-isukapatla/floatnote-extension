# Architecture

## Overview & Design Principles

- **Manifest V3 Service Worker (`src/background/service-worker.ts`)**: Stateless event-driven worker handling validated RPC storage requests, context menus, `chrome.commands` shortcuts, visible-tab screenshot capture, and cross-tab sync signaling. Designed to tolerate service worker suspension and restart at any time by opening Dexie lazily per request.
- **Content Script & Shadow DOM (`src/content/index.tsx`, `src/content/FloatingOverlay.tsx`)**: Draggable 46 px launcher and `400 × 580` resizable floating UI isolated in an open Shadow DOM root (`#floatnote-shadow-host`) with SPA duplicate-injection protection. Because Shadow DOM provides style isolation rather than a security sandbox against malicious host scripts, users are guided to the dedicated extension-origin Workspace (`workspace.html`) for sensitive notes.
- **Shared React / TypeScript / Vite UI**: `DashboardShell` powers the floating overlay, toolbar popup fallback (`popup.html`), and full-page workspace (`workspace.html`), alongside dedicated `options.html` Settings.
- **TipTap Editor & Local Database**: Rich-text TipTap editor (lazy-loaded via `React.lazy`) backed by Dexie.js (`IndexedDB` `floatnote_memory_db`) in the extension origin for notes, Recall captures, attachments, drafts, and search history, paired with `chrome.storage.local` for lightweight preferences and cross-tab sync pulses.
- **Concurrency & Data Integrity**: Transactional Dexie updates check monotonic item `revision` numbers to detect concurrent multi-tab edits without silently overwriting newer content, surfacing an explicit conflict banner (`Keep Mine`, `Load Latest`, `Save Both`).
- **Local Keyword Index**: Keyword tokenization and field-weighted ranking across titles, bodies, URLs, domains, tags, captions, code snippets, and comments, plus **On This Page** exact-URL and domain matching.
- **Privacy & Security**: Explicit user-initiated capture only; minimal permissions; no analytics or remotely hosted executable code. All content scripts bundle as a self-contained IIFE with `esbuild: { charset: 'ascii' }` so ProseMirror's `U+FFFF` sentinel is escaped cleanly for Chrome's UTF-8 content-script loader, and PostCSS converts `rem` to `px` inside Shadow DOM builds.

## Extension Entry Topology

```text
dist/
├── manifest.json       # MV3 configuration, minimal permissions, commands, icons
├── background.js       # ES module MV3 service worker (stateless RPC + contextMenus + commands)
├── content.js          # Self-contained IIFE with inline Shadow DOM CSS (rem->px, ascii-escaped)
├── popup.html          # 400x580 toolbar popup & restricted-page fallback (chrome://, Web Store)
├── workspace.html      # Full-page extension-origin split-pane workspace
├── options.html        # Dedicated Settings, backup/import, permissions, and privacy page
└── assets/             # Code-split chunks (TipTapEditor, SettingsView, DashboardShell, repository)
```

## Storage & Cross-Tab Synchronization

```text
+-----------------------+          chrome.runtime.sendMessage (Validated RPC)          +------------------------+
| Content Script        | -----------------------------------------------------------> | MV3 Service Worker     |
| (Host Webpage Origin) | <----------------------------------------------------------- | (Extension Origin)     |
|  - Never touches host |          chrome.storage.onChanged (SyncPulse)                |  - Dexie IndexedDB     |
|    localStorage or IDB| <----------------------------------------------------------- |  - Attachments Blobs   |
+-----------------------+                                                              +------------------------+
                                                                                                   ^
                                                                                                   | Direct Dexie +
                                                                                                   | SyncPulse emit
                                                                                       +------------------------+
                                                                                       | Extension Pages        |
                                                                                       | (Popup/Workspace/Opts) |
                                                                                       +------------------------+
```

### Dexie Schema (`floatnote_memory_db`, v1)
- **`items`**: Unified table for Notes (`kind: 'note'`) and Recall captures (`kind: 'recall'`, `recallType: 'text' | 'link' | 'image' | 'screenshot' | 'code'`). Indexed on `&id, kind, recallType, folderId, *tags, [kind+deletedAt], sourceDomain, sourceUrl, isPinned, isFavorite, isArchived, deletedAt, createdAt, updatedAt`.
- **`folders`**: Shared collections containing both Notes and Recall items (`&id, name, sortOrder, createdAt, updatedAt`).
- **`attachments`**: Binary `Blob` records deduplicated by checksum and garbage-collected on permanent item deletion (`&id, checksum, mimeType, createdAt`).
- **`drafts`**: In-flight draft snapshots keyed by `itemId` for crash and close recovery (`&itemId, updatedAt, tabSessionId`).
- **`searchHistory`**: Recent search queries (`&id, query, searchedAt`).
- **`meta`**: Schema version and migration timestamps (`&key`).

## Security & Sanitization Pipeline

- **Sender Validation**: `chrome.runtime.onMessage` verifies `sender.id === chrome.runtime.id` and validates RPC message types before executing repository actions.
- **Dual-Runtime HTML Sanitization (`src/shared/utils/sanitize.ts`)**: Browser contexts use `DOMPurify` with an explicit tag/attribute allowlist and safe URL/protocol enforcement (`http:`, `https:`, `mailto:`, `floatnote-att://`, `data:image/*`). When running inside the windowless MV3 Service Worker (`typeof window === 'undefined'`), `sanitizeHtmlWithoutDom` enforces the identical allowlist and strips scripts, event handlers, and unsafe URLs.
- **Attachment Referencing**: Embedded editor images reference `floatnote-att://<attachmentId>` + `data-attachment-id` instead of duplicating large base64 blobs in note HTML, resolving previews through an in-memory cache (`src/shared/storage/attachmentCache.ts`).
