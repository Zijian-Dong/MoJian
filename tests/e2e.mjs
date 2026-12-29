import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runDir = path.join(root, '.e2e');
const profileDir = path.join(runDir, 'profile');
const docsDir = path.join(runDir, 'docs');
const screenshotDir = path.join(root, 'docs', 'screenshots');
const testScreenshotDir = path.join(runDir, 'screenshots');
const fixturesDir = path.join(root, 'tests', 'fixtures');
const fixturesTyporaDir = path.join(fixturesDir, 'typora-themes');
const auroraCss = path.join(fixturesDir, 'aurora-theme', 'aurora.css');
const sampleImage = path.join(fixturesDir, 'sample-image.png');
const testDocPath = path.join(docsDir, 'e2e-note.md');
const exportedHtmlPath = path.join(docsDir, 'e2e-note-export.html');
const exportedPdfPath = path.join(docsDir, 'e2e-note-export.pdf');

fs.rmSync(profileDir, { recursive: true, force: true });
fs.rmSync(docsDir, { recursive: true, force: true });
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync(docsDir, { recursive: true });
fs.mkdirSync(screenshotDir, { recursive: true });
fs.mkdirSync(testScreenshotDir, { recursive: true });

const childEnv = {
  ...process.env,
  MOJIAN_USER_DATA: profileDir,
  MOJIAN_TYPORA_DIR: fixturesTyporaDir,
  ELECTRON_ENABLE_LOGGING: '1',
};
delete childEnv.ELECTRON_RUN_AS_NODE;

const app = await electron.launch({
  executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
  args: ['.', '--no-sandbox', '--disable-gpu'],
  cwd: root,
  env: childEnv,
  timeout: 60000,
});

const page = await app.firstWindow({ timeout: 60000 });
const consoleErrors = [];
const themeAssetResponses = [];
page.on('console', (message) => {
  if (message.type() === 'error') {
    consoleErrors.push(message.text());
    console.log('[console.error]', message.text());
  }
});
page.on('pageerror', (error) => {
  consoleErrors.push(error.message);
  console.log('[pageerror]', error.stack ?? error.message);
});
page.on('response', (response) => {
  if (response.status() >= 400) console.log('[resource error]', response.status(), response.url());
  if (response.url().startsWith('mojian-theme://')) themeAssetResponses.push({ url: response.url(), status: response.status() });
});

async function waitForFile(filePath, timeout = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (fs.existsSync(filePath) && fs.statSync(filePath).size > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for file: ${filePath}`);
}

async function screenshot(name) {
  await page.screenshot({ path: path.join(testScreenshotDir, name) });
}

async function shadowEval(fn, arg) {
  return page.evaluate(
    ({ source, value }) => {
      const host = document.querySelector('.editor-shadow-host');
      const shadow = host?.shadowRoot;
      if (!shadow) return null;
      const runner = new Function('shadow', 'value', `return (${source})(shadow, value);`);
      return runner(shadow, value);
    },
    { source: fn.toString(), value: arg },
  );
}

async function queueSave(filePath) {
  await app.evaluate(({ dialog: _dialog }, target) => {
    globalThis.__e2e.saveQueue.push({ canceled: false, filePath: target });
  }, filePath);
}

async function queueOpen(paths) {
  await app.evaluate(({ dialog: _dialog }, list) => {
    globalThis.__e2e.openQueue.push({ canceled: false, filePaths: list });
  }, paths);
}

async function queueMessage(response) {
  await app.evaluate(({ dialog: _dialog }, value) => {
    globalThis.__e2e.messageQueue.push(value);
  }, response);
}

async function focusEditor() {
  await page.locator('.editor-shadow-host .ProseMirror').click({ position: { x: 40, y: 24 } });
}

async function clickAfterText(selector, text) {
  const locator = page.locator(selector).filter({ hasText: text }).first();
  await locator.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
}

async function expectActiveTab(title) {
  await page.waitForFunction(
    (expected) => document.querySelector('.doc-tab.is-active .doc-tab-title')?.textContent?.trim() === expected,
    title,
    { timeout: 15000 },
  );
}

async function expectNoDirty() {
  await page.waitForFunction(() => !document.querySelector('.doc-tab.is-active')?.classList.contains('is-dirty'), null, { timeout: 15000 });
}

let stepNumber = 0;
async function step(name, callback) {
  stepNumber += 1;
  console.log(`\n[${String(stepNumber).padStart(2, '0')}] ${name}`);
  await callback();
  console.log('     ok');
}

try {
  await page.waitForSelector('.app-shell', { timeout: 30000 });
  await page.waitForSelector('.editor-shadow-host .ProseMirror', { timeout: 30000 });

  await app.evaluate(({ dialog }) => {
    globalThis.__e2e = { saveQueue: [], openQueue: [], messageQueue: [] };
    dialog.showSaveDialog = async () => globalThis.__e2e.saveQueue.shift() ?? { canceled: true };
    dialog.showOpenDialog = async () => globalThis.__e2e.openQueue.shift() ?? { canceled: true, filePaths: [] };
    dialog.showMessageBox = async () => ({ response: globalThis.__e2e.messageQueue.shift() ?? 2, checkboxChecked: false });
  });

  await step('首次启动显示欢迎文档，且不会误标为未保存', async () => {
    assert.equal(await page.locator('.doc-tab').count(), 1);
    assert.equal((await page.locator('.ProseMirror h1').first().textContent())?.trim(), '墨笺');
    assert.equal(await page.locator('.doc-tab.is-active').getAttribute('class'), 'doc-tab is-active');
    assert.equal((await page.title()).startsWith('●'), false);
    assert.equal(await page.locator('.doc-tab.is-active').getAttribute('title'), '欢迎使用墨笺.md');
    assert.equal(await page.locator('.md-toc .md-toc-item').count(), 7);
    assert.equal(await page.locator('.ProseMirror .md-math-block').count(), 1);
    assert.equal(await page.locator('.ProseMirror .md-toc').count(), 1);
    assert.equal(await page.locator('.ProseMirror pre.md-fences').count(), 1);
    assert.equal(await page.locator('.ProseMirror table').count(), 1);
    assert.equal(await page.locator('.ProseMirror ul[data-type="taskList"] > li').count(), 4);
    assert.equal(await page.locator('.outline-item').count(), 7);
    const colors = await shadowEval((shadow) => {
      const body = shadow.querySelector('body');
      const h1 = shadow.querySelector('#write h1');
      return { bg: getComputedStyle(body).backgroundColor, h1: getComputedStyle(h1).color };
    });
    assert.equal(colors.bg, 'rgb(248, 245, 239)');
    await page.waitForTimeout(400);
    await screenshot('01-initial-light.png');
  });

  await step('图文编辑、加粗快捷键与保存到磁盘', async () => {
    await page.waitForTimeout(500);
    await clickAfterText('.ProseMirror h2', '快捷键，一脉相承');
    await page.keyboard.press('Control+b');
    await page.keyboard.type('加粗文本');
    await page.keyboard.press('Control+b');
    await page.keyboard.type(' normal text 自动化验证');
    const exists = await page.locator('.ProseMirror strong').filter({ hasText: '加粗文本' }).count();
    assert.ok(exists >= 1, 'expected bold text after Ctrl+B');
    await page.waitForFunction(() => document.querySelector('.doc-tab.is-active')?.classList.contains('is-dirty'));
    await queueSave(testDocPath);
    await page.keyboard.press('Control+s');
    await waitForFile(testDocPath);
    await expectActiveTab('e2e-note.md');
    await page.waitForFunction(() => !document.querySelector('.doc-tab.is-active')?.classList.contains('is-dirty'));
    const saved = fs.readFileSync(testDocPath, 'utf8');
    assert.match(saved, /\*\*加粗文本\*\* normal text 自动化验证/);
    assert.ok(saved.includes('# 墨笺'));
    assert.equal(await page.locator('.status-path-text').textContent(), testDocPath);
  });

  await step('切换夜航主题，界面与文档配色同步变暗', async () => {
    await page.locator('.theme-pill').click();
    await page.waitForSelector('.theme-center-modal');
    assert.equal(await page.locator('.theme-card').count(), 4);
    await page.waitForTimeout(350);
    const previewCount = await page.locator('.theme-preview-host').evaluateAll((hosts) => hosts.filter((host) => host.shadowRoot?.querySelector('#write h1')).length);
    assert.equal(previewCount, 4);
    await screenshot('03-theme-center.png');
    await page.locator('.theme-card').filter({ hasText: '夜航' }).click();
    await page.waitForSelector('.app-shell[data-ui-theme="dark"]');
    await page.locator('.theme-center-modal .modal-close').click();
    await page.waitForSelector('.theme-center-modal', { state: 'detached' });
    await page.waitForTimeout(350);
    const dark = await shadowEval((shadow) => {
      const body = shadow.querySelector('body');
      const h1 = shadow.querySelector('#write h1');
      return { bg: getComputedStyle(body).backgroundColor, h1: getComputedStyle(h1).color };
    });
    assert.equal(dark.bg, 'rgb(20, 22, 26)');
    assert.equal(await page.locator('.theme-pill-name').textContent(), '夜航');
    await screenshot('02-dark-theme.png');
  });

  await step('导入真实的 Typora CSS 主题并验证字体、配色与资源复制', async () => {
    await page.locator('.theme-pill').click();
    await page.waitForSelector('.theme-center-modal');
    await queueOpen([auroraCss]);
    await page.locator('.theme-import-card').click();
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.theme-card .theme-card-name')).some((node) => node.textContent?.trim() === 'Aurora'), null, { timeout: 15000 });
    await page.waitForSelector('.theme-card.is-active');
    assert.ok((await page.locator('.theme-card.is-active .theme-card-name').textContent())?.includes('Aurora'));
    await page.locator('.theme-center-modal .modal-close').click();
    await page.waitForSelector('.theme-center-modal', { state: 'detached' });
    await page.waitForTimeout(450);
    const imported = await shadowEval((shadow) => {
      const body = shadow.querySelector('body');
      const h1 = shadow.querySelector('#write h1');
      const h2 = shadow.querySelector('#write h2');
      return {
        h1: getComputedStyle(h1).color,
        h2: getComputedStyle(h2).color,
        backgroundImage: getComputedStyle(body).backgroundImage,
        backgroundColor: getComputedStyle(body).backgroundColor,
      };
    });
    assert.equal(imported.h1, 'rgb(155, 44, 44)');
    assert.equal(imported.h2, 'rgb(12, 90, 80)');
    assert.equal(imported.backgroundColor, 'rgb(243, 237, 226)');
    assert.ok(imported.backgroundImage.includes('mojian-theme://'), imported.backgroundImage);
    const themes = await page.evaluate(() => window.mojian.themes.list());
    const aurora = themes.find((theme) => theme.name === 'Aurora');
    assert.ok(aurora && !aurora.builtIn);
    assert.ok(aurora.css.includes('mojian-theme://'), 'relative url should be rewritten to the theme protocol');
    const assetFolder = path.join(profileDir, 'themes', aurora.id, 'assets');
    const assets = fs.readdirSync(assetFolder);
    assert.ok(assets.some((name) => name.endsWith('.svg')), `expected copied svg in ${assetFolder}`);
    assert.ok(assets.some((name) => name.endsWith('.woff2')), `expected copied woff2 font in ${assetFolder}`);
    assert.ok(aurora.css.includes('@font-face'), 'theme font-face rules should be preserved');
    await page.waitForFunction(() => Array.from(document.fonts).some((font) => font.family.replace(/["']/g, '').includes('Inter Variable')), null, { timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(250);
    assert.ok(
      themeAssetResponses.some((response) => response.status === 200 && response.url.endsWith('.woff2')),
      `theme webfont asset should be fetched through mojian-theme://: ${JSON.stringify(themeAssetResponses)}`,
    );
    assert.equal(await page.locator('.app-shell').getAttribute('data-ui-theme'), 'light');
    await screenshot('04-imported-typora-theme.png');
  });

  await step('F1 快捷键参考可以打开并用 Esc 关闭', async () => {
    await focusEditor();
    await page.keyboard.press('F1');
    await page.waitForSelector('.shortcuts-modal');
    assert.ok((await page.locator('.shortcuts-modal kbd').count()) > 40);
    await screenshot('07-shortcuts.png');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.shortcuts-modal', { state: 'detached' });
  });

  await step('Ctrl+/ 切换源码模式，编辑后切回图文模式并保持格式', async () => {
    await focusEditor();
    await page.keyboard.press('Control+/');
    await page.waitForSelector('.cm-editor');
    await page.waitForTimeout(250);
    const sourceText = await page.locator('.cm-content').innerText();
    assert.ok(sourceText.includes('# 墨笺'));
    assert.ok(sourceText.includes('**加粗文本**'));
    await screenshot('05-source-mode.png');
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('## 源码模式测试');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('来自源码模式的 **内容**。');
    await page.waitForTimeout(200);
    await page.keyboard.press('Control+/');
    await page.waitForSelector('.editor-shadow-host .ProseMirror');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.doc-tab.is-active .doc-tab-title')).length === 1);
    const headingVisible = await shadowEval((shadow) => Array.from(shadow.querySelectorAll('#write h2')).some((h) => h.textContent?.includes('源码模式测试')));
    assert.equal(headingVisible, true);
    const strongVisible = await shadowEval((shadow) => Array.from(shadow.querySelectorAll('#write strong')).some((s) => s.textContent?.includes('内容')));
    assert.equal(strongVisible, true);
    await page.keyboard.press('Control+s');
    await page.waitForTimeout(500);
    await expectNoDirty();
    assert.ok(fs.readFileSync(testDocPath, 'utf8').includes('## 源码模式测试'));
  });

  await step('查找替换：Ctrl+F / Ctrl+H / 全部替换', async () => {
    await focusEditor();
    await page.keyboard.press('Control+f');
    await page.waitForSelector('.findbar');
    const findInput = page.locator('.findbar-input').first();
    await findInput.fill('加粗文本');
    await page.waitForFunction(() => !document.querySelector('.findbar-count')?.textContent?.startsWith('0/0'), null, { timeout: 10000 });
    await findInput.press('Enter');
    await page.keyboard.press('Control+h');
    await page.waitForSelector('.findbar-replace-row');
    const replaceInput = page.locator('.findbar-replace-input');
    await replaceInput.fill('已替换文本');
    await page.locator('.findbar-text-button').filter({ hasText: '全部替换' }).click();
    await shadowEval(
      (shadow) =>
        new Promise((resolve) => {
          const start = Date.now();
          const tick = () => {
            const text = shadow.querySelector('#write')?.textContent ?? '';
            if (text.includes('已替换文本') && !text.includes('加粗文本')) resolve(true);
            else if (Date.now() - start > 8000) resolve(false);
            else setTimeout(tick, 80);
          };
          tick();
        }),
    );
    const replaced = await shadowEval((shadow) => {
      const text = shadow.querySelector('#write')?.textContent ?? '';
      return text.includes('已替换文本') && !text.includes('加粗文本');
    });
    assert.equal(replaced, true);
    await screenshot('06-find-replace.png');
    await page.locator('.findbar-close').click();
    await page.waitForSelector('.findbar', { state: 'detached' });
    await page.keyboard.press('Control+s');
    await page.waitForTimeout(450);
    await expectNoDirty();
    assert.ok(fs.readFileSync(testDocPath, 'utf8').includes('已替换文本'));
  });

  await step('超链接、本地图片、数学公式与表格的插入与保存', async () => {
    await focusEditor();
    await page.keyboard.press('Control+/');
    await page.waitForSelector('.cm-editor');
    await page.keyboard.press('Control+/');
    await page.waitForSelector('.editor-shadow-host .ProseMirror');
    await page.waitForTimeout(300);
    await expectNoDirty();
    await clickAfterText('.ProseMirror h2', '快捷键，一脉相承');
    await page.keyboard.press('Control+k');
    await page.waitForSelector('.link-modal');
    await page.locator('.link-modal input').nth(0).fill('OpenAI');
    await page.locator('.link-modal input').nth(1).fill('openai.com');
    await page.locator('.link-modal .primary-button').click();
    await page.waitForSelector('.link-modal', { state: 'detached' });
    await page.waitForFunction(() => {
      const host = document.querySelector('.editor-shadow-host');
      return Boolean(host?.shadowRoot?.querySelector('a[href="https://openai.com"]'));
    });

    await page.waitForTimeout(120);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Control+Shift+i');
    await page.waitForSelector('.image-modal');
    await queueOpen([sampleImage]);
    await page.locator('.image-modal .compact-button').click();
    await page.waitForFunction((name) => (document.querySelector('.image-modal input')?.value ?? '').includes(name), 'sample-image.png');
    await page.locator('.image-modal .primary-button').click();
    await page.waitForSelector('.image-modal', { state: 'detached' });
    await page.waitForFunction(() => {
      const host = document.querySelector('.editor-shadow-host');
      const image = host?.shadowRoot?.querySelector('.ProseMirror img');
      return Boolean(image && image.complete && image.naturalWidth > 0);
    });
    const imageRelative = await shadowEval((shadow) => {
      const image = shadow.querySelector('.ProseMirror img');
      return { src: image?.getAttribute('src'), raw: image?.getAttribute('data-md-src') };
    });
    assert.ok(imageRelative.src?.startsWith('mojian-doc://'));
    assert.ok(imageRelative.raw?.startsWith('assets/'), JSON.stringify(imageRelative));
    const assetPath = path.join(docsDir, imageRelative.raw);
    assert.ok(fs.existsSync(assetPath), `expected copied asset at ${assetPath}`);

    await page.waitForTimeout(150);
    await page.keyboard.press('Control+Shift+m');
    await page.waitForSelector('.math-modal');
    await page.locator('.math-modal textarea').fill('\\frac{a}{b} = 1');
    await page.locator('.math-modal .primary-button').click();
    await page.waitForSelector('.math-modal', { state: 'detached' });
    const mathCount = await page.locator('.ProseMirror .md-math-block').count();
    assert.equal(mathCount, 2);

    await page.waitForTimeout(150);
    await page.keyboard.press('Control+t');
    await page.waitForFunction(() => Array.from(document.querySelector('.editor-shadow-host')?.shadowRoot?.querySelectorAll('.ProseMirror table') ?? []).length === 2);
    await page.keyboard.press('Control+s');
    await page.waitForTimeout(550);
    await expectNoDirty();
    const saved = fs.readFileSync(testDocPath, 'utf8');
    assert.ok(saved.includes('[OpenAI](https://openai.com)'));
    assert.ok(saved.includes(imageRelative.raw));
    assert.ok(saved.includes('\\frac{a}{b} = 1'));
    assert.ok(saved.includes('| --- |'));
  });

  await step('导出 HTML 与 PDF（包含主题 CSS、KaTeX 公式和内嵌图片）', async () => {
    await queueSave(exportedHtmlPath);
    await page.locator('.menu-trigger').filter({ hasText: '文件' }).click();
    await page.locator('.menu-item').filter({ hasText: '导出为 HTML' }).click();
    await waitForFile(exportedHtmlPath, 20000);
    const html = fs.readFileSync(exportedHtmlPath, 'utf8');
    assert.ok(html.includes('<!doctype html>'));
    assert.ok(html.includes('<title>e2e-note</title>'));
    assert.ok(html.includes('md-toc-item'));
    assert.ok(html.includes('class="katex"'));
    assert.ok(html.includes('md-math-block'));
    assert.ok(html.includes('data:image/png;base64,'));
    assert.ok(html.includes('data:image/svg+xml;base64,'), 'imported theme background asset should be inlined in export CSS');
    assert.ok(html.includes('data:font/woff2;base64,'), 'imported theme webfont should be inlined in export CSS');
    assert.ok(html.includes('#9b2c2c'), 'imported theme rules should be present in export');
    assert.ok(!html.includes('mojian-theme://'));
    assert.ok(!html.includes('data-mojian-toc="true"'));

    await page.waitForTimeout(200);
    await queueSave(exportedPdfPath);
    await page.locator('.menu-trigger').filter({ hasText: '文件' }).click();
    await page.locator('.menu-item').filter({ hasText: '导出为 PDF' }).click();
    await waitForFile(exportedPdfPath, 40000);
    const pdf = fs.readFileSync(exportedPdfPath);
    assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(pdf.length > 12000, `pdf too small: ${pdf.length}`);
    await page.waitForSelector('.busy-pill', { state: 'detached', timeout: 15000 });
  });

  await step('大纲跳转、打开文件夹与文件树、快速打开', async () => {
    await page.locator('.outline-item').filter({ hasText: '公式与目录' }).click();
    await page.waitForFunction(() => document.querySelector('.outline-item.is-active')?.textContent?.includes('公式与目录'), null, { timeout: 8000 });
    await page.locator('.sidebar-tab').filter({ hasText: '文件' }).click();
    await page.waitForSelector('.files-no-folder');
    await queueOpen([docsDir]);
    await page.locator('.primary-soft-button').click();
    await page.waitForSelector('.tree-list');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.tree-file')).some((node) => node.textContent?.includes('e2e-note.md')), null, { timeout: 10000 });
    assert.equal(await page.locator('.folder-name').textContent(), 'docs');
    await screenshot('08-files-sidebar.png');
    await page.locator('.outline-item').count().catch(() => 0);
    await focusEditor();
    await page.keyboard.press('Control+p');
    await page.waitForSelector('.quick-open-modal');
    await page.locator('.quick-open-search input').fill('没有这个文档');
    await page.waitForSelector('.quick-open-empty');
    await page.locator('.quick-open-search input').fill('e2e-note');
    await page.waitForFunction(() => document.querySelectorAll('.quick-open-item').length >= 1);
    await page.locator('.quick-open-search input').press('Enter');
    await page.waitForSelector('.quick-open-modal', { state: 'detached' });
    await expectActiveTab('e2e-note.md');
  });

  await step('偏好设置中开启自动保存，停止输入后自动写入磁盘', async () => {
    await focusEditor();
    await page.keyboard.press('Control+,');
    await page.waitForSelector('.settings-modal');
    const autoSaveRow = page.locator('.settings-row').filter({ hasText: '自动保存已命名的文档' });
    await autoSaveRow.locator('.switch-track').click();
    assert.equal(await autoSaveRow.locator('.switch-input').isChecked(), true);
    await page.locator('.settings-modal .modal-close').click();
    await page.waitForSelector('.settings-modal', { state: 'detached' });
    await page.waitForTimeout(120);
    await page.locator('.ProseMirror p').filter({ hasText: 'normal text 自动化验证' }).first().click();
    await page.keyboard.press('End');
    await page.keyboard.type(' AUTO_SAVE_MARKER');
    const autoSavePattern = /AUTO\\?_SAVE\\?_MARKER/;
    const started = Date.now();
    while (Date.now() - started < 6000) {
      if (autoSavePattern.test(fs.readFileSync(testDocPath, 'utf8'))) break;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    assert.ok(autoSavePattern.test(fs.readFileSync(testDocPath, 'utf8')), 'auto-save should flush changes');
    await page.waitForFunction(() => !document.querySelector('.doc-tab.is-active')?.classList.contains('is-dirty'), null, { timeout: 5000 });
  });

  await step('多标签：Ctrl+N、标题快捷键、未保存关闭确认、Ctrl+Shift+T 恢复', async () => {
    await focusEditor();
    await page.keyboard.press('Control+n');
    await expectActiveTab('未命名.md');
    assert.equal(await page.locator('.doc-tab').count(), 2);
    await page.waitForFunction(() => {
      const shadow = document.querySelector('.editor-shadow-host')?.shadowRoot;
      const editor = shadow?.querySelector('.ProseMirror');
      return Boolean(editor && shadow?.activeElement === editor && editor.textContent === '');
    });
    await page.keyboard.type('快捷键验证');
    await page.keyboard.press('Control+2');
    await page.waitForFunction(() => Array.from(document.querySelector('.editor-shadow-host')?.shadowRoot?.querySelectorAll('.ProseMirror h2') ?? []).some((h) => h.textContent === '快捷键验证'));
    await page.keyboard.press('Control+0');
    await page.waitForFunction(() => Array.from(document.querySelector('.editor-shadow-host')?.shadowRoot?.querySelectorAll('.ProseMirror p') ?? []).some((p) => p.textContent === '快捷键验证'));
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('alpha beta gamma');
    await page.keyboard.press('Control+d');
    await page.keyboard.type('done');
    await page.keyboard.press('Home');
    await page.keyboard.press('Control+Shift+d');
    await page.waitForFunction(() => Array.from(document.querySelector('.editor-shadow-host')?.shadowRoot?.querySelectorAll('.ProseMirror p') ?? []).some((p) => p.textContent?.trim() === 'beta done'));
    await page.keyboard.press('Control+e');
    const styledSelection = await shadowEval((shadow) => (shadow.getSelection ? shadow.getSelection()?.toString() : window.getSelection()?.toString()) ?? '');
    assert.ok(styledSelection.includes('beta done'), `Ctrl+E should select the paragraph, got: ${styledSelection}`);
    await page.keyboard.press('Control+j');
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Control+Shift+x');
    await page.keyboard.type('待办验证');
    await page.waitForFunction(() =>
      Array.from(document.querySelector('.editor-shadow-host')?.shadowRoot?.querySelectorAll('.ProseMirror ul[data-type="taskList"] li') ?? []).some((li) =>
        li.textContent?.includes('待办验证'),
      ),
    );
    await page.keyboard.press('Control+Tab');
    await expectActiveTab('e2e-note.md');
    await page.waitForTimeout(250);
    await page.keyboard.press('Control+Shift+Tab');
    await expectActiveTab('未命名.md');
    await page.waitForTimeout(250);
    await queueMessage(1);
    await page.keyboard.press('Control+w');
    await page.waitForFunction(() => document.querySelectorAll('.doc-tab').length === 1);
    await expectActiveTab('e2e-note.md');
    await page.waitForTimeout(250);
    await page.keyboard.press('Control+Shift+t');
    await page.waitForFunction(() => document.querySelectorAll('.doc-tab').length === 2);
    await expectActiveTab('未命名.md');
    await page.waitForFunction(() => Array.from(document.querySelector('.editor-shadow-host')?.shadowRoot?.querySelectorAll('.ProseMirror p') ?? []).some((p) => p.textContent?.includes('快捷键验证')));
    await screenshot('09-tabs-and-task-list.png');
    await queueMessage(1);
    await page.keyboard.press('Control+w');
    await page.waitForFunction(() => document.querySelectorAll('.doc-tab').length === 1);
    await expectActiveTab('e2e-note.md');
  });

  await step('从本机 Typora 主题目录扫描并导入主题，再移除导入的主题', async () => {
    await page.locator('.theme-pill').click();
    await page.waitForSelector('.theme-center-modal');
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.typora-item-name')).some((node) => node.textContent?.includes('Local Cabin')), null, { timeout: 10000 });
    const localRow = page.locator('.typora-item').filter({ hasText: 'Local Cabin' });
    await localRow.locator('.small-action-button').click();
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.theme-card .theme-card-name')).some((node) => node.textContent?.trim() === 'Local Cabin'), null, { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('.theme-card.is-active .theme-card-name')?.textContent?.trim() === 'Local Cabin');
    await page.locator('.theme-center-modal .modal-close').click();
    await page.waitForSelector('.theme-center-modal', { state: 'detached' });
    await page.waitForTimeout(350);
    const localH2 = await shadowEval((shadow) => getComputedStyle(shadow.querySelector('#write h2')).color);
    assert.equal(localH2, 'rgb(56, 94, 143)');

    await page.locator('.theme-pill').click();
    await page.waitForSelector('.theme-center-modal');
    for (const name of ['Local Cabin', 'Aurora']) {
      await queueMessage(0);
      const card = page.locator('.theme-card').filter({ has: page.locator('.theme-card-name', { hasText: name }) });
      await card.hover();
      await card.locator('.theme-delete-button').click();
      await page.waitForFunction((themeName) => !Array.from(document.querySelectorAll('.theme-card .theme-card-name')).some((node) => node.textContent?.trim() === themeName), name, { timeout: 10000 });
    }
    assert.equal(await page.locator('.theme-card').count(), 4);
    await page.waitForFunction(() => document.querySelector('.theme-card.is-active .theme-card-name')?.textContent?.trim() === '素笺', null, { timeout: 8000 });
    await page.waitForFunction(() => {
      const row = Array.from(document.querySelectorAll('.typora-item')).find((node) => node.textContent?.includes('Local Cabin'));
      return Boolean(row && row.querySelector('.small-action-button')?.textContent?.includes('导入') && !row.querySelector('.small-action-button')?.textContent?.includes('重新'));
    });
    await screenshot('10-theme-center-final.png');
    await page.locator('.theme-center-modal .modal-close').click();
    await page.waitForSelector('.theme-center-modal', { state: 'detached' });
  });

  await step('关闭前持久化会话、最近文件、主题和自动保存设置', async () => {
    await page.waitForTimeout(900);
    const page2 = page;
    await page2.evaluate(() => window.mojian.window.forceClose()).catch(() => undefined);
    await Promise.race([app.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3000))]);
    assert.ok(fs.existsSync(path.join(profileDir, 'state.json')));
    const state = JSON.parse(fs.readFileSync(path.join(profileDir, 'state.json'), 'utf8'));
    assert.equal(state.settings.themeId, 'sujian');
    assert.equal(state.settings.autoSave, true);
    assert.ok(state.recent.some((entry) => entry.path === testDocPath));
    assert.ok(state.session.tabs.some((tab) => tab.path === testDocPath));
    assert.equal(state.session.tabs[state.session.activeIndex].path, testDocPath);
  });

  assert.deepEqual(consoleErrors, [], `Unexpected renderer errors: ${consoleErrors.join('\n')}`);
  console.log('\nAll e2e checks passed.');
} catch (error) {
  console.error('\nE2E failure:', error);
  await screenshot('99-failure.png').catch(() => undefined);
  const host = await page.evaluate(() => document.querySelector('.editor-shadow-host')?.shadowRoot?.querySelector('.ProseMirror')?.innerHTML.slice(0, 1600)).catch(() => 'n/a');
  console.error('Editor HTML snapshot:', host);
  process.exitCode = 1;
} finally {
  const openPage = app.windows()[0];
  if (openPage) await openPage.evaluate(() => window.mojian.window.forceClose()).catch(() => undefined);
  await Promise.race([app.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3000))]);
}
