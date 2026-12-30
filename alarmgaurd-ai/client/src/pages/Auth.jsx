import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Stethoscope, UserRound } from 'lucide-react';
import { api } from '../lib/api.js';
import { isoDate } from '../lib/format.js';
import { formData, useAction } from '../lib/hooks.js';
import { useApp } from '../context/AppContext.jsx';
import { Button, Field, FormError, Input, Loading, Select, cx } from '../components/ui.jsx';
import { Logo, PulseLine } from '../components/Brand.jsx';

function Frame({ title, sub, children, wide }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(360px,5fr)_7fr]">
      <aside className="hidden flex-col justify-between bg-navy-950 p-10 text-white lg:flex">
        <Link to="/"><Logo light /></Link>
        <div><p className="font-display text-5xl font-black leading-[1.05] tracking-tight">Your Life,<br />Our Priority.</p><PulseLine step={6} dark className="mt-10 h-16" /></div>
        <p className="text-sky-200">Prototype with fictional data. Please do not enter real medical information.</p>
      </aside>
      <main className="flex flex-col items-center justify-center px-4 py-8 sm:px-8">
        <div className={cx('w-full', wide ? 'max-w-2xl' : 'max-w-md')}>
          <Link to="/" className="mb-8 inline-block lg:hidden"><Logo tagline /></Link>
          <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
          {sub && <p className="mt-1.5 text-muted">{sub}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </main>
    </div>
  );
}

function Password({ label = 'Password', name = 'password', hint, ...p }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Field label={label} hint={hint}><Input name={name} type={show ? 'text' : 'password'} required className="pr-12" {...p} /></Field>
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-[29px] p-2 text-muted">{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>
    </div>
  );
}

function RoleTabs({ role, base }) {
  return (
    <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl bg-sky-100 p-1.5">
      {[['patient', base, 'Patient', UserRound], ['doctor', `${base}/doctor`, 'Doctor', Stethoscope]].map(([r, to, l, Icon]) => (
        <Link key={r} to={to} replace aria-current={role === r ? 'page' : undefined} className={cx('flex min-h-11 items-center justify-center gap-2 rounded-lg font-semibold', role === r ? 'bg-navy-900 text-white' : 'text-navy-800 hover:bg-white')}><Icon size={18} aria-hidden />{l}{base === '/login' ? ' Login' : ''}</Link>
      ))}
    </div>
  );
}
const homeOf = (u) => (u.role === 'patient' ? '/patient/dashboard' : '/doctor/dashboard');

export function Login({ portal }) {
  const { user, ready, signIn, config } = useApp();
  const go = useNavigate();
  const from = useLocation().state?.from;
  const [params] = useSearchParams();
  const auto = params.get('auto');
  const tried = useRef(false);
  const form = useRef(null);
  const { run, busy, error } = useAction(async (b, next) => {
    const res = await api.post('/auth/login', { ...b, portal });
    signIn(res);
    const area = res.user.role === 'patient' ? '/patient' : '/doctor';
    const target = next || from;
    go(target?.startsWith(`${area}/`) ? target : homeOf(res.user), { replace: true });
  });
  // Used by the simulation page to open a ready-to-use patient or doctor screen (demo mode only).
  const demo = auto && config.demoLogins.find((d) => d.role === auto);
  useEffect(() => { if (demo && ready && !user && !tried.current) { tried.current = true; run({ email: demo.email, password: demo.password }, params.get('next')); } }, [demo, ready, user]); // eslint-disable-line
  if (!ready || (demo && !error && !user)) return <Loading label="Signing in" />;
  if (user && !busy) return <Navigate to={params.get('next')?.startsWith(homeOf(user).slice(0, 8)) ? params.get('next') : homeOf(user)} replace />;

  const demos = config.demoLogins.filter((d) => (d.role === 'patient') === (portal === 'patient'));
  const fill = (d) => { form.current.email.value = d.email; form.current.password.value = d.password; form.current.requestSubmit(); };
  return (
    <Frame title={portal === 'patient' ? 'Patient login' : 'Doctor and staff login'} sub="Log in to continue.">
      <RoleTabs role={portal} base="/login" />
      <form ref={form} key={portal} className="space-y-4" onSubmit={(e) => run(formData(e))}>
        <Field label="Email"><Input name="email" type="email" required autoComplete="username" /></Field>
        <Password autoComplete="current-password" />
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" busy={busy}>Log in</Button>
      </form>
      <div className="mt-4 flex flex-wrap justify-between gap-2 text-[15px]"><Link className="font-semibold text-sky-600 underline" to="/forgot-password">Forgot password?</Link><Link className="font-semibold text-sky-600 underline" to={portal === 'patient' ? '/register' : '/register/doctor'}>Create an account</Link></div>
      {demos.length > 0 && (
        <div className="mt-8 rounded-xl border border-sky-200 bg-sky-50 p-4">
          <p className="font-semibold">Demo logins for judges</p>
          {demos.map((d) => <div key={d.email} className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-[15px]"><span className="font-semibold">{d.label}:</span> {d.email}<br /><span className="text-muted">Password: {d.password}</span></p><Button size="sm" kind="outline" onClick={() => fill(d)}>Log in as {d.label.toLowerCase()}</Button></div>)}
        </div>
      )}
    </Frame>
  );
}

const PW_HINT = 'At least 8 characters, with a letter and a number.';
export function Register({ portal }) {
  const { user, signIn, toast, config } = useApp();
  const go = useNavigate();
  const [role, setRole] = useState('doctor');
  const { run, busy, error, setError } = useAction(async (b) => {
    const { confirm, ...body } = b;
    if (confirm !== body.password) throw new Error('The two passwords do not match.');
    const res = portal === 'patient'
      ? await api.post('/auth/register/patient', { ...body, shareRecords: body.shareRecords === 'on' })
      : await api.post('/auth/register/staff', { ...body, role });
    signIn(res);
    toast(`Welcome, ${res.user.name}`, { body: `Your ID is ${res.user.id}.` });
    go(portal === 'patient' ? '/patient/profile' : '/doctor/dashboard', { replace: true });
  });
  if (user && !busy) return <Navigate to={homeOf(user)} replace />;
  return (
    <Frame wide title={portal === 'patient' ? 'Create a patient account' : 'Create a doctor or staff account'} sub="Use fictional details in this prototype.">
      <RoleTabs role={portal} base="/register" />
      <form key={portal} onSubmit={(e) => run(formData(e))} onChange={() => error && setError('')} className="grid gap-4 sm:grid-cols-2">
        {portal === 'doctor' && <Field label="I am a"><Select value={role} onChange={(e) => setRole(e.target.value)} options={[['doctor', 'Doctor'], ['staff', 'Nurse or other staff']]} /></Field>}
        <Field label="Full name"><Input name="name" required minLength={2} autoComplete="name" /></Field>
        <Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field>
        <Field label="Phone number"><Input name="phone" type="tel" required autoComplete="tel" pattern="[+0-9][0-9 \-]{7,17}" title="8 to 18 digits, for example +91 00000 12345" /></Field>
        {portal === 'patient' ? (
          <>
            <Field label="Date of birth"><Input name="dob" type="date" required min="1900-01-02" max={isoDate()} /></Field>
            <Field label="Gender"><Select name="gender" required placeholder="Choose one" options={['Female', 'Male', 'Other', 'Prefer not to say']} /></Field>
            <Field label="Blood group"><Select name="bloodGroup" placeholder="I don't know" options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']} /></Field>
          </>
        ) : (
          <>
            <Field label={role === 'doctor' ? 'Specialization' : 'Department'}><Input name="specialization" required /></Field>
            {role === 'doctor' && <Field label="Medical registration number"><Input name="registrationNo" required minLength={4} /></Field>}
            <Field label="Hospital"><Input name="hospital" required defaultValue="AlarmGaurd Demo Hospital" /></Field>
            <Field label="Hospital access code" hint={config.demoStaffCode ? `Demo code: ${config.demoStaffCode}` : 'Ask your hospital administrator.'}><Input name="staffCode" required /></Field>
          </>
        )}
        <Password minLength={8} autoComplete="new-password" hint={PW_HINT} />
        <Password label="Confirm password" name="confirm" autoComplete="new-password" />
        {portal === 'patient' && <label className="flex gap-3 sm:col-span-2"><input type="checkbox" name="shareRecords" defaultChecked className="mt-1 size-5 accent-sky-600" /><span>Let the hospital care team open my medical records. You can change this later in Settings.</span></label>}
        <div className="space-y-4 sm:col-span-2"><FormError>{error}</FormError><Button type="submit" size="lg" className="w-full" busy={busy}>Create account</Button></div>
      </form>
      <p className="mt-5 text-muted">Already registered? <Link className="font-semibold text-sky-600 underline" to={portal === 'patient' ? '/login' : '/login/doctor'}>Log in</Link></p>
    </Frame>
  );
}

export function Forgot() {
  const { toast } = useApp();
  const go = useNavigate();
  const [sent, setSent] = useState(null);
  const ask = useAction(async ({ email }) => setSent({ email, ...(await api.post('/auth/forgot', { email })) }));
  const reset = useAction(async (b) => { await api.post('/auth/reset', { ...b, email: sent.email }); toast('Password changed', { body: 'You can log in now.' }); go('/login'); });
  return (
    <Frame title="Reset your password" sub={sent ? sent.message : 'Enter the email you registered with.'}>
      {!sent ? (
        <form className="space-y-4" onSubmit={(e) => ask.run(formData(e))}><Field label="Email"><Input name="email" type="email" required autoComplete="email" /></Field><FormError>{ask.error}</FormError><Button type="submit" size="lg" className="w-full" busy={ask.busy}>Get reset code</Button></form>
      ) : (
        <form className="space-y-4" onSubmit={(e) => reset.run(formData(e))}>
          {sent.demoCode && <p className="rounded-lg border border-moderate bg-moderate-soft p-3">Simulated email. Your reset code is <strong className="text-lg">{sent.demoCode}</strong></p>}
          <Field label="Reset code"><Input name="code" inputMode="numeric" required autoComplete="one-time-code" /></Field>
          <Password label="New password" minLength={8} autoComplete="new-password" hint={PW_HINT} />
          <FormError>{reset.error}</FormError><Button type="submit" size="lg" className="w-full" busy={reset.busy}>Change password</Button>
        </form>
      )}
      <p className="mt-5"><Link className="font-semibold text-sky-600 underline" to="/login">Back to login</Link></p>
    </Frame>
  );
}
