const STATUS_STYLES = {
  AVAILABLE:
    'bg-gradient-to-b from-emerald-50 to-emerald-100 text-emerald-700 border-emerald-300 shadow-[0_2px_0_rgba(16,185,129,0.25),inset_0_1px_0_#fff]',
  FULL:
    'bg-gradient-to-b from-rose-50 to-rose-100 text-rose-700 border-rose-300 shadow-[0_2px_0_rgba(244,63,94,0.25),inset_0_1px_0_#fff]',
  PENDING:
    'bg-gradient-to-b from-amber-50 to-amber-100 text-amber-800 border-amber-300 shadow-[0_2px_0_rgba(245,158,11,0.25),inset_0_1px_0_#fff]',
  APPROVED:
    'bg-gradient-to-b from-emerald-50 to-emerald-100 text-emerald-700 border-emerald-300 shadow-[0_2px_0_rgba(16,185,129,0.25),inset_0_1px_0_#fff]',
  REJECTED:
    'bg-gradient-to-b from-rose-50 to-rose-100 text-rose-700 border-rose-300 shadow-[0_2px_0_rgba(244,63,94,0.25),inset_0_1px_0_#fff]',
  CANCELLED:
    'bg-gradient-to-b from-slate-100 to-slate-200 text-slate-600 border-slate-300 shadow-[0_2px_0_rgba(148,163,184,0.25),inset_0_1px_0_#fff]',
  ACTIVE:
    'bg-gradient-to-b from-emerald-50 to-emerald-100 text-emerald-700 border-emerald-300 shadow-[0_2px_0_rgba(16,185,129,0.25),inset_0_1px_0_#fff]',
  INACTIVE:
    'bg-gradient-to-b from-slate-100 to-slate-200 text-slate-600 border-slate-300 shadow-[0_2px_0_rgba(148,163,184,0.25),inset_0_1px_0_#fff]',
};

export function StatusBadge({ status, label }) {
  const normalized = String(status || '').toUpperCase();
  const style =
    STATUS_STYLES[normalized] ||
    'bg-gradient-to-b from-slate-100 to-slate-200 text-slate-700 border-slate-300';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold tracking-wider ${style}`}
    >
      <span
        className={`h-2 w-2 rounded-full shadow-inner ${
          normalized === 'AVAILABLE' || normalized === 'APPROVED' || normalized === 'ACTIVE'
            ? 'bg-emerald-500'
            : normalized === 'FULL' || normalized === 'REJECTED'
            ? 'bg-rose-500'
            : normalized === 'PENDING'
            ? 'bg-amber-500'
            : 'bg-slate-400'
        }`}
      />
      {label || normalized}
    </span>
  );
}
