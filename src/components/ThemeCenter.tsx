import { useEffect, useRef, useState } from 'react';
import { Check, Download, LoaderCircle, Palette, RefreshCw, Trash2, Upload } from 'lucide-react';
import type { AppInfo, ThemeInfo, TyporaCandidate } from '../../shared/types';
import baseCss from '../styles/editor-base.css?raw';
import { scopeThemeCss, syncGlobalFontFaces } from '../lib/utils';
import { Modal } from './Modal';

interface ThemeCenterProps {
  themes: ThemeInfo[];
  activeThemeId: string;
  appInfo: AppInfo;
  candidates: TyporaCandidate[];
  onSelect: (themeId: string) => void;
  onImportFiles: () => Promise<void>;
  onImportPaths: (paths: string[]) => Promise<void>;
  onImportTypora: (cssPath: string) => Promise<void>;
  onRemoveTheme: (themeId: string) => Promise<void>;
  onRefreshCandidates: () => Promise<void>;
  onClose: () => void;
}

const PREVIEW_SAMPLE = [
  '<h1>山居秋暝</h1>',
  '<p>空山新雨后，天气晚来秋。<strong>明月松间照</strong>，清泉石上流。</p>',
  '<blockquote><p>写作，是把思绪慢慢安放的过程。</p></blockquote>',
  '<h2>今日手记</h2>',
  '<p>在安静的纸面上，记录一点<em>值得记住</em>的事。</p>',
  '<pre class="md-fences" data-language="js"><code><span class="cm-keyword">const</span> mood = <span class="cm-string">"calm"</span>;</code></pre>',
].join('');

function ThemePreview({ theme }: { theme: ThemeInfo }) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '';
    const baseStyle = document.createElement('style');
    baseStyle.textContent = baseCss;
    const themeStyle = document.createElement('style');
    themeStyle.textContent = scopeThemeCss(theme.css);
    const fitStyle = document.createElement('style');
    fitStyle.textContent = [
      'html.theme-root { display: block !important; overflow: hidden !important; }',
      'body.mojian-body { height: 100% !important; overflow: hidden !important; }',
      'body.mojian-body > content { overflow: hidden !important; min-height: 0 !important; }',
      '#write { min-height: 0 !important; }',
      'content::-webkit-scrollbar { display: none !important; }',
    ].join('\n');
    const html = document.createElement('html');
    html.className = 'theme-root';
    const body = document.createElement('body');
    body.className = 'mojian-body';
    const content = document.createElement('content');
    const write = document.createElement('div');
    write.id = 'write';
    write.innerHTML = PREVIEW_SAMPLE;
    content.appendChild(write);
    body.appendChild(content);
    html.appendChild(body);
    shadow.append(baseStyle, themeStyle, fitStyle, html);
    const fitPreview = () => {
      const width = host.clientWidth || 320;
      const height = host.clientHeight || 148;
      const pageWidth = 760;
      const scale = width / pageWidth;
      html.style.width = `${pageWidth}px`;
      html.style.height = `${height / scale}px`;
      html.style.transformOrigin = 'top left';
      html.style.transform = `scale(${scale})`;
    };
    fitPreview();
    const observer = new ResizeObserver(fitPreview);
    observer.observe(host);
    return () => {
      observer.disconnect();
      shadow.innerHTML = '';
    };
  }, [theme]);

  return <div ref={hostRef} className="theme-preview-host" style={{ background: theme.bg }} aria-hidden="true" />;
}

export function ThemeCenter({
  themes,
  activeThemeId,
  appInfo,
  candidates,
  onSelect,
  onImportFiles,
  onImportPaths,
  onImportTypora,
  onRemoveTheme,
  onRefreshCandidates,
  onClose,
}: ThemeCenterProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  useEffect(() => {
    syncGlobalFontFaces(
      'preview',
      themes.map((theme) => theme.css),
    );
    return () => syncGlobalFontFaces('preview', []);
  }, [themes]);

  const run = async (id: string, task: () => Promise<void>) => {
    setBusyId(id);
    try {
      await task();
    } finally {
      setBusyId(null);
    }
  };

  const refreshCandidates = async () => {
    setRefreshing(true);
    try {
      await onRefreshCandidates();
    } finally {
      setRefreshing(false);
    }
  };

  const handleDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    const paths = Array.from(event.dataTransfer.files)
      .map((file) => window.mojian.docs.getPathForFile(file))
      .filter((filePath) => filePath.toLowerCase().endsWith('.css'));
    if (paths.length === 0) return;
    await run('drop-import', async () => {
      await onImportPaths(paths);
      await onRefreshCandidates();
    });
  };

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  };

  return (
    <Modal
      title="主题中心"
      subtitle="内置四款主题，也可以用真实的 Typora CSS 主题自由换装。"
      icon={<Palette size={19} strokeWidth={1.9} />}
      onClose={onClose}
      className="theme-center-modal"
      wide
    >
      <div
        className="theme-center-layout"
        onDragEnter={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return;
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('Files')) event.preventDefault();
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        }}
        onDrop={(event) => void handleDrop(event)}
      >
        {dragging ? (
          <div className="theme-drop-overlay">
            <div className="theme-drop-card">
              <div className="theme-drop-icon">
                <Upload size={26} strokeWidth={1.7} />
              </div>
              <strong>松开以导入 Typora 主题</strong>
              <span>支持 .css 文件，相关字体和图片会一并复制</span>
            </div>
          </div>
        ) : null}

        <div className="theme-grid-pane">
          <div className="theme-grid-heading">
            <div>
              <h3>已安装主题</h3>
              <p>点击卡片立即应用，效果会同步显示在编辑器中。</p>
            </div>
            <span className="theme-count">{themes.length} 款</span>
          </div>
          <div className="theme-grid">
            {themes.map((theme) => {
              const active = theme.id === activeThemeId;
              const busy = busyId === theme.id || busyId === 'import-files';
              return (
                <div
                  key={theme.id}
                  role="button"
                  tabIndex={0}
                  className={`theme-card${active ? ' is-active' : ''}`}
                  onClick={() => onSelect(theme.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(theme.id);
                    }
                  }}
                >
                  <div className="theme-card-preview">
                    <ThemePreview theme={theme} />
                    {active ? (
                      <span className="theme-active-badge">
                        <Check size={13} strokeWidth={2.4} />
                        当前主题
                      </span>
                    ) : null}
                  </div>
                  <div className="theme-card-meta">
                    <div className="theme-card-title-row">
                      <span className="theme-swatch" style={{ background: theme.accent }} />
                      <strong className="theme-card-name">{theme.name}</strong>
                      <span className="theme-card-source">{theme.builtIn ? '内置' : 'Typora'}</span>
                    </div>
                    <p className="theme-card-description">{theme.description}</p>
                  </div>
                  {!theme.builtIn ? (
                    <button
                      type="button"
                      className="theme-delete-button"
                      title="移除此主题"
                      aria-label={`移除主题 ${theme.name}`}
                      disabled={busyId !== null}
                      onClick={(event) => {
                        event.stopPropagation();
                        void run(theme.id, () => onRemoveTheme(theme.id));
                      }}
                    >
                      {busy ? <LoaderCircle size={14} className="spin" /> : <Trash2 size={14} strokeWidth={1.9} />}
                    </button>
                  ) : null}
                </div>
              );
            })}
            <button
              type="button"
              className="theme-import-card"
              disabled={busyId !== null}
              onClick={() => void run('import-files', onImportFiles)}
            >
              <span className="theme-import-icon">
                {busyId === 'import-files' ? <LoaderCircle size={22} className="spin" /> : <Upload size={22} strokeWidth={1.7} />}
              </span>
              <strong>导入 Typora 主题</strong>
              <span>选择 .css 文件，或直接把主题拖到这里</span>
            </button>
          </div>
        </div>

        <aside className="theme-import-pane">
          <div className="typora-pane-head">
            <div>
              <h3>本机 Typora 主题</h3>
              <p>自动扫描 Typora 的 themes 目录</p>
            </div>
            <button type="button" className="mini-icon-button" title="重新扫描" aria-label="重新扫描 Typora 主题" disabled={refreshing} onClick={() => void refreshCandidates()}>
              <RefreshCw size={14} strokeWidth={1.9} className={refreshing ? 'spin' : ''} />
            </button>
          </div>

          {appInfo.typoraThemeDirExists ? (
            <>
              {candidates.length === 0 ? (
                <div className="typora-empty">
                  <div className="typora-empty-title">没有发现 CSS 主题</div>
                  <div className="typora-empty-text">把 Typora 主题文件放到下面的目录，再点击刷新：</div>
                  <code className="typora-path">{appInfo.typoraThemeDir}</code>
                </div>
              ) : (
                <div className="typora-list">
                  {candidates.map((candidate) => (
                    <div className="typora-item" key={candidate.cssPath}>
                      <div className="typora-item-info">
                        <span className="typora-item-name">{candidate.name}</span>
                        <span className="typora-item-meta">
                          {formatBytes(candidate.bytes)}
                          {candidate.imported ? ' · 已导入' : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={`small-action-button${candidate.imported ? ' is-secondary' : ''}`}
                        disabled={busyId !== null}
                        title={candidate.cssPath}
                        onClick={() =>
                          void run(`typora-${candidate.cssPath}`, async () => {
                            await onImportTypora(candidate.cssPath);
                            await onRefreshCandidates();
                          })
                        }
                      >
                        {busyId === `typora-${candidate.cssPath}` ? <LoaderCircle size={13} className="spin" /> : <Download size={13} strokeWidth={2} />}
                        {candidate.imported ? '重新导入' : '导入'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="typora-empty">
              <div className="typora-empty-title">未检测到 Typora 主题目录</div>
              <div className="typora-empty-text">这不会影响手动导入。你可以把任意 Typora 主题 CSS 拖进窗口，或者点击左侧的“导入 Typora 主题”。</div>
              <code className="typora-path">{appInfo.typoraThemeDir}</code>
            </div>
          )}

          <div className="typora-tip">
            <div className="typora-tip-title">关于 Typora 主题兼容</div>
            <p>
              主题 CSS 的 <code>:root</code>、<code>body</code>、<code>#write</code> 及标题、引用、代码块等选择器都会作用于编辑区。相对路径引用的字体与图片会被自动复制并重写。
            </p>
          </div>

          <div className="typora-footnote">主题样式与转换均在本地完成，不会上传任何文件。</div>
        </aside>
      </div>
    </Modal>
  );
}
