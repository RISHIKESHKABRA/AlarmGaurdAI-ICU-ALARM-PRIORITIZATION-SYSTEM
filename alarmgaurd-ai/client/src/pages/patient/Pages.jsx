import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ambulance, BellRing, Check, Clock, Phone, RotateCcw, Siren, SkipForward, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { api } from '../../lib/api.js';
import { BRAND } from '../../lib/brand.js';
import { formData, useAction, useNow, useResource } from '../../lib/hooks.js';
import { dosesOn } from '../../lib/doses.js';
import { addDays, etaText, fmtDate, fmtDateTime, fmtTime, isoDate } from '../../lib/format.js';
import { Async, AvailTag, Button, Card, Empty, Field, FormError, Input, PageHead, PriorityTag, Select, Tabs, Tag, Textarea, btn, cx } from '../../components/ui.jsx';
import { StatusTracker } from '../../components/Brand.jsx';
import { CertificateList, EmergencyHistory, HistorySection, MedicineSection, ReportSection } from '../../components/Records.jsx';
import Chat from '../../components/Chat.jsx';
import { JULI, remind } from './Area.jsx';
import { NextMedicine } from './Dashboard.jsx';

const useRecord = () => { const { user } = useApp(); return useResource(`/patients/${user.id}/record`, ['records', 'emergencies']); };

// ---- Profile --------------------------------------------------------------
function ChipInput({ label, items, onChange, placeholder }) {
  const [v, setV] = useState('');
  const add = () => { const t = v.trim(); if (t && !items.some((x) => x.toLowerCase() === t.toLowerCase())) onChange([...items, t]); setV(''); };
  return (
    <div>
      <Field label={label}><span className="flex gap-2"><Input value={v} maxLength={60} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><Button kind="outline" onClick={add}>Add</Button></span></Field>
      <ul className="mt-2 flex flex-wrap gap-1.5">{items.map((x) => <li key={x}><Tag>{x}<button type="button" aria-label={`Remove ${x}`} className="-mr-1 p-1" onClick={() => onChange(items.filter((y) => y !== x))}><X size={14} /></button></Tag></li>)}</ul>
    </div>
  );
}

export function Profile() {
  const { user, refreshUser, toast } = useApp();
  const [allergies, setAllergies] = useState(user.allergies);
  const [conditions, setConditions] = useState(user.conditions);
  useEffect(() => { setAllergies(user.allergies); setConditions(user.conditions); }, [user]);
  const { run, busy, error } = useAction(async (f) => {
    const { ecName, ecRelation, ecPhone, ...rest } = f;
    await api.patch('/auth/me', { ...rest, allergies, conditions, emergencyContact: { name: ecName, relation: ecRelation, phone: ecPhone } });
    await refreshUser();
    toast('Profile saved');
  });
  const checks = [['Phone number', user.phone], ['Date of birth', user.dob], ['Blood group', user.bloodGroup], ['Address', user.address], ['Emergency contact', user.emergencyContact?.name && user.emergencyContact?.phone], ['Allergies', user.allergies.length], ['Medical conditions', user.conditions.length]];
  const missing = checks.filter(([, v]) => !v).map(([k]) => k);
  const pct = Math.round(((checks.length - missing.length) / checks.length) * 100);
  const ec = user.emergencyContact || {};
  const years = Math.floor((Date.now() - Date.parse(user.dob)) / 31557600000);
  return (
    <>
      <PageHead title="My profile" sub={`Patient ID ${user.id}${user.dob ? `, age ${years}` : ''}`} />
      <div className="card mb-5 p-5">
        <div className="flex justify-between font-semibold"><span>Profile completion</span><span>{pct}%</span></div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-sky-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Profile completion"><div className={cx('h-full rounded-full transition-[width]', pct === 100 ? 'bg-ok' : 'bg-sky-500')} style={{ width: `${pct}%` }} /></div>
        <p className="mt-2 text-sm text-muted">{missing.length ? `Still to add: ${missing.join(', ').toLowerCase()}. If you have no allergies or conditions, add “None known”.` : 'Complete. Staff will see these details in an emergency.'}</p>
      </div>
      <form key={user.id} onSubmit={(e) => run(formData(e))} className="space-y-5">
        <Card title="Personal details" bodyClass="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Full name"><Input name="name" required minLength={2} defaultValue={user.name} /></Field>
          <Field label="Date of birth"><Input name="dob" type="date" required max={isoDate()} defaultValue={user.dob} /></Field>
          <Field label="Gender"><Select name="gender" defaultValue={user.gender} options={['Female', 'Male', 'Other', 'Prefer not to say']} /></Field>
          <Field label="Blood group"><Select name="bloodGroup" defaultValue={user.bloodGroup} placeholder="Not known" options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']} /></Field>
          <Field label="Contact number"><Input name="phone" type="tel" required defaultValue={user.phone} /></Field>
          <Field label="Room number" hint="If you are admitted."><Input name="room" maxLength={20} defaultValue={user.room} /></Field>
          <Field label="Address" className="sm:col-span-2 lg:col-span-3"><Input name="address" maxLength={200} defaultValue={user.address} /></Field>
        </Card>
        <Card title="Emergency contact" bodyClass="grid gap-4 p-5 sm:grid-cols-3">
          <Field label="Name"><Input name="ecName" defaultValue={ec.name} /></Field><Field label="Relationship"><Input name="ecRelation" defaultValue={ec.relation} /></Field><Field label="Phone"><Input name="ecPhone" type="tel" defaultValue={ec.phone} /></Field>
        </Card>
        <Card title="Medical details" bodyClass="grid gap-6 p-5 sm:grid-cols-2">
          <ChipInput label="Allergies" items={allergies} onChange={setAllergies} placeholder="For example penicillin" /><ChipInput label="Existing medical conditions" items={conditions} onChange={setConditions} placeholder="For example asthma" />
        </Card>
        <FormError>{error}</FormError><Button type="submit" size="lg" busy={busy}>Save profile</Button>
      </form>
    </>
  );
}

// ---- History --------------------------------------------------------------
export function History() {
  const { user } = useApp();
  const res = useRecord();
  const [tab, setTab] = useState('timeline');
  return (
    <>
      <PageHead title="Medical history" sub="Keep past care in one place so a doctor can understand it quickly." />
      <Async res={res}>{(r) => (
        <div className="card">
          <Tabs value={tab} onChange={setTab} tabs={[{ id: 'timeline', label: 'Timeline', count: r.history.length }, { id: 'meds', label: 'Current medications', count: r.medicines.length }, { id: 'reports', label: 'Reports', count: r.reports.length }, { id: 'certs', label: 'Certificates', count: r.certificates.length }]} />
          <div className="p-5" role="tabpanel">
            {tab === 'timeline' && <HistorySection patientId={user.id} items={r.history} />}
            {tab === 'meds' && <MedicineSection patientId={user.id} items={r.medicines} />}
            {tab === 'reports' && <ReportSection patientId={user.id} items={r.reports} />}
            {tab === 'certs' && <CertificateList items={r.certificates} />}
          </div>
        </div>
      )}</Async>
    </>
  );
}

// ---- Medicines ------------------------------------------------------------
const DOSE_TONE = { Taken: 'ok', Skipped: 'warn', Pending: 'grey' };
export function Medicines() {
  const { user, toast } = useApp();
  const res = useRecord();
  const now = useNow(1000);
  const [day, setDay] = useState(isoDate());
  const { run, busy, error } = useAction(async (d, status) => { await api.post(`/medicines/${d.medicine.id}/dose`, { date: d.day, time: d.time, status }); });
  return (
    <>
      <PageHead title="My medicines" sub="Reminders appear while this site is open in your browser.">
        <Button kind="outline" icon={BellRing} disabled={!res.data?.medicines.length} onClick={() => remind(res.data.medicines[0], res.data.medicines[0].times[0], user, toast, true)}>Test a reminder</Button>
      </PageHead>
      <Async res={res}>{(r) => {
        const doses = dosesOn(day, r.medicines, r.doseLogs);
        const today = isoDate();
        // Doses of medicines that were later removed still belong in that day's history.
        const orphan = r.doseLogs.filter((l) => l.date === day && !doses.some((d) => d.id === l.id));
        const upcoming = [...dosesOn(today, r.medicines, r.doseLogs), ...dosesOn(addDays(today, 1), r.medicines, r.doseLogs)].filter((d) => d.at > now && d.status === 'Pending').slice(0, 5);
        return (
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="space-y-5">
              <NextMedicine r={r} now={now} />
              <Card title="Upcoming reminders">{upcoming.length ? <ul className="space-y-2.5">{upcoming.map((d) => <li key={d.id} className="flex items-center gap-3"><Clock size={17} className="shrink-0 text-sky-600" aria-hidden /><span className="flex-1">{d.medicine.name}</span><span className="text-right text-sm text-muted">{d.day === today ? 'Today' : 'Tomorrow'}, {fmtTime(d.time)}</span></li>)}</ul> : <Empty title="No upcoming doses" />}</Card>
            </div>
            <Card title={day === today ? 'Today\'s doses' : `Doses on ${fmtDate(day)}`} className="lg:col-span-2" action={<div className="flex items-center gap-1"><Button size="sm" kind="ghost" onClick={() => setDay(addDays(day, -1))}>Previous day</Button><Button size="sm" kind="ghost" disabled={day >= today} onClick={() => setDay(addDays(day, 1))}>Next day</Button></div>}>
              <FormError>{error}</FormError>
              {doses.length + orphan.length ? (
                <ul className="divide-y divide-line">
                  {doses.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 first:pt-0">
                      <span className="w-20 font-display text-lg font-bold">{fmtTime(d.time)}</span>
                      <span className="min-w-40 flex-1"><span className="block font-semibold">{d.medicine.name}</span><span className="block text-sm text-muted">{d.medicine.dosage}</span></span>
                      <Tag tone={DOSE_TONE[d.status]}>{d.status}</Tag>
                      {d.status === 'Pending' ? <span className="flex gap-2"><Button size="sm" kind="outline" icon={Check} disabled={busy} onClick={() => run(d, 'Taken')}>Taken</Button><Button size="sm" kind="ghost" icon={SkipForward} disabled={busy} onClick={() => run(d, 'Skipped')}>Skip</Button></span>
                        : <Button size="sm" kind="ghost" icon={RotateCcw} disabled={busy} onClick={() => run(d, 'Pending')}>Undo</Button>}
                    </li>
                  ))}
                  {orphan.map((l) => <li key={l.id} className="flex items-center gap-4 py-3.5 text-muted"><span className="w-20">{fmtTime(l.time)}</span><span className="flex-1">{l.medicineName}, {l.dosage}</span><Tag tone={DOSE_TONE[l.status]}>{l.status}</Tag></li>)}
                </ul>
              ) : <Empty title="No doses on this day" />}
            </Card>
            <Card title="Medicine list" className="lg:col-span-3"><MedicineSection patientId={user.id} items={r.medicines} /></Card>
          </div>
        );
      }}</Async>
    </>
  );
}

// ---- Emergency ------------------------------------------------------------
export function Emergency() {
  const res = useResource('/emergencies', ['emergencies']);
  const now = useNow(1000);
  const [, setParams] = useSearchParams();
  return (
    <>
      <PageHead title="Emergency assistance" />
      <p className="mb-5 rounded-xl border border-moderate bg-moderate-soft px-4 py-3"><strong>This prototype simulates emergency alerts.</strong> In a real emergency in India, call <a href="tel:112" className="font-bold underline">112</a> or <a href="tel:108" className="font-bold underline">108</a>, or alert the nearest staff member.</p>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Async res={res}>{(list) => {
            const e = list.find((x) => x.status !== 'Resolved');
            const recent = !e && list[0]?.resolvedAt && now - Date.parse(list[0].resolvedAt) < 3600000 ? list[0] : null;
            const show = e || recent;
            return (
              <>
                {show && (
                  <section className={cx('rounded-2xl border-2 bg-white p-5', e ? 'border-critical' : 'border-ok')} aria-live="polite">
                    <p className="mb-1 font-semibold text-muted">{e ? `Request ${e.id} has been sent to the care team` : `Request ${show.id} is resolved`}</p>
                    <div className="mb-5 flex flex-wrap items-center gap-2.5"><h2 className="text-2xl font-extrabold">{show.type}</h2><PriorityTag value={show.priority} unconfirmed={!show.priorityConfirmed} /></div>
                    <StatusTracker emergency={show} />
                    <div className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
                      <div><p className="text-sm text-muted">Assigned doctor</p>{show.assignedDoctor ? <><p className="text-lg font-bold">{show.assignedDoctor.name}</p><p>{show.assignedDoctor.specialization}, {show.assignedDoctor.phone}</p><p className="text-sm text-muted">Assigned at {fmtTime(show.assignedAt)}</p></> : <p className="font-semibold">Waiting for assignment</p>}</div>
                      <div><p className="text-sm text-muted">Estimated arrival</p><p className="text-lg font-bold">{etaText(show, now)}</p>{etaText(show, now) !== 'Arrived' && <p className="text-sm text-muted">This is an estimate, not a guaranteed time.</p>}</div>
                      <div><p className="text-sm text-muted">Your location</p><p>{[show.room && `Room ${show.room}`, show.location].filter(Boolean).join(', ') || 'Shared from your device'}</p></div>
                      <div><p className="text-sm text-muted">Sent</p><p>{fmtDateTime(show.createdAt)}</p></div>
                    </div>
                    {show.status === 'Resolved' && show.timeline.at(-1).note && <p className="mt-4 rounded-lg bg-ok-soft p-3"><strong>Closing note:</strong> {show.timeline.at(-1).note}</p>}
                  </section>
                )}
                {!e && (
                  <section className="rounded-2xl bg-navy-900 px-5 py-9 text-center text-white">
                    <button type="button" onClick={() => setParams({ sos: '1' })} className="mx-auto grid size-40 animate-alert place-items-center rounded-full border-[9px] border-[#f3a19b] bg-critical hover:bg-[#a81c14]"><span className="font-display text-4xl font-black"><Siren className="mx-auto mb-1" size={34} aria-hidden />SOS</span></button>
                    <p className="mx-auto mt-5 max-w-md text-lg">Press to describe what is happening and where you are.</p>
                  </section>
                )}
                <Card title="Past requests"><EmergencyHistory items={list.filter((x) => x.status === 'Resolved')} /></Card>
              </>
            );
          }}</Async>
        </div>
        <div className="space-y-5">
          <Card title="Emergency contacts">
            <ul className="space-y-5">
              <li><p className="text-sm text-muted">National emergency number (real)</p><a href="tel:112" className="font-display text-2xl font-extrabold text-critical underline">112</a></li>
              <li><p className="text-sm text-muted">Ambulance in most states (real)</p><a href="tel:108" className="font-display text-2xl font-extrabold text-critical underline">108</a></li>
              <li><p className="text-sm text-muted">Hospital emergency desk (sample)</p><p className="text-lg font-bold">{BRAND.hospitalEmergency}</p></li>
              <li><p className="text-sm text-muted">Emergency doctor (sample)</p><p className="text-lg font-bold">{BRAND.emergencyDoctor.name}</p><p>{BRAND.emergencyDoctor.role}, {BRAND.emergencyDoctor.phone}</p></li>
            </ul>
          </Card>
          <Card title="Available support">
            <ul className="space-y-3"><li className="flex gap-3"><Ambulance size={20} className="mt-0.5 shrink-0 text-sky-600" aria-hidden />Emergency ward, ground floor, open 24 hours</li><li className="flex gap-3"><Phone size={20} className="mt-0.5 shrink-0 text-sky-600" aria-hidden />Nurse call button beside every bed</li></ul>
            <p className="mt-4 text-sm text-muted">While you wait: stay where you are, sit or lie down safely, and keep your phone near you.</p>
          </Card>
        </div>
      </div>
    </>
  );
}

// ---- Contact doctor -------------------------------------------------------
const APPT_TONE = { Requested: 'warn', Confirmed: 'ok', Completed: 'sky', Declined: 'bad', Cancelled: 'grey' };
export function ContactDoctor() {
  const { toast, user } = useApp();
  const doctors = useResource('/doctors', ['doctors']);
  const appts = useResource('/appointments', ['appointments']);
  const [doctorId, setDoctorId] = useState(user.primaryDoctorId || '');
  const [formKey, setKey] = useState(0);
  const book = useAction(async (b) => { await api.post('/appointments', b); toast('Appointment requested', { body: 'You will get a notification when the doctor replies.' }); setKey((k) => k + 1); });
  const cancel = useAction(async (id) => { await api.patch(`/appointments/${id}`, { status: 'Cancelled' }); toast('Appointment cancelled'); });
  return (
    <>
      <PageHead title="Contact a doctor" sub="For anything urgent, use the SOS button instead." />
      <Async res={doctors}>{(list) => (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <div className="grid gap-4 sm:grid-cols-2">
              {list.map((d) => (
                <article key={d.id} className="card flex flex-col p-5">
                  <div className="flex items-start justify-between gap-2"><h2 className="text-lg font-bold">{d.name}</h2><AvailTag value={d.availability} /></div>
                  <p className="font-medium text-sky-600">{d.specialization}</p><p className="mt-1 text-sm text-muted">{d.qualification}{d.experience ? `, ${d.experience} years` : ''}</p>
                  <p className="mt-3 flex items-center gap-2"><Phone size={16} className="text-sky-600" aria-hidden />{d.phone}</p>
                  <a href="#book" onClick={() => setDoctorId(d.id)} className={btn('outline', 'sm', 'mt-4 self-start')}>Request appointment</a>
                </article>
              ))}
            </div>
            <Card title="My appointments"><Async res={appts}>{(a) => (a.length ? <ul className="divide-y divide-line">{[...a].reverse().map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0"><div><p className="font-semibold">{x.doctorName}</p><p className="text-sm text-muted">{fmtDate(x.date)} at {fmtTime(x.time)}. {x.reason}</p></div><div className="flex items-center gap-2"><Tag tone={APPT_TONE[x.status]}>{x.status}</Tag>{['Requested', 'Confirmed'].includes(x.status) && x.date >= isoDate() && <Button size="sm" kind="ghost" disabled={cancel.busy} onClick={() => cancel.run(x.id)}>Cancel</Button>}</div></li>)}</ul> : <Empty title="No appointments yet" />)}</Async><FormError>{cancel.error}</FormError></Card>
          </div>
          <div id="book" className="scroll-mt-20"><Card title="Request an appointment">
            <form key={formKey} className="space-y-4" onSubmit={(e) => book.run(formData(e))}>
              <Field label="Doctor"><Select name="doctorId" required value={doctorId} onChange={(e) => setDoctorId(e.target.value)} placeholder="Choose a doctor" options={list.map((d) => [d.id, `${d.name}, ${d.specialization}`])} /></Field>
              <div className="grid grid-cols-2 gap-3"><Field label="Date"><Input name="date" type="date" required min={isoDate()} defaultValue={addDays(isoDate(), 1)} /></Field><Field label="Time"><Input name="time" type="time" required defaultValue="10:00" min="08:00" max="20:00" /></Field></div>
              <Field label="Reason"><Textarea name="reason" required minLength={3} maxLength={300} /></Field>
              <FormError>{book.error}</FormError><Button type="submit" className="w-full" busy={book.busy}>Send request</Button>
            </form>
          </Card></div>
        </div>
      )}</Async>
    </>
  );
}

export function JuliPage() {
  return (
    <>
      <PageHead title="Juli, your healthcare assistant" sub="General information only. Juli does not diagnose, prescribe or replace a doctor."><Link to="/patient/contact" className={btn('outline')}>Contact a doctor</Link></PageHead>
      <Chat {...JULI} className="card h-[calc(100dvh-15rem)] min-h-[440px] overflow-hidden" />
    </>
  );
}
