import { FolderOpen, Scan, AlignCenterVertical } from 'lucide-react';
import type { TextStats } from '../lib/utils';

interface StatusBarProps {
  path: string | null;
  dirty: boolean;
  stats: TextStats;
  viewMode: 'rich' | 'source';
  focusMode: boolean;
  typewriterMode: boolean;
  onReveal: () => void;
}

export function StatusBar({ path, dirty, stats, viewMode, focusMode, typewriterMode, onReveal }: StatusBarProps) {
  return (
    <footer className="statusbar">
      <div className="status-left">
        {path ? (
          <button type="button" className="status-path" title={`${path}\n点击在资源管理器中显示`} onClick={onReveal}>
            <FolderOpen size={13} strokeWidth={1.8} />
            <span className="status-path-text">{path}</span>
          </button>
        ) : (
          <span className="status-path status-path-unsaved">尚未保存到磁盘</span>
        )}
        <span className={`status-save-state${dirty ? ' is-dirty' : ''}`}>
          <span className="status-save-dot" />
          {dirty ? '有未保存的更改' : '已保存'}
        </span>
      </div>
      <div className="status-right">
        {focusMode ? (
          <span className="status-chip">
            <Scan size={12} strokeWidth={2} />
            专注
          </span>
        ) : null}
        {typewriterMode ? (
          <span className="status-chip">
            <AlignCenterVertical size={12} strokeWidth={2} />
            打字机
          </span>
        ) : null}
        <span className="status-mode-tag">{viewMode === 'source' ? '源码模式' : '图文模式'}</span>
        <span className="status-divider" />
        <span className="status-stat" title="按中文单字和西文单词统计">
          {stats.words.toLocaleString('zh-CN')} 字
        </span>
        <span className="status-stat" title="不含空白字符">
          {stats.characters.toLocaleString('zh-CN')} 字符
        </span>
        <span className="status-stat status-stat-muted">约 {stats.minutes} 分钟读完</span>
      </div>
    </footer>
  );
}
