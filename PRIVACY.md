# FloatNote Privacy Policy

**Effective Date:** December 18, 2026

FloatNote ("Your Personal Internet Memory") is engineered around a strict **local-first, privacy-first** architecture.

## 1. Data Collection & Telemetry
- FloatNote does **not** collect, transmit, sell, or share any personal data, notes, captured content, browsing history, analytics, or crash telemetry.
- FloatNote includes **zero** advertisements, **zero** third-party tracking SDKs, and **zero** remote executable scripts.

## 2. Where Your Data Lives
- All notes, Recall captures, folders, tags, and image/screenshot attachments are stored **locally on your device** inside Chrome's extension-origin `IndexedDB` (`floatnote_memory_db`) and `chrome.storage.local`.
- Host websites cannot access `chrome-extension://` IndexedDB or `chrome.storage.local`.

## 3. Webpage & Screenshot Access
- FloatNote **never** reads webpage text, links, images, or screenshots in the background.
- Content is captured **only** when you perform an explicit action (clicking a Quick Capture button, clicking a right-click context menu item, or pressing a capture keyboard shortcut).
- Optional host permissions (`<all_urls>`) are used solely if you grant in-panel screenshot capture access and can be revoked at any time in FloatNote Settings or Chrome's Extension Details page.

## 4. Important Security & Storage Disclosures
- **Unencrypted Local Storage**: Browser `IndexedDB` and `chrome.storage.local` are stored by Chrome under your operating system user profile and are not independently encrypted with a user passphrase in v1.0.0.
- **Shadow DOM Boundary**: When you open the floating panel inside a third-party webpage, Shadow DOM isolates styling and layout, **not** memory from a compromised host webpage script. For sensitive notes, open FloatNote's dedicated extension-origin **Workspace** (`workspace.html`).
- **Uninstalling Extension**: Removing FloatNote from Chrome permanently deletes its local `IndexedDB` and `chrome.storage.local` data. Export a JSON backup from Settings before uninstalling.

## 5. User Control & Data Portability
- You may export individual notes as `.txt` or `.md`, export a full `.json` backup with attachments, or permanently erase all stored data at any time inside **Settings**.
