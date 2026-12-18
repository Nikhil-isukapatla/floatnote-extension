# Development Roadmap

## Phase 1 — MVP
- [x] Manifest V3, floating launcher (`FloatingOverlay`), toolbar fallback (`popup.html`)
- [x] Notes editor (`TipTapEditor` / `NoteEditorView`), debounced autosave, local Dexie database
- [x] Text and link capture, Recall library, unified keyword search
- [x] Light (`#FFFEFA`) / Dark (`#18181B`) / System themes and core unit + E2E tests

## Phase 2 — Organization
- [x] Shared folders/collections, tags, favorites, pins, archive, and Recently Deleted (restore & confirmed delete)
- [x] On This Page exact URL and domain matching
- [x] Code snippet capture (language selector, monospace viewer, copy button) and search filters (type, date, domain, folder, tag, history)

## Phase 3 — Advanced Capture
- [x] Image capture (right-click context menu with CORS graceful fallback), visible-tab screenshots, interactive canvas cropping (`ScreenshotCropper`), and IndexedDB attachments
- [x] Full-page extension-origin workspace (`workspace.html`) and bidirectional Note-to-Recall linking

## Phase 4 — Release & Hardening
- [x] Plain text (`.txt`), Markdown (`.md`), and full `.json` backup export/import with schema validation and duplicate modes
- [x] Accessibility labels, keyboard navigation, reduced-motion support, lazy editor loading, and HTML sanitization
- [x] Unit test suite (Vitest: 6 files, 26/26 passed), Chrome E2E suite (Playwright: 2/2 passed), GitHub Actions CI, privacy policy, and release ZIP (`npm run build:zip`)
- [ ] Manual Chrome verification checklist (native context-menu clicks, OS global `chrome.commands` hotkeys, `captureVisibleTab` + optional host permission grant/revoke, `chrome://` popup fallback, full browser restart)

## Future (Post-v1.0.0)
- [ ] Optional encrypted local vault / passphrase lock
- [ ] Optional cloud synchronization and cross-device access
- [ ] AI-powered semantic search and summaries
- [ ] Handwriting / canvas sketches and shared collections
