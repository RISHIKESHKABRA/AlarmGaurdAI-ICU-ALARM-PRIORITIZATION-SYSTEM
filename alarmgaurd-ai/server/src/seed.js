/**
 * Fictional demonstration data. Every person, record and number here is invented.
 * Phone numbers start with +91 0, which is not a valid Indian mobile prefix.
 * Dates are relative to today so the demo always looks current.
 */
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import { db } from './db.js';
import { samplePdf } from './samplePdf.js';
import { localDate, uid } from './services.js';
import { suggestPriority } from './triage.js';

export const DEMO_LOGINS = [
  { role: 'patient', label: 'Patient', email: 'patient@alarmgaurd.demo', password: 'Patient@123' },
  { role: 'doctor', label: 'Doctor', email: 'doctor@alarmgaurd.demo', password: 'Doctor@123' },
  { role: 'staff', label: 'Nurse', email: 'nurse@alarmgaurd.demo', password: 'Nurse@123' },
];
const HOSPITAL = 'AlarmGaurd Demo Hospital';
const phone = (n) => `+91 00000 ${n}`;
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const HOUR = 60, DAY = 1440;

export function seed() {
  db.clear();
  const hash = Object.fromEntries(DEMO_LOGINS.map((d) => [d.role, bcrypt.hashSync(d.password, 10)]));
  const base = { tokenVersion: 0, settings: { sound: true, browserNotifications: false }, createdAt: ago(200 * DAY) };

  // ---- Care team ----------------------------------------------------------
  [
    ['DR-201', 'Dr. Meera Krishnan', 'doctor@alarmgaurd.demo', 'Emergency Medicine', 'DEMO-MC-20101', 'Available', 12, 'MBBS, MD (Emergency Medicine)'],
    ['DR-202', 'Dr. Arjun Nair', 'arjun@alarmgaurd.demo', 'Cardiology', 'DEMO-MC-20202', 'Available', 15, 'MBBS, MD, DM (Cardiology)'],
    ['DR-203', 'Dr. Farah Siddiqui', 'farah@alarmgaurd.demo', 'Pulmonology', 'DEMO-MC-20303', 'Busy', 9, 'MBBS, MD (Pulmonary Medicine)'],
    ['DR-204', 'Dr. Vikram Rao', 'vikram@alarmgaurd.demo', 'Orthopaedics', 'DEMO-MC-20404', 'Off Duty', 18, 'MBBS, MS (Orthopaedics)'],
  ].forEach(([id, name, email, specialization, registrationNo, availability, experience, qualification], i) =>
    db.insert('users', {
      ...structuredClone(base), id, role: 'doctor', name, email, passwordHash: hash.doctor, phone: phone(`2000${i + 1}`),
      specialization, registrationNo, availability, experience, qualification, hospital: HOSPITAL,
    }));
  db.insert('users', {
    ...structuredClone(base), id: 'NS-301', role: 'staff', name: 'Nurse Asha Thomas', email: 'nurse@alarmgaurd.demo',
    passwordHash: hash.staff, phone: phone('30001'), specialization: 'Emergency Nursing', availability: 'Available',
    qualification: 'B.Sc. Nursing', experience: 7, hospital: HOSPITAL,
  });

  // ---- Patients -----------------------------------------------------------
  const P = (id, name, email, dob, gender, bloodGroup, city, ec, allergies, conditions, primaryDoctorId, careStatus, room = '', shareRecords = true) =>
    db.insert('users', {
      ...structuredClone(base), id, role: 'patient', name, email, passwordHash: hash.patient, phone: phone(`1${id.slice(3)}`),
      dob, gender, bloodGroup, address: city, emergencyContact: { name: ec[0], relation: ec[1], phone: phone(`4${id.slice(3)}`) },
      allergies, conditions, primaryDoctorId, careStatus, room, shareRecords,
    });
  P('PT-1001', 'Ananya Sharma', 'patient@alarmgaurd.demo', '1994-03-18', 'Female', 'B+', '14 Lake View Road, Bhopal', ['Rohan Sharma', 'Brother'], ['Penicillin'], ['Asthma'], 'DR-203', 'Under Treatment', '204-B');
  P('PT-1002', 'Rajesh Kumar', 'rajesh@alarmgaurd.demo', '1958-11-02', 'Male', 'O+', '7 Gandhi Nagar, Indore', ['Sunita Kumar', 'Wife'], ['Aspirin'], ['Hypertension', 'Coronary artery disease'], 'DR-202', 'Under Treatment', 'ICU-3');
  P('PT-1003', 'Fatima Begum', 'fatima@alarmgaurd.demo', '1971-06-25', 'Female', 'A+', '22 Old City Lane, Hyderabad', ['Imran Khan', 'Son'], [], ['Type 2 diabetes'], 'DR-201', 'Under Treatment', '112-A');
  P('PT-1004', 'Joseph Mathew', 'joseph@alarmgaurd.demo', '1986-01-09', 'Male', 'AB+', '5 Church Street, Kochi', ['Liya Mathew', 'Wife'], ['Latex'], [], 'DR-204', 'Under Treatment', '310-C');
  P('PT-1005', 'Lakshmi Iyer', 'lakshmi@alarmgaurd.demo', '1949-09-14', 'Female', 'O-', '31 Temple Road, Chennai', ['Karthik Iyer', 'Son'], ['Sulfa drugs', 'Peanuts'], ['Osteoarthritis', 'Hypertension'], 'DR-202', 'Stable');
  P('PT-1006', 'Harpreet Singh', 'harpreet@alarmgaurd.demo', '2001-12-30', 'Male', 'B-', '9 Model Town, Ludhiana', ['Gurpreet Singh', 'Father'], [], [], 'DR-204', 'Discharged');
  P('PT-1007', 'Neha Patel', 'neha@alarmgaurd.demo', '1990-07-07', 'Female', 'A-', '18 Riverfront Avenue, Ahmedabad', ['Dhruv Patel', 'Husband'], ['Iodine contrast'], ['Migraine'], 'DR-201', 'Stable');
  // This patient has NOT shared records: used to demonstrate the access-control screen.
  P('PT-1008', 'Suresh Babu', 'suresh@alarmgaurd.demo', '1979-04-21', 'Male', 'AB-', '40 Beach Road, Visakhapatnam', ['Radha Babu', 'Wife'], ['Ibuprofen'], ['Hypothyroidism'], 'DR-203', 'Stable', '', false);

  // ---- Medical history ----------------------------------------------------
  const H = (patientId, type, date, title, details, doctor = '', status = '') =>
    db.insert('history', { id: uid(), patientId, type, date, title, details, hospital: HOSPITAL, doctor, status, createdBy: patientId, createdByName: 'Patient', createdAt: ago(100 * DAY) });
  H('PT-1001', 'disease', '2009-08-12', 'Asthma diagnosed', 'Mild persistent asthma, triggered by dust and cold air.', 'Dr. Farah Siddiqui', 'Ongoing');
  H('PT-1001', 'treatment', '2016-02-03', 'Dengue fever treatment', 'Admitted for 4 days. IV fluids and platelet monitoring. Full recovery.', '', 'Completed');
  H('PT-1001', 'surgery', '2018-05-22', 'Appendix removed (appendectomy)', 'Laparoscopic procedure, no complications.', '', 'Completed');
  H('PT-1001', 'allergy', '2018-05-21', 'Penicillin allergy recorded', 'Skin rash and itching after a test dose.', '', 'Ongoing');
  H('PT-1001', 'visit', localDate(-41), 'Pulmonology review', 'Breathing test done. Inhaler technique reviewed.', 'Dr. Farah Siddiqui', 'Completed');
  H('PT-1002', 'disease', '2011-03-10', 'Hypertension', 'High blood pressure found during a routine check.', 'Dr. Arjun Nair', 'Ongoing');
  H('PT-1002', 'disease', '2019-10-05', 'Coronary artery disease', 'Narrowing of one coronary artery seen on angiogram.', 'Dr. Arjun Nair', 'Ongoing');
  H('PT-1002', 'surgery', '2019-10-09', 'Angioplasty with one stent', 'Stent placed in the left anterior descending artery.', 'Dr. Arjun Nair', 'Completed');
  H('PT-1002', 'visit', localDate(-18), 'Cardiology follow-up', 'ECG and echo reviewed.', 'Dr. Arjun Nair', 'Completed');
  H('PT-1003', 'disease', '2014-07-19', 'Type 2 diabetes', 'Diagnosed after a fasting glucose test.', 'Dr. Meera Krishnan', 'Ongoing');
  H('PT-1003', 'treatment', '2021-01-15', 'Foot ulcer treatment', 'Six weeks of dressing and foot care.', '', 'Completed');
  H('PT-1003', 'visit', localDate(-9), 'Diabetes review', 'HbA1c test ordered. Diet plan discussed.', 'Dr. Meera Krishnan', 'Completed');
  H('PT-1004', 'visit', localDate(-2), 'Road traffic injury', 'Admitted with wrist fracture after a bike fall.', 'Dr. Vikram Rao', 'Ongoing');
  H('PT-1004', 'treatment', localDate(-1), 'Wrist splint applied', 'Closed reduction and splint.', 'Dr. Vikram Rao', 'Ongoing');
  H('PT-1005', 'disease', '2008-12-01', 'Osteoarthritis', 'Both knees.', '', 'Ongoing');
  H('PT-1005', 'surgery', '2017-04-11', 'Right knee replacement', 'Recovered with physiotherapy.', 'Dr. Vikram Rao', 'Completed');
  H('PT-1006', 'treatment', localDate(-60), 'Ankle sprain', 'Rest, compression and physiotherapy.', 'Dr. Vikram Rao', 'Completed');
  H('PT-1007', 'disease', '2012-06-30', 'Migraine', 'Two to three episodes a month.', 'Dr. Meera Krishnan', 'Ongoing');
  H('PT-1007', 'visit', localDate(-25), 'Headache clinic visit', 'Trigger diary started.', 'Dr. Meera Krishnan', 'Completed');
  H('PT-1008', 'disease', '2015-02-17', 'Hypothyroidism', 'On long-term thyroid replacement.', 'Dr. Farah Siddiqui', 'Ongoing');

  // ---- Medicines and dose history ----------------------------------------
  const FREQ = { 1: 'Once daily', 2: 'Twice daily', 3: 'Three times daily' };
  const M = (patientId, name, dosage, times, start, end, instructions) =>
    db.insert('medicines', { id: uid(), patientId, name, dosage, frequency: FREQ[times.length], times, startDate: localDate(start), endDate: end === null ? '' : localDate(end), instructions, addedByName: 'Demo data', createdAt: ago(-start * DAY) });
  const mine = [
    M('PT-1001', 'Budesonide inhaler', '200 mcg, 1 puff', ['08:00', '20:00'], -40, 50, 'Rinse mouth after use'),
    M('PT-1001', 'Montelukast', '10 mg, 1 tablet', ['21:30'], -20, 40, 'Take in the evening'),
    M('PT-1001', 'Vitamin D3', '1000 IU, 1 capsule', ['13:30'], -10, 80, 'After lunch'),
  ];
  M('PT-1002', 'Amlodipine', '5 mg, 1 tablet', ['08:00'], -300, null, 'Morning');
  M('PT-1002', 'Atorvastatin', '20 mg, 1 tablet', ['21:00'], -300, null, 'Night');
  M('PT-1002', 'Clopidogrel', '75 mg, 1 tablet', ['14:00'], -200, null, 'After food');
  M('PT-1003', 'Metformin', '500 mg, 1 tablet', ['08:30', '20:30'], -250, null, 'With meals');
  M('PT-1004', 'Paracetamol', '500 mg, 1 tablet', ['08:00', '14:00', '20:00'], -2, 5, 'After food');
  M('PT-1005', 'Telmisartan', '40 mg, 1 tablet', ['09:00'], -400, null, 'Morning');
  M('PT-1007', 'Propranolol', '20 mg, 1 tablet', ['09:00', '21:00'], -25, 60, 'Do not stop suddenly');
  M('PT-1008', 'Levothyroxine', '50 mcg, 1 tablet', ['06:30'], -500, null, 'Empty stomach');
  for (let d = -6; d < 0; d++) {
    for (const m of mine) for (const t of m.times) {
      const date = localDate(d);
      const status = (d === -4 && t === '21:30') || (d === -2 && t === '13:30') ? 'Skipped' : 'Taken';
      db.insert('doseLogs', { id: `${m.id}|${date}|${t}`, medicineId: m.id, patientId: m.patientId, medicineName: m.name, dosage: m.dosage, date, time: t, status, at: ago(-d * DAY) });
    }
  }

  // ---- Emergencies --------------------------------------------------------
  const STAGES = ['Request Received', 'Under Review', 'Doctor Assigned', 'Doctor on the Way', 'Reached Emergency Ward', 'Treatment in Progress', 'Resolved'];
  const E = (n, patientId, minsAgo, type, condition, description, room, { stage = 0, doctorId = null, eta = null, priority = null, by = 'Dr. Meera Krishnan', step = 4, note = '' } = {}) => {
    const patient = db.get('users', patientId);
    const s = suggestPriority({ type, condition, description }, patient);
    const timeline = STAGES.slice(0, stage + 1).map((status, i) => ({
      status, at: ago(minsAgo - i * step), by: i === 0 ? patient.name : by, note: status === 'Resolved' ? note : '',
    }));
    const assignedAt = stage >= 2 ? timeline[2].at : null;
    db.insert('emergencies', {
      id: `EM-${n}`, patientId, patientName: patient.name, type, condition, description, room, location: '', coords: null,
      createdAt: ago(minsAgo), status: STAGES[stage], suggestedPriority: s.suggested, triageReasons: s.reasons,
      priority: priority || s.suggested, priorityConfirmed: stage >= 1, priorityBy: stage >= 1 ? by : null, priorityReason: '',
      assignedDoctorId: doctorId, assignedAt, etaMinutes: eta, etaAt: assignedAt && eta ? new Date(Date.parse(assignedAt) + eta * 60000).toISOString() : null,
      resolvedAt: stage === 6 ? timeline[6].at : null, timeline, simulated: true,
    });
  };
  E(5001, 'PT-1007', 6 * DAY + 3 * HOUR, 'Severe pain', 'Severe distress', 'Sudden severe headache with vomiting.', '118-A', { stage: 6, doctorId: 'DR-201', eta: 6, note: 'Pain controlled, discharged after observation.' });
  E(5002, 'PT-1002', 4 * DAY + 5 * HOUR, 'Chest pain / cardiac', 'Severe distress', 'Tightness in the chest while walking.', 'ICU-3', { stage: 6, doctorId: 'DR-202', eta: 4, note: 'Moved to ICU for monitoring.' });
  E(5003, 'PT-1006', 3 * DAY + 2 * HOUR, 'Accident / injury', 'Uncomfortable', 'Twisted ankle on the stairs.', 'Lobby', { stage: 6, doctorId: 'DR-204', eta: 12, note: 'No fracture on X-ray.' });
  E(5004, 'PT-1001', 2 * DAY + 6 * HOUR, 'Breathing difficulty', 'Severe distress', 'Wheezing and short of breath at night.', '204-B', { stage: 6, doctorId: 'DR-203', eta: 5, note: 'Improved after nebulisation.' });
  E(5005, 'PT-1005', 1 * DAY + 4 * HOUR, 'Vomiting / dehydration', 'Uncomfortable', 'Vomiting since morning and feeling weak.', '120-B', { stage: 6, doctorId: 'DR-201', eta: 10, note: 'IV fluids given.' });
  // Three open cases, one at each priority level
  E(5006, 'PT-1002', 7, 'Chest pain / cardiac', 'Severe distress', 'Pain in the centre of the chest spreading to the left arm, sweating.', 'ICU-3');
  E(5007, 'PT-1004', 26, 'Severe pain', 'Severe distress', 'Strong pain and swelling around the wrist splint.', '310-C', { stage: 1, by: 'Nurse Asha Thomas' });
  E(5008, 'PT-1003', 48, 'High fever', 'Uncomfortable', 'Temperature 38.6 C since the afternoon, chills.', '112-A', { stage: 3, doctorId: 'DR-203', eta: 45, by: 'Nurse Asha Thomas', step: 3 });

  // ---- Reports (real files on disk) ---------------------------------------
  const R = (patientId, title, category, days, lines) => {
    const file = `${uid()}.pdf`;
    const patient = db.get('users', patientId);
    const pdf = samplePdf(title, [`Patient: ${patient.name} (${patientId})`, `Date: ${localDate(-days)}`, '', ...lines]);
    fs.writeFileSync(path.join(DATA_DIR, 'uploads', file), pdf);
    db.insert('reports', { id: uid(), patientId, title, category, file, originalName: `${title}.pdf`, mime: 'application/pdf', size: pdf.length, uploadedAt: ago(days * DAY), uploadedByName: 'Demo data' });
  };
  R('PT-1001', 'Lung function test', 'Lab report', 41, ['FEV1: 82 percent of predicted', 'Reversible airway narrowing seen']);
  R('PT-1001', 'Chest X-ray report', 'Scan / X-ray', 41, ['Lung fields clear', 'Heart size normal']);
  R('PT-1002', 'Echocardiogram report', 'Scan / X-ray', 18, ['Ejection fraction: 52 percent', 'No clot seen']);
  R('PT-1003', 'HbA1c lab report', 'Lab report', 8, ['HbA1c: 7.8 percent', 'Fasting glucose: 142 mg/dL']);
  R('PT-1004', 'Wrist X-ray report', 'Scan / X-ray', 2, ['Fracture of the distal radius', 'Alignment acceptable']);

  // ---- Certificates -------------------------------------------------------
  const C = (n, patientId, doctorId, findings, examined, days, remarks) => {
    const p = db.get('users', patientId), d = db.get('users', doctorId);
    db.insert('certificates', {
      id: `MC-${n}`, patientId, patientName: p.name, patientDob: p.dob, patientGender: p.gender, doctorId, doctorName: d.name, registrationNo: d.registrationNo,
      specialization: d.specialization, hospital: HOSPITAL, findings, examinationDate: localDate(-examined), restDays: days, restFrom: localDate(-examined),
      restTo: localDate(-examined + days - 1), remarks, issuedAt: ago(examined * DAY), demo: true,
    });
  };
  C(7001, 'PT-1006', 'DR-204', 'Ankle sprain, right side', 60, 7, 'Avoid sports for three weeks.');
  C(7002, 'PT-1007', 'DR-201', 'Acute migraine episode', 25, 2, '');
  C(7003, 'PT-1001', 'DR-203', 'Acute worsening of asthma', 41, 3, 'Avoid dust exposure.');

  // ---- Appointments -------------------------------------------------------
  const A = (patientId, doctorId, date, time, reason, status) =>
    db.insert('appointments', { id: uid(), patientId, patientName: db.get('users', patientId).name, doctorId, doctorName: db.get('users', doctorId).name, date, time, reason, status, createdAt: ago(DAY) });
  A('PT-1005', 'DR-201', localDate(), '10:00', 'Blood pressure review', 'Confirmed');
  A('PT-1007', 'DR-201', localDate(), '11:30', 'Migraine follow-up', 'Confirmed');
  A('PT-1008', 'DR-203', localDate(), '12:15', 'Thyroid review', 'Requested');
  A('PT-1003', 'DR-201', localDate(), '16:00', 'Discuss HbA1c result', 'Requested');
  A('PT-1001', 'DR-203', localDate(3), '10:30', 'Asthma follow-up', 'Confirmed');

  // ---- Notifications and audit trail --------------------------------------
  const N = (userId, title, body, type, link, mins, read = false) =>
    db.insert('notifications', { id: uid(), userId, title, body, type, link, read, createdAt: ago(mins) });
  N('PT-1001', 'Appointment confirmed', 'Dr. Farah Siddiqui will see you in 3 days at 10:30.', 'info', '/patient/contact', 3 * HOUR);
  N('PT-1001', 'Emergency resolved', 'Your request EM-5004 was closed by the care team.', 'success', '/patient/emergency', 2 * DAY, true);
  for (const id of ['DR-201', 'DR-202', 'NS-301']) {
    N(id, 'New emergency: Rajesh Kumar', 'Chest pain / cardiac in room ICU-3. Suggested priority: Critical.', 'emergency', '/doctor/emergencies?case=EM-5006', 7);
  }
  N('DR-203', 'You are assigned to EM-5008', 'Fatima Begum, High fever, room 112-A.', 'emergency', '/doctor/emergencies?case=EM-5008', 40);
  N('DR-201', 'Appointment request', 'Fatima Begum asked for 16:00 today.', 'info', '/doctor/dashboard', DAY);
  const L = (mins, actor, action, patientId, target, detail = '') => {
    const u = db.get('users', actor);
    db.insert('audit', { id: uid(), at: ago(mins), actorId: actor, actorName: u.name, actorRole: u.role, action, patientId, target, detail });
  };
  L(7, 'PT-1002', 'Emergency submitted', 'PT-1002', 'EM-5006', 'Chest pain / cardiac');
  L(22, 'NS-301', 'Emergency priority confirmed', 'PT-1004', 'EM-5007', 'HIGH');
  L(42, 'NS-301', 'Doctor assigned', 'PT-1003', 'EM-5008', 'Dr. Farah Siddiqui');
  L(41 * DAY, 'DR-203', 'Certificate issued', 'PT-1001', 'MC-7003');
  L(2 * DAY + 5 * HOUR, 'DR-203', 'Record viewed', 'PT-1001', 'PT-1001', 'Access: primary doctor');
}
