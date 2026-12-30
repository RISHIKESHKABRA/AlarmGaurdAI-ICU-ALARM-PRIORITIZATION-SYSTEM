/**
 * Who may open a patient's medical record?
 *   - the patient
 *   - any doctor/nurse, if the patient shares records with the hospital team (their setting)
 *   - the patient's primary doctor
 *   - the whole care team while the patient has an open emergency
 *   - a doctor/nurse who used "emergency access" (reason required, 1 hour, audited, patient notified)
 */
import { db } from './db.js';
import { fail } from './services.js';

export const openEmergency = (patientId) =>
  db.findOne('emergencies', (e) => e.patientId === patientId && e.status !== 'Resolved');

export function accessReason(user, patient) {
  if (user.id === patient.id) return 'self';
  if (user.role === 'patient') return null;
  if (patient.primaryDoctorId === user.id) return 'primary doctor';
  if (patient.shareRecords) return 'patient consent';
  if (openEmergency(patient.id)) return 'open emergency';
  const grant = db.findOne('accessGrants', (g) =>
    g.userId === user.id && g.patientId === patient.id && g.expiresAt > new Date().toISOString());
  return grant ? 'emergency access' : null;
}

/** Loads a patient and stops the request if this user may not see the record. */
export function patientFor(user, patientId) {
  const patient = db.get('users', patientId);
  // Same answer for "missing" and "someone else's", so patients cannot probe IDs.
  if (!patient || patient.role !== 'patient' || (user.role === 'patient' && user.id !== patientId)) {
    fail(404, 'Patient not found.');
  }
  if (!accessReason(user, patient)) {
    fail(403, 'This patient has not shared their records with the hospital team.', { restricted: true });
  }
  return patient;
}
