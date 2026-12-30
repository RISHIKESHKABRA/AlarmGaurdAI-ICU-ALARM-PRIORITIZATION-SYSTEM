import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileBadge, LockKeyhole, Pencil, UserSearch } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { api } from '../../lib/api.js';
import { fmtDate } from '../../lib/format.js';
import { formData, useAction, useResource } from '../../lib/hooks.js';
import { isActive } from '../../lib/doses.js';
import { Async, Button, Card, Chips, Empty, Facts, Field, FormError, Input, Loading, Modal, PageHead, PatientSelect, PriorityTag, Select, StatusTag, Tabs, Tag, Textarea, btn } from '../../components/ui.jsx';
import { EmergencyHistory, HistorySection, MedicineSection, ReportSection } from '../../components/Records.jsx';

const CARE = { 'Under Treatment': 'warn', Stable: 'ok', Discharged: 'grey' };

export function Patients() {
  const [params, setParams] = useSearchParams();
  const id = params.get('id');
  const list = useResource('/patients', ['patients', 'emergencies']);
  return (
    <>
      <PageHead title="Patient management" sub="Search by name, patient ID or contact number." />
      <Async res={list}>{(patients) => {
        const row = patients.find((p) => p.id === id);
        return (
          <>
            <div className="card relative z-10 mb-5 p-5"><PatientSelect patients={patients} value={id} onChange={(x) => setParams({ id: x })} /></div>
            {!id ? <PatientTable patients={patients} onPick={(x) => setParams({ id: x })} />
              : !row ? <Card><Empty icon={UserSearch} title="Patient not found" /></Card>
                : row.restricted ? <Restricted key={id} p={row} onOpen={list.reload} /> : <PatientRecord key={id} id={id} />}
          </>
        );
      }}</Async>
    </>
  );
}

export function PatientTable({ patients, onPick }) {
  if (!patients.length) return <Card><Empty title="No patients to show" /></Card>;
  return (
    <div className="card overflow-hidden">
      <table className="hidden w-full text-left md:table">
        <thead className="bg-sky-100 text-sm"><tr>{['Patient', 'Age and gender', 'Phone', 'Conditions', 'Care status', 'Primary doctor'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">
          {patients.map((p) => (
            <tr key={p.id} className="cursor-pointer hover:bg-sky-50" onClick={() => onPick(p.id)}>
              <td className="px-4 py-3"><button type="button" className="text-left font-bold text-navy-900 underline-offset-2 hover:underline">{p.name}</button><span className="block text-sm text-muted">{p.id}{p.room && `, room ${p.room}`}</span></td>
              <td className="px-4">{p.age}, {p.gender}</td><td className="whitespace-nowrap px-4">{p.phone}</td><td className="px-4">{p.restricted ? <Tag tone="grey"><LockKeyhole size={13} aria-hidden />Restricted</Tag> : p.conditions.join(', ') || <span className="text-muted">None</span>}</td>
              <td className="px-4"><Tag tone={CARE[p.careStatus]}>{p.careStatus}</Tag></td><td className="px-4">{p.primaryDoctorName || <span className="text-muted">Not assigned</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-line md:hidden">
        {patients.map((p) => <li key={p.id}><button type="button" onClick={() => onPick(p.id)} className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left"><span><span className="block text-[17px] font-bold">{p.name}</span><span className="block text-sm text-muted">{p.id}, {p.age}, {p.gender}</span><span className="block text-sm">{p.restricted ? 'Records restricted' : p.conditions.join(', ')}</span></span><Tag tone={CARE[p.careStatus]}>{p.careStatus}</Tag></button></li>)}
      </ul>
    </div>
  );
}

/** Shown when the patient has not shared records with the hospital team. */
export function Restricted({ p, onOpen }) {
  const { toast } = useApp();
  const { run, busy, error } = useAction(async (b) => { await api.post(`/patients/${p.id}/emergency-access`, b); toast('Emergency access opened for 1 hour', { type: 'warning', body: 'The patient has been told and the access is logged.' }); onOpen(); });
  return (
    <div className="card mx-auto max-w-2xl p-6 sm:p-8">
      <LockKeyhole size={34} className="text-navy-700" aria-hidden />
      <h2 className="mt-3 text-2xl font-extrabold">{p.name}'s records are private</h2>
      <p className="mt-2 text-muted">{p.id}, {p.phone}. This patient has not shared their records with the hospital team. Their primary doctor is {p.primaryDoctorName || 'not assigned'}.</p>
      <form className="mt-6 space-y-4 border-t border-line pt-5" onSubmit={(e) => run(formData(e))}>
        <p>If the patient's safety depends on it, you can open the record for 1 hour. Your name and reason are logged, and the patient is notified.</p>
        <Field label="Reason for emergency access"><Textarea name="reason" required minLength={10} maxLength={300} placeholder="For example: patient unconscious on arrival, need allergy details" /></Field>
        <FormError>{error}</FormError><Button type="submit" kind="danger" busy={busy}>Open record for 1 hour</Button>
      </form>
    </div>
  );
}

const ACCESS = { 'primary doctor': 'You are the primary doctor', 'patient consent': 'Shared by the patient', 'open emergency': 'Open emergency', 'emergency access': 'Emergency access, 1 hour' };

export function PatientRecord({ id }) {
  const { user } = useApp();
  const res = useResource(`/patients/${id}/record`, ['records', 'emergencies', 'patients']);
  const [tab, setTab] = useState('overview');
  const [edit, setEdit] = useState(false);
  if (res.loading) return <Loading label="Opening record" />;
  return (
    <Async res={res}>{(r) => {
      const p = r.patient, ec = p.emergencyContact || {};
      const active = r.medicines.filter((m) => isActive(m));
      const of = (t) => r.history.filter((h) => h.type === t).map((h) => `${h.title} (${h.date.slice(0, 4)})`);
      const open = r.emergencies.find((e) => e.status !== 'Resolved');
      return (
        <div className="card">
          <header className="flex flex-wrap items-start justify-between gap-4 p-5">
            <div><h2 className="text-2xl font-extrabold">{p.name}</h2><p className="text-muted">{p.id}, {p.age} years, {p.gender}, blood group {p.bloodGroup || 'unknown'}{p.room && `, room ${p.room}`}</p><div className="mt-2 flex flex-wrap gap-2"><Tag tone={CARE[p.careStatus]}>{p.careStatus}</Tag><Tag tone="grey">{ACCESS[r.access]}</Tag></div></div>
            <div className="flex flex-wrap gap-2"><Button kind="outline" size="sm" icon={Pencil} onClick={() => setEdit(true)}>Care details</Button>{user.role === 'doctor' && <Link to={`/doctor/certificates?patient=${p.id}`} className={btn('outline', 'sm')}><FileBadge size={16} aria-hidden />Certificate</Link>}</div>
          </header>
          {p.allergies.length > 0 && <p className="mx-5 mb-4 rounded-lg border border-critical/40 bg-critical-soft px-3 py-2 font-semibold text-[#8f1812]">Allergies: {p.allergies.join(', ')}</p>}
          {open && <Link to={`/doctor/emergencies?case=${open.id}`} className="mx-5 mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-sky-50 px-3 py-2 hover:border-navy-700"><PriorityTag value={open.priority} /><strong>{open.type}</strong><StatusTag value={open.status} /><span className="font-semibold text-sky-600 underline">Open case {open.id}</span></Link>}
          <Tabs value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'history', label: 'Medical History', count: r.history.length }, { id: 'meds', label: 'Current Medication', count: active.length }, { id: 'reports', label: 'Medical Reports', count: r.reports.length }, { id: 'emergencies', label: 'Emergency Records', count: r.emergencies.length }]} />
          <div className="p-5" role="tabpanel">
            {tab === 'overview' && (
              <div className="grid gap-8 lg:grid-cols-2">
                <section><h3 className="mb-4 text-lg font-bold">Personal details</h3><Facts items={[['Patient name', p.name], ['Patient ID', p.id], ['Date of birth', p.dob && `${fmtDate(p.dob)} (${p.age} years)`], ['Gender', p.gender], ['Blood group', p.bloodGroup], ['Contact', p.phone], ['Emergency contact', ec.name && `${ec.name} (${ec.relation}), ${ec.phone}`], ['Primary doctor', p.primaryDoctorName], ['Address', p.address]]} /></section>
                <section><h3 className="mb-4 text-lg font-bold">Medical summary</h3><Facts cols="" items={[['Known allergies', <Chips key="a" items={p.allergies} tone="bad" />], ['Existing conditions', <Chips key="c" items={p.conditions} />], ['Previous diseases', of('disease').join(', ')], ['Earlier treatments', of('treatment').join(', ')], ['Surgeries', of('surgery').join(', ')], ['Current medicines', active.map((m) => `${m.name}, ${m.dosage}`).join('; ')], ['Previous hospital visits', of('visit').join(', ')]]} /></section>
              </div>
            )}
            {tab === 'history' && <HistorySection patientId={id} items={r.history} />}
            {tab === 'meds' && <MedicineSection patientId={id} items={r.medicines} canEdit={user.role === 'doctor'} />}
            {tab === 'reports' && <ReportSection patientId={id} items={r.reports} />}
            {tab === 'emergencies' && <EmergencyHistory items={r.emergencies} linkTo={(e) => <Link to={`/doctor/emergencies?case=${e.id}`} className="mt-1 inline-block font-semibold text-sky-600 underline">Open case</Link>} />}
          </div>
          <Modal open={edit} onClose={() => setEdit(false)} title="Care details"><CareForm p={p} onDone={() => setEdit(false)} /></Modal>
        </div>
      );
    }}</Async>
  );
}

function CareForm({ p, onDone }) {
  const { toast } = useApp();
  const doctors = useResource('/doctors');
  const { run, busy, error } = useAction(async (b) => { await api.patch(`/patients/${p.id}/care`, { ...b, primaryDoctorId: b.primaryDoctorId || null }); toast('Care details saved'); onDone(); });
  if (!doctors.data) return <Loading />;
  return (
    <form className="space-y-4" onSubmit={(e) => run(formData(e))}>
      <Field label="Care status"><Select name="careStatus" defaultValue={p.careStatus} options={Object.keys(CARE)} /></Field>
      <Field label="Room number"><Input name="room" maxLength={20} defaultValue={p.room} /></Field>
      <Field label="Primary doctor"><Select name="primaryDoctorId" defaultValue={p.primaryDoctorId || ''} placeholder="Not assigned" options={doctors.data.map((d) => [d.id, `${d.name}, ${d.specialization}`])} /></Field>
      <FormError>{error}</FormError><Button type="submit" busy={busy}>Save care details</Button>
    </form>
  );
}

export function Assigned() {
  const { user } = useApp();
  const [, setParams] = useSearchParams();
  const [params] = useSearchParams();
  const id = params.get('id');
  const list = useResource('/patients', ['patients', 'emergencies']);
  return (
    <>
      <PageHead title="Assigned patients" sub={user.role === 'doctor' ? 'Patients you look after, or whose emergency is assigned to you.' : 'Patients who are under treatment now.'}>{id && <Button kind="outline" onClick={() => setParams({})}>Back to list</Button>}</PageHead>
      <Async res={list}>{(all) => {
        const mine = all.filter((p) => (user.role === 'doctor' ? p.primaryDoctorId === user.id || p.openEmergency?.assignedDoctorId === user.id : p.careStatus === 'Under Treatment'));
        const row = mine.find((p) => p.id === id);
        return row && !row.restricted ? <PatientRecord key={id} id={id} /> : row ? <Restricted p={row} onOpen={list.reload} /> : <PatientTable patients={mine} onPick={(x) => setParams({ id: x })} />;
      }}</Async>
    </>
  );
}
