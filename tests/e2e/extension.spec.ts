import { createServer, type Server } from 'node:http';
import { resolve } from 'node:path';
import { chromium, expect, test, type BrowserContext } from '@playwright/test';

const DIST_PATH = resolve(process.cwd(), 'dist');

let server: Server;
let baseUrl: string;

test.beforeAll(async () => {
  server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (req.url === '/spa') {
      res.end(`<!doctype html>
        <html>
          <head><title>SPA Test Page</title></head>
          <body>
            <h1>SPA App</h1>
            <button id="nav-btn" onclick="history.pushState({}, '', '/spa/sub'); document.title='SPA Subpage';">Navigate</button>
          </body>
        </html>`);
      return;
    }
    res.end(`<!doctype html>
      <html style="font-size: 10px;">
        <head>
          <title>Article Test Page</title>
          <style>
            * { font-family: monospace; }
            button { background: red !important; }
          </style>
        </head>
        <body>
          <h1>Test Article Page</h1>
          <p id="sample-text">FloatNote makes remembering knowledge effortless across tabs.</p>
        </body>
      </html>`);
  });

  await new Promise<void>((resolveListen) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolveListen();
    });
  });
});

test.afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
});

async function launchExtensionContext(): Promise<{
  context: BrowserContext;
  extensionId: string;
}> {
  const channel = process.env.PW_CHANNEL || (process.platform === 'win32' ? 'chrome' : 'chromium');
  const context = await chromium.launchPersistentContext('', {
    channel,
    headless: false,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check'],
  });

  const browser = context.browser();
  if (!browser) {
    throw new Error('Playwright Browser instance unavailable for CDP session.');
  }
  const cdp = await browser.newBrowserCDPSession();
  const res = (await cdp.send('Extensions.loadUnpacked', {
    path: DIST_PATH,
  })) as { id?: string };

  if (!res?.id) {
    throw new Error('Extensions.loadUnpacked did not return an extension ID.');
  }
  return { context, extensionId: res.id };
}

test('FloatNote extension end-to-end: Shadow DOM launcher, drag, note auto-save, cross-tab sync, Recall & dark mode', async () => {
  const { context, extensionId } = await launchExtensionContext();

  try {
    const page = await context.newPage();
    await page.goto(`${baseUrl}/article`);

    // 1. Verify Shadow DOM launcher injects exactly once
    const host = page.locator('#floatnote-shadow-host');
    await expect(host).toBeAttached({ timeout: 10_000 });
    await expect(host).toHaveCount(1);

    const launcher = host.locator('button[aria-label="Open FloatNote floating memory"]');
    await expect(launcher).toBeVisible();

    // 2. Verify launcher dragging moves position without accidentally opening panel
    const beforeBox = await launcher.boundingBox();
    expect(beforeBox).not.toBeNull();
    if (beforeBox) {
      await page.mouse.move(beforeBox.x + beforeBox.width / 2, beforeBox.y + beforeBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(beforeBox.x - 100, beforeBox.y - 80, { steps: 6 });
      await page.mouse.up();

      const afterBox = await launcher.boundingBox();
      expect(afterBox).not.toBeNull();
      if (afterBox) {
        expect(afterBox.x).toBeLessThan(beforeBox.x - 50);
      }
    }

    // 3. Click launcher to open dashboard and dismiss first-time onboarding
    await launcher.click();
    const dialog = host.locator('[role="dialog"][aria-label="FloatNote Dashboard"]');
    await expect(dialog).toBeVisible();

    const skipOnboarding = host.locator('button[aria-label="Skip onboarding"]');
    await expect(skipOnboarding).toBeVisible({ timeout: 10_000 });
    await skipOnboarding.click();

    // 4. Create a new note and type content, verify auto-save
    await host.getByRole('button', { name: 'New Note', exact: true }).click();
    const titleInput = host.getByLabel('Note title');
    await expect(titleInput).toBeVisible();
    await titleInput.fill('E2E Persistent Note');

    const editor = host.locator('.ProseMirror');
    await editor.click();
    await page.keyboard.type('Verified persistent note content via Playwright.');
    await expect(host.getByText('Saved', { exact: true })).toBeVisible({ timeout: 8_000 });

    // 5. Reload page and verify persistence + no duplicate launcher on SPA navigation
    await page.reload();
    await expect(host).toHaveCount(1);
    await launcher.click();
    await host.getByRole('button', { name: 'Notes', exact: true }).click();
    await expect(host.getByText('E2E Persistent Note', { exact: true })).toBeVisible();

    // 6. Test Save Page into Recall and On This Page display
    await host.getByRole('button', { name: 'Home', exact: true }).click();
    await host.getByRole('button', { name: 'Save Page', exact: true }).click();
    await host.getByRole('button', { name: 'Save Capture', exact: true }).click();
    await host.getByRole('button', { name: 'Home', exact: true }).click();
    await expect(host.getByText('On This Page', { exact: true })).toBeVisible();

    // 7. Open dedicated Workspace in another tab & verify cross-tab synchronization
    const workspacePage = await context.newPage();
    await workspacePage.goto(`chrome-extension://${extensionId}/workspace.html`);
    await workspacePage.getByRole('button', { name: 'Notes', exact: true }).click();
    await expect(workspacePage.getByText('E2E Persistent Note', { exact: true })).toBeVisible();

    // 8. Test Dark Mode toggle in Options page
    const optionsPage = await context.newPage();
    await optionsPage.goto(`chrome-extension://${extensionId}/options.html`);
    await optionsPage.getByRole('button', { name: 'Dark', exact: true }).click();
    await expect(optionsPage.locator('.fn-theme-root.dark')).toBeVisible();

    // 9. Test Toolbar Popup page fallback
    const popupPage = await context.newPage();
    await popupPage.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popupPage.getByText('FloatNote', { exact: true })).toBeVisible();

    // 10. Test SPA route transition does not create duplicate floating launchers
    await page.goto(`${baseUrl}/spa`);
    await page.locator('#nav-btn').click();
    await expect(page.locator('#floatnote-shadow-host')).toHaveCount(1);
  } finally {
    await context.close();
  }
});

test('FloatNote panel minimize/expand, folders, global search, and trash restore in Chrome', async () => {
  const { context } = await launchExtensionContext();

  try {
    const page = await context.newPage();
    await page.goto(`${baseUrl}/article`);

    const host = page.locator('#floatnote-shadow-host');
    const launcher = host.locator('button[aria-label="Open FloatNote floating memory"]');
    await expect(launcher).toBeVisible({ timeout: 10_000 });
    await launcher.click();

    const skipOnboarding = host.locator('button[aria-label="Skip onboarding"]');
    await expect(skipOnboarding).toBeVisible({ timeout: 10_000 });
    await skipOnboarding.click();

    // Minimize & Restore
    await host.getByRole('button', { name: 'Minimize panel' }).click();
    const restoreBtn = host.getByRole('button', { name: 'Restore FloatNote panel' });
    await expect(restoreBtn).toBeVisible();
    await restoreBtn.click();

    // Expand fullscreen & Restore
    await host.getByRole('button', { name: 'Expand panel' }).click();
    await host.getByRole('button', { name: 'Restore panel size' }).click();

    // Create Folder & Note
    await host.getByRole('button', { name: 'Notes', exact: true }).click();
    await host.getByRole('button', { name: 'Folders' }).click();
    await host.getByPlaceholder('New collection (e.g. Research, Work)…').fill('Research');
    await host.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(host.getByRole('button', { name: /Research/ }).first()).toBeVisible();

    await host.getByRole('button', { name: 'New', exact: true }).click();
    await host.getByLabel('Note title').fill('Searchable Architecture Note');
    await expect(host.getByText('Saved', { exact: true })).toBeVisible({ timeout: 8_000 });

    // Search via Global Search
    await host.getByRole('button', { name: 'Global search' }).click();
    await host.getByLabel('Global search input').fill('Searchable Architecture');
    await expect(host.getByText('Searchable Architecture Note')).toBeVisible();

    // Soft-delete & Restore from Trash
    await host.getByText('Searchable Architecture Note').click();
    await host.getByRole('button', { name: 'Move to Recently Deleted' }).click();
    await host.getByRole('button', { name: /Trash/ }).click();
    await expect(host.getByText('Searchable Architecture Note')).toBeVisible();
    await host.getByRole('button', { name: 'Restore', exact: true }).click();
    await host.getByRole('button', { name: 'All', exact: true }).click();
    await expect(host.getByText('Searchable Architecture Note')).toBeVisible();
  } finally {
    await context.close();
  }
});
