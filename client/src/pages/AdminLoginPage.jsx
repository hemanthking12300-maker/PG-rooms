import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Mail,
  Lock,
  LogIn,
  ArrowLeft,
  Building2,
  Eye,
  EyeOff,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function AdminLoginPage() {
  const { loginAdmin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginAdmin({ email, password });
      navigate('/admin');
    } catch (err) {
      setError(err.message || 'Invalid administrator credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-spatial-light relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 sm:px-6 lg:px-8">
      {/* Ambient Lavender Glows */}
      <div className="animate-orb-slow pointer-events-none fixed -left-24 top-16 h-80 w-80 rounded-full bg-blue-400/25 blur-3xl" />
      <div className="animate-orb-slow pointer-events-none fixed -right-24 bottom-12 h-96 w-96 rounded-full bg-emerald-400/25 blur-3xl" />

      <div className="card-3d relative z-10 grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-[32px] lg:grid-cols-12">
        {/* Left Royal Violet Architectural Showcase Panel (Mockup Bottom-Left Panel) */}
        <div className="relative flex flex-col justify-between bg-gradient-to-br from-[#1d311b] via-[#0a1d36] to-[#162614] p-8 text-white sm:p-10 lg:col-span-5">
          <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-blue-400/20 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 h-48 w-48 rounded-full bg-emerald-500/25 blur-2xl" />

          <div className="relative space-y-6">
            <div className="inline-flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/25 bg-white/15 shadow-lg backdrop-blur-sm">
                <Building2 className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight text-white">PG Booking</h1>
                <p className="text-xs font-semibold text-blue-200">Stay Better. Live Happier.</p>
              </div>
            </div>

            <div className="space-y-3 pt-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/35 bg-white/10 px-3 py-1 text-[11px] font-bold text-blue-100">
                <Sparkles className="h-3.5 w-3.5 text-blue-300" />
                Administrator Control Portal
              </span>
              <h2 className="text-2xl font-extrabold leading-snug text-white">
                Manage Rooms, Allocations &amp; Bookings
              </h2>
              <p className="text-xs leading-relaxed text-blue-200/90">
                Approve public booking requests, edit 1–5 sharing tariffs, monitor daily check-ins,
                and control room capacities with live Supabase synchronization.
              </p>
            </div>
          </div>

          <div className="relative mt-8 space-y-2.5 rounded-2xl border border-white/15 bg-white/10 p-4 text-xs backdrop-blur-sm">
            <div className="flex items-center gap-2 font-semibold text-blue-100">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Sequential 1–5 Sharing Room Engine
            </div>
            <div className="flex items-center gap-2 font-semibold text-blue-100">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Joining / Leaving &amp; Expiry Stay Alerts
            </div>
            <div className="flex items-center gap-2 font-semibold text-blue-100">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              Protected JWT Role-Based Access
            </div>
          </div>
        </div>

        {/* Right Crisp White Admin Login Form */}
        <div className="flex flex-col justify-center bg-white p-8 sm:p-10 lg:col-span-7">
          <div className="mb-6">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Authorized Admin Login
            </div>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
              Login to Your Account
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Welcome back! Sign in to review bookings and manage PG rooms.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-blue-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@pgbooking.com"
                  className="input-3d w-full rounded-2xl py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-blue-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="input-3d w-full rounded-2xl py-2.5 pl-10 pr-11 text-sm text-slate-900 placeholder-slate-400 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-2.5 rounded-lg p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-3d-blue mt-2 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {loading ? 'Authenticating...' : 'Login to Admin Dashboard →'}
            </button>
          </form>

          <div className="mt-6 border-t border-blue-100 pt-5 text-center text-sm">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 font-bold text-blue-700 hover:text-blue-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to PG Booking Website
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
