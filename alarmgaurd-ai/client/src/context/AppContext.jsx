import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Siren, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, session } from '../lib/api.js';
import { connectSocket, disconnectSocket, useSocketEvent } from '../lib/hooks.js';
import { beep, browserNotify } from '../lib/alerts.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const ICONS = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: AlertTriangle, emergency: Siren };
const TONE = { info: 'border-l-sky-500', success: 'border-l-ok', warning: 'border-l-moderate', error: 'border-l-critical', emergency: 'border-l-critical' };
const INK = { info: 'text-sky-600', success: 'text-ok', warning: 'text-high', error: 'text-critical', emergency: 'text-critical' };

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState({ demoMode: false, aiEnabled: false, demoLogins: [] });
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((title, { type = 'success', body = '', link = '' } = {}) => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-2), { id, title, body, type, link }]);
    setTimeout(() => dismiss(id), type === 'emergency' ? 9000 : 5000);
  }, [dismiss]);

  const signIn = useCallback(({ token, user: u }) => { session.set(token); setUser(u); connectSocket(); }, []);
  const clear = useCallback(() => { session.set(null); disconnectSocket(); setUser(null); }, []);
  const signOut = useCallback(async () => { await api.post('/auth/logout').catch(() => {}); clear(); }, [clear]);
  const refreshUser = useCallback(async () => setUser(await api.get('/auth/me')), []);

  useEffect(() => {
    api.get('/config').then(setConfig).catch(() => {});
    if (!session.get()) { setReady(true); return; }
    api.get('/auth/me').then((u) => { setUser(u); connectSocket(); }).catch(() => {}).finally(() => setReady(true));
  }, []);
  useEffect(() => {
    const ended = () => { clear(); toast('Your session has ended', { type: 'warning', body: 'Please log in again.' }); };
    window.addEventListener('session-ended', ended);
    return () => window.removeEventListener('session-ended', ended);
  }, [clear, toast]);

  useSocketEvent('notification', (n) => {
    toast(n.title, { type: n.type, body: n.body, link: n.link });
    if (user?.settings?.sound && n.type === 'emergency') beep(user.role === 'patient' ? 1 : 3);
    if (user?.settings?.browserNotifications && document.hidden) browserNotify(n.title, n.body);
  });

  const value = useMemo(() => ({ user, ready, config, toast, signIn, signOut, refreshUser, isStaff: user && user.role !== 'patient' }), [user, ready, config, toast, signIn, signOut, refreshUser]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 top-[70px] z-[60] flex flex-col gap-2 sm:bottom-4 sm:left-4 sm:right-auto sm:top-auto sm:w-96 lg:left-[280px]" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.type] || Info;
          return (
            <div key={t.id} className={`pointer-events-auto flex w-full gap-3 rounded-lg border border-l-4 border-line bg-white p-3.5 shadow-lg shadow-navy-950/15 ${TONE[t.type] || TONE.info}`}>
              <Icon size={20} className={`mt-0.5 shrink-0 ${INK[t.type] || INK.info}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.title}</p>
                {t.body && <p className="mt-0.5 text-sm text-muted">{t.body}</p>}
                {t.link && <Link to={t.link} onClick={() => dismiss(t.id)} className="mt-1 inline-block text-sm font-semibold text-sky-600 underline">View</Link>}
              </div>
              <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="h-6 text-muted hover:text-ink"><X size={18} /></button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
