import { useCallback, useEffect, useMemo, useState } from 'react';
import { UserPlus, ArrowRightLeft, UserMinus, Users, Sparkles } from 'lucide-react';
import { api } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { Toast } from '../../components/Toast';

export function RoomAllocation() {
  const [roomsWithMembers, setRoomsWithMembers] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedUserId, setSelectedUserId] = useState('');
  const [allocationMode, setAllocationMode] = useState('sequential');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [membersRes, usersRes] = await Promise.all([
        api.get('/rooms/members'),
        api.get('/admin/users'),
      ]);
      setRoomsWithMembers(membersRes.rooms || []);
      setUsers(usersRes.users || []);
    } catch (err) {
      showToast(err.message || 'Failed to load room allocations.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const activeUsers = useMemo(() => users.filter((u) => u.status === 'ACTIVE'), [users]);

  const availableRooms = useMemo(
    () => roomsWithMembers.filter((r) => r.status === 'AVAILABLE'),
    [roomsWithMembers]
  );

  const nextSequentialRoom = availableRooms[0] || null;

  const selectedUserObj = useMemo(
    () => users.find((u) => Number(u.id) === Number(selectedUserId)) || null,
    [users, selectedUserId]
  );

  const handleAssignOrTransfer = async (e) => {
    e.preventDefault();
    if (!selectedUserId) {
      showToast('Please select a resident first.', 'error');
      return;
    }

    const isTransfer = Boolean(selectedUserObj?.assigned_room_id);
    if ((isTransfer || allocationMode === 'manual') && !selectedRoomId) {
      showToast('Please choose a target room.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        user_id: Number(selectedUserId),
        mode: isTransfer ? 'manual' : allocationMode,
        ...(isTransfer || allocationMode === 'manual' ? { room_id: Number(selectedRoomId) } : {}),
      };
      const res = await api.post('/admin/allocations/assign', payload);
      showToast(res.message, 'success');
      setSelectedUserId('');
      setSelectedRoomId('');
      await loadAll();
    } catch (err) {
      showToast(err.message || 'Allocation failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveMember = async (member, roomNumber) => {
    if (!window.confirm(`Remove ${member.full_name} from Room ${roomNumber}?`)) return;
    try {
      const res = await api.delete(`/admin/allocations/remove/${member.user_id}`);
      showToast(res.message, 'success');
      await loadAll();
    } catch (err) {
      showToast(err.message || 'Failed to remove member.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Room Allocation</h2>
        <p className="mt-1 text-sm font-medium text-slate-500">
          View room-wise member lists, assign residents sequentially or manually, transfer rooms, or vacate beds.
        </p>
      </div>

      {/* 3D Allocation Form Card */}
      <div className="card-3d rounded-3xl p-6">
        <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {selectedUserObj?.assigned_room_id
                ? 'Transfer Resident to Another Room'
                : 'Assign Resident to Room'}
            </h3>
            <p className="text-xs font-medium text-slate-500">
              Strict 4-member ceiling enforced inside database transactions.
            </p>
          </div>
          {nextSequentialRoom ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-gradient-to-b from-blue-50 to-blue-100 px-3.5 py-1 text-xs font-bold text-blue-700 shadow-[0_2px_0_rgba(37,99,235,0.2)]">
              <Sparkles className="h-3.5 w-3.5" />
              Next Sequential: Room {nextSequentialRoom.room_number} ({nextSequentialRoom.available_beds} left)
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1 text-xs font-bold text-rose-700">
              No Rooms Available
            </span>
          )}
        </div>

        <form onSubmit={handleAssignOrTransfer} className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Select Resident
            </label>
            <select
              required
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
            >
              <option value="">Choose a resident...</option>
              {activeUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}{' '}
                  {u.assigned_room_number ? `(Currently Room ${u.assigned_room_number})` : '(Unassigned)'}
                </option>
              ))}
            </select>
          </div>

          {!selectedUserObj?.assigned_room_id && (
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Allocation Mode
              </label>
              <select
                value={allocationMode}
                onChange={(e) => setAllocationMode(e.target.value)}
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              >
                <option value="sequential">Auto Sequential (Room 101 → 102...)</option>
                <option value="manual">Manual Room Selection</option>
              </select>
            </div>
          )}

          {(selectedUserObj?.assigned_room_id || allocationMode === 'manual') && (
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Target Room
              </label>
              <select
                required
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              >
                <option value="">Select available room...</option>
                {roomsWithMembers.map((r) => (
                  <option
                    key={r.id}
                    value={r.id}
                    disabled={
                      r.status === 'FULL' ||
                      Number(r.id) === Number(selectedUserObj?.assigned_room_id)
                    }
                  >
                    Room {r.room_number} ({r.sharing_type}) — {r.current_members}/{r.room_capacity} ({r.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting || availableRooms.length === 0}
              className="btn-3d-blue flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {selectedUserObj?.assigned_room_id ? (
                <>
                  <ArrowRightLeft className="h-4 w-4" />
                  Transfer Room
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Assign Member
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* 3D Room-Wise Member Pods */}
      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {roomsWithMembers.map((room) => (
            <div key={room.id} className="card-3d card-3d-hover flex flex-col rounded-3xl p-5">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-lg font-extrabold text-slate-900">
                      Room {room.room_number}
                    </h3>
                    <StatusBadge status={room.status} />
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    {room.sharing_type} • {room.floor} • {room.current_members}/{room.room_capacity} Members • {room.available_beds} Bed(s) Available
                  </p>
                </div>
                <div className="icon-cube-blue flex h-11 w-11 items-center justify-center rounded-2xl text-white">
                  <Users className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                {Array.from({ length: Number(room.room_capacity || 4) }, (_, slotIdx) => {
                  const member = room.members[slotIdx];
                  if (!member) {
                    return (
                      <div
                        key={slotIdx}
                        className="flex items-center justify-between rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs font-semibold text-slate-400 shadow-inner"
                      >
                        <span>Bed {slotIdx + 1}: Empty</span>
                        <span>Available</span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={member.user_id}
                      className="flex items-center justify-between rounded-2xl border border-blue-200/70 bg-gradient-to-b from-white to-blue-50/40 px-4 py-3 shadow-[0_3px_0_rgba(203,213,225,0.7)]"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          Bed {slotIdx + 1}: {member.full_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {member.email} • {member.phone}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(member, room.room_number)}
                        className="btn-3d-slate inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold text-rose-600"
                        title="Remove from room"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
