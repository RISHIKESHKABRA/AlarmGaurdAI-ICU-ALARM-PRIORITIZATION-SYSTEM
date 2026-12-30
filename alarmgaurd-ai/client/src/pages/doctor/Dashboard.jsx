import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CalendarDays, Check, HeartPulse, Siren, Stethoscope, Users, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { api } from '../../lib/api.js';
import { PRIORITY } from '../../lib/brand.js';
import { useAction, useNow, useResource } from '../../lib/hooks.js';
import { elapsed, fmtDate, fmtDay, fmtTime, timeAgo } from '../../lib/format.js';
import { Async, Button, Card, Empty, FormError, PageHead, PriorityTag, StatusTag, Tag, btn, cx } from '../../components/ui.jsx';

function Stat({ icon: Icon, label, value, to, alert }) {
  return (
    <Link to={to} className={cx('flex flex-col justify-between gap-3 rounded-2xl border p-4 hover:border-navy-700', alert ? 'border-critical bg-critical-soft' : 'border-line bg-white')}>
      <Icon size={22} className={alert ? 'text-critical' : 'text-sky-600'} aria-hidden />
      <span><span className="block font-display text-[34px] font-extrabold leading-none text-navy-900">{value}</span><span className="mt-1.5 block text-[15px] leading-tight text-muted">{label}</span></span>
    </Link>
  );
}

export default function DoctorDashboard() {
  const { user } = useApp();
  const res = useResource('/dashboard', ['dashboard', 'appointments', 'audit']);
  const cases = useResource('/emergencies', ['emergencies']);
  const now = useNow(15000);
  const act = useAction(async (id, status) => api.patch(`/appointments/${id}`, { status }));
  return (
    <>
      <PageHead title={`Hello, ${user.name}`} sub={new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />
      <Async res={res}>{({ stats: s, trend, careStatus, appointments, activity }) => {
        const open = (cases.data || []).filter((e) => e.status !== 'Resolved').sort((a, b) => PRIORITY[b.priority].rank - PRIORITY[a.priority].rank || a.createdAt.localeCompare(b.createdAt));
        return (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <Stat icon={AlertTriangle} label="Critical emergency cases" value={s.critical} to="/doctor/emergencies?priority=CRITICAL" alert={s.critical > 0} />
              <Stat icon={Siren} label="Pending emergency requests" value={s.pending} to="/doctor/emergencies" />
              <Stat icon={HeartPulse} label="Patients under treatment" value={s.underTreatment} to="/doctor/patients" />
              <Stat icon={Users} label="Registered patients" value={s.patients} to="/doctor/patients" />
              <Stat icon={Stethoscope} label={`Available doctors of ${s.doctors}`} value={s.availableDoctors} to="/doctor/emergencies" />
              <Stat icon={CalendarDays} label="Today's appointments" value={s.appointments} to="#appointments" />
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-3">
              <Card title="Open emergencies" className="lg:col-span-2" bodyClass="p-2" action={<Link to="/doctor/emergencies" className={btn('ghost', 'sm')}>Open board</Link>}>
                {open.length ? <ul>{open.slice(0, 5).map((e) => <li key={e.id}><Link to={`/doctor/emergencies?case=${e.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 rounded-xl px-3 py-3 hover:bg-sky-50 sm:grid-cols-[92px_1fr_auto]"><span className="order-2 sm:order-none"><PriorityTag value={e.priority} /></span><span className="min-w-0"><span className="block font-bold">{e.patientName}</span><span className="block text-sm text-muted">{e.type}{e.room && `, room ${e.room}`}</span></span><span className="col-span-2 order-3 flex items-center gap-2 text-sm sm:col-span-1 sm:block sm:text-right"><StatusTag value={e.status} /><span className="block text-muted sm:mt-1">{elapsed(e.createdAt, now)}</span></span></Link></li>)}</ul> : <Empty icon={Check} title="No open emergencies" />}
              </Card>
              <Card title="Today's appointments" className="scroll-mt-20"><div id="appointments">
                {appointments.length ? <ul className="space-y-4">{appointments.map((a) => (
                  <li key={a.id} className="flex gap-3"><span className="w-[74px] shrink-0 font-display font-bold">{fmtTime(a.time)}</span><div className="min-w-0"><p className="font-semibold">{a.patientName} <Tag tone={a.status === 'Requested' ? 'warn' : 'ok'}>{a.status}</Tag></p><p className="text-sm text-muted">{a.reason}. {a.doctorName}</p>
                    {(user.role === 'staff' || a.doctorId === user.id) && <span className="mt-1 flex gap-1.5">{a.status === 'Requested' && <><Button size="sm" kind="outline" icon={Check} disabled={act.busy} onClick={() => act.run(a.id, 'Confirmed')}>Confirm</Button><Button size="sm" kind="ghost" icon={X} disabled={act.busy} onClick={() => act.run(a.id, 'Declined')}>Decline</Button></>}{a.status === 'Confirmed' && <Button size="sm" kind="ghost" icon={Check} disabled={act.busy} onClick={() => act.run(a.id, 'Completed')}>Mark completed</Button>}</span>}
                  </div></li>
                ))}</ul> : <Empty title="No appointments today" />}<FormError>{act.error}</FormError></div>
              </Card>

              <Card title="Emergencies in the last 7 days" className="lg:col-span-2"><TrendChart data={trend} /></Card>
              <Card title="Patients by care status"><CareChart data={careStatus} /></Card>

              <Card title="Recent activity" className="lg:col-span-3"><ul className="grid gap-x-10 gap-y-3 md:grid-cols-2">{activity.map((a) => <li key={a.id} className="flex justify-between gap-4 border-b border-line pb-3"><span><span className="block font-medium">{a.action}</span><span className="text-sm text-muted">{a.actorName}{a.target && `, ${a.target}`}</span></span><span className="shrink-0 text-sm text-muted">{timeAgo(a.at, now)}</span></li>)}</ul></Card>
            </div>
          </>
        );
      }}</Async>
    </>
  );
}

const LEVELS = ['CRITICAL', 'HIGH', 'MODERATE'];
function TrendChart({ data }) {
  const Tip = ({ active, payload, label }) => (active && payload?.length ? <div className="rounded-lg border border-line bg-white px-3 py-2 text-sm shadow-lg"><p className="mb-1 font-semibold">{fmtDate(label)}</p>{LEVELS.map((l) => <p key={l} className="flex items-center gap-2"><i className="size-2.5 rounded-sm" style={{ background: PRIORITY[l].color }} />{PRIORITY[l].label}: {payload[0].payload[l]}</p>)}</div> : null);
  return (
    <>
      <ul className="mb-3 flex flex-wrap gap-4 text-sm">{LEVELS.map((l) => <li key={l} className="flex items-center gap-1.5"><i className="size-3 rounded-sm" style={{ background: PRIORITY[l].color }} aria-hidden />{PRIORITY[l].label}</li>)}</ul>
      <div className="h-56" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: -28, right: 4, top: 4 }}>
            <CartesianGrid vertical={false} stroke="#e4ecf5" /><XAxis dataKey="day" tickFormatter={fmtDay} tickLine={false} axisLine={{ stroke: '#b8c9db' }} tick={{ fill: '#51637d', fontSize: 13 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#51637d', fontSize: 13 }} />
            <Tooltip content={<Tip />} cursor={{ fill: '#f3f9fe' }} />
            {[...LEVELS].reverse().map((l) => <Bar key={l} dataKey={l} stackId="a" fill={PRIORITY[l].color} stroke="#fff" strokeWidth={2} maxBarSize={34} radius={3} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm"><summary className="font-semibold text-sky-600">View as table</summary>
        <table className="mt-2 w-full text-left"><thead><tr className="border-b border-line"><th className="py-1.5">Day</th>{LEVELS.map((l) => <th key={l}>{PRIORITY[l].label}</th>)}</tr></thead><tbody>{data.map((d) => <tr key={d.day} className="border-b border-line"><td className="py-1.5">{fmtDate(d.day)}</td>{LEVELS.map((l) => <td key={l}>{d[l]}</td>)}</tr>)}</tbody></table>
      </details>
    </>
  );
}
function CareChart({ data }) {
  return (
    <div className="h-52" role="img" aria-label={data.map((d) => `${d.name}: ${d.value}`).join(', ')}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 28 }}><XAxis type="number" hide /><YAxis type="category" dataKey="name" width={104} tickLine={false} axisLine={false} tick={{ fill: '#13233c', fontSize: 14 }} /><Tooltip cursor={{ fill: '#f3f9fe' }} formatter={(v) => [v, 'Patients']} /><Bar dataKey="value" fill="#0f73b3" maxBarSize={24} radius={[0, 4, 4, 0]} isAnimationActive={false}><LabelList dataKey="value" position="right" fill="#13233c" fontWeight={700} /></Bar></BarChart>
      </ResponsiveContainer>
    </div>
  );
}
