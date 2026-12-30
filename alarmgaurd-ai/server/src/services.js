import crypto from 'node:crypto';
import { db } from './db.js';
import { emitTo, sync } from './realtime.js';

export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
export const fail = (status, message, extra) => { throw new HttpError(status, message, extra); };

/** Validates a request body with zod and reports the first problem in plain words. */
export function parse(schema, body) {
  const r = schema.safeParse(body ?? {});
  if (r.success) return r.data;
  const i = r.error.issues[0];
  const field = i.path.join('.');
  fail(400, i.message.startsWith('Invalid') && field ? `Please check "${field}".` : i.message, { field });
}

export function notify(userIds, { title, body, type = 'info', link = '' }) {
  for (const userId of new Set([].concat(userIds).filter(Boolean))) {
    const n = db.insert('notifications', { id: uid(), userId, title, body, type, link, read: false, createdAt: now() });
    emitTo(userId, 'notification', n);
    sync('notifications', { users: [userId], staff: false });
  }
}

/** Append-only audit trail. No route updates or deletes audit entries. */
export function audit(actor, action, { patientId = null, target = '', detail = '' } = {}) {
  db.insert('audit', {
    id: uid(), at: now(), actorId: actor?.id || 'system', actorName: actor?.name || 'System',
    actorRole: actor?.role || 'system', action, patientId, target, detail,
  });
  sync('audit', { users: patientId ? [patientId] : [] });
}

export const staffIds = () => db.find('users', (u) => u.role !== 'patient').map((u) => u.id);
export const byNewest = (key) => (a, b) => String(b[key]).localeCompare(String(a[key]));

export function ageFrom(dob) {
  if (!dob) return null;
  const d = new Date(dob), t = new Date();
  let a = t.getFullYear() - d.getFullYear();
  if (t.getMonth() < d.getMonth() || (t.getMonth() === d.getMonth() && t.getDate() < d.getDate())) a -= 1;
  return a;
}

/** Local calendar date as YYYY-MM-DD, offset by whole days. */
export function localDate(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
