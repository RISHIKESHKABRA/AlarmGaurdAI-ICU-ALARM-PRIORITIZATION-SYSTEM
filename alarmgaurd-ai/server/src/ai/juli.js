/**
 * Juli - patient assistant.
 * Order matters: safety checks run first and never depend on the AI service.
 */
import { aiEnabled } from '../config.js';
import { db } from '../db.js';
import { openEmergency } from '../access.js';
import { localDate } from '../services.js';
import { askLLM } from './llm.js';
import { findMedicine, findTerm } from './knowledge.js';

const GO = {
  sos: { label: 'Open Emergency Assistance', to: '/patient/emergency?sos=1' }, status: { label: 'See my request', to: '/patient/emergency' },
  contact: { label: 'Contact a doctor', to: '/patient/contact' }, meds: { label: 'My medicines', to: '/patient/medicines' },
  history: { label: 'Medical history', to: '/patient/history' }, profile: { label: 'My profile', to: '/patient/profile' }, settings: { label: 'Settings', to: '/patient/settings' },
};

const SELF_HARM = /suicid|kill myself|end my life|want to die|don'?t want to live|hurt myself|self.?harm/i;
const RED_FLAGS = /chest (pain|tight|pressure)|can'?t breathe|cannot breathe|(trouble|difficulty|hard).{0,12}breath|short(ness)? of breath|unconscious|passed out|collapsed|face.{0,12}droop|slurred speech|(heavy|severe|lot of) bleeding|bleeding (heavily|a lot)|seizure|overdos|poison|throat.{0,12}(swell|clos)|severe allergic|anaphyla|worst headache|coughing (up )?blood|vomiting blood|stroke|heart attack/i;
const EDUCATIONAL = /^(what|explain|define|meaning|tell me about|what's)\b(?!.*\b(i|i'm|my|me|he|she|having)\b)/i;
const DIAGNOSE = /\b(do i have|have i got|diagnos|what('?s| is) wrong with me|is it (cancer|serious)|what disease)\b/i;
const PRESCRIBE = /\b(prescribe|what (medicine|medication|tablet|drug)s? should i|which (medicine|medication|tablet|drug)|how (much|many).{0,40}(take|dose|mg)|can i (take|stop|skip|double)|should i (take|stop|skip|double)|increase my dose)\b/i;

const SYSTEM = (ctx) => `You are Juli, a friendly, professional and empathetic healthcare assistant inside the AlarmGaurd AI patient website, a hackathon prototype.
Rules you must always follow:
- Give general health information only. Never diagnose, never prescribe, never give a personal dose, never tell the patient to start, stop or change a medicine. Refer those questions to their doctor or pharmacist.
- For severe or sudden symptoms, tell the patient to alert staff or call emergency services (112 or 108 in India) immediately.
- The SOS button in this website is a simulation and does not contact real emergency services.
- Answer in at most 120 words, in plain language. Reply in the patient's language.
Website sections: Dashboard, My Profile, Medical History, My Medicines, Emergency Assistance, Contact Doctor, Notifications, Settings.
Context: ${ctx}`;

const out = (text, actions = [], extra = {}) => ({ text, actions, source: 'simulated', ...extra });

export async function juliReply(user, text, history) {
  const first = user.name.split(' ')[0];

  if (SELF_HARM.test(text)) {
    return out(`I'm really glad you told me, ${first}, and I'm concerned about you. You deserve support from a person right now.\n\nPlease tell a nurse, doctor or someone you trust straight away, and stay with them. In India you can call Tele-MANAS on **14416**, free at any hour, or **112** if you are in immediate danger.\n\nAre you safe at this moment, and is anyone with you?`, [], { urgent: true, source: 'safety' });
  }
  if (RED_FLAGS.test(text) && !EDUCATIONAL.test(text.trim())) {
    return out('What you describe can be serious and needs medical help **now**.\n\n- If you are in the hospital, alert the nearest nurse or doctor.\n- If you are elsewhere in India, call **112** or **108** for an ambulance.\n- Do not drive yourself, and try not to stay alone.\n\nYou can also send an SOS here so the care team dashboard shows your request. In this prototype, the SOS is a simulation and does not reach real emergency services.', [GO.sos], { urgent: true, source: 'safety' });
  }

  // Questions about the patient's own data are answered from the database, never by the AI.
  if (/next (medicine|dose|tablet|pill)|when.*(medicine|dose|tablet|pill)|medicines? (today|due)|my medicines/i.test(text)) {
    const today = localDate();
    const active = db.find('medicines', (m) => m.patientId === user.id && m.startDate <= today && (!m.endDate || m.endDate >= today));
    if (!active.length) return out('You have no active medicines on your list. You can add one, with its times, on the My Medicines page.', [GO.meds], { source: 'records' });
    return out(`Here is today's schedule from your list:\n\n${active.map((m) => `- **${m.name}** (${m.dosage}) at ${m.times.join(', ')}`).join('\n')}\n\nThe My Medicines page shows a countdown to your next dose.`, [GO.meds], { source: 'records' });
  }
  const em = openEmergency(user.id);
  if (em && /(my|the) (request|emergency|sos)|status|where.*doctor|doctor.*(coming|arriv|way)/i.test(text)) {
    const d = em.assignedDoctorId && db.get('users', em.assignedDoctorId);
    return out(`Your request **${em.id}** is at: **${em.status}**.${d ? ` ${d.name} (${d.specialization}) is assigned.` : ' A doctor has not been assigned yet.'}\n\nIf you feel worse, tell the nearest staff member immediately.`, [GO.status], { source: 'records' });
  }

  if (DIAGNOSE.test(text)) return out('I can\'t diagnose a condition. Only a qualified doctor can do that after examining you. I can help you book a visit, and it will help to note when the symptoms started, what makes them better or worse, and any medicines you take.', [GO.contact, GO.history]);
  if (PRESCRIBE.test(text)) {
    const m = findMedicine(text);
    return out(`${m ? `General information: ${m[1]}\n\n` : ''}I can't tell you what to take, or how much. Please check with your doctor or pharmacist before you start, stop or change any medicine, and mention your allergies.`, [GO.contact, GO.meds]);
  }

  // Website help
  if (/how.*(emergency|sos)|\bsos\b|emergency (request|button|process|assist)/i.test(text)) return out('To send an emergency request:\n\n1. Press the red **SOS** button. It is on every page.\n2. Choose the type of emergency and how you feel now.\n3. Add your room number or location.\n4. Press **Send emergency request**.\n\nYou can then follow each step, from "Request Received" to "Resolved". This prototype simulates the alert. In a real emergency call 112 or 108.', [GO.sos]);
  if (/(contact|call|talk|speak|see|reach|message|book).*(doctor|appointment)|appointment/i.test(text)) return out('Open **Contact Doctor** to see each doctor\'s specialization and availability. You can request an appointment there by choosing a date, a time and a reason. The doctor then confirms it and you get a notification.', [GO.contact]);
  if (/remind|timer|add.*(medicine|medication|tablet)/i.test(text)) return out('On **My Medicines**, press **Add medicine** and enter the name, dosage, times and dates. You will see a countdown to the next dose, and can mark each one Taken or Skipped. Turn on browser notifications in Settings to be alerted while the site is open.', [GO.meds, GO.settings]);
  if (/upload|report|history|surgery|previous disease/i.test(text)) return out('**Medical History** is where you add past diseases, treatments, surgeries, hospital visits, allergies and notes, and upload reports as PDF, PNG or JPG up to 5 MB. Everything appears in date order.', [GO.history]);
  if (/who (can|has).*(see|view|access|open)|privacy|share|consent/i.test(text)) return out('In **Settings** you decide whether the hospital team can open your records. The same page has a log of who opened them and when. During an open emergency the care team can always see your record.', [GO.settings]);
  if (/profile|blood group|address|phone number|emergency contact/i.test(text)) return out('You can update your personal details, allergies and emergency contact in **My Profile**. A complete profile helps staff in an emergency.', [GO.profile]);
  if (/feature|what can (you|i) do|help|dashboard|navigate|how.*(use|work)/i.test(text)) return out('I can help you with:\n\n- General health questions and medical words\n- General information about common medicines\n- Finding your way around: medicines, history, appointments\n- Sending an emergency request\n\nTry asking "What is hypertension?" or "When is my next medicine?"', [GO.meds, GO.contact]);

  if (aiEnabled()) {
    try {
      const reply = await askLLM(SYSTEM(em ? 'The patient has an open emergency request.' : 'No open emergency request.'), [...history, { role: 'user', content: text }]);
      return { text: reply, actions: [], source: 'ai' };
    } catch (e) { console.error('[juli]', e.message); }
  }

  const med = findMedicine(text);
  if (med) return out(`${med[1]}\n\nThis is general information. Ask your doctor or pharmacist what is right for you.`);
  const term = findTerm(text);
  if (term) return out(`${term[1]}\n\nIf this is about your own health, your doctor can explain what it means for you.`);
  if (/fever|temperature/i.test(text)) return out('A fever is the body\'s usual response to infection. Resting and drinking enough fluids generally help. See a doctor soon if it is very high, lasts more than three days, or comes with a stiff neck, rash, confusion or trouble breathing.', [GO.contact]);
  if (/headache/i.test(text)) return out('Common headache triggers include too little water or sleep, stress and long screen time. See a doctor if headaches are frequent. A sudden, very severe headache, or one with weakness, confusion or fever, needs urgent care.', [GO.contact]);
  if (/cough|cold|sore throat/i.test(text)) return out('Most colds clear up on their own with rest and fluids. See a doctor if a cough lasts more than three weeks, or if you have breathlessness, chest pain or blood in the phlegm.', [GO.contact]);
  if (/sleep|insomnia/i.test(text)) return out('Regular sleep times, less caffeine in the evening and no screens in bed help many people. If poor sleep continues for several weeks, talk to a doctor.', [GO.contact]);
  if (/diet|food|exercise|healthy|water/i.test(text)) return out('A varied diet with vegetables, fruit, whole grains and protein, plus regular activity, supports general health. With a condition such as diabetes, ask your doctor for a plan that suits you.', [GO.contact]);
  if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/i.test(text.trim())) return out(`Hello ${first}. How can I help you today? You can ask about a medical word, your medicines, or how to reach a doctor.`);
  if (/thank/i.test(text)) return out('You\'re welcome. I\'m here whenever you need me.');
  return out('I don\'t have a prepared answer for that. A doctor can help you best with personal questions. I can explain common medical words, give general medicine information, or guide you around the website.', [GO.contact]);
}
