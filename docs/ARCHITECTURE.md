# Proposed architecture

- Manifest V3 service worker: validated messages, context menus, capture actions and database access.
- Content script: draggable launcher and isolated overlay UI using Shadow DOM. Shadow DOM is not a security boundary; sensitive notes should use an extension-origin workspace.
- React/TypeScript/Vite UI shared across overlay, toolbar and workspace.
- TipTap editor; Dexie/IndexedDB in the extension origin for notes, captures and attachments; Chrome Storage for preferences.
- Revision checks and transactional writes for concurrent editing; tolerate service worker restarts.
- Local keyword index across titles, content, tags and source metadata.
- Explicit user-initiated capture only; minimal permissions, no analytics or remote executable code.
- Test persistence, restricted-page fallback, permission denial, imports and cross-tab conflicts.

This is a proposed design, not an implemented or audited system.
