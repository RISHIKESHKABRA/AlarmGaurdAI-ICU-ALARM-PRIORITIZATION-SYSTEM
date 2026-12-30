import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';
import { api } from '../../lib/api.js';
import { addDays, isoDate } from '../../lib/format.js';
import { formData, useAction, useResource } from '../../lib/hooks.js';
import { Async, Button, Card, Facts, Field, FormError, Input, Modal, PageHead, PatientSelect, Select, Textarea } from '../../components/ui.jsx';
import { CertificateActions, CertificateList, CertificatePreview } from '../../components/Records.jsx';
import Chat from '../../components/Chat.jsx';

export function Certificates() {
  const { user } = useApp();
  const patients = useResource('/patients', ['patients']);
  const issued = useResource('/certificates', ['certificates']);
  return (
    <>
      <PageHead title="Medical certificate generator" sub="Certificates from this prototype are always marked SAMPLE." />
      {user.role === 'doctor' ? <Async res={patients}>{(list) => <CertForm patients={list} />}</Async> : <p className="card mb-5 p-5">Only doctors can issue certificates. You can view the ones already issued.</p>}
      <Card title="Issued certificates" className="mt-5"><Async res={issued}>{(c) => <CertificateList items={c} showPatient />}</Async></Card>
    </>
  );
}

function CertForm({ patients }) {
  const { user, toast } = useApp();
  const [params] = useSearchParams();
  const [f, setF] = useState({ patientId: params.get('patient') || '', findings: '', examinationDate: isoDate(), restDays: 3, restFrom: isoDate(), restTo: addDays(isoDate(), 2), hospital: user.hospital, remarks: '' });
  const [reviewed, setReviewed] = useState(false);
  const [preview, setPreview] = useState(false);
  const [done, setDone] = useState(null);
  const row = patients.find((p) => p.id === f.patientId);
  const rec = useResource(row && !row.restricted ? `/patients/${row.id}/record` : null);
  const set = (k) => (e) => {
    const v = e.target.value;
    setF((o) => {
      const n = { ...o, [k]: v };
      // Keep duration and dates in agreement.
      if ((k === 'restDays' || k === 'restFrom') && n.restFrom && Number(n.restDays) > 0) n.restTo = addDays(n.restFrom, Math.min(365, Number(n.restDays)) - 1);
      if (k === 'restTo' && v && n.restFrom && v >= n.restFrom) n.restDays = Math.round((Date.parse(v) - Date.parse(n.restFrom)) / 86400000) + 1;
      return n;
    });
  };
  const draft = rec.data && { ...f, patientName: rec.data.patient.name, patientDob: rec.data.patient.dob, patientGender: rec.data.patient.gender, doctorName: user.name, registrationNo: user.registrationNo, specialization: user.specialization, issuedAt: new Date().toISOString() };
  const { run, busy, error } = useAction(async () => {
    const c = await api.post('/certificates', { ...f, reviewed });
    setDone(c); setReviewed(false); toast(`${c.id} issued`, { body: 'You can download or print it now.' });
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(); }} className="card relative z-10 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
      <div className="sm:col-span-2 lg:col-span-3"><PatientSelect patients={patients} value={f.patientId} onChange={(id) => { setF({ ...f, patientId: id }); setDone(null); }} />{row?.restricted && <p className="mt-2 font-semibold text-critical">This patient has not shared their records. Open the record with emergency access first.</p>}</div>
      <Field label="Diagnosis or clinical findings" className="sm:col-span-2 lg:col-span-3"><Textarea rows={2} required minLength={3} maxLength={500} value={f.findings} onChange={set('findings')} /></Field>
      <Field label="Examination date"><Input type="date" required max={isoDate()} value={f.examinationDate} onChange={set('examinationDate')} /></Field>
      <Field label="Rest starts"><Input type="date" required min={f.examinationDate} value={f.restFrom} onChange={set('restFrom')} /></Field>
      <div className="grid grid-cols-[110px_1fr] gap-3"><Field label="Rest, days"><Input type="number" min="1" max="365" required value={f.restDays} onChange={set('restDays')} /></Field><Field label="Rest ends"><Input type="date" required min={f.restFrom} value={f.restTo} onChange={set('restTo')} /></Field></div>
      <Field label="Doctor's name"><Input value={user.name} readOnly className="bg-sky-50" /></Field>
      <Field label="Medical registration number"><Input value={user.registrationNo} readOnly className="bg-sky-50" /></Field>
      <Field label="Hospital name"><Input required minLength={2} maxLength={100} value={f.hospital} onChange={set('hospital')} /></Field>
      <p className="-mt-2 text-sm text-muted sm:col-span-2 lg:col-span-3">Name and registration number come from your account, so nobody can issue a certificate as another doctor.</p>
      <Field label="Additional remarks" className="sm:col-span-2 lg:col-span-3"><Input maxLength={500} value={f.remarks} onChange={set('remarks')} /></Field>
      <label className="flex gap-3 sm:col-span-2 lg:col-span-3"><input type="checkbox" required checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} className="mt-0.5 size-5 accent-sky-600" /><span>I have examined this patient and completed the clinical review.</span></label>
      <div className="space-y-3 sm:col-span-2 lg:col-span-3">
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-2"><Button kind="outline" icon={Eye} disabled={!draft} onClick={() => setPreview(true)}>Preview certificate</Button><Button type="submit" busy={busy} disabled={!draft}>Issue certificate</Button></div>
        {done && <div className="flex flex-wrap items-center gap-3 rounded-lg bg-ok-soft p-3"><strong>{done.id} issued for {done.patientName}</strong><CertificateActions cert={done} /></div>}
      </div>
      <Modal open={preview} onClose={() => setPreview(false)} title="Certificate preview" wide>{draft && <CertificatePreview cert={draft} />}</Modal>
    </form>
  );
}

export function JohnPage() {
  const { user } = useApp();
  const patients = useResource('/patients', ['patients']);
  const [patientId, setId] = useState(null);
  return (
    <>
      <PageHead title="Mr. John, assistant for the care team" sub="Finds and organises recorded information. Clinical decisions stay with you." />
      <div className="relative z-10 mb-4 max-w-xl">{patients.data && <PatientSelect patients={patients.data} value={patientId} onChange={setId} label="Patient to ask about" />}</div>
      <Chat bot="john" name="Mr. John" patientId={patientId} intro={`Hello ${user.name}. I can summarise a patient's recorded history, list open emergencies, find patients with allergies or draft a note. I only show records you are allowed to open.`}
        prompts={['Summarize this patient\'s medical history.', 'Show me pending emergency cases.', 'Find patients with recorded allergies.', 'Help me draft a clinical note.']} className="card h-[calc(100dvh-20rem)] min-h-[440px] overflow-hidden" />
    </>
  );
}

export function DoctorProfile() {
  const { user, refreshUser, toast } = useApp();
  const { run, busy, error } = useAction(async (b) => { await api.patch('/auth/me', b); await refreshUser(); toast('Profile saved'); });
  return (
    <>
      <PageHead title={user.role === 'doctor' ? 'Doctor profile' : 'My profile'} />
      <Card className="mb-5"><Facts cols="sm:grid-cols-2 lg:grid-cols-4" items={[['Staff ID', user.id], ['Email', user.email], ['Role', user.role === 'doctor' ? 'Doctor' : 'Nurse or staff'], ...(user.role === 'doctor' ? [['Registration number', user.registrationNo]] : [])]} />{user.role === 'doctor' && <p className="mt-4 text-sm text-muted">The registration number appears on certificates and cannot be changed here.</p>}</Card>
      <form onSubmit={(e) => run(formData(e))} className="card grid gap-4 p-5 sm:grid-cols-2">
        <Field label="Full name"><Input name="name" required minLength={2} defaultValue={user.name} /></Field><Field label="Phone"><Input name="phone" type="tel" required defaultValue={user.phone} /></Field>
        <Field label="Specialization or department"><Input name="specialization" required defaultValue={user.specialization} /></Field><Field label="Hospital"><Input name="hospital" required defaultValue={user.hospital} /></Field>
        <Field label="Qualification"><Input name="qualification" maxLength={120} defaultValue={user.qualification} /></Field><Field label="Years of experience"><Input name="experience" type="number" min="0" max="70" defaultValue={user.experience} /></Field>
        <Field label="Availability" hint="Only available or busy doctors can be assigned to a case."><Select key={user.availability} name="availability" defaultValue={user.availability} options={['Available', 'Busy', 'Off Duty']} /></Field>
        <div className="space-y-3 sm:col-span-2"><FormError>{error}</FormError><Button type="submit" busy={busy}>Save profile</Button></div>
      </form>
    </>
  );
}
