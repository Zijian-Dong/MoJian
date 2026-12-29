import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Editor } from '@tiptap/react';
import { getMarkRange } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import {
  CircleAlert,
  CircleCheck,
  FileText,
  FolderOpen,
  Info,
  LoaderCircle,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppInfo,
  AppSettings,
  DocFile,
  LineEnding,
  RecentEntry,
  StoreData,
  TextEncoding,
  ThemeImportResult,
  ThemeInfo,
  TreeNode,
  TyporaCandidate,
} from '../shared/types';
import { actionForShortcut, type ActionId } from './lib/commands';
import {
  baseName,
  clamp,
  dirName,
  fileTitle,
  findWordRange,
  joinPath,
  plainTextFromMarkdown,
  stripExtension,
  textStats,
  uid,
} from './lib/utils';
import { WELCOME_MARKDOWN, WELCOME_TITLE } from './welcome';
import { TitleBar } from './components/TitleBar';
import { TabsBar } from './components/TabsBar';
import { FormatBar } from './components/FormatBar';
import { Sidebar, type OutlineEntry } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { FindBar } from './components/FindBar';
import { ThemeCenter } from './components/ThemeCenter';
import { ShortcutsModal } from './components/ShortcutsModal';
import {
  AboutModal,
  FrontMatterDialog,
  ImageDialog,
  LinkDialog,
  MathDialog,
  QuickOpen,
  SettingsModal,
  type QuickOpenItem,
} from './components/Dialogs';
import { RichEditor } from './editor/RichEditor';
import { SourceEditor, type SourceEditorHandle } from './editor/SourceEditor';
import { SelectionToolbar } from './editor/SelectionToolbar';
import { collectHeadings, setEditorFocusMode } from './editor/extensions';
import { buildExportHtml } from './lib/exportDocument';

type ViewMode = 'rich' | 'source';
type ToastTone = 'info' | 'success' | 'error';

interface TabState {
  id: string;
  path: string | null;
  title: string;
  content: string;
  savedContent: string;
  dirty: boolean;
  encoding: TextEncoding;
  eol: LineEnding;
}

interface BootData {
  store: StoreData;
  themes: ThemeInfo[];
  appInfo: AppInfo;
}

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

const GLOBAL_IN_PLAIN_INPUT = new Set<ActionId>([
  'file.save',
  'file.saveAs',
  'file.new',
  'file.newWindow',
  'file.open',
  'file.openFolder',
  'file.quickOpen',
  'file.close',
  'file.quit',
  'app.settings',
  'view.sidebar',
  'view.outline',
  'view.files',
  'view.focus',
  'view.typewriter',
  'view.source',
  'view.fullscreen',
  'view.zoomIn',
  'view.zoomOut',
  'view.zoomReset',
  'help.shortcuts',
]);

function normalizeMarkdown(markdown: string): string {
  return markdown.replace(/\r\n?/g, '\n');
}

function comparableMarkdown(markdown: string): string {
  return normalizeMarkdown(markdown).replace(/\n+$/g, '');
}

function markdownDiffers(content: string, savedContent: string): boolean {
  return comparableMarkdown(content) !== comparableMarkdown(savedContent);
}

function parseMarkdownHeadings(markdown: string): OutlineEntry[] {
  const headings: OutlineEntry[] = [];
  let inFence = false;
  let fenceMarker = '';
  const lines = normalizeMarkdown(markdown).split('\n');
  lines.forEach((line, index) => {
    const fence = /^\s*(```+|~~~+)/.exec(line);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fence[1][0];
      } else if (fence[1][0] === fenceMarker) {
        inFence = false;
      }
      return;
    }
    if (inFence) return;
    const match = /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
    if (match) {
      headings.push({
        level: match[1].length,
        text: match[2].replace(/[*_`~[\]]/g, '').trim() || '未命名标题',
        pos: index,
      });
    }
  });
  return headings;
}

function flattenTree(nodes: TreeNode[]): TreeNode[] {
  const result: TreeNode[] = [];
  for (const node of nodes) {
    if (node.type === 'file') result.push(node);
    else if (node.children) result.push(...flattenTree(node.children));
  }
  return result;
}

function isAbsoluteLocalPath(value: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(value) || value.startsWith('\\\\') || value.startsWith('/');
}

function contrastInk(hex: string): string {
  const raw = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map((offset) => parseInt(raw.slice(offset, offset + 2), 16) / 255);
  const linear = [r, g, b].map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  return luminance > 0.42 ? '#1f1a15' : '#ffffff';
}

function normalizeHref(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) || value.startsWith('#') || value.startsWith('/') || value.startsWith('./') || value.startsWith('../')) {
    return value;
  }
  return `https://${value}`;
}

function formatErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function buildInitialTabs(store: StoreData): { tabs: TabState[]; activeId: string } {
  if (store.session.tabs.length > 0) {
    const tabs: TabState[] = store.session.tabs.map((saved) => {
      const content = normalizeMarkdown(saved.content || '');
      const savedContent = normalizeMarkdown(typeof saved.savedContent === 'string' ? saved.savedContent : content);
      return {
        id: uid('tab'),
        path: saved.path,
        title: saved.title || fileTitle(saved.path),
        content,
        savedContent,
        dirty: markdownDiffers(content, savedContent),
        encoding: saved.encoding === 'utf-8-bom' ? 'utf-8-bom' : 'utf-8',
        eol: saved.eol === 'crlf' ? 'crlf' : 'lf',
      };
    });
    const activeIndex = clamp(store.session.activeIndex, 0, tabs.length - 1);
    return { tabs, activeId: tabs[activeIndex].id };
  }
  const welcome: TabState = {
    id: uid('tab'),
    path: null,
    title: WELCOME_TITLE,
    content: WELCOME_MARKDOWN,
    savedContent: WELCOME_MARKDOWN,
    dirty: false,
    encoding: 'utf-8',
    eol: 'lf',
  };
  return { tabs: [welcome], activeId: welcome.id };
}

function SplashScreen() {
  return (
    <div className="splash-screen">
      <div className="splash-mark">
        <svg width="64" height="64" viewBox="0 0 32 32" aria-hidden="true">
          <defs>
            <linearGradient id="mojian-splash-gradient" x1="2" y1="2" x2="30" y2="31" gradientUnits="userSpaceOnUse">
              <stop stopColor="#C46643" />
              <stop offset="1" stopColor="#8E3D24" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#mojian-splash-gradient)" />
          <path d="M10 9.2h9.2l3.6 3.6V22a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V11.2a2 2 0 0 1 2-2Z" fill="#FFF8ED" />
          <path d="M19.2 9.2v3.6h3.6L19.2 9.2Z" fill="#EBC7A6" />
          <path d="M11.5 16.2c2.2-2.1 4-2.1 5.9 0M11.5 19.7c2.2-2.1 4-2.1 5.9 0M11.5 23.2c1.6-1.5 2.9-1.8 4.2-1" fill="none" stroke="#A54B2A" strokeWidth="1.55" strokeLinecap="round" />
        </svg>
      </div>
      <div className="splash-title">墨笺</div>
      <div className="splash-subtitle">正在铺开纸张…</div>
      <div className="splash-loader">
        <span />
      </div>
    </div>
  );
}

export default function App() {
  const [boot, setBoot] = useState<BootData | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [store, themes, appInfo] = await Promise.all([
          window.mojian.store.get(),
          window.mojian.themes.list(),
          window.mojian.app.getInfo(),
        ]);
        if (cancelled) return;
        if (!themes.length) throw new Error('没有可用的主题，请检查安装是否完整。');
        setBoot({ store, themes, appInfo });
      } catch (error) {
        if (!cancelled) setBootError(formatErrorMessage(error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (bootError) {
    return (
      <div className="splash-screen">
        <div className="splash-mark">
          <CircleAlert size={42} strokeWidth={1.5} />
        </div>
        <div className="splash-title">墨笺没能启动</div>
        <div className="boot-error-message">{bootError}</div>
        <div className="splash-subtitle">请尝试重新启动应用；若仍然失败，请查看应用数据目录下的 mojian-error.log。</div>
      </div>
    );
  }
  if (!boot) return <SplashScreen />;
  return <Workspace boot={boot} />;
}

function Workspace({ boot }: { boot: BootData }) {
  const { store, appInfo } = boot;
  const api = window.mojian;

  const initialRef = useRef<{ tabs: TabState[]; activeId: string } | null>(null);
  if (!initialRef.current) initialRef.current = buildInitialTabs(store);

  const [tabs, setTabsState] = useState<TabState[]>(initialRef.current.tabs);
  const tabsRef = useRef<TabState[]>(tabs);
  const [activeId, setActiveIdState] = useState<string>(initialRef.current.activeId);
  const activeIdRef = useRef<string>(activeId);

  const initialThemeId = boot.themes.some((theme) => theme.id === store.settings.themeId) ? store.settings.themeId : boot.themes[0].id;
  const [settings, setSettingsState] = useState<AppSettings>({ ...store.settings, themeId: initialThemeId });
  const settingsRef = useRef<AppSettings>(settings);
  const [recent, setRecentState] = useState<RecentEntry[]>(store.recent);
  const recentRef = useRef<RecentEntry[]>(recent);
  const [themes, setThemes] = useState<ThemeInfo[]>(boot.themes);
  const themesRef = useRef<ThemeInfo[]>(themes);
  themesRef.current = themes;

  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0];
  const activeTabRef = useRef<TabState>(activeTab);
  activeTabRef.current = activeTab;
  const folderPath = settings.lastFolder;
  const folderPathRef = useRef<string | null>(folderPath);
  folderPathRef.current = folderPath;

  const activeTheme = themes.find((theme) => theme.id === settings.themeId) ?? themes[0] ?? null;
  const activeThemeRef = useRef<ThemeInfo | null>(activeTheme);
  activeThemeRef.current = activeTheme;

  const [viewMode, setViewModeState] = useState<ViewMode>('rich');
  const viewModeRef = useRef<ViewMode>(viewMode);
  viewModeRef.current = viewMode;

  const [tree, setTree] = useState<TreeNode[]>([]);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [outline, setOutline] = useState<OutlineEntry[]>([]);
  const [activeHeadingPos, setActiveHeadingPos] = useState<number | null>(null);
  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);
  const editorRef = useRef<Editor | null>(null);
  // Switching view modes should not dirty an untouched document just because a
  // Markdown round-trip normalizes whitespace. Only serialize after real edits.
  const richEditedRef = useRef(false);
  const sourceRef = useRef<SourceEditorHandle | null>(null);
  const [findState, setFindState] = useState<{ replace: boolean } | null>(null);
  const findStateRef = useRef<{ replace: boolean } | null>(findState);
  findStateRef.current = findState;

  const [maximized, setMaximized] = useState(false);
  const [menusOpen, setMenusOpen] = useState(false);
  const [themeCenterOpen, setThemeCenterOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [quickOpenOpen, setQuickOpenOpen] = useState(false);
  const [linkDialog, setLinkDialog] = useState<{ mode: 'create' | 'edit'; text: string; href: string } | null>(null);
  const [imageDialog, setImageDialog] = useState<{ href: string; alt: string } | null>(null);
  const [mathDialog, setMathDialog] = useState<{ pos: number | null; latex: string; display: boolean } | null>(null);
  const [frontMatterDialog, setFrontMatterDialog] = useState<{ pos: number; value: string } | null>(null);
  const [typoraCandidates, setTyporaCandidates] = useState<TyporaCandidate[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [exporting, setExporting] = useState<'html' | 'pdf' | null>(null);
  const [dropActive, setDropActive] = useState(false);

  const closedTabsRef = useRef<TabState[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const closePromptOpenRef = useRef(false);
  const wasModalOpenRef = useRef(false);
  const activeHeadingPosRef = useRef<number | null>(activeHeadingPos);
  activeHeadingPosRef.current = activeHeadingPos;
  const dragDepthRef = useRef(0);
  const setFindStateBoth = (next: { replace: boolean } | null) => {
    findStateRef.current = next;
    setFindState(next);
  };

  const anyModalOpen = Boolean(
    themeCenterOpen || shortcutsOpen || settingsOpen || aboutOpen || quickOpenOpen || linkDialog || imageDialog || mathDialog || frontMatterDialog,
  );
  const anyModalOpenRef = useRef(anyModalOpen);
  anyModalOpenRef.current = anyModalOpen;

  /* ----------------------------- state helpers ---------------------------- */

  const commitTabs = (next: TabState[]) => {
    tabsRef.current = next;
    activeTabRef.current = next.find((tab) => tab.id === activeIdRef.current) ?? next[0];
    setTabsState(next);
  };
  const commitActive = (id: string) => {
    activeIdRef.current = id;
    activeTabRef.current = tabsRef.current.find((tab) => tab.id === id) ?? tabsRef.current[0];
    setActiveIdState(id);
  };
  const commitSettings = (patch: Partial<AppSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettingsState(next);
  };
  const patchTab = (id: string, patch: Partial<TabState>) => {
    const next = tabsRef.current.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab));
    commitTabs(next);
  };
  const commitRecent = (next: RecentEntry[]) => {
    recentRef.current = next;
    setRecentState(next);
  };
  const addRecent = (filePath: string) => {
    const lower = filePath.toLowerCase();
    const next = [{ path: filePath, name: baseName(filePath), openedAt: Date.now() }, ...recentRef.current.filter((entry) => entry.path.toLowerCase() !== lower)].slice(0, 30);
    commitRecent(next);
  };
  const buildStoreData = (): StoreData => ({
    settings: settingsRef.current,
    recent: recentRef.current,
    session: {
      tabs: tabsRef.current.map((tab) => ({
        path: tab.path,
        title: tab.title,
        content: tab.content,
        savedContent: tab.savedContent,
        dirty: tab.dirty,
        encoding: tab.encoding,
        eol: tab.eol,
      })),
      activeIndex: Math.max(0, tabsRef.current.findIndex((tab) => tab.id === activeIdRef.current)),
    },
  });

  const showToast = (message: string, tone: ToastTone = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  };

  /* ------------------------------- effects -------------------------------- */

  useEffect(() => {
    document.title = `${activeTab.dirty ? '● ' : ''}${activeTab.title} — 墨笺`;
  }, [activeTab.title, activeTab.dirty]);

  useEffect(() => {
    void api.window.setZoom(settings.zoom).catch(() => undefined);
  }, [settings.zoom]);

  useEffect(() => {
    void api.docs.registerDocBase(activeTab.id, activeTab.path ? dirName(activeTab.path) : null);
  }, [activeTab.id, activeTab.path]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void api.store.set(buildStoreData()).catch(() => undefined);
    }, 650);
    return () => window.clearTimeout(timer);
    // buildStoreData reads refs, so state values are the only triggers needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs, settings, recent]);

  useEffect(() => {
    if (viewMode === 'source') {
      setOutline(parseMarkdownHeadings(activeTab.content));
      setActiveHeadingPos(null);
    }
    // Only when a document opens or the mode switches; typing updates outline directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, viewMode]);

  useEffect(() => {
    if (!anyModalOpen && wasModalOpenRef.current) {
      window.requestAnimationFrame(() => {
        if (viewModeRef.current === 'source') sourceRef.current?.focus();
        else editorRef.current?.commands.focus();
      });
    }
    wasModalOpenRef.current = anyModalOpen;
  }, [anyModalOpen]);

  useEffect(() => {
    let disposed = false;
    void api.window.isMaximized().then((value) => {
      if (!disposed) setMaximized(value);
    });
    const off = api.window.onMaximizedChange((value) => setMaximized(value));
    return () => {
      disposed = true;
      off();
    };
  }, []);

  const loadFolder = async (dir: string | null) => {
    if (!dir) {
      setTree([]);
      setExpandedFolders(new Set());
      return;
    }
    try {
      const nodes = await api.docs.listTree(dir);
      setTree(nodes);
      setExpandedFolders(new Set(nodes.filter((node) => node.type === 'folder').map((node) => node.path)));
    } catch (error) {
      setTree([]);
      showToast(`无法读取文件夹：${formatErrorMessage(error)}`, 'error');
    }
  };

  useEffect(() => {
    void loadFolder(settingsRef.current.lastFolder);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshCandidates = async () => {
    try {
      const list = await api.themes.scanTypora();
      setTyporaCandidates(list);
    } catch {
      setTyporaCandidates([]);
    }
  };

  useEffect(() => {
    void refreshCandidates();
    const offMath = (event: Event) => {
      const detail = (event as CustomEvent<{ latex: string; display: boolean; pos: number }>).detail;
      setMathDialog({ pos: detail.pos, latex: detail.latex, display: detail.display });
    };
    const offFrontMatter = (event: Event) => {
      const detail = (event as CustomEvent<{ value: string; pos: number }>).detail;
      setFrontMatterDialog({ value: detail.value, pos: detail.pos });
    };
    window.addEventListener('mojian:edit-math', offMath);
    window.addEventListener('mojian:edit-frontmatter', offFrontMatter);
    return () => {
      window.removeEventListener('mojian:edit-math', offMath);
      window.removeEventListener('mojian:edit-frontmatter', offFrontMatter);
    };
  }, []);

  /* ---------------------------- editor lifecycle -------------------------- */

  const computeActiveHeading = (editor: Editor): number | null => {
    const selectionFrom = editor.state.selection.from;
    let active: number | null = null;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading' && pos <= selectionFrom) active = pos;
    });
    return active;
  };

  const centerCaret = (editor: Editor) => {
    try {
      const coords = editor.view.coordsAtPos(editor.state.selection.from);
      const scroller = editor.view.dom.closest('content');
      if (!scroller) return;
      const rect = scroller.getBoundingClientRect();
      const target = rect.top + rect.height * 0.44;
      const delta = coords.top - target;
      if (Math.abs(delta) > 30) scroller.scrollBy({ top: delta, behavior: 'auto' });
    } catch {
      // Ignore measurements when the editor is between layouts.
    }
  };

  const handleEditorReady = (editor: Editor) => {
    editorRef.current = editor;
    richEditedRef.current = false;
    setEditorInstance(editor);
    setOutline(collectHeadings(editor.state.doc));
    setActiveHeadingPos(computeActiveHeading(editor));
    setEditorFocusMode(editor, settingsRef.current.focusMode);
    if (settingsRef.current.typewriterMode) window.requestAnimationFrame(() => centerCaret(editor));
  };

  const handleEditorDestroy = (editor: Editor) => {
    if (editorRef.current === editor) {
      editorRef.current = null;
      setEditorInstance(null);
    }
  };

  const handleEditorUpdate = (markdown: string, editor: Editor) => {
    const current = activeTabRef.current;
    if (!current) return;
    richEditedRef.current = true;
    const normalized = normalizeMarkdown(markdown);
    if (normalized !== current.content) {
      patchTab(current.id, { content: normalized, dirty: markdownDiffers(normalized, current.savedContent) });
    }
    setOutline(collectHeadings(editor.state.doc));
    setActiveHeadingPos(computeActiveHeading(editor));
  };

  const handleSelectionUpdate = (editor: Editor) => {
    setActiveHeadingPos(computeActiveHeading(editor));
    if (settingsRef.current.typewriterMode) centerCaret(editor);
  };

  /** After inserting a block atom (image/math/TOC), never leave it node-selected. */
  const leaveSelectionAfterLeaf = (editor: Editor) => {
    if (!(editor.state.selection instanceof NodeSelection)) return;
    const insertPos = editor.state.selection.to;
    editor
      .chain()
      .focus()
      .command(({ tr, state }) => {
        const paragraph = state.schema.nodes.paragraph.create();
        tr.insert(insertPos, paragraph);
        tr.setSelection(TextSelection.create(tr.doc, insertPos + 1));
        return true;
      })
      .run();
  };

  const flushActiveRich = (): string | null => {
    const editor = editorRef.current;
    const current = activeTabRef.current;
    if (!editor || !current) return current?.content ?? null;
    if (!richEditedRef.current) return current.content;
    let markdown: string;
    try {
      markdown = normalizeMarkdown(editor.getMarkdown());
    } catch {
      return current.content;
    }
    if (markdown !== current.content) {
      patchTab(current.id, { content: markdown, dirty: markdownDiffers(markdown, current.savedContent) });
    }
    return markdown;
  };

  const handleSourceChange = (value: string) => {
    const current = activeTabRef.current;
    if (!current) return;
    const normalized = normalizeMarkdown(value);
    patchTab(current.id, { content: normalized, dirty: markdownDiffers(normalized, current.savedContent) });
    setOutline(parseMarkdownHeadings(normalized));
  };

  /* ---------------------------- files and tabs ---------------------------- */

  const nextBlankTitle = (): string => {
    const existing = new Set(tabsRef.current.map((tab) => tab.title));
    if (!existing.has('未命名.md')) return '未命名.md';
    for (let index = 2; index < 999; index += 1) {
      const candidate = `未命名 ${index}.md`;
      if (!existing.has(candidate)) return candidate;
    }
    return `未命名 ${Date.now()}.md`;
  };

  const makeBlankTab = (): TabState => ({
    id: uid('tab'),
    path: null,
    title: nextBlankTitle(),
    content: '',
    savedContent: '',
    dirty: false,
    encoding: 'utf-8',
    eol: 'lf',
  });

  const switchToTab = (id: string) => {
    if (id === activeIdRef.current) return;
    if (viewModeRef.current === 'rich') flushActiveRich();
    setFindStateBoth(null);
    setActiveHeadingPos(null);
    commitActive(id);
  };

  const newTab = () => {
    if (viewModeRef.current === 'rich') flushActiveRich();
    const current = activeTabRef.current;
    if (current && current.path === null && current.content.trim() === '' && !markdownDiffers(current.content, current.savedContent)) {
      window.requestAnimationFrame(() => {
        if (viewModeRef.current === 'source') sourceRef.current?.focus();
        else editorRef.current?.commands.focus();
      });
      return;
    }
    const tab = makeBlankTab();
    setFindStateBoth(null);
    commitTabs([...tabsRef.current, tab]);
    commitActive(tab.id);
  };

  const openDocFile = (file: DocFile) => {
    const lower = file.path.toLowerCase();
    const existing = tabsRef.current.find((tab) => tab.path && tab.path.toLowerCase() === lower);
    if (existing) {
      switchToTab(existing.id);
      addRecent(file.path);
      return existing.id;
    }
    const tab: TabState = {
      id: uid('tab'),
      path: file.path,
      title: file.name,
      content: normalizeMarkdown(file.content),
      savedContent: normalizeMarkdown(file.content),
      dirty: false,
      encoding: file.encoding,
      eol: file.eol,
    };
    setFindStateBoth(null);
    commitTabs([...tabsRef.current, tab]);
    commitActive(tab.id);
    addRecent(file.path);
    return tab.id;
  };

  const openPaths = async (paths: string[]) => {
    let opened = 0;
    const errors: string[] = [];
    const beforeIds = new Set(tabsRef.current.map((tab) => tab.id));
    for (const filePath of paths) {
      try {
        const file = await api.docs.readFile(filePath);
        openDocFile(file);
        opened += 1;
      } catch (error) {
        errors.push(`${baseName(filePath)}：${formatErrorMessage(error)}`);
      }
    }
    if (opened > 1) showToast(`已打开 ${opened} 个文档`, 'success');
    if (errors.length > 0) {
      showToast(errors.length === 1 ? `无法打开 ${errors[0]}` : `${errors.length} 个文件无法打开`, 'error');
    }
    void beforeIds;
  };

  const handleOpenDialog = async () => {
    try {
      const result = await api.docs.openDialog();
      if (result.canceled) return;
      if (result.files.length === 0) {
        showToast('没有选择可打开的文档', 'info');
        return;
      }
      for (const file of result.files) openDocFile(file);
      if (result.files.length > 1) showToast(`已打开 ${result.files.length} 个文档`, 'success');
    } catch (error) {
      await api.dialog.alert({ type: 'error', title: '打开失败', message: '无法打开文档', detail: formatErrorMessage(error) });
    }
  };

  const handleOpenFolder = async () => {
    try {
      const dir = await api.docs.pickFolder();
      if (!dir) return;
      commitSettings({ lastFolder: dir, sidebarOpen: true, sidebarPanel: 'files' });
      await loadFolder(dir);
      showToast(`已打开文件夹“${baseName(dir)}”`, 'success');
    } catch (error) {
      showToast(`无法打开文件夹：${formatErrorMessage(error)}`, 'error');
    }
  };

  const refreshFolder = async () => {
    await loadFolder(folderPathRef.current);
  };

  const saveTabById = async (tabId: string, options: { as?: boolean; silent?: boolean } = {}): Promise<boolean> => {
    const tab = tabsRef.current.find((item) => item.id === tabId);
    if (!tab) return false;
    const content = normalizeMarkdown(tab.content);
    let savedFile: DocFile;
    try {
      if (options.as || !tab.path) {
        const defaultDir = dirName(tab.path ?? '') || folderPathRef.current || appInfo.documentsDir;
        const result = await api.docs.saveAs({
          defaultPath: joinPath(defaultDir, tab.title),
          content,
          encoding: tab.encoding,
          eol: tab.eol,
        });
        if (result.canceled || !result.file) return false;
        savedFile = result.file;
      } else {
        savedFile = await api.docs.saveFile({
          path: tab.path,
          content,
          encoding: tab.encoding,
          eol: tab.eol,
        });
      }
    } catch (error) {
      const message = formatErrorMessage(error);
      if (options.silent) showToast(`保存失败：${message}`, 'error');
      else await api.dialog.alert({ type: 'error', title: '保存失败', message: '无法保存文档', detail: message });
      return false;
    }
    const latest = tabsRef.current.find((item) => item.id === tabId);
    const latestContent = latest?.content ?? content;
    patchTab(tabId, {
      path: savedFile.path,
      title: savedFile.name,
      savedContent: content,
      dirty: markdownDiffers(latestContent, content),
    });
    addRecent(savedFile.path);
    if (!options.silent) showToast(options.as || !tab.path ? `已保存为“${savedFile.name}”` : `已保存“${savedFile.name}”`, 'success');
    return true;
  };

  const ensureSavedActiveTab = async (): Promise<string | null> => {
    const current = activeTabRef.current;
    if (!current) return null;
    if (current.path) return current.path;
    const saved = await saveTabById(current.id, { as: true, silent: true });
    if (!saved) return null;
    const latest = tabsRef.current.find((item) => item.id === current.id);
    return latest?.path ?? null;
  };

  const confirmCloseTabs = async (candidates: TabState[]): Promise<boolean> => {
    const dirtyTabs = candidates.filter((tab) => markdownDiffers(tab.content, tab.savedContent));
    if (dirtyTabs.length === 0) return true;
    const multiple = dirtyTabs.length > 1;
    const response = await api.dialog.confirm({
      type: 'warning',
      title: '未保存的更改',
      message: multiple ? `有 ${dirtyTabs.length} 个文档尚未保存` : `是否保存对“${dirtyTabs[0].title}”的更改？`,
      detail: '如果不保存，你的更改将会丢失。',
      buttons: multiple ? ['保存全部', '不保存', '取消'] : ['保存', '不保存', '取消'],
      defaultId: 0,
      cancelId: 2,
    });
    if (response === 2) return false;
    if (response === 1) return true;
    for (const tab of dirtyTabs) {
      const saved = await saveTabById(tab.id, { silent: false });
      if (!saved) return false;
    }
    return true;
  };

  const closeTabById = async (tabId: string) => {
    if (tabId === activeIdRef.current && viewModeRef.current === 'rich') flushActiveRich();
    const tab = tabsRef.current.find((item) => item.id === tabId);
    if (!tab) return;
    if (!(await confirmCloseTabs([tab]))) return;
    closedTabsRef.current = [tab, ...closedTabsRef.current.filter((item) => item.id !== tab.id)].slice(0, 20);
    const index = tabsRef.current.findIndex((item) => item.id === tabId);
    let remaining = tabsRef.current.filter((item) => item.id !== tabId);
    if (remaining.length === 0) remaining = [makeBlankTab()];
    const wasActive = activeIdRef.current === tabId;
    setFindStateBoth(null);
    commitTabs(remaining);
    if (wasActive) {
      const nextIndex = Math.min(index, remaining.length - 1);
      setActiveHeadingPos(null);
      commitActive(remaining[nextIndex].id);
    }
  };

  const reopenClosedTab = async () => {
    const snapshot = closedTabsRef.current.shift();
    if (!snapshot) {
      showToast('没有可重新打开的标签', 'info');
      return;
    }
    if (snapshot.path) {
      try {
        const file = await api.docs.readFile(snapshot.path);
        openDocFile(file);
        showToast(`已重新打开“${file.name}”`, 'success');
        return;
      } catch {
        // The file may have been moved; restore the in-memory snapshot below.
      }
    }
    const restored: TabState = { ...snapshot, id: uid('tab') };
    setFindStateBoth(null);
    commitTabs([...tabsRef.current, restored]);
    commitActive(restored.id);
    showToast(`已恢复“${restored.title}”`, 'success');
  };

  const persistNow = async () => {
    try {
      await api.store.set(buildStoreData());
    } catch {
      // Closing should still work if state persistence fails.
    }
  };

  const handleAppCloseRequest = async () => {
    if (closePromptOpenRef.current) return;
    closePromptOpenRef.current = true;
    try {
      if (viewModeRef.current === 'rich') flushActiveRich();
      const canClose = await confirmCloseTabs(tabsRef.current);
      if (!canClose) return;
      await persistNow();
      await api.window.forceClose();
    } finally {
      closePromptOpenRef.current = false;
    }
  };

  /* ------------------------------ link & media ---------------------------- */

  const openLinkDialog = () => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.isActive('link')) {
      const attrs = editor.getAttributes('link');
      const { from, empty } = editor.state.selection;
      const range = empty ? getMarkRange(editor.state.doc.resolve(from), editor.schema.marks.link) : null;
      const rangeFrom = range?.from ?? editor.state.selection.from;
      const rangeTo = range?.to ?? editor.state.selection.to;
      const text = editor.state.doc.textBetween(rangeFrom, rangeTo, ' ');
      setLinkDialog({ mode: 'edit', text, href: String(attrs.href ?? '') });
    } else {
      const { from, to, empty } = editor.state.selection;
      setLinkDialog({ mode: 'create', text: empty ? '' : editor.state.doc.textBetween(from, to, ' '), href: '' });
    }
  };

  const applyLinkDialog = (text: string, rawHref: string): string | null => {
    const editor = editorRef.current;
    if (!editor) return '编辑区尚未准备好，请稍后再试。';
    const href = normalizeHref(rawHref);
    if (!href) return '请输入链接地址。';
    const display = text.trim() || href;
    let ok = false;
    if (linkDialog?.mode === 'edit') {
      const { from, to, empty } = editor.state.selection;
      const range = empty ? getMarkRange(editor.state.doc.resolve(from), editor.schema.marks.link) : { from, to };
      const currentText = range ? editor.state.doc.textBetween(range.from, range.to, ' ') : '';
      if (range && display === currentText) {
        ok = editor.chain().focus().setTextSelection({ from: range.from, to: range.to }).extendMarkRange('link').setLink({ href }).run();
      } else {
        const position = range ?? { from, to };
        ok = editor
          .chain()
          .focus()
          .setTextSelection({ from: position.from, to: position.to })
          .insertContent({ type: 'text', text: display, marks: [{ type: 'link', attrs: { href } }] })
          .run();
      }
    } else {
      const { from, to, empty } = editor.state.selection;
      const currentText = empty ? '' : editor.state.doc.textBetween(from, to, ' ');
      if (!empty && display === currentText) {
        ok = editor.chain().focus().setLink({ href }).run();
      } else {
        ok = editor
          .chain()
          .focus()
          .insertContent({ type: 'text', text: display, marks: [{ type: 'link', attrs: { href } }] })
          .run();
      }
    }
    if (!ok) return '这个链接地址无法使用，请检查后重试。';
    setLinkDialog(null);
    return null;
  };

  const removeLink = () => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkDialog(null);
  };

  const insertImageFile = async (file: File) => {
    const docPath = await ensureSavedActiveTab();
    if (!docPath) return;
    try {
      const sourcePath = api.docs.getPathForFile(file);
      let relativePath: string;
      if (sourcePath) {
        relativePath = await api.docs.importImage({ sourcePath, docPath });
      } else {
        const mimeType = file.type || 'image/png';
        if (!mimeType.startsWith('image/')) {
          showToast('剪贴板中的文件不是图片', 'error');
          return;
        }
        const data = new Uint8Array(await file.arrayBuffer());
        relativePath = await api.docs.importImageBuffer({ data, mimeType, docPath });
      }
      const editor = editorRef.current;
      if (!editor) {
        showToast('请在图文模式下插入图片', 'info');
        return;
      }
      const alt = (file.name || '图片').replace(/\.[^.]+$/, '');
      const inserted = editor.chain().focus().setImage({ src: relativePath, alt }).run();
      if (inserted) {
        leaveSelectionAfterLeaf(editor);
        showToast('图片已插入，并复制到 assets 文件夹', 'success');
      }
    } catch (error) {
      await api.dialog.alert({ type: 'error', title: '插入图片失败', message: '无法插入这张图片', detail: formatErrorMessage(error) });
    }
  };

  const applyImageDialog = async (rawHref: string, alt: string): Promise<string | null> => {
    const editor = editorRef.current;
    if (!editor) return '编辑区尚未准备好，请稍后再试。';
    const href = rawHref.trim();
    if (!href) return '请输入图片地址，或选择一张本地图片。';
    let finalSrc = href;
    let copied = false;
    if (!/^(https?:|data:image\/)/i.test(href)) {
      let localPath = href;
      if (/^file:\/\//i.test(localPath)) {
        try {
          localPath = decodeURIComponent(new URL(localPath).pathname.replace(/^\/([a-zA-Z]:)/, '$1'));
        } catch {
          localPath = localPath.replace(/^file:\/\//i, '');
        }
      }
      if (isAbsoluteLocalPath(localPath)) {
        const docPath = await ensureSavedActiveTab();
        if (!docPath) return '需要先保存文档，才能把本地图片复制到 assets 文件夹。';
        try {
          finalSrc = await api.docs.importImage({ sourcePath: localPath, docPath });
          copied = true;
        } catch (error) {
          return `无法复制本地图片：${formatErrorMessage(error)}`;
        }
      }
    }
    const inserted = editor.chain().focus().setImage({ src: finalSrc, alt: alt.trim() }).run();
    if (!inserted) return '无法插入图片，请检查图片地址。';
    leaveSelectionAfterLeaf(editor);
    setImageDialog(null);
    showToast(copied ? '图片已复制到 assets 文件夹并插入' : '图片已插入', 'success');
    return null;
  };

  /* --------------------------- math & front matter ------------------------ */

  const openMathDialog = (display: boolean) => {
    const editor = editorRef.current;
    if (!editor) return;
    const { selection } = editor.state;
    if (selection instanceof NodeSelection) {
      const node = selection.node;
      if ((display && node.type.name === 'mathBlock') || (!display && node.type.name === 'mathInline')) {
        setMathDialog({ pos: selection.from, latex: String(node.attrs.latex ?? ''), display });
        return;
      }
      const afterSelection = TextSelection.near(editor.state.doc.resolve(selection.to), 1);
      editor.view.dispatch(editor.state.tr.setSelection(afterSelection));
    }
    setMathDialog({ pos: null, latex: '', display });
  };

  const applyMathDialog = (latex: string) => {
    const editor = editorRef.current;
    if (!editor || !mathDialog) return;
    if (mathDialog.pos === null) {
      editor
        .chain()
        .focus()
        .insertContent(
          mathDialog.display
            ? { type: 'mathBlock', attrs: { latex } }
            : { type: 'mathInline', attrs: { latex: latex || '\\text{公式}' } },
        )
        .run();
      if (mathDialog.display) leaveSelectionAfterLeaf(editor);
    } else {
      const pos = mathDialog.pos;
      editor
        .chain()
        .focus()
        .command(({ tr }) => {
          const node = tr.doc.nodeAt(pos);
          if (!node) return false;
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, latex });
          return true;
        })
        .run();
    }
    setMathDialog(null);
  };

  const removeMathDialog = () => {
    const editor = editorRef.current;
    if (!editor || !mathDialog) return;
    if (mathDialog.pos !== null) {
      const pos = mathDialog.pos;
      editor
        .chain()
        .focus()
        .command(({ tr }) => {
          const node = tr.doc.nodeAt(pos);
          if (!node) return false;
          tr.delete(pos, pos + node.nodeSize);
          return true;
        })
        .run();
    }
    setMathDialog(null);
  };

  const applyFrontMatter = (value: string) => {
    const editor = editorRef.current;
    if (!editor || !frontMatterDialog) return;
    const pos = frontMatterDialog.pos;
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        const node = tr.doc.nodeAt(pos);
        if (!node) return false;
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, value });
        return true;
      })
      .run();
    setFrontMatterDialog(null);
  };

  const removeFrontMatter = () => {
    const editor = editorRef.current;
    if (!editor || !frontMatterDialog) return;
    const pos = frontMatterDialog.pos;
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        const node = tr.doc.nodeAt(pos);
        if (!node) return false;
        tr.delete(pos, pos + node.nodeSize);
        return true;
      })
      .run();
    setFrontMatterDialog(null);
  };

  /* ------------------------------- themes --------------------------------- */

  const selectTheme = (themeId: string) => {
    if (!themesRef.current.some((theme) => theme.id === themeId)) return;
    commitSettings({ themeId });
  };

  const handleThemeImportResult = async (result: ThemeImportResult, emptyMessage?: string) => {
    if (result.imported.length === 0) {
      if (result.errors.length > 0) showToast(`主题导入失败：${result.errors[0]}`, 'error');
      else if (emptyMessage) showToast(emptyMessage, 'info');
      return;
    }
    try {
      const nextThemes = await api.themes.list();
      setThemes(nextThemes);
      themesRef.current = nextThemes;
      const chosen = result.imported[result.imported.length - 1];
      if (nextThemes.some((theme) => theme.id === chosen.id)) commitSettings({ themeId: chosen.id });
      if (result.errors.length > 0) showToast(`已导入“${chosen.name}”，${result.errors.length} 个主题失败：${result.errors[0]}`, 'error');
      else showToast(`已导入主题“${chosen.name}”`, 'success');
      await refreshCandidates();
    } catch (error) {
      showToast(`主题列表刷新失败：${formatErrorMessage(error)}`, 'error');
    }
  };

  const importThemeFiles = async () => {
    try {
      const result = await api.themes.importFromDialog();
      await handleThemeImportResult(result);
    } catch (error) {
      showToast(`主题导入失败：${formatErrorMessage(error)}`, 'error');
    }
  };

  const importThemePaths = async (paths: string[]) => {
    const cssPaths = paths.filter((filePath) => filePath.toLowerCase().endsWith('.css'));
    if (cssPaths.length === 0) {
      showToast('请选择 .css 格式的 Typora 主题文件', 'info');
      return;
    }
    try {
      const result = await api.themes.importPaths(cssPaths);
      await handleThemeImportResult(result);
    } catch (error) {
      showToast(`主题导入失败：${formatErrorMessage(error)}`, 'error');
    }
  };

  const importTyporaTheme = async (cssPath: string) => {
    try {
      const result = await api.themes.importTypora([cssPath]);
      await handleThemeImportResult(result);
    } catch (error) {
      showToast(`主题导入失败：${formatErrorMessage(error)}`, 'error');
    }
  };

  const removeTheme = async (themeId: string) => {
    const target = themesRef.current.find((theme) => theme.id === themeId);
    if (!target || target.builtIn) return;
    const response = await api.dialog.confirm({
      type: 'warning',
      title: '移除主题',
      message: `确定要移除主题“${target.name}”吗？`,
      detail: '只会删除墨笺中导入的副本，不会影响你原来的 Typora 主题文件。',
      buttons: ['移除', '取消'],
      defaultId: 1,
      cancelId: 1,
    });
    if (response !== 0) return;
    try {
      await api.themes.remove(themeId);
      const nextThemes = await api.themes.list();
      setThemes(nextThemes);
      themesRef.current = nextThemes;
      if (settingsRef.current.themeId === themeId) {
        const fallback = nextThemes.find((theme) => theme.id === 'sujian') ?? nextThemes[0];
        if (fallback) commitSettings({ themeId: fallback.id });
      }
      await refreshCandidates();
      showToast(`已移除主题“${target.name}”`, 'success');
    } catch (error) {
      showToast(`无法移除主题：${formatErrorMessage(error)}`, 'error');
    }
  };

  /* ------------------------------- view actions --------------------------- */

  const switchViewMode = (mode: ViewMode) => {
    if (mode === viewModeRef.current) return;
    setFindStateBoth(null);
    setActiveHeadingPos(null);
    if (mode === 'source') {
      flushActiveRich();
      setEditorFocusMode(editorRef.current, false);
      viewModeRef.current = 'source';
      setViewModeState('source');
      setOutline(parseMarkdownHeadings(activeTabRef.current?.content ?? ''));
      window.setTimeout(() => sourceRef.current?.focus(), 30);
    } else {
      viewModeRef.current = 'rich';
      setViewModeState('rich');
    }
  };

  const buildTemporaryEditorForExport = async () => {
    const tab = activeTabRef.current;
    if (!tab) throw new Error('没有可导出的文档');
    const editor = editorRef.current;
    const liveEditor = viewModeRef.current === 'rich' && editor && !editor.isDestroyed ? editor : null;
    const theme = activeThemeRef.current;
    if (!theme) throw new Error('当前主题不存在');
    const markdown = liveEditor ? normalizeMarkdown(liveEditor.getMarkdown()) : tab.content;
    return buildExportHtml({
      title: stripExtension(tab.title) || '未命名',
      markdown,
      liveEditor,
      theme,
      docPath: tab.path,
    });
  };

  const exportDocument = async (kind: 'html' | 'pdf') => {
    const tab = activeTabRef.current;
    if (!tab || exporting) return;
    setExporting(kind);
    try {
      const { html } = await buildTemporaryEditorForExport();
      const defaultDir = dirName(tab.path ?? '') || folderPathRef.current || appInfo.documentsDir;
      const defaultPath = joinPath(defaultDir, `${stripExtension(tab.title) || '未命名'}.${kind}`);
      const result = kind === 'html' ? await api.export.html({ html, defaultPath }) : await api.export.pdf({ html, defaultPath });
      if (!result.canceled) showToast(kind === 'html' ? 'HTML 已导出' : 'PDF 已导出', 'success');
    } catch (error) {
      await api.dialog.alert({ type: 'error', title: '导出失败', message: `无法导出为 ${kind.toUpperCase()}`, detail: formatErrorMessage(error) });
    } finally {
      setExporting(null);
    }
  };

  const zoomBy = (delta: number) => {
    const next = clamp(Math.round((settingsRef.current.zoom + delta) * 10) / 10, 0.6, 2);
    commitSettings({ zoom: next });
    showToast(`缩放 ${Math.round(next * 100)}%`, 'info');
  };

  const cycleTab = (direction: 1 | -1) => {
    if (tabsRef.current.length < 2) return;
    const index = tabsRef.current.findIndex((tab) => tab.id === activeIdRef.current);
    const nextIndex = (index + direction + tabsRef.current.length) % tabsRef.current.length;
    switchToTab(tabsRef.current[nextIndex].id);
  };

  const saveOutlineJump = (entry: OutlineEntry, index: number) => {
    if (viewModeRef.current === 'source') {
      sourceRef.current?.goToHeading(index);
      return;
    }
    const editor = editorRef.current;
    if (!editor) return;
    editor.chain().focus().setTextSelection(entry.pos + 1).run();
    editor.commands.scrollIntoView();
  };

  /* ------------------------------ quick open ------------------------------- */

  const quickOpenItems = useMemo<QuickOpenItem[]>(() => {
    const map = new Map<string, QuickOpenItem>();
    for (const file of flattenTree(tree)) {
      map.set(file.path.toLowerCase(), { path: file.path, name: file.name, dir: dirName(file.path), recent: false });
    }
    for (const entry of recent) {
      const key = entry.path.toLowerCase();
      const existing = map.get(key);
      if (existing) existing.recent = true;
      else map.set(key, { path: entry.path, name: entry.name, dir: dirName(entry.path), recent: true });
    }
    return Array.from(map.values()).sort((a, b) => Number(b.recent) - Number(a.recent) || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
  }, [tree, recent]);

  const stats = useMemo(() => textStats(plainTextFromMarkdown(activeTab.content)), [activeTab.content]);

  /* ------------------------------- action router -------------------------- */

  const runAction = async (action: ActionId) => {
    const mode = viewModeRef.current;
    const editor = editorRef.current;
    const requireEditor = (): Editor | null => {
      if (mode !== 'rich' || !editor) {
        showToast('请先切换到图文模式（Ctrl + /）', 'info');
        return null;
      }
      return editor;
    };

    switch (action) {
      case 'file.new':
        newTab();
        return;
      case 'file.newWindow':
        await api.window.newWindow();
        return;
      case 'file.open':
        await handleOpenDialog();
        return;
      case 'file.openFolder':
        await handleOpenFolder();
        return;
      case 'file.quickOpen':
        setQuickOpenOpen(true);
        return;
      case 'file.reopen':
        await reopenClosedTab();
        return;
      case 'file.save': {
        const tab = activeTabRef.current;
        if (tab) await saveTabById(tab.id, {});
        return;
      }
      case 'file.saveAs': {
        const tab = activeTabRef.current;
        if (tab) await saveTabById(tab.id, { as: true });
        return;
      }
      case 'file.exportHtml':
        await exportDocument('html');
        return;
      case 'file.exportPdf':
        await exportDocument('pdf');
        return;
      case 'file.close': {
        const tab = activeTabRef.current;
        if (tab) await closeTabById(tab.id);
        return;
      }
      case 'file.quit':
        await handleAppCloseRequest();
        return;
      case 'app.settings':
        setSettingsOpen(true);
        return;
      case 'edit.undo':
        if (mode === 'source') await api.edit.perform('undo');
        else editor?.chain().focus().undo().run();
        return;
      case 'edit.redo':
        if (mode === 'source') await api.edit.perform('redo');
        else editor?.chain().focus().redo().run();
        return;
      case 'edit.cut':
      case 'edit.copy':
      case 'edit.paste': {
        if (mode === 'source') sourceRef.current?.focus();
        else editor?.commands.focus();
        await api.edit.perform(action.replace('edit.', '') as 'cut' | 'copy' | 'paste');
        return;
      }
      case 'edit.copyMarkdown': {
        const markdown = mode === 'rich' && editor ? (flushActiveRich() ?? activeTabRef.current.content) : activeTabRef.current.content;
        await api.clipboard.writeText(markdown);
        showToast('已复制为 Markdown', 'success');
        return;
      }
      case 'edit.pastePlain': {
        const text = await api.clipboard.readText();
        if (!text) return;
        if (mode === 'source') {
          sourceRef.current?.insertText(text);
          return;
        }
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        const html = text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/\r\n?/g, '\n')
          .replace(/\n/g, '<br>');
        activeEditor.chain().focus().insertContent(html).run();
        return;
      }
      case 'edit.selectAll':
        if (mode === 'source') {
          sourceRef.current?.focus();
          await api.edit.perform('selectAll');
        } else editor?.chain().focus().selectAll().run();
        return;
      case 'edit.selectLine': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor
          .chain()
          .focus()
          .command(({ tr, state }) => {
            const { $from } = state.selection;
            const from = $from.start();
            const to = $from.end();
            if (to <= from) return false;
            tr.setSelection(TextSelection.create(tr.doc, from, to));
            return true;
          })
          .run();
        return;
      }
      case 'edit.selectWord': {
        if (mode === 'source') {
          sourceRef.current?.selectWord();
          return;
        }
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        const { $from, empty } = activeEditor.state.selection;
        if (!empty) return;
        const range = findWordRange($from.parent.textContent, $from.parentOffset);
        if (!range) return;
        activeEditor.chain().focus().setTextSelection({ from: $from.start() + range.from, to: $from.start() + range.to }).run();
        return;
      }
      case 'edit.deleteWord': {
        if (mode === 'source') {
          sourceRef.current?.deleteWord();
          return;
        }
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        const { $from, empty, from, to } = activeEditor.state.selection;
        if (!empty) {
          activeEditor.chain().focus().deleteRange({ from, to }).run();
          return;
        }
        const range = findWordRange($from.parent.textContent, $from.parentOffset);
        if (!range) return;
        activeEditor.chain().focus().deleteRange({ from: $from.start() + range.from, to: $from.start() + range.to }).run();
        return;
      }
      case 'edit.selectStyle': {
        if (mode === 'source') {
          sourceRef.current?.selectStyle();
          return;
        }
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        let from = activeEditor.state.selection.from;
        let to = activeEditor.state.selection.to;
        const markNames = ['link', 'highlight', 'code', 'bold', 'italic', 'underline', 'strike'] as const;
        const activeMark = markNames.find((name) => activeEditor.isActive(name));
        if (activeMark && activeEditor.schema.marks[activeMark]) {
          const range = getMarkRange(activeEditor.state.doc.resolve(from), activeEditor.schema.marks[activeMark]);
          if (range && range.to > range.from) {
            from = range.from;
            to = range.to;
          }
        } else {
          const { $from } = activeEditor.state.selection;
          from = $from.start();
          to = $from.end();
        }
        if (to > from) activeEditor.chain().focus().setTextSelection({ from, to }).run();
        return;
      }
      case 'edit.jumpToSelection':
        if (mode === 'source') sourceRef.current?.jumpToSelection();
        else editor?.chain().focus().run();
        return;
      case 'edit.find':
      case 'edit.replace': {
        const replace = action === 'edit.replace';
        if (mode === 'source') sourceRef.current?.openSearch(replace);
        else setFindStateBoth({ replace });
        return;
      }
      case 'edit.findNext':
        if (mode === 'source') sourceRef.current?.findNext();
        else if (findStateRef.current && editor) editor.commands.goToNextResult();
        else setFindStateBoth({ replace: false });
        return;
      case 'edit.findPrev':
        if (mode === 'source') sourceRef.current?.findPrevious();
        else if (findStateRef.current && editor) editor.commands.goToPreviousResult();
        else setFindStateBoth({ replace: false });
        return;
      case 'para.h1':
      case 'para.h2':
      case 'para.h3':
      case 'para.h4':
      case 'para.h5':
      case 'para.h6': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor.chain().focus().toggleHeading({ level: Number(action.slice(-1)) as 1 | 2 | 3 | 4 | 5 | 6 }).run();
        return;
      }
      case 'para.p0': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor.chain().focus().setParagraph().run();
        return;
      }
      case 'para.up': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        const current = activeEditor.isActive('heading') ? Number(activeEditor.getAttributes('heading').level) : 0;
        const nextLevel = current <= 1 ? 1 : current - 1;
        activeEditor.chain().focus().setHeading({ level: nextLevel as 1 | 2 | 3 | 4 | 5 | 6 }).run();
        return;
      }
      case 'para.down': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        const current = activeEditor.isActive('heading') ? Number(activeEditor.getAttributes('heading').level) : 0;
        if (current === 0) return;
        if (current >= 6) activeEditor.chain().focus().setParagraph().run();
        else activeEditor.chain().focus().setHeading({ level: (current + 1) as 1 | 2 | 3 | 4 | 5 | 6 }).run();
        return;
      }
      case 'para.table': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        const inserted = activeEditor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
        if (!inserted) showToast('当前位置不能插入表格', 'info');
        return;
      }
      case 'para.codeBlock': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor.chain().focus().toggleCodeBlock({ language: '' }).run();
        return;
      }
      case 'para.mathBlock':
      case 'para.inlineMath': {
        if (!requireEditor()) return;
        openMathDialog(action === 'para.mathBlock');
        return;
      }
      case 'para.quote': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor.chain().focus().toggleBlockquote().run();
        return;
      }
      case 'para.orderedList': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor.chain().focus().toggleOrderedList().run();
        return;
      }
      case 'para.bulletList': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor.chain().focus().toggleBulletList().run();
        return;
      }
      case 'para.taskList': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor.chain().focus().toggleTaskList().run();
        return;
      }
      case 'para.toc': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor.chain().focus().insertContent({ type: 'tableOfContents' }).run();
        leaveSelectionAfterLeaf(activeEditor);
        showToast('已插入目录，它会根据文档标题自动更新', 'success');
        return;
      }
      case 'para.indent':
      case 'para.outdent': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        const itemType = activeEditor.isActive('taskItem') ? 'taskItem' : 'listItem';
        const chain = activeEditor.chain().focus();
        if (action === 'para.indent') chain.sinkListItem(itemType).run();
        else chain.liftListItem(itemType).run();
        return;
      }
      case 'fmt.bold':
      case 'fmt.italic':
      case 'fmt.underline':
      case 'fmt.strike':
      case 'fmt.code':
      case 'fmt.highlight': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        const map: Record<string, () => void> = {
          'fmt.bold': () => activeEditor.chain().focus().toggleBold().run(),
          'fmt.italic': () => activeEditor.chain().focus().toggleItalic().run(),
          'fmt.underline': () => activeEditor.chain().focus().toggleUnderline().run(),
          'fmt.strike': () => activeEditor.chain().focus().toggleStrike().run(),
          'fmt.code': () => activeEditor.chain().focus().toggleCode().run(),
          'fmt.highlight': () => activeEditor.chain().focus().toggleHighlight().run(),
        };
        map[action]();
        return;
      }
      case 'fmt.link': {
        if (!requireEditor()) return;
        openLinkDialog();
        return;
      }
      case 'fmt.image': {
        if (!requireEditor()) return;
        setImageDialog({ href: '', alt: '' });
        return;
      }
      case 'fmt.clear': {
        const activeEditor = requireEditor();
        if (!activeEditor) return;
        activeEditor.chain().focus().unsetAllMarks().clearNodes().run();
        return;
      }
      case 'view.sidebar':
        commitSettings({ sidebarOpen: !settingsRef.current.sidebarOpen });
        return;
      case 'view.outline':
        commitSettings({ sidebarOpen: true, sidebarPanel: 'outline' });
        return;
      case 'view.files':
        commitSettings({ sidebarOpen: true, sidebarPanel: 'files' });
        return;
      case 'view.focus':
        commitSettings({ focusMode: !settingsRef.current.focusMode });
        return;
      case 'view.typewriter':
        commitSettings({ typewriterMode: !settingsRef.current.typewriterMode });
        if (!settingsRef.current.typewriterMode) window.requestAnimationFrame(() => editorRef.current && centerCaret(editorRef.current));
        return;
      case 'view.source':
        switchViewMode(mode === 'rich' ? 'source' : 'rich');
        return;
      case 'view.fullscreen':
        await api.window.toggleFullScreen();
        return;
      case 'view.zoomIn':
        zoomBy(0.1);
        return;
      case 'view.zoomOut':
        zoomBy(-0.1);
        return;
      case 'view.zoomReset':
        commitSettings({ zoom: 1 });
        return;
      case 'view.nextTab':
        cycleTab(1);
        return;
      case 'view.prevTab':
        cycleTab(-1);
        return;
      case 'help.shortcuts':
        setShortcutsOpen(true);
        return;
      case 'help.about':
        setAboutOpen(true);
        return;
      default:
        return;
    }
  };

  const runActionRef = useRef(runAction);
  runActionRef.current = runAction;
  const openPathsRef = useRef(openPaths);
  openPathsRef.current = openPaths;
  const closeHandlerRef = useRef(handleAppCloseRequest);
  closeHandlerRef.current = handleAppCloseRequest;
  const insertImageFileRef = useRef(insertImageFile);
  insertImageFileRef.current = insertImageFile;
  const importThemePathsRef = useRef(importThemePaths);
  importThemePathsRef.current = importThemePaths;

  /* --------------------------- OS integration effects --------------------- */

  useEffect(() => {
    const offOpen = api.app.onOpenFiles((paths) => {
      void openPathsRef.current(paths);
    });
    const offClose = api.app.onRequestClose(() => {
      void closeHandlerRef.current();
    });
    return () => {
      offOpen();
      offClose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    void api.app
      .consumeOpenFiles()
      .then((paths) => {
        if (!cancelled && paths.length) return openPathsRef.current(paths);
        return undefined;
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && findStateRef.current && !anyModalOpenRef.current) {
        if ((event.target as HTMLElement | null)?.closest('.findbar')) return;
        setFindStateBoth(null);
        if (viewModeRef.current === 'rich') editorRef.current?.commands.focus();
        return;
      }
      const action = actionForShortcut(event);
      if (!action) return;
      if (anyModalOpenRef.current) return;
      const target = event.target as HTMLElement | null;
      const inSource = Boolean(target?.closest('.cm-editor'));
      const inFind = Boolean(target?.closest('.findbar'));
      const inPlainInput = Boolean(target?.closest('input, textarea, select')) || (Boolean(target?.closest('[contenteditable="true"]')) && !target?.closest('.md-editor') && !inSource);
      const nativeEditing: ActionId[] = ['edit.undo', 'edit.redo', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.selectAll'];
      if (inSource && [...nativeEditing, 'edit.find', 'edit.replace', 'edit.selectLine'].includes(action)) return;
      if (inFind && !['edit.find', 'edit.replace', 'edit.findNext', 'edit.findPrev', ...GLOBAL_IN_PLAIN_INPUT].includes(action)) return;
      if (inPlainInput && !inFind && !GLOBAL_IN_PLAIN_INPUT.has(action)) return;
      if (nativeEditing.includes(action)) return;
      event.preventDefault();
      event.stopPropagation();
      void runActionRef.current(action);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const handleDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepthRef.current += 1;
      setDropActive(true);
    };
    const handleDragOver = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const handleDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setDropActive(false);
    };
    const handleDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      dragDepthRef.current = 0;
      setDropActive(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      const withPaths = files.map((file) => ({ file, path: api.docs.getPathForFile(file) }));
      const markdownPaths = withPaths
        .filter(({ file, path: filePath }) => pathOrNameExtension(filePath || file.name) && isMarkdownFileName(filePath || file.name))
        .map(({ path: filePath }) => filePath)
        .filter(Boolean);
      const cssPaths = withPaths
        .filter(({ path: filePath }) => filePath.toLowerCase().endsWith('.css'))
        .map(({ path: filePath }) => filePath)
        .filter(Boolean);
      const images = withPaths.filter(({ file, path: filePath }) => file.type.startsWith('image/') || isImageFileName(filePath || file.name)).map(({ file }) => file);
      void (async () => {
        if (cssPaths.length > 0) await importThemePathsRef.current(cssPaths);
        if (markdownPaths.length > 0) await openPathsRef.current(markdownPaths);
        if (images.length > 0 && viewModeRef.current === 'rich') await insertImageFileRef.current(images[0]);
      })();
    };
    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop, true);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!settings.autoSave) return;
    const current = activeTabRef.current;
    if (!current || !current.path || !markdownDiffers(current.content, current.savedContent)) return;
    const timer = window.setTimeout(() => {
      void saveTabById(current.id, { silent: true });
    }, 1500);
    return () => window.clearTimeout(timer);
    // Saving updates savedContent, which retriggers this effect and cancels pending work when clean.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.autoSave, activeTab.id, activeTab.content, activeTab.savedContent, activeTab.path]);

  /* --------------------------------- render -------------------------------- */

  const accentColor = activeTheme?.accent ?? '#a54b2a';
  const rootStyle = {
    '--ui-accent': accentColor,
    '--ui-accent-soft': `color-mix(in srgb, ${accentColor} 14%, transparent)`,
    '--ui-accent-fg': contrastInk(accentColor),
    '--editor-bg': activeTheme?.bg ?? '#f8f5ef',
  } as CSSProperties;
  const tabViews = tabs.map((tab) => ({ id: tab.id, title: tab.title, dirty: tab.dirty, path: tab.path }));

  return (
    <div
      className={`app-shell${settings.sidebarOpen ? ' has-sidebar' : ''}`}
      data-ui-theme={activeTheme?.dark ? 'dark' : 'light'}
      style={rootStyle}
    >
      <TitleBar
        documentTitle={activeTab.title}
        dirty={activeTab.dirty}
        menusOpen={menusOpen}
        onMenusOpenChange={setMenusOpen}
        onAction={(action) => void runAction(action)}
        themes={themes}
        activeThemeId={activeTab ? settings.themeId : ''}
        onSelectTheme={selectTheme}
        onOpenThemeCenter={() => setThemeCenterOpen(true)}
        maximized={maximized}
      />

      <TabsBar
        tabs={tabViews}
        activeId={activeTab.id}
        sidebarOpen={settings.sidebarOpen}
        theme={activeTheme}
        viewMode={viewMode}
        onSelect={switchToTab}
        onClose={(id) => void closeTabById(id)}
        onNew={newTab}
        onToggleSidebar={() => commitSettings({ sidebarOpen: !settingsRef.current.sidebarOpen })}
        onOpenThemeCenter={() => setThemeCenterOpen(true)}
        onViewModeChange={switchViewMode}
      />

      <div className="workspace-body">
        {settings.sidebarOpen ? (
          <Sidebar
            panel={settings.sidebarPanel}
            onPanelChange={(panel) => commitSettings({ sidebarPanel: panel })}
            outline={outline}
            activeHeadingPos={viewMode === 'rich' ? activeHeadingPos : null}
            onOutlineClick={saveOutlineJump}
            folderPath={folderPath}
            tree={tree}
            activePath={activeTab.path}
            expandedFolders={expandedFolders}
            onToggleFolder={(path) => {
              setExpandedFolders((previous) => {
                const next = new Set(previous);
                if (next.has(path)) next.delete(path);
                else next.add(path);
                return next;
              });
            }}
            onOpenFile={(filePath) => void openPaths([filePath])}
            onOpenFolder={() => void handleOpenFolder()}
            onRefreshFolder={() => void refreshFolder()}
            recent={recent}
            onOpenRecent={(filePath) => void openPaths([filePath])}
          />
        ) : null}

        <main className="main-column">
          <FormatBar
            editor={editorInstance}
            onAction={(action) => void runAction(action)}
            focusMode={settings.focusMode}
            typewriterMode={settings.typewriterMode}
            disabled={viewMode !== 'rich'}
          />
          {viewMode === 'rich' && findState && editorInstance ? (
            <FindBar
              key={activeTab.id}
              editor={editorInstance}
              replaceMode={findState.replace}
              onClose={() => {
                setFindStateBoth(null);
                editorRef.current?.commands.focus();
              }}
            />
          ) : null}
          <div className="editor-stage">
            {viewMode === 'rich' ? (
              <RichEditor
                key={activeTab.id}
                tabId={activeTab.id}
                initialContent={activeTab.content}
                theme={activeTheme}
                focusMode={settings.focusMode}
                onReady={handleEditorReady}
                onDestroy={handleEditorDestroy}
                onUpdate={handleEditorUpdate}
                onSelectionUpdate={handleSelectionUpdate}
                onImageFile={(file) => void insertImageFile(file)}
              />
            ) : (
              <div className="source-stage">
                <SourceEditor
                  key={`${activeTab.id}-source`}
                  ref={sourceRef}
                  value={activeTab.content}
                  dark={Boolean(activeTheme?.dark)}
                  onChange={handleSourceChange}
                  onFocus={() => undefined}
                />
              </div>
            )}
          </div>
        </main>
      </div>

      <StatusBar
        path={activeTab.path}
        dirty={activeTab.dirty}
        stats={stats}
        viewMode={viewMode}
        focusMode={settings.focusMode}
        typewriterMode={settings.typewriterMode}
        onReveal={() => {
          if (activeTab.path) void api.shell.showItemInFolder(activeTab.path);
        }}
      />

      {viewMode === 'rich' && editorInstance ? (
        <SelectionToolbar editor={editorInstance} onAction={(action) => void runAction(action)} />
      ) : null}

      {dropActive ? (
        <div className="drop-overlay">
          <div className="drop-card">
            <div className="drop-card-icon">
              <Upload size={26} strokeWidth={1.7} />
            </div>
            <strong>松开以打开</strong>
            <span>Markdown 文档、Typora 主题 CSS 或图片</span>
          </div>
        </div>
      ) : null}

      {exporting ? (
        <div className="busy-pill" role="status">
          <LoaderCircle size={15} className="spin" />
          {exporting === 'pdf' ? '正在生成 PDF…' : '正在准备 HTML…'}
        </div>
      ) : null}

      {toast ? (
        <div className={`toast toast-${toast.tone}`} key={toast.id} role="status">
          {toast.tone === 'success' ? <CircleCheck size={16} strokeWidth={2} /> : toast.tone === 'error' ? <CircleAlert size={16} strokeWidth={2} /> : <Info size={16} strokeWidth={2} />}
          <span>{toast.message}</span>
          <button type="button" className="toast-close" aria-label="关闭提示" onClick={() => setToast(null)}>
            <X size={13} strokeWidth={2} />
          </button>
        </div>
      ) : null}

      {themeCenterOpen ? (
        <ThemeCenter
          themes={themes}
          activeThemeId={settings.themeId}
          appInfo={appInfo}
          candidates={typoraCandidates}
          onSelect={selectTheme}
          onImportFiles={importThemeFiles}
          onImportPaths={importThemePaths}
          onImportTypora={importTyporaTheme}
          onRemoveTheme={removeTheme}
          onRefreshCandidates={refreshCandidates}
          onClose={() => setThemeCenterOpen(false)}
        />
      ) : null}

      {shortcutsOpen ? <ShortcutsModal onClose={() => setShortcutsOpen(false)} /> : null}

      {settingsOpen ? (
        <SettingsModal
          settings={settings}
          appInfo={appInfo}
          onChange={commitSettings}
          onOpenThemeCenter={() => setThemeCenterOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

      {aboutOpen ? (
        <AboutModal
          appInfo={appInfo}
          themeCount={themes.length}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onClose={() => setAboutOpen(false)}
        />
      ) : null}

      {quickOpenOpen ? (
        <QuickOpen
          items={quickOpenItems}
          onOpen={(filePath) => {
            setQuickOpenOpen(false);
            void openPaths([filePath]);
          }}
          onClose={() => setQuickOpenOpen(false)}
        />
      ) : null}

      {linkDialog ? (
        <LinkDialog
          mode={linkDialog.mode}
          initialText={linkDialog.text}
          initialHref={linkDialog.href}
          onApply={applyLinkDialog}
          onRemove={linkDialog.mode === 'edit' ? removeLink : undefined}
          onClose={() => setLinkDialog(null)}
        />
      ) : null}

      {imageDialog ? (
        <ImageDialog
          initialHref={imageDialog.href}
          initialAlt={imageDialog.alt}
          onApply={applyImageDialog}
          onClose={() => setImageDialog(null)}
        />
      ) : null}

      {mathDialog ? (
        <MathDialog
          latex={mathDialog.latex}
          display={mathDialog.display}
          onApply={applyMathDialog}
          onRemove={removeMathDialog}
          onClose={() => setMathDialog(null)}
        />
      ) : null}

      {frontMatterDialog ? (
        <FrontMatterDialog
          value={frontMatterDialog.value}
          onApply={applyFrontMatter}
          onRemove={removeFrontMatter}
          onClose={() => setFrontMatterDialog(null)}
        />
      ) : null}
    </div>
  );
}

function pathOrNameExtension(value: string): boolean {
  return /\.[a-zA-Z0-9]+$/.test(value);
}

function isMarkdownFileName(value: string): boolean {
  return /\.(md|markdown|mdown|mkd|mdwn|mdtxt|mdtext|txt)$/i.test(value);
}

function isImageFileName(value: string): boolean {
  return /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif|apng)$/i.test(value);
}
