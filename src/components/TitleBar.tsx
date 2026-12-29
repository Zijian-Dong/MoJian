import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Minus, Palette, Square, X } from 'lucide-react';
import { COMMANDS, MENU_LAYOUT, shortcutLabel, type ActionId } from '../lib/commands';
import type { ThemeInfo } from '../../shared/types';

interface TitleBarProps {
  documentTitle: string;
  dirty: boolean;
  menusOpen: boolean;
  onMenusOpenChange: (open: boolean) => void;
  onAction: (action: ActionId) => void;
  themes: ThemeInfo[];
  activeThemeId: string;
  onSelectTheme: (themeId: string) => void;
  onOpenThemeCenter: () => void;
  maximized: boolean;
}

function MenuDivider() {
  return <div className="menu-divider" role="separator" />;
}

export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="brand-mark-svg">
      <defs>
        <linearGradient id="mojian-brand-gradient" x1="2" y1="2" x2="30" y2="31" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C46643" />
          <stop offset="1" stopColor="#8E3D24" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#mojian-brand-gradient)" />
      <rect x="1" y="1" width="30" height="30" rx="9" fill="none" stroke="rgba(255,255,255,0.18)" />
      <path d="M10 9.2h9.2l3.6 3.6V22a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V11.2a2 2 0 0 1 2-2Z" fill="#FFF8ED" />
      <path d="M19.2 9.2v3.6h3.6L19.2 9.2Z" fill="#EBC7A6" />
      <path d="M11.5 16.2c2.2-2.1 4.0-2.1 5.9 0M11.5 19.7c2.2-2.1 4.0-2.1 5.9 0M11.5 23.2c1.6-1.5 2.9-1.8 4.2-1" fill="none" stroke="#A54B2A" strokeWidth="1.55" strokeLinecap="round" />
    </svg>
  );
}

export function TitleBar({
  documentTitle,
  dirty,
  menusOpen,
  onMenusOpenChange,
  onAction,
  themes,
  activeThemeId,
  onSelectTheme,
  onOpenThemeCenter,
  maximized,
}: TitleBarProps) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const menubarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menusOpen) setOpenMenu(null);
  }, [menusOpen]);

  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!menubarRef.current?.contains(event.target as Node)) {
        setOpenMenu(null);
        onMenusOpenChange(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
        onMenusOpenChange(false);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [openMenu, onMenusOpenChange]);

  const closeMenu = () => {
    setOpenMenu(null);
    onMenusOpenChange(false);
  };

  const triggerAction = (action: ActionId) => {
    closeMenu();
    onAction(action);
  };

  const toggleWindow = async (kind: 'minimize' | 'maximize' | 'close') => {
    if (kind === 'minimize') await window.mojian.window.minimize();
    else if (kind === 'maximize') await window.mojian.window.toggleMaximize();
    else await window.mojian.window.requestClose();
  };

  return (
    <header className="titlebar">
      <div className="brand">
        <BrandMark size={27} />
        <div className="brand-text">
          <span className="brand-name">墨笺</span>
          <span className="brand-sub">MOJIAN</span>
        </div>
      </div>

      <div className="menubar no-drag" ref={menubarRef} role="menubar" aria-label="主菜单">
        {MENU_LAYOUT.map((menu) => {
          const isOpen = openMenu === menu.title;
          return (
            <div className="menu-root" key={menu.title}>
              <button
                type="button"
                className={`menu-trigger${isOpen ? ' is-open' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  const next = isOpen ? null : menu.title;
                  setOpenMenu(next);
                  onMenusOpenChange(Boolean(next));
                }}
                onMouseEnter={() => {
                  if (openMenu && openMenu !== menu.title) {
                    setOpenMenu(menu.title);
                    onMenusOpenChange(true);
                  }
                }}
              >
                {menu.title}
              </button>
              {isOpen ? (
                <div className={`menu-popover${menu.themeMenu ? ' menu-popover-themes' : ''}`} role="menu">
                  {menu.items.map((item, index) => {
                    if (item === '-') return <MenuDivider key={`divider-${index}`} />;
                    if (item === '@themes') {
                      return (
                        <div className="menu-theme-list" key="themes">
                          {themes.map((theme) => (
                            <button
                              type="button"
                              key={theme.id}
                              className={`menu-item menu-theme-item${theme.id === activeThemeId ? ' is-checked' : ''}`}
                              onClick={() => {
                                onSelectTheme(theme.id);
                                closeMenu();
                              }}
                            >
                              <span className="menu-theme-dot" style={{ background: theme.accent, color: theme.accent }} />
                              <span className="menu-item-label">{theme.name}</span>
                              <span className="menu-theme-tag">{theme.builtIn ? '内置' : '导入'}</span>
                              {theme.id === activeThemeId ? <Check size={14} /> : null}
                            </button>
                          ))}
                        </div>
                      );
                    }
                    if (item === '@themeCenter') {
                      return (
                        <button type="button" key="theme-center" className="menu-item" onClick={() => { closeMenu(); onOpenThemeCenter(); }}>
                          <Palette size={15} />
                          <span className="menu-item-label">主题中心…</span>
                        </button>
                      );
                    }
                    const command = COMMANDS[item as ActionId];
                    return (
                      <button type="button" key={item} className="menu-item" role="menuitem" onClick={() => triggerAction(item as ActionId)}>
                        <span className="menu-item-label">{command.label}</span>
                        {command.shortcut ? <span className="menu-shortcut">{shortcutLabel(command.shortcut)}</span> : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="titlebar-doc" aria-hidden="true">
        <span className="titlebar-doc-name">{documentTitle}</span>
        {dirty ? <span className="titlebar-dirty-dot" title="尚未保存" /> : null}
      </div>

      <div className="window-controls no-drag">
        <button type="button" className="window-button" aria-label="最小化" title="最小化" onClick={() => void toggleWindow('minimize')}>
          <Minus size={16} strokeWidth={1.7} />
        </button>
        <button type="button" className="window-button" aria-label={maximized ? '还原' : '最大化'} title={maximized ? '还原' : '最大化'} onClick={() => void toggleWindow('maximize')}>
          {maximized ? <Copy size={13} strokeWidth={1.7} /> : <Square size={13} strokeWidth={1.7} />}
        </button>
        <button type="button" className="window-button window-button-close" aria-label="关闭" title="关闭" onClick={() => void toggleWindow('close')}>
          <X size={17} strokeWidth={1.7} />
        </button>
      </div>
    </header>
  );
}
