import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { io } from 'socket.io-client';

// Tests use their own temporary data folder and never touch your demo data.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alarmgaurd-'));
Object.assign(process.env, { DATA_DIR: dir, MONGODB_URI: '', JWT_SECRET: 'test-secret', DEMO_MODE: 'true', AI_API_KEY: '' });

let server, base, patient, doctor, nurse, restrictedPatient, emergencyId;
const call = async (method, url, token, body) => {
  const isForm = body instanceof FormData;
  const res = await fetch(base + url, {
    method, headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && !isForm && { 'Content-Type': 'application/json' }) },
    body: isForm ? body : body && JSON.stringify(body),
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, body: type.includes('json') ? await res.json() : await res.arrayBuffer() };
};
const login = async (email, password, portal) => (await call('POST', '/auth/login', null, { email, password, portal })).body.token;

before(async () => {
  const { db } = await import('../src/db.js');
  const { seed } = await import('../src/seed.js');
  const { createApp, corsOptions } = await import('../src/app.js');
  const { attachRealtime } = await import('../src/realtime.js');
  await db.open();
  seed();
  server = http.createServer(createApp());
  attachRealtime(server, corsOptions);
  await new Promise((ok) => server.listen(0, ok));
  base = `http://localhost:${server.address().port}/api`;
  patient = await login('patient@alarmgaurd.demo', 'Patient@123', 'patient');
  doctor = await login('doctor@alarmgaurd.demo', 'Doctor@123', 'doctor');
  nurse = await login('nurse@alarmgaurd.demo', 'Nurse@123', 'doctor');
  restrictedPatient = await login('suresh@alarmgaurd.demo', 'Patient@123', 'patient');
});
after(() => { server.closeAllConnections(); server.close(); setTimeout(() => process.exit(), 300); });

test('sample data meets the brief', async () => {
  const { db } = await import('../src/db.js');
  assert.ok(db.find('users', (u) => u.role === 'patient').length >= 8);
  assert.ok(db.find('users', (u) => u.role === 'doctor').length >= 4);
  assert.ok(db.all('emergencies').length >= 5);
  assert.equal(new Set(db.all('emergencies').map((e) => e.priority)).size, 3);
  assert.ok(db.all('medicines').length >= 5);
  assert.ok(db.all('certificates').length >= 3);
});

test('login: wrong password, wrong portal, no token', async () => {
  assert.equal((await call('POST', '/auth/login', null, { email: 'patient@alarmgaurd.demo', password: 'nope', portal: 'patient' })).status, 401);
  assert.equal((await call('POST', '/auth/login', null, { email: 'patient@alarmgaurd.demo', password: 'Patient@123', portal: 'doctor' })).status, 403);
  assert.equal((await call('GET', '/patients')).status, 401);
});

test('patients cannot use care team endpoints or read other patients', async () => {
  for (const url of ['/patients', '/dashboard', '/certificates']) assert.equal((await call('GET', url, patient)).status, 403, url);
  assert.equal((await call('GET', '/patients/PT-1002/record', patient)).status, 404);
  assert.equal((await call('GET', '/patients/PT-1001/record', patient)).status, 200);
  assert.equal((await call('PATCH', '/emergencies/EM-5006/status', patient, { status: 'Under Review' })).status, 403);
  const mine = (await call('GET', '/emergencies', patient)).body;
  assert.ok(mine.every((e) => e.patientId === 'PT-1001'));
  const audit = (await call('GET', '/audit', patient)).body;
  assert.ok(audit.every((a) => a.patientId === 'PT-1001'));
});

test('password hashes never leave the server', async () => {
  const text = JSON.stringify([(await call('GET', '/auth/me', patient)).body, (await call('GET', '/patients/PT-1001/record', doctor)).body, (await call('GET', '/doctors', patient)).body]);
  assert.ok(!text.includes('passwordHash') && !text.includes('$2'));
});

test('patients cannot change their role through the profile form', async () => {
  await call('PATCH', '/auth/me', patient, { role: 'doctor', name: 'Ananya Sharma' });
  assert.equal((await call('GET', '/auth/me', patient)).body.role, 'patient');
});

test('restricted record needs emergency access with a reason, and is audited', async () => {
  assert.equal((await call('GET', '/patients/PT-1008/record', doctor)).status, 403);
  const row = (await call('GET', '/patients', doctor)).body.find((p) => p.id === 'PT-1008');
  assert.deepEqual([row.restricted, row.allergies], [true, []]);
  const chat = (await call('POST', '/chat/john', doctor, { text: 'Summarize Suresh Babu history' })).body;
  assert.ok(!chat[1].text.includes('Ibuprofen'));
  assert.equal((await call('POST', '/patients/PT-1008/emergency-access', doctor, { reason: 'x' })).status, 400);
  assert.equal((await call('POST', '/patients/PT-1008/emergency-access', doctor, { reason: 'Patient unconscious in lobby' })).status, 201);
  assert.equal((await call('GET', '/patients/PT-1008/record', doctor)).status, 200);
  assert.equal((await call('GET', '/patients/PT-1008/record', nurse)).status, 403, 'grant is personal');
  const log = (await call('GET', '/audit', restrictedPatient)).body;
  assert.ok(log.some((a) => a.action === 'Emergency access used'));
});

test('history, medicines and doses', async () => {
  assert.equal((await call('POST', '/patients/PT-1001/history', patient, { type: 'disease', title: '', date: '2020-01-01' })).status, 400);
  const h = await call('POST', '/patients/PT-1001/history', patient, { type: 'allergy', title: 'Dust mites', date: '2020-01-01' });
  assert.equal(h.status, 201);
  const bad = await call('POST', '/patients/PT-1001/medicines', patient, { name: 'Test med', dosage: '1', frequency: 'Once daily', times: ['09:00'], startDate: '2026-02-02', endDate: '2026-01-01' });
  assert.equal(bad.status, 400);
  const m = await call('POST', '/patients/PT-1001/medicines', patient, { name: 'Test med', dosage: '1 tablet', frequency: 'Once daily', times: ['09:00'], startDate: '2026-01-01', endDate: '' });
  assert.equal(m.status, 201);
  assert.equal((await call('POST', `/medicines/${m.body.id}/dose`, patient, { date: '2026-01-02', time: '09:00', status: 'Taken' })).status, 200);
  assert.equal((await call('POST', `/medicines/${m.body.id}/dose`, restrictedPatient, { date: '2026-01-02', time: '09:00', status: 'Taken' })).status, 404);
  const rec = (await call('GET', '/patients/PT-1001/record', doctor)).body;
  assert.ok(rec.patient.allergies.includes('Dust mites'));
  assert.ok(rec.medicines.some((x) => x.name === 'Test med'));
});

test('report upload checks file content and protects downloads', async () => {
  const form = (content, name) => { const f = new FormData(); f.set('title', 'Blood test'); f.set('category', 'Lab report'); f.set('file', new Blob([content]), name); return f; };
  assert.equal((await call('POST', '/patients/PT-1001/reports', patient, form('<script>alert(1)</script>', 'fake.pdf'))).status, 400);
  const ok = await call('POST', '/patients/PT-1001/reports', patient, form('%PDF-1.4 test', 'blood.pdf'));
  assert.equal(ok.status, 201);
  assert.equal((await call('GET', `/reports/${ok.body.id}/file`, doctor)).status, 200);
  assert.equal((await call('GET', `/reports/${ok.body.id}/file`, restrictedPatient)).status, 404);
});

test('FULL WORKFLOW: SOS to resolved, with live updates to both sides', async () => {
  const connect = (token) => new Promise((ok, no) => {
    const s = io(base.replace('/api', ''), { auth: { token }, transports: ['websocket'] });
    s.events = []; s.on('sync', (m) => s.events.push(...m.resources)); s.on('connect', () => ok(s)); s.on('connect_error', no);
  });
  const [ps, ds, other] = await Promise.all([connect(patient), connect(doctor), connect(restrictedPatient)]);
  const settle = () => new Promise((ok) => setTimeout(ok, 80));

  assert.equal((await call('POST', '/emergencies', patient, { type: 'Breathing difficulty', condition: 'Severe distress', description: '' })).status, 400, 'needs a place');
  const sos = await call('POST', '/emergencies', patient, { type: 'Breathing difficulty', condition: 'Severe distress', description: 'Wheezing badly', room: '204-B' });
  assert.equal(sos.status, 201);
  assert.equal(sos.body.priority, 'CRITICAL');
  emergencyId = sos.body.id;
  await settle();
  assert.ok(ds.events.includes('emergencies'), 'doctor told in real time');
  assert.ok(!other.events.includes('emergencies'), 'other patients are not told');
  assert.equal((await call('POST', '/emergencies', patient, { type: 'Other', condition: 'Stable', room: '1' })).status, 409, 'one open request');

  const at = `/emergencies/${emergencyId}`;
  assert.equal((await call('PATCH', `${at}/status`, doctor, { status: 'Doctor on the Way' })).status, 409, 'needs a doctor first');
  assert.equal((await call('PATCH', `${at}/priority`, nurse, { priority: 'HIGH' })).status, 400, 'override needs a reason');
  assert.equal((await call('PATCH', `${at}/priority`, nurse, { priority: 'CRITICAL' })).body.status, 'Under Review');
  assert.equal((await call('POST', `${at}/assign`, doctor, { doctorId: 'DR-204', etaMinutes: 5 })).status, 409, 'off duty');
  ps.events.length = 0;
  const assigned = (await call('POST', `${at}/assign`, doctor, { doctorId: 'DR-202', etaMinutes: 5 })).body;
  assert.equal(assigned.status, 'Doctor Assigned');
  await settle();
  assert.ok(ps.events.includes('emergencies'), 'patient told in real time');
  const seen = (await call('GET', '/emergencies', patient)).body.find((e) => e.id === emergencyId);
  assert.equal(seen.assignedDoctor.name, 'Dr. Arjun Nair');
  assert.ok(seen.etaAt);
  for (const status of ['Doctor on the Way', 'Reached Emergency Ward', 'Treatment in Progress']) assert.equal((await call('PATCH', `${at}/status`, doctor, { status })).body.status, status);
  assert.equal((await call('PATCH', `${at}/status`, doctor, { status: 'Under Review' })).status, 409, 'cannot go back');
  const done = (await call('PATCH', `${at}/status`, doctor, { status: 'Resolved', note: 'Breathing normal' })).body;
  assert.equal(done.timeline.length, 7);
  const doctors = (await call('GET', '/doctors', patient)).body;
  assert.equal(doctors.find((d) => d.id === 'DR-202').availability, 'Available');
  [ps, ds, other].forEach((s) => s.close());
});

test('certificates: doctors only, dates checked, identity from the account', async () => {
  const c = { patientId: 'PT-1001', findings: 'Asthma flare', examinationDate: '2026-01-05', restDays: 3, restFrom: '2026-01-05', restTo: '2026-01-07', hospital: 'Demo', reviewed: true, doctorName: 'Someone Else', registrationNo: 'FAKE' };
  assert.equal((await call('POST', '/certificates', nurse, c)).status, 403);
  assert.equal((await call('POST', '/certificates', doctor, { ...c, reviewed: false })).status, 400);
  assert.equal((await call('POST', '/certificates', doctor, { ...c, restDays: 9 })).status, 400);
  const ok = await call('POST', '/certificates', doctor, c);
  assert.equal(ok.status, 201);
  assert.deepEqual([ok.body.doctorName, ok.body.registrationNo, ok.body.demo], ['Dr. Meera Krishnan', 'DEMO-MC-20101', true]);
});

test('assistants: roles, safety replies and limits', async () => {
  assert.equal((await call('POST', '/chat/john', patient, { text: 'hi' })).status, 403);
  const ask = async (bot, t, text, patientId) => (await call('POST', `/chat/${bot}`, t, { text, patientId })).body[1];
  assert.equal((await ask('juli', patient, 'I have chest pain')).urgent, true);
  assert.ok(!(await ask('juli', patient, 'What is hypertension?')).urgent);
  assert.match((await ask('juli', patient, 'Do I have diabetes?')).text, /can't diagnose/);
  assert.match((await ask('juli', patient, 'how much paracetamol should I take')).text, /can't tell you/);
  assert.match((await ask('john', doctor, 'Show me pending emergency cases.')).text, /EM-5006/);
  assert.match((await ask('john', doctor, 'Find patients with recorded allergies.')).text, /Rajesh Kumar/);
  assert.match((await ask('john', doctor, "Summarize this patient's medical history.", 'PT-1002')).text, /Angioplasty/);
  assert.match((await ask('john', doctor, 'Help me draft a clinical note.', 'PT-1002')).text, /clinician to complete/);
});

test('registration and password reset', async () => {
  const p = { name: 'Test Person', email: 'new@example.com', password: 'Welcome123', phone: '+91 00000 99999', dob: '1990-01-01', gender: 'Other' };
  assert.equal((await call('POST', '/auth/register/patient', null, { ...p, password: 'short' })).status, 400);
  const reg = await call('POST', '/auth/register/patient', null, p);
  assert.equal(reg.status, 201);
  assert.equal((await call('POST', '/auth/register/patient', null, p)).status, 409);
  const s = { name: 'Dr. New', email: 'dr@example.com', password: 'Welcome123', phone: '+91 00000 99998', role: 'doctor', specialization: 'ENT', registrationNo: 'X-1234', hospital: 'Demo', staffCode: 'wrong' };
  assert.equal((await call('POST', '/auth/register/staff', null, s)).status, 403);
  assert.equal((await call('POST', '/auth/register/staff', null, { ...s, staffCode: 'AG-STAFF-2026' })).status, 201);
  const { demoCode } = (await call('POST', '/auth/forgot', null, { email: p.email })).body;
  assert.equal((await call('POST', '/auth/reset', null, { email: p.email, code: '000', password: 'Changed123' })).status, 400);
  assert.equal((await call('POST', '/auth/reset', null, { email: p.email, code: demoCode, password: 'Changed123' })).status, 200);
  assert.equal((await call('GET', '/auth/me', reg.body.token)).status, 401, 'old session ended');
  assert.ok(await login(p.email, 'Changed123', 'patient'));
});
