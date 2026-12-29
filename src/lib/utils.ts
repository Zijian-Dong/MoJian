export function baseName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/').replace(/\/+$/, '');
  return normalized.slice(normalized.lastIndexOf('/') + 1) || filePath;
}

export function dirName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/').replace(/\/+$/, '');
  const index = normalized.lastIndexOf('/');
  if (index < 0) return '';
  return filePath.slice(0, index).replace(/[\\/]+$/, '');
}

export function normalizeFolderPath(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/\/+$/, '');
}

export function fileTitle(filePath: string | null, fallback = '未命名.md'): string {
  return filePath ? baseName(filePath) : fallback;
}

export function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  if (!Number.isFinite(timestamp) || diff < 0) return '';
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return '刚刚';
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  const date = new Date(timestamp);
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  if (date.toDateString() === new Date(now.getTime() - day).toDateString()) return `昨天 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export interface TextStats {
  words: number;
  characters: number;
  minutes: number;
}

export function textStats(text: string): TextStats {
  const cjkMatches = text.match(/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/g);
  const cjk = cjkMatches ? cjkMatches.length : 0;
  const latinMatches = text.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  const latin = latinMatches ? latinMatches.length : 0;
  const characters = text.replace(/\s/g, '').length;
  const words = cjk + latin;
  return { words, characters, minutes: Math.max(1, Math.ceil(words / 300)) };
}

export function plainTextFromMarkdown(markdown: string): string {
  return markdown
    .replace(/^---\r?\n[\s\S]*?\r?\n---\s*/m, '')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/^```.*\n|```$/g, ''))
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-+*]|\d+\.)\s+/gm, '')
    .replace(/[*_~`=|]/g, ' ')
    .replace(/<[^>]+>/g, ' ');
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function encodePathForUrl(relativePath: string): string {
  const separator = relativePath.search(/[?#]/);
  const pathPart = separator >= 0 ? relativePath.slice(0, separator) : relativePath;
  const suffix = separator >= 0 ? relativePath.slice(separator) : '';
  return (
    pathPart
      .replace(/\\/g, '/')
      .split('/')
      .map((segment) => (segment === '..' || segment === '.' ? segment : encodeURIComponent(segment)))
      .join('/') + suffix
  );
}

export function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function resolveImageSrc(rawSrc: string, token: string): string {
  const src = rawSrc.trim();
  if (!src) return src;
  if (/^(https?:|data:|blob:|mojian-)/i.test(src)) return src;
  let localPath = src;
  if (/^file:\/\//i.test(src)) {
    try {
      localPath = decodeURIComponent(new URL(src).pathname.replace(/^\/([a-zA-Z]:)/, '$1'));
    } catch {
      localPath = src.replace(/^file:\/\//i, '');
    }
  }
  if (/^[a-zA-Z]:[\\/]/.test(localPath) || localPath.startsWith('\\\\') || localPath.startsWith('/')) {
    return `mojian-file://local/${toBase64Url(localPath)}`;
  }
  return `mojian-doc://${token}/${encodePathForUrl(src).replace(/^\/+/, '')}`;
}

/**
 * Typora theme stylesheets are written for a real document: :root carries the
 * CSS variables, html/body carry typography and backgrounds, and #write holds
 * the article. Inside our isolated shadow tree html/body exist as real elements,
 * so only :root has to be redirected to the shadow tree's root element.
 */
export function scopeThemeCss(css: string): string {
  return css.replace(/:root\b/g, '.theme-root');
}

export function extractFontFaceRules(css: string): string {
  return (css.match(/@font-face\s*\{[^}]*\}/gi) ?? []).join('\n');
}

/**
 * Chromium does not activate @font-face rules declared inside a shadow root
 * when their src points at a custom protocol. Registering the same rules in the
 * document head makes theme webfonts available to content inside the shadow tree.
 */
export function syncGlobalFontFaces(key: string, cssList: string[]): void {
  if (typeof document === 'undefined') return;
  const id = `mojian-theme-fonts-${key}`;
  const existing = document.getElementById(id) as HTMLStyleElement | null;
  const rules = cssList.map(extractFontFaceRules).filter(Boolean).join('\n');
  if (!rules) {
    existing?.remove();
    return;
  }
  const style = existing ?? document.createElement('style');
  style.id = id;
  style.dataset.mojianFonts = key;
  style.textContent = rules;
  if (!existing) document.head.appendChild(style);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function joinPath(dir: string, name: string): string {
  const separator = dir.includes('\\') || /^[a-zA-Z]:/.test(dir) ? '\\' : '/';
  return `${dir.replace(/[\\/]+$/, '')}${separator}${name}`;
}

export function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^./\\]+$/, '');
}

export interface WordRange {
  from: number;
  to: number;
}

/** Finds the word at the caret, or the next word after it, using ICU word segmentation. */
export function findWordRange(text: string, offset: number): WordRange | null {
  const safeOffset = Math.max(0, Math.min(text.length, offset));
  try {
    const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
    for (const segment of segmenter.segment(text)) {
      if (!segment.isWordLike) continue;
      const from = segment.index;
      const to = from + segment.segment.length;
      if (safeOffset >= from && safeOffset <= to) return { from, to };
      if (from >= safeOffset) return { from, to };
    }
  } catch {
    const regex = /[A-Za-z0-9_]+/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text))) {
      const from = match.index;
      const to = from + match[0].length;
      if (safeOffset <= to) return { from, to };
    }
  }
  return null;
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
