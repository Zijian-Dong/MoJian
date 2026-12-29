import { Code2, Eye, FileText, PanelLeft, Palette, Plus, X } from 'lucide-react';
import type { ThemeInfo } from '../../shared/types';

export interface TabView {
  id: string;
  title: string;
  dirty: boolean;
  path: string | null;
}

interface TabsBarProps {
  tabs: TabView[];
  activeId: string;
  sidebarOpen: boolean;
  theme: ThemeInfo | null;
  viewMode: 'rich' | 'source';
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
  onToggleSidebar: () => void;
  onOpenThemeCenter: () => void;
  onViewModeChange: (mode: 'rich' | 'source') => void;
}

export function TabsBar({
  tabs,
  activeId,
  sidebarOpen,
  theme,
  viewMode,
  onSelect,
  onClose,
  onNew,
  onToggleSidebar,
  onOpenThemeCenter,
  onViewModeChange,
}: TabsBarProps) {
  return (
    <div className="tabs-bar">
      <button
        type="button"
        className={`chrome-icon-button sidebar-toggle${sidebarOpen ? ' is-active' : ''}`}
        title={`${sidebarOpen ? '隐藏' : '显示'}侧边栏  Ctrl+Shift+L`}
        aria-label="切换侧边栏"
        onClick={onToggleSidebar}
      >
        <PanelLeft size={17} strokeWidth={1.8} />
      </button>

      <div className="tabs-viewport" role="tablist" aria-label="打开的文档">
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              className={`doc-tab${active ? ' is-active' : ''}${tab.dirty ? ' is-dirty' : ''}`}
              title={tab.path ?? tab.title}
              onClick={() => onSelect(tab.id)}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                  onClose(tab.id);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') onSelect(tab.id);
              }}
            >
              <FileText size={14} className="doc-tab-icon" strokeWidth={1.8} />
              <span className="doc-tab-title">{tab.title}</span>
              <button
                type="button"
                className="doc-tab-close"
                aria-label={`关闭 ${tab.title}`}
                title="关闭标签  Ctrl+W"
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onClose(tab.id);
                }}
              >
                <span className="doc-tab-dirty-dot" />
                <X size={13} strokeWidth={2} className="doc-tab-close-icon" />
              </button>
            </div>
          );
        })}
        <button type="button" className="new-tab-button" title="新建  Ctrl+N" aria-label="新建标签" onClick={onNew}>
          <Plus size={16} strokeWidth={1.9} />
        </button>
      </div>

      <div className="tabs-actions">
        <button type="button" className="theme-pill" title="打开主题中心" onClick={onOpenThemeCenter}>
          <span className="theme-pill-dot" style={{ background: theme?.accent ?? '#a54b2a' }} />
          <span className="theme-pill-name">{theme?.name ?? '主题'}</span>
          <Palette size={13} strokeWidth={1.8} />
        </button>
        <div className="mode-switch" role="group" aria-label="编辑模式">
          <button
            type="button"
            className={`mode-switch-button${viewMode === 'rich' ? ' is-active' : ''}`}
            title="图文模式  Ctrl+/"
            onClick={() => onViewModeChange('rich')}
          >
            <Eye size={14} strokeWidth={1.9} />
            <span>图文</span>
          </button>
          <button
            type="button"
            className={`mode-switch-button${viewMode === 'source' ? ' is-active' : ''}`}
            title="源代码模式  Ctrl+/"
            onClick={() => onViewModeChange('source')}
          >
            <Code2 size={14} strokeWidth={1.9} />
            <span>源码</span>
          </button>
        </div>
      </div>
    </div>
  );
}
