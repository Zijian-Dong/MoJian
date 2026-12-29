import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// This test runs after tests/e2e.mjs and intentionally reuses its profile to
// prove that a real process restart restores the session from state.json.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const profileDir = path.join(root, '.e2e', 'profile');
const testDocPath = path.join(root, '.e2e', 'docs', 'e2e-note.md');
const screenshotDir = path.join(root, '.e2e', 'screenshots');
fs.mkdirSync(screenshotDir, { recursive: true });

assert.ok(fs.existsSync(path.join(profileDir, 'state.json')), 'Run tests/e2e.mjs before tests/restart.mjs');

const env = {
  ...process.env,
  MOJIAN_USER_DATA: profileDir,
  MOJIAN_TYPORA_DIR: path.join(root, 'tests', 'fixtures', 'typora-themes'),
};
delete env.ELECTRON_RUN_AS_NODE;

const app = await electron.launch({
  executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
  args: ['.', '--no-sandbox', '--disable-gpu'],
  cwd: root,
  env,
  timeout: 60000,
});
const page = await app.firstWindow({ timeout: 60000 });
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(error.message));

async function shadowEval(fn, arg) {
  return page.evaluate(
    ({ source, value }) => {
      const shadow = document.querySelector('.editor-shadow-host')?.shadowRoot;
      if (!shadow) return null;
      return new Function('shadow', 'value', `return (${source})(shadow, value);`)(shadow, value);
    },
    { source: fn.toString(), value: arg },
  );
}

try {
  await page.waitForSelector('.app-shell', { timeout: 30000 });
  await page.waitForSelector('.editor-shadow-host .ProseMirror', { timeout: 30000 });
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 2, checkboxChecked: false });
  });
  await page.waitForTimeout(900);

  console.log('[restart] active tab:', await page.locator('.doc-tab.is-active .doc-tab-title').textContent());
  assert.equal(await page.locator('.doc-tab').count(), 1);
  assert.equal((await page.locator('.doc-tab.is-active .doc-tab-title').textContent())?.trim(), 'e2e-note.md');
  assert.equal(await page.locator('.doc-tab.is-active').evaluate((node) => node.classList.contains('is-dirty')), false);
  assert.equal((await page.title()).startsWith('●'), false);
  assert.equal((await page.locator('.theme-pill-name').textContent())?.trim(), '素笺');
  assert.equal(await page.locator('.app-shell').getAttribute('data-ui-theme'), 'light');

  const content = await shadowEval((shadow) => {
    const write = shadow.querySelector('#write');
    const image = write?.querySelector('img');
    return {
      text: write?.textContent ?? '',
      headings: Array.from(write?.querySelectorAll('h1, h2') ?? []).map((heading) => heading.textContent),
      imageLoaded: Boolean(image && image.complete && image.naturalWidth > 0),
      imageRaw: image?.getAttribute('data-md-src'),
    };
  });
  assert.ok(content.text.includes('源码模式测试'));
  assert.ok(content.text.includes('AUTO_SAVE_MARKER'));
  assert.ok(content.headings.includes('墨笺'));
  assert.equal(content.imageLoaded, true);
  assert.equal(content.imageRaw, 'assets/sample-image.png');
  assert.ok(content.text.includes('已替换文本'));

  assert.equal(await page.locator('.sidebar').count(), 1);
  assert.equal(await page.locator('.sidebar-tab.is-active').textContent().then((text) => text?.trim()), '文件');
  assert.equal(await page.locator('.folder-name').textContent(), 'docs');
  assert.equal(await page.locator('.tree-file.is-active').textContent().then((text) => text?.trim()), 'e2e-note.md');
  assert.equal(await page.locator('.tree-folder').filter({ hasText: 'assets' }).count(), 0, 'folders without Markdown content should be pruned');

  const autoSaveRow = await page.evaluate(async () => {
    const state = await window.mojian.store.get();
    return state.settings.autoSave;
  });
  assert.equal(autoSaveRow, true);

  await page.locator('.ProseMirror p').filter({ hasText: 'normal text 自动化验证' }).first().click();
  await page.keyboard.press('End');
  await page.keyboard.type(' RESTART_OK');
  const pattern = /RESTART\\?_OK/;
  const started = Date.now();
  while (Date.now() - started < 6000) {
    if (pattern.test(fs.readFileSync(testDocPath, 'utf8'))) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  assert.ok(pattern.test(fs.readFileSync(testDocPath, 'utf8')), 'the restored auto-save setting should remain active');
  await page.waitForFunction(() => !document.querySelector('.doc-tab.is-active')?.classList.contains('is-dirty'), null, { timeout: 5000 });
  await page.screenshot({ path: path.join(screenshotDir, '11-restored-session.png') });

  assert.deepEqual(errors, [], `Unexpected renderer errors after restart: ${errors.join('\n')}`);
  console.log('[restart] session, document, theme, folder and auto-save were restored after a real relaunch.');
} catch (error) {
  console.error('[restart] failure:', error);
  await page.screenshot({ path: path.join(screenshotDir, '99-restart-failure.png') }).catch(() => undefined);
  process.exitCode = 1;
} finally {
  const openPage = app.windows()[0];
  if (openPage) await openPage.evaluate(() => window.mojian.window.forceClose()).catch(() => undefined);
  await Promise.race([app.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3000))]);
}
