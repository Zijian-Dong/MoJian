import { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import {
  Clock3,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Info,
  Keyboard,
  Link2,
  LoaderCircle,
  Palette,
  Search,
  Settings,
  Sigma,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppInfo, AppSettings, RecentEntry } from '../../shared/types';
import { baseName, clamp, dirName } from '../lib/utils';
import { BrandMark } from './TitleBar';
import { Modal } from './Modal';

/* -------------------------------------------------------------------------- */
/*                                  Link dialog                               */
/* -------------------------------------------------------------------------- */

interface LinkDialogProps {
  mode: 'create' | 'edit';
  initialText: string;
  initialHref: string;
  onApply: (text: string, href: string) => string | null | Promise<string | null>;
  onRemove?: () => void;
  onClose: () => void;
}

export function LinkDialog({ mode, initialText, initialHref, onApply, onRemove, onClose }: LinkDialogProps) {
  const [text, setText] = useState(initialText);
  const [href, setHref] = useState(initialHref);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hrefRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    hrefRef.current?.focus();
    hrefRef.current?.select();
  }, []);

  const submit = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const result = await onApply(text, href);
      if (result) setError(result);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : String(submitError));
    } finally {
      setBusy(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <Modal
      title={mode === 'edit' ? '编辑超链接' : '插入超链接'}
      subtitle="Ctrl + 点击编辑区中的链接即可直接打开。"
      icon={<Link2 size={19} strokeWidth={1.9} />}
      onClose={onClose}
      className="form-modal link-modal"
    >
      <div className="form-grid" onKeyDown={handleKeyDown}>
        <label className="form-field">
          <span className="form-label">显示文本</span>
          <input
            className="text-input"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="例如：墨笺官网"
            spellCheck={false}
          />
        </label>
        <label className="form-field">
          <span className="form-label">链接地址</span>
          <input
            ref={hrefRef}
            className="text-input"
            value={href}
            onChange={(event) => {
              setHref(event.target.value);
              setError(null);
            }}
            placeholder="https://example.com"
            spellCheck={false}
          />
        </label>
        {error ? <div className="form-error">{error}</div> : null}
        <div className="form-hint">支持网页地址、mailto 邮箱、文档内锚点和相对路径。省略协议时会自动补全 https://。</div>
      </div>
      <div className="modal-actions">
        {mode === 'edit' && onRemove ? (
          <button type="button" className="danger-ghost-button" onClick={onRemove} disabled={busy}>
            <Trash2 size={14} strokeWidth={1.9} />
            移除链接
          </button>
        ) : null}
        <div className="modal-actions-spacer" />
        <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
          取消
        </button>
        <button type="button" className="primary-button" onClick={() => void submit()} disabled={busy}>
          {busy ? <LoaderCircle size={14} className="spin" /> : null}
          {mode === 'edit' ? '保存修改' : '插入链接'}
        </button>
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  Image dialog                              */
/* -------------------------------------------------------------------------- */

interface ImageDialogProps {
  initialHref: string;
  initialAlt: string;
  onApply: (href: string, alt: string) => string | null | Promise<string | null>;
  onClose: () => void;
}

export function ImageDialog({ initialHref, initialAlt, onApply, onClose }: ImageDialogProps) {
  const [href, setHref] = useState(initialHref);
  const [alt, setAlt] = useState(initialAlt);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const chooseLocalImage = async () => {
    const picked = await window.mojian.docs.pickImage();
    if (picked) {
      setHref(picked);
      setError(null);
      if (!alt.trim()) setAlt(baseName(picked).replace(/\.[^.]+$/, ''));
    }
  };

  const submit = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const result = await onApply(href, alt);
      if (result) setError(result);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : String(submitError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="插入图片"
      subtitle="可以填写网络图片地址，也可以选择本地图片。"
      icon={<ImageIcon size={19} strokeWidth={1.9} />}
      onClose={onClose}
      className="form-modal image-modal"
    >
      <div
        className="form-grid"
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            void submit();
          }
        }}
      >
        <label className="form-field">
          <span className="form-label">图片地址或本地路径</span>
          <div className="input-with-button">
            <input
              ref={inputRef}
              className="text-input"
              value={href}
              onChange={(event) => {
                setHref(event.target.value);
                setError(null);
              }}
              placeholder="https://… 或 C:\Pictures\photo.png"
              spellCheck={false}
            />
            <button type="button" className="secondary-button compact-button" onClick={() => void chooseLocalImage()}>
              <Upload size={14} strokeWidth={1.9} />
              选择本地图片
            </button>
          </div>
        </label>
        <label className="form-field">
          <span className="form-label">替代文字</span>
          <input
            className="text-input"
            value={alt}
            onChange={(event) => setAlt(event.target.value)}
            placeholder="简单描述图片内容（可选）"
          />
        </label>
        {href && /^(https?:|data:)/i.test(href.trim()) ? (
          <div className="image-preview-strip">
            <img src={href.trim()} alt={alt || '图片预览'} />
            <span>图片预览</span>
          </div>
        ) : null}
        {error ? <div className="form-error">{error}</div> : null}
        <div className="form-hint">本地图片会复制到当前文档旁的 assets 文件夹，并以相对路径插入。尚未保存的文档会先询问保存位置。</div>
      </div>
      <div className="modal-actions">
        <div className="modal-actions-spacer" />
        <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
          取消
        </button>
        <button type="button" className="primary-button" onClick={() => void submit()} disabled={busy}>
          {busy ? <LoaderCircle size={14} className="spin" /> : null}
          插入图片
        </button>
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  Math dialog                               */
/* -------------------------------------------------------------------------- */

interface MathDialogProps {
  latex: string;
  display: boolean;
  onApply: (latex: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function MathDialog({ latex: initialLatex, display, onApply, onRemove, onClose }: MathDialogProps) {
  const [latex, setLatex] = useState(initialLatex || (display ? '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}' : 'E = mc^2'));
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const preview = useMemo(() => {
    try {
      return {
        html: katex.renderToString(latex.trim() || '\\text{（空公式）}', { displayMode: display, throwOnError: true, strict: 'ignore' }),
        error: null as string | null,
      };
    } catch (renderError) {
      return { html: '', error: renderError instanceof Error ? renderError.message.replace(/^KaTeX parse error:\s*/i, '') : '公式语法有误' };
    }
  }, [latex, display]);

  useEffect(() => {
    textareaRef.current?.focus();
    textareaRef.current?.select();
  }, []);

  return (
    <Modal
      title={display ? '数学公式块' : '行内公式'}
      subtitle="使用 KaTeX 语法。按 Ctrl + Enter 快速应用。"
      icon={<Sigma size={19} strokeWidth={1.9} />}
      onClose={onClose}
      className="math-modal"
    >
      <div className="math-dialog-grid">
        <div className="math-dialog-editor">
          <span className="form-label">LaTeX 源码</span>
          <textarea
            ref={textareaRef}
            className="math-textarea"
            value={latex}
            spellCheck={false}
            rows={display ? 6 : 4}
            onChange={(event) => setLatex(event.target.value)}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                event.preventDefault();
                onApply(latex.trim());
              }
            }}
          />
          <div className="form-hint">
            示例：<code>\frac&#123;a&#125;&#123;b&#125;</code>、<code>\sqrt&#123;x&#125;</code>、<code>\int_0^1 x^2 dx</code>
          </div>
        </div>
        <div className="math-dialog-preview-wrap">
          <span className="form-label">实时预览</span>
          <div className={`math-dialog-preview${preview.error ? ' has-error' : ''}`}>
            {preview.error ? (
              <div className="math-dialog-error">
                <strong>暂时无法渲染</strong>
                <span>{preview.error}</span>
              </div>
            ) : (
              <div dangerouslySetInnerHTML={{ __html: preview.html }} />
            )}
          </div>
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" className="danger-ghost-button" onClick={onRemove}>
          <Trash2 size={14} strokeWidth={1.9} />
          删除公式
        </button>
        <div className="modal-actions-spacer" />
        <button type="button" className="secondary-button" onClick={onClose}>
          取消
        </button>
        <button type="button" className="primary-button" onClick={() => onApply(latex.trim())}>
          应用公式
        </button>
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/*                             Front matter dialog                            */
/* -------------------------------------------------------------------------- */

interface FrontMatterDialogProps {
  value: string;
  onApply: (value: string) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function FrontMatterDialog({ value: initialValue, onApply, onRemove, onClose }: FrontMatterDialogProps) {
  const [value, setValue] = useState(initialValue);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const normalized = value.replace(/\r\n/g, '\n').trim();
  const valid = /^---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*$/.test(normalized);

  return (
    <Modal
      title="文档属性"
      subtitle="YAML Front Matter 会原样保存在 Markdown 文件开头，可用于静态站点生成器。"
      icon={<FileCode2 size={19} strokeWidth={1.9} />}
      onClose={onClose}
      className="form-modal frontmatter-modal"
    >
      <div className="frontmatter-editor-wrap">
        <textarea
          ref={textareaRef}
          className="math-textarea frontmatter-textarea"
          value={value}
          spellCheck={false}
          rows={10}
          onChange={(event) => setValue(event.target.value)}
        />
        <div className={`form-hint${valid ? '' : ' form-hint-warning'}`}>
          {valid ? '格式正确：内容以 --- 开始，并以 --- 结束。' : '内容需要以独立一行的 --- 开始，并以独立一行的 --- 或 ... 结束。'}
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" className="danger-ghost-button" onClick={onRemove}>
          <Trash2 size={14} strokeWidth={1.9} />
          删除属性
        </button>
        <div className="modal-actions-spacer" />
        <button type="button" className="secondary-button" onClick={onClose}>
          取消
        </button>
        <button type="button" className="primary-button" disabled={!valid} onClick={() => onApply(normalized)}>
          应用属性
        </button>
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  Quick open                                */
/* -------------------------------------------------------------------------- */

export interface QuickOpenItem {
  path: string;
  name: string;
  dir: string;
  recent: boolean;
}

interface QuickOpenProps {
  items: QuickOpenItem[];
  onOpen: (path: string) => void;
  onClose: () => void;
}

export function QuickOpen({ items, onOpen, onClose }: QuickOpenProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const keywords = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (keywords.length === 0) return items.slice(0, 80);
    return items
      .filter((item) => {
        const haystack = `${item.name} ${item.dir}`.toLowerCase();
        return keywords.every((keyword) => haystack.includes(keyword));
      })
      .slice(0, 80);
  }, [items, query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    node?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  return (
    <Modal title="快速打开" subtitle="搜索最近打开的文件和当前文件夹中的 Markdown 文档。" icon={<Search size={19} strokeWidth={1.9} />} onClose={onClose} className="quick-open-modal">
      <div className="quick-open-search">
        <Search size={17} strokeWidth={1.9} />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="输入文件名或路径关键词…"
          spellCheck={false}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActiveIndex((index) => Math.min(filtered.length - 1, index + 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActiveIndex((index) => Math.max(0, index - 1));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              const item = filtered[activeIndex];
              if (item) onOpen(item.path);
            }
          }}
        />
        <span className="quick-open-hint">↑↓ 选择 · Enter 打开 · Esc 关闭</span>
      </div>
      <div className="quick-open-list" ref={listRef}>
        {filtered.length === 0 ? (
          <div className="quick-open-empty">
            <div className="sidebar-empty-icon">
              <FileText size={23} strokeWidth={1.5} />
            </div>
            <div className="sidebar-empty-title">{items.length === 0 ? '还没有可快速打开的文件' : '没有匹配的文档'}</div>
            <div className="sidebar-empty-text">{items.length === 0 ? '打开过文档或打开一个文件夹后，它们会出现在这里。' : '试试更短的关键词，或清空搜索框。'}</div>
          </div>
        ) : (
          filtered.map((item, index) => (
            <button
              type="button"
              key={item.path}
              data-index={index}
              className={`quick-open-item${index === activeIndex ? ' is-active' : ''}`}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => onOpen(item.path)}
            >
              <span className="quick-open-icon">
                <FileText size={16} strokeWidth={1.8} />
              </span>
              <span className="quick-open-text">
                <span className="quick-open-name">{item.name}</span>
                <span className="quick-open-dir">{item.dir}</span>
              </span>
              {item.recent ? (
                <span className="quick-open-badge">
                  <Clock3 size={11} strokeWidth={2} />
                  最近
                </span>
              ) : null}
            </button>
          ))
        )}
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/*                                   Settings                                 */
/* -------------------------------------------------------------------------- */

interface SettingsModalProps {
  settings: AppSettings;
  appInfo: AppInfo;
  onChange: (patch: Partial<AppSettings>) => void;
  onOpenThemeCenter: () => void;
  onOpenShortcuts: () => void;
  onClose: () => void;
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="settings-row">
      <span className="settings-row-text">
        <span className="settings-row-title">{title}</span>
        <span className="settings-row-description">{description}</span>
      </span>
      <input type="checkbox" className="switch-input" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-thumb" />
      </span>
    </label>
  );
}

export function SettingsModal({ settings, appInfo, onChange, onOpenThemeCenter, onOpenShortcuts, onClose }: SettingsModalProps) {
  return (
    <Modal title="偏好设置" subtitle="更改会立即生效并自动保存。" icon={<Settings size={19} strokeWidth={1.9} />} onClose={onClose} className="settings-modal">
      <div className="settings-layout">
        <section className="settings-section">
          <h3 className="settings-section-title">编辑</h3>
          <ToggleRow
            title="自动保存已命名的文档"
            description="停止输入约 1.5 秒后写入磁盘；未命名文档仍保存在会话中等待你手动保存。"
            checked={settings.autoSave}
            onChange={(checked) => onChange({ autoSave: checked })}
          />
          <div className="settings-row settings-row-static">
            <span className="settings-row-text">
              <span className="settings-row-title">界面缩放</span>
              <span className="settings-row-description">使用 Ctrl + Shift + = / - 也可以随时调整。</span>
            </span>
            <div className="zoom-control">
              <button type="button" className="zoom-button" aria-label="缩小" onClick={() => onChange({ zoom: clamp(Math.round((settings.zoom - 0.1) * 10) / 10, 0.6, 2) })}>
                −
              </button>
              <button type="button" className="zoom-value" title="重置为 100%" onClick={() => onChange({ zoom: 1 })}>
                {Math.round(settings.zoom * 100)}%
              </button>
              <button type="button" className="zoom-button" aria-label="放大" onClick={() => onChange({ zoom: clamp(Math.round((settings.zoom + 0.1) * 10) / 10, 0.6, 2) })}>
                +
              </button>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <h3 className="settings-section-title">视图</h3>
          <ToggleRow
            title="启动时显示侧边栏"
            description="侧边栏可用于浏览文档大纲和当前文件夹。"
            checked={settings.sidebarOpen}
            onChange={(checked) => onChange({ sidebarOpen: checked })}
          />
          <ToggleRow
            title="专注模式"
            description="弱化当前段落之外的内容，把注意力留给正在书写的句子。"
            checked={settings.focusMode}
            onChange={(checked) => onChange({ focusMode: checked })}
          />
          <ToggleRow
            title="打字机模式"
            description="输入时让光标所在行保持在编辑区中间附近。"
            checked={settings.typewriterMode}
            onChange={(checked) => onChange({ typewriterMode: checked })}
          />
        </section>

        <section className="settings-section">
          <h3 className="settings-section-title">外观与本地数据</h3>
          <button
            type="button"
            className="settings-link-row"
            onClick={() => {
              onClose();
              onOpenThemeCenter();
            }}
          >
            <span className="settings-link-icon">
              <Palette size={17} strokeWidth={1.9} />
            </span>
            <span className="settings-row-text">
              <span className="settings-row-title">打开主题中心</span>
              <span className="settings-row-description">切换内置主题，或导入 Typora CSS 主题。</span>
            </span>
            <span className="settings-link-arrow">→</span>
          </button>
          <button
            type="button"
            className="settings-link-row"
            onClick={() => {
              onClose();
              onOpenShortcuts();
            }}
          >
            <span className="settings-link-icon">
              <Keyboard size={17} strokeWidth={1.9} />
            </span>
            <span className="settings-row-text">
              <span className="settings-row-title">查看快捷键参考</span>
              <span className="settings-row-description">所有菜单命令的 Windows 快捷键一览。</span>
            </span>
            <span className="settings-link-arrow">→</span>
          </button>
          <div className="settings-path-card">
            <div>
              <span className="settings-path-label">Typora 主题目录</span>
              <code className="settings-path-value">{appInfo.typoraThemeDir}</code>
            </div>
            <div>
              <span className="settings-path-label">本地配置与恢复数据</span>
              <code className="settings-path-value">{appInfo.userDataDir}</code>
            </div>
          </div>
        </section>
      </div>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/*                                    About                                   */
/* -------------------------------------------------------------------------- */

interface AboutModalProps {
  appInfo: AppInfo;
  themeCount: number;
  onOpenShortcuts: () => void;
  onClose: () => void;
}

export function AboutModal({ appInfo, themeCount, onOpenShortcuts, onClose }: AboutModalProps) {
  return (
    <Modal title="关于墨笺" icon={<Info size={19} strokeWidth={1.9} />} onClose={onClose} className="about-modal">
      <div className="about-hero">
        <BrandMark size={68} />
        <div className="about-hero-text">
          <h3>墨笺</h3>
          <p>专注书写，安静排版。</p>
          <span className="about-version">版本 {appInfo.version} · Windows x64</span>
        </div>
      </div>
      <p className="about-description">
        一款为中文写作与 Markdown 爱好者打造的桌面编辑器。它沿用 Typora 的快捷键习惯与主题结构，让你在熟悉的方式里，继续写下去。
      </p>
      <div className="about-feature-grid">
        <div className="about-feature">
          <span className="about-feature-icon">
            <Keyboard size={17} strokeWidth={1.9} />
          </span>
          <strong>Typora 快捷键</strong>
          <span>标题、列表、表格、源码模式与专注模式一应俱全。</span>
        </div>
        <div className="about-feature">
          <span className="about-feature-icon">
            <Palette size={17} strokeWidth={1.9} />
          </span>
          <strong>{themeCount} 款主题与 CSS 兼容</strong>
          <span>支持导入 Typora 主题，字重、配色、字体与背景一并还原。</span>
        </div>
        <div className="about-feature">
          <span className="about-feature-icon">
            <Sparkles size={17} strokeWidth={1.9} />
          </span>
          <strong>本地优先</strong>
          <span>Markdown 原文件保存在本机，随时可用其他工具打开。</span>
        </div>
      </div>
      <div className="about-tech">Electron · React · Tiptap · CodeMirror · KaTeX · lowlight</div>
      <div className="modal-actions">
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            onClose();
            onOpenShortcuts();
          }}
        >
          <Keyboard size={14} strokeWidth={1.9} />
          快捷键参考
        </button>
        <div className="modal-actions-spacer" />
        <button type="button" className="primary-button" onClick={onClose}>
          开始写作
        </button>
      </div>
    </Modal>
  );
}

// Keep utility imports referenced when dialogs are tree-shaken individually.
void dirName;
