import { useEffect, useRef } from 'react';
import { useEditor, type Editor } from '@tiptap/react';
import { buildExtensions, setEditorFocusMode } from './extensions';
import { EditorSurface } from './EditorSurface';
import type { ThemeInfo } from '../../shared/types';

interface RichEditorProps {
  tabId: string;
  initialContent: string;
  theme: ThemeInfo | null;
  focusMode: boolean;
  onReady: (editor: Editor) => void;
  onDestroy: (editor: Editor) => void;
  onUpdate: (markdown: string, editor: Editor) => void;
  onSelectionUpdate: (editor: Editor) => void;
  onImageFile?: (file: File) => void;
}

/**
 * One Tiptap instance per open document. Remounting by document id keeps
 * undo/redo history scoped to a single file and keeps tab switching simple.
 */
export function RichEditor({
  tabId,
  initialContent,
  theme,
  focusMode,
  onReady,
  onDestroy,
  onUpdate,
  onSelectionUpdate,
  onImageFile,
}: RichEditorProps) {
  const callbacksRef = useRef({ onReady, onDestroy, onUpdate, onSelectionUpdate, onImageFile });
  callbacksRef.current = { onReady, onDestroy, onUpdate, onSelectionUpdate, onImageFile };
  const initialContentRef = useRef(initialContent);
  const createdRef = useRef(false);

  const editor = useEditor({
    extensions: buildExtensions({ imageToken: tabId }),
    content: initialContentRef.current,
    contentType: 'markdown',
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: 'md-editor',
        spellcheck: 'true',
        'aria-label': 'Markdown 编辑区',
        'data-tab-id': tabId,
      },
      handleClick(_view, _pos, event) {
        if (!event.ctrlKey && !event.metaKey) return false;
        const target = event.target as HTMLElement | null;
        const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
        const href = anchor?.getAttribute('href');
        if (!href) return false;
        if (/^(https?:|mailto:|tel:)/i.test(href)) {
          event.preventDefault();
          void window.mojian.shell.openExternal(href);
          return true;
        }
        return false;
      },
      handlePaste(_view, event) {
        const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'));
        if (files.length > 0) {
          event.preventDefault();
          callbacksRef.current.onImageFile?.(files[0]);
          return true;
        }
        return false;
      },
    },
    onCreate({ editor: createdEditor }) {
      createdRef.current = true;
      if (!createdEditor.isDestroyed) createdEditor.commands.focus('start');
      window.requestAnimationFrame(() => {
        if (!createdEditor.isDestroyed && !createdEditor.isFocused) createdEditor.commands.focus('start');
      });
    },
    onUpdate({ editor: updatedEditor }) {
      // Tiptap emits an initial update while mounting the view, before onCreate.
      // Ignore that one so opening a document never marks it as edited.
      if (!createdRef.current) return;
      callbacksRef.current.onUpdate(updatedEditor.getMarkdown(), updatedEditor);
    },
    onSelectionUpdate({ editor: selectedEditor }) {
      callbacksRef.current.onSelectionUpdate(selectedEditor);
    },
  });

  useEffect(() => {
    if (!editor) return;
    callbacksRef.current.onReady(editor);
    return () => {
      callbacksRef.current.onDestroy(editor);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    setEditorFocusMode(editor, focusMode);
  }, [editor, focusMode]);

  return <EditorSurface editor={editor} theme={theme} />;
}
