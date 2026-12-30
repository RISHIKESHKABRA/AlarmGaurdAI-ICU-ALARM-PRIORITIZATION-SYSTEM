import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config, aiEnabled } from '../config.js';
import { db } from '../db.js';
import { DEMO_LOGINS } from '../seed.js';
import { publicUser, requireAuth, signToken } from '../auth.js';
import { dropUser, sync } from '../realtime.js';
import { audit, fail, now, parse, uid } from '../services.js';

const r = Router();
const limiter = rateLimit({
  windowMs: 10 * 60_000, limit: 60, standardHeaders: true, legacyHeaders: false, skipSuccessfulRequests: true,
  message: { error: 'Too many attempts. Please wait 10 minutes and try again.' },
});

const email = z.string().trim().toLowerCase().email('Enter a valid email address.');
const password = z.string().min(8, 'Use at least 8 characters for the password.').max(72, 'Password is too long.')
  .regex(/[A-Za-z]/, 'Include at least one letter in the password.').regex(/\d/, 'Include at least one number in the password.');
const name = z.string().trim().min(2, 'Enter your full name.').max(80);
const phone = z.string().trim().regex(/^[+\d][\d\s-]{7,17}$/, 'Enter a valid phone number.');
const byEmail = (e) => db.findOne('users', (u) => u.email === e);
// Compared against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

r.get('/config', (_req, res) => res.json({
  demoMode: config.demoMode, aiEnabled: aiEnabled(), storage: db.adapter?.name,
  demoLogins: config.demoMode ? DEMO_LOGINS : [], demoStaffCode: config.demoMode ? config.staffCode : '',
}));

r.post('/auth/login', limiter, async (req, res) => {
  const body = parse(z.object({ email, password: z.string().min(1, 'Enter your password.'), portal: z.enum(['patient', 'doctor']) }), req.body);
  const user = byEmail(body.email);
  const ok = await bcrypt.compare(body.password, user?.passwordHash || DUMMY_HASH);
  if (!user || !ok) fail(401, 'Email or password is incorrect.');
  if ((user.role === 'patient') !== (body.portal === 'patient')) {
    fail(403, user.role === 'patient' ? 'This is a patient account. Use Patient login.' : 'This is a care team account. Use Doctor login.');
  }
  audit(user, 'Logged in', { patientId: user.role === 'patient' ? user.id : null });
  res.json({ token: signToken(user), user: publicUser(user) });
});

r.post('/auth/register/patient', limiter, async (req, res) => {
  const b = parse(z.object({
    name, email, password, phone,
    dob: z.string().date('Enter your date of birth.').refine((d) => d <= now().slice(0, 10) && d > '1900-01-01', 'Enter a valid date of birth.'),
    gender: z.enum(['Female', 'Male', 'Other', 'Prefer not to say']),
    bloodGroup: z.string().max(12).default(''),
    shareRecords: z.boolean().default(false),
  }), req.body);
  if (byEmail(b.email)) fail(409, 'An account with this email already exists. Try logging in.');
  const { password: pw, ...profile } = b;
  const passwordHash = await bcrypt.hash(pw, 10);
  const user = db.insert('users', {
    ...profile, id: db.nextId('users', 'PT', 1001), role: 'patient', passwordHash, tokenVersion: 0, address: '',
    emergencyContact: { name: '', relation: '', phone: '' }, allergies: [], conditions: [], primaryDoctorId: null,
    careStatus: 'Stable', room: '', settings: { sound: true, browserNotifications: false }, createdAt: now(),
  });
  audit(user, 'Account registered', { patientId: user.id });
  sync(['patients', 'dashboard']);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

r.post('/auth/register/staff', limiter, async (req, res) => {
  const b = parse(z.object({
    name, email, password, phone, role: z.enum(['doctor', 'staff']), staffCode: z.string(),
    specialization: z.string().trim().min(2, 'Enter your specialization or department.').max(60),
    registrationNo: z.string().trim().max(40).default(''), hospital: z.string().trim().min(2, 'Enter the hospital name.').max(80),
  }), req.body);
  if (b.staffCode !== config.staffCode) fail(403, 'The hospital access code is not correct.');
  if (b.role === 'doctor' && b.registrationNo.length < 4) fail(400, 'Enter your medical registration number.');
  if (byEmail(b.email)) fail(409, 'An account with this email already exists. Try logging in.');
  const { password: pw, staffCode, ...profile } = b;
  const passwordHash = await bcrypt.hash(pw, 10);
  const user = db.insert('users', {
    ...profile, id: b.role === 'doctor' ? db.nextId('users', 'DR', 201) : db.nextId('users', 'NS', 301), passwordHash,
    tokenVersion: 0, availability: 'Available', qualification: '', experience: 0,
    settings: { sound: true, browserNotifications: false }, createdAt: now(),
  });
  audit(user, 'Care team account registered', { target: user.id });
  sync(['doctors', 'dashboard']);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// Email is not integrated. In demo mode the code is returned to the screen; otherwise it is only
// printed on the server console, where you would plug in an email service.
r.post('/auth/forgot', limiter, (req, res) => {
  const b = parse(z.object({ email }), req.body);
  const user = byEmail(b.email);
  let demoCode;
  if (user) {
    const code = String(crypto.randomInt(100000, 1000000));
    db.find('resets', (x) => x.userId === user.id).forEach((x) => db.remove('resets', x.id));
    db.insert('resets', { id: uid(), userId: user.id, codeHash: bcrypt.hashSync(code, 8), tries: 0, expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() });
    if (config.demoMode) demoCode = code;
    else console.log(`[password reset] code for ${user.email}: ${code}`);
  }
  res.json({ message: 'If that email has an account, a 6-digit reset code has been issued. It works for 15 minutes.', demoCode });
});

r.post('/auth/reset', limiter, async (req, res) => {
  const b = parse(z.object({ email, code: z.string().trim(), password }), req.body);
  const user = byEmail(b.email);
  const reset = user && db.findOne('resets', (x) => x.userId === user.id && x.expiresAt > now() && x.tries < 5);
  if (!reset) fail(400, 'The code is wrong or has expired. Request a new one.');
  db.update('resets', reset.id, { tries: reset.tries + 1 });
  if (!(await bcrypt.compare(b.code, reset.codeHash))) fail(400, 'The code is wrong or has expired. Request a new one.');
  db.remove('resets', reset.id);
  db.update('users', user.id, { passwordHash: await bcrypt.hash(b.password, 10), tokenVersion: (user.tokenVersion || 0) + 1 });
  dropUser(user.id);
  audit(user, 'Password reset');
  res.json({ message: 'Password changed. You can log in now.' });
});

r.get('/auth/me', requireAuth, (req, res) => res.json(publicUser(req.user)));

r.post('/auth/logout', requireAuth, (req, res) => {
  audit(req.user, 'Logged out', { patientId: req.user.role === 'patient' ? req.user.id : null });
  res.json({ ok: true });
});

r.post('/auth/password', requireAuth, limiter, async (req, res) => {
  const b = parse(z.object({ current: z.string(), password }), req.body);
  if (!(await bcrypt.compare(b.current, req.user.passwordHash))) fail(400, 'Your current password is incorrect.');
  db.update('users', req.user.id, { passwordHash: await bcrypt.hash(b.password, 10), tokenVersion: (req.user.tokenVersion || 0) + 1 });
  audit(req.user, 'Password changed');
  res.json({ token: signToken(req.user) });
});

/** Edit own profile. Each role can change only the fields listed here. */
r.patch('/auth/me', requireAuth, (req, res) => {
  const list = z.array(z.string().trim().min(1).max(60)).max(30);
  const common = {
    name, phone,
    settings: z.object({ sound: z.boolean(), browserNotifications: z.boolean() }).partial(),
  };
  const schema = req.user.role === 'patient'
    ? z.object({
      ...common, dob: z.string().date('Enter a valid date of birth.').refine((d) => d <= now().slice(0, 10), 'Date of birth cannot be in the future.'),
      gender: z.enum(['Female', 'Male', 'Other', 'Prefer not to say']), bloodGroup: z.string().max(12),
      address: z.string().trim().max(200), room: z.string().trim().max(20), allergies: list, conditions: list, shareRecords: z.boolean(),
      emergencyContact: z.object({ name: z.string().trim().max(80), relation: z.string().trim().max(40), phone: z.union([phone, z.literal('')]) }),
    }).partial()
    : z.object({
      ...common, specialization: z.string().trim().min(2).max(60), hospital: z.string().trim().min(2).max(80),
      qualification: z.string().trim().max(120), experience: z.coerce.number().int().min(0).max(70),
      availability: z.enum(['Available', 'Busy', 'Off Duty']),
    }).partial();
  const patch = parse(schema, req.body);
  if (patch.settings) patch.settings = { ...req.user.settings, ...patch.settings };
  db.update('users', req.user.id, patch);
  if (Object.keys(patch).some((k) => k !== 'settings')) {
    audit(req.user, 'Profile updated', { patientId: req.user.role === 'patient' ? req.user.id : null, detail: Object.keys(patch).join(', ') });
  }
  sync(['patients', 'doctors', 'dashboard'], { users: [req.user.id] });
  res.json(publicUser(req.user));
});

export default r;
