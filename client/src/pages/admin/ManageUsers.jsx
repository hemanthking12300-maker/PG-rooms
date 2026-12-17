import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, UserX, Trash2, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { api } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { Toast } from '../../components/Toast';

export function ManageUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/users');
      setUsers(res.users || []);
    } catch (err) {
      showToast(err.message || 'Failed to load users.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    if (!search.trim()) return users;
    const q = search.toLowerCase();
    return users.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        String(u.assigned_room_number || '').toLowerCase().includes(q)
    );
  }, [users, search]);

  const handleToggleStatus = async (user) => {
    const nextStatus = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await api.patch(`/admin/users/${user.id}/status`, { status: nextStatus });
      showToast(res.message, 'success');
      await loadUsers();
    } catch (err) {
      showToast(err.message || 'Unable to update user status.', 'error');
    }
  };

  const handleRemoveFromRoom = async (user) => {
    if (!window.confirm(`Remove ${user.full_name} from Room ${user.assigned_room_number}?`)) return;
    try {
      const res = await api.delete(`/admin/allocations/remove/${user.id}`);
      showToast(res.message, 'success');
      await loadUsers();
    } catch (err) {
      showToast(err.message || 'Failed to remove user from room.', 'error');
    }
  };

  const handleDeleteUser = async (user) => {
    if (
      !window.confirm(
        `Delete user account "${user.full_name}"? This will also remove their room allocation and booking records.`
      )
    ) {
      return;
    }
    try {
      const res = await api.delete(`/admin/users/${user.id}`);
      showToast(res.message, 'success');
      await loadUsers();
    } catch (err) {
      showToast(err.message || 'Failed to delete user.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Manage Users</h2>
        <p className="mt-1 text-sm font-medium text-slate-500">
          View all registered residents, their assigned rooms, account status, and manage memberships.
        </p>
      </div>

      <div className="card-3d flex flex-col justify-between gap-3 rounded-3xl p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone, or room..."
            className="input-3d w-full rounded-2xl py-2 pl-10 pr-4 text-sm outline-none"
          />
        </div>
        <div className="text-xs font-bold text-slate-500">
          Showing {filteredUsers.length} of {users.length} registered users
        </div>
      </div>

      <div className="card-3d overflow-hidden rounded-3xl">
        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100/80 text-xs font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3.5">Resident</th>
                  <th className="px-6 py-3.5">Phone</th>
                  <th className="px-6 py-3.5">Assigned Room</th>
                  <th className="px-6 py-3.5">Latest Booking</th>
                  <th className="px-6 py-3.5">Account Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                      No registered users found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-blue-50/40">
                      <td className="px-6 py-4">
                        <p className="font-extrabold text-slate-900">{u.full_name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-700">{u.phone}</td>
                      <td className="px-6 py-4">
                        {u.assigned_room_number ? (
                          <span className="inline-flex items-center rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50 to-blue-100 px-3 py-1 text-xs font-extrabold text-blue-700 shadow-[0_2px_0_rgba(37,99,235,0.2)]">
                            Room {u.assigned_room_number}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {u.latest_booking_status ? (
                          <StatusBadge status={u.latest_booking_status} />
                        ) : (
                          <span className="text-xs text-slate-400">None</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          {u.assigned_room_number && (
                            <button
                              type="button"
                              onClick={() => handleRemoveFromRoom(u)}
                              className="btn-3d-slate inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold text-amber-800"
                              title="Remove from Room"
                            >
                              <UserX className="h-3.5 w-3.5" />
                              Vacate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u)}
                            className="btn-3d-slate inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
                            title={u.status === 'ACTIVE' ? 'Deactivate User' : 'Activate User'}
                          >
                            {u.status === 'ACTIVE' ? (
                              <>
                                <ShieldAlert className="h-3.5 w-3.5 text-slate-500" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                Activate
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            className="btn-3d-slate rounded-xl p-2 hover:text-rose-600"
                            title="Delete User"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
