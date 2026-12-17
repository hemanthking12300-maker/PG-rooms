import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, Lock, QrCode, Upload, ClipboardPaste, Trash2, Save } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Toast } from '../../components/Toast';

function resizeQrImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read QR image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxSide = 520;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function AdminSettings() {
  const { user, refreshProfile } = useAuth();
  const [admins, setAdmins] = useState([]);

  const [paymentForm, setPaymentForm] = useState({
    upi_id: '',
    payee_name: 'PG Booking',
    qr_image_url: '',
    payment_instructions:
      'Scan the QR code with any UPI app (GPay, PhonePe, Paytm) and enter your Transaction / UTR ID below.',
    accept_pay_at_pg: true,
  });
  const [savingPayment, setSavingPayment] = useState(false);

  const [profileForm, setProfileForm] = useState({
    full_name: user?.full_name || '',
    current_password: '',
    new_password: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [newAdminForm, setNewAdminForm] = useState({
    full_name: '',
    email: '',
    password: '',
  });
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const loadAdmins = useCallback(async () => {
    try {
      const [adminsRes, payRes] = await Promise.all([
        api.get('/admin/admins'),
        api.get('/admin/payment-settings'),
      ]);
      setAdmins(adminsRes.admins || []);
      if (payRes.paymentSettings) {
        setPaymentForm({
          upi_id: payRes.paymentSettings.upi_id || '',
          payee_name: payRes.paymentSettings.payee_name || 'PG Booking',
          qr_image_url: payRes.paymentSettings.qr_image_url || '',
          payment_instructions:
            payRes.paymentSettings.payment_instructions ||
            'Scan the QR code with any UPI app (GPay, PhonePe, Paytm) and enter your Transaction / UTR ID below.',
          accept_pay_at_pg: payRes.paymentSettings.accept_pay_at_pg !== false,
        });
      }
    } catch (err) {
      showToast(err.message || 'Failed to load settings.', 'error');
    }
  }, [showToast]);

  const handleQrFile = async (file) => {
    if (!file || !file.type.startsWith('image/')) {
      showToast('Please paste or select an image file (PNG, JPG, WEBP).', 'error');
      return;
    }
    try {
      const dataUrl = await resizeQrImageToDataUrl(file);
      setPaymentForm((p) => ({ ...p, qr_image_url: dataUrl }));
      showToast('QR code image loaded! Click "Save Payment QR Settings" to publish.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not process QR code image.', 'error');
    }
  };

  const handleQrPaste = async (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) await handleQrFile(file);
        return;
      }
    }
    const text = e.clipboardData?.getData('text/plain')?.trim();
    if (text && (/^https?:\/\//i.test(text) || /^data:image\//i.test(text))) {
      e.preventDefault();
      setPaymentForm((p) => ({ ...p, qr_image_url: text }));
      showToast('QR image link pasted! Click Save to publish.', 'success');
    }
  };

  const handleSavePaymentSettings = async (e) => {
    e.preventDefault();
    setSavingPayment(true);
    try {
      const res = await api.put('/admin/payment-settings', paymentForm);
      showToast(res.message || 'Payment QR settings saved.', 'success');
      await loadAdmins();
    } catch (err) {
      showToast(err.message || 'Failed to save payment settings.', 'error');
    } finally {
      setSavingPayment(false);
    }
  };

  useEffect(() => {
    loadAdmins();
  }, [loadAdmins]);

  useEffect(() => {
    if (user) {
      setProfileForm((p) => ({ ...p, full_name: user.full_name || '' }));
    }
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload = { full_name: profileForm.full_name };
      if (profileForm.new_password) {
        payload.current_password = profileForm.current_password;
        payload.new_password = profileForm.new_password;
      }
      const res = await api.put('/auth/profile', payload);
      showToast(res.message, 'success');
      setProfileForm((p) => ({ ...p, current_password: '', new_password: '' }));
      await refreshProfile();
      await loadAdmins();
    } catch (err) {
      showToast(err.message || 'Failed to update admin profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    setCreatingAdmin(true);
    try {
      const res = await api.post('/admin/admins', newAdminForm);
      showToast(res.message, 'success');
      setNewAdminForm({ full_name: '', email: '', password: '' });
      await loadAdmins();
    } catch (err) {
      showToast(err.message || 'Failed to create admin.', 'error');
    } finally {
      setCreatingAdmin(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Settings</h2>
        <p className="mt-1 text-sm font-medium text-slate-500">
          Configure payment QR code &amp; UPI details, administrator credentials, and system policies.
        </p>
      </div>

      {/* Payment Method & Pasted QR Code Configuration */}
      <div className="card-3d rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="icon-cube-blue flex h-10 w-10 items-center justify-center rounded-xl text-white">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Payment Method &amp; QR Code Setup
              </h3>
              <p className="text-xs text-slate-500">
                Paste (Ctrl+V) or upload your UPI / PG Payment QR code image so guests can scan and pay while booking.
              </p>
            </div>
          </div>
          {paymentForm.qr_image_url && (
            <button
              type="button"
              onClick={() => setPaymentForm((p) => ({ ...p, qr_image_url: '' }))}
              className="btn-3d-slate inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove QR
            </button>
          )}
        </div>

        <form onSubmit={handleSavePaymentSettings} className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Interactive QR Paste / Upload Box + Live Preview */}
          <div className="space-y-3 lg:col-span-5">
            <div
              tabIndex={0}
              onPaste={handleQrPaste}
              className="flex min-h-[240px] flex-col items-center justify-center rounded-3xl border-2 border-dashed border-blue-300 bg-blue-50/50 p-5 text-center outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-500/15"
            >
              {paymentForm.qr_image_url ? (
                <div className="space-y-2.5">
                  <img
                    src={paymentForm.qr_image_url}
                    alt="PG Payment QR Code Preview"
                    className="mx-auto h-44 w-44 rounded-2xl border border-slate-200 bg-white object-contain p-2 shadow-sm"
                  />
                  <p className="text-[11px] font-bold text-emerald-700">
                    QR Ready — Press Ctrl+V here anytime to replace
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
                    <ClipboardPaste className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-extrabold text-slate-800">
                    Click here &amp; Press Ctrl+V to Paste QR
                  </p>
                  <p className="text-xs text-slate-500">
                    Copy your GPay / PhonePe / Paytm QR screenshot or image URL and paste directly, or upload below.
                  </p>
                </div>
              )}

              <label className="btn-3d-slate mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold">
                <Upload className="h-3.5 w-3.5 text-orange-600" />
                Upload QR Image File
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleQrFile(file);
                  }}
                />
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Or Paste QR Image URL / Data URL
              </label>
              <input
                type="text"
                value={paymentForm.qr_image_url}
                onChange={(e) => setPaymentForm((p) => ({ ...p, qr_image_url: e.target.value }))}
                placeholder="https://... or Ctrl+V image above"
                className="input-3d w-full rounded-2xl px-3.5 py-2 text-xs outline-none"
              />
            </div>
          </div>

          {/* Right: UPI ID, Payee Name, Instructions & Save */}
          <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Payee / PG Account Name
                </label>
                <input
                  type="text"
                  required
                  value={paymentForm.payee_name}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, payee_name: e.target.value }))}
                  placeholder="PG Booking / Hostel Name"
                  className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  UPI ID (Optional)
                </label>
                <input
                  type="text"
                  value={paymentForm.upi_id}
                  onChange={(e) => setPaymentForm((p) => ({ ...p, upi_id: e.target.value }))}
                  placeholder="yourpg@okicici / @ybl"
                  className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Payment Instructions for Guests
              </label>
              <textarea
                rows={3}
                value={paymentForm.payment_instructions}
                onChange={(e) =>
                  setPaymentForm((p) => ({ ...p, payment_instructions: e.target.value }))
                }
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/50 px-4 py-3 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={paymentForm.accept_pay_at_pg}
                onChange={(e) =>
                  setPaymentForm((p) => ({ ...p, accept_pay_at_pg: e.target.checked }))
                }
                className="h-4 w-4 accent-orange-500"
              />
              Also allow guests to choose &ldquo;Pay at PG Check-in (Cash / Card at Desk)&rdquo;
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPayment}
                className="btn-3d-orange inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {savingPayment ? 'Saving QR Settings...' : 'Save Payment QR Settings'}
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card-3d rounded-3xl p-6">
          <div className="flex items-center gap-3 border-b border-slate-200/80 pb-4">
            <div className="icon-cube-blue flex h-9 w-9 items-center justify-center rounded-xl text-white">
              <Lock className="h-4 w-4" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">Account & Password</h3>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Full Name
              </label>
              <input
                type="text"
                required
                value={profileForm.full_name}
                onChange={(e) => setProfileForm((p) => ({ ...p, full_name: e.target.value }))}
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Email
              </label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full cursor-not-allowed rounded-2xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 shadow-inner"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Current Password
                </label>
                <input
                  type="password"
                  value={profileForm.current_password}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, current_password: e.target.value }))
                  }
                  placeholder="Required for password change"
                  className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  New Password
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={profileForm.new_password}
                  onChange={(e) => setProfileForm((p) => ({ ...p, new_password: e.target.value }))}
                  placeholder="Min 6 characters"
                  className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="btn-3d-blue rounded-2xl px-5 py-2.5 text-sm font-bold disabled:opacity-60"
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>

        <div className="card-3d rounded-3xl p-6">
          <div className="flex items-center gap-3 border-b border-slate-200/80 pb-4">
            <div className="icon-cube-blue flex h-9 w-9 items-center justify-center rounded-xl text-white">
              <UserPlus className="h-4 w-4" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">Add Administrator</h3>
          </div>

          <form onSubmit={handleCreateAdmin} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Admin Name
              </label>
              <input
                type="text"
                required
                value={newAdminForm.full_name}
                onChange={(e) => setNewAdminForm((p) => ({ ...p, full_name: e.target.value }))}
                placeholder="Co-Admin Name"
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Email Address
              </label>
              <input
                type="email"
                required
                value={newAdminForm.email}
                onChange={(e) => setNewAdminForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="coadmin@pgbooking.com"
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Temporary Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newAdminForm.password}
                onChange={(e) => setNewAdminForm((p) => ({ ...p, password: e.target.value }))}
                placeholder="Minimum 6 characters"
                className="input-3d w-full rounded-2xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={creatingAdmin}
              className="btn-3d-blue rounded-2xl px-5 py-2.5 text-sm font-bold disabled:opacity-60"
            >
              {creatingAdmin ? 'Creating...' : 'Create Admin Account'}
            </button>
          </form>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card-3d rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-slate-900">
            Active Capacity & Allocation Policy
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>• Sharing capacities: <strong>1-Sharing, 2-Sharing, 3-Sharing, 4-Sharing, 5-Sharing</strong>.</li>
            <li>• Status transitions automatically to <strong>FULL</strong> when all beds in a room are occupied.</li>
            <li>• Bookings check availability across the entire <strong>Joining Date → Leaving Date</strong> range.</li>
            <li>• A bed becomes free again on its <strong>Leaving Date</strong> and simultaneous requests are serialized via PostgreSQL row-level transactions.</li>
          </ul>
        </div>

        <div className="card-3d rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-slate-900">
            Registered Administrators ({admins.length})
          </h3>
          <div className="mt-3 space-y-2.5">
            {admins.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 shadow-[0_2px_0_#e2e8f0]"
              >
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-blue-600" />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">{a.full_name}</p>
                    <p className="text-xs text-slate-500">{a.email}</p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-400">
                  {new Date(a.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
