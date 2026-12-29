import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import postcss, { type AtRule, type Root } from 'postcss';
import valueParser from 'postcss-value-parser';
import type { ThemeImportResult, ThemeInfo, TyporaCandidate } from '../shared/types';
import sujianCss from './builtin-themes/sujian.css';
import yehangCss from './builtin-themes/yehang.css';
import songyanCss from './builtin-themes/songyan.css';
import githubCss from './builtin-themes/github.css';

type ValueNode = ReturnType<typeof valueParser>['nodes'][number];

export interface StoredTheme extends ThemeInfo {
  sourcePath?: string;
}

interface BuiltinTheme {
  id: string;
  name: string;
  description: string;
  dark: boolean;
  accent: string;
  bg: string;
  css: string;
}

const BUILTINS: BuiltinTheme[] = [
  {
    id: 'sujian',
    name: '素笺',
    description: '暖纸、墨色与朱砂，适合长时间阅读与写作',
    dark: false,
    accent: '#a54b2a',
    bg: '#f8f5ef',
    css: sujianCss,
  },
  {
    id: 'yehang',
    name: '夜航',
    description: '深墨蓝底色与琥珀点缀，安静沉浸的夜间模式',
    dark: true,
    accent: '#e3a45f',
    bg: '#14161a',
    css: yehangCss,
  },
  {
    id: 'songyan',
    name: '松烟',
    description: '淡青纸色与松绿，清雅克制的中文学术气质',
    dark: false,
    accent: '#3f6b54',
    bg: '#f2f4ed',
    css: songyanCss,
  },
  {
    id: 'github',
    name: 'GitHub',
    description: '干净利落的无衬线排版，接近 GitHub Markdown 风格',
    dark: false,
    accent: '#0969da',
    bg: '#ffffff',
    css: githubCss,
  },
];

function builtinToTheme(theme: BuiltinTheme): ThemeInfo {
  return {
    id: theme.id,
    name: theme.name,
    description: theme.description,
    css: theme.css,
    builtIn: true,
    dark: theme.dark,
    accent: theme.accent,
    bg: theme.bg,
    sourceLabel: '内置主题',
  };
}

function themesRoot(): string {
  return path.join(app.getPath('userData'), 'themes');
}

function ensureThemesRoot(): string {
  const root = themesRoot();
  fs.mkdirSync(root, { recursive: true });
  return root;
}

function readStoredThemes(): StoredTheme[] {
  const root = ensureThemesRoot();
  const themes: StoredTheme[] = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const metaPath = path.join(root, entry.name, 'theme.json');
    if (!fs.existsSync(metaPath)) continue;
    try {
      const data = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredTheme;
      if (!data.id || !data.css) continue;
      data.builtIn = false;
      themes.push(data);
    } catch {
      // Ignore a damaged theme folder; other themes remain usable.
    }
  }
  return themes.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

export function listThemes(): ThemeInfo[] {
  return [...BUILTINS.map(builtinToTheme), ...readStoredThemes().map((theme) => ({ ...theme, sourcePath: undefined }))];
}

export function getThemeCss(id: string): string | null {
  const builtin = BUILTINS.find((theme) => theme.id === id);
  if (builtin) return builtin.css;
  const stored = readStoredThemes().find((theme) => theme.id === id);
  return stored?.css ?? null;
}

function slugify(input: string): string {
  return (
    input
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 36) || 'theme'
  );
}

function hashText(input: string): string {
  return crypto.createHash('sha1').update(input).digest('hex').slice(0, 7);
}

function prettyThemeName(base: string): string {
  const cleaned = base.replace(/\.css$/i, '').replace(/^typora[-_ ]+/i, '').replace(/[-_]+/g, ' ').trim();
  if (!cleaned) return '导入主题';
  if (/[^\x00-\x7F]/.test(cleaned)) return cleaned;
  return cleaned
    .split(/\s+/)
    .map((word) => (word.length <= 2 && word === word.toLowerCase() ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

function normalizeHex(color: string | undefined): string | null {
  if (!color) return null;
  const value = color.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value);
  if (hex) {
    const raw = hex[1];
    return raw.length === 3
      ? `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`
      : `#${raw}`;
  }
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/.exec(value);
  if (rgb) {
    return `#${[rgb[1], rgb[2], rgb[3]].map((part) => Math.max(0, Math.min(255, Number(part))).toString(16).padStart(2, '0')).join('')}`;
  }
  return null;
}

function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function paletteFromCss(css: string): { dark: boolean; accent: string; bg: string } {
  const bgCandidates = [
    /--bg-color\s*:\s*([^;}{]+)/i,
    /body\s*\{[^}]*?background(?:-color)?\s*:\s*([^;}{]+)/i,
    /#write\s*\{[^}]*?background(?:-color)?\s*:\s*([^;}{]+)/i,
  ];
  const accentCandidates = [
    /--primary-color\s*:\s*([^;}{]+)/i,
    /--accent-color\s*:\s*([^;}{]+)/i,
    /--accent\s*:\s*([^;}{]+)/i,
    /#write\s+a\s*\{[^}]*?color\s*:\s*([^;}{]+)/i,
    /\ba\s*\{[^}]*?color\s*:\s*([^;}{]+)/i,
  ];
  let bg: string | null = null;
  for (const pattern of bgCandidates) {
    const match = pattern.exec(css);
    if (match) {
      bg = normalizeHex(match[1].split(/\s+/).find((token) => token.startsWith('#') || token.startsWith('rgb')) ?? match[1]);
      if (bg) break;
    }
  }
  bg = bg ?? '#ffffff';
  const dark = luminance(bg) < 0.34;
  let accent: string | null = null;
  for (const pattern of accentCandidates) {
    const match = pattern.exec(css);
    if (match) {
      accent = normalizeHex(match[1].trim());
      if (accent) break;
    }
  }
  return { dark, accent: accent ?? (dark ? '#e3a45f' : '#a54b2a'), bg };
}

interface ImportState {
  id: string;
  dir: string;
  counter: number;
  totalBytes: number;
  rootCssDir: string;
}

function mimeForFile(file: string): string {
  switch (path.extname(file).toLowerCase()) {
    case '.woff2':
      return 'font/woff2';
    case '.woff':
      return 'font/woff';
    case '.ttf':
      return 'font/ttf';
    case '.otf':
      return 'font/otf';
    case '.svg':
      return 'image/svg+xml';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.gif':
      return 'image/gif';
    case '.webp':
      return 'image/webp';
    case '.avif':
      return 'image/avif';
    case '.css':
      return 'text/css';
    default:
      return 'application/octet-stream';
  }
}

function localAssetPath(raw: string, baseDir: string): { file: string; suffix: string } | null {
  let value = raw.trim();
  if (!value || /^(data:|https?:|\/\/|#|blob:|about:|mojian-)/i.test(value)) return null;
  value = value.replace(/^file:\/\//i, '');
  const hashIndex = value.search(/[?#]/);
  const suffix = hashIndex >= 0 ? value.slice(hashIndex) : '';
  if (hashIndex >= 0) value = value.slice(0, hashIndex);
  try {
    value = decodeURIComponent(value);
  } catch {
    // Keep the raw value when it contains malformed escapes.
  }
  value = value.replace(/\\/g, '/');
  const file = path.isAbsolute(value) || /^[a-zA-Z]:\//.test(value) ? value : path.resolve(baseDir, value);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
  return { file, suffix };
}

function copyAsset(raw: string, baseDir: string, state: ImportState): string | null {
  const asset = localAssetPath(raw, baseDir);
  if (!asset) return null;
  try {
    const stat = fs.statSync(asset.file);
    if (stat.size > 40 * 1024 * 1024 || state.totalBytes + stat.size > 160 * 1024 * 1024) return null;
    const ext = path.extname(asset.file).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
    const relative = `assets/asset-${state.counter++}${ext}`;
    const destination = path.join(state.dir, relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(asset.file, destination);
    state.totalBytes += stat.size;
    return `mojian-theme://${state.id}/${relative}${asset.suffix}`;
  } catch {
    return null;
  }
}

function rewriteUrls(root: Root, baseDir: string, state: ImportState): void {
  root.walkDecls((decl) => {
    if (!/url\(/i.test(decl.value)) return;
    const parsed = valueParser(decl.value);
    let changed = false;
    parsed.walk((node) => {
      if (node.type !== 'function' || node.value.toLowerCase() !== 'url') return;
      const first = node.nodes[0];
      if (!first) return;
      const raw = first.type === 'string' ? first.value : valueParser.stringify(node.nodes);
      const replacement = copyAsset(raw, baseDir, state);
      if (!replacement) return;
      node.nodes = [{ type: 'string', value: replacement, quote: '"', sourceIndex: 0, sourceEndIndex: replacement.length + 2 }];
      changed = true;
    });
    if (changed) decl.value = parsed.toString();
  });
}

function inlineImports(root: Root, baseDir: string, state: ImportState, depth: number): void {
  const imports: AtRule[] = [];
  root.walkAtRules('import', (rule) => {
    imports.push(rule);
  });
  for (const rule of imports) {
    if (depth >= 6) break;
    const parsed = valueParser(rule.params);
    const first = parsed.nodes.find((node): node is ValueNode => node.type !== 'space' && node.type !== 'comment');
    let rawPath: string | null = null;
    let pathNode: ValueNode | null = null;
    if (first?.type === 'string') {
      rawPath = first.value;
      pathNode = first;
    } else if (first?.type === 'function' && first.value.toLowerCase() === 'url') {
      const inner = first.nodes[0];
      if (inner && inner.type !== 'div' && inner.type !== 'space') {
        rawPath = inner.type === 'string' ? inner.value : valueParser.stringify(first.nodes);
        pathNode = first;
      }
    }
    if (!rawPath || /^(https?:|\/\/|data:)/i.test(rawPath)) continue;
    const asset = localAssetPath(rawPath, baseDir);
    if (!asset || path.extname(asset.file).toLowerCase() !== '.css') continue;
    try {
      if (fs.statSync(asset.file).size > 4 * 1024 * 1024) continue;
      const subRoot = postcss.parse(fs.readFileSync(asset.file, 'utf8'), { from: asset.file });
      inlineImports(subRoot, path.dirname(asset.file), state, depth + 1);
      rewriteUrls(subRoot, path.dirname(asset.file), state);
      const media = parsed.nodes.slice(parsed.nodes.indexOf(pathNode as ValueNode) + 1).map((node) => valueParser.stringify(node).trim()).filter(Boolean).join(' ').trim();
      if (media) {
        const mediaRule = postcss.atRule({ name: 'media', params: media });
        mediaRule.append(subRoot.nodes.map((node) => node.clone()));
        rule.replaceWith(mediaRule);
      } else {
        rule.replaceWith(...subRoot.nodes.map((node) => node.clone()));
      }
    } catch {
      // Keep a broken local import in place so the rest of the theme still works.
    }
  }
}

function sanitizeCssForStorage(css: string): string {
  // A theme is CSS, never executable markup. Closing style tags defensively avoids
  // an imported file breaking our style element if it contains HTML-like text.
  return css.replace(/<\/style/gi, '<\\/style');
}

function importCssFile(cssPath: string, sourceLabel: string): StoredTheme {
  const absolutePath = path.resolve(cssPath);
  const stat = fs.statSync(absolutePath);
  if (!stat.isFile()) throw new Error('不是有效的 CSS 文件');
  if (stat.size > 4 * 1024 * 1024) throw new Error('主题 CSS 超过 4 MB，无法导入');
  const base = path.basename(absolutePath, path.extname(absolutePath));
  const parentName = path.basename(path.dirname(absolutePath));
  const nameSource = /^(theme|index|style)$/i.test(base) && parentName.toLowerCase() !== 'themes' ? parentName : base;
  const name = prettyThemeName(nameSource);
  const id = `typora-${slugify(base)}-${hashText(absolutePath.toLowerCase())}`;
  const root = ensureThemesRoot();
  const dir = path.join(root, id);
  if (path.dirname(path.resolve(dir)) !== path.resolve(root)) throw new Error('非法的主题标识');
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  const state: ImportState = { id, dir, counter: 0, totalBytes: 0, rootCssDir: path.dirname(absolutePath) };
  let finalCss = fs.readFileSync(absolutePath, 'utf8').replace(/^\uFEFF/, '');
  try {
    const rootNode = postcss.parse(finalCss, { from: absolutePath });
    inlineImports(rootNode, path.dirname(absolutePath), state, 0);
    rewriteUrls(rootNode, path.dirname(absolutePath), state);
    finalCss = rootNode.toString();
  } catch {
    // A few community themes contain non-standard fragments. Import them as-is
    // instead of rejecting the file outright.
  }
  finalCss = sanitizeCssForStorage(finalCss);
  const palette = paletteFromCss(finalCss);
  const record: StoredTheme = {
    id,
    name: parentName && nameSource === parentName ? prettyThemeName(parentName) : name,
    description: `从 Typora CSS 导入${sourceLabel ? ` · ${sourceLabel}` : ''}`,
    css: finalCss,
    builtIn: false,
    dark: palette.dark,
    accent: palette.accent,
    bg: palette.bg,
    sourceLabel: 'Typora 导入',
    importedAt: Date.now(),
    sourcePath: absolutePath,
  };
  fs.writeFileSync(path.join(dir, 'theme.json'), JSON.stringify(record, null, 2), 'utf8');
  return record;
}

export function importThemePaths(cssPaths: string[], sourceLabel = '本地文件'): ThemeImportResult {
  const imported: ThemeInfo[] = [];
  const errors: string[] = [];
  for (const cssPath of cssPaths) {
    try {
      if (!/\.css$/i.test(cssPath)) throw new Error('仅支持 .css 主题文件');
      const record = importCssFile(cssPath, sourceLabel);
      const { sourcePath: _sourcePath, ...publicTheme } = record;
      imported.push(publicTheme);
    } catch (error) {
      errors.push(`${path.basename(cssPath)}：${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { imported, errors };
}

export function removeTheme(id: string): boolean {
  const record = readStoredThemes().find((theme) => theme.id === id);
  if (!record) return false;
  const root = path.resolve(ensureThemesRoot());
  const target = path.resolve(root, record.id);
  if (path.dirname(target) !== root) return false;
  fs.rmSync(target, { recursive: true, force: true });
  return true;
}

export function typoraThemesDir(): string {
  return process.env.MOJIAN_TYPORA_DIR || path.join(app.getPath('appData'), 'Typora', 'themes');
}

export function scanTyporaThemes(): TyporaCandidate[] {
  const dir = typoraThemesDir();
  if (!fs.existsSync(dir)) return [];
  const stored = readStoredThemes();
  const importedPaths = new Set(stored.map((theme) => (theme.sourcePath ? path.resolve(theme.sourcePath).toLowerCase() : '')));
  const candidates: Array<{ name: string; cssPath: string; bytes: number }> = [];
  const addFile = (cssPath: string, displayBase: string) => {
    try {
      const stat = fs.statSync(cssPath);
      if (!stat.isFile()) return;
      candidates.push({ name: prettyThemeName(displayBase), cssPath, bytes: stat.size });
    } catch {
      // Ignore files that disappear during scanning.
    }
  };
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.css')) {
      addFile(full, path.basename(entry.name, '.css'));
    } else if (entry.isDirectory()) {
      let files: string[] = [];
      try {
        files = fs.readdirSync(full).filter((file) => file.toLowerCase().endsWith('.css'));
      } catch {
        continue;
      }
      files.sort((a, b) => {
        const score = (file: string) => (path.basename(file, '.css').toLowerCase() === entry.name.toLowerCase() ? 0 : /^(theme|index|style)\.css$/i.test(file) ? 1 : 2);
        return score(a) - score(b);
      });
      for (const file of files) {
        addFile(path.join(full, file), entry.name.toLowerCase() === path.basename(file, '.css').toLowerCase() || /^(theme|index|style)\.css$/i.test(file) ? entry.name : path.basename(file, '.css'));
      }
    }
  }
  return candidates
    .map((candidate) => ({
      ...candidate,
      imported: importedPaths.has(path.resolve(candidate.cssPath).toLowerCase()),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

export function exportCssWithInlineAssets(id: string): string {
  const builtin = BUILTINS.find((theme) => theme.id === id);
  if (builtin) return builtin.css;
  const stored = readStoredThemes().find((theme) => theme.id === id);
  if (!stored) throw new Error('主题不存在');
  const dir = path.resolve(ensureThemesRoot(), stored.id);
  const css = stored.css.replace(/mojian-theme:\/\/([^/"'\s)]+)\/([^"'\s)]+)/g, (match, themeId: string, rawRel: string) => {
    if (themeId !== stored.id) return match;
    const [rel, suffix = ''] = rawRel.split(/(?=[?#])/);
    let decoded: string;
    try {
      decoded = decodeURIComponent(rel);
    } catch {
      return match;
    }
    const file = path.resolve(dir, decoded);
    if (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return match;
    try {
      return `data:${mimeForFile(file)};base64,${fs.readFileSync(file).toString('base64')}${suffix}`;
    } catch {
      return match;
    }
  });
  return css;
}

export function readThemeAsset(themeId: string, relativePath: string): { data: Buffer; mime: string } | null {
  const builtin = BUILTINS.find((theme) => theme.id === themeId);
  if (builtin) return null;
  const stored = readStoredThemes().find((theme) => theme.id === themeId);
  if (!stored) return null;
  const dir = path.resolve(ensureThemesRoot(), stored.id);
  let decoded: string;
  try {
    decoded = decodeURIComponent(relativePath);
  } catch {
    return null;
  }
  const file = path.resolve(dir, decoded.replace(/^\/+/, ''));
  if (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
  try {
    return { data: fs.readFileSync(file), mime: mimeForFile(file) };
  } catch {
    return null;
  }
}
