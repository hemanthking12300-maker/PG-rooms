import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, History } from 'lucide-react';
import { api } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { Toast } from '../../components/Toast';
import { STAY_DURATIONS, formatDisplayDate, formatDaysRemainingLabel } from '../../utils/dates';

export function BookingHistory() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [durationFilter, setDurationFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: statusFilter });
      if (durationFilter !== 'ALL') params.set('duration', durationFilter);
      if (dateFilter) params.set('date', dateFilter);

      const res = await api.get(`/bookings?${params.toString()}`);
      setBookings(res.bookings || []);
    } catch (err) {
      showToast(err.message || 'Failed to load booking history.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, durationFilter, dateFilter, showToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filtered = useMemo(() => {
    return bookings.filter((b) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          b.user_name.toLowerCase().includes(q) ||
          b.user_email.toLowerCase().includes(q) ||
          String(b.room_number).toLowerCase().includes(q) ||
          String(b.sharing_type || '').toLowerCase().includes(q) ||
          String(b.id).includes(q)
        );
      }
      return true;
    });
  }, [bookings, search]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Booking History</h2>
        <p className="mt-1 text-sm font-medium text-slate-500">
          Filter bookings by date, stay duration, status, or resident details.
        </p>
      </div>

      <div className="card-3d space-y-3 rounded-3xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resident, room, sharing, ID..."
              className="input-3d w-full rounded-2xl py-2 pl-10 pr-4 text-sm outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Active on Date:
            </label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="input-3d rounded-xl px-3 py-1.5 text-xs font-semibold outline-none"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="btn-3d-slate rounded-xl px-2.5 py-1.5 text-xs font-bold"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-200/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === st ? 'btn-3d-blue' : 'btn-3d-slate'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-bold uppercase tracking-wider text-slate-500">
              Duration:
            </span>
            {['ALL', ...STAY_DURATIONS].map((dur) => (
              <button
                key={dur}
                type="button"
                onClick={() => setDurationFilter(dur)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  durationFilter === dur ? 'btn-3d-blue' : 'btn-3d-slate'
                }`}
              >
                {dur}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="card-3d overflow-hidden rounded-3xl">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <History className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-slate-700">No booking records found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100/80 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">ID</th>
                  <th className="px-5 py-3.5">Resident</th>
                  <th className="px-5 py-3.5">Room & Sharing</th>
                  <th className="px-5 py-3.5">Joining Date</th>
                  <th className="px-5 py-3.5">Leaving Date</th>
                  <th className="px-5 py-3.5">Duration & Price</th>
                  <th className="px-5 py-3.5">Payment</th>
                  <th className="px-5 py-3.5">Days Remaining</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Reviewed By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-blue-50/40">
                    <td className="px-5 py-4 font-extrabold text-slate-900">#{b.id}</td>
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-900">{b.user_name}</p>
                      <p className="text-xs text-slate-500">{b.user_email}</p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-800">Room {b.room_number}</p>
                      <p className="text-xs font-semibold text-blue-700">{b.sharing_type}</p>
                    </td>
                    <td className="px-5 py-4 text-xs font-semibold text-slate-700">
                      {formatDisplayDate(b.joining_date)}
                    </td>
                    <td className="px-5 py-4 text-xs font-semibold text-slate-700">
                      {formatDisplayDate(b.leaving_date)}
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-xs font-bold text-slate-800">{b.stay_duration}</p>
                      <p className="text-xs font-extrabold text-blue-700">
                        ₹{Number(b.total_price).toLocaleString('en-IN')}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-xs">
                      <p className="font-bold text-slate-800">
                        {b.payment_method === 'UPI_QR' ? 'UPI / QR' : 'Pay at PG'} ({b.payment_status || 'PENDING'})
                      </p>
                      {b.payment_reference && (
                        <p className="text-[11px] text-slate-500">UTR: {b.payment_reference}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs font-semibold text-slate-600">
                      {b.booking_status === 'REJECTED' || b.booking_status === 'CANCELLED'
                        ? '—'
                        : formatDaysRemainingLabel(b)}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={b.booking_status} />
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-600">
                      {b.reviewed_by_name ? (
                        <div>
                          <p className="font-bold text-slate-800">{b.reviewed_by_name}</p>
                          {b.reviewed_at && (
                            <p className="text-[11px] text-slate-400">
                              {new Date(b.reviewed_at).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
