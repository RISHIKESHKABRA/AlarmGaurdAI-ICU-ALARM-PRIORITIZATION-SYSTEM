export const isoDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (iso, n) => { const d = new Date(`${iso}T12:00`); d.setDate(d.getDate() + n); return isoDate(d); };
const asDate = (v) => new Date(/^\d{4}-\d\d-\d\d$/.test(v) ? `${v}T12:00` : v);
export const fmtDate = (v) => (v ? asDate(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not recorded');
export const fmtDay = (v) => asDate(v).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
export const fmtTime = (v) => new Date(/^\d\d:\d\d$/.test(v) ? `2000-01-01T${v}` : v).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
export const fmtDateTime = (v) => `${fmtDate(v)}, ${fmtTime(v)}`;

export function elapsed(from, to = Date.now()) {
  const m = Math.max(0, Math.floor((to - Date.parse(from)) / 60000));
  if (m < 1) return 'under 1 min';
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
}
export function timeAgo(v, now = Date.now()) {
  const days = Math.floor((now - Date.parse(v)) / 86400000);
  if (days >= 1) return `${days} day${days > 1 ? 's' : ''} ago`;
  const e = elapsed(v, now);
  return e === 'under 1 min' ? 'Just now' : `${e} ago`;
}
export function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, '0')).join(':');
}
export const fmtSize = (b) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);

/** Estimated arrival, always worded as an estimate. */
export function etaText(e, now = Date.now()) {
  if (!e.etaAt) return 'Not set';
  if (['Reached Emergency Ward', 'Treatment in Progress', 'Resolved'].includes(e.status)) return 'Arrived';
  const m = Math.ceil((Date.parse(e.etaAt) - now) / 60000);
  return m > 0 ? `about ${m} min (est.)` : 'due now (est.)';
}
