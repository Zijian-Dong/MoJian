import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  wide?: boolean;
}

export function Modal({ title, subtitle, icon, onClose, children, className = '', wide = false }: ModalProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className={`modal-card${wide ? ' modal-card-wide' : ''} ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <div className="modal-heading">
            {icon ? <div className="modal-heading-icon">{icon}</div> : null}
            <div>
              <h2 className="modal-title">{title}</h2>
              {subtitle ? <p className="modal-subtitle">{subtitle}</p> : null}
            </div>
          </div>
          <button type="button" className="modal-close" aria-label="关闭" title="关闭  Esc" onClick={onClose}>
            <X size={18} strokeWidth={1.9} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </section>
    </div>,
    document.querySelector('.app-shell') ?? document.body,
  );
}
