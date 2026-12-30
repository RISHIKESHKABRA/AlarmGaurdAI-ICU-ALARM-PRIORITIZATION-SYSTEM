import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { DATA_DIR } from '../config.js';
import { db } from '../db.js';
import { accessReason, openEmergency, patientFor } from '../access.js';
import { publicUser, requireRole, requireStaff } from '../auth.js';
import { sync } from '../realtime.js';
import { ageFrom, audit, byNewest, fail, localDate, notify, now, parse, uid } from '../services.js';

const r = Router();
const date = z.string().date('Enter a valid date.');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a valid time.');
const changed = (patientId) => sync(['records', 'patients'], { users: [patientId] });

/** Directory for the care team. Clinical details are left out when access is restricted. */
r.get('/patients', requireStaff, (req, res) => {
  res.json(db.find('users', (u) => u.role === 'patient').map((p) => {
    const restricted = !accessReason(req.user, p);
    const open = openEmergency(p.id);
    return {
      id: p.id, name: p.name, age: ageFrom(p.dob), gender: p.gender, phone: p.phone, careStatus: p.careStatus, room: p.room,
      primaryDoctorId: p.primaryDoctorId, primaryDoctorName: db.get('users', p.primaryDoctorId)?.name || '', restricted,
      allergies: restricted ? [] : p.allergies, conditions: restricted ? [] : p.conditions,
      openEmergency: open && { id: open.id, priority: open.priority, status: open.status, assignedDoctorId: open.assignedDoctorId },
    };
  }).sort((a, b) => a.name.localeCompare(b.name)));
});

/** One call returns the complete, interconnected record. */
r.get('/patients/:id/record', (req, res) => {
  const p = patientFor(req.user, req.params.id);
  const access = accessReason(req.user, p);
  if (access !== 'self') {
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const seen = db.findOne('audit', (a) => a.actorId === req.user.id && a.patientId === p.id && a.action === 'Record viewed' && a.at > since);
    if (!seen) audit(req.user, 'Record viewed', { patientId: p.id, target: p.id, detail: `Access: ${access}` });
  }
  const mine = (c) => db.find(c, (x) => x.patientId === p.id);
  const { settings, ...patient } = publicUser(p);
  res.json({
    patient: { ...patient, age: ageFrom(p.dob), primaryDoctorName: db.get('users', p.primaryDoctorId)?.name || '' },
    access,
    history: mine('history').sort(byNewest('date')),
    medicines: mine('medicines').sort((a, b) => a.name.localeCompare(b.name)),
    doseLogs: mine('doseLogs').sort(byNewest('date')),
    reports: mine('reports').map(({ file, ...x }) => x).sort(byNewest('uploadedAt')),
    emergencies: mine('emergencies').sort(byNewest('createdAt')),
    certificates: mine('certificates').sort(byNewest('issuedAt')),
  });
});

/** "Break-glass": a reason is required, the patient is told, and it expires after an hour. */
r.post('/patients/:id/emergency-access', requireStaff, (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().min(10, 'Give a reason of at least 10 characters.').max(300) }), req.body);
  const p = db.get('users', req.params.id);
  if (!p || p.role !== 'patient') fail(404, 'Patient not found.');
  db.insert('accessGrants', { id: uid(), userId: req.user.id, patientId: p.id, reason, expiresAt: new Date(Date.now() + 3600_000).toISOString() });
  audit(req.user, 'Emergency access used', { patientId: p.id, target: p.id, detail: reason });
  notify(p.id, { title: 'Your record was opened', body: `${req.user.name} used emergency access. Reason: ${reason}`, type: 'warning', link: '/patient/settings' });
  sync('patients');
  res.status(201).json({ ok: true });
});

r.patch('/patients/:id/care', requireStaff, (req, res) => {
  const p = patientFor(req.user, req.params.id);
  const patch = parse(z.object({
    careStatus: z.enum(['Under Treatment', 'Stable', 'Discharged']), room: z.string().trim().max(20), primaryDoctorId: z.string().nullable(),
  }).partial(), req.body);
  if (patch.primaryDoctorId && db.get('users', patch.primaryDoctorId)?.role !== 'doctor') fail(400, 'Choose a valid doctor.');
  db.update('users', p.id, patch);
  audit(req.user, 'Care details updated', { patientId: p.id, target: p.id, detail: Object.entries(patch).map(([k, v]) => `${k}: ${v || 'none'}`).join(', ') });
  sync(['patients', 'records', 'dashboard'], { users: [p.id] });
  res.json({ ok: true });
});

// ---- Medical history ------------------------------------------------------
const historySchema = z.object({
  type: z.enum(['disease', 'treatment', 'surgery', 'visit', 'allergy', 'note']),
  date: date.refine((d) => d <= localDate(1), 'The date cannot be in the future.'),
  title: z.string().trim().min(2, 'Enter a title.').max(120), details: z.string().trim().max(2000).default(''),
  hospital: z.string().trim().max(120).default(''), doctor: z.string().trim().max(80).default(''),
  status: z.enum(['', 'Ongoing', 'Completed']).default(''),
});

r.post('/patients/:id/history', (req, res) => {
  const p = patientFor(req.user, req.params.id);
  const b = parse(historySchema, req.body);
  const doc = db.insert('history', { ...b, id: uid(), patientId: p.id, createdBy: req.user.id, createdByName: req.user.name, createdAt: now() });
  // Keep the allergy list on the profile in step with the history.
  if (b.type === 'allergy' && !p.allergies.some((a) => a.toLowerCase() === b.title.toLowerCase())) {
    db.update('users', p.id, { allergies: [...p.allergies, b.title] });
  }
  audit(req.user, 'History entry added', { patientId: p.id, target: b.title, detail: b.type });
  changed(p.id);
  res.status(201).json(doc);
});

const ownEntry = (req) => {
  const h = db.get('history', req.params.id);
  if (!h) fail(404, 'Entry not found.');
  patientFor(req.user, h.patientId);
  if (h.createdBy !== req.user.id) fail(403, 'Only the person who added this entry can change it.');
  return h;
};
r.put('/history/:id', (req, res) => {
  const h = ownEntry(req);
  db.update('history', h.id, parse(historySchema, req.body));
  audit(req.user, 'History entry edited', { patientId: h.patientId, target: h.title });
  changed(h.patientId);
  res.json(h);
});
r.delete('/history/:id', (req, res) => {
  const h = ownEntry(req);
  db.remove('history', h.id);
  audit(req.user, 'History entry deleted', { patientId: h.patientId, target: h.title });
  changed(h.patientId);
  res.json({ ok: true });
});

// ---- Reports --------------------------------------------------------------
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

/** Checks the file's real content, not just its name. */
function sniff(buf) {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return ['application/pdf', 'pdf'];
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['image/png', 'png'];
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ['image/jpeg', 'jpg'];
  return null;
}

r.post('/patients/:id/reports', upload.single('file'), (req, res) => {
  const p = patientFor(req.user, req.params.id);
  const b = parse(z.object({ title: z.string().trim().min(2, 'Enter a report title.').max(120), category: z.enum(['Lab report', 'Scan / X-ray', 'Prescription', 'Discharge summary', 'Other']) }), req.body);
  if (!req.file) fail(400, 'Choose a file to upload.');
  const kind = sniff(req.file.buffer);
  if (!kind) fail(400, 'Only PDF, PNG and JPG files can be uploaded.');
  const id = uid(), file = `${id}.${kind[1]}`;
  fs.writeFileSync(path.join(DATA_DIR, 'uploads', file), req.file.buffer);
  const { file: _hidden, ...doc } = db.insert('reports', {
    id, patientId: p.id, ...b, file, originalName: path.basename(req.file.originalname).slice(0, 120), mime: kind[0], size: req.file.size,
    uploadedAt: now(), uploadedByName: req.user.name, uploadedBy: req.user.id,
  });
  audit(req.user, 'Report uploaded', { patientId: p.id, target: b.title });
  changed(p.id);
  res.status(201).json(doc);
});

r.get('/reports/:id/file', (req, res) => {
  const doc = db.get('reports', req.params.id);
  if (!doc) fail(404, 'Report not found.');
  patientFor(req.user, doc.patientId);
  const full = path.join(DATA_DIR, 'uploads', doc.file);
  if (!fs.existsSync(full)) fail(404, 'The report file is no longer on the server.');
  audit(req.user, 'Report opened', { patientId: doc.patientId, target: doc.title });
  res.type(doc.mime).set('Cache-Control', 'no-store').send(fs.readFileSync(full));
});

r.delete('/reports/:id', (req, res) => {
  const doc = db.get('reports', req.params.id);
  if (!doc) fail(404, 'Report not found.');
  patientFor(req.user, doc.patientId);
  if (req.user.id !== doc.patientId && req.user.id !== doc.uploadedBy) fail(403, 'Only the patient or the uploader can delete this report.');
  fs.rmSync(path.join(DATA_DIR, 'uploads', doc.file), { force: true });
  db.remove('reports', doc.id);
  audit(req.user, 'Report deleted', { patientId: doc.patientId, target: doc.title });
  changed(doc.patientId);
  res.json({ ok: true });
});

// ---- Medicines ------------------------------------------------------------
const medicineSchema = z.object({
  name: z.string().trim().min(2, 'Enter the medicine name.').max(80), dosage: z.string().trim().min(1, 'Enter the dosage.').max(60),
  frequency: z.string().trim().min(1).max(40), times: z.array(time).min(1, 'Add at least one time.').max(8),
  startDate: date, endDate: z.union([date, z.literal('')]).default(''), instructions: z.string().trim().max(300).default(''),
}).refine((m) => !m.endDate || m.endDate >= m.startDate, { message: 'The end date must be on or after the start date.', path: ['endDate'] })
  .transform((m) => ({ ...m, times: [...new Set(m.times)].sort() }));

r.post('/patients/:id/medicines', requireRole('patient', 'doctor'), (req, res) => {
  const p = patientFor(req.user, req.params.id);
  const b = parse(medicineSchema, req.body);
  const doc = db.insert('medicines', { ...b, id: uid(), patientId: p.id, addedByName: req.user.name, createdAt: now() });
  audit(req.user, 'Medicine added', { patientId: p.id, target: b.name, detail: b.dosage });
  if (req.user.id !== p.id) notify(p.id, { title: 'New medicine on your list', body: `${req.user.name} added ${b.name}, ${b.dosage}.`, type: 'info', link: '/patient/medicines' });
  changed(p.id);
  res.status(201).json(doc);
});

const medicineFor = (req) => {
  const m = db.get('medicines', req.params.id);
  if (!m) fail(404, 'Medicine not found.');
  patientFor(req.user, m.patientId);
  return m;
};
r.put('/medicines/:id', requireRole('patient', 'doctor'), (req, res) => {
  const m = medicineFor(req);
  db.update('medicines', m.id, parse(medicineSchema, req.body));
  audit(req.user, 'Medicine edited', { patientId: m.patientId, target: m.name });
  changed(m.patientId);
  res.json(m);
});
r.delete('/medicines/:id', requireRole('patient', 'doctor'), (req, res) => {
  const m = medicineFor(req);
  db.remove('medicines', m.id); // dose history is kept
  audit(req.user, 'Medicine removed', { patientId: m.patientId, target: m.name });
  changed(m.patientId);
  res.json({ ok: true });
});
r.post('/medicines/:id/dose', requireRole('patient'), (req, res) => {
  const m = medicineFor(req);
  const b = parse(z.object({ date, time, status: z.enum(['Taken', 'Skipped', 'Pending']) }), req.body);
  if (!m.times.includes(b.time)) fail(400, 'That time is not on the schedule.');
  if (b.date > localDate(1)) fail(400, 'A future dose cannot be marked yet.');
  const id = `${m.id}|${b.date}|${b.time}`;
  if (b.status === 'Pending') db.remove('doseLogs', id);
  else db.insert('doseLogs', { id, medicineId: m.id, patientId: m.patientId, medicineName: m.name, dosage: m.dosage, date: b.date, time: b.time, status: b.status, at: now() });
  changed(m.patientId);
  res.json({ ok: true });
});

export default r;
