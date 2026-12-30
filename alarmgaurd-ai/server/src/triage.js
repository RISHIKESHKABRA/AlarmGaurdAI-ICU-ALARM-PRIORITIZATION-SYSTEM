/**
 * Rule-based priority SUGGESTION for demonstration.
 * NOT a clinically validated triage tool. Staff must confirm or override every case.
 *
 * The rules are deliberately simple and visible: the highest matching level wins,
 * and every matching rule is returned so staff can see why a level was suggested.
 * Negations ("no chest pain") are not understood, so the rules lean towards a higher level.
 */
import { ageFrom } from './services.js';

export const PRIORITIES = ['MODERATE', 'HIGH', 'CRITICAL'];

export const EMERGENCY_TYPES = {
  'Chest pain / cardiac': 'CRITICAL',
  'Breathing difficulty': 'CRITICAL',
  'Stroke symptoms': 'CRITICAL',
  'Severe bleeding': 'CRITICAL',
  'Unconscious / collapse': 'CRITICAL',
  'Severe allergic reaction': 'CRITICAL',
  'Accident / injury': 'HIGH',
  'Severe pain': 'HIGH',
  'Seizure': 'HIGH',
  'High or low blood sugar': 'HIGH',
  'High fever': 'MODERATE',
  'Vomiting / dehydration': 'MODERATE',
  'Other': 'MODERATE',
};

export const CONDITIONS = {
  'Unresponsive': 'CRITICAL',
  'Severe distress': 'HIGH',
  'Uncomfortable': 'MODERATE',
  'Stable': 'MODERATE',
};

const KEYWORDS = [
  ['CRITICAL', /not breathing|can'?t breathe|cannot breathe|unconscious|unresponsive|no pulse|cardiac arrest|chest pain|chest tightness|face droop|slurred speech|heavy bleeding|bleeding heavily|anaphyla|throat (is )?(swelling|closing)|blue lips|suicid|overdose|poison/i],
  ['HIGH', /fracture|broken bone|head injury|seizure|fits|faint|severe pain|burn|blood in|pregnan|confus|short(ness)? of breath|breathless|very high fever/i],
];

const HEART_LUNG = /heart|cardiac|coronary|asthma|copd|angina/i;

export function suggestPriority({ type, condition, description }, patient) {
  const matched = [];
  const add = (level, rule) => matched.push({ level, rule });

  add(EMERGENCY_TYPES[type] || 'MODERATE', `Emergency type: ${type}`);
  if (CONDITIONS[condition] !== 'MODERATE') add(CONDITIONS[condition], `Reported condition: ${condition}`);
  for (const [level, re] of KEYWORDS) {
    const hit = (description || '').match(re);
    if (hit) add(level, `Description mentions "${hit[0].toLowerCase()}"`);
  }

  let level = matched.reduce((m, r) => Math.max(m, PRIORITIES.indexOf(r.level)), 0);

  // Vulnerable patients: a MODERATE case is raised one step to HIGH.
  if (level === 0) {
    const age = ageFrom(patient.dob);
    const why = [];
    if (age !== null && age >= 65) why.push(`age ${age} (65 or over)`);
    if (age !== null && age < 5) why.push(`age ${age} (under 5)`);
    const c = (patient.conditions || []).find((x) => HEART_LUNG.test(x));
    if (c) why.push(`existing condition: ${c}`);
    if (why.length) {
      level = 1;
      add('HIGH', `Raised one level because of ${why.join(' and ')}`);
    }
  }
  return { suggested: PRIORITIES[level], reasons: matched };
}
