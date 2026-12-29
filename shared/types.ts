export type LineEnding = 'lf' | 'crlf';
export type TextEncoding = 'utf-8' | 'utf-8-bom';

export interface DocFile {
  path: string;
  name: string;
  dir: string;
  content: string;
  encoding: TextEncoding;
  eol: LineEnding;
  mtimeMs: number;
}

export interface SaveFilePayload {
  path: string;
  content: string;
  encoding: TextEncoding;
  eol: LineEnding;
}

export interface OpenDialogResult {
  canceled: boolean;
  files: DocFile[];
}

export interface SaveAsResult {
  canceled: boolean;
  file?: DocFile;
}

export interface TreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: TreeNode[];
}

export interface ThemeInfo {
  id: string;
  name: string;
  description: string;
  css: string;
  builtIn: boolean;
  dark: boolean;
  accent: string;
  bg: string;
  sourceLabel: string;
  importedAt?: number;
}

export interface TyporaCandidate {
  name: string;
  cssPath: string;
  imported: boolean;
  bytes: number;
}

export interface ThemeImportResult {
  imported: ThemeInfo[];
  errors: string[];
}

export interface AppSettings {
  themeId: string;
  zoom: number;
  autoSave: boolean;
  sidebarOpen: boolean;
  sidebarPanel: 'outline' | 'files';
  focusMode: boolean;
  typewriterMode: boolean;
  lastFolder: string | null;
  welcomeSeen: boolean;
}

export interface SessionTab {
  path: string | null;
  title: string;
  content: string;
  savedContent?: string;
  dirty: boolean;
  encoding: TextEncoding;
  eol: LineEnding;
}

export interface SessionData {
  tabs: SessionTab[];
  activeIndex: number;
}

export interface RecentEntry {
  path: string;
  name: string;
  openedAt: number;
}

export interface StoreData {
  settings: AppSettings;
  recent: RecentEntry[];
  session: SessionData;
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  detail?: string;
  buttons: string[];
  defaultId?: number;
  cancelId?: number;
  type?: 'none' | 'info' | 'error' | 'question' | 'warning';
}

export interface AppInfo {
  version: string;
  platform: string;
  typoraThemeDir: string;
  typoraThemeDirExists: boolean;
  documentsDir: string;
  userDataDir: string;
}

export type EditAction = 'cut' | 'copy' | 'paste' | 'selectAll' | 'undo' | 'redo';

export interface MojianApi {
  app: {
    getInfo(): Promise<AppInfo>;
    consumeOpenFiles(): Promise<string[]>;
    onOpenFiles(callback: (paths: string[]) => void): () => void;
    onRequestClose(callback: () => void): () => void;
  };
  window: {
    minimize(): Promise<void>;
    toggleMaximize(): Promise<boolean>;
    isMaximized(): Promise<boolean>;
    requestClose(): Promise<void>;
    forceClose(): Promise<void>;
    newWindow(): Promise<void>;
    toggleFullScreen(): Promise<boolean>;
    setZoom(factor: number): Promise<void>;
    onMaximizedChange(callback: (maximized: boolean) => void): () => void;
  };
  store: {
    get(): Promise<StoreData>;
    set(data: StoreData): Promise<void>;
  };
  docs: {
    openDialog(): Promise<OpenDialogResult>;
    readFile(path: string): Promise<DocFile>;
    saveFile(payload: SaveFilePayload): Promise<DocFile>;
    saveAs(options: {
      defaultPath?: string;
      content: string;
      encoding: TextEncoding;
      eol: LineEnding;
    }): Promise<SaveAsResult>;
    pickFolder(): Promise<string | null>;
    listTree(dir: string): Promise<TreeNode[]>;
    pickImage(): Promise<string | null>;
    importImage(options: { sourcePath: string; docPath: string }): Promise<string>;
    importImageBuffer(options: { data: ArrayBuffer | Uint8Array; mimeType: string; docPath: string }): Promise<string>;
    toDataUrl(options: { src: string; docPath: string | null }): Promise<string | null>;
    registerDocBase(token: string, dir: string | null): Promise<void>;
    getPathForFile(file: File): string;
  };
  themes: {
    list(): Promise<ThemeInfo[]>;
    importFromDialog(): Promise<ThemeImportResult>;
    importPaths(paths: string[]): Promise<ThemeImportResult>;
    scanTypora(): Promise<TyporaCandidate[]>;
    importTypora(cssPaths: string[]): Promise<ThemeImportResult>;
    remove(id: string): Promise<boolean>;
    exportCss(id: string): Promise<string>;
  };
  dialog: {
    confirm(options: ConfirmOptions): Promise<number>;
    alert(options: { title?: string; message: string; detail?: string; type?: 'info' | 'error' | 'warning' }): Promise<void>;
  };
  export: {
    html(options: { html: string; defaultPath: string }): Promise<{ canceled: boolean; path?: string }>;
    pdf(options: { html: string; defaultPath: string }): Promise<{ canceled: boolean; path?: string }>;
  };
  edit: {
    perform(action: EditAction): Promise<void>;
  };
  clipboard: {
    writeText(text: string): Promise<void>;
    readText(): Promise<string>;
  };
  shell: {
    openExternal(url: string): Promise<void>;
    showItemInFolder(path: string): Promise<void>;
  };
}
