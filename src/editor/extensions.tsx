import { useEffect, useReducer } from 'react';
import {
  Extension,
  Node,
  type Editor,
  type JSONContent,
  type MarkdownParseHelpers,
  type MarkdownRendererHelpers,
  type MarkdownToken,
} from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { Image, type ImageOptions } from '@tiptap/extension-image';
import { Highlight } from '@tiptap/extension-highlight';
import { TableKit } from '@tiptap/extension-table';
import { TaskList } from '@tiptap/extension-task-list';
import { TaskItem } from '@tiptap/extension-task-item';
import { CodeBlock } from '@tiptap/extension-code-block';
import { Placeholder } from '@tiptap/extension-placeholder';
import { FindAndReplace } from '@tiptap/extension-find-and-replace';
import { Markdown } from '@tiptap/markdown';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';
import { common, createLowlight } from 'lowlight';
import katex from 'katex';
import { resolveImageSrc } from '../lib/utils';

function renderKatex(latex: string, displayMode: boolean): string {
  const source = latex.trim() || (displayMode ? '\\text{双击编辑公式}' : '\\text{公式}');
  try {
    return katex.renderToString(source, { displayMode, throwOnError: false, strict: 'ignore', output: 'html' });
  } catch {
    return `<span class="math-error">${source.replace(/</g, '&lt;')}</span>`;
  }
}

function editMath(latex: string, display: boolean, getPos: () => number | undefined): void {
  const pos = getPos();
  if (typeof pos !== 'number') return;
  window.dispatchEvent(new CustomEvent('mojian:edit-math', { detail: { latex, display, pos } }));
}

function InlineMathView({ node, getPos }: NodeViewProps) {
  const latex = String(node.attrs.latex ?? '');
  return (
    <NodeViewWrapper
      as="span"
      className="md-inline-math"
      data-type="math-inline"
      data-latex={latex}
      contentEditable={false}
      title="双击编辑公式"
      onDoubleClick={(event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        editMath(latex, false, getPos);
      }}
    >
      <span className="math-render" dangerouslySetInnerHTML={{ __html: renderKatex(latex, false) }} />
    </NodeViewWrapper>
  );
}

function MathBlockView({ node, getPos }: NodeViewProps) {
  const latex = String(node.attrs.latex ?? '');
  return (
    <NodeViewWrapper
      as="div"
      className={`md-math-block${latex.trim() ? '' : ' is-empty'}`}
      data-type="math-block"
      data-latex={latex}
      contentEditable={false}
      title="双击编辑公式"
      onDoubleClick={(event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        editMath(latex, true, getPos);
      }}
    >
      <div className={`math-render${latex.trim() ? '' : ' math-placeholder'}`} dangerouslySetInnerHTML={{ __html: renderKatex(latex, true) }} />
    </NodeViewWrapper>
  );
}

export const MathInline = Node.create({
  name: 'mathInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  markdownTokenName: 'mathInline',
  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-latex') ?? element.textContent ?? '',
        rendered: false,
      },
    };
  },
  parseHTML() {
    return [
      { tag: 'span[data-type="math-inline"]' },
      {
        tag: 'span.md-inline-math',
        getAttrs: (element) => ({ latex: element.getAttribute('data-latex') ?? element.textContent ?? '' }),
      },
    ];
  },
  renderHTML({ node }) {
    const latex = String(node.attrs.latex ?? '');
    return [
      'span',
      { class: 'md-inline-math', 'data-type': 'math-inline', 'data-latex': latex },
      latex || ' ',
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(InlineMathView);
  },
  parseMarkdown(token: MarkdownToken): JSONContent {
    return { type: 'mathInline', attrs: { latex: String(token.text ?? '').trim() } };
  },
  renderMarkdown(node: JSONContent): string {
    return `$${String(node.attrs?.latex ?? '').trim()}$`;
  },
  markdownTokenizer: {
    name: 'mathInline',
    level: 'inline',
    start: (src) => src.indexOf('$'),
    tokenize(src: string) {
      if (src.startsWith('$$')) return undefined;
      const match = /^\$(?![\s$])((?:\\.|[^\\$\n])+?)(?<![\s\\])\$/.exec(src);
      if (!match) return undefined;
      return { type: 'mathInline', raw: match[0], text: match[1], tokens: [] };
    },
  },
});

export const MathBlock = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,
  selectable: true,
  isolating: true,
  markdownTokenName: 'mathBlock',
  addAttributes() {
    return {
      latex: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-latex') ?? element.textContent ?? '',
        rendered: false,
      },
    };
  },
  parseHTML() {
    return [
      { tag: 'div[data-type="math-block"]' },
      {
        tag: 'div.md-math-block',
        getAttrs: (element) => ({ latex: element.getAttribute('data-latex') ?? element.textContent ?? '' }),
      },
    ];
  },
  renderHTML({ node }) {
    const latex = String(node.attrs.latex ?? '');
    return [
      'div',
      { class: 'md-math-block', 'data-type': 'math-block', 'data-latex': latex },
      latex || ' ',
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(MathBlockView);
  },
  parseMarkdown(token: MarkdownToken): JSONContent {
    return { type: 'mathBlock', attrs: { latex: String(token.text ?? '').trim() } };
  },
  renderMarkdown(node: JSONContent): string {
    return `$$\n${String(node.attrs?.latex ?? '').trim()}\n$$`;
  },
  markdownTokenizer: {
    name: 'mathBlock',
    level: 'block',
    start: (src) => (/^\$\$/.test(src) ? 0 : -1),
    tokenize(src: string) {
      const multi = /^\$\$[ \t]*\r?\n([\s\S]*?)\r?\n\$\$[ \t]*(?:\r?\n|$)/.exec(src);
      if (multi) return { type: 'mathBlock', raw: multi[0], text: multi[1], tokens: [] };
      const single = /^\$\$[ \t]*([^\n]+?)[ \t]*\$\$[ \t]*(?:\r?\n|$)/.exec(src);
      if (single) return { type: 'mathBlock', raw: single[0], text: single[1], tokens: [] };
      return undefined;
    },
  },
});

function FrontMatterView({ node, getPos }: NodeViewProps) {
  const value = String(node.attrs.value ?? '');
  const openEditor = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    event.preventDefault();
    event.stopPropagation();
    const pos = getPos();
    if (typeof pos === 'number') {
      window.dispatchEvent(new CustomEvent('mojian:edit-frontmatter', { detail: { value, pos } }));
    }
  };
  return (
    <NodeViewWrapper
      as="div"
      className="md-front-matter-block"
      data-type="front-matter"
      contentEditable={false}
      onDoubleClick={openEditor}
    >
      <div className="md-front-matter-head" contentEditable={false}>
        <span className="md-front-matter-label">文档属性</span>
        <button type="button" className="md-front-matter-edit" onMouseDown={(event) => event.preventDefault()} onClick={openEditor}>
          编辑
        </button>
      </div>
      <pre className="md-front-matter">{value}</pre>
    </NodeViewWrapper>
  );
}

export const FrontMatter = Node.create({
  name: 'frontMatter',
  group: 'block',
  atom: true,
  selectable: true,
  isolating: true,
  markdownTokenName: 'frontMatter',
  addAttributes() {
    return {
      value: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-value') ?? element.textContent ?? '',
        rendered: false,
      },
    };
  },
  parseHTML() {
    return [
      { tag: 'pre[data-type="front-matter"]' },
      {
        tag: 'div[data-type="front-matter"]',
        getAttrs: (element) => ({ value: element.querySelector('pre')?.textContent ?? element.textContent ?? '' }),
      },
    ];
  },
  renderHTML({ node }) {
    const value = String(node.attrs.value ?? '');
    return ['pre', { class: 'md-front-matter', 'data-type': 'front-matter', 'data-value': value }, value || ' '];
  },
  addNodeView() {
    return ReactNodeViewRenderer(FrontMatterView);
  },
  parseMarkdown(token: MarkdownToken): JSONContent {
    return { type: 'frontMatter', attrs: { value: String(token.text ?? token.raw ?? '').replace(/\r\n/g, '\n').trimEnd() } };
  },
  renderMarkdown(node: JSONContent): string {
    return `${String(node.attrs?.value ?? '').replace(/\r\n/g, '\n').trimEnd()}\n`;
  },
  markdownTokenizer: {
    name: 'frontMatter',
    level: 'block',
    start: (src) => (/^---[ \t]*\r?\n/.test(src) ? 0 : -1),
    tokenize(src: string, tokens: MarkdownToken[]) {
      if (tokens.length > 0) return undefined;
      const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(src);
      if (!match) return undefined;
      return { type: 'frontMatter', raw: match[0], text: match[0].replace(/\r\n/g, '\n').trimEnd(), tokens: [] };
    },
  },
});

export interface HeadingItem {
  level: number;
  text: string;
  pos: number;
}

export function collectHeadings(doc: PMNode): HeadingItem[] {
  const headings: HeadingItem[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === 'heading') {
      headings.push({ level: Number(node.attrs.level) || 1, text: node.textContent.trim() || '未命名标题', pos });
      return false;
    }
    return true;
  });
  return headings;
}

function TableOfContentsView({ editor }: NodeViewProps) {
  const [, rerender] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    const handle = () => rerender();
    editor.on('transaction', handle);
    return () => {
      editor.off('transaction', handle);
    };
  }, [editor]);
  const headings = collectHeadings(editor.state.doc);
  const jump = (pos: number) => {
    editor.chain().focus().setTextSelection(pos + 1).run();
    editor.commands.scrollIntoView();
  };
  return (
    <NodeViewWrapper as="nav" className="md-toc" data-type="toc" contentEditable={false} aria-label="目录">
      <div className="md-toc-title">目录</div>
      <div className="md-toc-content">
        {headings.length === 0 ? (
          <div className="md-toc-empty">添加标题后，目录会自动生成</div>
        ) : (
          headings.map((heading, index) => (
            <a
              key={`${heading.pos}-${heading.level}-${index}`}
              className={`md-toc-item md-toc-h${heading.level}`}
              href={`#toc-${index}`}
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                jump(heading.pos);
              }}
              onClick={(event) => event.preventDefault()}
            >
              {heading.text}
            </a>
          ))
        )}
      </div>
    </NodeViewWrapper>
  );
}

export const TableOfContents = Node.create({
  name: 'tableOfContents',
  group: 'block',
  atom: true,
  selectable: true,
  isolating: true,
  markdownTokenName: 'toc',
  parseHTML() {
    return [{ tag: 'div[data-type="toc"]' }];
  },
  renderHTML() {
    return ['div', { class: 'md-toc', 'data-type': 'toc', 'data-mojian-toc': 'true' }];
  },
  addNodeView() {
    return ReactNodeViewRenderer(TableOfContentsView);
  },
  parseMarkdown(): JSONContent {
    return { type: 'tableOfContents' };
  },
  renderMarkdown(): string {
    return '[TOC]';
  },
  markdownTokenizer: {
    name: 'toc',
    level: 'block',
    start: (src) => (/^\[toc\][ \t]*(?:\r?\n|$)/i.test(src) ? 0 : -1),
    tokenize(src: string) {
      const match = /^\[toc\][ \t]*(?:\r?\n|$)/i.exec(src);
      if (!match) return undefined;
      return { type: 'toc', raw: match[0], tokens: [] };
    },
  },
});

const lowlight = createLowlight(common);

const LANGUAGE_ALIASES: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  console: 'bash',
  html: 'xml',
  htm: 'xml',
  svg: 'xml',
  vue: 'xml',
  md: 'markdown',
  yml: 'yaml',
  rb: 'ruby',
  rs: 'rust',
  cs: 'csharp',
  'c++': 'cpp',
  cxx: 'cpp',
  cc: 'cpp',
  h: 'c',
  hpp: 'cpp',
  jsonc: 'json',
  text: 'plaintext',
  txt: 'plaintext',
  plain: 'plaintext',
  golang: 'go',
  kt: 'kotlin',
  kts: 'kotlin',
  ps1: 'powershell',
};

const HLJS_TO_CM: Record<string, string> = {
  keyword: 'cm-keyword',
  built_in: 'cm-builtin',
  type: 'cm-variable-3',
  literal: 'cm-atom',
  number: 'cm-number',
  operator: 'cm-operator',
  punctuation: 'cm-bracket',
  property: 'cm-property',
  regexp: 'cm-string-2',
  string: 'cm-string',
  'string-2': 'cm-string-2',
  'char.escape_': 'cm-string-2',
  subst: 'cm-variable',
  symbol: 'cm-atom',
  class: 'cm-def',
  function: 'cm-def',
  variable: 'cm-variable',
  'variable.language_': 'cm-variable-2',
  'variable.constant_': 'cm-atom',
  title: 'cm-def',
  params: 'cm-variable',
  comment: 'cm-comment',
  doctag: 'cm-meta',
  meta: 'cm-meta',
  section: 'cm-header',
  tag: 'cm-tag',
  name: 'cm-tag',
  attr: 'cm-attribute',
  attribute: 'cm-attribute',
  bullet: 'cm-variable-2',
  code: 'cm-comment',
  emphasis: 'cm-em',
  strong: 'cm-strong',
  formula: 'cm-quote',
  link: 'cm-link',
  quote: 'cm-quote',
  'selector-tag': 'cm-tag',
  'selector-id': 'cm-attribute',
  'selector-class': 'cm-qualifier',
  'selector-attr': 'cm-qualifier',
  'selector-pseudo': 'cm-qualifier',
  'template-tag': 'cm-tag',
  'template-variable': 'cm-variable',
  addition: 'cm-positive',
  deletion: 'cm-negative',
};

interface HighlightLeaf {
  value: string;
  className?: string;
}

function collectHighlightLeaves(
  nodes: Array<{ type?: string; value?: string; children?: unknown[]; properties?: { className?: string[] | string } }>,
  inherited: string[],
  output: HighlightLeaf[],
): void {
  for (const node of nodes) {
    const own = node.properties?.className;
    const classes = [...inherited, ...(Array.isArray(own) ? own : own ? [own] : [])];
    if (Array.isArray(node.children) && node.children.length > 0) {
      collectHighlightLeaves(node.children as typeof nodes, classes, output);
    } else if (typeof node.value === 'string' && node.value) {
      const hljsClass = [...classes].reverse().find((name) => name.startsWith('hljs-'));
      const mapped = hljsClass ? HLJS_TO_CM[hljsClass.slice(5)] : undefined;
      output.push({ value: node.value, className: mapped });
    }
  }
}

function resolveLanguage(language: string): string | null {
  const normalized = language.trim().toLowerCase();
  if (!normalized) return null;
  const candidate = LANGUAGE_ALIASES[normalized] ?? normalized;
  return lowlight.listLanguages().includes(candidate) ? candidate : null;
}

function buildCodeDecorations(doc: PMNode): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== 'codeBlock') return true;
    const text = node.textContent;
    if (!text) return false;
    if (text.length > 80_000) return false;
    const rawLanguage = typeof node.attrs.language === 'string' ? node.attrs.language : '';
    const language = resolveLanguage(rawLanguage);
    let leaves: HighlightLeaf[] = [];
    try {
      if (language) {
        const result = lowlight.highlight(language, text);
        collectHighlightLeaves(result.children as never, [], leaves);
      } else if (!rawLanguage.trim()) {
        const result = lowlight.highlightAuto(text);
        collectHighlightLeaves(result.children as never, [], leaves);
      }
    } catch {
      leaves = [];
    }
    if (!leaves.length) leaves = [{ value: text }];
    let from = pos + 1;
    for (const leaf of leaves) {
      const to = from + leaf.value.length;
      if (leaf.className && to > from) decorations.push(Decoration.inline(from, to, { class: leaf.className }));
      from = to;
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

const codeHighlightKey = new PluginKey<DecorationSet>('mojian-code-highlight');

export const MojianCodeBlock = CodeBlock.extend({
  name: 'codeBlock',
  addAttributes() {
    const parent = (this.parent?.() ?? {}) as { language?: Record<string, unknown> };
    return {
      ...parent,
      language: {
        ...(parent.language ?? {}),
        default: null,
        rendered: false,
        parseHTML: (element: HTMLElement) => {
          const explicit = element.getAttribute('data-language');
          if (explicit) return explicit;
          const parentParser = (parent.language as { parseHTML?: (el: HTMLElement) => string | null } | undefined)?.parseHTML;
          return parentParser ? parentParser(element) : null;
        },
      },
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    const language = typeof node.attrs.language === 'string' ? node.attrs.language : '';
    return [
      'pre',
      {
        ...HTMLAttributes,
        class: 'md-fences',
        ...(language ? { 'data-language': language } : {}),
      },
      ['code', language ? { class: `language-${language}` } : {}, 0],
    ];
  },
  addProseMirrorPlugins() {
    const parentPlugins = this.parent?.() ?? [];
    const plugin = new Plugin<DecorationSet>({
      key: codeHighlightKey,
      state: {
        init: (_config, { doc }) => buildCodeDecorations(doc),
        apply: (transaction, previous, _oldState, newState) => {
          if (!transaction.docChanged) return previous.map(transaction.mapping, newState.doc);
          return buildCodeDecorations(newState.doc);
        },
      },
      props: {
        decorations(state) {
          return codeHighlightKey.getState(state) ?? null;
        },
      },
    });
    return [...parentPlugins, plugin];
  },
});

interface MojianImageOptions extends ImageOptions {
  token: string;
}

export const MojianImage = Image.extend<MojianImageOptions>({
  addOptions() {
    const parent = this.parent?.() ?? {};
    return {
      ...parent,
      token: 'document',
      inline: false,
      allowBase64: true,
      resize: false,
      HTMLAttributes: {},
    };
  },
  renderHTML({ node, HTMLAttributes }) {
    const rawSrc = String(node.attrs.src ?? '');
    return [
      'img',
      {
        ...HTMLAttributes,
        src: resolveImageSrc(rawSrc, this.options.token),
        'data-md-src': rawSrc,
        class: 'md-image',
      },
    ];
  },
});

const focusModeKey = new PluginKey<{ enabled: boolean; decorations: DecorationSet }>('mojian-focus-mode');

function buildFocusDecorations(state: { doc: PMNode; selection: { from: number; to: number } }): DecorationSet {
  const doc = state.doc;
  const startIndex = state.selection.from <= 0 ? 0 : Math.min(doc.childCount - 1, doc.resolve(state.selection.from).index(0));
  const endIndex = Math.min(doc.childCount - 1, doc.resolve(Math.min(state.selection.to, Math.max(0, doc.content.size - 1))).index(0));
  const decorations: Decoration[] = [];
  doc.forEach((node, offset, index) => {
    if (index < startIndex || index > endIndex) {
      decorations.push(Decoration.node(offset, offset + node.nodeSize, { class: 'mojian-dim' }));
    }
  });
  return DecorationSet.create(doc, decorations);
}

export const FocusMode = Extension.create({
  name: 'mojianFocusMode',
  addProseMirrorPlugins() {
    return [
      new Plugin<{ enabled: boolean; decorations: DecorationSet }>({
        key: focusModeKey,
        state: {
          init: () => ({ enabled: false, decorations: DecorationSet.empty }),
          apply: (transaction, previous, _oldState, newState) => {
            const meta = transaction.getMeta(focusModeKey) as boolean | undefined;
            const enabled = meta === undefined ? previous.enabled : Boolean(meta);
            if (!enabled) return { enabled, decorations: DecorationSet.empty };
            if (!transaction.docChanged && !transaction.selectionSet && meta === undefined) return previous;
            return { enabled, decorations: buildFocusDecorations(newState) };
          },
        },
        props: {
          decorations(state) {
            return focusModeKey.getState(state)?.decorations ?? null;
          },
        },
      }),
    ];
  },
});

export function setEditorFocusMode(editor: Editor | null, enabled: boolean): void {
  if (!editor) return;
  editor.view.dispatch(editor.state.tr.setMeta(focusModeKey, enabled));
}

export interface BuildExtensionOptions {
  imageToken?: string;
}

export function buildExtensions(options: BuildExtensionOptions = {}) {
  return [
    FrontMatter,
    MathBlock,
    TableOfContents,
    StarterKit.configure({
      codeBlock: false,
      code: { HTMLAttributes: { class: 'md-code' } },
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      },
      underline: {},
    }),
    Markdown.configure({ indentation: { style: 'space', size: 2 } }),
    MathInline,
    MojianCodeBlock.configure({
      HTMLAttributes: { class: 'md-fences' },
      exitOnTripleEnter: true,
      exitOnArrowDown: true,
      exitOnArrowUp: true,
    }),
    Highlight.configure({ multicolor: false }),
    MojianImage.configure({ token: options.imageToken ?? 'document' }),
    TableKit.configure({
      table: {
        resizable: false,
        HTMLAttributes: { class: 'md-table' },
      },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Placeholder.configure({
      placeholder: ({ node }) => {
        if (node.type.name === 'heading') return node.attrs.level === 1 ? '标题' : '小标题';
        return '开始书写…';
      },
      includeChildren: true,
    }),
    FindAndReplace.configure({
      searchDebounceMs: 80,
      injectCSS: false,
    }),
    FocusMode,
  ];
}

// Keeps the helper types exercised in editors that type-check extension files in isolation.
void (null as unknown as MarkdownParseHelpers);
void (null as unknown as MarkdownRendererHelpers);
