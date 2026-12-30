import { useState } from 'react';
import { LocateFixed, Siren } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { formData, useAction, useResource } from '../lib/hooks.js';
import { useApp } from '../context/AppContext.jsx';
import { Button, Field, FormError, Input, Modal, Select, Textarea, cx } from './ui.jsx';

export default function SosModal({ open, onClose }) {
  return <Modal open={open} onClose={onClose} title="Send an emergency request"><SosForm onDone={onClose} /></Modal>;
}

function SosForm({ onDone }) {
  const { user, toast } = useApp();
  const go = useNavigate();
  const { data: options } = useResource('/emergency-options');
  const [type, setType] = useState('');
  const [coords, setCoords] = useState(null);
  const [locating, setLocating] = useState('');
  const { run, busy, error, setError } = useAction(async (body) => {
    const e = await api.post('/emergencies', body);
    toast('Emergency request sent', { type: 'emergency', body: `${e.id} is on the care team dashboard. This is a simulated alert.` });
    onDone();
    go('/patient/emergency');
  });

  const locate = () => {
    if (!navigator.geolocation) { setLocating('This browser cannot share a location. Type it instead.'); return; }
    setLocating('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (p) => { setCoords({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }); setLocating(`Location added, accurate to about ${Math.round(p.coords.accuracy)} m.`); },
      () => setLocating('Location is not available. Type your room or place instead.'), { enableHighAccuracy: true, timeout: 10000 });
  };
  const submit = (e) => {
    const f = formData(e);
    if (!type) { setError('Choose the type of emergency.'); return; }
    run({ type, condition: f.condition, description: f.description, room: f.room, location: f.location, coords });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <p className="rounded-lg border border-moderate bg-moderate-soft px-3 py-2.5 text-[15px]"><strong>Simulated alert.</strong> This prototype does not contact real emergency services. In a real emergency in India, call <a className="font-bold underline" href="tel:112">112</a> or <a className="font-bold underline" href="tel:108">108</a>.</p>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-navy-900">What is happening?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(options?.types || []).map((t) => (
            <label key={t} className={cx('flex min-h-12 cursor-pointer items-center rounded-lg border-2 px-3 py-2 text-[15px] font-medium leading-tight has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-sky-500', type === t ? 'border-critical bg-critical-soft text-[#8f1812]' : 'border-line hover:border-navy-500')}>
              <input type="radio" name="type" value={t} className="sr-only" checked={type === t} onChange={() => { setType(t); setError(''); }} />{t}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="How are you right now?"><Select name="condition" required placeholder="Choose one" options={options?.conditions || []} /></Field>
      <Field label="Describe the symptoms or situation" hint="Optional, but it helps the team prepare."><Textarea name="description" maxLength={1000} placeholder="When did it start? What do you feel?" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Room number"><Input name="room" defaultValue={user.room} maxLength={40} placeholder="For example 204-B" /></Field>
        <Field label="Or current location"><Input name="location" maxLength={200} placeholder="For example main lobby" /></Field>
      </div>
      <div className="flex flex-wrap items-center gap-3"><Button kind="outline" size="sm" icon={LocateFixed} onClick={locate}>Use my location</Button><span className="text-sm text-muted" role="status">{locating}</span></div>
      <FormError>{error}</FormError>
      <Button type="submit" kind="danger" size="lg" className="w-full" busy={busy} icon={Siren}>Send emergency request</Button>
    </form>
  );
}
