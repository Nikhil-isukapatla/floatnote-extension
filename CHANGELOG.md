# Changelog

## [1.0.0] — 2026-12-18

### Added
- **Core MV3 Extension Architecture**: Stateless background service worker, Shadow DOM IIFE content script, toolbar popup fallback, dedicated full-page workspace (`workspace.html`), and options page (`options.html`).
- **FloatNote Module**: Apple Notes-inspired notes management, TipTap rich-text editor (formatting, checklists, tables, colors, highlights, code blocks, links, inline/dropped/pasted images), auto-title from first line, debounced auto-save, draft recovery, and revision-based conflict resolution.
- **Recall Personal Memory**: Intentional capture of selected text, webpage links (with duplicate URL detection), code snippets, images (with CORS fallback), and visible-tab screenshots with interactive canvas cropping.
- **Organization & Search**: Shared collections/folders, tags, pinning, favorites, archiving, Recently Deleted (restore & confirmed permanent delete), **On This Page** URL/domain matching, and unified global keyword search with filters and highlighting.
- **Import, Export & Packaging**: `.txt`, `.md`, and full `.json` backup export/import with schema validation and duplicate handling, plus Chrome Web Store ZIP packaging script and GitHub Actions CI workflow.
