import { Link, useSearchParams } from 'react-router-dom';
import { Check, Phone, Siren, SkipForward } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { api } from '../../lib/api.js';
import { useNow, useResource, useAction } from '../../lib/hooks.js';
import { adherence, dosesOn, nextDose } from '../../lib/doses.js';
import { addDays, countdown, etaText, fmtDate, fmtDay, fmtTime, isoDate, timeAgo } from '../../lib/format.js';
import { Async, AvailTag, Button, Card, Chips, Empty, PriorityTag, btn, cx } from '../../components/ui.jsx';
import { StatusTracker } from '../../components/Brand.jsx';

export default function PatientDashboard() {
  const { user } = useApp();
  const res = useResource(`/patients/${user.id}/record`, ['records', 'emergencies']);
  const notes = useResource('/notifications', ['notifications']);
  const doctors = useResource('/doctors', ['doctors']);
  const audit = useResource('/audit', ['audit', 'records']);
  const [, setParams] = useSearchParams();
  const now = useNow(1000);
  return (
    <Async res={res}>{(r) => {
      const open = r.emergencies.find((e) => e.status !== 'Resolved');
      const doctor = doctors.data?.find((d) => d.id === r.patient.primaryDoctorId);
      return (
        <>
          <div className="mb-6"><h1 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">Welcome, {user.name.split(' ')[0]}</h1><p className="mt-1 text-muted">{user.name}, patient ID <strong className="text-ink">{user.id}</strong>{user.room && <>, room <strong className="text-ink">{user.room}</strong></>}</p></div>

          {open ? (
            <section className="mb-6 rounded-2xl border-2 border-critical bg-white p-5" aria-label="Your emergency request">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2.5"><h2 className="text-xl font-bold">{open.type}</h2><PriorityTag value={open.priority} unconfirmed={!open.priorityConfirmed} /></div><Link className={btn('outline', 'sm')} to="/patient/emergency">See details</Link></div>
              <StatusTracker emergency={open} />
              <p className="mt-4 border-t border-line pt-3">{open.assignedDoctor ? <><strong>{open.assignedDoctor.name}</strong> ({open.assignedDoctor.specialization}). Arrival: {etaText(open, now)}</> : 'A doctor has not been assigned yet. If you feel worse, tell the nearest staff member.'}</p>
            </section>
          ) : (
            <section className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-2xl bg-navy-900 p-5 text-white sm:p-6">
              <button type="button" onClick={() => setParams({ sos: '1' })} className="grid size-28 shrink-0 animate-alert place-items-center rounded-full border-[7px] border-[#f3a19b] bg-critical hover:bg-[#a81c14]"><span className="text-center font-display text-[26px] font-black leading-none"><Siren className="mx-auto mb-1" size={24} aria-hidden />SOS</span></button>
              <div className="min-w-0 flex-1 basis-64"><h2 className="text-xl font-bold text-white">Need urgent help?</h2><p className="mt-1 text-sky-100">Press SOS to send a request to the care team dashboard. This is a simulated alert. In a real emergency in India, call 112 or 108.</p></div>
              <Link to="/patient/emergency" className={btn('light')}>Emergency contacts</Link>
            </section>
          )}

          <div className="grid gap-5 lg:grid-cols-3">
            <NextMedicine r={r} now={now} />
            <Card title="Health overview" className="lg:col-span-2" action={<Link to="/patient/profile" className={btn('ghost', 'sm')}>Edit profile</Link>}>
              <div className="grid gap-6 sm:grid-cols-2">
                <dl className="space-y-3.5">
                  <div><dt className="text-sm text-muted">Care status</dt><dd className="font-semibold">{r.patient.careStatus}</dd></div>
                  <div><dt className="text-sm text-muted">Blood group</dt><dd className="font-semibold">{r.patient.bloodGroup || 'Not recorded'}</dd></div>
                  <div><dt className="mb-1 text-sm text-muted">Conditions</dt><dd><Chips items={r.patient.conditions} /></dd></div>
                  <div><dt className="mb-1 text-sm text-muted">Allergies</dt><dd><Chips items={r.patient.allergies} tone="bad" /></dd></div>
                </dl>
                <Week r={r} />
              </div>
            </Card>

            <Card title="Your doctor">
              {doctor ? <><div className="flex items-start justify-between gap-2"><div><p className="text-lg font-bold">{doctor.name}</p><p className="text-muted">{doctor.specialization}</p></div><AvailTag value={doctor.availability} /></div><p className="mt-3 flex items-center gap-2"><Phone size={17} className="text-sky-600" aria-hidden />{doctor.phone}</p><Link to="/patient/contact" className={btn('outline', 'md', 'mt-4 w-full')}>Contact doctor</Link></>
                : <><p className="text-muted">No primary doctor yet.</p><Link to="/patient/contact" className={btn('outline', 'md', 'mt-4 w-full')}>Find a doctor</Link></>}
            </Card>
            <Card title="Recent activity">
              {audit.data?.filter((a) => !/Logged/.test(a.action)).length ? <ul className="space-y-3">{audit.data.filter((a) => !/Logged/.test(a.action)).slice(0, 5).map((a) => <li key={a.id}><p className="font-medium">{a.action}{a.target && a.target !== user.id && `: ${a.target}`}</p><p className="text-sm text-muted">{a.actorId === user.id ? 'You' : a.actorName}, {timeAgo(a.at, now)}</p></li>)}</ul> : <Empty title="No activity yet" />}
            </Card>
            <Card title="Notifications" action={<Link to="/patient/notifications" className={btn('ghost', 'sm')}>See all</Link>}>
              {notes.data?.length ? <ul className="space-y-3">{notes.data.slice(0, 4).map((n) => <li key={n.id}><p className={cx(!n.read && 'font-semibold')}>{n.title}</p><p className="text-sm text-muted">{n.body}</p></li>)}</ul> : <Empty title="You're all caught up" />}
            </Card>
          </div>
        </>
      );
    }}</Async>
  );
}

export function NextMedicine({ r, now }) {
  const { toast } = useApp();
  const next = nextDose(r.medicines, r.doseLogs, now);
  const overdue = dosesOn(isoDate(), r.medicines, r.doseLogs).filter((d) => d.status === 'Pending' && d.at <= now);
  const focus = overdue[0] || next;
  const { run, busy } = useAction(async (status) => { await api.post(`/medicines/${focus.medicine.id}/dose`, { date: focus.day, time: focus.time, status }); toast(`${focus.medicine.name} marked as ${status.toLowerCase()}`); });
  if (!focus) return <Card title="Next medicine"><Empty title="Nothing scheduled"><Link to="/patient/medicines" className="font-semibold text-sky-600 underline">Add a medicine</Link></Empty></Card>;
  const late = Boolean(overdue[0]);
  return (
    <Card title={late ? 'Medicine to record' : 'Next medicine'}>
      <p className="text-xl font-bold">{focus.medicine.name}</p><p className="text-muted">{focus.medicine.dosage}</p>
      {late ? <p className="mt-4 font-display text-2xl font-bold text-[#a14a00]">Due at {fmtTime(focus.time)}</p>
        : <><p className="mt-4 font-display text-[40px] font-extrabold leading-none tabular-nums tracking-tight text-navy-900" role="timer" aria-live="off">{countdown(focus.at - now)}</p><p className="mt-1.5 text-muted">until {fmtTime(focus.time)}{focus.day !== isoDate() && `, ${fmtDate(focus.day)}`}</p></>}
      <div className="mt-4 flex flex-wrap gap-2">{late ? <><Button size="sm" busy={busy} icon={Check} onClick={() => run('Taken')}>Taken</Button><Button size="sm" kind="outline" disabled={busy} icon={SkipForward} onClick={() => run('Skipped')}>Skipped</Button></> : <Link to="/patient/medicines" className={btn('outline', 'sm')}>See today's schedule</Link>}</div>
    </Card>
  );
}

function Week({ r }) {
  const pct = adherence(r.doseLogs);
  const days = Array.from({ length: 7 }, (_, i) => addDays(isoDate(), i - 6));
  return (
    <div>
      <p className="text-sm text-muted">Doses taken in the last 7 days</p>
      <p className="font-display text-3xl font-extrabold text-navy-900">{pct === null ? 'No record yet' : `${pct}%`}</p>
      <ul className="mt-3 flex gap-1.5">
        {days.map((day) => {
          const logs = r.doseLogs.filter((l) => l.date === day), taken = logs.filter((l) => l.status === 'Taken').length;
          return <li key={day} className="flex-1 text-center" title={`${fmtDate(day)}: ${taken} taken of ${logs.length} recorded`}><span className="flex h-20 items-end overflow-hidden rounded bg-sky-100"><span className="w-full rounded-t bg-sky-500" style={{ height: logs.length ? `${(taken / logs.length) * 100}%` : 0 }} /></span><span className="mt-1 block text-[13px] text-muted">{fmtDay(day).split(' ').find((x) => /[A-Z]/i.test(x))?.replace(',', '')}</span><span className="sr-only">{taken} of {logs.length} taken</span></li>;
        })}
      </ul>
    </div>
  );
}
