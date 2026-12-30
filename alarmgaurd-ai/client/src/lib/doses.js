import { addDays, isoDate } from './format.js';

export const isActive = (m, day = isoDate()) => m.startDate <= day && (!m.endDate || m.endDate >= day);

/** Every scheduled dose on one day, with its status. Pending = nothing recorded yet. */
export function dosesOn(day, medicines, logs) {
  const byId = new Map(logs.map((l) => [l.id, l]));
  return medicines.filter((m) => isActive(m, day)).flatMap((m) => m.times.map((time) => {
    const id = `${m.id}|${day}|${time}`;
    return { id, medicine: m, day, time, at: new Date(`${day}T${time}`).getTime(), status: byId.get(id)?.status || 'Pending' };
  })).filter((d) => d.status !== 'Pending' || d.at >= Date.parse(d.medicine.createdAt)) // no "missed" doses from before it was added
    .sort((a, b) => a.at - b.at);
}

export function nextDose(medicines, logs, now = Date.now()) {
  for (let i = 0, day = isoDate(new Date(now)); i < 60; i++, day = addDays(day, 1)) {
    const hit = dosesOn(day, medicines, logs).find((d) => d.status === 'Pending' && d.at > now);
    if (hit) return hit;
  }
  return null;
}

/** Taken doses out of all recorded doses in the last 7 days. */
export function adherence(logs) {
  const from = addDays(isoDate(), -6);
  const recent = logs.filter((l) => l.date >= from);
  return recent.length ? Math.round((recent.filter((l) => l.status === 'Taken').length / recent.length) * 100) : null;
}
