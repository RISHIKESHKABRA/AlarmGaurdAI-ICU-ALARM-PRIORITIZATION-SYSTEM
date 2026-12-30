import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { openEmergency } from '../access.js';
import { isStaff, requireRole, requireStaff } from '../auth.js';
import { sync } from '../realtime.js';
import { audit, byNewest, fail, notify, now, parse, staffIds } from '../services.js';
import { CONDITIONS, EMERGENCY_TYPES, PRIORITIES, suggestPriority } from '../triage.js';

const r = Router();
export const STATUSES = ['Request Received', 'Under Review', 'Doctor Assigned', 'Doctor on the Way', 'Reached Emergency Ward', 'Treatment in Progress', 'Resolved'];
const stage = (s) => STATUSES.indexOf(s);
const title = (s) => s[0] + s.slice(1).toLowerCase();

const view = (e) => {
  const d = e.assignedDoctorId && db.get('users', e.assignedDoctorId);
  return { ...e, assignedDoctor: d ? { id: d.id, name: d.name, specialization: d.specialization, phone: d.phone } : null };
};
const load = (req) => db.get('emergencies', req.params.id) || fail(404, 'Emergency case not found.');
const loadOpen = (req) => {
  const e = load(req);
  if (e.status === 'Resolved') fail(409, 'This case is already resolved.');
  return e;
};
const changed = (e) => sync(['emergencies', 'dashboard', 'patients', 'records', 'doctors'], { users: [e.patientId] });
const staffLink = (e) => `/doctor/emergencies?case=${e.id}`;

function moveTo(e, status, actor, note = '') {
  db.update('emergencies', e.id, { status, timeline: [...e.timeline, { status, at: now(), by: actor.name, note }] });
}

r.get('/emergency-options', (_req, res) =>
  res.json({ types: Object.keys(EMERGENCY_TYPES), conditions: Object.keys(CONDITIONS), statuses: STATUSES, rules: EMERGENCY_TYPES }));

r.get('/emergencies', (req, res) => {
  const list = isStaff(req.user) ? db.all('emergencies') : db.find('emergencies', (e) => e.patientId === req.user.id);
  res.json(list.sort(byNewest('createdAt')).map(view));
});

/** STEP 1: patient presses SOS. */
r.post('/emergencies', requireRole('patient'), (req, res) => {
  const b = parse(z.object({
    type: z.enum(Object.keys(EMERGENCY_TYPES), 'Choose the type of emergency.'),
    condition: z.enum(Object.keys(CONDITIONS), 'Choose how the patient is right now.'),
    description: z.string().trim().max(1000).default(''), room: z.string().trim().max(40).default(''), location: z.string().trim().max(200).default(''),
    coords: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().optional() }).nullable().default(null),
  }).refine((x) => x.room || x.location || x.coords, { message: 'Enter a room number or location so the team can find you.', path: ['room'] }), req.body);

  const existing = openEmergency(req.user.id);
  if (existing) fail(409, `You already have an open request (${existing.id}).`, { emergencyId: existing.id });

  const t = now();
  const s = suggestPriority(b, req.user);
  const e = db.insert('emergencies', {
    ...b, id: db.nextId('emergencies', 'EM', 5001), patientId: req.user.id, patientName: req.user.name, createdAt: t, status: STATUSES[0],
    suggestedPriority: s.suggested, triageReasons: s.reasons, priority: s.suggested, priorityConfirmed: false, priorityBy: null, priorityReason: '',
    assignedDoctorId: null, assignedAt: null, etaMinutes: null, etaAt: null, resolvedAt: null,
    timeline: [{ status: STATUSES[0], at: t, by: req.user.name, note: '' }], simulated: true,
  });
  audit(req.user, 'Emergency submitted', { patientId: req.user.id, target: e.id, detail: b.type });
  notify(staffIds(), { title: `New emergency: ${e.patientName}`, body: `${e.type}${e.room ? ` in room ${e.room}` : ''}. Suggested priority: ${title(e.priority)}.`, type: 'emergency', link: staffLink(e) });
  changed(e);
  res.status(201).json(view(e));
});

/** STEP 2: staff confirm or override the suggested priority. */
r.patch('/emergencies/:id/priority', requireStaff, (req, res) => {
  const e = loadOpen(req);
  const b = parse(z.object({ priority: z.enum(PRIORITIES), reason: z.string().trim().max(300).default('') }), req.body);
  if (b.priority !== e.suggestedPriority && b.reason.length < 5) fail(400, 'Give a short reason for changing the suggested priority.');
  db.update('emergencies', e.id, { priority: b.priority, priorityConfirmed: true, priorityBy: req.user.name, priorityReason: b.reason });
  if (stage(e.status) < 1) {
    moveTo(e, STATUSES[1], req.user);
    notify(e.patientId, { title: 'Your request is under review', body: `${req.user.name} is reviewing ${e.id}.`, type: 'emergency', link: '/patient/emergency' });
  }
  audit(req.user, b.priority === e.suggestedPriority ? 'Emergency priority confirmed' : 'Emergency priority overridden',
    { patientId: e.patientId, target: e.id, detail: `${e.suggestedPriority} to ${b.priority}. ${b.reason}`.trim() });
  changed(e);
  res.json(view(e));
});

/** STEP 3: assign (or change) the doctor. */
r.post('/emergencies/:id/assign', requireStaff, (req, res) => {
  const e = loadOpen(req);
  const b = parse(z.object({ doctorId: z.string().min(1, 'Choose a doctor.'), etaMinutes: z.coerce.number().int().min(1, 'Enter the estimated minutes.').max(240) }), req.body);
  const d = db.get('users', b.doctorId);
  if (d?.role !== 'doctor') fail(400, 'Choose a doctor.');
  if (d.availability === 'Off Duty') fail(409, `${d.name} is off duty. Choose another doctor.`);
  if (e.assignedDoctorId === d.id) fail(409, `${d.name} is already assigned to this case.`);

  const previous = e.assignedDoctorId;
  db.update('emergencies', e.id, { assignedDoctorId: d.id, assignedAt: now(), etaMinutes: b.etaMinutes, etaAt: new Date(Date.now() + b.etaMinutes * 60_000).toISOString() });
  moveTo(e, 'Doctor Assigned', req.user, d.name);
  db.update('users', d.id, { availability: 'Busy' });
  if (previous) release(previous);

  audit(req.user, previous ? 'Doctor reassigned' : 'Doctor assigned', { patientId: e.patientId, target: e.id, detail: d.name });
  notify(d.id, { title: `You are assigned to ${e.id}`, body: `${e.patientName}, ${e.type}${e.room ? `, room ${e.room}` : ''}. Priority: ${title(e.priority)}.`, type: 'emergency', link: staffLink(e) });
  if (previous) notify(previous, { title: `${e.id} was reassigned`, body: `${d.name} is now handling ${e.patientName}.`, type: 'info', link: staffLink(e) });
  notify(e.patientId, { title: 'A doctor has been assigned', body: `${d.name} (${d.specialization}). Estimated arrival: about ${b.etaMinutes} min. This is an estimate.`, type: 'emergency', link: '/patient/emergency' });
  changed(e);
  res.json(view(e));
});

r.patch('/emergencies/:id/eta', requireStaff, (req, res) => {
  const e = loadOpen(req);
  if (!e.assignedDoctorId) fail(409, 'Assign a doctor first.');
  if (stage(e.status) >= 4) fail(409, 'The doctor has already arrived.');
  const { etaMinutes } = parse(z.object({ etaMinutes: z.coerce.number().int().min(1, 'Enter the estimated minutes.').max(240) }), req.body);
  db.update('emergencies', e.id, { etaMinutes, etaAt: new Date(Date.now() + etaMinutes * 60_000).toISOString() });
  audit(req.user, 'Arrival estimate updated', { patientId: e.patientId, target: e.id, detail: `${etaMinutes} min` });
  notify(e.patientId, { title: 'Arrival estimate updated', body: `Your doctor should reach you in about ${etaMinutes} min. This is an estimate.`, type: 'emergency', link: '/patient/emergency' });
  changed(e);
  res.json(view(e));
});

/** STEPS 4-7: move the case forward. Cases only move forward; "Doctor Assigned" comes from the assign step. */
r.patch('/emergencies/:id/status', requireStaff, (req, res) => {
  const e = loadOpen(req);
  const b = parse(z.object({ status: z.enum(STATUSES), note: z.string().trim().max(500).default('') }), req.body);
  if (stage(b.status) <= stage(e.status)) fail(409, `The case is already at "${e.status}".`);
  if (b.status === 'Doctor Assigned') fail(400, 'Choose a doctor to move the case to this step.');
  if (stage(b.status) > 2 && b.status !== 'Resolved' && !e.assignedDoctorId) fail(409, 'Assign a doctor first.');
  if (b.status === 'Resolved' && b.note.length < 5) fail(400, 'Add a short closing note to resolve the case.');
  moveTo(e, b.status, req.user, b.note);
  if (b.status === 'Resolved') {
    db.update('emergencies', e.id, { resolvedAt: now() });
    if (e.assignedDoctorId) release(e.assignedDoctorId);
  }
  audit(req.user, `Emergency status: ${b.status}`, { patientId: e.patientId, target: e.id, detail: b.note });
  notify(e.patientId, { title: b.status === 'Resolved' ? 'Emergency resolved' : `Update: ${b.status}`, body: b.status === 'Resolved' ? `${e.id} was closed. ${b.note}` : `${e.id} moved to "${b.status}".`, type: b.status === 'Resolved' ? 'success' : 'emergency', link: '/patient/emergency' });
  changed(e);
  res.json(view(e));
});

/** A doctor becomes available again once they have no other open case. */
function release(doctorId) {
  const busy = db.findOne('emergencies', (x) => x.assignedDoctorId === doctorId && x.status !== 'Resolved');
  if (!busy && db.get('users', doctorId)?.availability === 'Busy') db.update('users', doctorId, { availability: 'Available' });
}

export default r;
