import { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, WifiOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useResource, useSocketEvent } from '../lib/hooks.js';
import { Loading, cx } from './ui.jsx';
import { Logo } from './Brand.jsx';

/** Signed-in layout. `roles` decides who may enter; anyone else goes to their own dashboard or to login. */
export default function Shell({ roles, nav, base, loginPath, children, topAction }) {
  const { user, ready, signOut } = useApp();
  const [open, setOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const drawer = useRef(null);
  const location = useLocation();
  const go = useNavigate();
  const allowed = user && roles.includes(user.role);
  const { data: notes } = useResource(allowed ? '/notifications' : null, ['notifications']);
  const unread = notes?.filter((n) => !n.read).length || 0;
  useSocketEvent('online', setOnline);

  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [location.pathname]);
  useEffect(() => { const d = drawer.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);

  if (!ready) return <Loading />;
  if (!user) return <Navigate to={loginPath} replace state={{ from: location.pathname + location.search }} />;
  if (!allowed) return <Navigate to={user.role === 'patient' ? '/patient/dashboard' : '/doctor/dashboard'} replace />;

  const logout = async () => { await signOut(); go('/login'); };
  const menu = (
    <div className="flex h-full flex-col bg-navy-900 text-white">
      <div className="flex items-center justify-between px-5 py-5"><Logo light /><button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="p-1 lg:hidden"><X /></button></div>
      <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
        {nav.map(({ to, label, icon: Icon, hot }) => (
          <NavLink key={to} to={`${base}/${to}`} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium', isActive ? 'bg-white text-navy-900' : 'text-sky-100 hover:bg-navy-800')}>
            {({ isActive }) => <><Icon size={19} className={hot ? (isActive ? 'text-critical' : 'text-[#ff8f87]') : isActive ? 'text-sky-600' : 'text-sky-300'} aria-hidden />{label}{to === 'notifications' && unread > 0 && <span className="ml-auto rounded-full bg-critical px-2 text-[13px] font-bold text-white">{unread}</span>}</>}
          </NavLink>
        ))}
        <button type="button" onClick={logout} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-[15px] font-medium text-sky-100 hover:bg-navy-800"><LogOut size={19} className="text-sky-300" aria-hidden />Logout</button>
      </nav>
      <div className="border-t border-navy-700 px-5 py-4"><p className="truncate font-semibold">{user.name}</p><p className="truncate text-sm text-sky-200">{user.id}{user.specialization && `, ${user.specialization}`}</p></div>
    </div>
  );

  return (
    <div className="lg:grid lg:grid-cols-[264px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-white focus:p-3">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh lg:block">{menu}</aside>
      <dialog ref={drawer} onCancel={() => setOpen(false)} onClick={(e) => e.target === drawer.current && setOpen(false)} className="m-0 h-dvh w-72 max-w-[85vw] p-0 lg:hidden" aria-label="Menu">{open && menu}</dialog>
      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white px-4 sm:px-6">
          <button type="button" className="-ml-1 p-2 lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}><Menu /></button>
          <span className="lg:hidden"><img src="/logo.svg" width="30" height="30" alt="AlarmGaurd AI" /></span>
          {!online && <span className="flex items-center gap-1.5 text-sm font-semibold text-critical"><WifiOff size={16} aria-hidden />Reconnecting…</span>}
          <div className="ml-auto flex items-center gap-2.5">
            {topAction}
            <NavLink to={`${base}/notifications`} aria-label={`Notifications, ${unread} unread`} className="relative grid size-11 place-items-center rounded-lg text-navy-900 hover:bg-sky-100"><Bell size={21} />{unread > 0 && <span className="absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-critical px-1 text-xs font-bold text-white">{unread}</span>}</NavLink>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 sm:px-6 lg:px-8"><Outlet /></main>
        <footer className="px-4 pb-24 pt-4 text-center text-sm text-muted sm:px-6 lg:pb-6">Hackathon prototype with fictional data. Alerts here do not reach real emergency services. In a real emergency in India, call 112 or 108.</footer>
      </div>
      {children}
    </div>
  );
}
