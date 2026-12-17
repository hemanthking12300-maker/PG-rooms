import { X } from 'lucide-react';

export function Modal({ isOpen, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-md animate-fade-in">
      <div
        className={`card-3d w-full ${maxWidth} overflow-hidden rounded-3xl animate-slide-up`}
      >
        <div className="flex items-start justify-between border-b border-blue-100 bg-gradient-to-r from-blue-50/80 via-white to-sky-50/50 px-6 py-4">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight text-slate-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs font-medium text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-3d-slate rounded-xl p-1.5 text-slate-500 hover:text-slate-800"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
