import { useEffect, useReducer } from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenterVertical,
  Bold,
  Code2,
  Highlighter,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  Scan,
  Search,
  Sigma,
  SquareCode,
  Strikethrough,
  Table2,
  Underline as UnderlineIcon,
} from 'lucide-react';
import { COMMANDS, shortcutLabel, type ActionId } from '../lib/commands';

interface FormatBarProps {
  editor: Editor | null;
  onAction: (action: ActionId) => void;
  focusMode: boolean;
  typewriterMode: boolean;
  disabled?: boolean;
}

interface BarButtonProps {
  action: ActionId;
  icon: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onAction: (action: ActionId) => void;
  labelOverride?: string;
}

function BarButton({ action, icon, active = false, disabled = false, onAction, labelOverride }: BarButtonProps) {
  const command = COMMANDS[action];
  const shortcut = command.shortcut ? `  ${shortcutLabel(command.shortcut)}` : '';
  return (
    <button
      type="button"
      className={`format-button${active ? ' is-active' : ''}`}
      title={`${labelOverride ?? command.label}${shortcut}`}
      aria-label={labelOverride ?? command.label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onAction(action)}
    >
      {icon}
    </button>
  );
}

const CODE_LANGUAGES = [
  ['', '纯文本'],
  ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'],
  ['python', 'Python'],
  ['bash', 'Bash / Shell'],
  ['json', 'JSON'],
  ['html', 'HTML / XML'],
  ['css', 'CSS'],
  ['markdown', 'Markdown'],
  ['sql', 'SQL'],
  ['java', 'Java'],
  ['c', 'C'],
  ['cpp', 'C++'],
  ['csharp', 'C#'],
  ['go', 'Go'],
  ['rust', 'Rust'],
  ['yaml', 'YAML'],
  ['diff', 'Diff'],
] as const;

export function FormatBar({ editor, onAction, focusMode, typewriterMode, disabled = false }: FormatBarProps) {
  const [, forceUpdate] = useReducer((value: number) => value + 1, 0);
  useEffect(() => {
    if (!editor) return;
    const handle = () => forceUpdate();
    editor.on('transaction', handle);
    editor.on('selectionUpdate', handle);
    return () => {
      editor.off('transaction', handle);
      editor.off('selectionUpdate', handle);
    };
  }, [editor]);

  const canUse = Boolean(editor) && !disabled;
  const headingLevel = editor?.isActive('heading') ? Number(editor.getAttributes('heading').level) || 0 : 0;
  const blockValue = headingLevel ? `h${headingLevel}` : 'p';
  const isCodeBlock = Boolean(editor?.isActive('codeBlock'));
  const codeLanguage = isCodeBlock ? String(editor?.getAttributes('codeBlock').language ?? '') : '';
  const languageOptions = CODE_LANGUAGES.some(([value]) => value === codeLanguage)
    ? CODE_LANGUAGES
    : ([...CODE_LANGUAGES, [codeLanguage || 'plaintext', codeLanguage || '纯文本']] as const);

  const setBlockStyle = (value: string) => {
    if (!editor) return;
    if (value === 'p') editor.chain().focus().setParagraph().run();
    else editor.chain().focus().setHeading({ level: Number(value.slice(1)) as 1 | 2 | 3 | 4 | 5 | 6 }).run();
  };

  const setCodeLanguage = (value: string) => {
    if (!editor) return;
    editor.chain().focus().updateAttributes('codeBlock', { language: value || null }).run();
  };

  return (
    <div className="format-bar" role="toolbar" aria-label="格式工具栏">
      <div className="format-group">
        <select
          className="format-select block-style-select"
          aria-label="段落样式"
          title="段落样式（Ctrl+1…6 设置标题，Ctrl+0 正文）"
          value={blockValue}
          disabled={!canUse}
          onChange={(event) => setBlockStyle(event.target.value)}
        >
          <option value="p">正文</option>
          <option value="h1">标题 1</option>
          <option value="h2">标题 2</option>
          <option value="h3">标题 3</option>
          <option value="h4">标题 4</option>
          <option value="h5">标题 5</option>
          <option value="h6">标题 6</option>
        </select>
        {isCodeBlock ? (
          <select
            className="format-select code-language-select"
            aria-label="代码块语言"
            title="代码块语言"
            value={codeLanguage}
            disabled={!canUse}
            onChange={(event) => setCodeLanguage(event.target.value)}
          >
            {languageOptions.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <span className="format-separator" />
      <div className="format-group">
        <BarButton action="fmt.bold" icon={<Bold size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('bold'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="fmt.italic" icon={<Italic size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('italic'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="fmt.underline" icon={<UnderlineIcon size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('underline'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="fmt.strike" icon={<Strikethrough size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('strike'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="fmt.code" icon={<Code2 size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('code'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="fmt.highlight" icon={<Highlighter size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('highlight'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="fmt.link" icon={<Link2 size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('link'))} disabled={!canUse} onAction={onAction} />
      </div>

      <span className="format-separator" />
      <div className="format-group">
        <BarButton action="para.quote" icon={<Quote size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('blockquote'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="para.codeBlock" icon={<SquareCode size={16} strokeWidth={2} />} active={isCodeBlock} disabled={!canUse} onAction={onAction} />
        <BarButton action="para.bulletList" icon={<List size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('bulletList'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="para.orderedList" icon={<ListOrdered size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('orderedList'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="para.taskList" icon={<ListTodo size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('taskList'))} disabled={!canUse} onAction={onAction} />
      </div>

      <span className="format-separator" />
      <div className="format-group">
        <BarButton action="para.table" icon={<Table2 size={16} strokeWidth={2} />} active={Boolean(editor?.isActive('table'))} disabled={!canUse} onAction={onAction} />
        <BarButton action="fmt.image" icon={<ImageIcon size={16} strokeWidth={2} />} disabled={!canUse} onAction={onAction} />
        <BarButton action="para.mathBlock" icon={<Sigma size={17} strokeWidth={2} />} active={Boolean(editor?.isActive('mathBlock') || editor?.isActive('mathInline'))} disabled={!canUse} onAction={onAction} />
      </div>

      <div className="format-spacer" />

      <div className="format-group format-group-right">
        <BarButton action="edit.find" icon={<Search size={16} strokeWidth={2} />} disabled={!canUse} onAction={onAction} />
        <BarButton action="view.focus" icon={<Scan size={16} strokeWidth={2} />} active={focusMode} disabled={!canUse} onAction={onAction} />
        <BarButton action="view.typewriter" icon={<AlignCenterVertical size={16} strokeWidth={2} />} active={typewriterMode} disabled={!canUse} onAction={onAction} />
      </div>
    </div>
  );
}
