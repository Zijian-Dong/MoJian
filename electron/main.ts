import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  protocol,
  shell,
  type IpcMainInvokeEvent,
  type OpenDialogOptions,
  type SaveDialogOptions,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AppInfo,
  AppSettings,
  ConfirmOptions,
  DocFile,
  LineEnding,
  OpenDialogResult,
  SaveAsResult,
  SaveFilePayload,
  SessionData,
  StoreData,
  TextEncoding,
  ThemeImportResult,
  TreeNode,
} from '../shared/types';
import {
  exportCssWithInlineAssets,
  getThemeCss,
  importThemePaths,
  listThemes,
  readThemeAsset,
  removeTheme,
  scanTyporaThemes,
  typoraThemesDir,
} from './themes';

const MARKDOWN_EXTENSIONS = ['md', 'markdown', 'mdown', 'mkd', 'mdwn', 'mdtxt', 'mdtext', 'txt'];
const TEXT_EXTENSION_SET = new Set(MARKDOWN_EXTENSIONS.map((ext) => `.${ext}`));
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico', '.avif', '.apng', '.jfif'];
const IMAGE_EXTENSION_SET = new Set(IMAGE_EXTENSIONS);
const MIME_BY_EXTENSION: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.jfif': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.apng': 'image/apng',
};
const MARKDOWN_FILTERS = [
  { name: 'Markdown 文档', extensions: MARKDOWN_EXTENSIONS },
  { name: '所有文件', extensions: ['*'] },
];
const IMAGE_FILTERS = [
  { name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif'] },
  { name: '所有文件', extensions: ['*'] },
];
const DEFAULT_SETTINGS: AppSettings = {
  themeId: 'sujian',
  zoom: 1,
  autoSave: false,
  sidebarOpen: true,
  sidebarPanel: 'outline',
  focusMode: false,
  typewriterMode: false,
  lastFolder: null,
  welcomeSeen: false,
};

if (process.env.MOJIAN_USER_DATA) {
  const userDataPath = path.resolve(process.env.MOJIAN_USER_DATA);
  fs.mkdirSync(userDataPath, { recursive: true });
  app.setPath('userData', userDataPath);
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'mojian-theme', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: 'mojian-doc', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: 'mojian-file', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

let mainWindow: BrowserWindow | null = null;
let allowWindowClose = false;
const docBases = new Map<string, string>();
const pendingOpenPaths: string[] = [];
let lastKnownSettings: AppSettings = { ...DEFAULT_SETTINGS };

function stateFilePath(): string {
  return path.join(app.getPath('userData'), 'state.json');
}

function normalizeSession(input: unknown): SessionData {
  const value = (input ?? {}) as Partial<SessionData>;
  const tabs = Array.isArray(value.tabs)
    ? value.tabs
        .filter((tab): tab is NonNullable<typeof tab> => Boolean(tab) && typeof tab === 'object')
        .map((tab) => ({
          path: typeof tab.path === 'string' ? tab.path : null,
          title: typeof tab.title === 'string' && tab.title.trim() ? tab.title : '未命名.md',
          content: typeof tab.content === 'string' ? tab.content : '',
          savedContent: typeof tab.savedContent === 'string' ? tab.savedContent : typeof tab.content === 'string' ? tab.content : '',
          dirty: Boolean(tab.dirty),
          encoding: tab.encoding === 'utf-8-bom' ? ('utf-8-bom' as const) : ('utf-8' as const),
          eol: tab.eol === 'crlf' ? ('crlf' as const) : ('lf' as const),
        }))
    : [];
  const activeIndex = Math.max(0, Math.min(tabs.length - 1, Number.isInteger(value.activeIndex) ? Number(value.activeIndex) : 0));
  return { tabs, activeIndex: tabs.length ? activeIndex : 0 };
}

function readStore(): StoreData {
  let parsed: Partial<StoreData> = {};
  try {
    parsed = JSON.parse(fs.readFileSync(stateFilePath(), 'utf8')) as Partial<StoreData>;
  } catch {
    // First launch or a damaged state file: fall back to safe defaults.
  }
  const settings: AppSettings = { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) };
  settings.zoom = Math.max(0.6, Math.min(2, Number(settings.zoom) || 1));
  settings.sidebarPanel = settings.sidebarPanel === 'files' ? 'files' : 'outline';
  const recent = Array.isArray(parsed.recent)
    ? parsed.recent.filter((entry) => entry && typeof entry.path === 'string' && typeof entry.name === 'string').slice(0, 30)
    : [];
  lastKnownSettings = settings;
  return { settings, recent, session: normalizeSession(parsed.session) };
}

function writeStore(data: StoreData): void {
  const normalized: StoreData = {
    settings: { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) },
    recent: Array.isArray(data.recent) ? data.recent.slice(0, 30) : [],
    session: normalizeSession(data.session),
  };
  lastKnownSettings = normalized.settings;
  const target = stateFilePath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temp, JSON.stringify(normalized), 'utf8');
    fs.renameSync(temp, target);
  } catch {
    try {
      fs.rmSync(temp, { force: true });
    } catch {
      // Ignore cleanup errors for the temporary state file.
    }
    fs.writeFileSync(target, JSON.stringify(normalized), 'utf8');
  }
}

function decodeTextFile(raw: Buffer): { content: string; encoding: TextEncoding; eol: LineEnding } {
  const hasBom = raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
  let content = raw.toString('utf8');
  if (hasBom) content = content.slice(1);
  const eol: LineEnding = content.includes('\r\n') ? 'crlf' : 'lf';
  content = content.replace(/\r\n?/g, '\n');
  return { content, encoding: hasBom ? 'utf-8-bom' : 'utf-8', eol };
}

function encodeTextFile(content: string, encoding: TextEncoding, eol: LineEnding): Buffer {
  const normalized = content.replace(/\r\n?/g, '\n');
  const withEndings = eol === 'crlf' ? normalized.replace(/\n/g, '\r\n') : normalized;
  const data = Buffer.from(withEndings, 'utf8');
  return encoding === 'utf-8-bom' ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), data]) : data;
}

function docFileFromDisk(filePath: string): DocFile {
  const absolute = path.resolve(filePath);
  const stat = fs.statSync(absolute);
  if (!stat.isFile()) throw new Error('目标不是文件');
  const raw = fs.readFileSync(absolute);
  const decoded = decodeTextFile(raw);
  return {
    path: absolute,
    name: path.basename(absolute),
    dir: path.dirname(absolute),
    content: decoded.content,
    encoding: decoded.encoding,
    eol: decoded.eol,
    mtimeMs: stat.mtimeMs,
  };
}

function writeDocFile(payload: SaveFilePayload): DocFile {
  const absolute = path.resolve(payload.path);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  const data = encodeTextFile(payload.content, payload.encoding, payload.eol);
  const temp = `${absolute}.${process.pid}.mojian-tmp`;
  try {
    fs.writeFileSync(temp, data);
    fs.renameSync(temp, absolute);
  } catch (error) {
    try {
      fs.rmSync(temp, { force: true });
    } catch {
      // Ignore cleanup errors.
    }
    try {
      fs.writeFileSync(absolute, data);
    } catch {
      throw error;
    }
  }
  const stat = fs.statSync(absolute);
  return {
    path: absolute,
    name: path.basename(absolute),
    dir: path.dirname(absolute),
    content: payload.content,
    encoding: payload.encoding,
    eol: payload.eol,
    mtimeMs: stat.mtimeMs,
  };
}

function browserWindowForDialog(): BrowserWindow | undefined {
  return BrowserWindow.getFocusedWindow() ?? mainWindow ?? undefined;
}

function ensureExtension(filePath: string, extension: string): string {
  return path.extname(filePath) ? filePath : `${filePath}${extension}`;
}

function imageMime(file: string): string {
  return MIME_BY_EXTENSION[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
}

function isImageFile(file: string): boolean {
  return IMAGE_EXTENSION_SET.has(path.extname(file).toLowerCase());
}

function walkMarkdownTree(dir: string, depth: number, state: { count: number }): TreeNode[] {
  if (depth > 6 || state.count > 2200) return [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const folders: TreeNode[] = [];
  const files: TreeNode[] = [];
  for (const entry of entries) {
    if (state.count > 2200) break;
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      state.count += 1;
      const children = walkMarkdownTree(full, depth + 1, state);
      if (children.length > 0) folders.push({ name: entry.name, path: full, type: 'folder', children });
    } else if (entry.isFile() && TEXT_EXTENSION_SET.has(path.extname(entry.name).toLowerCase())) {
      state.count += 1;
      files.push({ name: entry.name, path: full, type: 'file' });
    }
  }
  folders.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
  files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
  return [...folders, ...files];
}

function registerProtocolHandlers(): void {
  const assetResponse = (data: Buffer, mime: string): Response =>
    new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache',
      },
    });
  const notFound = (): Response => new Response('Not found', { status: 404 });

  protocol.handle('mojian-theme', (request) => {
    try {
      const url = new URL(request.url);
      const asset = readThemeAsset(url.hostname, url.pathname.replace(/^\/+/, ''));
      if (!asset) return notFound();
      return assetResponse(asset.data, asset.mime);
    } catch {
      return notFound();
    }
  });

  protocol.handle('mojian-doc', (request) => {
    try {
      const url = new URL(request.url);
      const baseDir = docBases.get(url.hostname.toLowerCase());
      if (!baseDir) return notFound();
      let relative: string;
      try {
        relative = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      } catch {
        return notFound();
      }
      const file = path.resolve(baseDir, relative);
      if (!isImageFile(file) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return notFound();
      return assetResponse(fs.readFileSync(file), imageMime(file));
    } catch {
      return notFound();
    }
  });

  protocol.handle('mojian-file', (request) => {
    try {
      const url = new URL(request.url);
      const token = url.pathname.replace(/^\/+/, '');
      const file = Buffer.from(token, 'base64url').toString('utf8');
      if (!path.isAbsolute(file) || !isImageFile(file) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return notFound();
      return assetResponse(fs.readFileSync(file), imageMime(file));
    } catch {
      return notFound();
    }
  });
}

function extractOpenPaths(args: string[], cwd = process.cwd()): string[] {
  const result: string[] = [];
  for (const arg of args) {
    if (!arg || arg.startsWith('-')) continue;
    const candidate = path.isAbsolute(arg) ? arg : path.resolve(cwd, arg);
    try {
      if (TEXT_EXTENSION_SET.has(path.extname(candidate).toLowerCase()) && fs.statSync(candidate).isFile()) {
        result.push(candidate);
      }
    } catch {
      // The argument is not an existing document path.
    }
  }
  return [...new Set(result)];
}

function createWindow(show = true): BrowserWindow {
  allowWindowClose = false;
  const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');
  const window = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    show: false,
    backgroundColor: lastKnownSettings.themeId === 'yehang' ? '#181a1e' : '#f3efe7',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      backgroundThrottling: false,
    },
  });
  mainWindow = window;

  window.once('ready-to-show', () => {
    if (show) window.show();
  });
  window.on('maximize', () => window.webContents.send('window:maximized', true));
  window.on('unmaximize', () => window.webContents.send('window:maximized', false));
  window.on('enter-full-screen', () => window.webContents.send('window:fullscreen', true));
  window.on('leave-full-screen', () => window.webContents.send('window:fullscreen', false));
  window.on('close', (event) => {
    if (!allowWindowClose) {
      event.preventDefault();
      window.webContents.send('app:request-close');
    }
  });
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null;
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:|mailto:)/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    const devServer = process.env.MOJIAN_DEV_SERVER_URL;
    if (devServer && url.startsWith(devServer)) return;
    if (url.startsWith('file:')) return;
    event.preventDefault();
    if (/^(https?:|mailto:)/i.test(url)) void shell.openExternal(url);
  });

  const devServer = process.env.MOJIAN_DEV_SERVER_URL;
  if (devServer) {
    void window.loadURL(devServer);
  } else {
    void window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
  return window;
}

function registerIpcHandlers(): void {
  ipcMain.handle('app:getInfo', (): AppInfo => {
    const typoraDir = typoraThemesDir();
    return {
      version: app.getVersion(),
      platform: process.platform,
      typoraThemeDir: typoraDir,
      typoraThemeDirExists: fs.existsSync(typoraDir),
      documentsDir: app.getPath('documents'),
      userDataDir: app.getPath('userData'),
    };
  });
  ipcMain.handle('app:consumeOpenFiles', (): string[] => pendingOpenPaths.splice(0, pendingOpenPaths.length));

  ipcMain.handle('store:get', (): StoreData => readStore());
  ipcMain.handle('store:set', (_event, data: StoreData) => {
    writeStore(data);
  });

  ipcMain.handle('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize();
  });
  ipcMain.handle('window:toggleMaximize', (event): boolean => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return false;
    if (window.isMaximized()) window.unmaximize();
    else window.maximize();
    return window.isMaximized();
  });
  ipcMain.handle('window:isMaximized', (event): boolean => BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false);
  ipcMain.handle('window:requestClose', (event) => {
    event.sender.send('app:request-close');
  });
  ipcMain.handle('window:forceClose', (event) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return;
    allowWindowClose = true;
    window.close();
  });
  ipcMain.handle('window:newWindow', () => {
    createWindow(true);
  });
  ipcMain.handle('window:toggleFullScreen', (event): boolean => {
    const window = BrowserWindow.fromWebContents(event.sender);
    if (!window) return false;
    window.setFullScreen(!window.isFullScreen());
    return window.isFullScreen();
  });
  ipcMain.handle('window:setZoom', (event, factor: number) => {
    const clamped = Math.max(0.6, Math.min(2, Number(factor) || 1));
    event.sender.setZoomFactor(clamped);
  });

  ipcMain.handle('docs:openDialog', async (): Promise<OpenDialogResult> => {
    const options: OpenDialogOptions = {
      title: '打开 Markdown 文档',
      filters: MARKDOWN_FILTERS,
      properties: ['openFile', 'multiSelections'],
    };
    const owner = browserWindowForDialog();
    const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
    if (result.canceled) return { canceled: true, files: [] };
    const files: DocFile[] = [];
    for (const filePath of result.filePaths) {
      try {
        files.push(docFileFromDisk(filePath));
      } catch {
        // Skip files that could not be read and continue opening the rest.
      }
    }
    return { canceled: false, files };
  });
  ipcMain.handle('docs:readFile', (_event, filePath: string): DocFile => docFileFromDisk(filePath));
  ipcMain.handle('docs:saveFile', (_event, payload: SaveFilePayload): DocFile => writeDocFile(payload));
  ipcMain.handle(
    'docs:saveAs',
    async (_event, options: { defaultPath?: string; content: string; encoding: TextEncoding; eol: LineEnding }): Promise<SaveAsResult> => {
      const dialogOptions: SaveDialogOptions = {
        title: '保存 Markdown 文档',
        defaultPath: options.defaultPath || '未命名.md',
        filters: MARKDOWN_FILTERS,
      };
      const owner = browserWindowForDialog();
      const result = owner ? await dialog.showSaveDialog(owner, dialogOptions) : await dialog.showSaveDialog(dialogOptions);
      if (result.canceled || !result.filePath) return { canceled: true };
      const filePath = ensureExtension(result.filePath, '.md');
      return {
        canceled: false,
        file: writeDocFile({ path: filePath, content: options.content, encoding: options.encoding, eol: options.eol }),
      };
    },
  );
  ipcMain.handle('docs:pickFolder', async (): Promise<string | null> => {
    const owner = browserWindowForDialog();
    const result = owner
      ? await dialog.showOpenDialog(owner, { title: '打开文件夹', properties: ['openDirectory', 'createDirectory'] })
      : await dialog.showOpenDialog({ title: '打开文件夹', properties: ['openDirectory', 'createDirectory'] });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
  ipcMain.handle('docs:listTree', (_event, dir: string): TreeNode[] => {
    const absolute = path.resolve(dir);
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isDirectory()) return [];
    return walkMarkdownTree(absolute, 0, { count: 0 });
  });
  ipcMain.handle('docs:pickImage', async (): Promise<string | null> => {
    const owner = browserWindowForDialog();
    const options: OpenDialogOptions = { title: '选择图片', filters: IMAGE_FILTERS, properties: ['openFile'] };
    const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
  ipcMain.handle('docs:importImage', (_event, options: { sourcePath: string; docPath: string }): string => {
    const source = path.resolve(options.sourcePath);
    if (!fs.existsSync(source) || !fs.statSync(source).isFile()) throw new Error('图片文件不存在');
    if (!isImageFile(source)) throw new Error('不支持该图片格式');
    const docPath = path.resolve(options.docPath);
    const assetsDir = path.join(path.dirname(docPath), 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const resolvedAssets = path.resolve(assetsDir);
    if (path.dirname(source).toLowerCase() === resolvedAssets.toLowerCase()) {
      return `assets/${path.basename(source)}`;
    }
    const rawBase = path.basename(source, path.extname(source)).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim() || 'image';
    const extension = path.extname(source).toLowerCase() || '.png';
    let name = `${rawBase}${extension}`;
    let counter = 2;
    while (fs.existsSync(path.join(assetsDir, name))) {
      name = `${rawBase}-${counter}${extension}`;
      counter += 1;
    }
    fs.copyFileSync(source, path.join(assetsDir, name));
    return `assets/${name}`;
  });
  ipcMain.handle('docs:importImageBuffer', (_event, options: { data: ArrayBuffer | Uint8Array; mimeType: string; docPath: string }): string => {
    const mimeToExtension: Record<string, string> = {
      'image/png': '.png',
      'image/jpeg': '.jpg',
      'image/gif': '.gif',
      'image/webp': '.webp',
      'image/bmp': '.bmp',
      'image/svg+xml': '.svg',
      'image/avif': '.avif',
    };
    const extension = mimeToExtension[options.mimeType];
    if (!extension) throw new Error('不支持的图片格式');
    const buffer = Buffer.isBuffer(options.data) ? options.data : Buffer.from(options.data as ArrayBuffer);
    if (buffer.byteLength === 0) throw new Error('图片内容为空');
    if (buffer.byteLength > 25 * 1024 * 1024) throw new Error('图片超过 25 MB，无法插入');
    const docPath = path.resolve(options.docPath);
    const assetsDir = path.join(path.dirname(docPath), 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    let name = `pasted-${stamp}${extension}`;
    let counter = 2;
    while (fs.existsSync(path.join(assetsDir, name))) {
      name = `pasted-${stamp}-${counter}${extension}`;
      counter += 1;
    }
    fs.writeFileSync(path.join(assetsDir, name), buffer);
    return `assets/${name}`;
  });
  ipcMain.handle('docs:toDataUrl', (_event, options: { src: string; docPath: string | null }): string | null => {
    const source = options.src.trim();
    if (!source || /^(data:|https?:|https?:|blob:|mojian-)/i.test(source)) return null;
    let raw = source.replace(/^file:\/\//i, '');
    const hashIndex = raw.search(/[?#]/);
    if (hashIndex >= 0) raw = raw.slice(0, hashIndex);
    try {
      raw = decodeURIComponent(raw);
    } catch {
      // Keep raw path when decoding fails.
    }
    raw = raw.replace(/\\/g, '/');
    let file: string;
    if (path.isAbsolute(raw) || /^[a-zA-Z]:\//.test(raw)) {
      file = raw;
    } else if (options.docPath) {
      file = path.resolve(path.dirname(options.docPath), raw);
    } else {
      file = path.resolve(app.getPath('documents'), raw);
    }
    try {
      if (!isImageFile(file) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
      const stat = fs.statSync(file);
      if (stat.size > 35 * 1024 * 1024) return null;
      return `data:${imageMime(file)};base64,${fs.readFileSync(file).toString('base64')}`;
    } catch {
      return null;
    }
  });
  ipcMain.handle('docs:registerDocBase', (_event, token: string, dir: string | null) => {
    if (!/^[a-z0-9_-]{1,80}$/i.test(token)) return;
    if (dir) docBases.set(token.toLowerCase(), path.resolve(dir));
    else docBases.delete(token.toLowerCase());
  });

  ipcMain.handle('themes:list', () => listThemes());
  ipcMain.handle('themes:importDialog', async (): Promise<ThemeImportResult> => {
    const owner = browserWindowForDialog();
    const options: OpenDialogOptions = {
      title: '导入 Typora 主题',
      filters: [{ name: 'Typora 主题样式 (CSS)', extensions: ['css'] }],
      properties: ['openFile', 'multiSelections'],
    };
    const result = owner ? await dialog.showOpenDialog(owner, options) : await dialog.showOpenDialog(options);
    if (result.canceled || !result.filePaths.length) return { imported: [], errors: [] };
    return importThemePaths(result.filePaths, '本地文件');
  });
  ipcMain.handle('themes:importPaths', (_event, cssPaths: string[]): ThemeImportResult => {
    const valid = (Array.isArray(cssPaths) ? cssPaths : []).filter((cssPath) => typeof cssPath === 'string' && cssPath.trim());
    return importThemePaths(valid, '本地文件');
  });
  ipcMain.handle('themes:scanTypora', () => scanTyporaThemes());
  ipcMain.handle('themes:importTypora', (_event, cssPaths: string[]): ThemeImportResult => {
    const root = path.resolve(typoraThemesDir());
    const allowed = (Array.isArray(cssPaths) ? cssPaths : [])
      .filter((cssPath) => typeof cssPath === 'string')
      .map((cssPath) => path.resolve(cssPath))
      .filter((cssPath) => cssPath.toLowerCase().startsWith(root.toLowerCase() + path.sep) && cssPath.toLowerCase().endsWith('.css'));
    return importThemePaths(allowed, 'Typora 已安装主题');
  });
  ipcMain.handle('themes:remove', (_event, id: string): boolean => removeTheme(id));
  ipcMain.handle('themes:exportCss', (_event, id: string): string => exportCssWithInlineAssets(id));

  ipcMain.handle('dialog:confirm', async (event: IpcMainInvokeEvent, options: ConfirmOptions): Promise<number> => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const dialogOptions = {
      type: options.type ?? 'question',
      title: options.title ?? '墨笺',
      message: options.message,
      detail: options.detail,
      buttons: options.buttons,
      defaultId: options.defaultId ?? 0,
      cancelId: options.cancelId ?? Math.max(0, options.buttons.length - 1),
      noLink: true,
    };
    const result = window ? await dialog.showMessageBox(window, dialogOptions) : await dialog.showMessageBox(dialogOptions);
    return result.response;
  });
  ipcMain.handle('dialog:alert', async (event: IpcMainInvokeEvent, options: { title?: string; message: string; detail?: string; type?: 'info' | 'error' | 'warning' }) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const dialogOptions = {
      type: options.type ?? 'info',
      title: options.title ?? '墨笺',
      message: options.message,
      detail: options.detail,
      buttons: ['知道了'],
      noLink: true,
    };
    if (window) await dialog.showMessageBox(window, dialogOptions);
    else await dialog.showMessageBox(dialogOptions);
  });

  ipcMain.handle('export:html', async (event: IpcMainInvokeEvent, options: { html: string; defaultPath: string }) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const dialogOptions: SaveDialogOptions = {
      title: '导出为 HTML',
      defaultPath: ensureExtension(options.defaultPath, '.html'),
      filters: [{ name: 'HTML 文档', extensions: ['html', 'htm'] }],
    };
    const result = window ? await dialog.showSaveDialog(window, dialogOptions) : await dialog.showSaveDialog(dialogOptions);
    if (result.canceled || !result.filePath) return { canceled: true };
    const target = ensureExtension(result.filePath, '.html');
    fs.writeFileSync(target, options.html, 'utf8');
    return { canceled: false, path: target };
  });

  ipcMain.handle('export:pdf', async (event: IpcMainInvokeEvent, options: { html: string; defaultPath: string }) => {
    const window = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const dialogOptions: SaveDialogOptions = {
      title: '导出为 PDF',
      defaultPath: ensureExtension(options.defaultPath, '.pdf'),
      filters: [{ name: 'PDF 文档', extensions: ['pdf'] }],
    };
    const result = window ? await dialog.showSaveDialog(window, dialogOptions) : await dialog.showSaveDialog(dialogOptions);
    if (result.canceled || !result.filePath) return { canceled: true };
    const target = ensureExtension(result.filePath, '.pdf');
    const cacheDir = path.join(app.getPath('userData'), 'export-cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    const tempHtml = path.join(cacheDir, `export-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.html`);
    fs.writeFileSync(tempHtml, options.html, 'utf8');
    const exporter = new BrowserWindow({
      show: false,
      skipTaskbar: true,
      width: 1000,
      height: 1300,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false,
      },
    });
    try {
      await exporter.loadFile(tempHtml);
      await exporter.webContents
        .executeJavaScript('document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true')
        .catch(() => true);
      await new Promise((resolve) => setTimeout(resolve, 250));
      const pdf = await exporter.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
      });
      fs.writeFileSync(target, pdf);
      return { canceled: false, path: target };
    } finally {
      if (!exporter.isDestroyed()) exporter.destroy();
      try {
        fs.rmSync(tempHtml, { force: true });
      } catch {
        // Ignore temp cleanup errors.
      }
    }
  });

  ipcMain.handle('edit:perform', (event, action: string) => {
    const contents = event.sender;
    switch (action) {
      case 'cut':
        contents.cut();
        break;
      case 'copy':
        contents.copy();
        break;
      case 'paste':
        contents.paste();
        break;
      case 'selectAll':
        contents.selectAll();
        break;
      case 'undo':
        contents.undo();
        break;
      case 'redo':
        contents.redo();
        break;
      default:
        break;
    }
  });
  ipcMain.handle('clipboard:writeText', async (_event, text: string) => {
    await clipboard.writeText(String(text ?? ''));
  });
  ipcMain.handle('clipboard:readText', async (): Promise<string> => clipboard.readText());
  ipcMain.handle('shell:openExternal', async (_event, url: string) => {
    if (typeof url === 'string' && /^(https?:|mailto:|tel:)/i.test(url)) await shell.openExternal(url);
  });
  ipcMain.handle('shell:showItemInFolder', (_event, filePath: string) => {
    if (typeof filePath === 'string' && filePath) shell.showItemInFolder(filePath);
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv, workingDirectory) => {
    const paths = extractOpenPaths(argv, workingDirectory);
    if (paths.length) {
      pendingOpenPaths.push(...paths);
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('app:open-files', paths);
      }
    } else if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    readStore();
    registerProtocolHandlers();
    registerIpcHandlers();
    pendingOpenPaths.push(...extractOpenPaths(process.argv.slice(1)));
    createWindow(true);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(true);
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

process.on('uncaughtException', (error) => {
  try {
    fs.appendFileSync(path.join(app.getPath('userData'), 'mojian-error.log'), `${new Date().toISOString()} ${error.stack ?? error}\n`);
  } catch {
    // Ignore logging failures.
  }
});

// Keep these imports referenced for TypeScript's benefit in environments where
// tree-shaking removes unused helpers from the bundled main process.
void getThemeCss;
