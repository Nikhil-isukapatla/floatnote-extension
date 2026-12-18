# FloatNote — System Architecture

## 1. Extension Entry Topology (Manifest V3)

FloatNote is built into four isolated runtime targets inside `dist/`:

1. **`background.js`** (`src/background/service-worker.ts`):
   - ES Module MV3 Service Worker.
   - Completely stateless across Chrome service worker suspensions—lazily opens Dexie IndexedDB (`floatnote_memory_db`) on every wake-up.
   - Registers context menu items (`chrome.contextMenus`), handles keyboard shortcuts (`chrome.commands`), executes validated RPC storage mutations from content scripts, and publishes `SyncPulse` events to `chrome.storage.local`.
2. **`content.js`** (`src/content/index.tsx`):
   - Self-contained IIFE bundle built via `vite.content.config.ts` with Tailwind CSS + theme tokens inlined into a Shadow DOM `<style>` tag (`?inline`).
   - PostCSS converts `rem` units to fixed `px` (`16px` base) inside `content.js` so host webpage `html { font-size }` overrides never distort the UI.
   - Guards against duplicate injection across Single Page Application (SPA) navigations via `#floatnote-shadow-host` check and tracks `popstate`, `hashchange`, and `<title>` mutations for live **On This Page** matching.
   - Defers heavy Zustand hydration and TipTap instantiation until the user explicitly opens the floating panel.
3. **`popup.html`** (`src/popup/main.tsx`):
   - Toolbar action fallback (`400 × 580`) providing full access on restricted pages (`chrome://`, Chrome Web Store) plus site-hide toggle and "Float on Tab" launcher action.
4. **`workspace.html` & `options.html`** (`src/workspace/main.tsx`, `src/options/main.tsx`):
   - Extension-origin pages (`chrome-extension://<id>/...`) featuring a split-pane desktop layout and dedicated Settings, Backup/Import, and Privacy Management.

---

## 2. Storage & Cross-Tab Synchronization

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

### Schema (`floatnote_memory_db`, Dexie v1)
- **`items`**: Unified table for Notes (`kind: 'note'`) and Recall memories (`kind: 'recall'`, `recallType: 'text' | 'link' | 'image' | 'screenshot' | 'code'`). Indexed on `id`, `kind`, `recallType`, `folderId`, `*tags`, `[kind+deletedAt]`, `sourceDomain`, `sourceUrl`, `isPinned`, `isFavorite`, `isArchived`, `deletedAt`, `createdAt`, `updatedAt`.
- **`folders`**: Shared collections containing both Notes and Recall items.
- **`attachments`**: Binary `Blob` records deduplicated by SHA-256/FNV checksum and automatically garbage-collected on permanent item deletion.
- **`drafts`**: In-flight unsaved draft snapshots keyed by `itemId` for recovery after unexpected tab close or crash.
- **`searchHistory`**: Recent search queries with user clear action.
- **`meta`**: Schema version & migration timestamps.

### Optimistic Concurrency Control
- Every `MemoryItem` maintains a monotonic `revision` integer.
- `updateItem` runs inside a Dexie `'rw'` transaction verifying `existing.revision === expectedRevision`.
- If another tab modified the same item concurrently, `ConflictError` is thrown and surfaced via an explicit UI conflict banner offering **Keep Mine**, **Load Latest**, or **Save Both (Duplicate)**.

---

## 3. Security & Sanitization Pipeline

- **RPC Validation**: `chrome.runtime.onMessage` verifies `sender.id === chrome.runtime.id` and validates request payloads before executing database operations.
- **HTML Sanitization**: All TipTap content and imported backup HTML pass through `DOMPurify` with an explicit tag/attribute allowlist (`sanitizeHtml`), stripping `<script>`, `<iframe>`, inline event handlers, and unsafe protocols (`javascript:`).
- **Attachment Referencing**: Images embedded inside notes use `floatnote-att://<attachmentId>` + `data-attachment-id` attributes rather than duplicating multi-megabyte data URLs in note bodies; `TipTapEditor` resolves previews through an in-memory cache backed by extension-origin IndexedDB.
