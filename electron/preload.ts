import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  AppInfo,
  ConfirmOptions,
  DocFile,
  EditAction,
  LineEnding,
  MojianApi,
  OpenDialogResult,
  SaveAsResult,
  SaveFilePayload,
  StoreData,
  TextEncoding,
  ThemeImportResult,
  ThemeInfo,
  TreeNode,
  TyporaCandidate,
} from '../shared/types';

function subscribe<T extends unknown[]>(channel: string, callback: (...args: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, ...args: unknown[]) => callback(...(args as T));
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api: MojianApi = {
  app: {
    getInfo: () => ipcRenderer.invoke('app:getInfo') as Promise<AppInfo>,
    consumeOpenFiles: () => ipcRenderer.invoke('app:consumeOpenFiles') as Promise<string[]>,
    onOpenFiles: (callback) => subscribe<[string[]]>('app:open-files', callback),
    onRequestClose: (callback) => subscribe<[]>('app:request-close', () => callback()),
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize') as Promise<void>,
    toggleMaximize: () => ipcRenderer.invoke('window:toggleMaximize') as Promise<boolean>,
    isMaximized: () => ipcRenderer.invoke('window:isMaximized') as Promise<boolean>,
    requestClose: () => ipcRenderer.invoke('window:requestClose') as Promise<void>,
    forceClose: () => ipcRenderer.invoke('window:forceClose') as Promise<void>,
    newWindow: () => ipcRenderer.invoke('window:newWindow') as Promise<void>,
    toggleFullScreen: () => ipcRenderer.invoke('window:toggleFullScreen') as Promise<boolean>,
    setZoom: (factor) => ipcRenderer.invoke('window:setZoom', factor) as Promise<void>,
    onMaximizedChange: (callback) => subscribe<[boolean]>('window:maximized', callback),
  },
  store: {
    get: () => ipcRenderer.invoke('store:get') as Promise<StoreData>,
    set: (data: StoreData) => ipcRenderer.invoke('store:set', data) as Promise<void>,
  },
  docs: {
    openDialog: () => ipcRenderer.invoke('docs:openDialog') as Promise<OpenDialogResult>,
    readFile: (filePath: string) => ipcRenderer.invoke('docs:readFile', filePath) as Promise<DocFile>,
    saveFile: (payload: SaveFilePayload) => ipcRenderer.invoke('docs:saveFile', payload) as Promise<DocFile>,
    saveAs: (options: { defaultPath?: string; content: string; encoding: TextEncoding; eol: LineEnding }) =>
      ipcRenderer.invoke('docs:saveAs', options) as Promise<SaveAsResult>,
    pickFolder: () => ipcRenderer.invoke('docs:pickFolder') as Promise<string | null>,
    listTree: (dir: string) => ipcRenderer.invoke('docs:listTree', dir) as Promise<TreeNode[]>,
    pickImage: () => ipcRenderer.invoke('docs:pickImage') as Promise<string | null>,
    importImage: (options: { sourcePath: string; docPath: string }) => ipcRenderer.invoke('docs:importImage', options) as Promise<string>,
    importImageBuffer: (options: { data: ArrayBuffer | Uint8Array; mimeType: string; docPath: string }) =>
      ipcRenderer.invoke('docs:importImageBuffer', options) as Promise<string>,
    toDataUrl: (options: { src: string; docPath: string | null }) => ipcRenderer.invoke('docs:toDataUrl', options) as Promise<string | null>,
    registerDocBase: (token: string, dir: string | null) => ipcRenderer.invoke('docs:registerDocBase', token, dir) as Promise<void>,
    getPathForFile: (file: File) => {
      try {
        return webUtils.getPathForFile(file);
      } catch {
        return '';
      }
    },
  },
  themes: {
    list: () => ipcRenderer.invoke('themes:list') as Promise<ThemeInfo[]>,
    importFromDialog: () => ipcRenderer.invoke('themes:importDialog') as Promise<ThemeImportResult>,
    importPaths: (paths: string[]) => ipcRenderer.invoke('themes:importPaths', paths) as Promise<ThemeImportResult>,
    scanTypora: () => ipcRenderer.invoke('themes:scanTypora') as Promise<TyporaCandidate[]>,
    importTypora: (cssPaths: string[]) => ipcRenderer.invoke('themes:importTypora', cssPaths) as Promise<ThemeImportResult>,
    remove: (id: string) => ipcRenderer.invoke('themes:remove', id) as Promise<boolean>,
    exportCss: (id: string) => ipcRenderer.invoke('themes:exportCss', id) as Promise<string>,
  },
  dialog: {
    confirm: (options: ConfirmOptions) => ipcRenderer.invoke('dialog:confirm', options) as Promise<number>,
    alert: (options: { title?: string; message: string; detail?: string; type?: 'info' | 'error' | 'warning' }) =>
      ipcRenderer.invoke('dialog:alert', options) as Promise<void>,
  },
  export: {
    html: (options: { html: string; defaultPath: string }) =>
      ipcRenderer.invoke('export:html', options) as Promise<{ canceled: boolean; path?: string }>,
    pdf: (options: { html: string; defaultPath: string }) =>
      ipcRenderer.invoke('export:pdf', options) as Promise<{ canceled: boolean; path?: string }>,
  },
  edit: {
    perform: (action: EditAction) => ipcRenderer.invoke('edit:perform', action) as Promise<void>,
  },
  clipboard: {
    writeText: (text: string) => ipcRenderer.invoke('clipboard:writeText', text) as Promise<void>,
    readText: () => ipcRenderer.invoke('clipboard:readText') as Promise<string>,
  },
  shell: {
    openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url) as Promise<void>,
    showItemInFolder: (filePath: string) => ipcRenderer.invoke('shell:showItemInFolder', filePath) as Promise<void>,
  },
};

contextBridge.exposeInMainWorld('mojian', api);
