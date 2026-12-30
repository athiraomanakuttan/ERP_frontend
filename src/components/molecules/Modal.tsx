import { ReactNode, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'default' | 'large';
  dismissDisabled?: boolean;
}

export function Modal({ isOpen, onClose, title, children, footer, size = 'default', dismissDisabled = false }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || dismissDisabled) return;
      // Only the topmost modal may handle Escape (including nested confirmations).
      const dialogs = document.querySelectorAll('[data-ems-modal]');
      if (dialogs[dialogs.length - 1] === dialogRef.current) onClose();
    }
    if (isOpen) document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, dismissDisabled]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/50 backdrop-blur-[2px] sm:items-center sm:px-4">
      <div ref={dialogRef} data-ems-modal role="dialog" aria-modal="true" aria-labelledby={titleId} className={`theme-transition flex max-h-[92vh] w-full ${size === 'large' ? 'max-w-3xl' : 'max-w-lg'} flex-col overflow-hidden rounded-t-2xl bg-surface shadow-floating sm:max-h-[90vh] sm:rounded-2xl`}>
        <div className="flex shrink-0 items-center justify-between border-b border-line px-5 py-4">
          <h2 id={titleId} className="text-base font-semibold text-heading">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={dismissDisabled}
            className="rounded-lg p-1.5 text-faint transition-colors hover:bg-muted hover:text-heading"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
