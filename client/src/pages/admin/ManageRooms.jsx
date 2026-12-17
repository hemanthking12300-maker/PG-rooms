import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Users, BedDouble, IndianRupee, Save, Box } from 'lucide-react';
import { api } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { Room3DViewer } from '../../components/Room3DViewer';
import { Modal } from '../../components/Modal';
import { Toast } from '../../components/Toast';
import { SHARING_TYPES } from '../../utils/dates';

const INITIAL_ROOM_FORM = {
  room_number: '',
  sharing_type: '4-Sharing',
  floor: '1st Floor',
  monthly_rent: '6500',
  amenities: 'High-Speed Wi-Fi, Beds, Wardrobes, Study Desk, Attached Bath',
  image_url: '/rooms/room-1.svg',
  description: '',
};

export function ManageRooms() {
  const [rooms, setRooms] = useState([]);
  const [pricingRows, setPricingRows] = useState([]);
  const [pricingDrafts, setPricingDrafts] = useState({});
  const [savingPricingType, setSavingPricingType] = useState(null);

  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [form, setForm] = useState(INITIAL_ROOM_FORM);
  const [saving, setSaving] = useState(false);

  const [membersModal, setMembersModal] = useState(null);
  const [inspect3DRoom, setInspect3DRoom] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const loadRoomsAndPricing = useCallback(async () => {
    setLoading(true);
    try {
      const [roomsRes, pricingRes] = await Promise.all([
        api.get('/rooms'),
        api.get('/pricing'),
      ]);
      setRooms(roomsRes.rooms || []);
      const pRows = pricingRes.pricing || [];
      setPricingRows(pRows);
      const drafts = {};
      for (const row of pRows) {
        drafts[row.sharing_type] = {
          price_day: String(row.price_day),
          price_week: String(row.price_week),
          price_month: String(row.price_month),
          price_year: String(row.price_year),
        };
      }
      setPricingDrafts(drafts);
    } catch (err) {
      showToast(err.message || 'Failed to load rooms and pricing.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadRoomsAndPricing();
  }, [loadRoomsAndPricing]);

  const handlePricingChange = (sharingType, field, value) => {
    setPricingDrafts((prev) => ({
      ...prev,
      [sharingType]: {
        ...prev[sharingType],
        [field]: value,
      },
    }));
  };

  const handleSavePricing = async (sharingType) => {
    const draft = pricingDrafts[sharingType];
    if (!draft) return;

    setSavingPricingType(sharingType);
    try {
      const res = await api.put(`/pricing/${encodeURIComponent(sharingType)}`, {
        price_day: Number(draft.price_day),
        price_week: Number(draft.price_week),
        price_month: Number(draft.price_month),
        price_year: Number(draft.price_year),
      });
      showToast(res.message, 'success');
      await loadRoomsAndPricing();
    } catch (err) {
      showToast(err.message || 'Failed to update pricing.', 'error');
    } finally {
      setSavingPricingType(null);
    }
  };

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (filter === 'AVAILABLE') return r.status === 'AVAILABLE';
      if (filter === 'FULL') return r.status === 'FULL';
      if (filter === 'OCCUPIED') return Number(r.current_members) > 0;
      if (filter === 'VACANT') return Number(r.current_members) === 0;
      return true;
    });
  }, [rooms, filter]);

  const openCreateModal = () => {
    setEditingRoom(null);
    const defaultPricing = pricingDrafts['4-Sharing'];
    setForm({
      ...INITIAL_ROOM_FORM,
      monthly_rent: defaultPricing ? defaultPricing.price_month : '6500',
    });
    setModalOpen(true);
  };

  const openEditModal = (room) => {
    setEditingRoom(room);
    setForm({
      room_number: room.room_number,
      sharing_type: room.sharing_type || '4-Sharing',
      floor: room.floor || '1st Floor',
      monthly_rent: String(room.monthly_rent || 6500),
      amenities: room.amenities || '',
      image_url: room.image_url || '/rooms/room-1.svg',
      description: room.description || '',
    });
    setModalOpen(true);
  };

  const handleSharingTypeInForm = (newType) => {
    const draft = pricingDrafts[newType];
    setForm((p) => ({
      ...p,
      sharing_type: newType,
      ...(!editingRoom && draft ? { monthly_rent: draft.price_month } : {}),
    }));
  };

  const handleSaveRoom = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        monthly_rent: Number(form.monthly_rent),
      };
      if (editingRoom) {
        const res = await api.put(`/rooms/${editingRoom.id}`, payload);
        showToast(res.message, 'success');
      } else {
        const res = await api.post('/rooms', payload);
        showToast(res.message, 'success');
      }
      setModalOpen(false);
      await loadRoomsAndPricing();
    } catch (err) {
      showToast(err.message || 'Failed to save room.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRoom = async (room) => {
    if (!window.confirm(`Are you sure you want to delete Room ${room.room_number}?`)) return;
    try {
      const res = await api.delete(`/rooms/${room.id}`);
      showToast(res.message, 'success');
      await loadRoomsAndPricing();
    } catch (err) {
      showToast(err.message || 'Cannot delete room.', 'error');
    }
  };

  const handleViewMembers = async (room) => {
    try {
      const res = await api.get(`/rooms/${room.id}`);
      setMembersModal({ room: res.room, members: res.members || [] });
    } catch (err) {
      showToast(err.message || 'Failed to load room members.', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Manage Rooms & Pricing
          </h2>
          <p className="mt-1 text-sm font-medium text-slate-500">
            Configure sharing type prices (Day, Week, Month, Year) and manage rooms.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="btn-3d-blue inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold"
        >
          <Plus className="h-4 w-4" />
          Add New Room
        </button>
      </div>

      {/* Sharing Type Pricing Editor */}
      <div className="card-3d overflow-hidden rounded-3xl">
        <div className="border-b border-slate-200/80 bg-gradient-to-r from-blue-50/70 via-white to-emerald-50/40 px-6 py-4">
          <div className="flex items-center gap-2">
            <IndianRupee className="h-5 w-5 text-blue-600" />
            <h3 className="text-base font-extrabold text-slate-900">
              Sharing Type Pricing (Per Day / Week / Month / Year)
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Existing bookings keep the price saved at the time of booking; edits apply to new bookings only.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100/80 text-xs font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3">Sharing Type</th>
                <th className="px-6 py-3">1 Day (₹)</th>
                <th className="px-6 py-3">1 Week (₹)</th>
                <th className="px-6 py-3">1 Month (₹)</th>
                <th className="px-6 py-3">1 Year (₹)</th>
                <th className="px-6 py-3 text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pricingRows.map((row) => {
                const draft = pricingDrafts[row.sharing_type] || {};
                const isSavingRow = savingPricingType === row.sharing_type;
                return (
                  <tr key={row.sharing_type} className="hover:bg-blue-50/30">
                    <td className="px-6 py-3.5">
                      <span className="font-extrabold text-slate-900">{row.sharing_type}</span>
                      <span className="ml-2 text-xs text-slate-500">({row.capacity} bed)</span>
                    </td>
                    {['price_day', 'price_week', 'price_month', 'price_year'].map((field) => (
                      <td key={field} className="px-4 py-3">
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={draft[field] || ''}
                          onChange={(e) =>
                            handlePricingChange(row.sharing_type, field, e.target.value)
                          }
                          className="input-3d w-28 rounded-xl px-3 py-1.5 text-xs font-bold outline-none"
                        />
                      </td>
                    ))}
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        disabled={isSavingRow}
                        onClick={() => handleSavePricing(row.sharing_type)}
                        className="btn-3d-blue inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {isSavingRow ? 'Saving...' : 'Save'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Room Filter Bar */}
      <div className="card-3d flex flex-wrap gap-2 rounded-3xl p-4">
        {[
          { id: 'ALL', label: `All Rooms (${rooms.length})` },
          {
            id: 'AVAILABLE',
            label: `Available (${rooms.filter((r) => r.status === 'AVAILABLE').length})`,
          },
          { id: 'FULL', label: `Full (${rooms.filter((r) => r.status === 'FULL').length})` },
          {
            id: 'OCCUPIED',
            label: `Occupied (${rooms.filter((r) => r.current_members > 0).length})`,
          },
          {
            id: 'VACANT',
            label: `Vacant (${rooms.filter((r) => r.current_members === 0).length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              filter === tab.id ? 'btn-3d-blue' : 'btn-3d-slate'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Rooms Table */}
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
                  <th className="px-6 py-3.5">Room Number</th>
                  <th className="px-6 py-3.5">Sharing Type</th>
                  <th className="px-6 py-3.5">Floor & Rent</th>
                  <th className="px-6 py-3.5">Members</th>
                  <th className="px-6 py-3.5">Available Beds</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRooms.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                      <BedDouble className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                      No rooms found in this filter.
                    </td>
                  </tr>
                ) : (
                  filteredRooms.map((room) => (
                    <tr key={room.id} className="hover:bg-blue-50/40">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={room.image_url || '/rooms/room-1.svg'}
                            alt={`Room ${room.room_number}`}
                            onError={(e) => {
                              e.currentTarget.src = '/rooms/room-1.svg';
                            }}
                            className="h-12 w-16 rounded-xl border border-slate-200 object-cover shadow-[0_3px_0_#cbd5e1]"
                          />
                          <span className="font-extrabold text-slate-900">Room {room.room_number}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-bold text-slate-700">{room.sharing_type}</td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-800">{room.floor}</p>
                        <p className="text-xs font-medium text-slate-500">
                          ₹{Number(room.monthly_rent).toLocaleString('en-IN')}/mo
                        </p>
                      </td>
                      <td className="px-6 py-4 font-extrabold text-blue-700">
                        {room.current_members}/{room.room_capacity}
                      </td>
                      <td className="px-6 py-4 font-bold text-slate-800">{room.available_beds}</td>
                      <td className="px-6 py-4">
                        <StatusBadge status={room.status} />
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setInspect3DRoom(room)}
                            className="btn-3d-slate rounded-xl p-2 hover:text-blue-700"
                            title="3D Room Model"
                          >
                            <Box className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleViewMembers(room)}
                            className="btn-3d-slate rounded-xl p-2 hover:text-blue-700"
                            title="View Members"
                          >
                            <Users className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(room)}
                            className="btn-3d-slate rounded-xl p-2 hover:text-blue-700"
                            title="Edit Room"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRoom(room)}
                            className="btn-3d-slate rounded-xl p-2 hover:text-rose-600"
                            title="Delete Room"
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

      {/* Add / Edit Room Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRoom ? `Edit Room ${editingRoom.room_number}` : 'Add New PG Room'}
        subtitle="Room capacity is determined automatically by sharing type (1–5 members)."
      >
        <form onSubmit={handleSaveRoom} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Room Number *
              </label>
              <input
                type="text"
                required
                value={form.room_number}
                onChange={(e) => setForm((p) => ({ ...p, room_number: e.target.value }))}
                placeholder="e.g. 105"
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Sharing Type *
              </label>
              <select
                value={form.sharing_type}
                onChange={(e) => handleSharingTypeInForm(e.target.value)}
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              >
                {SHARING_TYPES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label} ({st.capacity} bed{st.capacity > 1 ? 's' : ''})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Floor
              </label>
              <input
                type="text"
                value={form.floor}
                onChange={(e) => setForm((p) => ({ ...p, floor: e.target.value }))}
                placeholder="1st Floor"
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Monthly Rent (₹) *
              </label>
              <input
                type="number"
                min="1"
                required
                value={form.monthly_rent}
                onChange={(e) => setForm((p) => ({ ...p, monthly_rent: e.target.value }))}
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
              3D Room Diorama Preset or URL
            </label>
            <select
              value={
                ['/rooms/room-1.svg', '/rooms/room-2.svg', '/rooms/room-3.svg', '/rooms/room-4.svg'].includes(
                  form.image_url
                )
                  ? form.image_url
                  : 'custom'
              }
              onChange={(e) => {
                if (e.target.value !== 'custom') {
                  setForm((p) => ({ ...p, image_url: e.target.value }));
                }
              }}
              className="input-3d mb-2 w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
            >
              <option value="/rooms/room-1.svg">3D Isometric Suite 1</option>
              <option value="/rooms/room-2.svg">3D Twin Bunk Room 2</option>
              <option value="/rooms/room-3.svg">3D Balcony View Room 3</option>
              <option value="/rooms/room-4.svg">3D AC Room 4</option>
              <option value="custom">Custom Image URL</option>
            </select>
            <input
              type="text"
              value={form.image_url}
              onChange={(e) => setForm((p) => ({ ...p, image_url: e.target.value }))}
              placeholder="/rooms/room-1.svg or https://..."
              className="input-3d w-full rounded-2xl px-3.5 py-2 text-xs outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Amenities
            </label>
            <input
              type="text"
              value={form.amenities}
              onChange={(e) => setForm((p) => ({ ...p, amenities: e.target.value }))}
              className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Brief room description..."
              className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-3d-slate rounded-2xl px-4 py-2 text-sm font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-3d-blue rounded-2xl px-5 py-2 text-sm font-bold disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingRoom ? 'Update Room' : 'Create Room'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Members List Modal */}
      <Modal
        isOpen={Boolean(membersModal)}
        onClose={() => setMembersModal(null)}
        title={`Room ${membersModal?.room?.room_number} Occupants`}
        subtitle={`${membersModal?.room?.sharing_type} • ${membersModal?.room?.current_members || 0}/${membersModal?.room?.room_capacity || 4} members`}
      >
        {membersModal && (
          <div className="space-y-3">
            {membersModal.members.length === 0 ? (
              <p className="rounded-2xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                No members currently assigned to this room.
              </p>
            ) : (
              membersModal.members.map((m, idx) => (
                <div
                  key={m.user_id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3.5 shadow-[0_2px_0_#e2e8f0]"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {idx + 1}. {m.full_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {m.email} • {m.phone}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    {new Date(m.joining_date).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>

      {/* 3D Room Inspector Modal */}
      <Modal
        isOpen={Boolean(inspect3DRoom)}
        onClose={() => setInspect3DRoom(null)}
        title={`Room ${inspect3DRoom?.room_number} — 3D Live Occupancy Model`}
        subtitle={`${inspect3DRoom?.sharing_type} • ${inspect3DRoom?.current_members}/${inspect3DRoom?.room_capacity} Occupied`}
        maxWidth="max-w-2xl"
      >
        {inspect3DRoom && (
          <Room3DViewer
            sharingType={inspect3DRoom.sharing_type}
            roomCapacity={inspect3DRoom.room_capacity}
            occupiedCount={inspect3DRoom.current_members}
            roomNumber={inspect3DRoom.room_number}
            heightClass="h-80 sm:h-96"
            fallbackImage={inspect3DRoom.image_url}
          />
        )}
      </Modal>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
