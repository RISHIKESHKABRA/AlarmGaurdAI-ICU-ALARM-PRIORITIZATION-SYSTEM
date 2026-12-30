import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlarmClock, BadgeCheck, Bot, CalendarCheck, FileHeart, FileText, Filter, Mail, Menu, Phone, RotateCcw, Search, ShieldCheck, Siren, Stethoscope, UserRoundCheck, X } from 'lucide-react';
import { BRAND, STATUSES } from '../lib/brand.js';
import { api } from '../lib/api.js';
import { formData, useAction } from '../lib/hooks.js';
import { useApp } from '../context/AppContext.jsx';
import { Button, Field, FormError, Input, PriorityTag, Textarea, btn, cx } from '../components/ui.jsx';
import { FloorPlan, Logo, PulseLine } from '../components/Brand.jsx';

const LINKS = [['about', 'About'], ['patients', 'For patients'], ['doctors', 'For doctors'], ['response', 'Emergency response'], ['contact', 'Contact']];

export default function Landing() {
  const { user, config } = useApp();
  const [menu, setMenu] = useState(false);
  const home = user ? (user.role === 'patient' ? '/patient/dashboard' : '/doctor/dashboard') : '/login';
  return (
    <div className="bg-white">
      <header className="sticky top-0 z-30 bg-navy-950 text-white">
        <div className="mx-auto flex h-[70px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/"><Logo light /></Link>
          <nav aria-label="Page sections" className="hidden gap-6 text-[15px] font-medium lg:flex">{LINKS.map(([id, l]) => <a key={id} href={`#${id}`} className="py-2 text-sky-100 hover:text-white">{l}</a>)}</nav>
          <div className="flex items-center gap-2"><Link to={home} className={btn('light', 'sm')}>{user ? 'My dashboard' : 'Log in'}</Link><button type="button" className="p-2 lg:hidden" aria-expanded={menu} aria-label="Menu" onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button></div>
        </div>
        {menu && <nav className="border-t border-navy-700 px-4 py-2 lg:hidden">{LINKS.map(([id, l]) => <a key={id} href={`#${id}`} onClick={() => setMenu(false)} className="block py-3 font-medium">{l}</a>)}</nav>}
      </header>

      <main>
        <section className="overflow-hidden bg-navy-950 text-white">
          <div className="mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-6 lg:pt-16">
            <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[1.15fr_1fr]">
              <div>
                <h1 className="text-[44px] font-black leading-[1.02] tracking-tight text-white sm:text-6xl lg:text-7xl">{BRAND.name}</h1>
                <p className="mt-3 font-display text-2xl font-semibold text-sky-300 sm:text-3xl">{BRAND.tagline}</p>
              </div>
              <div>
                <p className="max-w-lg text-lg leading-relaxed text-sky-100">An intelligent healthcare ecosystem connecting patients and doctors through real-time emergency assistance, medical record management and AI-powered healthcare support.</p>
                <div className="mt-6 flex flex-wrap gap-3"><Link to={user ? home : '/register'} className={btn('sky', 'lg', '!bg-sky-500 !text-navy-950 hover:!bg-sky-300')}>Get Started</Link><a href="#patients" className={btn('ghost', 'lg', 'border border-navy-500 !text-white hover:!bg-navy-800')}>Explore Features</a></div>
              </div>
            </div>
            <HeroDemo />
          </div>
        </section>

        <section id="about" className="mx-auto grid max-w-6xl scroll-mt-20 gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">About {BRAND.name}</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted">In an emergency, minutes go missing while someone finds a phone number, explains the problem twice and searches for old records. {BRAND.name} puts the request, the patient's history and the care team on one screen.</p>
            <p className="mt-4 text-lg leading-relaxed text-muted">Between emergencies it is a daily health companion: medicine reminders, a tidy medical history and a quick way to reach a doctor.</p>
          </div>
          <div className="rounded-3xl bg-sky-100 p-8 sm:p-10">
            <h2 className="text-3xl font-extrabold tracking-tight">Our mission</h2>
            <p className="mt-4 font-display text-[22px] font-medium leading-snug text-navy-800">To make sure no patient waits unseen, and no doctor walks in without knowing who they are about to treat.</p>
            <p className="mt-5 text-muted">Technology should organise the information. Trained people make every medical decision.</p>
          </div>
        </section>

        <section id="patients" className="scroll-mt-20 bg-sky-50 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Patient features</h2>
            <p className="mt-3 max-w-2xl text-lg text-muted">Everything about your care in one place, on your phone or computer.</p>
            <div className="mt-10 grid gap-5 lg:grid-cols-3 lg:grid-rows-2">
              <div className="flex flex-col justify-between rounded-3xl bg-critical p-7 text-white lg:row-span-2">
                <div><Siren size={34} aria-hidden /><h3 className="mt-4 text-2xl font-extrabold text-white">SOS on every page</h3><p className="mt-2 text-[17px] leading-relaxed text-[#ffe3e1]">Choose what is wrong, confirm your room and send. You then see each step the team takes, live.</p></div>
                <span aria-hidden className="mx-auto mt-8 grid size-36 place-items-center rounded-full border-[10px] border-white/25 bg-white font-display text-4xl font-black text-critical">SOS</span>
              </div>
              <Feature icon={AlarmClock} title="Medicine timer">A countdown to the next dose, reminders while the site is open, and a daily record of doses taken or skipped.</Feature>
              <Feature icon={FileHeart} title="Medical history">Diseases, treatments, surgeries, visits and allergies on one timeline, with your reports attached.</Feature>
              <Feature icon={ShieldCheck} title="You control access">Decide whether the hospital team can open your records, and see who did and when.</Feature>
              <Feature icon={CalendarCheck} title="Reach a doctor">See who is available and request an appointment in under a minute.</Feature>
            </div>
          </div>
        </section>

        <section id="doctors" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Doctor features</h2>
          <p className="mt-3 max-w-2xl text-lg text-muted">Less searching, more time with the patient.</p>
          <dl className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {[[Search, 'Find any patient fast', 'Search by name, patient ID or phone. History, medicines, reports and past emergencies open in one view.'],
              [Filter, 'Emergency board', 'Critical cases stay on top. Filter by priority, condition, doctor, status or time received.'],
              [UserRoundCheck, 'Assign the right doctor', 'Compare specialization and availability, set an arrival estimate, and the patient is told at once.'],
              [FileText, 'Medical certificates', 'Fill in the findings and rest dates, preview, then download or print a formatted PDF.'],
              [Activity, 'Overview at a glance', 'Patients under treatment, open cases, available doctors and today\'s appointments.'],
              [BadgeCheck, 'Audit log', 'Every important action on a record or emergency is logged with a name and time.']].map(([Icon, t, d]) => (
                <div key={t} className="flex gap-4 border-t-2 border-navy-900 pt-5"><Icon size={26} className="shrink-0 text-sky-600" aria-hidden /><div><dt className="font-display text-xl font-bold text-navy-900">{t}</dt><dd className="mt-1.5 text-muted">{d}</dd></div></div>
            ))}
          </dl>
        </section>

        <section id="response" className="scroll-mt-20 bg-navy-900 py-20 text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Smart emergency response</h2>
              <p className="mt-4 text-lg leading-relaxed text-sky-100">Simple, visible rules suggest a priority from the emergency type, the reported condition and the patient's history. Staff see why, then confirm or change it.</p>
              <ul className="mt-6 space-y-3">{[['CRITICAL', 'Immediate medical attention required'], ['HIGH', 'Urgent medical attention required'], ['MODERATE', 'Requires timely medical evaluation']].map(([p, d]) => <li key={p} className="flex items-center gap-3"><span className="w-24 shrink-0"><PriorityTag value={p} /></span>{d}</li>)}</ul>
              <p className="mt-6 text-[15px] text-sky-200">The suggestion is a demonstration, not a clinically validated triage tool.</p>
            </div>
            <FloorPlan />
          </div>
        </section>

        <section id="assistants" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">AI healthcare assistants</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <Assistant name="Juli" who="For patients" icon={Bot} q="What does hypertension mean?" a="It means high blood pressure. It often has no symptoms, so it is found by measuring.">Explains medical words, guides you around the site, and tells you to get help when symptoms sound serious.</Assistant>
            <Assistant name="Mr. John" who="For doctors and staff" icon={Stethoscope} q="Show me pending emergency cases." a="3 cases, most urgent first. Critical: Rajesh Kumar, chest pain, room ICU-3.">Summarises records you are allowed to see, lists open cases and drafts notes for you to complete.</Assistant>
          </div>
          <p className="mt-6 text-muted">Neither assistant diagnoses, prescribes or replaces a qualified professional.</p>
        </section>

        <section id="how" className="scroll-mt-20 bg-sky-50 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">How it works</h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-4">
              {[['Create your profile', 'Add your blood group, allergies, conditions and an emergency contact.'], ['Press SOS', 'Say what is happening and where you are. The request reaches the emergency board.'], ['The team responds', 'Staff read your history, confirm the priority and assign a doctor.'], ['Follow every step', 'Watch the status change until the case is resolved.']].map(([t, d], i) => (
                <li key={t}><span className="grid size-11 place-items-center rounded-full bg-navy-900 font-display text-lg font-bold text-white">{i + 1}</span><h3 className="mt-4 text-xl font-bold">{t}</h3><p className="mt-1.5 text-muted">{d}</p></li>
              ))}
            </ol>
          </div>
        </section>

        <section id="why" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Why choose {BRAND.name}?</h2>
          <div className="mt-8 divide-y divide-line border-y border-line">
            {[['One connected system', 'The SOS, the medical record and the doctor on duty are linked, so nobody retypes anything.'], ['People stay in charge', 'Software suggests and organises. Staff confirm priorities, and doctors make clinical decisions.'], ['Privacy built in', 'Role-based access, patient consent, and emergency access that needs a reason and is always logged.'], ['Works on any screen', 'The same features on a ward computer, a tablet or a phone.']].map(([t, d]) => <div key={t} className="grid gap-1 py-5 md:grid-cols-[320px_1fr]"><h3 className="text-xl font-bold">{t}</h3><p className="text-lg text-muted">{d}</p></div>)}
          </div>
        </section>

        <Contact />
      </main>

      <footer className="bg-navy-950 py-10 text-sky-100">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 sm:px-6">
          <Logo light tagline />
          <p className="max-w-xl text-[15px]">Hackathon prototype with fictional people and data. It does not contact real emergency services. {config.demoMode && <Link to="/simulation" className="font-semibold text-white underline">Open the two-screen simulation</Link>}</p>
        </div>
      </footer>
    </div>
  );
}

const Feature = ({ icon: Icon, title, children }) => <div className="card rounded-3xl p-6"><Icon size={28} className="text-sky-600" aria-hidden /><h3 className="mt-3 text-xl font-bold">{title}</h3><p className="mt-1.5 text-muted">{children}</p></div>;
const Assistant = ({ name, who, icon: Icon, q, a, children }) => (
  <div className="rounded-3xl border border-line p-7">
    <div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-full bg-sky-600 text-white"><Icon size={24} aria-hidden /></span><div><h3 className="text-2xl font-extrabold">{name}</h3><p className="text-muted">{who}</p></div></div>
    <p className="mt-4 text-muted">{children}</p>
    <div className="mt-5 space-y-2.5 rounded-2xl bg-sky-50 p-4"><p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-navy-900 px-4 py-2.5 text-white">{q}</p><p className="w-fit max-w-[88%] rounded-2xl rounded-tl-md border border-line bg-white px-4 py-2.5">{a}</p></div>
  </div>
);

/** Interactive preview: press SOS and watch one case travel along the heartbeat line. */
function HeroDemo() {
  const [step, setStep] = useState(-1);
  useEffect(() => {
    if (step < 0 || step >= 6) return undefined;
    const t = setTimeout(() => setStep((s) => s + 1), 1500);
    return () => clearTimeout(t);
  }, [step]);
  const patient = ['Help is being alerted.', 'A nurse is reading your request.', 'Dr. Farah Siddiqui will see you.', 'Your doctor is on the way.', 'Your doctor has reached the ward.', 'Treatment has started.', 'You are in good hands. Case closed.'];
  const doctor = ['New case. Suggested priority: Critical.', 'History opened: asthma, penicillin allergy.', 'Pulmonologist assigned. Estimate: 6 min.', 'Patient has been told.', 'Arrival recorded.', 'Case moved to treatment.', 'Closing note saved.'];
  return (
    <div className="mt-12 rounded-3xl border border-navy-700 bg-navy-900 p-5 sm:p-7">
      <div className="grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
        <div className="min-h-24 md:text-right"><p className="font-semibold text-sky-300">Patient, room 204-B</p><p className="mt-1 font-display text-xl font-semibold" aria-live="polite">{step < 0 ? 'I can\'t catch my breath.' : patient[step]}</p></div>
        <div className="order-first grid place-items-center md:order-none">
          {step < 6 ? <button type="button" onClick={() => step < 0 && setStep(0)} disabled={step >= 0} className={cx('grid size-28 place-items-center rounded-full border-[7px] border-[#f3a19b] bg-critical font-display text-2xl font-black disabled:border-navy-500 disabled:bg-navy-700', step < 0 && 'animate-alert')}>{step < 0 ? 'SOS' : 'Sent'}</button>
            : <button type="button" onClick={() => setStep(-1)} className="grid size-28 place-items-center rounded-full border-[7px] border-[#8fd3a8] bg-ok font-semibold"><span className="text-center"><RotateCcw className="mx-auto mb-1" size={22} aria-hidden />Replay</span></button>}
        </div>
        <div className="min-h-24"><p className="font-semibold text-sky-300">Doctor's emergency board</p><p className="mt-1 font-display text-xl font-semibold">{step < 0 ? 'No new cases.' : doctor[step]}</p></div>
      </div>
      <PulseLine step={step} dark className="mt-4 h-16 sm:h-20" />
      <p className="mt-3 text-center text-sky-200">{step < 0 ? 'Press SOS to preview how a request moves. Sample data only.' : <>Status: <strong className="text-white">{STATUSES[step]}</strong></>}</p>
    </div>
  );
}

function Contact() {
  const [sent, setSent] = useState(false);
  const { run, busy, error } = useAction(async (b) => { await api.post('/contact', b); setSent(true); });
  return (
    <section id="contact" className="scroll-mt-20 bg-sky-100 py-20">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Contact us</h2>
          <p className="mt-3 max-w-md text-lg text-muted">Questions about the project, or want to see a demonstration? Send a message.</p>
          <p className="mt-6 flex items-center gap-3"><Mail className="text-sky-600" aria-hidden />{BRAND.email}</p>
          <p className="mt-3 flex items-center gap-3"><Phone className="text-sky-600" aria-hidden />{BRAND.hospitalEmergency} (sample number)</p>
        </div>
        <div className="card p-6">
          {sent ? <div className="py-10 text-center"><BadgeCheck size={40} className="mx-auto text-ok" aria-hidden /><p className="mt-3 text-xl font-bold">Message sent</p><p className="mt-1 text-muted">Thank you for writing to us.</p></div> : (
            <form className="space-y-4" onSubmit={(e) => run(formData(e))}>
              <Field label="Your name"><Input name="name" required autoComplete="name" /></Field>
              <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
              <Field label="Message"><Textarea name="message" required minLength={10} rows={4} /></Field>
              <FormError>{error}</FormError>
              <Button type="submit" busy={busy}>Send message</Button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
