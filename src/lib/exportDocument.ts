import { Editor } from '@tiptap/core';
import katex from 'katex';
import type { ThemeInfo } from '../../shared/types';
import { buildExtensions, collectHeadings, type HeadingItem } from '../editor/extensions';
import exportBaseCss from '../styles/export-base.css?raw';
import editorUiCss from '../styles/editor-ui.css?raw';
import { escapeHtml } from './utils';

export interface ExportBuildResult {
  html: string;
  headings: HeadingItem[];
}

interface ExportOptions {
  title: string;
  markdown: string;
  liveEditor: Editor | null;
  theme: ThemeInfo;
  docPath: string | null;
}

function renderMathHtml(latex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(latex.trim() || '\\text{}', { displayMode, throwOnError: false, strict: 'ignore', output: 'html' });
  } catch {
    return `<span class="math-error">${escapeHtml(latex)}</span>`;
  }
}

async function prepareExportMarkup(bodyHtml: string, headings: HeadingItem[], docPath: string | null): Promise<string> {
  const parsed = new DOMParser().parseFromString(`<div id="mojian-export-root">${bodyHtml}</div>`, 'text/html');
  const root = parsed.getElementById('mojian-export-root');
  if (!root) return bodyHtml;

  for (const image of Array.from(root.querySelectorAll('img'))) {
    const raw = image.getAttribute('data-md-src') ?? image.getAttribute('src') ?? '';
    image.removeAttribute('data-md-src');
    if (!raw) continue;
    if (/^(https?:|data:image\/)/i.test(raw)) {
      image.setAttribute('src', raw);
    } else {
      const dataUrl = await window.mojian.docs.toDataUrl({ src: raw, docPath });
      image.setAttribute('src', dataUrl ?? raw);
    }
  }

  for (const math of Array.from(root.querySelectorAll('.md-inline-math'))) {
    const latex = math.getAttribute('data-latex') ?? math.textContent ?? '';
    math.innerHTML = renderMathHtml(latex, false);
    math.removeAttribute('data-latex');
  }
  for (const math of Array.from(root.querySelectorAll('.md-math-block'))) {
    const latex = math.getAttribute('data-latex') ?? math.textContent ?? '';
    math.innerHTML = renderMathHtml(latex, true);
    math.removeAttribute('data-latex');
  }

  let headingIndex = 0;
  for (const heading of Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6'))) {
    heading.id = `md-heading-${headingIndex}`;
    headingIndex += 1;
  }

  const tocInner = headings.length
    ? headings
        .map(
          (heading, index) =>
            `<a class="md-toc-item md-toc-h${heading.level}" href="#md-heading-${index}">${escapeHtml(heading.text)}</a>`,
        )
        .join('')
    : '<div class="md-toc-empty">暂无标题</div>';
  for (const toc of Array.from(root.querySelectorAll('[data-mojian-toc="true"]'))) {
    toc.innerHTML = `<div class="md-toc-title">目录</div><div class="md-toc-content">${tocInner}</div>`;
    toc.removeAttribute('data-mojian-toc');
  }

  for (const frontMatter of Array.from(root.querySelectorAll('.md-front-matter'))) {
    frontMatter.removeAttribute('data-value');
  }
  return root.innerHTML;
}

export async function buildExportHtml({ title, markdown, liveEditor, theme, docPath }: ExportOptions): Promise<ExportBuildResult> {
  let bodyHtml: string;
  let headings: HeadingItem[];
  if (liveEditor && !liveEditor.isDestroyed) {
    bodyHtml = liveEditor.getHTML();
    headings = collectHeadings(liveEditor.state.doc);
  } else {
    const temporary = new Editor({
      extensions: buildExtensions({ imageToken: 'export-temp' }),
      content: markdown,
      contentType: 'markdown',
      enableContentCheck: false,
      element: document.createElement('div'),
    });
    try {
      bodyHtml = temporary.getHTML();
      headings = collectHeadings(temporary.state.doc);
    } finally {
      temporary.destroy();
    }
  }
  const preparedBody = await prepareExportMarkup(bodyHtml, headings, docPath);
  const themeCss = await window.mojian.themes.exportCss(theme.id);
  const csp =
    "default-src 'none'; img-src data: https: http:; style-src 'unsafe-inline' https: http:; font-src data: https: http:; media-src data: https: http:";
  const html = [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="generator" content="墨笺 Mojian">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    `<title>${escapeHtml(title)}</title>`,
    `<style>${exportBaseCss}</style>`,
    `<style>${editorUiCss}</style>`,
    `<style data-mojian-theme="${escapeHtml(theme.id)}">${themeCss.replace(/<\/style/gi, '<\\/style')}</style>`,
    '</head>',
    '<body class="typora-export typora-export-content">',
    '<content>',
    '<div id="write" class="typora-export-content">',
    preparedBody,
    '</div>',
    '</content>',
    '</body>',
    '</html>',
  ].join('\n');
  return { html, headings };
}
