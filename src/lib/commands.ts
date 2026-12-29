export type CommandGroup = '文件' | '编辑' | '段落' | '格式' | '视图' | '帮助';

export interface CommandDef {
  label: string;
  group: CommandGroup;
  shortcut?: string;
  alt?: string;
  hint?: string;
}

const COMMAND_DEFS = {
  'file.new': { label: '新建', group: '文件', shortcut: 'Mod+KeyN' },
  'file.newWindow': { label: '新建窗口', group: '文件', shortcut: 'Mod+Shift+KeyN' },
  'file.open': { label: '打开…', group: '文件', shortcut: 'Mod+KeyO' },
  'file.openFolder': { label: '打开文件夹…', group: '文件' },
  'file.quickOpen': { label: '快速打开…', group: '文件', shortcut: 'Mod+KeyP' },
  'file.reopen': { label: '重新打开关闭的标签', group: '文件', shortcut: 'Mod+Shift+KeyT' },
  'file.save': { label: '保存', group: '文件', shortcut: 'Mod+KeyS' },
  'file.saveAs': { label: '另存为…', group: '文件', shortcut: 'Mod+Shift+KeyS' },
  'file.exportHtml': { label: '导出为 HTML…', group: '文件' },
  'file.exportPdf': { label: '导出为 PDF…', group: '文件' },
  'file.close': { label: '关闭标签', group: '文件', shortcut: 'Mod+KeyW' },
  'file.quit': { label: '退出墨笺', group: '文件', shortcut: 'Mod+KeyQ' },

  'app.settings': { label: '偏好设置…', group: '文件', shortcut: 'Mod+Comma' },

  'edit.undo': { label: '撤销', group: '编辑', shortcut: 'Mod+KeyZ' },
  'edit.redo': { label: '重做', group: '编辑', shortcut: 'Mod+KeyY', alt: 'Mod+Shift+KeyZ' },
  'edit.cut': { label: '剪切', group: '编辑', shortcut: 'Mod+KeyX' },
  'edit.copy': { label: '复制', group: '编辑', shortcut: 'Mod+KeyC' },
  'edit.paste': { label: '粘贴', group: '编辑', shortcut: 'Mod+KeyV' },
  'edit.copyMarkdown': { label: '复制为 Markdown', group: '编辑', shortcut: 'Mod+Shift+KeyC' },
  'edit.pastePlain': { label: '粘贴为纯文本', group: '编辑', shortcut: 'Mod+Shift+KeyV' },
  'edit.selectAll': { label: '全选', group: '编辑', shortcut: 'Mod+KeyA' },
  'edit.selectLine': { label: '选择当前段落', group: '编辑', shortcut: 'Mod+KeyL' },
  'edit.selectWord': { label: '选择单词', group: '编辑', shortcut: 'Mod+KeyD' },
  'edit.deleteWord': { label: '删除单词', group: '编辑', shortcut: 'Mod+Shift+KeyD' },
  'edit.selectStyle': { label: '选择同样式范围', group: '编辑', shortcut: 'Mod+KeyE' },
  'edit.jumpToSelection': { label: '跳转到光标位置', group: '编辑', shortcut: 'Mod+KeyJ' },
  'edit.find': { label: '查找', group: '编辑', shortcut: 'Mod+KeyF' },
  'edit.findNext': { label: '查找下一个', group: '编辑', shortcut: 'F3' },
  'edit.findPrev': { label: '查找上一个', group: '编辑', shortcut: 'Shift+F3' },
  'edit.replace': { label: '查找和替换', group: '编辑', shortcut: 'Mod+KeyH' },

  'para.h1': { label: '一级标题', group: '段落', shortcut: 'Mod+Digit1' },
  'para.h2': { label: '二级标题', group: '段落', shortcut: 'Mod+Digit2' },
  'para.h3': { label: '三级标题', group: '段落', shortcut: 'Mod+Digit3' },
  'para.h4': { label: '四级标题', group: '段落', shortcut: 'Mod+Digit4' },
  'para.h5': { label: '五级标题', group: '段落', shortcut: 'Mod+Digit5' },
  'para.h6': { label: '六级标题', group: '段落', shortcut: 'Mod+Digit6' },
  'para.p0': { label: '正文', group: '段落', shortcut: 'Mod+Digit0' },
  'para.up': { label: '提升标题级别', group: '段落', shortcut: 'Mod+Equal' },
  'para.down': { label: '降低标题级别', group: '段落', shortcut: 'Mod+Minus' },
  'para.table': { label: '插入表格', group: '段落', shortcut: 'Mod+KeyT' },
  'para.codeBlock': { label: '代码块', group: '段落', shortcut: 'Mod+Shift+KeyK' },
  'para.mathBlock': { label: '数学公式块', group: '段落', shortcut: 'Mod+Shift+KeyM' },
  'para.inlineMath': { label: '行内公式…', group: '段落' },
  'para.quote': { label: '引用', group: '段落', shortcut: 'Mod+Shift+KeyQ' },
  'para.orderedList': { label: '有序列表', group: '段落', shortcut: 'Mod+Shift+BracketLeft' },
  'para.bulletList': { label: '无序列表', group: '段落', shortcut: 'Mod+Shift+BracketRight' },
  'para.taskList': { label: '任务列表', group: '段落', shortcut: 'Mod+Shift+KeyX' },
  'para.toc': { label: '目录', group: '段落' },
  'para.indent': { label: '增加缩进', group: '段落', shortcut: 'Mod+BracketLeft' },
  'para.outdent': { label: '减少缩进', group: '段落', shortcut: 'Mod+BracketRight' },

  'fmt.bold': { label: '加粗', group: '格式', shortcut: 'Mod+KeyB' },
  'fmt.italic': { label: '斜体', group: '格式', shortcut: 'Mod+KeyI' },
  'fmt.underline': { label: '下划线', group: '格式', shortcut: 'Mod+KeyU' },
  'fmt.strike': { label: '删除线', group: '格式', shortcut: 'Alt+Shift+Digit5' },
  'fmt.code': { label: '行内代码', group: '格式', shortcut: 'Mod+Shift+Backquote' },
  'fmt.highlight': { label: '高亮', group: '格式' },
  'fmt.link': { label: '超链接…', group: '格式', shortcut: 'Mod+KeyK' },
  'fmt.image': { label: '图片…', group: '格式', shortcut: 'Mod+Shift+KeyI' },
  'fmt.clear': { label: '清除格式', group: '格式', shortcut: 'Mod+Backslash' },

  'view.sidebar': { label: '切换侧边栏', group: '视图', shortcut: 'Mod+Shift+KeyL' },
  'view.outline': { label: '显示大纲', group: '视图', shortcut: 'Mod+Shift+Digit1' },
  'view.files': { label: '显示文件列表', group: '视图', shortcut: 'Mod+Shift+Digit3' },
  'view.focus': { label: '专注模式', group: '视图', shortcut: 'F8' },
  'view.typewriter': { label: '打字机模式', group: '视图', shortcut: 'F9' },
  'view.source': { label: '源代码模式', group: '视图', shortcut: 'Mod+Slash' },
  'view.fullscreen': { label: '切换全屏', group: '视图', shortcut: 'F11' },
  'view.zoomIn': { label: '放大', group: '视图', shortcut: 'Mod+Shift+Equal' },
  'view.zoomOut': { label: '缩小', group: '视图', shortcut: 'Mod+Shift+Minus' },
  'view.zoomReset': { label: '实际大小', group: '视图', shortcut: 'Mod+Shift+Digit0' },
  'view.nextTab': { label: '下一个标签', group: '视图', shortcut: 'Mod+Tab' },
  'view.prevTab': { label: '上一个标签', group: '视图', shortcut: 'Mod+Shift+Tab' },

  'help.shortcuts': { label: '快捷键参考', group: '帮助', shortcut: 'F1' },
  'help.about': { label: '关于墨笺', group: '帮助' },
} as const satisfies Record<string, CommandDef>;

export type ActionId = keyof typeof COMMAND_DEFS;

export const COMMANDS: Record<ActionId, CommandDef> = COMMAND_DEFS;

const CODE_LABELS: Record<string, string> = {
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Tab: 'Tab',
  Enter: 'Enter',
  Escape: 'Esc',
  Space: 'Space',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Backspace: 'Backspace',
  Delete: 'Delete',
};

export function shortcutPartLabel(part: string): string {
  if (part === 'Mod' || part === 'Ctrl' || part === 'Control') return 'Ctrl';
  if (part === 'Alt') return 'Alt';
  if (part === 'Shift') return 'Shift';
  if (part === 'Meta') return 'Win';
  if (part.startsWith('Key')) return part.slice(3).toUpperCase();
  if (part.startsWith('Digit')) return part.slice(5);
  if (part.startsWith('Numpad')) return `Num${part.slice(6)}`;
  return CODE_LABELS[part] ?? part;
}

export function shortcutLabel(combo: string | undefined): string {
  if (!combo) return '';
  return combo
    .split('+')
    .map(shortcutPartLabel)
    .join(' + ');
}

function codeToken(code: string, key: string): string {
  if (code) return code;
  if (key.length === 1) {
    if (/[a-z]/i.test(key)) return `Key${key.toUpperCase()}`;
    if (/[0-9]/.test(key)) return `Digit${key}`;
  }
  return key;
}

export function comboFromEvent(event: KeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta', 'OS'].includes(event.key)) return null;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Mod');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  parts.push(codeToken(event.code, event.key));
  return parts.join('+');
}

const SHORTCUT_INDEX = new Map<string, ActionId>();
for (const [id, command] of Object.entries(COMMANDS) as Array<[ActionId, CommandDef]>) {
  if (command.shortcut) SHORTCUT_INDEX.set(command.shortcut, id);
  if (command.alt) SHORTCUT_INDEX.set(command.alt, id);
}

export function actionForShortcut(event: KeyboardEvent): ActionId | undefined {
  const combo = comboFromEvent(event);
  if (!combo) return undefined;
  return SHORTCUT_INDEX.get(combo);
}

export const MENU_LAYOUT: Array<{ title: string; items: Array<ActionId | string>; themeMenu?: boolean }> = [
  {
    title: '文件',
    items: ['file.new', 'file.newWindow', 'file.open', 'file.openFolder', 'file.quickOpen', 'file.reopen', '-', 'file.save', 'file.saveAs', '-', 'file.exportHtml', 'file.exportPdf', '-', 'file.close', 'file.quit'],
  },
  {
    title: '编辑',
    items: ['edit.undo', 'edit.redo', '-', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.copyMarkdown', 'edit.pastePlain', 'edit.selectAll', 'edit.selectLine', 'edit.selectWord', 'edit.deleteWord', 'edit.selectStyle', 'edit.jumpToSelection', '-', 'edit.find', 'edit.findNext', 'edit.findPrev', 'edit.replace', '-', 'app.settings'],
  },
  {
    title: '段落',
    items: ['para.h1', 'para.h2', 'para.h3', 'para.h4', 'para.h5', 'para.h6', 'para.p0', '-', 'para.up', 'para.down', '-', 'para.table', 'para.codeBlock', 'para.mathBlock', 'para.inlineMath', 'para.quote', 'para.orderedList', 'para.bulletList', 'para.taskList', 'para.toc', '-', 'para.indent', 'para.outdent'],
  },
  {
    title: '格式',
    items: ['fmt.bold', 'fmt.italic', 'fmt.underline', 'fmt.strike', 'fmt.code', 'fmt.highlight', '-', 'fmt.link', 'fmt.image', 'fmt.clear'],
  },
  {
    title: '视图',
    items: ['view.sidebar', 'view.outline', 'view.files', '-', 'view.source', 'view.focus', 'view.typewriter', '-', 'view.zoomIn', 'view.zoomOut', 'view.zoomReset', 'view.fullscreen', 'view.nextTab', 'view.prevTab'],
  },
  {
    title: '主题',
    items: ['@themes', '-', '@themeCenter'],
    themeMenu: true,
  },
  {
    title: '帮助',
    items: ['help.shortcuts', 'help.about'],
  },
];
