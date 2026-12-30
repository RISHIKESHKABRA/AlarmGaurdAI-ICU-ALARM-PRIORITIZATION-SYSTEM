import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, MapPin, Siren } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { api } from '../../lib/api.js';
import { PRIORITY, STATUSES } from '../../lib/brand.js';
import { formData, useAction, useNow, useResource } from '../../lib/hooks.js';
import { isActive } from '../../lib/doses.js';
import { elapsed, etaText, fmtDateTime, fmtTime } from '../../lib/format.js';
import { Async, AvailTag, Button, Card, Chips, Empty, Facts, Field, FormError, Input, Modal, PageHead, PriorityTag, Select, StatusTag, Textarea, btn, cx } from '../../components/ui.jsx';
import { StatusTracker } from '../../components/Brand.jsx';

const SORTS = [['urgent', 'Most urgent first'], ['newest', 'Newest first'], ['oldest', 'Longest waiting first']];
const TIMES = [['1', 'Last hour'], ['24', 'Last 24 hours'], ['168', 'Last 7 days']];
const place = (e) => [e.room && `Room ${e.room}`, e.location].filter(Boolean).join(', ') || (e.coords ? 'Device location' : 'Not given');
const waited = (e, now) => elapsed(e.createdAt, e.resolvedAt ? Date.parse(e.resolvedAt) : now);

export default function Emergencies() {
  const [params, setParams] = useSearchParams();
  const res = useResource('/emergencies', ['emergencies']);
  const caseId = params.get('case');
  return (
    <Async res={res}>{(list) => {
      if (caseId) {
        const e = list.find((x) => x.id === caseId);
        return e ? <CaseView key={e.id} e={e} /> : <Card><Empty title={`Case ${caseId} was not found`}><Link className="font-semibold text-sky-600 underline" to="/doctor/emergencies">Back to the board</Link></Empty></Card>;
      }
      return <Board list={list} params={params} setParams={setParams} />;
    }}</Async>
  );
}

function Board({ list, params, setParams }) {
  const now = useNow(5000);
  const f = { priority: params.get('priority') || '', status: params.get('status') || 'open', condition: params.get('condition') || '', doctor: params.get('doctor') || '', time: params.get('time') || '', sort: params.get('sort') || 'urgent' };
  const set = (k, v) => setParams((p) => { if (v) p.set(k, v); else p.delete(k); return p; }, { replace: true });
  const doctors = [...new Map(list.filter((e) => e.assignedDoctor).map((e) => [e.assignedDoctor.id, e.assignedDoctor.name]))];
  const shown = useMemo(() => list.filter((e) => (!f.priority || e.priority === f.priority) && (f.status === 'all' || (f.status === 'open' ? e.status !== 'Resolved' : e.status === f.status))
    && (!f.condition || e.condition === f.condition) && (!f.doctor || (f.doctor === 'none' ? !e.assignedDoctorId : e.assignedDoctorId === f.doctor)) && (!f.time || now - Date.parse(e.createdAt) < Number(f.time) * 3600000))
    .sort((a, b) => (f.sort === 'newest' ? b.createdAt.localeCompare(a.createdAt) : f.sort === 'oldest' ? a.createdAt.localeCompare(b.createdAt)
      : (a.status === 'Resolved') - (b.status === 'Resolved') || PRIORITY[b.priority].rank - PRIORITY[a.priority].rank || a.createdAt.localeCompare(b.createdAt))), [list, now, f.priority, f.status, f.condition, f.doctor, f.time, f.sort]);
  const open = list.filter((e) => e.status !== 'Resolved');
  const row = { CRITICAL: 'border-l-critical bg-critical-soft', HIGH: 'border-l-high', MODERATE: 'border-l-moderate' };
  return (
    <>
      <PageHead title="Emergency management" sub={`${open.length} open ${open.length === 1 ? 'case' : 'cases'}. New requests appear here automatically.`} />
      <div className="mb-4 grid grid-cols-3 gap-3">
        {Object.entries(PRIORITY).map(([k, p]) => { const n = open.filter((e) => e.priority === k).length; return (
          <button key={k} type="button" aria-pressed={f.priority === k} onClick={() => set('priority', f.priority === k ? '' : k)} className={cx('rounded-2xl border-2 p-3.5 text-left sm:p-4', p.soft, f.priority === k && 'outline-3 outline-offset-2 outline-navy-900')}>
            <span className="font-display text-3xl font-extrabold text-navy-900">{n}</span><span className="block font-bold text-navy-900">{p.label}</span><span className="hidden text-sm sm:block">{p.hint}</span></button>); })}
      </div>
      <div className="card mb-4 grid grid-cols-2 gap-3 p-4 lg:grid-cols-6">
        <Field label="Priority"><Select value={f.priority} onChange={(e) => set('priority', e.target.value)} placeholder="All" options={Object.entries(PRIORITY).map(([k, p]) => [k, p.label])} /></Field>
        <Field label="Status"><Select value={f.status} onChange={(e) => set('status', e.target.value)} options={[['open', 'All open'], ['all', 'All cases'], ...STATUSES.map((s) => [s, s])]} /></Field>
        <Field label="Condition"><Select value={f.condition} onChange={(e) => set('condition', e.target.value)} placeholder="All" options={['Unresponsive', 'Severe distress', 'Uncomfortable', 'Stable']} /></Field>
        <Field label="Doctor"><Select value={f.doctor} onChange={(e) => set('doctor', e.target.value)} placeholder="All" options={[['none', 'Not assigned'], ...doctors]} /></Field>
        <Field label="Received"><Select value={f.time} onChange={(e) => set('time', e.target.value)} placeholder="Any time" options={TIMES} /></Field>
        <Field label="Sort by"><Select value={f.sort} onChange={(e) => set('sort', e.target.value)} options={SORTS} /></Field>
      </div>
      {!shown.length ? <Card><Empty icon={Siren} title="No cases match these filters"><Button size="sm" kind="outline" className="mt-2" onClick={() => setParams({})}>Clear filters</Button></Empty></Card> : (
        <>
          <div className="card hidden overflow-x-auto xl:block">
            <table className="w-full text-left text-[15px]">
              <thead className="bg-sky-100 text-sm"><tr>{['Priority', 'Patient', 'Emergency', 'Location', 'Received', 'Doctor', 'Status', ''].map((h, i) => <th key={i} className="px-3.5 py-3 font-semibold">{h || <span className="sr-only">Action</span>}</th>)}</tr></thead>
              <tbody>{shown.map((e) => (
                <tr key={e.id} className={cx('border-l-4 border-t border-t-line align-top', e.status === 'Resolved' ? 'border-l-line' : row[e.priority])}>
                  <td className="px-3.5 py-3.5"><PriorityTag value={e.priority} />{!e.priorityConfirmed && <span className="mt-1 block text-sm text-muted">Suggested</span>}</td>
                  <td className="px-3.5 py-3.5"><strong>{e.patientName}</strong><span className="block text-sm text-muted">{e.patientId}</span></td><td className="px-3.5 py-3.5">{e.type}<span className="block text-sm text-muted">{e.condition}</span></td>
                  <td className="px-3.5 py-3.5">{!e.location && e.room ? <span className="whitespace-nowrap">{place(e)}</span> : place(e)}</td><td className="whitespace-nowrap px-3.5 py-3.5">{fmtTime(e.createdAt)}<span className="block text-sm text-muted">{waited(e, now)}{e.resolvedAt ? ' total' : ' waiting'}</span></td>
                  <td className="px-3.5 py-3.5">{e.assignedDoctor?.name || <span className="font-semibold text-critical">Not assigned</span>}{e.assignedDoctor && <span className="block text-sm text-muted">Arrival {etaText(e, now).toLowerCase()}</span>}</td>
                  <td className="px-3.5 py-3.5"><StatusTag value={e.status} /></td><td className="px-3.5 py-3"><Link to={`/doctor/emergencies?case=${e.id}`} className={btn(e.status === 'Resolved' ? 'outline' : 'primary', 'sm')} aria-label={`${e.status === 'Resolved' ? 'View' : 'Manage'} ${e.id}`}>{e.status === 'Resolved' ? 'View' : 'Manage'}</Link></td>
                </tr>))}</tbody>
            </table>
          </div>
          <ul className="space-y-3 xl:hidden">{shown.map((e) => (
            <li key={e.id}><Link to={`/doctor/emergencies?case=${e.id}`} className={cx('block rounded-xl border border-l-[6px] border-line p-4', e.status === 'Resolved' ? 'bg-white' : row[e.priority], e.priority !== 'CRITICAL' && 'bg-white')}>
              <span className="flex flex-wrap items-center justify-between gap-2"><strong className="text-lg">{e.patientName}</strong><PriorityTag value={e.priority} unconfirmed={!e.priorityConfirmed} /></span>
              <span className="block">{e.type}, {e.condition.toLowerCase()}</span><span className="block text-sm text-muted">{e.patientId}. {place(e)}. Received {fmtTime(e.createdAt)}, {waited(e, now)}</span>
              <span className="mt-2 flex flex-wrap items-center gap-2 text-sm"><StatusTag value={e.status} />{e.assignedDoctor ? <span>{e.assignedDoctor.name}, arrival {etaText(e, now).toLowerCase()}</span> : <strong className="text-critical">No doctor assigned</strong>}</span></Link></li>))}</ul>
        </>
      )}
    </>
  );
}

// ---- One case: review history, confirm priority, assign doctor, update status ----
const Step = ({ n, title, done, children }) => (
  <section className="card p-5"><h2 className="mb-4 flex items-center gap-3 text-lg font-bold"><span className={cx('grid size-8 shrink-0 place-items-center rounded-full text-[15px]', done ? 'bg-ok text-white' : 'bg-navy-900 text-white')}>{done ? <Check size={17} aria-label="Done" /> : n}</span>{title}</h2>{children}</section>
);

function CaseView({ e }) {
  const now = useNow(1000);
  const closed = e.status === 'Resolved';
  return (
    <>
      <Link to="/doctor/emergencies" className="mb-4 inline-flex min-h-9 items-center gap-1.5 font-semibold text-sky-600 underline"><ArrowLeft size={17} aria-hidden />Emergency board</Link>
      <div className={cx('mb-5 rounded-2xl border-2 bg-white p-5', closed ? 'border-ok' : PRIORITY[e.priority].soft.split(' ')[0])}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h1 className="text-2xl font-extrabold">{e.patientName}: {e.type}</h1><p className="mt-1 text-muted">{e.id}, patient {e.patientId}. Received {fmtDateTime(e.createdAt)}</p></div>
          <div className="sm:text-right"><PriorityTag value={e.priority} unconfirmed={!e.priorityConfirmed} /><p className="mt-1.5 font-display text-xl font-bold tabular-nums">{waited(e, now)}</p><p className="text-sm text-muted">{closed ? 'total time' : 'since request'}</p></div>
        </div>
        <div className="my-5"><StatusTracker emergency={e} /></div>
        <Facts cols="sm:grid-cols-2 lg:grid-cols-4" items={[['Current condition', e.condition], ['Location', <span key="l">{place(e)}{e.coords && <a className="mt-0.5 flex items-center gap-1 text-sky-600 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${e.coords.lat}&mlon=${e.coords.lng}#map=17/${e.coords.lat}/${e.coords.lng}`}><MapPin size={15} aria-hidden />Open map</a>}</span>], ['Assigned doctor', e.assignedDoctor ? `${e.assignedDoctor.name}, ${e.assignedDoctor.specialization}` : 'Not assigned'], ['Estimated arrival', etaText(e, now)]]} />
        {e.description && <p className="mt-4 border-t border-line pt-4"><span className="text-muted">Patient wrote:</span> {e.description}</p>}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <History e={e} />
        <Priority e={e} closed={closed} />
        <Assign e={e} closed={closed} />
        <Progress e={e} closed={closed} />
        <Card title="Case timeline" className="lg:col-span-2"><ol className="space-y-3">{e.timeline.map((t, i) => <li key={i} className="grid gap-x-4 sm:grid-cols-[190px_1fr]"><span className="text-muted">{fmtDateTime(t.at)}</span><span><strong>{t.status}</strong> by {t.by}{t.note && `. ${t.note}`}</span></li>)}</ol></Card>
      </div>
    </>
  );
}

function History({ e }) {
  const res = useResource(`/patients/${e.patientId}/record`, ['records']);
  return (
    <Step n={1} title="Review the patient's history" done={e.priorityConfirmed}>
      {res.error ? <p className="text-muted">{res.error.message}</p> : <Async res={res}>{(r) => (
        <><Facts cols="" items={[['Patient', `${r.patient.age} years, ${r.patient.gender}, blood group ${r.patient.bloodGroup || 'unknown'}`], ['Allergies', <Chips key="a" items={r.patient.allergies} tone="bad" />], ['Existing conditions', <Chips key="c" items={r.patient.conditions} />], ['Current medicines', r.medicines.filter((m) => isActive(m)).map((m) => `${m.name}, ${m.dosage}`).join('; ')], ['Recent history', r.history.slice(0, 3).map((h) => `${h.title} (${h.date.slice(0, 4)})`).join(', ')], ['Emergency contact', r.patient.emergencyContact?.name && `${r.patient.emergencyContact.name} (${r.patient.emergencyContact.relation}), ${r.patient.emergencyContact.phone}`]]} />
          <Link to={`/doctor/patients?id=${e.patientId}`} className={btn('outline', 'sm', 'mt-5')}>Open full record</Link></>)}</Async>}
    </Step>
  );
}

function Priority({ e, closed }) {
  const { toast } = useApp();
  const [p, setP] = useState(e.priority);
  const { run, busy, error } = useAction(async (b) => { await api.patch(`/emergencies/${e.id}/priority`, { priority: p, reason: b.reason || '' }); toast(p === e.suggestedPriority ? 'Priority confirmed' : 'Priority changed'); });
  return (
    <Step n={2} title="Confirm the priority" done={e.priorityConfirmed}>
      <p>Suggested: <strong>{PRIORITY[e.suggestedPriority].label}</strong></p>
      <ul className="mt-2 space-y-1.5 text-[15px]">{e.triageReasons.map((r, i) => <li key={i} className="flex items-start gap-2.5"><i className="mt-1.5 size-3 shrink-0 rounded-sm" style={{ background: PRIORITY[r.level].color }} aria-hidden /><span>{r.rule} <span className="text-muted">({PRIORITY[r.level].label})</span></span></li>)}</ul>
      <p className="mt-3 text-sm text-muted">Demonstration rules only. This is not a clinically validated triage tool.</p>
      {e.priorityConfirmed && <p className="mt-3 rounded-lg bg-ok-soft px-3 py-2">{e.priorityBy} set this to <strong>{PRIORITY[e.priority].label}</strong>.{e.priorityReason && ` Reason: ${e.priorityReason}`}</p>}
      {!closed && (
        <form className="mt-4 space-y-4 border-t border-line pt-4" onSubmit={(ev) => run(formData(ev))}>
          <fieldset><legend className="mb-2 text-sm font-semibold">Your decision</legend><div className="grid grid-cols-3 gap-2">{Object.entries(PRIORITY).map(([k, x]) => <label key={k} className={cx('flex min-h-11 cursor-pointer items-center justify-center rounded-lg border-2 px-2 font-bold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-sky-500', p === k ? `${x.chip} border-navy-900` : 'border-line hover:border-navy-500')}><input type="radio" className="sr-only" name="p" checked={p === k} onChange={() => setP(k)} />{x.label}</label>)}</div></fieldset>
          {p !== e.suggestedPriority && <Field label="Reason for changing it"><Input name="reason" required minLength={5} maxLength={300} defaultValue={p === e.priority ? e.priorityReason : ''} /></Field>}
          <FormError>{error}</FormError><Button type="submit" busy={busy} disabled={e.priorityConfirmed && p === e.priority}>{p === e.suggestedPriority ? 'Confirm priority' : 'Change priority'}</Button>
        </form>
      )}
    </Step>
  );
}

function Assign({ e, closed }) {
  const { toast } = useApp();
  const res = useResource('/doctors', ['doctors']);
  const [doctorId, setId] = useState(e.assignedDoctorId || '');
  const arrived = STATUSES.indexOf(e.status) >= 4;
  const { run, busy, error } = useAction(async (b) => {
    if (doctorId === e.assignedDoctorId) { await api.patch(`/emergencies/${e.id}/eta`, b); toast('Arrival estimate updated', { body: 'The patient can see the new estimate.' }); }
    else { const r = await api.post(`/emergencies/${e.id}/assign`, { ...b, doctorId }); toast(`${r.assignedDoctor.name} assigned`, { body: 'The doctor and the patient have been notified.' }); }
  });
  const same = doctorId && doctorId === e.assignedDoctorId;
  return (
    <Step n={3} title="Assign a doctor" done={Boolean(e.assignedDoctorId)}>
      {e.assignedDoctor && <p className="mb-4 rounded-lg bg-ok-soft px-3 py-2"><strong>{e.assignedDoctor.name}</strong> assigned at {fmtTime(e.assignedAt)}.</p>}
      {closed ? !e.assignedDoctor && <p className="text-muted">No doctor was assigned.</p> : (
        <form className="space-y-4" onSubmit={(ev) => run(formData(ev))}>
          <Async res={res}>{(list) => <fieldset><legend className="sr-only">Doctors</legend><div className="space-y-2">{[...list].sort((a, b) => ['Available', 'Busy', 'Off Duty'].indexOf(a.availability) - ['Available', 'Busy', 'Off Duty'].indexOf(b.availability)).map((d) => (
            <label key={d.id} className={cx('flex items-center gap-3 rounded-lg border-2 px-3 py-2.5 has-focus-visible:outline-3 has-focus-visible:outline-sky-500', d.availability === 'Off Duty' ? 'border-line opacity-60' : 'cursor-pointer hover:border-navy-500', doctorId === d.id ? 'border-sky-500 bg-sky-50' : 'border-line')}>
              <input type="radio" name="d" className="size-5 accent-sky-600" disabled={d.availability === 'Off Duty'} checked={doctorId === d.id} onChange={() => setId(d.id)} />
              <span className="min-w-0 flex-1"><span className="block font-bold">{d.name}</span><span className="block text-sm text-muted">{d.specialization}{d.openCases > 0 && `, ${d.openCases} open ${d.openCases === 1 ? 'case' : 'cases'}`}</span></span><AvailTag value={d.availability} /></label>))}</div></fieldset>}</Async>
          {!(same && arrived) && <Field label="Estimated arrival, in minutes" hint="Shown to the patient as an estimate, not a guarantee."><Input key={e.etaMinutes} name="etaMinutes" type="number" min="1" max="240" required defaultValue={e.etaMinutes || 5} className="max-w-32" /></Field>}
          <FormError>{error}</FormError>
          {!(same && arrived) && <Button type="submit" busy={busy} disabled={!doctorId}>{same ? 'Update estimate' : e.assignedDoctorId ? 'Change doctor' : 'Assign doctor'}</Button>}
        </form>
      )}
    </Step>
  );
}

function Progress({ e, closed }) {
  const { toast } = useApp();
  const [closing, setClosing] = useState(false);
  const { run, busy, error } = useAction(async (status, note = '') => { await api.patch(`/emergencies/${e.id}/status`, { status, note }); setClosing(false); toast(status === 'Resolved' ? 'Case resolved' : `Status: ${status}`, { body: 'The patient can see this now.' }); });
  const i = STATUSES.indexOf(e.status);
  return (
    <Step n={4} title="Update the status" done={closed}>
      {closed ? <p>Closed at {fmtDateTime(e.resolvedAt)}. {e.timeline.at(-1).note}</p> : (
        <>
          <p className="mb-4">Now: <StatusTag value={e.status} /></p>
          <div className="grid gap-2">
            {STATUSES.slice(1, 6).map((s, k) => { const idx = k + 1; if (idx <= i || s === 'Doctor Assigned') return null; const need = idx > 2 && !e.assignedDoctorId; return <Button key={s} kind={idx === Math.max(i + 1, 1) || (i === 2 && idx === 3) ? 'primary' : 'outline'} disabled={busy || need} onClick={() => run(s)}>{s}</Button>; })}
            <Button kind="outline" disabled={busy} onClick={() => setClosing(true)}>Resolve case</Button>
          </div>
          {!e.assignedDoctorId && <p className="mt-3 text-sm text-muted">Assign a doctor to unlock the later steps.</p>}
          {!closing && <div className="mt-3"><FormError>{error}</FormError></div>}
        </>
      )}
      <Modal open={closing} onClose={() => setClosing(false)} title={`Resolve ${e.id}`}>
        <form className="space-y-4" onSubmit={(ev) => { const f = formData(ev); run('Resolved', f.note); }}>
          <Field label="Closing note" hint="The patient can read this note."><Textarea name="note" required minLength={5} maxLength={500} placeholder="For example: treated and moved to ward for observation" /></Field>
          <FormError>{error}</FormError><Button type="submit" busy={busy}>Resolve case</Button>
        </form>
      </Modal>
    </Step>
  );
}
