/**
 * Mr. John - assistant for doctors and medical staff.
 * Anything about patients is read from the database with the SAME permission check as the record pages.
 */
import { aiEnabled } from '../config.js';
import { db } from '../db.js';
import { accessReason } from '../access.js';
import { ageFrom, audit, byNewest, localDate } from '../services.js';
import { PRIORITIES } from '../triage.js';
import { askLLM } from './llm.js';
import { findMedicine, findTerm } from './knowledge.js';

const out = (text, actions = [], source = 'records') => ({ text, actions, source });
const open = (p) => ({ label: `Open ${p.name}`, to: `/doctor/patients?id=${p.id}` });
const list = (a, empty = 'None recorded') => (a.length ? a.join(', ') : empty);
const patients = () => db.find('users', (u) => u.role === 'patient');
const mins = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

const SYSTEM = (ctx) => `You are Mr. John, an assistant for doctors and medical staff inside AlarmGaurd AI, a hackathon prototype.
You help with administration, summarising recorded information, explaining general medical terminology and drafting notes for a clinician to complete.
You must not diagnose, prescribe, recommend a treatment or dose, or make a final clinical decision. If asked, say the decision is the clinician's and offer the relevant recorded facts.
Never invent record details. If something is not in the context, say it is not recorded. Answer in at most 180 words.
Record context (identity removed): ${ctx}`;

function facts(p) {
  const of = (c) => db.find(c, (x) => x.patientId === p.id);
  const today = localDate();
  return { history: of('history').sort(byNewest('date')), meds: of('medicines').filter((m) => !m.endDate || m.endDate >= today), reports: of('reports'), emergencies: of('emergencies').sort(byNewest('createdAt')) };
}

function summary(p) {
  const f = facts(p);
  const part = (type) => f.history.filter((h) => h.type === type).map((h) => `${h.title} (${h.date.slice(0, 4)})`);
  return `**${p.name}** (${p.id}), ${ageFrom(p.dob)} years, ${p.gender}, blood group ${p.bloodGroup || 'not recorded'}
- **Allergies:** ${list(p.allergies)}
- **Existing conditions:** ${list(p.conditions)}
- **Previous diseases:** ${list(part('disease'))}
- **Treatments:** ${list(part('treatment'))}
- **Surgeries:** ${list(part('surgery'))}
- **Recent visits:** ${list(part('visit').slice(0, 3))}
- **Current medicines:** ${list(f.meds.map((m) => `${m.name} ${m.dosage}`))}
- **Reports on file:** ${f.reports.length}
- **Emergency records:** ${f.emergencies.length}${f.emergencies[0] ? `, latest ${f.emergencies[0].type} (${f.emergencies[0].status})` : ''}

This lists what is recorded. It is not a clinical assessment.`;
}

function noteDraft(p, user) {
  const f = facts(p);
  const e = f.emergencies.find((x) => x.status !== 'Resolved');
  return `**Draft clinical note** (complete and check before use)

**Patient:** ${p.name}, ${p.id}, ${ageFrom(p.dob)} years, ${p.gender}
**Date:** ${localDate()}
**Author:** ${user.name}

**Subjective:** ${e ? `${e.type}. Patient reported: "${e.description || 'no description'}"` : '[presenting complaint and history]'}
**Background:** Conditions: ${list(p.conditions)}. Allergies: ${list(p.allergies)}. Medicines: ${list(f.meds.map((m) => `${m.name} ${m.dosage}`))}.
**Objective:** [vital signs and examination findings]
**Assessment:** [clinician to complete]
**Plan:** [clinician to complete]`;
}

export async function johnReply(user, text, history, selectedId) {
  const lower = text.toLowerCase();
  // A patient named in the message wins over the one chosen in the dropdown.
  const named = patients().find((p) => lower.includes(p.id.toLowerCase()) || lower.includes(p.name.toLowerCase()))
    || (() => { const m = patients().filter((p) => p.name.split(' ').some((w) => w.length > 3 && new RegExp(`\\b${w.toLowerCase()}\\b`).test(lower))); return m.length === 1 ? m[0] : null; })();
  const patient = named || patients().find((p) => p.id === selectedId) || null;

  const guarded = (fn) => {
    if (!patient) return out('Choose a patient from the list above, or include their name or ID in your message.', [], 'simulated');
    if (!accessReason(user, patient)) return out(`**${patient.name}** has not shared their records with the hospital team, so I can't show them. If this is an emergency, open the patient and use emergency access. It asks for a reason and is logged.`, [open(patient)]);
    audit(user, 'Record summarised by assistant', { patientId: patient.id, target: patient.id });
    return fn();
  };

  if (/(pending|open|active|critical|current|unassigned).{0,20}(emergenc|case|request)|emergenc.*(pending|open|list|now)|show.*emergenc/i.test(text)) {
    let cases = db.find('emergencies', (e) => e.status !== 'Resolved').sort((a, b) => PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority) || a.createdAt.localeCompare(b.createdAt));
    if (/critical/i.test(text)) cases = cases.filter((e) => e.priority === 'CRITICAL');
    if (/pending|unassigned/i.test(text) && cases.some((e) => !e.assignedDoctorId)) cases = cases.filter((e) => !e.assignedDoctorId);
    if (!cases.length) return out('There are no matching emergency cases right now.', [{ label: 'Emergency Management', to: '/doctor/emergencies' }]);
    return out(`${cases.length} case${cases.length > 1 ? 's' : ''}, most urgent first:\n\n${cases.map((e) => `- **${e.priority}** ${e.id}: ${e.patientName}, ${e.type}, ${e.room ? `room ${e.room}` : 'location given'}. ${e.status}, waiting ${mins(e.createdAt)}. ${e.assignedDoctorId ? db.get('users', e.assignedDoctorId).name : 'No doctor assigned'}.`).join('\n')}`,
      cases.slice(0, 3).map((e) => ({ label: `Open ${e.id}`, to: `/doctor/emergencies?case=${e.id}` })));
  }
  if (/(find|show|list|which|who|patients).{0,40}allerg/i.test(text) && !named) {
    const visible = patients().filter((p) => accessReason(user, p));
    const hits = visible.filter((p) => p.allergies.length);
    const hidden = patients().length - visible.length;
    return out(`${hits.length} patients have recorded allergies:\n\n${hits.map((p) => `- **${p.name}** (${p.id}): ${p.allergies.join(', ')}`).join('\n')}${hidden ? `\n\n${hidden} patient${hidden > 1 ? 's have' : ' has'} not shared records and ${hidden > 1 ? 'are' : 'is'} not included.` : ''}`, [{ label: 'Patient Management', to: '/doctor/patients' }]);
  }
  if (/draft|clinical note|soap|write.*note/i.test(text)) return guarded(() => out(noteDraft(patient, user), [open(patient)]));
  if (/diagnos|prescrib|what (treatment|medicine|drug|dose)|which (drug|medicine|treatment)|recommend.*(treat|drug|dose|medic)|should i (give|start|stop)/i.test(text)) {
    return out('I can\'t diagnose, prescribe or make clinical decisions. That judgement is yours. I can bring up the recorded allergies, conditions, medicines and reports to support it.', patient ? [open(patient)] : [], 'simulated');
  }
  if (/summar|medical history|overview|tell me about|record/i.test(text) && !(findTerm(text) && !patient)) return guarded(() => out(summary(patient), [open(patient)]));
  if (patient && /allerg/i.test(text)) return guarded(() => out(`**${patient.name}** allergies: ${list(patient.allergies)}.`, [open(patient)]));
  if (patient && /medic(ine|ation)|taking|drugs/i.test(text)) return guarded(() => { const m = facts(patient).meds; return out(`**${patient.name}** current medicines:\n\n${m.length ? m.map((x) => `- ${x.name}, ${x.dosage}, ${x.times.join(' and ')}`).join('\n') : '- None recorded'}`, [open(patient)]); });
  if (/doctor.*(available|free|duty)|available doctor|who is (free|available)/i.test(text)) {
    const d = db.find('users', (u) => u.role === 'doctor');
    return out(`Care team availability:\n\n${d.map((x) => `- **${x.name}**, ${x.specialization}: ${x.availability}`).join('\n')}`);
  }
  if (/appointment|today|schedule/i.test(text)) {
    const a = db.find('appointments', (x) => x.date === localDate() && ['Requested', 'Confirmed'].includes(x.status)).sort((x, y) => x.time.localeCompare(y.time));
    return out(a.length ? `Today's appointments:\n\n${a.map((x) => `- ${x.time} ${x.patientName} with ${x.doctorName}: ${x.reason} (${x.status})`).join('\n')}` : 'There are no appointments today.');
  }
  if (/how many|statistic|numbers|total/i.test(text)) {
    const p = patients();
    return out(`- Registered patients: ${p.length}\n- Under treatment: ${p.filter((x) => x.careStatus === 'Under Treatment').length}\n- Open emergencies: ${db.find('emergencies', (e) => e.status !== 'Resolved').length}`);
  }
  if (/certificate/i.test(text)) return out('Open the certificate generator, choose a patient, and enter the findings and rest dates. Your name and registration number are filled in from your account.', [{ label: 'Certificate generator', to: '/doctor/certificates' }], 'simulated');
  if (named) return guarded(() => out(summary(patient), [open(patient)]));

  if (aiEnabled()) {
    try {
      let ctx = 'No patient selected.';
      if (patient && accessReason(user, patient)) {
        const f = facts(patient);
        // Name, contact details, address and dates of birth are never sent to the AI service.
        ctx = JSON.stringify({ age: ageFrom(patient.dob), gender: patient.gender, allergies: patient.allergies, conditions: patient.conditions, history: f.history.map((h) => `${h.date.slice(0, 4)} ${h.type}: ${h.title}`), medicines: f.meds.map((m) => `${m.name} ${m.dosage}`) });
      }
      return { text: await askLLM(SYSTEM(ctx), [...history, { role: 'user', content: text }]), actions: [], source: 'ai' };
    } catch (e) { console.error('[john]', e.message); }
  }
  const term = findTerm(text);
  if (term) return out(term[1], [], 'simulated');
  const med = findMedicine(text);
  if (med) return out(`${med[1]}\n\nCheck an approved drug reference for prescribing details.`, [], 'simulated');
  if (/^(hi|hello|hey|good )/i.test(text.trim())) return out(`Hello ${user.name}. I can summarise a record, list open emergencies, or draft a note. What do you need?`, [], 'simulated');
  return out('I can help you with:\n\n- Summarising a patient\'s recorded history\n- Listing pending emergencies, today\'s appointments or available doctors\n- Finding patients with recorded allergies\n- Drafting a clinical note for you to complete\n- Explaining a medical term', [], 'simulated');
}
