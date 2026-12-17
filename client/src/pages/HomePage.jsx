import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AirVent,
  ArrowRight,
  ArrowUpDown,
  BedDouble,
  Box,
  Building2,
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  Download,
  Droplets,
  IndianRupee,
  LayoutDashboard,
  Mail,
  Phone,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  Utensils,
  Wallet,
  WashingMachine,
  Wifi,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { RoomCard } from '../components/RoomCard';
import { Room3DViewer } from '../components/Room3DViewer';
import { Building3DViewer } from '../components/Building3DViewer';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { Toast } from '../components/Toast';
import {
  SHARING_TYPES,
  STAY_DURATIONS,
  DURATION_PRICE_KEY,
  getTodayDateString,
  calculateLeavingDate,
  formatDisplayDate,
  formatDaysRemainingLabel,
} from '../utils/dates';

const HERO_STATS_STRIP = [
  { label: '1–5 Sharing', sub: 'Flexible PG Rooms', icon: BedDouble },
  { label: 'Live Occupancy', sub: 'Real-Time Bed Sync', icon: Users },
  { label: '24/7 Security', sub: 'Safe & Verified Stay', icon: ShieldCheck },
  { label: '100% Trusted', sub: 'Admin Approved', icon: CheckCircle2 },
];

const AMENITY_CARDS = [
  {
    title: 'Free High-Speed Wi-Fi',
    desc: 'Dedicated fiber internet on every floor for study & work.',
    icon: Wifi,
  },
  {
    title: '24/7 Security',
    desc: 'Biometric main entry & round-the-clock warden supervision.',
    icon: Shield,
  },
  {
    title: 'CCTV Surveillance',
    desc: 'HD camera coverage across corridors, lobbies, and entry gates.',
    icon: Camera,
  },
  {
    title: 'Healthy Food',
    desc: 'Fresh 4-time hygienic dining included with rotating daily menu.',
    icon: Utensils,
  },
  {
    title: 'Laundry Service',
    desc: 'Automatic washing machines & covered drying area on premises.',
    icon: WashingMachine,
  },
  {
    title: 'Power Backup',
    desc: 'Uninterrupted electricity & inverter backup for rooms and Wi-Fi.',
    icon: Zap,
  },
  {
    title: 'AC & Ventilated',
    desc: 'Spacious architectural layouts with natural light & cooling.',
    icon: AirVent,
  },
  {
    title: 'RO Drinking Water',
    desc: '24/7 chilled and normal purified RO drinking water dispensers.',
    icon: Droplets,
  },
];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function BookingStatusStepper({ booking }) {
  const status = String(booking?.booking_status || '').toUpperCase();
  const isRejected = status === 'REJECTED' || status === 'CANCELLED';
  const todayStr = getTodayDateString();
  const isOngoing =
    status === 'APPROVED' &&
    booking?.joining_date <= todayStr &&
    booking?.leaving_date > todayStr;
  const isCompleted = status === 'APPROVED' && booking?.leaving_date <= todayStr;

  const steps = isRejected
    ? [
        { label: 'Booked', done: true },
        { label: status === 'CANCELLED' ? 'Cancelled' : 'Rejected', failed: true },
      ]
    : [
        { label: 'Booked', done: true },
        { label: 'Confirmed', done: status === 'APPROVED', active: status === 'PENDING' },
        {
          label: isCompleted ? 'Completed' : 'Ongoing',
          done: isOngoing || isCompleted,
          active: status === 'APPROVED' && !isOngoing && !isCompleted,
        },
      ];

  return (
    <div className="mt-3 rounded-2xl border border-blue-100 bg-white p-3">
      <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
        Booking Status Progress
      </p>
      <div className="flex items-center justify-between gap-2">
        {steps.map((step, idx) => (
          <div key={step.label} className="flex flex-1 items-center">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                  step.failed
                    ? 'bg-rose-600 text-white'
                    : step.done
                    ? 'bg-[#0f294a] text-white shadow-[0_2px_8px_rgba(15,41,74,0.35)]'
                    : step.active
                    ? 'border-2 border-orange-500 bg-orange-50 text-orange-600'
                    : 'border border-slate-200 bg-slate-100 text-slate-400'
                }`}
              >
                {step.failed ? (
                  <XCircle className="h-3.5 w-3.5" />
                ) : step.done ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <span className="h-2 w-2 rounded-full bg-current" />
                )}
              </div>
              <span className="mt-1 text-[10px] font-bold text-slate-700">{step.label}</span>
            </div>
            {idx < steps.length - 1 && (
              <div
                className={`mx-1.5 -mt-4 h-0.5 flex-1 rounded-full ${
                  step.done ? 'bg-[#0f294a]' : 'bg-slate-200'
                }`}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ModalStepProgress({ step }) {
  const labels = ['1. Dates', '2. Guest', '3. Summary', '4. Payment', '5. Confirm'];
  return (
    <div className="mb-5 grid grid-cols-5 gap-1.5 rounded-2xl border border-blue-100 bg-blue-50/70 p-2">
      {labels.map((label, idx) => {
        const stepNum = idx + 1;
        const done = step > stepNum;
        const current = step === stepNum;
        return (
          <div
            key={label}
            className={`rounded-xl px-1.5 py-1.5 text-center text-[10px] font-extrabold transition sm:text-[11px] ${
              current
                ? 'bg-[#0f294a] text-white shadow-sm'
                : done
                ? 'bg-orange-100 text-orange-700'
                : 'text-slate-400'
            }`}
          >
            {label}
          </div>
        );
      })}
    </div>
  );
}

export function HomePage() {
  const { user } = useAuth();

  const todayStr = getTodayDateString();
  const [todayYear, todayMonth] = todayStr.split('-').map(Number);

  const [catalog, setCatalog] = useState({
    rooms: [],
    pricing: [],
    foodTimings: [],
    paymentSettings: {
      upi_id: '',
      payee_name: 'PG Booking',
      qr_image_url: null,
      payment_instructions:
        'Scan the QR code with any UPI app (GPay, PhonePe, Paytm) and enter your Transaction / UTR ID below.',
      accept_pay_at_pg: true,
    },
    totalRooms: 0,
    nextAvailableRoom: null,
  });
  const [loading, setLoading] = useState(true);
  const [selectedSharingFilter, setSelectedSharingFilter] = useState('ALL');
  const [roomSortBy, setRoomSortBy] = useState('default');
  const [heroViewMode, setHeroViewMode] = useState('building');

  const [calendarMonth, setCalendarMonth] = useState({
    year: todayYear,
    month: todayMonth - 1,
  });

  // Booking Modal (Step 1: Dates -> Step 2: Guest Info -> Step 3: Summary -> Step 4: Payment -> Step 5: Confirmed)
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState(1);
  const [bookingForm, setBookingForm] = useState({
    sharing_type: '2-Sharing',
    joining_date: todayStr,
    stay_duration: '1 Month',
    full_name: '',
    email: '',
    phone: '',
    notes: '',
    payment_method: 'UPI_QR',
    payment_reference: '',
  });
  const [availabilityCheck, setAvailabilityCheck] = useState({
    loading: false,
    data: null,
    error: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [confirmedReceipt, setConfirmedReceipt] = useState(null);
  const [bookingAnimationTick, setBookingAnimationTick] = useState(0);

  // Room Details & 360° 3D Modal (Panel 3)
  const [inspectRoom, setInspectRoom] = useState(null);

  // Public Booking Status Lookup
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResults, setLookupResults] = useState(null);

  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/public/catalog');
      setCatalog({
        rooms: res.rooms || [],
        pricing: res.pricing || [],
        foodTimings: res.foodTimings || [],
        paymentSettings: res.paymentSettings || {
          upi_id: '',
          payee_name: 'PG Booking',
          qr_image_url: null,
          payment_instructions:
            'Scan the QR code with any UPI app (GPay, PhonePe, Paytm) and enter your Transaction / UTR ID below.',
          accept_pay_at_pg: true,
        },
        totalRooms: res.totalRooms || 0,
        nextAvailableRoom: res.nextAvailableRoom || null,
      });
    } catch (err) {
      showToast(err.message || 'Unable to load PG catalog.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const pricingMap = useMemo(() => {
    const map = {};
    for (const p of catalog.pricing) {
      map[p.sharing_type] = p;
    }
    return map;
  }, [catalog.pricing]);

  const calculatedLeavingDate = useMemo(
    () => calculateLeavingDate(bookingForm.joining_date, bookingForm.stay_duration),
    [bookingForm.joining_date, bookingForm.stay_duration]
  );

  const currentPrice = useMemo(() => {
    const row = pricingMap[bookingForm.sharing_type];
    if (!row) return 0;
    return Number(row[DURATION_PRICE_KEY[bookingForm.stay_duration]] || 0);
  }, [pricingMap, bookingForm.sharing_type, bookingForm.stay_duration]);

  // Live availability check against Supabase backend
  useEffect(() => {
    if (!bookingForm.joining_date || bookingForm.joining_date < todayStr) {
      setAvailabilityCheck({
        loading: false,
        data: null,
        error: 'Past joining dates are not allowed.',
      });
      return;
    }

    let cancelled = false;
    setAvailabilityCheck((prev) => ({ ...prev, loading: true, error: '' }));

    const params = new URLSearchParams({
      sharing_type: bookingForm.sharing_type,
      joining_date: bookingForm.joining_date,
      stay_duration: bookingForm.stay_duration,
    });

    api
      .get(`/public/check-availability?${params.toString()}`)
      .then((res) => {
        if (!cancelled) {
          setAvailabilityCheck({ loading: false, data: res, error: '' });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAvailabilityCheck({
            loading: false,
            data: null,
            error: err.message || 'Could not check availability.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bookingForm.sharing_type, bookingForm.joining_date, bookingForm.stay_duration, todayStr]);

  const filteredAndSortedRooms = useMemo(() => {
    const base =
      selectedSharingFilter === 'ALL'
        ? [...catalog.rooms]
        : catalog.rooms.filter((r) => r.sharing_type === selectedSharingFilter);

    if (roomSortBy === 'price_asc') {
      base.sort((a, b) => Number(a.monthly_rent || 0) - Number(b.monthly_rent || 0));
    } else if (roomSortBy === 'price_desc') {
      base.sort((a, b) => Number(b.monthly_rent || 0) - Number(a.monthly_rent || 0));
    } else if (roomSortBy === 'available_first') {
      base.sort((a, b) => Number(b.available_beds || 0) - Number(a.available_beds || 0));
    }
    return base;
  }, [catalog.rooms, selectedSharingFilter, roomSortBy]);

  const preview3DRoom = useMemo(() => {
    const matched = availabilityCheck.data?.assignedRoom;
    if (matched) return matched;
    return (
      catalog.rooms.find((r) => r.sharing_type === bookingForm.sharing_type) || {
        sharing_type: bookingForm.sharing_type,
        room_capacity: parseInt(bookingForm.sharing_type, 10) || 2,
        current_members: 0,
        room_number: '',
      }
    );
  }, [availabilityCheck.data, catalog.rooms, bookingForm.sharing_type]);

  const calendarDays = useMemo(() => {
    const { year, month } = calendarMonth;
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= totalDaysInMonth; d += 1) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        day: d,
        dateStr,
        isPast: dateStr < todayStr,
        isSelected: dateStr === bookingForm.joining_date,
        inRange:
          bookingForm.joining_date &&
          calculatedLeavingDate &&
          dateStr > bookingForm.joining_date &&
          dateStr < calculatedLeavingDate,
      });
    }
    return cells;
  }, [calendarMonth, todayStr, bookingForm.joining_date, calculatedLeavingDate]);

  const shiftCalendarMonth = (delta) => {
    setCalendarMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const openBookModal = (sharingType = null, initialStep = 1) => {
    if (sharingType) {
      setBookingForm((prev) => ({ ...prev, sharing_type: sharingType }));
    }
    setConfirmedReceipt(null);
    setModalStep(initialStep);
    setBookingModalOpen(true);
  };

  const handleConfirmBooking = async () => {
    if (!availabilityCheck.data?.available) {
      showToast(
        availabilityCheck.data?.message || 'No rooms available for the selected dates.',
        'error'
      );
      return;
    }

    if (bookingForm.payment_method === 'UPI_QR' && bookingForm.payment_reference.trim().length < 4) {
      showToast('Please enter your UPI Transaction ID / UTR reference after scanning the QR.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/public/bookings', {
        sharing_type: bookingForm.sharing_type,
        joining_date: bookingForm.joining_date,
        stay_duration: bookingForm.stay_duration,
        full_name: bookingForm.full_name,
        email: bookingForm.email,
        phone: bookingForm.phone,
        notes: bookingForm.notes,
        payment_method: bookingForm.payment_method,
        payment_reference:
          bookingForm.payment_method === 'UPI_QR' ? bookingForm.payment_reference.trim() : null,
      });
      setConfirmedReceipt(res.booking);
      setModalStep(5);
      setBookingAnimationTick((t) => t + 1);
      setLookupQuery(bookingForm.email);
      setBookingForm((prev) => ({ ...prev, payment_reference: '' }));
      showToast(res.message, 'success');
      await loadCatalog();
    } catch (err) {
      showToast(err.message || 'Booking request failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadReceipt = () => {
    if (!confirmedReceipt) return;
    const receiptText = [
      'PG BOOKING - STAY CONFIRMATION RECEIPT',
      '======================================',
      `Booking ID      : #${confirmedReceipt.id}`,
      `Status          : ${confirmedReceipt.booking_status}`,
      `Guest Name      : ${confirmedReceipt.user_name}`,
      `Room & Sharing  : Room ${confirmedReceipt.room_number} (${confirmedReceipt.sharing_type})`,
      `Joining Date    : ${formatDisplayDate(confirmedReceipt.joining_date)}`,
      `Leaving Date    : ${formatDisplayDate(confirmedReceipt.leaving_date)}`,
      `Stay Duration   : ${confirmedReceipt.stay_duration}`,
      `Saved Amount    : INR ${Number(confirmedReceipt.total_price).toLocaleString('en-IN')}`,
      `Payment Method  : ${confirmedReceipt.payment_method === 'UPI_QR' ? 'UPI / QR Code' : 'Pay at PG Desk'}`,
      `Payment Status  : ${confirmedReceipt.payment_status || 'PENDING'}`,
      ...(confirmedReceipt.payment_reference
        ? [`UPI Reference   : ${confirmedReceipt.payment_reference}`]
        : []),
      '======================================',
      'Submitted to PG Administrator for room approval.',
    ].join('\n');

    const blob = new Blob([receiptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PG-Booking-Receipt-${confirmedReceipt.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLookupStatus = async (e) => {
    e.preventDefault();
    if (!lookupQuery.trim()) return;
    setLookupLoading(true);
    try {
      const res = await api.get(
        `/public/bookings/lookup?query=${encodeURIComponent(lookupQuery.trim())}`
      );
      setLookupResults(res.bookings || []);
    } catch (err) {
      showToast(err.message || 'Could not search booking status.', 'error');
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <div id="top" className="bg-spatial-light relative min-h-screen overflow-hidden">
      {/* Ambient Ice Blue & Warm Sunset Glows */}
      <div className="animate-orb-slow pointer-events-none fixed -left-28 top-16 h-96 w-96 rounded-full bg-blue-300/25 blur-3xl" />
      <div className="animate-orb-slow pointer-events-none fixed -right-28 bottom-12 h-96 w-96 rounded-full bg-orange-300/20 blur-3xl" />

      {/* Top Navigation Bar (Navy + Orange Brand) */}
      <header className="sticky top-0 z-40 border-b border-blue-100 bg-white/92 shadow-[0_6px_26px_-10px_rgba(15,41,74,0.12)] backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3">
            <div className="icon-cube-blue flex h-11 w-11 items-center justify-center rounded-2xl text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-[#0f294a] sm:text-lg">
                PG Booking
              </span>
              <span className="block text-[11px] font-semibold text-orange-600">
                Stay Better. Live Happier.
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 rounded-2xl border border-blue-100 bg-blue-50/70 p-1 lg:flex">
            <a
              href="#top"
              className="rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#0f294a] shadow-sm"
            >
              Home
            </a>
            <a
              href="#rooms"
              className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-[#0f294a]"
            >
              Rooms
            </a>
            <a
              href="#compare"
              className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-[#0f294a]"
            >
              Compare
            </a>
            <a
              href="#amenities"
              className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-[#0f294a]"
            >
              Amenities
            </a>
            <a
              href="#food-timings"
              className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-[#0f294a]"
            >
              Food Timings
            </a>
            <a
              href="#about"
              className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-[#0f294a]"
            >
              About
            </a>
            <a
              href="#track-booking"
              className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-[#0f294a]"
            >
              Track
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setStatusModalOpen(true)}
              className="btn-3d-slate inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold lg:hidden"
            >
              <Search className="h-3.5 w-3.5 text-[#0f294a]" />
              Track
            </button>
            <button
              type="button"
              onClick={() => openBookModal(bookingForm.sharing_type, 1)}
              className="btn-3d-orange inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-extrabold sm:px-5 sm:py-2.5 sm:text-sm"
            >
              <CalendarPlus className="h-4 w-4" />
              Book the Room
            </button>
            <Link
              to={user?.role === 'ADMIN' ? '/admin' : '/admin/login'}
              className="btn-3d-blue inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold sm:py-2.5"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-orange-400" />
              {user?.role === 'ADMIN' ? 'Admin Panel' : 'Admin'}
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl space-y-16 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {/* PANEL 1: HERO SECTION */}
        <section className="space-y-6">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            {/* Hero Left Copy */}
            <div className="space-y-5 lg:col-span-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white/95 px-3.5 py-1.5 text-xs font-bold text-[#0f294a] shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-orange-500" />
                3D PG Experience • 1 to 5 Sharing
              </div>

              <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-[#0f294a] sm:text-5xl">
                Find Your{' '}
                <span className="block">
                  Perfect{' '}
                  <span className="bg-gradient-to-r from-orange-500 to-amber-500 bg-clip-text text-transparent">
                    PG Room
                  </span>
                </span>
              </h1>

              <p className="text-sm font-bold tracking-wide text-slate-700 sm:text-base">
                Safe • Affordable • Comfortable
              </p>

              <p className="text-sm leading-relaxed text-slate-600">
                Modern PG rooms with interactive 360° 3D layouts, live bed occupancy, daily food
                timings, and instant guest booking without needing any customer account.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#rooms"
                  className="btn-3d-blue inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
                >
                  Explore Rooms
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="#3d-preview"
                  className="btn-3d-slate inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold"
                >
                  <Box className="h-4 w-4 text-orange-500" />
                  360° Room Tour
                </a>
              </div>
            </div>

            {/* Hero Right: Interactive Blender 3D Building + Room Floorplan Switcher */}
            <div className="relative lg:col-span-7">
              <div className="card-3d relative rounded-[30px] p-3 sm:p-4">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setHeroViewMode('building')}
                      className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-extrabold transition ${
                        heroViewMode === 'building'
                          ? 'bg-orange-500 text-white shadow-sm'
                          : 'bg-blue-50 text-[#0f294a] hover:bg-blue-100'
                      }`}
                    >
                      <Building2 className="h-3 w-3" />
                      Building 3D
                    </button>
                    {SHARING_TYPES.map((st) => {
                      const active =
                        heroViewMode === 'room' && bookingForm.sharing_type === st.value;
                      return (
                        <button
                          key={st.value}
                          type="button"
                          onClick={() => {
                            setHeroViewMode('room');
                            setBookingForm((prev) => ({ ...prev, sharing_type: st.value }));
                          }}
                          className={`rounded-xl px-2.5 py-1 text-[11px] font-extrabold transition ${
                            active
                              ? 'bg-[#0f294a] text-white shadow-sm'
                              : 'bg-blue-50 text-[#0f294a] hover:bg-blue-100'
                          }`}
                        >
                          {st.value}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs font-extrabold text-orange-600">
                    ₹{currentPrice.toLocaleString('en-IN')} / {bookingForm.stay_duration}
                  </span>
                </div>

                {heroViewMode === 'building' ? (
                  <Building3DViewer
                    modelUrl="/models/pg-hero-building.glb?v=2"
                    heightClass="h-72 sm:h-[360px]"
                    totalRooms={catalog.totalRooms}
                  />
                ) : (
                  <Room3DViewer
                    sharingType={preview3DRoom.sharing_type}
                    roomCapacity={preview3DRoom.room_capacity}
                    occupiedCount={preview3DRoom.current_members}
                    roomNumber={preview3DRoom.room_number}
                    heightClass="h-72 sm:h-[360px]"
                    bookingAnimationTick={bookingAnimationTick}
                  />
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <span className="font-bold text-[#0f294a]">{catalog.totalRooms} Live Rooms</span>
                    <span>•</span>
                    <span>
                      {catalog.totalRooms === 0
                        ? 'Add real rooms in Admin Console'
                        : availabilityCheck.data?.available
                        ? `Next Auto-Assign: Room ${availabilityCheck.data.assignedRoom?.room_number}`
                        : availabilityCheck.data?.message || 'Checking dates...'}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-1 text-xs font-extrabold text-white shadow">
                    Built in Blender 5.3
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* HERO BOTTOM STATS & TRUST STRIP (Panel 1) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {HERO_STATS_STRIP.map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="card-3d flex items-center gap-3 rounded-2xl px-4 py-3"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#0f294a]">{stat.label}</p>
                    <p className="text-[11px] font-medium text-slate-500">{stat.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* FLOATING QUICK BOOKING BAR */}
          <div className="card-3d rounded-3xl p-4 sm:p-5">
            <div className="grid grid-cols-1 items-end gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-3">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-600">
                  <BedDouble className="h-3.5 w-3.5 text-orange-500" />
                  Sharing Type
                </label>
                <select
                  value={bookingForm.sharing_type}
                  onChange={(e) =>
                    setBookingForm((p) => ({ ...p, sharing_type: e.target.value }))
                  }
                  className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                >
                  {SHARING_TYPES.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.value} ({st.capacity} {st.capacity === 1 ? 'Bed' : 'Beds'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-600">
                  <Calendar className="h-3.5 w-3.5 text-orange-500" />
                  Joining Date
                </label>
                <input
                  type="date"
                  min={todayStr}
                  value={bookingForm.joining_date}
                  onChange={(e) =>
                    setBookingForm((p) => ({ ...p, joining_date: e.target.value }))
                  }
                  className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                />
              </div>

              <div className="lg:col-span-3">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-600">
                  <Clock className="h-3.5 w-3.5 text-orange-500" />
                  Stay Duration
                </label>
                <select
                  value={bookingForm.stay_duration}
                  onChange={(e) =>
                    setBookingForm((p) => ({ ...p, stay_duration: e.target.value }))
                  }
                  className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                >
                  {STAY_DURATIONS.map((duration) => (
                    <option key={duration} value={duration}>
                      {duration} (Ends{' '}
                      {formatDisplayDate(calculateLeavingDate(bookingForm.joining_date, duration))})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3">
                <button
                  type="button"
                  onClick={() =>
                    openBookModal(bookingForm.sharing_type, availabilityCheck.data?.available ? 2 : 1)
                  }
                  className="btn-3d-orange flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
                >
                  <Search className="h-4 w-4" />
                  {availabilityCheck.data?.available
                    ? `Book • ₹${Number(availabilityCheck.data.total_price).toLocaleString('en-IN')}`
                    : 'Search & Book'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* PANEL 2: EXPLORE OUR ROOMS */}
        <section id="rooms" className="space-y-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#0f294a] sm:text-3xl">
                Explore Our Rooms
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Choose the best room that fits your need — 1-Sharing through 5-Sharing.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {['ALL', ...SHARING_TYPES.map((s) => s.value)].map((tab) => {
                const active = selectedSharingFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSelectedSharingFilter(tab)}
                    className={`rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                      active ? 'btn-3d-blue' : 'btn-3d-slate'
                    }`}
                  >
                    {tab === 'ALL' ? 'All' : tab}
                  </button>
                );
              })}

              <div className="relative ml-1">
                <ArrowUpDown className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-orange-500" />
                <select
                  value={roomSortBy}
                  onChange={(e) => setRoomSortBy(e.target.value)}
                  aria-label="Sort rooms"
                  className="input-3d rounded-2xl py-2 pl-8 pr-3 text-xs font-bold text-[#0f294a] outline-none"
                >
                  <option value="default">Sort: Sequential Order</option>
                  <option value="price_asc">Sort: Low to High</option>
                  <option value="price_desc">Sort: High to Low</option>
                  <option value="available_first">Most Beds Available</option>
                </select>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="card-3d h-96 animate-pulse rounded-3xl bg-white/80" />
              ))}
            </div>
          ) : filteredAndSortedRooms.length === 0 ? (
            <div className="card-3d rounded-3xl p-10 text-center text-sm text-slate-600">
              <p className="font-bold text-[#0f294a]">
                {catalog.rooms.length === 0
                  ? 'No PG rooms added yet.'
                  : `No rooms configured for ${selectedSharingFilter} yet.`}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sign in to the Admin Console to add your live rooms and start accepting bookings.
              </p>
              <Link
                to={user?.role === 'ADMIN' ? '/admin/rooms' : '/admin/login'}
                className="btn-3d-orange mt-4 inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-extrabold"
              >
                <LayoutDashboard className="h-4 w-4" />
                {user?.role === 'ADMIN' ? 'Add Rooms in Manage Rooms' : 'Admin Login to Add Rooms'}
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredAndSortedRooms.map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  isRecommended={Number(catalog.nextAvailableRoom?.id) === Number(room.id)}
                  onBook={(r) => openBookModal(r.sharing_type, 1)}
                  onInspect3D={(r) => setInspectRoom(r)}
                />
              ))}
            </div>
          )}
        </section>

        {/* PANEL 5: COMPARE ROOMS MATRIX (1–5 Sharing with Warm Orange "Popular" Card) */}
        <section id="compare" className="space-y-6">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-[#0f294a] sm:text-3xl">
              Compare Rooms
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Find the best option for you — compare 1-Sharing through 5-Sharing tariffs &amp; beds.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {SHARING_TYPES.map((st) => {
              const p = pricingMap[st.value];
              const isPopular = st.value === '2-Sharing';
              return (
                <div
                  key={st.value}
                  className={`card-3d card-3d-hover relative flex flex-col rounded-3xl p-5 ${
                    isPopular ? 'ring-2 ring-orange-400 shadow-[0_14px_34px_-10px_rgba(249,115,22,0.28)]' : ''
                  }`}
                >
                  {isPopular && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-0.5 text-[10px] font-extrabold text-white shadow">
                      Popular
                    </span>
                  )}

                  <div className="border-b border-blue-100 pb-3 text-center">
                    <h3 className="text-base font-extrabold text-[#0f294a]">{st.value}</h3>
                    <p className="mt-1 flex items-baseline justify-center text-2xl font-extrabold text-orange-600">
                      <IndianRupee className="h-4 w-4 self-center" />
                      {Number(p?.price_month || 0).toLocaleString('en-IN')}
                      <span className="ml-1 text-[11px] font-semibold text-slate-500">/mo</span>
                    </p>
                  </div>

                  <div className="mt-3 flex-1 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Beds</span>
                      <span className="font-extrabold text-[#0f294a]">{st.capacity}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>1 Day</span>
                      <span className="font-bold text-slate-800">
                        ₹{Number(p?.price_day || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>1 Week</span>
                      <span className="font-bold text-slate-800">
                        ₹{Number(p?.price_week || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>1 Year</span>
                      <span className="font-bold text-slate-800">
                        ₹{Number(p?.price_year || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Wi-Fi &amp; Food</span>
                      <Check className="h-4 w-4 text-emerald-600" />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openBookModal(st.value, 1)}
                    className={`mt-5 flex w-full items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-extrabold ${
                      isPopular ? 'btn-3d-orange' : 'btn-3d-blue'
                    }`}
                  >
                    Choose {st.value.split('-')[0]}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* PANEL 4: DEDICATED 360° ROOM TOUR */}
        <section id="3d-preview">
          <div className="card-3d-dark overflow-hidden rounded-[32px] p-6 text-white sm:p-8">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-400/40 bg-orange-500/20 px-3 py-1 text-xs font-bold text-orange-300">
                  <Box className="h-3.5 w-3.5 text-orange-400" />
                  360° Room Tour
                </span>
                <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                  Inspect Every Corner in 360° 3D
                </h2>
                <p className="text-sm leading-relaxed text-slate-200">
                  Drag to rotate 360°, zoom in (+) or out (-), and switch camera presets between
                  Isometric, Interior, and Floorplan views across all 1–5 sharing rooms.
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  {SHARING_TYPES.map((st) => {
                    const active = bookingForm.sharing_type === st.value;
                    return (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() =>
                          setBookingForm((prev) => ({ ...prev, sharing_type: st.value }))
                        }
                        className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                          active
                            ? 'bg-orange-500 text-white shadow-lg'
                            : 'border border-blue-400/40 bg-[#163a66] text-white hover:bg-[#1e4d86]'
                        }`}
                      >
                        {st.value}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => openBookModal(bookingForm.sharing_type, 1)}
                    className="btn-3d-orange inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-xs font-extrabold"
                  >
                    Book {bookingForm.sharing_type} Now
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7">
                <Room3DViewer
                  sharingType={preview3DRoom.sharing_type}
                  roomCapacity={preview3DRoom.room_capacity}
                  occupiedCount={preview3DRoom.current_members}
                  roomNumber={preview3DRoom.room_number}
                  heightClass="h-80 sm:h-96"
                  bookingAnimationTick={bookingAnimationTick}
                />
              </div>
            </div>
          </div>
        </section>

        {/* INTERACTIVE ROOM AVAILABILITY CALENDAR */}
        <section id="availability" className="space-y-6">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-[#0f294a]">
              <CalendarCheck2 className="h-3.5 w-3.5 text-orange-500" />
              Live Date Availability Check
            </span>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#0f294a] sm:text-3xl">
              Room Availability Calendar
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Pick a joining date to check live Supabase bed availability and auto-assigned room.
            </p>
          </div>

          <div className="card-3d grid grid-cols-1 gap-6 rounded-3xl p-5 sm:p-7 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-[#0f294a]">
                  {MONTH_NAMES[calendarMonth.month]} {calendarMonth.year}
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => shiftCalendarMonth(-1)}
                    className="btn-3d-slate rounded-xl p-2"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="h-4 w-4 text-[#0f294a]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftCalendarMonth(1)}
                    className="btn-3d-slate rounded-xl p-2"
                    aria-label="Next month"
                  >
                    <ChevronRight className="h-4 w-4 text-[#0f294a]" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase text-slate-400">
                {WEEKDAYS.map((wd) => (
                  <div key={wd} className="py-1">
                    {wd}
                  </div>
                ))}
              </div>

              <div className="mt-1 grid grid-cols-7 gap-1.5">
                {calendarDays.map((cell, idx) =>
                  !cell ? (
                    <div key={`empty-${idx}`} className="h-10" />
                  ) : (
                    <button
                      key={cell.dateStr}
                      type="button"
                      disabled={cell.isPast}
                      onClick={() =>
                        setBookingForm((prev) => ({ ...prev, joining_date: cell.dateStr }))
                      }
                      className={`flex h-10 flex-col items-center justify-center rounded-xl text-xs font-bold transition ${
                        cell.isPast
                          ? 'cursor-not-allowed bg-slate-50 text-slate-300'
                          : cell.isSelected
                          ? 'bg-[#0f294a] text-white shadow-[0_4px_12px_rgba(15,41,74,0.35)]'
                          : cell.inRange
                          ? 'bg-orange-100 text-orange-800'
                          : 'bg-blue-50/60 text-slate-700 hover:bg-blue-100'
                      }`}
                    >
                      <span>{cell.day}</span>
                      {!cell.isPast && (
                        <span
                          className={`mt-0.5 h-1 w-1 rounded-full ${
                            cell.isSelected ? 'bg-orange-400' : 'bg-emerald-500'
                          }`}
                        />
                      )}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-3xl border border-blue-100 bg-blue-50/55 p-6 lg:col-span-5">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                      Sharing
                    </label>
                    <select
                      value={bookingForm.sharing_type}
                      onChange={(e) =>
                        setBookingForm((p) => ({ ...p, sharing_type: e.target.value }))
                      }
                      className="input-3d w-full rounded-xl px-2.5 py-2 text-xs font-bold outline-none"
                    >
                      {SHARING_TYPES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.value}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase text-slate-500">
                      Duration
                    </label>
                    <select
                      value={bookingForm.stay_duration}
                      onChange={(e) =>
                        setBookingForm((p) => ({ ...p, stay_duration: e.target.value }))
                      }
                      className="input-3d w-full rounded-xl px-2.5 py-2 text-xs font-bold outline-none"
                    >
                      {STAY_DURATIONS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col items-center rounded-2xl bg-white p-5 text-center shadow-sm">
                  {availabilityCheck.loading ? (
                    <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-200 border-t-[#0f294a]" />
                  ) : availabilityCheck.data?.available ? (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                      <CheckCircle2 className="h-7 w-7" />
                    </div>
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                      <XCircle className="h-7 w-7" />
                    </div>
                  )}

                  <h4 className="mt-3 text-base font-extrabold text-[#0f294a]">
                    {availabilityCheck.loading
                      ? 'Checking Supabase Availability...'
                      : availabilityCheck.data?.available
                      ? `Room Available on ${formatDisplayDate(bookingForm.joining_date)}`
                      : availabilityCheck.data?.message || 'No Rooms Available'}
                  </h4>

                  <p className="mt-1 text-xs text-slate-500">
                    {bookingForm.sharing_type} • {bookingForm.stay_duration} (Leaving{' '}
                    {formatDisplayDate(calculatedLeavingDate)})
                  </p>

                  {availabilityCheck.data?.available && (
                    <div className="mt-3 flex items-center gap-3 rounded-xl bg-orange-50 px-4 py-2 text-xs font-extrabold text-orange-700">
                      <span>Room {availabilityCheck.data.assignedRoom?.room_number}</span>
                      <span>•</span>
                      <span>
                        ₹{Number(availabilityCheck.data.total_price).toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={!availabilityCheck.data?.available}
                onClick={() => openBookModal(bookingForm.sharing_type, 2)}
                className="btn-3d-orange mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold disabled:opacity-50"
              >
                Book Selected Dates
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        {/* PANEL 10 & 12: OUR AMENITIES */}
        <section id="amenities" className="space-y-6">
          <div className="text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-[#0f294a]">
              <Sparkles className="h-3.5 w-3.5 text-orange-500" />
              For a Better Living Experience
            </span>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#0f294a] sm:text-3xl">
              Our Amenities
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Everything you need for a safe, hygienic, and comfortable PG stay.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {AMENITY_CARDS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="card-3d card-3d-hover flex flex-col items-center rounded-3xl p-5 text-center"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-orange-50 text-[#0f294a] shadow-inner">
                    <Icon className="h-6 w-6 text-blue-700" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-extrabold text-[#0f294a]">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* FOOD TIMINGS SECTION */}
        <section id="food-timings" className="space-y-6">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
                <Utensils className="h-3.5 w-3.5" />
                Included Daily Dining
              </span>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#0f294a] sm:text-3xl">
                Food Timings &amp; Menu
              </h2>
            </div>
            <p className="text-xs font-semibold text-slate-500">
              Hygienic home-style meals served fresh 4 times daily
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {catalog.foodTimings.map((item) => (
              <div key={item.meal} className="card-3d card-3d-hover rounded-3xl p-5">
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
                    {item.meal.toLowerCase().includes('snack') ? (
                      <Coffee className="h-5 w-5" />
                    ) : (
                      <Utensils className="h-5 w-5" />
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#0f294a]">
                    <Clock className="h-3 w-3 text-orange-500" />
                    {item.time}
                  </span>
                </div>
                <h3 className="mt-3.5 text-base font-extrabold text-[#0f294a]">{item.meal}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.menu}</p>
              </div>
            ))}
          </div>
        </section>

        {/* PANEL 13: ABOUT US & TRACK YOUR BOOKING */}
        <section id="about" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* About Us Card */}
          <div className="card-3d flex flex-col justify-between rounded-3xl p-6 sm:p-8 lg:col-span-5">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#0f294a]">
                About Us
              </span>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#0f294a]">
                More than just a PG
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                We provide safe, comfortable, and affordable accommodation for students and working
                professionals across 1-Sharing to 5-Sharing rooms with transparent fixed pricing.
              </p>
              <div className="space-y-2 pt-2 text-xs font-bold text-[#0f294a]">
                <p className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-orange-500" />
                  1–5 Sharing Rooms with Sequential Allocation
                </p>
                <p className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-orange-500" />
                  4-Time Fresh Homely Dining Included
                </p>
                <p className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-orange-500" />
                  24/7 Warden Security &amp; Instant Admin Approval
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openBookModal(bookingForm.sharing_type, 1)}
              className="btn-3d-blue mt-6 inline-flex w-fit items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-extrabold"
            >
              Book Your Bed
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Track Your Booking Card */}
          <div
            id="track-booking"
            className="card-3d flex flex-col justify-between rounded-3xl p-6 sm:p-8 lg:col-span-7"
          >
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
                <Search className="h-3.5 w-3.5" />
                Check Booking Status
              </span>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#0f294a]">
                Track Your Booking
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                Enter your Booking ID, Email Address, or Phone number to check real-time Admin
                approval and room allocation status.
              </p>
              <form onSubmit={handleLookupStatus} className="flex gap-2 pt-1">
                <input
                  type="text"
                  required
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="Booking ID, email, or phone..."
                  className="input-3d flex-1 rounded-2xl px-3.5 py-2.5 text-sm outline-none"
                />
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="btn-3d-blue shrink-0 rounded-2xl px-4 py-2.5 text-xs font-extrabold sm:text-sm"
                >
                  {lookupLoading ? 'Checking...' : 'Track Status →'}
                </button>
              </form>
            </div>

            <div className="mt-4">
              {lookupResults ? (
                lookupResults.length === 0 ? (
                  <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-5 text-center text-xs text-slate-500">
                    No matching booking requests found for "{lookupQuery}".
                  </div>
                ) : (
                  <div className="space-y-3">
                    {lookupResults.slice(0, 2).map((b) => (
                      <div
                        key={b.id}
                        className="rounded-2xl border border-blue-100 bg-blue-50/45 p-4 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-[#0f294a]">
                            #{b.id} • Room {b.room_number} ({b.sharing_type})
                          </span>
                          <StatusBadge status={b.booking_status} />
                        </div>
                        <p className="mt-1 font-semibold text-slate-700">
                          {b.user_name} • {formatDisplayDate(b.joining_date)} →{' '}
                          {formatDisplayDate(b.leaving_date)} ({b.stay_duration})
                        </p>
                        <BookingStatusStepper booking={b} />
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="rounded-2xl border border-dashed border-blue-200 bg-blue-50/40 p-5 text-center text-xs text-slate-500">
                  Your booking progress (`Booked` → `Confirmed` → `Ongoing`) appears here after search.
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 mt-10 border-t border-blue-100 bg-white/85 py-6 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <p className="font-semibold text-[#0f294a]">
            PG Booking — Stay Better. Live Happier. • Live Supabase PostgreSQL
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setStatusModalOpen(true)}
              className="font-bold text-orange-600 hover:underline"
            >
              Track Booking
            </button>
            <Link to="/admin/login" className="font-bold text-[#0f294a] hover:text-orange-600">
              Admin Login →
            </Link>
          </div>
        </div>
      </footer>

      {/* PANEL 3: ROOM DETAILS & 360° 3D MODAL */}
      <Modal
        isOpen={Boolean(inspectRoom)}
        onClose={() => setInspectRoom(null)}
        title={`${inspectRoom?.sharing_type || 'PG'} — Room ${inspectRoom?.room_number || ''}`}
        subtitle={`₹${Number(inspectRoom?.monthly_rent || 0).toLocaleString('en-IN')} / Month • ${inspectRoom?.floor || '1st Floor'} • ${inspectRoom?.current_members}/${inspectRoom?.room_capacity} Occupied`}
        maxWidth="max-w-3xl"
      >
        {inspectRoom && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Room3DViewer
                sharingType={inspectRoom.sharing_type}
                roomCapacity={inspectRoom.room_capacity}
                occupiedCount={inspectRoom.current_members}
                roomNumber={inspectRoom.room_number}
                heightClass="h-72 sm:h-80"
                fallbackImage={inspectRoom.image_url}
              />
            </div>

            <div className="flex flex-col justify-between space-y-4 lg:col-span-5">
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-extrabold text-orange-600">
                    ₹{Number(inspectRoom.monthly_rent || 0).toLocaleString('en-IN')}
                    <span className="text-xs font-semibold text-slate-500"> / Month</span>
                  </span>
                  <StatusBadge status={inspectRoom.status} />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-2.5 font-bold text-[#0f294a]">
                    <BedDouble className="mb-1 h-4 w-4 text-orange-500" />
                    {inspectRoom.room_capacity} Beds Total
                  </div>
                  <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-2.5 font-bold text-[#0f294a]">
                    <Wifi className="mb-1 h-4 w-4 text-blue-600" />
                    High-Speed Wi-Fi
                  </div>
                </div>

                <div className="rounded-2xl border border-blue-100 bg-slate-50 p-3 text-xs">
                  <p className="font-extrabold text-[#0f294a]">About this Room</p>
                  <p className="mt-1 text-slate-600">{inspectRoom.description}</p>
                  <p className="mt-2 font-semibold text-slate-700">{inspectRoom.amenities}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const sType = inspectRoom.sharing_type;
                  setInspectRoom(null);
                  openBookModal(sType, 1);
                }}
                className="btn-3d-orange inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
              >
                Book Now
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* PANELS 6, 7 & 9: MULTI-STEP BOOKING MODAL WITH TOP PROGRESS BAR */}
      <Modal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        title={
          modalStep === 5
            ? `Booking #${confirmedReceipt?.id} Confirmed!`
            : modalStep === 4
            ? 'Payment Method & QR Scan'
            : modalStep === 3
            ? 'Booking Summary'
            : modalStep === 2
            ? 'Guest Information'
            : 'Select Room & Stay Dates'
        }
        subtitle={
          modalStep === 5
            ? 'Your room booking request and payment info have been sent to the PG Administrator.'
            : modalStep === 4
            ? 'Scan the PG QR code via any UPI app or choose Pay at PG Check-in.'
            : modalStep === 3
            ? 'Review your room, stay dates, and total amount before payment.'
            : modalStep === 2
            ? 'Enter guest contact details (no customer login required).'
            : 'Select sharing type (1–5), joining date, and stay duration.'
        }
        maxWidth={modalStep >= 2 ? 'max-w-2xl' : 'max-w-xl'}
      >
        <ModalStepProgress step={modalStep} />

        {modalStep === 1 && (
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                1. Sharing Type
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {SHARING_TYPES.map((st) => {
                  const selected = bookingForm.sharing_type === st.value;
                  return (
                    <button
                      key={st.value}
                      type="button"
                      onClick={() => setBookingForm((p) => ({ ...p, sharing_type: st.value }))}
                      className={`rounded-2xl px-2.5 py-2.5 text-center transition ${
                        selected ? 'btn-3d-blue' : 'btn-3d-slate'
                      }`}
                    >
                      <p className="text-xs font-extrabold">{st.value}</p>
                      <p
                        className={`text-[10px] font-semibold ${
                          selected ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        {st.capacity} {st.capacity === 1 ? 'Bed' : 'Beds'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  2. Joining Date
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-orange-500" />
                  <input
                    type="date"
                    min={todayStr}
                    required
                    value={bookingForm.joining_date}
                    onChange={(e) =>
                      setBookingForm((p) => ({ ...p, joining_date: e.target.value }))
                    }
                    className="input-3d w-full rounded-2xl py-2.5 pl-10 pr-3.5 text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  3. Stay Duration
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {STAY_DURATIONS.map((duration) => {
                    const active = bookingForm.stay_duration === duration;
                    return (
                      <button
                        key={duration}
                        type="button"
                        onClick={() => setBookingForm((p) => ({ ...p, stay_duration: duration }))}
                        className={`rounded-xl px-2.5 py-2 text-xs font-bold ${
                          active ? 'btn-3d-blue' : 'btn-3d-slate'
                        }`}
                      >
                        {duration}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-600">Leaving Date:</span>
                <span className="inline-flex items-center gap-1.5 font-extrabold text-[#0f294a]">
                  <CalendarCheck2 className="h-4 w-4 text-orange-500" />
                  {formatDisplayDate(calculatedLeavingDate)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-600">Total Stay Price:</span>
                <span className="text-base font-extrabold text-orange-600">
                  ₹{Number(availabilityCheck.data?.total_price ?? currentPrice).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="border-t border-blue-200/80 pt-2">
                {availabilityCheck.loading ? (
                  <p className="font-semibold text-blue-700">Checking live Supabase availability...</p>
                ) : availabilityCheck.error ? (
                  <p className="font-bold text-rose-600">{availabilityCheck.error}</p>
                ) : availabilityCheck.data?.available ? (
                  <p className="flex items-center gap-1.5 font-bold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Bed available! Auto-assigned to Room{' '}
                    {availabilityCheck.data.assignedRoom?.room_number} ({bookingForm.sharing_type}).
                  </p>
                ) : (
                  <p className="font-bold text-rose-600">
                    {availabilityCheck.data?.message || 'No Rooms Available for selected dates.'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="btn-3d-slate rounded-2xl px-4 py-2.5 text-sm font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!availabilityCheck.data?.available || availabilityCheck.loading}
                onClick={() => setModalStep(2)}
                className="btn-3d-blue inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold disabled:opacity-50"
              >
                Continue: Guest Info
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Guest Information Step (Panel 6) */}
        {modalStep === 2 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setModalStep(3);
            }}
            className="grid grid-cols-1 gap-5 md:grid-cols-12"
          >
            <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#0b1f3a] via-[#0f294a] to-[#163a66] p-5 text-white md:col-span-5">
              <div className="space-y-3 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 px-2.5 py-1 text-[10px] font-bold text-orange-300">
                  <BedDouble className="h-3 w-3" />
                  {bookingForm.sharing_type}
                </span>
                <p className="text-lg font-extrabold">
                  Room {availabilityCheck.data?.assignedRoom?.room_number}
                </p>
                <div className="space-y-1.5 border-t border-white/15 pt-3 text-blue-100">
                  <p>Check-In: {formatDisplayDate(bookingForm.joining_date)}</p>
                  <p>Check-Out: {formatDisplayDate(calculatedLeavingDate)}</p>
                  <p>Duration: {bookingForm.stay_duration}</p>
                </div>
              </div>
              <div className="mt-4 rounded-2xl bg-white/15 p-3">
                <span className="text-[11px] text-blue-200">Total Amount</span>
                <p className="text-xl font-extrabold text-orange-300">
                  ₹{Number(availabilityCheck.data?.total_price ?? currentPrice).toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <div className="space-y-3.5 md:col-span-7">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-orange-500" />
                  <input
                    type="text"
                    required
                    value={bookingForm.full_name}
                    onChange={(e) => setBookingForm((p) => ({ ...p, full_name: e.target.value }))}
                    placeholder="Enter your full name"
                    className="input-3d w-full rounded-2xl py-2.5 pl-10 pr-3.5 text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-orange-500" />
                  <input
                    type="tel"
                    required
                    value={bookingForm.phone}
                    onChange={(e) => setBookingForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+91 98765 43210"
                    className="input-3d w-full rounded-2xl py-2.5 pl-10 pr-3.5 text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-orange-500" />
                  <input
                    type="email"
                    required
                    value={bookingForm.email}
                    onChange={(e) => setBookingForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="you@example.com"
                    className="input-3d w-full rounded-2xl py-2.5 pl-10 pr-3.5 text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={bookingForm.notes}
                  onChange={(e) => setBookingForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Arrival time or preference"
                  className="input-3d w-full rounded-2xl px-3.5 py-2 text-sm outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 md:col-span-12">
              <button
                type="button"
                onClick={() => setModalStep(1)}
                className="btn-3d-slate rounded-2xl px-4 py-2.5 text-sm font-bold"
              >
                ← Back
              </button>
              <button
                type="submit"
                className="btn-3d-blue inline-flex items-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-extrabold"
              >
                Continue: Summary
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {/* Summary Step */}
        {modalStep === 3 && (
          <div className="space-y-4">
            <div className="rounded-3xl border border-blue-200 bg-blue-50/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200/70 pb-4">
                <div>
                  <span className="text-xs font-bold uppercase text-orange-600">
                    {bookingForm.sharing_type}
                  </span>
                  <h4 className="text-lg font-extrabold text-[#0f294a]">
                    Room {availabilityCheck.data?.assignedRoom?.room_number}
                  </h4>
                  <p className="text-xs text-slate-600">
                    Guest: <strong>{bookingForm.full_name}</strong> ({bookingForm.phone})
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Total Amount</p>
                  <p className="text-2xl font-extrabold text-orange-600">
                    ₹{Number(availabilityCheck.data?.total_price ?? currentPrice).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-slate-500">Check-In Date</span>
                  <p className="font-extrabold text-[#0f294a]">
                    {formatDisplayDate(bookingForm.joining_date)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Leaving Date</span>
                  <p className="font-extrabold text-[#0f294a]">
                    {formatDisplayDate(calculatedLeavingDate)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Stay Duration</span>
                  <p className="font-extrabold text-[#0f294a]">{bookingForm.stay_duration}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalStep(2)}
                className="btn-3d-slate rounded-2xl px-4 py-2.5 text-sm font-bold"
              >
                ← Back
              </button>
              <button
                type="button"
                onClick={() => setModalStep(4)}
                className="btn-3d-orange inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
              >
                Proceed to Payment
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Payment Method & Admin QR Code */}
        {modalStep === 4 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleConfirmBooking();
            }}
            className="space-y-4"
          >
            {/* Payment Method Selector */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setBookingForm((p) => ({ ...p, payment_method: 'UPI_QR' }))}
                className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                  bookingForm.payment_method === 'UPI_QR'
                    ? 'border-orange-500 bg-orange-50/70 ring-2 ring-orange-400/60'
                    : 'border-blue-100 bg-white hover:bg-blue-50/50'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                  <QrCode className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-[#0f294a]">UPI / QR Code</p>
                  <p className="text-[11px] text-slate-500">GPay, PhonePe, Paytm, BHIM</p>
                </div>
              </button>

              {catalog.paymentSettings?.accept_pay_at_pg !== false && (
                <button
                  type="button"
                  onClick={() => setBookingForm((p) => ({ ...p, payment_method: 'PAY_AT_PG' }))}
                  className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                    bookingForm.payment_method === 'PAY_AT_PG'
                      ? 'border-[#0f294a] bg-blue-50/80 ring-2 ring-blue-400/60'
                      : 'border-blue-100 bg-white hover:bg-blue-50/50'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-[#0f294a]">
                    <Wallet className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-[#0f294a]">Pay at PG Desk</p>
                    <p className="text-[11px] text-slate-500">Cash / Card / UPI on Check-in</p>
                  </div>
                </button>
              )}
            </div>

            {bookingForm.payment_method === 'UPI_QR' ? (
              <div className="grid grid-cols-1 gap-5 rounded-3xl border border-blue-200 bg-blue-50/50 p-5 sm:grid-cols-12">
                {/* Left: Admin's Pasted QR Code Image */}
                <div className="flex flex-col items-center justify-center rounded-2xl border border-blue-100 bg-white p-4 text-center shadow-sm sm:col-span-5">
                  {catalog.paymentSettings?.qr_image_url ? (
                    <>
                      <img
                        src={catalog.paymentSettings.qr_image_url}
                        alt="Scan QR to Pay PG Booking"
                        className="h-44 w-44 rounded-xl object-contain"
                      />
                      <span className="mt-2 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                        Official PG Payment QR
                      </span>
                    </>
                  ) : (
                    <div className="space-y-2 py-4">
                      <QrCode className="mx-auto h-10 w-10 text-slate-300" />
                      <p className="text-xs font-bold text-slate-600">
                        QR image not pasted by Admin yet.
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Admin can paste a QR in Settings, or use Pay at PG Desk.
                      </p>
                    </div>
                  )}
                </div>

                {/* Right: Amount, UPI Copy & Transaction UTR Input */}
                <div className="flex flex-col justify-between space-y-3 sm:col-span-7">
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-500">Amount Payable</span>
                      <span className="text-xl font-extrabold text-orange-600">
                        ₹{Number(availabilityCheck.data?.total_price ?? currentPrice).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-500">Payee Name</span>
                      <span className="font-bold text-[#0f294a]">
                        {catalog.paymentSettings?.payee_name || 'PG Booking'}
                      </span>
                    </div>
                    {catalog.paymentSettings?.upi_id && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-100 bg-white px-3 py-2">
                        <span className="truncate font-bold text-[#0f294a]">
                          {catalog.paymentSettings.upi_id}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(catalog.paymentSettings.upi_id);
                            showToast('UPI ID copied to clipboard!', 'success');
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-extrabold text-[#0f294a] hover:bg-blue-100"
                        >
                          <Copy className="h-3 w-3" />
                          Copy
                        </button>
                      </div>
                    )}
                    <p className="text-[11px] leading-relaxed text-slate-600">
                      {catalog.paymentSettings?.payment_instructions}
                    </p>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                      UPI Transaction ID / UTR Number *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={4}
                      value={bookingForm.payment_reference}
                      onChange={(e) =>
                        setBookingForm((p) => ({ ...p, payment_reference: e.target.value }))
                      }
                      placeholder="e.g. 432189076512"
                      className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm font-semibold outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl border border-blue-200 bg-blue-50/60 p-5 text-xs text-slate-700">
                <p className="font-extrabold text-[#0f294a]">Pay at PG Check-in Selected</p>
                <p className="mt-1">
                  You will pay{' '}
                  <strong className="text-orange-600">
                    ₹{Number(availabilityCheck.data?.total_price ?? currentPrice).toLocaleString('en-IN')}
                  </strong>{' '}
                  at arrival on <strong>{formatDisplayDate(bookingForm.joining_date)}</strong>. Your
                  booking request will be sent to the PG Administrator for approval.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalStep(3)}
                className="btn-3d-slate rounded-2xl px-4 py-2.5 text-sm font-bold"
              >
                ← Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-3d-orange rounded-2xl px-6 py-3 text-sm font-extrabold disabled:opacity-60"
              >
                {submitting ? 'Submitting Booking...' : 'Confirm & Submit Booking →'}
              </button>
            </div>
          </form>
        )}

        {/* Panel 9: Booking Confirmation Receipt */}
        {modalStep === 5 && confirmedReceipt && (
          <div className="space-y-4">
            <Room3DViewer
              sharingType={confirmedReceipt.sharing_type}
              roomCapacity={confirmedReceipt.room_capacity}
              occupiedCount={0}
              roomNumber={confirmedReceipt.room_number}
              heightClass="h-52 sm:h-60"
              bookingAnimationTick={1}
            />

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
                <div>
                  <p className="text-sm font-extrabold">
                    Booking Confirmed! Request #{confirmedReceipt.id} Sent to Admin
                  </p>
                  <p className="text-xs">
                    Once the PG Administrator accepts your request, your bed allocation is confirmed.
                  </p>
                </div>
              </div>
            </div>

            <BookingStatusStepper booking={confirmedReceipt} />

            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-blue-100 bg-blue-50/40 p-4 text-xs sm:grid-cols-3">
              <div>
                <span className="text-slate-500">Guest:</span>
                <p className="font-extrabold text-[#0f294a]">{confirmedReceipt.user_name}</p>
              </div>
              <div>
                <span className="text-slate-500">Room &amp; Sharing:</span>
                <p className="font-extrabold text-[#0f294a]">
                  Room {confirmedReceipt.room_number} ({confirmedReceipt.sharing_type})
                </p>
              </div>
              <div>
                <span className="text-slate-500">Status:</span>
                <div className="mt-0.5">
                  <StatusBadge status={confirmedReceipt.booking_status} />
                </div>
              </div>
              <div>
                <span className="text-slate-500">Joining Date:</span>
                <p className="font-extrabold text-[#0f294a]">
                  {formatDisplayDate(confirmedReceipt.joining_date)}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Leaving Date:</span>
                <p className="font-extrabold text-[#0f294a]">
                  {formatDisplayDate(confirmedReceipt.leaving_date)}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Saved Price:</span>
                <p className="font-extrabold text-orange-600">
                  ₹{Number(confirmedReceipt.total_price).toLocaleString('en-IN')} (
                  {confirmedReceipt.stay_duration})
                </p>
              </div>
              <div className="col-span-2 sm:col-span-3 border-t border-blue-100 pt-2">
                <span className="text-slate-500">Payment:</span>{' '}
                <strong className="text-[#0f294a]">
                  {confirmedReceipt.payment_method === 'UPI_QR' ? 'UPI / QR Code' : 'Pay at PG Desk'}
                </strong>{' '}
                • Status: <strong>{confirmedReceipt.payment_status}</strong>
                {confirmedReceipt.payment_reference && (
                  <span> • UTR: <strong>{confirmedReceipt.payment_reference}</strong></span>
                )}
              </div>
            </div>

            <div className="flex flex-col-reverse justify-between gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={handleDownloadReceipt}
                className="btn-3d-slate inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-bold"
              >
                <Download className="h-4 w-4 text-orange-600" />
                Download Receipt
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBookingModalOpen(false);
                    setStatusModalOpen(true);
                  }}
                  className="btn-3d-slate rounded-2xl px-4 py-2.5 text-sm font-bold"
                >
                  Track Status
                </button>
                <button
                  type="button"
                  onClick={() => setBookingModalOpen(false)}
                  className="btn-3d-blue rounded-2xl px-5 py-2.5 text-sm font-bold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Public Booking Status Lookup Modal */}
      <Modal
        isOpen={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        title="Check Booking Approval Status"
        subtitle="Enter your Booking ID, Email, or Phone number (no login required)."
      >
        <div className="space-y-4">
          <form onSubmit={handleLookupStatus} className="flex gap-2">
            <input
              type="text"
              required
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Booking ID, email, or phone..."
              className="input-3d flex-1 rounded-2xl px-3.5 py-2.5 text-sm outline-none"
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="btn-3d-blue rounded-2xl px-4 py-2.5 text-sm font-bold"
            >
              {lookupLoading ? 'Checking...' : 'Check'}
            </button>
          </form>

          {lookupResults && (
            <div className="space-y-3">
              {lookupResults.length === 0 ? (
                <p className="rounded-2xl bg-blue-50/50 p-4 text-center text-xs text-slate-500">
                  No matching bookings found.
                </p>
              ) : (
                lookupResults.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4 text-xs shadow-[0_2px_0_#dbeafe]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#0f294a]">
                        #{b.id} • Room {b.room_number} ({b.sharing_type})
                      </span>
                      <StatusBadge status={b.booking_status} />
                    </div>
                    <p className="mt-1.5 font-semibold text-slate-700">
                      {b.user_name} • {formatDisplayDate(b.joining_date)} →{' '}
                      {formatDisplayDate(b.leaving_date)} ({b.stay_duration})
                    </p>
                    <p className="mt-1 text-slate-600">
                      Price: <strong>₹{Number(b.total_price).toLocaleString('en-IN')}</strong> •{' '}
                      {b.booking_status === 'REJECTED' || b.booking_status === 'CANCELLED'
                        ? b.notes || b.booking_status
                        : formatDaysRemainingLabel(b)}
                    </p>
                    <BookingStatusStepper booking={b} />
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </Modal>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
