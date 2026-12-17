import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  const isError = toast.type === 'error';

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-md animate-slide-up">
      <div
        className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 ${
          isError
            ? 'border-rose-300 bg-gradient-to-b from-rose-50 to-rose-100 text-rose-900 shadow-[0_5px_0_rgba(225,29,72,0.25),0_18px_36px_-10px_rgba(225,29,72,0.3)]'
            : 'border-emerald-300 bg-gradient-to-b from-emerald-50 to-emerald-100 text-emerald-900 shadow-[0_5px_0_rgba(5,150,105,0.25),0_18px_36px_-10px_rgba(5,150,105,0.3)]'
        }`}
      >
        {isError ? (
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        )}
        <p className="text-sm font-semibold leading-relaxed">{toast.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          className="ml-2 rounded-lg p-1 text-slate-500 transition hover:bg-white/70 hover:text-slate-800"
          aria-label="Close notification"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
