/** Medical record pieces shared by the patient pages and the doctor's record view. */
import { useState } from 'react';
import { ClipboardList, Download, Eye, FileText, HeartPulse, Hospital, NotebookPen, Pencil, Pill, Plus, Printer, Scissors, ShieldAlert, Syringe, Trash2, Upload } from 'lucide-react';
import { api, openFile } from '../lib/api.js';
import { elapsed, fmtDate, fmtDateTime, fmtSize, fmtTime, isoDate } from '../lib/format.js';
import { formData, useAction } from '../lib/hooks.js';
import { isActive } from '../lib/doses.js';
import { downloadCertificate, printCertificate } from '../lib/pdf.js';
import { BRAND } from '../lib/brand.js';
import { useApp } from '../context/AppContext.jsx';
import { Button, Confirm, Empty, Field, FormError, Input, Modal, PriorityTag, Select, StatusTag, Tag, Textarea, cx } from './ui.jsx';

export const HISTORY_TYPES = {
  disease: ['Disease', HeartPulse], treatment: ['Treatment', Syringe], surgery: ['Surgery', Scissors],
  visit: ['Hospital visit', Hospital], allergy: ['Allergy', ShieldAlert], note: ['Medical note', NotebookPen],
};

// ---- History --------------------------------------------------------------
export function HistoryForm({ patientId, entry, defaultType = 'disease', onDone }) {
  const { toast } = useApp();
  const [type, setType] = useState(entry?.type || defaultType);
  const { run, busy, error } = useAction(async (b) => {
    if (entry) await api.put(`/history/${entry.id}`, b); else await api.post(`/patients/${patientId}/history`, b);
    toast(entry ? 'Entry updated' : 'Added to medical history'); onDone();
  });
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => run(formData(e))}>
      <Field label="Type of entry"><Select name="type" value={type} onChange={(e) => setType(e.target.value)} options={Object.entries(HISTORY_TYPES).map(([k, v]) => [k, v[0]])} /></Field>
      <Field label="Date"><Input name="date" type="date" required max={isoDate()} defaultValue={entry?.date || isoDate()} /></Field>
      <Field className="sm:col-span-2" label={{ disease: 'Name of disease', treatment: 'Treatment', surgery: 'Surgery', visit: 'Reason for visit', allergy: 'What are you allergic to?', note: 'Title' }[type]} hint={type === 'allergy' ? 'This is also added to the allergy list on the profile.' : undefined}><Input name="title" required minLength={2} maxLength={120} defaultValue={entry?.title} /></Field>
      <Field className="sm:col-span-2" label="Details"><Textarea name="details" maxLength={2000} defaultValue={entry?.details} /></Field>
      <Field label="Hospital or clinic"><Input name="hospital" maxLength={120} defaultValue={entry?.hospital} /></Field>
      <Field label="Doctor"><Input name="doctor" maxLength={80} defaultValue={entry?.doctor} /></Field>
      <Field label="Status"><Select name="status" defaultValue={entry?.status || ''} placeholder="Not specified" options={['Ongoing', 'Completed']} /></Field>
      <div className="space-y-3 sm:col-span-2"><FormError>{error}</FormError><Button type="submit" busy={busy}>{entry ? 'Save changes' : 'Add entry'}</Button></div>
    </form>
  );
}

export function HistoryTimeline({ items, onEdit, onDelete }) {
  const { user } = useApp();
  if (!items.length) return <Empty icon={ClipboardList} title="No history recorded yet">Entries appear here in date order, newest first.</Empty>;
  let year = '';
  return (
    <ol className="relative">
      {items.map((h) => {
        const [label, Icon] = HISTORY_TYPES[h.type];
        const y = h.date.slice(0, 4), showYear = y !== year; year = y;
        return (
          <li key={h.id} className="grid grid-cols-[52px_36px_1fr] gap-x-2 sm:grid-cols-[64px_40px_1fr] sm:gap-x-3">
            <span className="pt-1.5 font-display text-lg font-bold text-navy-900">{showYear && y}</span>
            <span className="relative flex justify-center before:absolute before:inset-y-0 before:w-0.5 before:bg-line"><span className={cx('relative mt-0.5 grid size-9 place-items-center rounded-full border-2 border-white', h.type === 'allergy' ? 'bg-critical-soft text-critical' : 'bg-sky-100 text-sky-600')}><Icon size={17} aria-hidden /></span></span>
            <div className="min-w-0 pb-6">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><h3 className="text-[17px] font-bold">{h.title}</h3>{h.status && <Tag tone={h.status === 'Ongoing' ? 'warn' : 'ok'}>{h.status}</Tag>}</div>
              <p className="text-sm text-muted">{label}, {fmtDate(h.date)}{h.hospital && `, ${h.hospital}`}{h.doctor && `, ${h.doctor}`}</p>
              {h.details && <p className="mt-1.5 whitespace-pre-wrap">{h.details}</p>}
              {h.createdBy === user.id ? onEdit && <div className="-ml-3 mt-1"><Button size="sm" kind="ghost" icon={Pencil} onClick={() => onEdit(h)}>Edit</Button><Button size="sm" kind="ghost" icon={Trash2} onClick={() => onDelete(h)}>Delete</Button></div> : h.createdByName !== 'Patient' && <p className="mt-1 text-sm text-muted">Added by {h.createdByName}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** History section with filter, add, edit and delete. */
export function HistorySection({ patientId, items }) {
  const { toast } = useApp();
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState(null);
  const [del, setDel] = useState(null);
  const remove = useAction(async () => { await api.del(`/history/${del.id}`); setDel(null); toast('Entry deleted'); });
  const shown = filter ? items.filter((h) => h.type === filter) : items;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <Field label="Show"><Select value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="All entries" options={Object.entries(HISTORY_TYPES).map(([k, v]) => [k, v[0]])} /></Field>
        <Button icon={Plus} onClick={() => setForm({})}>Add entry</Button>
      </div>
      <HistoryTimeline items={shown} onEdit={(entry) => setForm({ entry })} onDelete={setDel} />
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.entry ? 'Edit history entry' : 'Add to medical history'} wide><HistoryForm patientId={patientId} entry={form?.entry} defaultType={filter || 'disease'} onDone={() => setForm(null)} /></Modal>
      <Confirm open={Boolean(del)} title="Delete this entry?" confirmLabel="Delete entry" busy={remove.busy} onClose={() => setDel(null)} onConfirm={remove.run}>“{del?.title}” will be removed from the medical history. The deletion is logged.<FormError>{remove.error}</FormError></Confirm>
    </>
  );
}

// ---- Medicines ------------------------------------------------------------
const FREQ = { 'Once daily': ['08:00'], 'Twice daily': ['08:00', '20:00'], 'Three times daily': ['08:00', '14:00', '20:00'], 'Four times daily': ['08:00', '12:00', '16:00', '20:00'], Custom: null };

export function MedicineForm({ patientId, medicine, onDone }) {
  const { toast } = useApp();
  const [freq, setFreq] = useState(medicine?.frequency || 'Once daily');
  const [times, setTimes] = useState(medicine?.times || ['08:00']);
  const [start, setStart] = useState(medicine?.startDate || isoDate());
  const { run, busy, error } = useAction(async (b) => {
    const body = { ...b, frequency: freq, times };
    if (medicine) await api.put(`/medicines/${medicine.id}`, body); else await api.post(`/patients/${patientId}/medicines`, body);
    toast(medicine ? 'Medicine updated' : `${b.name} added`, { body: 'The reminder schedule is up to date.' }); onDone();
  });
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => run(formData(e))}>
      <Field label="Medicine name"><Input name="name" required minLength={2} maxLength={80} defaultValue={medicine?.name} /></Field>
      <Field label="Dosage"><Input name="dosage" required maxLength={60} placeholder="For example 500 mg, 1 tablet" defaultValue={medicine?.dosage} /></Field>
      <Field label="Frequency"><Select value={freq} onChange={(e) => { setFreq(e.target.value); if (FREQ[e.target.value]) setTimes(FREQ[e.target.value]); }} options={Object.keys(FREQ)} /></Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-navy-900">Times</legend>
        <div className="flex flex-wrap gap-2">
          {times.map((t, i) => (
            <span key={i} className="flex items-center"><input type="time" required aria-label={`Time ${i + 1}`} className="input !w-auto" value={t} onChange={(e) => { setTimes(times.map((x, j) => (j === i ? e.target.value : x))); }} />
              {times.length > 1 && <button type="button" aria-label={`Remove time ${i + 1}`} className="p-2 text-muted hover:text-critical" onClick={() => { setTimes(times.filter((_, j) => j !== i)); setFreq('Custom'); }}><Trash2 size={16} /></button>}</span>
          ))}
          {times.length < 8 && <Button size="sm" kind="ghost" icon={Plus} onClick={() => { setTimes([...times, '12:00']); setFreq('Custom'); }}>Add time</Button>}
        </div>
      </fieldset>
      <Field label="Start date"><Input name="startDate" type="date" required value={start} onChange={(e) => setStart(e.target.value)} /></Field>
      <Field label="End date" hint="Leave empty if it is ongoing."><Input name="endDate" type="date" min={start} defaultValue={medicine?.endDate} /></Field>
      <Field className="sm:col-span-2" label="Instructions"><Input name="instructions" maxLength={300} placeholder="For example after food" defaultValue={medicine?.instructions} /></Field>
      <div className="space-y-3 sm:col-span-2"><p className="text-sm text-muted">Enter medicines exactly as your doctor prescribed them.</p><FormError>{error}</FormError><Button type="submit" busy={busy}>{medicine ? 'Save changes' : 'Add medicine'}</Button></div>
    </form>
  );
}

export function MedicineList({ items, onEdit, onDelete }) {
  if (!items.length) return <Empty icon={Pill} title="No medicines on the list">Add a medicine to start its reminders.</Empty>;
  return (
    <ul className="divide-y divide-line">
      {[...items].sort((a, b) => isActive(b) - isActive(a)).map((m) => (
        <li key={m.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
          <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 text-[17px] font-bold">{m.name}{!isActive(m) && <Tag tone="grey">{m.startDate > isoDate() ? 'Not started' : 'Ended'}</Tag>}</p><p>{m.dosage}. {m.frequency}, {m.times.map(fmtTime).join(', ')}</p><p className="text-sm text-muted">{fmtDate(m.startDate)} to {m.endDate ? fmtDate(m.endDate) : 'ongoing'}{m.instructions && `. ${m.instructions}`}</p></div>
          {onEdit && <div className="flex"><Button size="sm" kind="ghost" icon={Pencil} onClick={() => onEdit(m)}>Edit</Button><Button size="sm" kind="ghost" icon={Trash2} onClick={() => onDelete(m)}>Remove</Button></div>}
        </li>
      ))}
    </ul>
  );
}

export function MedicineSection({ patientId, items, canEdit = true }) {
  const { toast } = useApp();
  const [form, setForm] = useState(null);
  const [del, setDel] = useState(null);
  const remove = useAction(async () => { await api.del(`/medicines/${del.id}`); setDel(null); toast('Medicine removed'); });
  return (
    <>
      {canEdit && <div className="mb-4 flex justify-end"><Button icon={Plus} onClick={() => setForm({})}>Add medicine</Button></div>}
      <MedicineList items={items} onEdit={canEdit ? (medicine) => setForm({ medicine }) : null} onDelete={setDel} />
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.medicine ? 'Edit medicine' : 'Add medicine'} wide><MedicineForm patientId={patientId} medicine={form?.medicine} onDone={() => setForm(null)} /></Modal>
      <Confirm open={Boolean(del)} title="Remove this medicine?" confirmLabel="Remove medicine" busy={remove.busy} onClose={() => setDel(null)} onConfirm={remove.run}>Reminders for {del?.name} will stop. Past doses stay in the history. Removing it here is not medical advice to stop taking it.<FormError>{remove.error}</FormError></Confirm>
    </>
  );
}

// ---- Reports --------------------------------------------------------------
export function ReportSection({ patientId, items }) {
  const { toast, user } = useApp();
  const [open, setOpen] = useState(false);
  const [del, setDel] = useState(null);
  const up = useAction(async (form) => { await api.post(`/patients/${patientId}/reports`, form); setOpen(false); toast('Report uploaded'); });
  const view = useAction((id) => openFile(`/reports/${id}/file`));
  const remove = useAction(async () => { await api.del(`/reports/${del.id}`); setDel(null); toast('Report deleted'); });
  return (
    <>
      <div className="mb-4 flex justify-end"><Button icon={Upload} onClick={() => setOpen(true)}>Upload report</Button></div>
      <FormError>{view.error}</FormError>
      {!items.length ? <Empty icon={FileText} title="No reports uploaded">PDF, PNG and JPG files up to 5 MB.</Empty> : (
        <ul className="divide-y divide-line">
          {items.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
              <div className="flex min-w-0 items-center gap-3"><FileText className="shrink-0 text-sky-600" aria-hidden /><div className="min-w-0"><p className="font-bold">{r.title}</p><p className="text-sm text-muted">{r.category}, {fmtDate(r.uploadedAt)}, {fmtSize(r.size)}</p></div></div>
              <div className="flex"><Button size="sm" kind="outline" icon={Eye} onClick={() => view.run(r.id)}>View</Button>{(user.id === patientId || r.uploadedBy === user.id) && <Button size="sm" kind="ghost" icon={Trash2} aria-label={`Delete ${r.title}`} onClick={() => setDel(r)} />}</div>
            </li>
          ))}
        </ul>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Upload a medical report">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); up.run(new FormData(e.currentTarget)); }}>
          <Field label="Report title"><Input name="title" required minLength={2} maxLength={120} /></Field>
          <Field label="Category"><Select name="category" options={['Lab report', 'Scan / X-ray', 'Prescription', 'Discharge summary', 'Other']} /></Field>
          <Field label="File" hint="PDF, PNG or JPG, up to 5 MB. Do not upload real patient documents to a public demo."><Input name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg" /></Field>
          <FormError>{up.error}</FormError><Button type="submit" busy={up.busy}>Upload report</Button>
        </form>
      </Modal>
      <Confirm open={Boolean(del)} title="Delete this report?" confirmLabel="Delete report" busy={remove.busy} onClose={() => setDel(null)} onConfirm={remove.run}>The file “{del?.title}” will be permanently deleted.<FormError>{remove.error}</FormError></Confirm>
    </>
  );
}

// ---- Emergencies ----------------------------------------------------------
export function EmergencyHistory({ items, linkTo }) {
  if (!items.length) return <Empty title="No emergency records" />;
  return (
    <ul className="divide-y divide-line">
      {items.map((e) => (
        <li key={e.id} className="py-4 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center gap-2"><span className="text-[17px] font-bold">{e.type}</span><PriorityTag value={e.priority} /><StatusTag value={e.status} /></div>
          <p className="mt-1 text-sm text-muted">{e.id}, {fmtDateTime(e.createdAt)}{e.room && `, room ${e.room}`}{e.resolvedAt && `, closed after ${elapsed(e.createdAt, Date.parse(e.resolvedAt))}`}</p>
          {e.description && <p className="mt-1">{e.description}</p>}
          {e.status === 'Resolved' && e.timeline.at(-1).note && <p className="mt-1"><span className="font-semibold">Closing note:</span> {e.timeline.at(-1).note}</p>}
          {linkTo?.(e)}
        </li>
      ))}
    </ul>
  );
}

// ---- Certificates ---------------------------------------------------------
export function CertificatePreview({ cert }) {
  const Row = ({ k, v }) => <div className="grid gap-x-4 py-1.5 sm:grid-cols-[190px_1fr]"><dt className="text-muted">{k}</dt><dd className="break-words font-medium">{v || '-'}</dd></div>;
  return (
    <div className="relative overflow-hidden rounded-lg border border-line bg-white">
      <span aria-hidden className="pointer-events-none absolute inset-0 grid -rotate-[32deg] place-items-center font-display text-[90px] font-black text-critical/10 sm:text-[130px]">SAMPLE</span>
      <div className="flex items-center gap-4 bg-navy-900 px-5 py-4 text-white"><span className="grid size-14 shrink-0 place-items-center rounded-md border border-dashed border-white/80 text-center text-[11px] leading-tight">Hospital logo</span><div><p className="font-display text-xl font-bold">{cert.hospital || 'Hospital name'}</p><p className="text-sm text-sky-200">Issued through {BRAND.name}. {BRAND.tagline}</p></div></div>
      <div className="px-5 py-5 sm:px-7">
        <h3 className="text-center text-2xl font-extrabold">Medical Certificate</h3>
        <div className="mt-3 flex flex-wrap justify-between gap-2 border-b border-line pb-3 text-sm text-muted"><span>Certificate no. {cert.id || '(given when issued)'}</span><span>Date of issue: {fmtDate(cert.issuedAt)}</span></div>
        <dl className="mt-3 text-[15px]">
          <Row k="Patient name" v={cert.patientName} /><Row k="Patient ID" v={cert.patientId} /><Row k="Date of birth / Gender" v={`${fmtDate(cert.patientDob)} / ${cert.patientGender}`} />
          <Row k="Date of examination" v={fmtDate(cert.examinationDate)} /><Row k="Diagnosis / findings" v={cert.findings} />
          <Row k="Recommended rest" v={`${cert.restDays} day${Number(cert.restDays) === 1 ? '' : 's'}, from ${fmtDate(cert.restFrom)} to ${fmtDate(cert.restTo)}`} />{cert.remarks && <Row k="Remarks" v={cert.remarks} />}
        </dl>
        <div className="mt-6 grid gap-6 sm:grid-cols-2"><div className="grid h-24 max-w-52 place-items-center rounded-md border border-dashed border-[#a9bdd3] text-sm text-muted">Hospital stamp</div><div><div className="h-10 border-b border-navy-900" /><p className="mt-1 text-sm text-muted">Doctor's signature</p><p className="font-bold">{cert.doctorName}</p><p className="text-sm">{cert.specialization}<br />Reg. no. {cert.registrationNo}</p></div></div>
        <p className="mt-5 text-center text-sm font-semibold text-critical">SAMPLE / DEMO CERTIFICATE. Not valid for medical, legal or employment use.</p>
      </div>
    </div>
  );
}

export function CertificateActions({ cert, onError }) {
  const { toast } = useApp();
  const act = (fn) => fn(cert).catch((e) => (onError || ((m) => toast(m, { type: 'error' })))(e.message));
  return <><Button size="sm" kind="outline" icon={Download} onClick={() => act(downloadCertificate)}>Download PDF</Button><Button size="sm" kind="outline" icon={Printer} onClick={() => act(printCertificate)}>Print</Button></>;
}

export function CertificateList({ items, showPatient }) {
  const [view, setView] = useState(null);
  if (!items.length) return <Empty icon={FileText} title="No certificates yet" />;
  return (
    <>
      <ul className="divide-y divide-line">
        {items.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div className="min-w-0"><p className="font-bold">{showPatient ? c.patientName : c.findings} <Tag tone="bad">Sample</Tag></p><p className="text-sm text-muted">{c.id}, {showPatient && `${c.findings}, `}{c.restDays} days from {fmtDate(c.restFrom)}, {c.doctorName}</p></div>
            <div className="flex flex-wrap gap-2"><Button size="sm" kind="ghost" icon={Eye} onClick={() => setView(c)}>Preview</Button><CertificateActions cert={c} /></div>
          </li>
        ))}
      </ul>
      <Modal open={Boolean(view)} onClose={() => setView(null)} title="Certificate preview" wide>{view && <CertificatePreview cert={view} />}</Modal>
    </>
  );
}
