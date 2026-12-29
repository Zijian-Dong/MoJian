import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import {
  HighlightStyle,
  bracketMatching,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import {
  findNext,
  findPrevious,
  highlightSelectionMatches,
  openSearchPanel,
  search,
  searchKeymap,
} from '@codemirror/search';
import { EditorState } from '@codemirror/state';
import { EditorView, drawSelection, dropCursor, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { findWordRange } from '../lib/utils';

export interface SourceEditorHandle {
  focus(): void;
  openSearch(replace?: boolean): void;
  insertText(text: string): void;
  goToHeading(index: number): void;
  findNext(): void;
  findPrevious(): void;
  selectWord(): void;
  deleteWord(): void;
  selectStyle(): void;
  jumpToSelection(): void;
}

interface SourceEditorProps {
  value: string;
  dark: boolean;
  onChange: (value: string) => void;
  onFocus?: () => void;
}

const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading1, color: 'var(--ui-accent)', fontWeight: '700', fontSize: '1.45em' },
  { tag: tags.heading2, color: 'var(--ui-accent)', fontWeight: '700', fontSize: '1.28em' },
  { tag: tags.heading3, color: 'var(--ui-accent)', fontWeight: '700', fontSize: '1.14em' },
  { tag: [tags.heading4, tags.heading5, tags.heading6], color: 'var(--ui-accent)', fontWeight: '650' },
  { tag: tags.strong, fontWeight: '700', color: 'var(--chrome-text)' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: 'var(--chrome-muted)' },
  { tag: [tags.link, tags.url], color: 'var(--ui-accent)', textDecoration: 'underline' },
  { tag: tags.monospace, color: 'var(--ui-accent)', fontFamily: '"JetBrains Mono Variable", Consolas, monospace' },
  { tag: tags.quote, color: 'var(--chrome-muted)', fontStyle: 'italic' },
  { tag: tags.meta, color: 'var(--chrome-muted)' },
  { tag: tags.list, color: 'var(--ui-accent)' },
  { tag: tags.comment, color: 'var(--chrome-muted)', fontStyle: 'italic' },
]);

function makeSourceTheme(dark: boolean): ReturnType<typeof EditorView.theme> {
  return EditorView.theme(
    {
      '&': {
        height: '100%',
        backgroundColor: 'transparent',
        color: 'var(--chrome-text)',
        fontSize: '15px',
      },
      '&.cm-focused': { outline: 'none' },
      '.cm-scroller': {
        fontFamily: '"JetBrains Mono Variable", "Cascadia Code", Consolas, monospace',
        lineHeight: '1.82',
        overflow: 'auto',
      },
      '.cm-content': {
        maxWidth: '900px',
        margin: '0 auto',
        padding: '44px 56px 160px',
        caretColor: 'var(--ui-accent)',
      },
      '.cm-line': { padding: '0 2px' },
      '.cm-gutters': {
        display: 'none',
      },
      '.cm-activeLine': {
        backgroundColor: dark ? 'rgba(255,255,255,0.035)' : 'rgba(90,60,30,0.045)',
        borderRadius: '4px',
      },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
        backgroundColor: dark ? 'rgba(227,164,95,0.26)' : 'rgba(165,75,42,0.18)',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: 'var(--ui-accent)',
        borderLeftWidth: '2px',
      },
      '.cm-searchMatch': {
        backgroundColor: dark ? 'rgba(227,164,95,0.26)' : 'rgba(255,208,84,0.5)',
        outline: dark ? '1px solid rgba(227,164,95,0.45)' : '1px solid rgba(180,130,20,0.4)',
        borderRadius: '2px',
      },
      '.cm-searchMatch.cm-searchMatch-selected': {
        backgroundColor: dark ? 'rgba(227,164,95,0.55)' : 'rgba(255,170,70,0.7)',
      },
      '.cm-selectionMatch': {
        backgroundColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(90,60,30,0.07)',
      },
      '.cm-panels': {
        backgroundColor: dark ? '#20242b' : '#fffdf9',
        color: 'var(--chrome-text)',
        borderColor: 'var(--chrome-border)',
      },
      '.cm-panels.cm-panels-top': {
        borderBottom: '1px solid var(--chrome-border)',
      },
      '.cm-panel.cm-search': {
        padding: '9px 14px',
        fontFamily: '"Inter Variable", "Microsoft YaHei UI", sans-serif',
        fontSize: '13px',
      },
      '.cm-panel.cm-search label': {
        fontSize: '12px',
        color: 'var(--chrome-muted)',
      },
      '.cm-panel.cm-search input, .cm-panel.cm-search button, .cm-textfield': {
        fontFamily: 'inherit',
        fontSize: '12px',
      },
      '.cm-textfield': {
        backgroundColor: dark ? '#15181c' : '#ffffff',
        color: 'var(--chrome-text)',
        border: '1px solid var(--chrome-border)',
        borderRadius: '6px',
        padding: '4px 7px',
        outline: 'none',
      },
      '.cm-textfield:focus': {
        borderColor: 'var(--ui-accent)',
      },
      '.cm-button': {
        backgroundImage: 'none',
        backgroundColor: dark ? '#2a2f37' : '#f1ece4',
        color: 'var(--chrome-text)',
        border: '1px solid var(--chrome-border)',
        borderRadius: '6px',
        padding: '4px 9px',
        cursor: 'pointer',
      },
      '.cm-button:hover': {
        borderColor: 'var(--ui-accent)',
      },
      '.cm-panel.cm-search [name="close"]': {
        color: 'var(--chrome-muted)',
        fontSize: '18px',
        padding: '2px 8px',
      },
    },
    { dark },
  );
}

const lightTheme = makeSourceTheme(false);
const darkTheme = makeSourceTheme(true);

export const SourceEditor = forwardRef<SourceEditorHandle, SourceEditorProps>(function SourceEditor(
  { value, dark, onChange, onFocus },
  ref,
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onFocusRef = useRef(onFocus);
  onChangeRef.current = onChange;
  onFocusRef.current = onFocus;

  useImperativeHandle(
    ref,
    () => ({
      focus() {
        viewRef.current?.focus();
      },
      openSearch(replace = false) {
        const view = viewRef.current;
        if (!view) return;
        view.focus();
        openSearchPanel(view);
        if (replace) {
          window.setTimeout(() => {
            const replaceInput = view.dom.querySelector<HTMLInputElement>('.cm-search input[name="replace"]');
            replaceInput?.focus();
          }, 0);
        }
      },
      insertText(text: string) {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch(view.state.replaceSelection(text));
        view.focus();
      },
      goToHeading(index: number) {
        const view = viewRef.current;
        if (!view) return;
        const doc = view.state.doc;
        let count = 0;
        let inFence = false;
        for (let lineNumber = 1; lineNumber <= doc.lines; lineNumber += 1) {
          const line = doc.line(lineNumber);
          if (/^\s*(```|~~~)/.test(line.text)) {
            inFence = !inFence;
            continue;
          }
          if (inFence) continue;
          if (/^#{1,6}\s+/.test(line.text)) {
            if (count === index) {
              view.dispatch({
                selection: { anchor: line.from },
                effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 72 }),
              });
              view.focus();
              return;
            }
            count += 1;
          }
        }
      },
      findNext() {
        const view = viewRef.current;
        if (!view) return;
        view.focus();
        if (!findNext(view)) openSearchPanel(view);
      },
      findPrevious() {
        const view = viewRef.current;
        if (!view) return;
        view.focus();
        if (!findPrevious(view)) openSearchPanel(view);
      },
      selectWord() {
        const view = viewRef.current;
        if (!view) return;
        const selection = view.state.selection.main;
        const line = view.state.doc.lineAt(selection.head);
        const range = findWordRange(line.text, selection.head - line.from);
        if (!range) return;
        view.dispatch({ selection: { anchor: line.from + range.from, head: line.from + range.to } });
        view.focus();
      },
      deleteWord() {
        const view = viewRef.current;
        if (!view) return;
        const selection = view.state.selection.main;
        if (!selection.empty) {
          view.dispatch(view.state.replaceSelection(''));
          view.focus();
          return;
        }
        const line = view.state.doc.lineAt(selection.head);
        const startOffset = selection.head - line.from;
        const first = findWordRange(line.text, startOffset);
        if (!first) return;
        // Delete a run of closely following words separated by single spaces,
        // matching the familiar "delete word" behavior of desktop editors.
        let end = first.to;
        let cursor = first.to;
        while (line.text[cursor] === ' ') {
          const next = findWordRange(line.text, cursor + 1);
          if (!next || next.from !== cursor + 1) break;
          end = next.to;
          cursor = next.to;
        }
        const from = line.from + (startOffset >= first.from && startOffset <= first.to ? first.from : startOffset);
        const to = line.from + end;
        view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from } });
        view.focus();
      },
      selectStyle() {
        const view = viewRef.current;
        if (!view) return;
        const selection = view.state.selection.main;
        const line = view.state.doc.lineAt(selection.head);
        view.dispatch({ selection: { anchor: line.from, head: line.to } });
        view.focus();
      },
      jumpToSelection() {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'center' }) });
        view.focus();
      },
    }),
    [],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        history(),
        drawSelection(),
        dropCursor(),
        indentOnInput(),
        bracketMatching(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        search({ top: true }),
        markdown(),
        syntaxHighlighting(markdownHighlight),
        EditorView.lineWrapping,
        keymap.of([
          indentWithTab,
          {
            key: 'Mod-h',
            run: (view) => {
              let opened = openSearchPanel(view);
              window.setTimeout(() => {
                const replaceInput = view.dom.querySelector<HTMLInputElement>('.cm-search input[name="replace"]');
                replaceInput?.focus();
              }, 0);
              return opened;
            },
          },
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString());
        }),
        EditorView.domEventHandlers({
          focus: () => {
            onFocusRef.current?.();
            return false;
          },
        }),
        dark ? darkTheme : lightTheme,
      ],
    });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    return () => {
      viewRef.current = null;
      view.destroy();
    };
    // The editor is intentionally created once per mounted document/mode and
    // receives a new value from the parent by remounting via key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={hostRef} className="source-editor" aria-label="Markdown 源代码编辑器" />;
});
