import { useState } from 'react';
import { BedDouble, Users, CheckCircle2, Ban, Sparkles, IndianRupee, Layers, Box, ArrowRight, Wifi } from 'lucide-react';
import { StatusBadge } from './StatusBadge';

export function RoomCard({
  room,
  isRecommended = false,
  onBook,
  onInspect3D = null,
  bookingDisabled = false,
  disabledReason = '',
  submittingRoomId = null,
}) {
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0, scale: 1, glareX: 50, glareY: 50, active: false });

  const capacity = Number(room.room_capacity || 4);
  const currentMembers = Number(room.current_members || 0);
  const bedsCount = Number(room.available_beds ?? Math.max(0, capacity - currentMembers));
  const isFull = room.status === 'FULL' || bedsCount === 0;
  const isSubmitting = Number(submittingRoomId) === Number(room.id);

  const bedLabel = isFull
    ? 'FULL'
    : bedsCount === 1
    ? '1 BED AVAILABLE'
    : `${bedsCount} BEDS AVAILABLE`;

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const rotateY = (x - 0.5) * 10;
    const rotateX = (0.5 - y) * 10;
    setTilt({
      rotateX,
      rotateY,
      scale: 1.02,
      glareX: x * 100,
      glareY: y * 100,
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0, scale: 1, glareX: 50, glareY: 50, active: false });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: `perspective(1100px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) scale(${tilt.scale})`,
        transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease',
        transformStyle: 'preserve-3d',
      }}
      className={`card-3d group relative flex flex-col overflow-hidden rounded-3xl ${
        isRecommended && !isFull
          ? 'ring-2 ring-orange-400/90 shadow-[0_8px_0_0_rgba(249,115,22,0.28),0_24px_48px_-12px_rgba(15,41,74,0.22)]'
          : ''
      }`}
    >
      {/* Dynamic 3D specular glare overlay */}
      <div
        className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
        style={{
          opacity: tilt.active ? 0.55 : 0,
          background: `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(255,255,255,0.45), transparent 55%)`,
        }}
      />

      {/* Isometric 3D Room Diorama Stage */}
      <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-blue-100 via-sky-50 to-slate-100">
        <img
          src={room.image_url || '/rooms/room-1.svg'}
          alt={`Room ${room.room_number}`}
          onError={(e) => {
            e.currentTarget.src = '/rooms/room-1.svg';
          }}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {/* Top Floating 3D Pills */}
        <div className="absolute inset-x-3.5 top-3.5 z-20 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/30 bg-[#0f294a]/90 px-3 py-1.5 text-xs font-extrabold tracking-wider text-white shadow-[0_3px_0_#071324] backdrop-blur-sm">
            ROOM {room.room_number}
          </span>
          <StatusBadge status={room.status} label={bedLabel} />
        </div>

        <div className="absolute bottom-3 right-3.5 z-20 flex items-center gap-1.5">
          {onInspect3D && (
            <button
              type="button"
              onClick={() => onInspect3D(room)}
              className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white/95 px-2.5 py-1 text-[11px] font-extrabold text-[#0f294a] shadow-[0_2px_0_rgba(15,41,74,0.2)] transition hover:-translate-y-0.5 hover:bg-blue-50"
              title="Inspect interactive 3D room model"
            >
              <Box className="h-3 w-3 text-blue-600" />
              360° 3D
            </button>
          )}
          <span className="rounded-full border border-white/80 bg-white/95 px-2.5 py-1 text-[11px] font-extrabold text-[#0f294a] shadow-sm backdrop-blur-sm">
            {room.sharing_type || `${capacity}-Sharing`}
          </span>
        </div>

        {isRecommended && !isFull && (
          <div className="absolute bottom-3 left-3.5 z-20 inline-flex items-center gap-1.5 rounded-full border border-orange-400 bg-gradient-to-b from-orange-400 to-orange-600 px-3 py-1 text-[11px] font-bold text-white shadow-[0_3px_0_#9a3412]">
            <Sparkles className="h-3 w-3" />
            Next In Order
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="relative z-20 flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight text-slate-900">
              {room.sharing_type || `${capacity}-Sharing`} • Room {room.room_number}
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Layers className="h-3.5 w-3.5 text-blue-600" />
              {room.floor || '1st Floor'}
              <span className="text-slate-300">•</span>
              <Wifi className="h-3.5 w-3.5 text-blue-500" />
              Wi-Fi Ready
            </p>
          </div>
          <div className="rounded-2xl border border-orange-200 bg-gradient-to-b from-orange-50 to-amber-50 px-3 py-1.5 text-right shadow-[0_2px_0_rgba(249,115,22,0.16),inset_0_1px_0_#fff]">
            <p className="flex items-center justify-end text-base font-extrabold text-orange-600">
              <IndianRupee className="h-4 w-4" />
              {Number(room.monthly_rent || 0).toLocaleString('en-IN')}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wide text-orange-600/80">
              / Month
            </p>
          </div>
        </div>

        {room.description && (
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
            {room.description}
          </p>
        )}

        {/* 3D Recessed Metrics Bar */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-blue-100 bg-gradient-to-b from-blue-50/70 to-slate-50 p-3 text-center shadow-[inset_0_2px_4px_rgba(15,41,74,0.06)]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Capacity</p>
            <p className="mt-0.5 text-sm font-extrabold text-slate-900">
              {capacity} {capacity === 1 ? 'Member' : 'Members'}
            </p>
          </div>
          <div className="border-x border-blue-200/70">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Current</p>
            <p className="mt-0.5 text-sm font-extrabold text-[#0f294a]">
              {currentMembers}/{capacity}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Available</p>
            <p
              className={`mt-0.5 text-sm font-extrabold ${
                isFull ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {bedsCount} {bedsCount === 1 ? 'Bed' : 'Beds'}
            </p>
          </div>
        </div>

        {/* 3D Extruded Bed Pods */}
        <div className="mt-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1.5 font-semibold">
              <Users className="h-3.5 w-3.5 text-blue-600" />
              3D Bed Pods
            </span>
            <span className="font-bold text-slate-700">
              {currentMembers} of {capacity} occupied
            </span>
          </div>
          <div
            className="mt-2 grid gap-2"
            style={{ gridTemplateColumns: `repeat(${capacity}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: capacity }, (_, slot) => {
              const occupied = slot < currentMembers;
              return (
                <div
                  key={slot}
                  className={`flex h-8 items-center justify-center rounded-xl border text-[10px] font-bold transition-transform duration-200 hover:-translate-y-0.5 ${
                    occupied
                      ? 'border-blue-700 bg-gradient-to-b from-[#163a66] to-[#0f294a] text-white shadow-[0_3px_0_#071324,inset_0_1px_0_rgba(255,255,255,0.3)]'
                      : 'border-blue-100 bg-gradient-to-b from-white to-blue-50/70 text-blue-400 shadow-[0_3px_0_#dbeafe,inset_0_1px_0_#fff]'
                  }`}
                  title={occupied ? `Bed ${slot + 1}: Occupied` : `Bed ${slot + 1}: Vacant`}
                >
                  <BedDouble className="h-4 w-4" />
                </div>
              );
            })}
          </div>
        </div>

        {room.amenities && (
          <p className="mt-3.5 text-[11px] text-slate-500">
            <span className="font-bold text-slate-700">Amenities:</span> {room.amenities}
          </p>
        )}

        {/* Tactile Action Buttons */}
        <div className="mt-auto grid grid-cols-12 gap-2 pt-4">
          {onInspect3D && (
            <button
              type="button"
              onClick={() => onInspect3D(room)}
              className="btn-3d-blue col-span-6 flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-bold"
            >
              View Details
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={bookingDisabled || isSubmitting}
            onClick={() => onBook(room)}
            title={disabledReason || `Book ${room.sharing_type} stay with date & duration`}
            className={`${onInspect3D ? 'col-span-6' : 'col-span-12'} flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2.5 text-xs font-extrabold ${
              bookingDisabled
                ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 shadow-[0_2px_0_#cbd5e1]'
                : 'btn-3d-orange'
            }`}
          >
            {isFull && !bookingDisabled ? <Ban className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            {isSubmitting
              ? 'Sending...'
              : bookingDisabled
              ? disabledReason || 'Unavailable'
              : isFull
              ? 'Future Dates'
              : 'Book Now'}
          </button>
        </div>
      </div>
    </div>
  );
}
