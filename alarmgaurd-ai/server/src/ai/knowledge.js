/** General, non-personal health information used when no AI key is configured. Not medical advice. */
export const TERMS = {
  'hypertension': 'Hypertension means high blood pressure: the force of blood against the artery walls stays higher than normal over time. It often has no symptoms, so it is found by measuring.',
  'hypotension': 'Hypotension means low blood pressure. It can cause dizziness or fainting, especially on standing up.',
  'tachycardia': 'Tachycardia means a resting heart rate faster than usual, generally above 100 beats a minute in adults.',
  'bradycardia': 'Bradycardia means a resting heart rate slower than usual, generally below 60 beats a minute in adults. It can be normal in fit people.',
  'asthma': 'Asthma is a long-term condition in which the airways become narrow and inflamed at times, causing wheezing, cough or breathlessness.',
  'diabetes': 'Diabetes is a long-term condition in which blood sugar stays too high because the body makes too little insulin or cannot use it well.',
  'hba1c': 'HbA1c is a blood test that reflects average blood sugar over roughly the past two to three months.',
  'ecg': 'An ECG (electrocardiogram) records the electrical activity of the heart using stickers placed on the skin. It is quick and painless.',
  'mri': 'An MRI scan uses strong magnets and radio waves to make detailed pictures of the inside of the body. It does not use X-rays.',
  'ct scan': 'A CT scan takes X-ray images from many angles and combines them into cross-section pictures of the body.',
  'angioplasty': 'Angioplasty is a procedure that opens a narrowed artery using a small balloon, often leaving a tiny mesh tube called a stent.',
  'stent': 'A stent is a small mesh tube placed inside an artery to help keep it open.',
  'migraine': 'Migraine is a type of headache disorder. Attacks often cause throbbing pain, nausea, and sensitivity to light or sound.',
  'anaemia': 'Anaemia means the blood carries less oxygen than normal, often because of low haemoglobin. Tiredness is a common symptom.',
  'inflammation': 'Inflammation is the body\'s response to injury or infection. It can cause redness, warmth, swelling and pain.',
  'benign': 'Benign means not cancerous. A benign growth does not spread to other parts of the body.',
  'malignant': 'Malignant means cancerous: the cells can grow into nearby tissue or spread.',
  'chronic': 'Chronic describes a condition that lasts a long time, usually months or years.',
  'acute': 'Acute describes something that starts suddenly or lasts a short time. It does not necessarily mean severe.',
  'hypothyroidism': 'Hypothyroidism means the thyroid gland makes too little hormone, which can cause tiredness, weight gain and feeling cold.',
  'fracture': 'A fracture is a broken bone. It can be a thin crack or a complete break.',
  'biopsy': 'A biopsy means taking a small sample of tissue so it can be examined under a microscope.',
  'dehydration': 'Dehydration means the body has lost more fluid than it has taken in. Signs include thirst, dark urine and dizziness.',
  'triage': 'Triage means sorting patients by how urgently they need care, so the most serious cases are seen first.',
  'oxygen saturation': 'Oxygen saturation (SpO2) is the percentage of haemoglobin carrying oxygen, usually measured with a clip on the finger.',
  'osteoarthritis': 'Osteoarthritis is wear-related joint disease in which cartilage thins, causing pain and stiffness.',
};
export const TERM_ALIASES = { 'high blood pressure': 'hypertension', 'low blood pressure': 'hypotension', 'anemia': 'anaemia', 'electrocardiogram': 'ecg', 'spo2': 'oxygen saturation', 'broken bone': 'fracture', 'blood sugar': 'diabetes' };

export const MEDICINES = {
  'paracetamol': 'Paracetamol (acetaminophen) is used for pain and fever. Many cold and flu products also contain it, so check labels to avoid taking it twice. Too much can damage the liver.',
  'ibuprofen': 'Ibuprofen is an anti-inflammatory painkiller, usually taken with food. It may not suit people with stomach ulcers, kidney disease, some heart conditions, or late pregnancy.',
  'aspirin': 'Aspirin is used for pain and, in some people, to help prevent clots when a doctor advises it. It is generally not given to children.',
  'metformin': 'Metformin helps control blood sugar in type 2 diabetes. It is commonly taken with meals to reduce stomach upset.',
  'amlodipine': 'Amlodipine relaxes blood vessels and is used for high blood pressure and angina. Ankle swelling is a known side effect.',
  'atorvastatin': 'Atorvastatin is a statin used to lower cholesterol. Tell your doctor about unexplained muscle pain.',
  'clopidogrel': 'Clopidogrel makes blood clots less likely, often after a stent. Do not stop it without asking your doctor.',
  'montelukast': 'Montelukast is used to help prevent asthma symptoms. Tell your doctor about any mood or sleep changes while taking it.',
  'budesonide': 'Budesonide is an inhaled steroid that reduces airway inflammation in asthma. Rinsing the mouth after use helps prevent thrush.',
  'levothyroxine': 'Levothyroxine replaces thyroid hormone. It is usually taken on an empty stomach, at the same time each day.',
  'telmisartan': 'Telmisartan is used for high blood pressure. It should not be used in pregnancy.',
  'propranolol': 'Propranolol is a beta blocker used for blood pressure, some heart conditions and migraine prevention. It may not suit people with asthma and should not be stopped suddenly.',
  'antibiotic': 'Antibiotics treat bacterial infections, not viral ones such as colds. Take them only when prescribed, and tell the team about any allergy.',
  'penicillin': 'Penicillin is an antibiotic for bacterial infections. People with a penicillin allergy must tell every doctor, dentist and pharmacist.',
};

const wordRe = (w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i');
export function findTerm(text) {
  for (const [alias, key] of Object.entries(TERM_ALIASES)) if (wordRe(alias).test(text)) return [key, TERMS[key]];
  const hit = Object.entries(TERMS).find(([k]) => wordRe(k).test(text));
  return hit || null;
}
export const findMedicine = (text) => Object.entries(MEDICINES).find(([k]) => wordRe(k).test(text)) || null;
