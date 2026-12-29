import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Compatibility check using a real, popular community Typora theme:
// "Drake" by liangjingkanji (MIT), downloaded unchanged from GitHub.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runDir = path.join(root, '.e2e');
const profileDir = path.join(runDir, 'real-theme-profile');
const screenshotDir = path.join(root, 'docs', 'screenshots');
const drakeCss = path.join(root, 'tests', 'fixtures', 'real-themes', 'drake', 'drake.css');

fs.rmSync(profileDir, { recursive: true, force: true });
fs.mkdirSync(profileDir, { recursive: true });

const env = { ...process.env, MOJIAN_USER_DATA: profileDir };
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

try {
  await page.waitForSelector('.app-shell', { timeout: 30000 });
  await page.waitForSelector('.editor-shadow-host .ProseMirror', { timeout: 30000 });
  await app.evaluate(({ dialog }, target) => {
    globalThis.__e2e = {
      openQueue: [{ canceled: false, filePaths: [target] }],
      saveQueue: [],
      messageQueue: [],
    };
    dialog.showSaveDialog = async () => globalThis.__e2e.saveQueue.shift() ?? { canceled: true };
    dialog.showOpenDialog = async () => globalThis.__e2e.openQueue.shift() ?? { canceled: true, filePaths: [] };
    dialog.showMessageBox = async () => ({ response: globalThis.__e2e.messageQueue.shift() ?? 2, checkboxChecked: false });
  }, drakeCss);
  await page.waitForTimeout(400);
  await page.locator('.theme-pill').click();
  await page.waitForSelector('.theme-center-modal');
  await page.locator('.theme-import-card').click();
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.theme-card .theme-card-name')).some((node) => node.textContent?.trim() === 'Drake'), null, { timeout: 20000 });
  await page.waitForFunction(() => document.querySelector('.theme-card.is-active .theme-card-name')?.textContent?.trim() === 'Drake', null, { timeout: 8000 });
  await page.locator('.theme-center-modal .modal-close').click();
  await page.waitForSelector('.theme-center-modal', { state: 'detached' });
  await page.waitForTimeout(900);
  await page.evaluate(() => document.fonts.ready);
  const toastClose = page.locator('.toast-close');
  if ((await toastClose.count()) > 0) await toastClose.click();
  await page.waitForTimeout(250);

  const style = await page.evaluate(() => {
    const shadow = document.querySelector('.editor-shadow-host')?.shadowRoot;
    const body = shadow?.querySelector('body');
    const h1 = shadow?.querySelector('#write h1');
    const pre = shadow?.querySelector('#write pre.md-fences');
    const blockquote = shadow?.querySelector('#write blockquote');
    const checkbox = shadow?.querySelector('#write ul[data-type="taskList"] input[type="checkbox"]');
    return {
      bodyFont: getComputedStyle(body).fontFamily,
      bodyColor: getComputedStyle(body).color,
      bodyBg: getComputedStyle(body).backgroundColor,
      h1Align: getComputedStyle(h1).textAlign,
      h1Color: getComputedStyle(h1).color,
      preBg: getComputedStyle(pre).backgroundColor,
      preColor: getComputedStyle(pre).color,
      quoteBg: getComputedStyle(blockquote).backgroundColor,
      checkbox: checkbox
        ? {
            opacity: getComputedStyle(checkbox).opacity,
            visibility: getComputedStyle(checkbox).visibility,
            display: getComputedStyle(checkbox).display,
          }
        : null,
      fontFaceRules: Array.from(shadow?.querySelectorAll('style') ?? [])
        .flatMap((sheet) => Array.from(sheet.sheet?.cssRules ?? []))
        .filter((rule) => rule.cssText?.startsWith('@font-face') && rule.cssText.includes('JetBrains Mono'))
        .map((rule) => rule.cssText),
    };
  });
  console.log('[real-theme] computed styles:', style);
  assert.ok(style.bodyFont.includes('JetBrains Mono'), style.bodyFont);
  assert.equal(style.bodyColor, 'rgb(51, 51, 51)');
  assert.equal(style.bodyBg, 'rgb(255, 255, 255)');
  assert.equal(style.h1Align, 'center');
  assert.equal(style.h1Color, 'rgb(39, 56, 73)');
  assert.equal(style.preBg, 'rgb(43, 43, 43)');
  assert.equal(style.preColor, 'rgb(169, 183, 198)');
  assert.equal(style.quoteBg, 'rgb(253, 239, 238)');
  assert.ok(style.checkbox && style.checkbox.opacity !== '0' && style.checkbox.visibility === 'visible' && style.checkbox.display !== 'none', `task checkboxes should stay visible under Drake: ${JSON.stringify(style.checkbox)}`);
  assert.ok(
    style.fontFaceRules.length >= 4 && style.fontFaceRules.every((rule) => rule.includes('mojian-theme://') && !rule.includes('url("./')),
    `theme @font-face rules should point at copied local assets: ${style.fontFaceRules.join('\n')}`,
  );

  const theme = (await page.evaluate(() => window.mojian.themes.list())).find((item) => item.name === 'Drake');
  assert.ok(theme, 'Drake theme should be listed');
  assert.ok(theme.css.includes('mojian-theme://'), 'font URLs should be rewritten to the custom protocol');
  assert.ok(!/url\(["']?\.\/drake\/font\.css/.test(theme.css), 'local @import should be inlined');
  assert.ok(theme.css.includes('@font-face'), 'inlined font-face rules should be retained');
  const copiedFonts = fs.readdirSync(path.join(profileDir, 'themes', theme.id, 'assets')).filter((name) => name.endsWith('.woff2'));
  assert.equal(copiedFonts.length, 4, `expected 4 copied theme font files, got ${copiedFonts.join(', ')}`);
  await page.screenshot({ path: path.join(screenshotDir, '12-real-typora-theme-drake.png') });
  assert.deepEqual(errors, [], `Unexpected renderer errors with the real theme: ${errors.join('\n')}`);
  console.log(`[real-theme] imported Drake (${theme.id}), fonts=${copiedFonts.length}, theme size=${theme.css.length} chars — compatibility check passed.`);
} catch (error) {
  console.error('[real-theme] failure:', error);
  await page.screenshot({ path: path.join(screenshotDir, '99-real-theme-failure.png') }).catch(() => undefined);
  process.exitCode = 1;
} finally {
  const openPage = app.windows()[0];
  if (openPage) await openPage.evaluate(() => window.mojian.window.forceClose()).catch(() => undefined);
  await Promise.race([app.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3000))]);
}
