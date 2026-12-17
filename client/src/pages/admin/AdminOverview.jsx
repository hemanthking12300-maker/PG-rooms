import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BedDouble,
  Users,
  CheckCircle2,
  Ban,
  Clock,
  Sparkles,
  ArrowRight,
  RefreshCw,
  LogIn,
  LogOut,
  CalendarClock,
  TrendingUp,
  PieChart,
} from 'lucide-react';
import { api } from '../../api/client';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { Toast } from '../../components/Toast';
import { formatDisplayDate, formatDaysRemainingLabel } from '../../utils/dates';

export function AdminOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedRoomMembers, setSelectedRoomMembers] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/dashboard');
      setData(res);
    } catch (err) {
      showToast(err.message || 'Failed to load dashboard stats.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleViewRoomMembers = async (room) => {
    try {
      const res = await api.get(`/rooms/${room.id}`);
      setSelectedRoomMembers({ room: res.room, members: res.members || [] });
    } catch (err) {
      showToast(err.message || 'Could not load room members.', 'error');
    }
  };

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-11 w-11 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
      </div>
    );
  }

  const { stats, rooms, nextAvailableRoom, stayAlerts, recentBookings = [] } = data;
  const joiningToday = stayAlerts?.joiningToday || [];
  const leavingToday = stayAlerts?.leavingToday || [];
  const endingWithin7Days = stayAlerts?.endingWithin7Days || [];

  // Live per-sharing-type capacity & occupancy for Booking/Occupancy Overview chart
  const sharingOrder = ['1-Sharing', '2-Sharing', '3-Sharing', '4-Sharing', '5-Sharing'];
  const sharingChartData = sharingOrder.map((label) => {
    const tierRooms = rooms.filter((r) => r.sharing_type === label);
    const totalCap = tierRooms.reduce((acc, r) => acc + Number(r.room_capacity || 0), 0);
    const occupied = tierRooms.reduce((acc, r) => acc + Number(r.current_members || 0), 0);
    const pct = totalCap > 0 ? Math.round((occupied / totalCap) * 100) : 0;
    return { label: label.replace('-Sharing', 'S'), fullLabel: label, totalCap, occupied, pct };
  });

  // Live Room Availability Donut segments
  const totalBedsCount = Math.max(1, Number(stats.totalCapacity || 0));
  const availableBedsCount = Number(stats.availableBeds || 0);
  const occupiedBedsCount = Number(stats.totalMembers || 0);
  const availPct = Math.round((availableBedsCount / totalBedsCount) * 100);
  const occupiedPct = Math.max(0, 100 - availPct);
  const circumference = 2 * Math.PI * 42;
  const availDash = (availPct / 100) * circumference;
  const occupiedDash = (occupiedPct / 100) * circumference;

  const statCards = [
    {
      label: 'Total Rooms',
      value: stats.totalRooms,
      sub: `${stats.occupiedRooms} occupied • ${stats.vacantRooms} vacant`,
      icon: BedDouble,
      cube: 'from-blue-500 to-sky-700 shadow-[0_4px_0_#0a1d36]',
    },
    {
      label: 'Total Members',
      value: stats.totalMembers,
      sub: `${stats.availableBeds} of ${stats.totalCapacity} beds available`,
      icon: Users,
      cube: 'from-blue-500 to-blue-700 shadow-[0_4px_0_#1e3a8a]',
    },
    {
      label: 'Available Rooms',
      value: stats.availableRooms,
      sub: nextAvailableRoom
        ? `Next sequential: Room ${nextAvailableRoom.room_number}`
        : 'No Rooms Available',
      icon: CheckCircle2,
      cube: 'from-emerald-400 to-emerald-600 shadow-[0_4px_0_#047857]',
    },
    {
      label: 'Full Rooms',
      value: stats.fullRooms,
      sub: 'Full capacity reached',
      icon: Ban,
      cube: 'from-rose-400 to-rose-600 shadow-[0_4px_0_#be123c]',
    },
    {
      label: 'Pending Bookings',
      value: stats.pendingBookings,
      sub: `${stats.totalUsers} registered users`,
      icon: Clock,
      cube: 'from-amber-400 to-amber-500 shadow-[0_4px_0_#b45309]',
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Admin Dashboard</h2>
          <p className="mt-1 text-sm font-medium text-slate-500">
            Live PG room occupancy, check-ins/check-outs, and sequential allocation status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={loadDashboard}
            className="btn-3d-slate inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/admin/bookings"
            className="btn-3d-blue inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold"
          >
            Review Bookings ({stats.pendingBookings})
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* 3D KPI Cubes */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card-3d card-3d-hover rounded-3xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  {card.label}
                </span>
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-b text-white ${card.cube}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 text-3xl font-extrabold text-slate-900">{card.value}</p>
              <p className="mt-1 text-xs font-medium text-slate-500">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Mockup Panel 15 Analytics Row: Occupancy Analytics + Room Availability + Recent Bookings */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="card-3d rounded-3xl p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-blue-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-blue-500 to-sky-700 text-white shadow-[0_3px_0_#0a1d36]">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Occupancy Overview by Sharing Type
                </h3>
                <p className="text-[11px] text-slate-500">
                  Live occupied vs total bed capacity across 1–5 Sharing
                </p>
              </div>
            </div>
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-700">
              {occupiedPct}% Filled
            </span>
          </div>

          <div className="mt-4 grid grid-cols-5 items-end gap-3 pt-2">
            {sharingChartData.map((tier) => (
              <div key={tier.fullLabel} className="flex flex-col items-center gap-2">
                <span className="text-[11px] font-extrabold text-blue-700">{tier.pct}%</span>
                <div className="flex h-32 w-full max-w-[44px] items-end overflow-hidden rounded-2xl border border-blue-100 bg-blue-50/70 p-1 shadow-inner">
                  <div
                    className="w-full rounded-xl bg-gradient-to-t from-sky-700 via-blue-600 to-blue-400 transition-all duration-500"
                    style={{ height: `${Math.max(8, tier.pct)}%` }}
                    title={`${tier.fullLabel}: ${tier.occupied}/${tier.totalCap} occupied`}
                  />
                </div>
                <div className="text-center">
                  <p className="text-xs font-extrabold text-slate-800">{tier.fullLabel}</p>
                  <p className="text-[10px] font-semibold text-slate-500">
                    {tier.occupied}/{tier.totalCap} beds
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card-3d rounded-3xl p-5 lg:col-span-3">
          <div className="flex items-center justify-between border-b border-blue-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-blue-500 to-blue-700 text-white shadow-[0_3px_0_#1e3a8a]">
                <PieChart className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Room Availability</h3>
                <p className="text-[11px] text-slate-500">Live bed capacity distribution</p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
              {stats.availableBeds} Free
            </span>
          </div>

          <div className="mt-4 flex flex-col items-center justify-around gap-4 sm:flex-row">
            <div className="relative flex h-36 w-36 items-center justify-center">
              <svg className="h-36 w-36 -rotate-90" viewBox="0 0 110 110">
                <circle
                  cx="55"
                  cy="55"
                  r="42"
                  fill="none"
                  stroke="#dbeafe"
                  strokeWidth="14"
                />
                <circle
                  cx="55"
                  cy="55"
                  r="42"
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="14"
                  strokeDasharray={`${availDash} ${circumference}`}
                  strokeLinecap="round"
                />
                <circle
                  cx="55"
                  cy="55"
                  r="42"
                  fill="none"
                  stroke="#f97316"
                  strokeWidth="14"
                  strokeDasharray={`${occupiedDash} ${circumference}`}
                  strokeDashoffset={-availDash}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute text-center">
                <p className="text-xl font-extrabold text-slate-900">{stats.totalCapacity}</p>
                <p className="text-[10px] font-bold uppercase text-slate-400">Total Beds</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 font-bold text-slate-700">
                  <span className="h-3 w-3 rounded-full bg-emerald-500" />
                  Available
                </span>
                <span className="font-extrabold text-slate-900">
                  {availableBedsCount} ({availPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 font-bold text-slate-700">
                  <span className="h-3 w-3 rounded-full bg-orange-500" />
                  Occupied
                </span>
                <span className="font-extrabold text-slate-900">
                  {occupiedBedsCount} ({occupiedPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 font-bold text-slate-700">
                  <span className="h-3 w-3 rounded-full bg-amber-400" />
                  Pending Requests
                </span>
                <span className="font-extrabold text-amber-700">{stats.pendingBookings}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Panel 15: Live Recent Bookings Feed */}
        <div className="card-3d rounded-3xl p-5 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-blue-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-blue-500 to-sky-700 text-white shadow-[0_3px_0_#0a1d36]">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Recent Bookings</h3>
                <p className="text-[11px] text-slate-500">Latest requests &amp; allocations</p>
              </div>
            </div>
            <Link to="/admin/bookings" className="text-xs font-bold text-blue-700 hover:underline">
              View All →
            </Link>
          </div>

          <div className="mt-3 space-y-2">
            {recentBookings.length === 0 ? (
              <p className="rounded-xl bg-blue-50/50 p-4 text-center text-xs text-slate-500">
                No bookings submitted yet.
              </p>
            ) : (
              recentBookings.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/40 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-extrabold text-slate-900">
                      #{b.id} • {b.user_name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {b.room_number ? `Room ${b.room_number}` : b.sharing_type} • ₹
                      {Number(b.total_price || 0).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <StatusBadge status={b.booking_status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Live Stay Tracking: Joining Today, Leaving Today, Ending Within 7 Days */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Joining Today */}
        <div className="card-3d rounded-3xl p-5">
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-white shadow-[0_3px_0_#047857]">
                <LogIn className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Joining Today</h3>
                <p className="text-[11px] text-slate-500">{formatDisplayDate(data.today)}</p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
              {joiningToday.length}
            </span>
          </div>
          <div className="mt-3 space-y-2">
            {joiningToday.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
                No scheduled check-ins today.
              </p>
            ) : (
              joiningToday.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{b.user_name}</p>
                    <p className="text-[11px] text-slate-500">
                      Room {b.room_number} ({b.sharing_type}) • {b.stay_duration}
                    </p>
                  </div>
                  <span className="font-extrabold text-emerald-700">
                    ₹{Number(b.total_price).toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Leaving Today */}
        <div className="card-3d rounded-3xl p-5">
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-rose-400 to-rose-600 text-white shadow-[0_3px_0_#be123c]">
                <LogOut className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Leaving Today</h3>
                <p className="text-[11px] text-slate-500">Beds freeing up today</p>
              </div>
            </div>
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-700">
              {leavingToday.length}
            </span>
          </div>
          <div className="mt-3 space-y-2">
            {leavingToday.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
                No scheduled check-outs today.
              </p>
            ) : (
              leavingToday.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-rose-200/70 bg-rose-50/50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{b.user_name}</p>
                    <p className="text-[11px] text-slate-500">
                      Room {b.room_number} ({b.sharing_type}) • {b.stay_duration}
                    </p>
                  </div>
                  <span className="font-bold text-rose-700">Free today</span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Ending Within 7 Days */}
        <div className="card-3d rounded-3xl p-5">
          <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 text-white shadow-[0_3px_0_#b45309]">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">Ending Within 7 Days</h3>
                <p className="text-[11px] text-slate-500">Upcoming check-outs</p>
              </div>
            </div>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
              {endingWithin7Days.length}
            </span>
          </div>
          <div className="mt-3 max-h-44 space-y-2 overflow-y-auto">
            {endingWithin7Days.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
                No stays ending in the next 7 days.
              </p>
            ) : (
              endingWithin7Days.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-amber-50/50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">{b.user_name}</p>
                    <p className="text-[11px] text-slate-500">
                      Room {b.room_number} • Leaves {formatDisplayDate(b.leaving_date)}
                    </p>
                  </div>
                  <span className="font-extrabold text-amber-800">
                    {formatDaysRemainingLabel(b)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Sequential Allocation Banner */}
      <div
        className={`card-3d flex flex-col justify-between gap-3 rounded-3xl p-4 sm:flex-row sm:items-center ${
          nextAvailableRoom
            ? 'border-blue-300 bg-gradient-to-r from-blue-50 via-white to-emerald-50/70 text-blue-950'
            : 'border-rose-300 bg-gradient-to-r from-rose-50 via-white to-rose-50/70 text-rose-900'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white ${
              nextAvailableRoom
                ? 'bg-gradient-to-b from-blue-500 to-sky-700 shadow-[0_3px_0_#0a1d36]'
                : 'bg-gradient-to-b from-rose-500 to-rose-600 shadow-[0_3px_0_#be123c]'
            }`}
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="text-sm">
            {nextAvailableRoom ? (
              <span>
                <strong>Sequential Allocation Active:</strong> Earliest available room today is{' '}
                <strong>Room {nextAvailableRoom.room_number}</strong> ({nextAvailableRoom.sharing_type},{' '}
                {nextAvailableRoom.current_members}/{nextAvailableRoom.room_capacity} occupied).
              </span>
            ) : (
              <span>
                <strong>All Rooms Occupied Today:</strong> Add rooms in Manage Rooms or check future leaving dates.
              </span>
            )}
          </div>
        </div>
        <Link to="/admin/rooms" className="btn-3d-slate shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold">
          Manage Rooms & Pricing
        </Link>
      </div>

      {/* 3D Room Management Table */}
      <div className="card-3d overflow-hidden rounded-3xl">
        <div className="flex flex-col justify-between gap-2 border-b border-blue-100 bg-gradient-to-r from-blue-50/60 via-white to-emerald-50/40 px-6 py-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Room Occupancy Overview</h3>
            <p className="text-xs font-medium text-slate-500">
              Sequential order by room number across all sharing types
            </p>
          </div>
          <Link
            to="/admin/allocations"
            className="text-xs font-bold text-blue-600 hover:text-blue-700"
          >
            Open Room Allocation →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-blue-50/70 text-xs font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Room Number</th>
                <th className="px-6 py-3.5">Sharing Type</th>
                <th className="px-6 py-3.5">Capacity</th>
                <th className="px-6 py-3.5">Members</th>
                <th className="px-6 py-3.5">Available Beds</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Members List</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-50">
              {rooms.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-slate-500">
                    No rooms created yet. Go to Manage Rooms to add your first PG room.
                  </td>
                </tr>
              ) : (
                rooms.map((room) => (
                  <tr key={room.id} className="transition hover:bg-blue-50/45">
                    <td className="px-6 py-4 font-extrabold text-slate-900">
                      Room {room.room_number}
                      <span className="ml-2 text-xs font-medium text-slate-400">{room.floor}</span>
                    </td>
                    <td className="px-6 py-4 text-xs font-bold text-slate-700">
                      {room.sharing_type}
                    </td>
                    <td className="px-6 py-4 font-semibold text-slate-700">{room.room_capacity}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2.5">
                        <span className="font-extrabold text-blue-700">{room.current_members}</span>
                        <div className="h-2.5 w-24 overflow-hidden rounded-full border border-blue-200 bg-blue-50 shadow-inner">
                          <div
                            className={`h-full rounded-full transition-all ${
                              room.status === 'FULL'
                                ? 'bg-gradient-to-r from-rose-400 to-rose-600'
                                : 'bg-gradient-to-r from-blue-500 to-emerald-600'
                            }`}
                            style={{
                              width: `${(room.current_members / Math.max(1, room.room_capacity)) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-800">{room.available_beds}</td>
                    <td className="px-6 py-4">
                      <StatusBadge status={room.status} />
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleViewRoomMembers(room)}
                        className="btn-3d-slate rounded-xl px-3.5 py-1.5 text-xs font-bold"
                      >
                        View ({room.current_members})
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={Boolean(selectedRoomMembers)}
        onClose={() => setSelectedRoomMembers(null)}
        title={`Room ${selectedRoomMembers?.room?.room_number} Members`}
        subtitle={`${selectedRoomMembers?.room?.sharing_type} • Occupancy: ${selectedRoomMembers?.room?.current_members}/${selectedRoomMembers?.room?.room_capacity}`}
      >
        {selectedRoomMembers && (
          <div className="space-y-3">
            {selectedRoomMembers.members.length === 0 ? (
              <p className="rounded-2xl bg-slate-50 p-6 text-center text-sm text-slate-500">
                This room is currently vacant (0/{selectedRoomMembers.room.room_capacity} members).
              </p>
            ) : (
              selectedRoomMembers.members.map((m, idx) => (
                <div
                  key={m.user_id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3.5 shadow-[0_2px_0_#e2e8f0]"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Bed {idx + 1}: {m.full_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {m.email} • {m.phone}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    Joined {new Date(m.joining_date).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
