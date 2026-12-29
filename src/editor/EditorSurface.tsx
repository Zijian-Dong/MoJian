import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EditorContent, type Editor } from '@tiptap/react';
import katexCssUrl from 'katex/dist/katex.min.css?url';
import type { ThemeInfo } from '../../shared/types';
import baseCss from '../styles/editor-base.css?raw';
import editorUiCss from '../styles/editor-ui.css?raw';
import { scopeThemeCss, syncGlobalFontFaces } from '../lib/utils';

interface EditorSurfaceProps {
  editor: Editor | null;
  theme: ThemeInfo | null;
}

/**
 * Mounts the Tiptap editor inside a shadow root that reproduces the DOM shape
 * Typora themes are written for: html > body > content > #write > article.
 */
export function EditorSurface({ editor, theme }: EditorSurfaceProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const themeStyleRef = useRef<HTMLStyleElement | null>(null);
  const rootElementRef = useRef<HTMLElement | null>(null);
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const scopedThemeCss = useMemo(() => (theme ? scopeThemeCss(theme.css) : ''), [theme]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const shadow = host.attachShadow({ mode: 'open' });

    const baseStyle = document.createElement('style');
    baseStyle.textContent = baseCss;
    const katexLink = document.createElement('link');
    katexLink.rel = 'stylesheet';
    katexLink.href = katexCssUrl;
    const themeStyle = document.createElement('style');
    themeStyle.dataset.mojianTheme = 'active';
    themeStyleRef.current = themeStyle;
    const uiStyle = document.createElement('style');
    uiStyle.textContent = editorUiCss;

    const html = document.createElement('html');
    html.className = 'theme-root';
    const body = document.createElement('body');
    body.className = 'mojian-body';
    const content = document.createElement('content');
    content.id = 'mojian-content';
    const write = document.createElement('div');
    write.id = 'write';
    const mountPoint = document.createElement('div');
    mountPoint.id = 'editor-mount';
    mountPoint.className = 'typora-export-content';
    write.appendChild(mountPoint);
    content.appendChild(write);
    body.appendChild(content);
    html.appendChild(body);
    shadow.append(baseStyle, katexLink, themeStyle, uiStyle, html);
    rootElementRef.current = html;
    setMount(mountPoint);

    return () => {
      setMount(null);
      themeStyleRef.current = null;
      rootElementRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (themeStyleRef.current) themeStyleRef.current.textContent = scopedThemeCss;
    if (rootElementRef.current && theme) {
      rootElementRef.current.dataset.mojianTheme = theme.id;
      rootElementRef.current.dataset.mojianDark = String(theme.dark);
    }
    syncGlobalFontFaces('active', scopedThemeCss ? [scopedThemeCss] : []);
  }, [scopedThemeCss, theme]);

  useEffect(
    () => () => {
      syncGlobalFontFaces('active', []);
    },
    [],
  );

  const handleClick = (event: React.MouseEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href) return;
    event.preventDefault();
    event.stopPropagation();
    if (/^(https?:|mailto:|tel:)/i.test(href)) void window.mojian.shell.openExternal(href);
  };

  return (
    <div ref={hostRef} className="editor-shadow-host" data-theme-id={theme?.id ?? ''}>
      {mount && editor
        ? createPortal(
            <div className="editor-portal" onClick={handleClick}>
              <EditorContent editor={editor} />
            </div>,
            mount,
          )
        : null}
    </div>
  );
}
