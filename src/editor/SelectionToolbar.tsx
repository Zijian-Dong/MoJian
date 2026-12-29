import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { Bold, Code2, Highlighter, Italic, Link2, Strikethrough, Underline } from 'lucide-react';
import type { ActionId } from '../lib/commands';

interface SelectionToolbarProps {
  editor: Editor;
  onAction: (action: ActionId) => void;
}

interface BubblePosition {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
}

const BUBBLE_WIDTH = 264;

export function SelectionToolbar({ editor, onAction }: SelectionToolbarProps) {
  const [position, setPosition] = useState<BubblePosition | null>(null);
  const [, setRevision] = useState(0);

  useEffect(() => {
    let frame = 0;
    const hide = () => setPosition(null);
    const update = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const { selection } = editor.state;
        if (selection.empty || !editor.isFocused || editor.isActive('codeBlock') || selection.to - selection.from > 8000) {
          setPosition(null);
          return;
        }
        try {
          const start = editor.view.coordsAtPos(selection.from);
          const end = editor.view.coordsAtPos(selection.to);
          const sameLine = Math.abs(start.top - end.top) < 8;
          const anchorX = sameLine ? (start.left + end.left) / 2 : start.left;
          const left = Math.max(12, Math.min(window.innerWidth - BUBBLE_WIDTH - 12, anchorX - BUBBLE_WIDTH / 2));
          const above = Math.min(start.top, end.top) - 48;
          const below = Math.max(start.bottom, end.bottom) + 10;
          if (above < 46) {
            setPosition({ top: below, left, placement: 'bottom' });
          } else {
            setPosition({ top: above, left, placement: 'top' });
          }
          setRevision((value) => value + 1);
        } catch {
          setPosition(null);
        }
      });
    };
    editor.on('selectionUpdate', update);
    editor.on('transaction', update);
    editor.on('focus', update);
    editor.on('blur', hide);
    const handleViewportChange = () => hide();
    const scrollContainer = editor.view.dom.closest('content');
    scrollContainer?.addEventListener('scroll', handleViewportChange, { passive: true });
    window.addEventListener('resize', handleViewportChange);
    return () => {
      window.cancelAnimationFrame(frame);
      editor.off('selectionUpdate', update);
      editor.off('transaction', update);
      editor.off('focus', update);
      editor.off('blur', hide);
      scrollContainer?.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [editor]);

  if (!position) return null;

  const buttons: Array<{ action: ActionId; label: string; active: boolean; icon: React.ReactNode }> = [
    { action: 'fmt.bold', label: '加粗  Ctrl+B', active: editor.isActive('bold'), icon: <Bold size={15} strokeWidth={2.1} /> },
    { action: 'fmt.italic', label: '斜体  Ctrl+I', active: editor.isActive('italic'), icon: <Italic size={15} strokeWidth={2.1} /> },
    { action: 'fmt.underline', label: '下划线  Ctrl+U', active: editor.isActive('underline'), icon: <Underline size={15} strokeWidth={2.1} /> },
    { action: 'fmt.strike', label: '删除线  Alt+Shift+5', active: editor.isActive('strike'), icon: <Strikethrough size={15} strokeWidth={2.1} /> },
    { action: 'fmt.code', label: '行内代码  Ctrl+Shift+`', active: editor.isActive('code'), icon: <Code2 size={15} strokeWidth={2.1} /> },
    { action: 'fmt.highlight', label: '高亮', active: editor.isActive('highlight'), icon: <Highlighter size={15} strokeWidth={2.1} /> },
    { action: 'fmt.link', label: '超链接  Ctrl+K', active: editor.isActive('link'), icon: <Link2 size={15} strokeWidth={2.1} /> },
  ];

  return createPortal(
    <div
      className={`selection-toolbar selection-toolbar-${position.placement}`}
      style={{ top: position.top, left: position.left, width: BUBBLE_WIDTH }}
      role="toolbar"
      aria-label="文本格式"
      onMouseDown={(event) => event.preventDefault()}
    >
      {buttons.map((button) => (
        <button
          type="button"
          key={button.action}
          className={`selection-toolbar-button${button.active ? ' is-active' : ''}`}
          title={button.label}
          aria-label={button.label}
          aria-pressed={button.active}
          onClick={() => onAction(button.action)}
        >
          {button.icon}
        </button>
      ))}
    </div>,
    document.querySelector('.app-shell') ?? document.body,
  );
}
