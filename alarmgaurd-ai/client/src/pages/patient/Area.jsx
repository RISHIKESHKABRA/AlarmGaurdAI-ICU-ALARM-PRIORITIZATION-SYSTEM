import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { AlarmClock, Bell, Bot, FileHeart, LayoutDashboard, MessageCircle, Phone, Settings, Siren, UserRound, X } from 'lucide-react';
import Shell from '../../components/Shell.jsx';
import SosModal from '../../components/SosModal.jsx';
import Chat from '../../components/Chat.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { useResource } from '../../lib/hooks.js';
import { dosesOn } from '../../lib/doses.js';
import { fmtTime, isoDate } from '../../lib/format.js';
import { beep, browserNotify } from '../../lib/alerts.js';

const NAV = [
  { to: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }, { to: 'profile', label: 'My Profile', icon: UserRound },
  { to: 'history', label: 'Medical History', icon: FileHeart }, { to: 'medicines', label: 'My Medicines', icon: AlarmClock },
  { to: 'emergency', label: 'Emergency Assistance', icon: Siren, hot: true }, { to: 'contact', label: 'Contact Doctor', icon: Phone },
  { to: 'assistant', label: 'AI Assistant – Juli', icon: Bot }, { to: 'notifications', label: 'Notifications', icon: Bell }, { to: 'settings', label: 'Settings', icon: Settings },
];
export const JULI = { bot: 'juli', name: 'Juli', intro: 'Hello, I\'m Juli. I can explain medical words, share general health information and help you find your way around. I can\'t diagnose or prescribe. If you feel seriously unwell, alert staff or call 112.', prompts: ['When is my next medicine?', 'How do I send an SOS?', 'What is hypertension?', 'How do I contact a doctor?'] };

export default function PatientArea() {
  const [params, setParams] = useSearchParams();
  const [chat, setChat] = useState(false);
  const { user } = useApp();
  const { pathname } = useLocation();
  const sos = params.get('sos') === '1';
  const setSos = (on) => setParams((p) => { if (on) p.set('sos', '1'); else p.delete('sos'); return p; }, { replace: true });
  const showChat = !pathname.endsWith('/assistant');

  return (
    <Shell roles={['patient']} nav={NAV} base="/patient" loginPath="/login"
      topAction={<button type="button" onClick={() => setSos(true)} className="flex min-h-11 items-center gap-2 rounded-lg bg-critical px-4 font-display text-[17px] font-extrabold text-white hover:bg-[#a81c14]"><Siren size={20} aria-hidden />SOS<span className="sr-only"> Send an emergency request</span></button>}>
      {user?.role === 'patient' && <><SosModal open={sos} onClose={() => setSos(false)} /><Reminders /></>}
      {showChat && (
        <>
          {chat && (
            <section aria-label="Chat with Juli" className="fixed inset-x-2 bottom-20 z-30 flex h-[min(620px,calc(100dvh-6.5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl shadow-navy-950/30 sm:left-auto sm:right-5 sm:w-[410px]">
              <header className="flex items-center justify-between bg-navy-900 px-4 py-3 text-white"><span className="flex items-center gap-2.5"><Bot aria-hidden /><span><span className="block font-display text-lg font-bold leading-tight">Juli</span><span className="block text-sm text-sky-200">Healthcare assistant</span></span></span><button type="button" onClick={() => setChat(false)} aria-label="Close chat" className="p-1"><X /></button></header>
              <Chat {...JULI} className="flex-1" onAction={() => setChat(false)} />
            </section>
          )}
          <button type="button" onClick={() => setChat(!chat)} aria-expanded={chat} className="fixed bottom-4 right-4 z-30 flex min-h-13 items-center gap-2 rounded-full bg-navy-900 px-5 font-semibold text-white shadow-lg shadow-navy-950/30 hover:bg-navy-700 sm:right-5">{chat ? <X size={20} aria-hidden /> : <MessageCircle size={20} aria-hidden />}{chat ? 'Close' : 'Ask Juli'}</button>
        </>
      )}
    </Shell>
  );
}

/** Watches the schedule while the site is open and alerts when a dose is due. */
function Reminders() {
  const { user, toast } = useApp();
  const { data } = useResource(`/patients/${user.id}/record`, ['records']);
  const latest = useRef();
  latest.current = { data, user };
  useEffect(() => {
    let last = Date.now();
    const t = setInterval(() => {
      const now = Date.now();
      const { data: d, user: u } = latest.current;
      if (d) dosesOn(isoDate(), d.medicines, d.doseLogs).filter((x) => x.status === 'Pending' && x.at > last && x.at <= now).forEach((x) => remind(x.medicine, x.time, u, toast));
      last = now;
    }, 5000);
    return () => clearInterval(t);
  }, [toast]);
  return null;
}
export function remind(medicine, time, user, toast, test) {
  const title = `${test ? 'Test reminder' : 'Medicine due'}: ${medicine.name}`, body = `${medicine.dosage} at ${fmtTime(time)}. ${medicine.instructions || ''}`;
  toast(title, { type: 'info', body, link: '/patient/medicines' });
  if (user.settings?.sound) beep(2);
  if (user.settings?.browserNotifications) browserNotify(title, body);
}
