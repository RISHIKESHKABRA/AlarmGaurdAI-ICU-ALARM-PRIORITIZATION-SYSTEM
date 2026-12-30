import { Bell, Bot, FileBadge, LayoutDashboard, Settings, Siren, Stethoscope, UserRoundCheck, Users } from 'lucide-react';
import Shell from '../../components/Shell.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useAction } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';

const NAV = [
  { to: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }, { to: 'patients', label: 'Patient Management', icon: Users },
  { to: 'emergencies', label: 'Emergency Management', icon: Siren, hot: true }, { to: 'assigned', label: 'Assigned Patients', icon: UserRoundCheck },
  { to: 'certificates', label: 'Medical Certificates', icon: FileBadge }, { to: 'assistant', label: 'AI Assistant – Mr. John', icon: Bot },
  { to: 'notifications', label: 'Notifications', icon: Bell }, { to: 'profile', label: 'Doctor Profile', icon: Stethoscope }, { to: 'settings', label: 'Settings', icon: Settings },
];

export default function DoctorArea() {
  const { user, refreshUser, toast } = useApp();
  const { run, busy } = useAction(async (availability) => { await api.patch('/auth/me', { availability }); await refreshUser(); toast(`You are now ${availability.toLowerCase()}`); });
  const nav = user?.role === 'staff' ? NAV.map((n) => (n.to === 'profile' ? { ...n, label: 'My Profile' } : n)) : NAV;
  return (
    <Shell roles={['doctor', 'staff']} nav={nav} base="/doctor" loginPath="/login/doctor"
      topAction={user && <label className="flex items-center gap-2 text-sm font-semibold"><span className="hidden sm:inline">My status</span><select className="input !min-h-11 !w-auto !py-1.5" value={user.availability} disabled={busy} onChange={(e) => run(e.target.value)} aria-label="My availability">{['Available', 'Busy', 'Off Duty'].map((x) => <option key={x}>{x}</option>)}</select></label>} />
  );
}
