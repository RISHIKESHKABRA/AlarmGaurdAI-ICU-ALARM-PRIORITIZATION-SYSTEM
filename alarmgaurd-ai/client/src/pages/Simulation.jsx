import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { request } from '../lib/api.js';
import { Button, Empty, FormError, btn, cx } from '../components/ui.jsx';
import { Logo, PulseLine } from '../components/Brand.jsx';

/**
 * Two real screens, each signed in separately, side by side. The guided steps call the same API
 * as the buttons in the screens, so everything you see is the real workflow with sample data.
 */
const STEPS = [
  ['Patient sends SOS', 'patient', (c) => c('POST', '/emergencies', { type: 'Breathing difficulty', condition: 'Severe distress', description: 'Wheezing badly and finding it hard to speak.', room: '204-B' })],
  ['Nurse confirms priority', 'staff', (c, id) => c('PATCH', `/emergencies/${id}/priority`, { priority: 'CRITICAL' })],
  ['Doctor is assigned', 'doctor', (c, id) => c('POST', `/emergencies/${id}/assign`, { doctorId: 'DR-202', etaMinutes: 5 })],
  ['Doctor on the way', 'doctor', (c, id) => c('PATCH', `/emergencies/${id}/status`, { status: 'Doctor on the Way' })],
  ['Reached emergency ward', 'doctor', (c, id) => c('PATCH', `/emergencies/${id}/status`, { status: 'Reached Emergency Ward' })],
  ['Treatment starts', 'doctor', (c, id) => c('PATCH', `/emergencies/${id}/status`, { status: 'Treatment in Progress' })],
  ['Case resolved', 'doctor', (c, id) => c('PATCH', `/emergencies/${id}/status`, { status: 'Resolved', note: 'Breathing normal after nebulisation. Moved to ward for observation.' })],
];
const ORDER = ['Request Received', 'Under Review', 'Doctor Assigned', 'Doctor on the Way', 'Reached Emergency Ward', 'Treatment in Progress', 'Resolved'];
const URLS = { patient: '/login?auto=patient&next=/patient/emergency', doctor: '/login/doctor?auto=doctor&next=/doctor/emergencies' };

export default function Simulation() {
  const { config } = useApp();
  const [step, setStep] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [side, setSide] = useState('patient');
  const [frame, setFrame] = useState(0);
  const tokens = useRef({});

  const as = async (role, method, url, body) => {
    if (!tokens.current[role]) {
      const d = config.demoLogins.find((x) => x.role === role);
      const r = await (await request('POST', '/auth/login', { email: d.email, password: d.password, portal: role === 'patient' ? 'patient' : 'doctor' }, null)).json();
      tokens.current[role] = r.token;
    }
    return (await request(method, url, body, tokens.current[role])).json();
  };
  const next = async () => {
    setBusy(true); setError('');
    try {
      // Read the live case first, so guided steps and manual clicks can be mixed.
      const mine = await as('patient', 'GET', '/emergencies');
      const open = mine.find((e) => e.status !== 'Resolved');
      const i = open ? ORDER.indexOf(open.status) + 1 : 0;
      const [, role, fn] = STEPS[i];
      await fn((m, u, b) => as(role, m, u, b), open?.id);
      setStep(i);
      if (i === 6) setPlaying(false);
    } catch (e) { setError(e.message); setPlaying(false); }
    setBusy(false);
  };
  const latest = useRef(next); latest.current = next;
  useEffect(() => {
    if (!playing || busy) return undefined;
    const t = setTimeout(() => latest.current(), step === -1 || step === 6 ? 300 : 3500);
    return () => clearTimeout(t);
  }, [playing, busy, step]);
  const reset = async () => {
    setPlaying(false); setBusy(true); setError('');
    try { await as('doctor', 'POST', '/demo/reset', {}); setStep(-1); setFrame((f) => f + 1); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  if (!config.demoLogins.length) return <div className="p-10"><Empty title="Simulation mode is not available">It works only when the server runs with DEMO_MODE=true.</Empty></div>;
  return (
    <div className="flex h-dvh flex-col bg-navy-950 text-white">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3">
        <Link to="/"><Logo light size={32} /></Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" kind="light" icon={playing ? Pause : Play} onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play the full workflow'}</Button>
          <Button size="sm" kind="light" icon={SkipForward} disabled={busy || playing} onClick={next}>Next step</Button>
          <Button size="sm" kind="light" icon={RotateCcw} disabled={busy} onClick={reset}>Reset demo data</Button>
        </div>
      </header>
      <div className="px-4 pb-2">
        <PulseLine step={step} dark className="h-10" />
        <ol className="hidden grid-cols-7 text-center text-sm md:grid">{STEPS.map(([l], i) => <li key={l} className={cx(i === step ? 'font-bold text-white' : 'text-sky-200')}>{l}</li>)}</ol>
        <p className="text-center font-semibold md:hidden" role="status">{step < 0 ? 'Press play, or use the screens yourself' : STEPS[step][0]}</p>
        <FormError>{error}</FormError>
      </div>
      <div className="grid grid-cols-2 gap-2 px-2 pb-2 md:hidden">{['patient', 'doctor'].map((s) => <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)} className={cx('min-h-11 rounded-lg font-semibold', side === s ? 'bg-white text-navy-900' : 'bg-navy-800')}>{s === 'patient' ? 'Patient screen' : 'Doctor screen'}</button>)}</div>
      <div className="grid min-h-0 flex-1 gap-2 px-2 pb-2 md:grid-cols-[2fr_3fr]">
        {['patient', 'doctor'].map((s) => (
          <section key={s} className={cx('min-h-0 flex-col overflow-hidden rounded-xl bg-white', side === s ? 'flex' : 'hidden md:flex')}>
            <div className="flex items-center justify-between bg-sky-100 px-3 py-1 text-navy-900"><strong>{s === 'patient' ? 'Patient: Ananya Sharma' : 'Doctor: Dr. Meera Krishnan'}</strong><a href={URLS[s]} target="_blank" rel="noreferrer" className={btn('ghost', 'sm')}><ExternalLink size={15} aria-hidden />Own tab</a></div>
            <iframe key={frame} name={`ag-${s}`} title={`${s} screen`} src={URLS[s]} allow="geolocation" className="min-h-0 w-full flex-1 border-0" />
          </section>
        ))}
      </div>
    </div>
  );
}
