import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, Lock } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Toast } from '../../components/Toast';

export function AdminSettings() {
  const { user, refreshProfile } = useAuth();
  const [admins, setAdmins] = useState([]);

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
      const res = await api.get('/admin/admins');
      setAdmins(res.admins || []);
    } catch (err) {
      showToast(err.message || 'Failed to load administrators.', 'error');
    }
  }, [showToast]);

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
          Update administrator credentials, manage admin accounts, and review system policies.
        </p>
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
            <li>• A bed becomes free again on its <strong>Leaving Date</strong> and simultaneous requests are serialized via MySQL row-level transactions.</li>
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
