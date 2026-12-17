import { useState } from 'react';
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  BedDouble,
  Users,
  ClipboardCheck,
  GitBranch,
  History,
  Settings,
  LogOut,
  Building2,
  Menu,
  X,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/rooms', label: 'Manage Rooms', icon: BedDouble },
  { to: '/admin/users', label: 'Manage Users', icon: Users },
  { to: '/admin/bookings', label: 'Booking Requests', icon: ClipboardCheck },
  { to: '/admin/allocations', label: 'Room Allocation', icon: GitBranch },
  { to: '/admin/history', label: 'Booking History', icon: History },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col border-r border-blue-950 bg-gradient-to-b from-[#0b1f3a] via-[#0f294a] to-[#071324] text-blue-100 shadow-2xl">
      <div className="flex items-center justify-between border-b border-blue-800/40 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="icon-cube-blue flex h-11 w-11 items-center justify-center rounded-2xl text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-tight text-white">PG Booking</p>
            <p className="text-[11px] font-semibold text-blue-300">Stay Better. Admin Portal</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-blue-300 hover:bg-blue-900/50 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3.5 py-5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600 to-sky-600 text-white shadow-[0_4px_0_#0a1d36,0_10px_20px_-6px_rgba(37,99,235,0.65),inset_0_1px_0_rgba(255,255,255,0.3)]'
                    : 'text-blue-200/80 hover:bg-blue-900/45 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-blue-800/40 p-4">
        <div className="mb-3 flex items-center gap-3 rounded-2xl border border-blue-700/40 bg-blue-950/60 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="icon-cube-blue flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-white">{user?.full_name}</p>
            <p className="truncate text-[11px] text-blue-300">{user?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-700/50 bg-[#071324] px-3.5 py-2.5 text-sm font-bold text-blue-100 shadow-[0_3px_0_#0f0a28] transition hover:border-rose-500/50 hover:bg-rose-600 hover:text-white active:translate-y-[2px]"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="bg-spatial-light flex min-h-screen">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-blue-100 bg-white/88 px-4 py-3 shadow-[0_4px_20px_-8px_rgba(91,33,182,0.12)] backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="btn-3d-slate rounded-xl p-2 text-blue-700 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
                  Admin Dashboard
                </h1>
                <p className="hidden text-xs font-medium text-slate-500 sm:block">
                  1–5 Sharing • Fixed Capacity &amp; Sequential Room Allocation
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/"
                className="btn-3d-slate hidden items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold sm:inline-flex"
              >
                <ExternalLink className="h-3.5 w-3.5 text-blue-600" />
                PG Website
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-gradient-to-b from-blue-50 to-sky-100 px-3.5 py-1 text-xs font-bold text-blue-800 shadow-[0_2px_0_rgba(37,99,235,0.22),inset_0_1px_0_#fff]">
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                Admin
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
