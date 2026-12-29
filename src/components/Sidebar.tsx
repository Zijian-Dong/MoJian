import { ChevronRight, Clock3, FileText, Folder, FolderOpen, FolderSearch, ListTree, RefreshCw } from 'lucide-react';
import type { RecentEntry, TreeNode } from '../../shared/types';
import { baseName, formatRelativeTime } from '../lib/utils';

export interface OutlineEntry {
  level: number;
  text: string;
  pos: number;
}

interface SidebarProps {
  panel: 'outline' | 'files';
  onPanelChange: (panel: 'outline' | 'files') => void;
  outline: OutlineEntry[];
  activeHeadingPos: number | null;
  onOutlineClick: (entry: OutlineEntry, index: number) => void;
  folderPath: string | null;
  tree: TreeNode[];
  activePath: string | null;
  expandedFolders: Set<string>;
  onToggleFolder: (folderPath: string) => void;
  onOpenFile: (filePath: string) => void;
  onOpenFolder: () => void;
  onRefreshFolder: () => void;
  recent: RecentEntry[];
  onOpenRecent: (filePath: string) => void;
}

interface TreeItemProps {
  node: TreeNode;
  depth: number;
  expandedFolders: Set<string>;
  activePath: string | null;
  onToggleFolder: (folderPath: string) => void;
  onOpenFile: (filePath: string) => void;
}

function TreeItem({ node, depth, expandedFolders, activePath, onToggleFolder, onOpenFile }: TreeItemProps) {
  if (node.type === 'folder') {
    const expanded = expandedFolders.has(node.path);
    return (
      <div className="tree-node">
        <button
          type="button"
          className="tree-row tree-folder"
          style={{ paddingLeft: 10 + depth * 14 }}
          onClick={() => onToggleFolder(node.path)}
          title={node.path}
        >
          <ChevronRight size={13} className={`tree-chevron${expanded ? ' is-expanded' : ''}`} strokeWidth={2} />
          {expanded ? <FolderOpen size={15} className="tree-folder-icon" strokeWidth={1.8} /> : <Folder size={15} className="tree-folder-icon" strokeWidth={1.8} />}
          <span className="tree-label">{node.name}</span>
        </button>
        {expanded ? (
          <div className="tree-children">
            {node.children && node.children.length > 0 ? (
              node.children.map((child) => (
                <TreeItem
                  key={child.path}
                  node={child}
                  depth={depth + 1}
                  expandedFolders={expandedFolders}
                  activePath={activePath}
                  onToggleFolder={onToggleFolder}
                  onOpenFile={onOpenFile}
                />
              ))
            ) : (
              <div className="tree-empty-folder" style={{ paddingLeft: 28 + depth * 14 }}>
                没有 Markdown 文档
              </div>
            )}
          </div>
        ) : null}
      </div>
    );
  }
  const active = activePath !== null && activePath.toLowerCase() === node.path.toLowerCase();
  return (
    <button
      type="button"
      className={`tree-row tree-file${active ? ' is-active' : ''}`}
      style={{ paddingLeft: 26 + depth * 14 }}
      title={node.path}
      onClick={() => onOpenFile(node.path)}
    >
      <FileText size={14} className="tree-file-icon" strokeWidth={1.8} />
      <span className="tree-label">{node.name}</span>
    </button>
  );
}

export function Sidebar({
  panel,
  onPanelChange,
  outline,
  activeHeadingPos,
  onOutlineClick,
  folderPath,
  tree,
  activePath,
  expandedFolders,
  onToggleFolder,
  onOpenFile,
  onOpenFolder,
  onRefreshFolder,
  recent,
  onOpenRecent,
}: SidebarProps) {
  const minLevel = outline.length ? Math.min(...outline.map((entry) => entry.level)) : 1;

  return (
    <aside className="sidebar" aria-label="导航侧边栏">
      <div className="sidebar-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={panel === 'outline'}
          className={`sidebar-tab${panel === 'outline' ? ' is-active' : ''}`}
          onClick={() => onPanelChange('outline')}
        >
          <ListTree size={15} strokeWidth={1.9} />
          <span>大纲</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={panel === 'files'}
          className={`sidebar-tab${panel === 'files' ? ' is-active' : ''}`}
          onClick={() => onPanelChange('files')}
        >
          <FolderOpen size={15} strokeWidth={1.9} />
          <span>文件</span>
        </button>
      </div>

      {panel === 'outline' ? (
        <div className="sidebar-body outline-panel">
          {outline.length === 0 ? (
            <div className="sidebar-empty">
              <div className="sidebar-empty-icon">
                <ListTree size={24} strokeWidth={1.5} />
              </div>
              <div className="sidebar-empty-title">还没有标题</div>
              <div className="sidebar-empty-text">用 Ctrl+1…6 创建标题，大纲会在这里自动生成。</div>
            </div>
          ) : (
            <nav className="outline-list" aria-label="文档大纲">
              {outline.map((entry, index) => {
                const active = activeHeadingPos !== null && entry.pos === activeHeadingPos;
                const indent = Math.max(0, entry.level - Math.min(minLevel, 2));
                return (
                  <button
                    type="button"
                    key={`${entry.pos}-${index}`}
                    className={`outline-item outline-level-${entry.level}${active ? ' is-active' : ''}`}
                    style={{ paddingLeft: 16 + indent * 14 }}
                    title={entry.text}
                    onClick={() => onOutlineClick(entry, index)}
                  >
                    <span className="outline-marker" />
                    <span className="outline-text">{entry.text}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      ) : (
        <div className="sidebar-body files-panel">
          {folderPath ? (
            <>
              <div className="folder-header">
                <div className="folder-info" title={folderPath}>
                  <FolderOpen size={15} strokeWidth={1.8} />
                  <span className="folder-name">{baseName(folderPath)}</span>
                </div>
                <div className="folder-actions">
                  <button type="button" className="mini-icon-button" title="刷新文件列表" aria-label="刷新文件列表" onClick={onRefreshFolder}>
                    <RefreshCw size={14} strokeWidth={1.9} />
                  </button>
                  <button type="button" className="mini-icon-button" title="打开其它文件夹" aria-label="打开其它文件夹" onClick={onOpenFolder}>
                    <FolderSearch size={14} strokeWidth={1.9} />
                  </button>
                </div>
              </div>
              <div className="tree-list" role="tree">
                {tree.length === 0 ? (
                  <div className="sidebar-empty sidebar-empty-compact">
                    <div className="sidebar-empty-title">这个文件夹里没有 Markdown 文档</div>
                    <div className="sidebar-empty-text">支持 .md、.markdown、.txt 等文本格式。</div>
                  </div>
                ) : (
                  tree.map((node) => (
                    <TreeItem
                      key={node.path}
                      node={node}
                      depth={0}
                      expandedFolders={expandedFolders}
                      activePath={activePath}
                      onToggleFolder={onToggleFolder}
                      onOpenFile={onOpenFile}
                    />
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="files-no-folder">
              <div className="sidebar-empty">
                <div className="sidebar-empty-icon">
                  <FolderSearch size={25} strokeWidth={1.5} />
                </div>
                <div className="sidebar-empty-title">打开一个文件夹</div>
                <div className="sidebar-empty-text">在左侧浏览并快速切换同一目录下的 Markdown 文档。</div>
                <button type="button" className="primary-soft-button" onClick={onOpenFolder}>
                  <FolderOpen size={15} strokeWidth={1.9} />
                  选择文件夹
                </button>
              </div>
              {recent.length > 0 ? (
                <div className="recent-block">
                  <div className="recent-heading">最近打开</div>
                  {recent.slice(0, 6).map((entry) => (
                    <button type="button" key={entry.path} className="recent-item" title={entry.path} onClick={() => onOpenRecent(entry.path)}>
                      <span className="recent-icon">
                        <Clock3 size={14} strokeWidth={1.8} />
                      </span>
                      <span className="recent-text">
                        <span className="recent-name">{entry.name}</span>
                        <span className="recent-meta">{formatRelativeTime(entry.openedAt)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
