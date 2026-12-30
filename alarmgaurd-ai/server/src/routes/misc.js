import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { db } from '../db.js';
import { patientFor } from '../access.js';
import { isStaff, requireRole, requireStaff } from '../auth.js';
import { sync } from '../realtime.js';
import { seed } from '../seed.js';
import { audit, byNewest, fail, localDate, notify, now, parse, uid } from '../services.js';
import { PRIORITIES } from '../triage.js';

const r = Router();

// ---- Doctors --------------------------------------------------------------
r.get('/doctors', (_req, res) => {
  res.json(db.find('users', (u) => u.role === 'doctor').map((d) => ({
    id: d.id, name: d.name, specialization: d.specialization, qualification: d.qualification, experience: d.experience, availability: d.availability,
    phone: d.phone, hospital: d.hospital,
    openCases: db.find('emergencies', (e) => e.assignedDoctorId === d.id && e.status !== 'Resolved').length,
  })));
});

// ---- Doctor overview ------------------------------------------------------
r.get('/dashboard', requireStaff, (_req, res) => {
  const patients = db.find('users', (u) => u.role === 'patient');
  const doctors = db.find('users', (u) => u.role === 'doctor');
  const open = db.find('emergencies', (e) => e.status !== 'Resolved');
  const today = localDate();
  const dayOf = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const week = Array.from({ length: 7 }, (_, i) => localDate(i - 6));
  const appointments = db.find('appointments', (a) => a.date === today && a.status !== 'Cancelled' && a.status !== 'Declined').sort((a, b) => a.time.localeCompare(b.time));
  res.json({
    stats: {
      patients: patients.length, underTreatment: patients.filter((p) => p.careStatus === 'Under Treatment').length,
      pending: open.filter((e) => !e.assignedDoctorId).length, critical: open.filter((e) => e.priority === 'CRITICAL').length,
      availableDoctors: doctors.filter((d) => d.availability === 'Available').length, doctors: doctors.length, appointments: appointments.length,
    },
    trend: week.map((day) => {
      const list = db.find('emergencies', (e) => dayOf(e.createdAt) === day);
      return { day, ...Object.fromEntries(PRIORITIES.map((p) => [p, list.filter((e) => e.priority === p).length])) };
    }),
    careStatus: ['Under Treatment', 'Stable', 'Discharged'].map((name) => ({ name, value: patients.filter((p) => p.careStatus === name).length })),
    appointments,
    activity: db.all('audit').filter((a) => !/Logged/.test(a.action)).sort(byNewest('at')).slice(0, 8),
  });
});

// ---- Appointments ---------------------------------------------------------
r.get('/appointments', (req, res) => res.json(
  db.find('appointments', (a) => isStaff(req.user) || a.patientId === req.user.id).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))));

r.post('/appointments', requireRole('patient'), (req, res) => {
  const b = parse(z.object({
    doctorId: z.string().min(1, 'Choose a doctor.'), date: z.string().date('Choose a date.').refine((d) => d >= localDate(-1), 'Choose today or a later date.'),
    time: z.string().regex(/^\d\d:\d\d$/, 'Choose a time.'), reason: z.string().trim().min(3, 'Say briefly why you want to see the doctor.').max(300),
  }), req.body);
  const d = db.get('users', b.doctorId);
  if (d?.role !== 'doctor') fail(400, 'Choose a doctor.');
  if (db.findOne('appointments', (a) => a.doctorId === d.id && a.date === b.date && a.time === b.time && ['Requested', 'Confirmed'].includes(a.status))) {
    fail(409, `${d.name} already has an appointment at that time. Choose another time.`);
  }
  const doc = db.insert('appointments', { ...b, id: uid(), patientId: req.user.id, patientName: req.user.name, doctorName: d.name, status: 'Requested', createdAt: now() });
  notify(d.id, { title: 'Appointment request', body: `${req.user.name} asked for ${b.date} at ${b.time}.`, type: 'info', link: '/doctor/dashboard' });
  audit(req.user, 'Appointment requested', { patientId: req.user.id, target: d.name });
  sync(['appointments', 'dashboard'], { users: [req.user.id] });
  res.status(201).json(doc);
});

r.patch('/appointments/:id', (req, res) => {
  const a = db.get('appointments', req.params.id);
  if (!a || (!isStaff(req.user) && a.patientId !== req.user.id)) fail(404, 'Appointment not found.');
  const { status } = parse(z.object({ status: isStaff(req.user) ? z.enum(['Confirmed', 'Declined', 'Completed']) : z.enum(['Cancelled']) }), req.body);
  if (req.user.role === 'doctor' && a.doctorId !== req.user.id) fail(403, 'Only the doctor concerned or a nurse can change this appointment.');
  db.update('appointments', a.id, { status });
  if (isStaff(req.user)) notify(a.patientId, { title: `Appointment ${status.toLowerCase()}`, body: `${a.doctorName}, ${a.date} at ${a.time}.`, type: 'info', link: '/patient/contact' });
  audit(req.user, `Appointment ${status.toLowerCase()}`, { patientId: a.patientId, target: a.doctorName });
  sync(['appointments', 'dashboard'], { users: [a.patientId] });
  res.json(a);
});

// ---- Certificates ---------------------------------------------------------
r.get('/certificates', requireStaff, (_req, res) => res.json(db.all('certificates').sort(byNewest('issuedAt'))));

r.post('/certificates', requireRole('doctor'), (req, res) => {
  const date = z.string().date('Enter a valid date.');
  const b = parse(z.object({
    patientId: z.string().min(1, 'Choose a patient.'), findings: z.string().trim().min(3, 'Enter the diagnosis or clinical findings.').max(500),
    examinationDate: date.refine((d) => d <= localDate(1), 'The examination date cannot be in the future.'), restDays: z.coerce.number().int().min(1, 'Rest must be at least 1 day.').max(365),
    restFrom: date, restTo: date, hospital: z.string().trim().min(2, 'Enter the hospital name.').max(100), remarks: z.string().trim().max(500).default(''),
    reviewed: z.literal(true, 'Confirm that you have clinically reviewed this patient.'),
  }), req.body);
  if (b.restFrom < b.examinationDate) fail(400, 'Rest cannot start before the examination date.');
  const days = Math.round((Date.parse(b.restTo) - Date.parse(b.restFrom)) / 86400000) + 1;
  if (days !== b.restDays) fail(400, `The rest dates cover ${days} day(s), but the duration says ${b.restDays}.`);
  const p = patientFor(req.user, b.patientId);
  const { reviewed, ...fields } = b;
  // Doctor identity comes from the signed-in account, never from the form.
  const doc = db.insert('certificates', {
    ...fields, id: db.nextId('certificates', 'MC', 7001), patientName: p.name, patientDob: p.dob, patientGender: p.gender, doctorId: req.user.id, doctorName: req.user.name,
    registrationNo: req.user.registrationNo, specialization: req.user.specialization, issuedAt: now(), demo: true,
  });
  audit(req.user, 'Certificate issued', { patientId: p.id, target: doc.id });
  notify(p.id, { title: 'Medical certificate issued', body: `${req.user.name} issued ${doc.id}. This is a sample document.`, type: 'info', link: '/patient/history' });
  sync(['certificates', 'records'], { users: [p.id] });
  res.status(201).json(doc);
});

// ---- Notifications --------------------------------------------------------
r.get('/notifications', (req, res) => res.json(db.find('notifications', (n) => n.userId === req.user.id).sort(byNewest('createdAt')).slice(0, 100)));
r.post('/notifications/read', (req, res) => {
  const { id } = parse(z.object({ id: z.string().optional() }), req.body);
  db.find('notifications', (n) => n.userId === req.user.id && !n.read && (!id || n.id === id)).forEach((n) => db.update('notifications', n.id, { read: true }));
  sync('notifications', { users: [req.user.id], staff: false });
  res.json({ ok: true });
});
r.delete('/notifications/:id', (req, res) => {
  const n = db.get('notifications', req.params.id);
  if (!n || n.userId !== req.user.id) fail(404, 'Notification not found.');
  db.remove('notifications', n.id);
  sync('notifications', { users: [req.user.id], staff: false });
  res.json({ ok: true });
});

// ---- Audit log ------------------------------------------------------------
r.get('/audit', (req, res) => res.json(
  db.find('audit', (a) => isStaff(req.user) || a.patientId === req.user.id).sort(byNewest('at')).slice(0, 200)));

// ---- Demo helper ----------------------------------------------------------
r.post('/demo/reset', requireStaff, (_req, res) => {
  if (!config.demoMode) fail(403, 'Demo mode is switched off.');
  seed();
  const everyone = db.all('users').map((u) => u.id);
  sync(['patients', 'records', 'emergencies', 'dashboard', 'doctors', 'appointments', 'notifications', 'audit', 'certificates', 'chat'], { users: everyone });
  res.json({ ok: true });
});

export default r;
