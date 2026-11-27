import { createPortal } from 'react-dom';
import { useEffect } from 'react';
import { FiX } from 'react-icons/fi';

// `size` widens the dialog for content that is a document rather than a form —
// the Validation survey view runs to seven cards of label/value rows, which
// wrap badly at max-w-lg.
const WIDTHS = { default: 'max-w-lg', wide: 'max-w-3xl' };

export default function Modal({ title, onClose, children, size = 'default' }) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-100 flex items-center justify-center bg-slate-900/55 p-4" onClick={onClose}>
      <div
        className={`max-h-[90vh] w-full ${WIDTHS[size] || WIDTHS.default} overflow-y-auto rounded-2xl bg-white shadow-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-4">
          <div className="text-base font-bold text-brand-700">{title}</div>
          <button
            type="button"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            onClick={onClose}
            aria-label="Close"
          >
            <FiX className="text-lg" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>,
    document.body
  );
}
