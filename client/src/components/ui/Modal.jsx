import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function Modal({ open, onClose, title, children, maxWidth = 'max-w-lg' }) {
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = ''; };
    }
  }, [open]);

  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && closeRef.current?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div className="fixed inset-0 bg-primary-950/50 animate-fade-in" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} className={`relative bg-white rounded-t-3xl sm:rounded-3xl w-full ${maxWidth} max-h-[90vh] max-h-[90dvh] overflow-y-auto animate-sheet-in sm:animate-modal-in`}>
        <div className="flex items-center justify-between px-5 sm:px-7 pt-5 sm:pt-6 pb-2">
          <h2 className="text-2xl font-semibold">{title}</h2>
          <button onClick={onClose} className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center text-gray-600 hover:text-gray-950 rounded-full hover:bg-gray-100 transition-colors" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 sm:px-7 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-7">{children}</div>
      </div>
    </div>
  );
}
