/** Product name and contact details in one place. Rename the product here (and in index.html). */
export const BRAND = {
  name: 'AlarmGaurd AI',
  tagline: 'Your Life, Our Priority.',
  hospital: 'AlarmGaurd Demo Hospital',
  email: 'hello@alarmgaurd.demo',
  hospitalEmergency: '+91 00000 00911',
  emergencyDoctor: { name: 'Dr. Meera Krishnan', role: 'Emergency Medicine', phone: '+91 00000 20001' },
};

export const STATUSES = ['Request Received', 'Under Review', 'Doctor Assigned', 'Doctor on the Way', 'Reached Emergency Ward', 'Treatment in Progress', 'Resolved'];
export const PRIORITY = {
  CRITICAL: { label: 'Critical', hint: 'Immediate medical attention required', rank: 3, color: '#d3261c', chip: 'bg-critical text-white', soft: 'border-critical bg-critical-soft' },
  HIGH: { label: 'High', hint: 'Urgent medical attention required', rank: 2, color: '#e8710a', chip: 'bg-high text-navy-950', soft: 'border-high bg-high-soft' },
  MODERATE: { label: 'Moderate', hint: 'Requires timely medical evaluation', rank: 1, color: '#eab308', chip: 'bg-moderate text-navy-950', soft: 'border-moderate bg-moderate-soft' },
};
