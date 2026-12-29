import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = process.env.MOJIAN_PACKAGED_EXE ? path.resolve(root, process.env.MOJIAN_PACKAGED_EXE) : path.join(root, 'release', 'win-unpacked', 'Mojian.exe');
const profileDir = path.join(root, '.e2e', process.env.MOJIAN_PACKAGED_EXE ? 'portable-profile' : 'packaged-profile');
const screenshotDir = path.join(root, '.e2e', 'screenshots');
assert.ok(fs.existsSync(exe), `Packaged executable missing: ${exe}`);
fs.rmSync(profileDir, { recursive: true, force: true });
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync(screenshotDir, { recursive: true });

const env = { ...process.env, MOJIAN_USER_DATA: profileDir };
delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--disable-gpu'],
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
  await page.waitForTimeout(900);
  console.log('[packaged] title:', await page.title());
  console.log('[packaged] userData:', await app.evaluate(({ app: electronApp }) => electronApp.getPath('userData')));
  assert.equal((await page.locator('.ProseMirror h1').first().textContent())?.trim(), '墨笺');
  assert.equal(await page.locator('.theme-pill-name').textContent(), '素笺');
  assert.equal(await page.locator('.md-toc-item').count(), 7);
  assert.equal(await page.locator('.md-math-block').count(), 1);
  assert.equal(await page.locator('.ProseMirror ul[data-type="taskList"] > li').count(), 4);
  await page.screenshot({ path: path.join(screenshotDir, '14-packaged-app.png') });
  assert.deepEqual(errors, [], `Unexpected renderer errors in packaged app: ${errors.join('\n')}`);
  console.log('[packaged] win-unpacked build starts and renders correctly.');
} catch (error) {
  console.error('[packaged] failure:', error);
  await page.screenshot({ path: path.join(screenshotDir, '99-packaged-failure.png') }).catch(() => undefined);
  process.exitCode = 1;
} finally {
  const openPage = app.windows()[0];
  if (openPage) await openPage.evaluate(() => window.mojian.window.forceClose()).catch(() => undefined);
  await Promise.race([app.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3000))]);
}
