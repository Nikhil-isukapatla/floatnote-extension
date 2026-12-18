# Contributing to FloatNote

Thank you for your interest in improving **FloatNote**.

## Development Workflow

1. Fork or branch from `main`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Make changes in `src/` with strict TypeScript (`no `any``) and clean functional components.
4. Add or update unit tests in `tests/unit/` and E2E tests in `tests/e2e/`.
5. Verify everything passes locally before opening a pull request:
   ```bash
   npm run verify
   ```

## Architectural Guidelines
- Keep **FloatNote** strictly local-first without external network tracking or remote scripts.
- Never store extension notes or Recall captures in host webpage `localStorage` or host-origin `indexedDB`.
- Always sanitize captured or imported HTML with `sanitizeHtml()` before persisting or rendering.
- Preserve existing keyboard navigation, ARIA labels, and light/dark theme contrast tokens.
