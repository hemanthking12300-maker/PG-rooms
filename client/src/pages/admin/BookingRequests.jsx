import { useCallback, useEffect, useState } from 'react';
import { Check, X, Sparkles, Clock } from 'lucide-react';
import { api } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { Toast } from '../../components/Toast';
import { STAY_DURATIONS, formatDisplayDate, formatDaysRemainingLabel } from '../../utils/dates';

export function BookingRequests() {
  const [bookings, setBookings] = useState([]);
  const [nextAvailableRoom, setNextAvailableRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  const [durationFilter, setDurationFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');

  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: 'PENDING' });
      if (durationFilter !== 'ALL') params.set('duration', durationFilter);
      if (dateFilter) params.set('date', dateFilter);

      const [bookingsRes, roomsRes] = await Promise.all([
        api.get(`/bookings?${params.toString()}`),
        api.get('/rooms'),
      ]);
      setBookings(bookingsRes.bookings || []);
      setNextAvailableRoom(roomsRes.nextAvailableRoom || null);
    } catch (err) {
      showToast(err.message || 'Failed to load booking requests.', 'error');
    } finally {
      setLoading(false);
    }
  }, [durationFilter, dateFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleApprove = async (booking) => {
    setProcessingId(booking.id);
    try {
      const res = await api.patch(`/bookings/${booking.id}/approve`, {});
      showToast(res.message, 'success');
      await loadData();
    } catch (err) {
      showToast(err.message || 'Could not approve booking.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectModal) return;

    setProcessingId(rejectModal.id);
    try {
      const res = await api.patch(`/bookings/${rejectModal.id}/reject`, {
        notes: rejectReason,
      });
      showToast(res.message, 'success');
      setRejectModal(null);
      setRejectReason('');
      await loadData();
    } catch (err) {
      showToast(err.message || 'Could not reject booking.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Booking Requests</h2>
        <p className="mt-1 text-sm font-medium text-slate-500">
          Approvals verify date-range capacity and assign the first available room in order for that sharing type.
        </p>
      </div>

      {/* Filters by Date & Duration */}
      <div className="card-3d flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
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

        <div className="flex items-center gap-2">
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

      {nextAvailableRoom && (
        <div className="card-3d flex items-center gap-3 rounded-3xl border-blue-300 bg-gradient-to-r from-blue-50 via-white to-blue-50/70 p-4 text-blue-950">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-blue-500 to-blue-600 text-white shadow-[0_3px_0_#0a1d36]">
            <Sparkles className="h-5 w-5" />
          </div>
          <p className="text-sm">
            <strong>Date-Range Allocation Rule:</strong> Approving checks overlapping{' '}
            <code>APPROVED</code> stays from <strong>Joining Date</strong> to{' '}
            <strong>Leaving Date</strong> and assigns the first room in order within that sharing type.
          </p>
        </div>
      )}

      <div className="card-3d overflow-hidden rounded-3xl">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
          </div>
        ) : bookings.length === 0 ? (
          <div className="p-12 text-center">
            <Clock className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-extrabold text-slate-800">
              No Pending Booking Requests
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              No pending requests match your current filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100/80 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">ID</th>
                  <th className="px-5 py-3.5">Applicant</th>
                  <th className="px-5 py-3.5">Sharing & Room</th>
                  <th className="px-5 py-3.5">Joining Date</th>
                  <th className="px-5 py-3.5">Leaving Date</th>
                  <th className="px-5 py-3.5">Duration & Price</th>
                  <th className="px-5 py-3.5">Payment & UTR</th>
                  <th className="px-5 py-3.5">Days Remaining</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-blue-50/40">
                    <td className="px-5 py-4 font-extrabold text-slate-900">#{b.id}</td>
                    <td className="px-5 py-4">
                      <p className="font-extrabold text-slate-900">{b.user_name}</p>
                      <p className="text-xs text-slate-500">
                        {b.user_email} • {b.user_phone}
                      </p>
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
                        {b.payment_method === 'UPI_QR' ? 'UPI / QR' : 'Pay at PG'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {b.payment_reference ? `UTR: ${b.payment_reference}` : b.payment_status || 'PENDING'}
                      </p>
                    </td>
                    <td className="px-5 py-4 text-xs font-semibold text-slate-600">
                      {formatDaysRemainingLabel(b)}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={b.booking_status} />
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={processingId === b.id}
                          onClick={() => handleApprove(b)}
                          className="btn-3d-emerald inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={processingId === b.id}
                          onClick={() => {
                            setRejectModal(b);
                            setRejectReason('');
                          }}
                          className="btn-3d-rose inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={Boolean(rejectModal)}
        onClose={() => setRejectModal(null)}
        title={`Reject Booking #${rejectModal?.id}`}
        subtitle={`Applicant: ${rejectModal?.user_name}`}
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Rejection Reason (Optional)
            </label>
            <textarea
              rows={3}
              maxLength={255}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Provide reason for rejecting this request..."
              className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setRejectModal(null)}
              className="btn-3d-slate rounded-2xl px-4 py-2 text-sm font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(processingId)}
              className="btn-3d-rose rounded-2xl px-4 py-2 text-sm font-bold disabled:opacity-60"
            >
              Confirm Rejection
            </button>
          </div>
        </form>
      </Modal>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
