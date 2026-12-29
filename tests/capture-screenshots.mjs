import { _electron as electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Optional showcase capture script. It uses a fresh profile and produces clean,
// toast-free screenshots for the README without affecting the test artifacts.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const profileDir = path.join(root, '.e2e', 'showcase-profile');
const showcaseDocsDir = path.join(root, '.e2e', '示例文档');
const screenshotDir = path.join(root, 'docs', 'screenshots');
const auroraCss = path.join(root, 'tests', 'fixtures', 'aurora-theme', 'aurora.css');
fs.rmSync(profileDir, { recursive: true, force: true });
fs.rmSync(showcaseDocsDir, { recursive: true, force: true });
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync(showcaseDocsDir, { recursive: true });
fs.mkdirSync(screenshotDir, { recursive: true });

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

async function dismissToast() {
  const close = page.locator('.toast-close');
  if ((await close.count()) > 0) await close.click();
  await page.waitForTimeout(200);
}

async function scrollEditorTop() {
  await page.evaluate(() => {
    const content = document.querySelector('.editor-shadow-host')?.shadowRoot?.querySelector('content');
    if (content) content.scrollTop = 0;
  });
}

async function shot(name) {
  await page.screenshot({ path: path.join(screenshotDir, name) });
  console.log('[showcase]', name);
}

try {
  await page.waitForSelector('.app-shell', { timeout: 30000 });
  await page.waitForSelector('.editor-shadow-host .ProseMirror', { timeout: 30000 });
  await app.evaluate(({ dialog }, config) => {
    globalThis.__showcase = { openQueue: [], saveQueue: [], cssPath: config.cssPath };
    dialog.showSaveDialog = async () => globalThis.__showcase.saveQueue.shift() ?? { canceled: true };
    dialog.showOpenDialog = async () => globalThis.__showcase.openQueue.shift() ?? { canceled: true, filePaths: [] };
    dialog.showMessageBox = async () => ({ response: 2, checkboxChecked: false });
  }, { cssPath: auroraCss });
  await page.waitForTimeout(900);
  await scrollEditorTop();
  await shot('01-initial-light.png');

  await page.locator('.theme-pill').click();
  await page.waitForSelector('.theme-center-modal');
  await page.waitForTimeout(650);
  await shot('03-theme-center.png');

  await page.locator('.theme-card').filter({ hasText: '夜航' }).click();
  await page.waitForSelector('.app-shell[data-ui-theme="dark"]');
  await page.locator('.theme-center-modal .modal-close').click();
  await page.waitForSelector('.theme-center-modal', { state: 'detached' });
  await dismissToast();
  await scrollEditorTop();
  await shot('02-dark-theme.png');

  await page.locator('.theme-pill').click();
  await page.waitForSelector('.theme-center-modal');
  await page.locator('.theme-card').filter({ hasText: '素笺' }).click();
  await app.evaluate(({ dialog: _dialog }) => {
    globalThis.__showcase.openQueue.push({ canceled: false, filePaths: [globalThis.__showcase.cssPath] });
  });
  await page.locator('.theme-import-card').click();
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.theme-card .theme-card-name')).some((node) => node.textContent?.trim() === 'Aurora'), null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('.theme-card.is-active .theme-card-name')?.textContent?.trim() === 'Aurora', null, { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('.theme-center-modal .modal-close').click();
  await page.waitForSelector('.theme-center-modal', { state: 'detached' });
  await dismissToast();
  await scrollEditorTop();
  await page.waitForTimeout(400);
  await shot('04-imported-typora-theme.png');

  await page.locator('.theme-pill').click();
  await page.waitForSelector('.theme-center-modal');
  await page.locator('.theme-card').filter({ hasText: '素笺' }).click();
  await page.locator('.theme-center-modal .modal-close').click();
  await page.waitForSelector('.theme-center-modal', { state: 'detached' });
  await dismissToast();
  await scrollEditorTop();
  await page.locator('.editor-shadow-host .ProseMirror').click({ position: { x: 40, y: 24 } });
  await page.keyboard.press('Control+/');
  await page.waitForSelector('.cm-editor');
  await page.waitForTimeout(500);
  await shot('05-source-mode.png');
  await page.keyboard.press('Control+/');
  await page.waitForSelector('.editor-shadow-host .ProseMirror');
  await page.waitForTimeout(450);

  await page.locator('.editor-shadow-host .ProseMirror').click({ position: { x: 40, y: 24 } });
  await page.keyboard.press('F1');
  await page.waitForSelector('.shortcuts-modal');
  await page.waitForTimeout(350);
  await shot('07-shortcuts.png');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.shortcuts-modal', { state: 'detached' });

  await page.locator('.editor-shadow-host .ProseMirror').click({ position: { x: 40, y: 24 } });
  await page.keyboard.press('Control+f');
  await page.waitForSelector('.findbar');
  await page.locator('.findbar-input').first().fill('Markdown');
  await page.waitForFunction(() => {
    const count = document.querySelector('.findbar-count')?.textContent ?? '';
    return count !== '0/0' && count.endsWith('/0') === false;
  }, null, { timeout: 8000 });
  await page.locator('.findbar-input').first().press('Enter');
  await page.waitForTimeout(350);
  await shot('06-find-replace.png');
  await page.locator('.findbar-close').click();
  await page.waitForSelector('.findbar', { state: 'detached' });

  // Save the untouched welcome document and show it inside the file sidebar.
  const sampleDoc = path.join(showcaseDocsDir, '墨笺示例.md');
  await page.locator('.editor-shadow-host .ProseMirror').click({ position: { x: 40, y: 24 } });
  await app.evaluate(({ dialog: _dialog }, target) => {
    globalThis.__showcase.saveQueue.push({ canceled: false, filePath: target });
  }, sampleDoc);
  await page.keyboard.press('Control+Shift+s');
  for (let attempt = 0; attempt < 80 && !fs.existsSync(sampleDoc); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 100));
  if (!fs.existsSync(sampleDoc)) throw new Error('showcase document was not saved');
  await page.waitForFunction(() => document.querySelector('.doc-tab.is-active .doc-tab-title')?.textContent?.trim() === '墨笺示例.md');
  await page.waitForTimeout(250);
  await dismissToast();
  await page.locator('.sidebar-tab').filter({ hasText: '文件' }).click();
  await page.waitForSelector('.files-no-folder');
  await app.evaluate(({ dialog: _dialog }, target) => {
    globalThis.__showcase.openQueue.push({ canceled: false, filePaths: [target] });
  }, showcaseDocsDir);
  await page.locator('.primary-soft-button').click();
  await page.waitForSelector('.tree-list');
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.tree-file')).some((node) => node.textContent?.includes('墨笺示例.md')), null, { timeout: 10000 });
  await dismissToast();
  await scrollEditorTop();
  await page.waitForTimeout(300);
  await shot('08-files-sidebar.png');
  console.log('[showcase] clean screenshots captured.');
} catch (error) {
  console.error('[showcase] failure:', error);
  process.exitCode = 1;
} finally {
  const openPage = app.windows()[0];
  if (openPage) await openPage.evaluate(() => window.mojian.window.forceClose()).catch(() => undefined);
  await Promise.race([app.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3000))]);
}
