import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, RotateCcw, Siren, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api, session } from '../lib/api.js';
import { fmtDateTime, timeAgo } from '../lib/format.js';
import { formData, useAction, useNow, useResource } from '../lib/hooks.js';
import { Async, Button, Card, Confirm, Empty, Field, FormError, Input, PageHead, Tabs, Tag, Toggle, btn, cx } from '../components/ui.jsx';

export function Notifications() {
  const res = useResource('/notifications', ['notifications']);
  const now = useNow(30000);
  const [tab, setTab] = useState('all');
  const act = useAction((fn) => fn());
  return (
    <>
      <PageHead title="Notifications"><Button kind="outline" icon={CheckCheck} disabled={act.busy || !res.data?.some((n) => !n.read)} onClick={() => act.run(() => api.post('/notifications/read', {}))}>Mark all as read</Button></PageHead>
      <FormError>{act.error}</FormError>
      <Async res={res}>{(all) => {
        const list = tab === 'unread' ? all.filter((n) => !n.read) : tab === 'emergency' ? all.filter((n) => n.type === 'emergency') : all;
        return (
          <div className="card">
            <Tabs value={tab} onChange={setTab} tabs={[{ id: 'all', label: 'All', count: all.length }, { id: 'unread', label: 'Unread', count: all.filter((n) => !n.read).length }, { id: 'emergency', label: 'Emergency' }]} />
            {list.length ? <ul className="divide-y divide-line">{list.map((n) => {
              const Icon = n.type === 'emergency' ? Siren : Bell;
              return (
                <li key={n.id} className={cx('flex items-start gap-3.5 px-5 py-4', !n.read && 'bg-sky-50')}>
                  <Icon size={20} className={cx('mt-0.5 shrink-0', n.type === 'emergency' ? 'text-critical' : 'text-sky-600')} aria-hidden />
                  <div className="min-w-0 flex-1"><p className={cx(!n.read && 'font-bold')}>{n.title}{!n.read && <span className="sr-only"> (unread)</span>}</p><p className="text-muted">{n.body}</p><p className="mt-1 flex flex-wrap gap-x-4 text-sm"><span className="text-muted">{timeAgo(n.createdAt, now)}</span>{n.link && <Link to={n.link} onClick={() => !n.read && act.run(() => api.post('/notifications/read', { id: n.id }))} className="font-semibold text-sky-600 underline">Open</Link>}{!n.read && <button type="button" className="font-semibold text-sky-600 underline" onClick={() => act.run(() => api.post('/notifications/read', { id: n.id }))}>Mark as read</button>}</p></div>
                  <button type="button" aria-label="Delete notification" className="p-2 text-muted hover:text-critical" onClick={() => act.run(() => api.del(`/notifications/${n.id}`))}><Trash2 size={17} /></button>
                </li>);
            })}</ul> : <Empty icon={Bell} title="Nothing here">New updates appear automatically.</Empty>}
          </div>);
      }}</Async>
    </>
  );
}

const REAL = [
  ['Login, roles and permissions', 'Working', 'Hashed passwords, signed login tokens, checks on every request'],
  ['Emergency sync between patient and doctor', 'Working', 'Socket.IO, live across tabs and devices on this server'],
  ['Records, reports, medicines, appointments', 'Working', 'Saved on the server'],
  ['Certificate PDF', 'Working', 'Always marked SAMPLE'],
  ['Alert to hospital or ambulance', 'Simulated', 'Reaches the dashboard in this website only'],
  ['Priority suggestion', 'Simulated', 'Simple rules, not clinically validated'],
  ['Medicine reminders', 'Partly', 'Work while the website is open in a browser'],
  ['Password reset email', 'Simulated', 'The code is shown on screen in demo mode'],
];

export function Settings() {
  const { user, isStaff, config, refreshUser, toast, signIn } = useApp();
  const s = user.settings || {};
  const save = useAction(async (body, msg) => { await api.patch('/auth/me', body); await refreshUser(); toast(msg || 'Settings saved'); });
  const pw = useAction(async (b, form) => {
    if (b.password !== b.confirm) throw new Error('The two new passwords do not match.');
    const { token } = await api.post('/auth/password', b); session.set(token); signIn({ token, user }); form.reset(); toast('Password changed');
  });
  const [ask, setAsk] = useState(false);
  const reset = useAction(async () => { await api.post('/demo/reset'); setAsk(false); await refreshUser(); toast('Demo data reset'); });
  const audit = useResource('/audit', ['audit']);
  const notify = async (on) => {
    if (on) {
      if (!('Notification' in window)) return toast('This browser does not support notifications', { type: 'warning' });
      if ((await Notification.requestPermission()) !== 'granted') return toast('Notifications are blocked', { type: 'warning', body: 'Allow them for this site in your browser settings.' });
    }
    return save.run({ settings: { browserNotifications: on } });
  };
  return (
    <>
      <PageHead title="Settings" />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card title="Alerts" bodyClass="divide-y divide-line px-5 py-2">
          <Toggle label="Sound" hint="Play a tone for emergencies and medicine reminders." checked={Boolean(s.sound)} disabled={save.busy} onChange={(v) => save.run({ settings: { sound: v } })} />
          <Toggle label="Browser notifications" hint="Alerts while this website is open in another tab." checked={Boolean(s.browserNotifications)} disabled={save.busy} onChange={notify} />
          <FormError>{save.error}</FormError>
        </Card>
        {!isStaff && <Card title="Who can open my records" bodyClass="px-5 py-2"><Toggle label="Share with the hospital care team" hint="When off, only your primary doctor can open your records. During an open emergency the care team can always see them. Emergency access needs a reason and you are told." checked={user.shareRecords} disabled={save.busy} onChange={(v) => save.run({ shareRecords: v }, v ? 'Records shared with the care team' : 'Records are now private')} /></Card>}
        <Card title="Change password">
          <form className="space-y-4" onSubmit={(e) => { const form = e.currentTarget; pw.run(formData(e), form); }}>
            <Field label="Current password"><Input name="current" type="password" required autoComplete="current-password" /></Field>
            <Field label="New password" hint="At least 8 characters, with a letter and a number."><Input name="password" type="password" required minLength={8} autoComplete="new-password" /></Field><Field label="Confirm new password"><Input name="confirm" type="password" required autoComplete="new-password" /></Field>
            <FormError>{pw.error}</FormError><Button type="submit" busy={pw.busy}>Change password</Button>
          </form>
        </Card>
        {isStaff && config.demoMode && <Card title="Demonstration"><p className="text-muted">Show the patient and doctor screens side by side, or put the sample data back to its starting point.</p><div className="mt-4 flex flex-wrap gap-2"><Link to="/simulation" className={btn('outline')}>Open simulation</Link><Button kind="outline" icon={RotateCcw} onClick={() => setAsk(true)}>Reset demo data</Button></div></Card>}
        <Card title={isStaff ? 'Audit log' : 'Activity on my record'} className="lg:col-span-2" bodyClass="max-h-[420px] overflow-y-auto p-5">
          <Async res={audit}>{(a) => (a.length ? <ul className="divide-y divide-line">{a.map((x) => <li key={x.id} className="grid gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[190px_1fr_1fr]"><span className="text-sm text-muted">{fmtDateTime(x.at)}</span><span className="font-medium">{x.action}{x.target && `: ${x.target}`}</span><span className="text-sm text-muted">{x.actorId === user.id ? 'You' : x.actorName}{x.detail && `. ${x.detail}`}</span></li>)}</ul> : <Empty title="No activity yet" />)}</Async>
        </Card>
        <Card title="What is real and what is simulated" className="lg:col-span-2">
          <ul className="divide-y divide-line">{[...REAL, ['AI assistants', config.aiEnabled ? 'Working' : 'Simulated', config.aiEnabled ? 'Connected to an AI service, with safety rules on top' : 'Prepared replies. Add an AI key on the server to connect a model']].map(([a, b, c]) => <li key={a} className="grid gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[1.2fr_110px_1.6fr]"><span className="font-medium">{a}</span><span><Tag tone={b === 'Working' ? 'ok' : 'warn'}>{b}</Tag></span><span className="text-muted">{c}</span></li>)}</ul>
        </Card>
      </div>
      <Confirm open={ask} title="Reset all demo data?" confirmLabel="Reset demo data" busy={reset.busy} onClose={() => setAsk(false)} onConfirm={reset.run}>Everything added since the start, including new accounts, is deleted and the sample data is restored.<FormError>{reset.error}</FormError></Confirm>
    </>
  );
}

export function NotFound() {
  return <main className="grid min-h-dvh place-items-center p-6 text-center"><div><h1 className="text-3xl font-extrabold">This page does not exist</h1><p className="mt-2 text-muted">The link may be old or mistyped.</p><Link to="/" className={btn('primary', 'md', 'mt-5')}>Go to the home page</Link></div></main>;
}
