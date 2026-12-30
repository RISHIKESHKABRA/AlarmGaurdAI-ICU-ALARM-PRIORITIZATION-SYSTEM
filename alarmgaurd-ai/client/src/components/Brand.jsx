import { STATUSES, BRAND } from '../lib/brand.js';
import { fmtTime } from '../lib/format.js';
import { cx } from './ui.jsx';
import { Check } from 'lucide-react';

export function Logo({ light, tagline = false, size = 38 }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/logo.svg" width={size} height={size} alt="" />
      <span className="leading-tight">
        <span className={cx('block font-display text-[19px] font-extrabold tracking-tight', light ? 'text-white' : 'text-navy-900')}>{BRAND.name}</span>
        {tagline && <span className={cx('block text-[13px]', light ? 'text-sky-200' : 'text-muted')}>{BRAND.tagline}</span>}
      </span>
    </span>
  );
}

// The response line: one heartbeat per stage. It fills as a case moves from SOS to resolved.
const BEAT = 100;
const beat = (i) => { const x = i * BEAT; return `L${x + 30} 40 L${x + 38} 32 L${x + 44} 40 L${x + 49} 8 L${x + 56} 62 L${x + 61} 40 L${x + 70} 34 L${x + 76} 40`; };
const PATH = `M0 40 ${STATUSES.map((_, i) => beat(i)).join(' ')} L700 40`;

export function PulseLine({ step, dark, className }) {
  const done = step < 0 ? 0 : step >= 6 ? 700 : step * BEAT + 78;
  return (
    <svg viewBox="0 0 700 70" className={cx('w-full overflow-visible', className)} aria-hidden preserveAspectRatio="none">
      <path d={PATH} fill="none" stroke={dark ? '#2b4d80' : '#d0deec'} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      <g style={{ clipPath: `inset(-10px ${700 - done}px -10px 0)`, transition: 'clip-path 900ms ease-out' }}>
        <rect width="700" height="70" fill="none" />
        <path d={PATH} fill="none" stroke={step >= 6 ? '#22a559' : dark ? '#5bb8f0' : '#1b8fd6'} strokeWidth="3.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}

/** Live progress of an emergency: heartbeat line on wide screens, vertical list on phones. */
export function StatusTracker({ emergency }) {
  const step = STATUSES.indexOf(emergency.status);
  const at = (s) => [...emergency.timeline].reverse().find((t) => t.status === s);
  return (
    <>
      <div className="hidden md:block">
        <PulseLine step={step} className="h-16" />
        <ol className="mt-1 grid grid-cols-7">
          {STATUSES.map((s, i) => (
            <li key={s} aria-current={i === step ? 'step' : undefined} className="px-1 text-center">
              <span className={cx('block text-[13.5px] leading-snug', i === step ? 'font-bold text-navy-900' : i < step ? 'font-medium text-navy-700' : 'text-muted')}>{s}</span>
              {at(s) && <span className="text-[13px] text-muted">{fmtTime(at(s).at)}</span>}
            </li>
          ))}
        </ol>
      </div>
      <ol className="md:hidden">
        {STATUSES.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined} className="relative flex gap-3 pb-4 last:pb-0">
            {i < 6 && <span className={cx('absolute left-[11px] top-6 h-full w-0.5', i < step ? 'bg-sky-500' : 'bg-line')} aria-hidden />}
            <span className={cx('relative z-10 grid size-6 shrink-0 place-items-center rounded-full', i <= step ? (step === 6 ? 'bg-ok text-white' : 'bg-sky-600 text-white') : 'border-2 border-line bg-white')}>{i <= step && <Check size={14} aria-hidden />}</span>
            <span className={cx(i === step ? 'font-bold' : i < step ? '' : 'text-muted')}>{s}{at(s) && <span className="ml-2 text-sm font-normal text-muted">{fmtTime(at(s).at)}</span>}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** Hospital floor plan: the route from the emergency desk to the room that raised the alarm. */
export function FloorPlan() {
  const room = (x, y, w, h, label, hot) => (
    <g key={label}><rect x={x} y={y} width={w} height={h} rx="4" fill={hot ? '#5b1a22' : '#123262'} stroke={hot ? '#ff7b72' : '#2f5a96'} strokeWidth={hot ? 2.5 : 1.5} /><text x={x + 12} y={y + 24} fill={hot ? '#ffd9d6' : '#a9cdea'} fontSize="14" fontWeight="600">{label}</text></g>
  );
  return (
    <svg viewBox="0 0 520 380" className="w-full" role="img" aria-label="Hospital floor plan showing a doctor's route from the emergency ward to room 204-B" fontFamily="inherit">
      <rect x="4" y="4" width="512" height="372" rx="10" fill="#0b2347" stroke="#2f5a96" strokeWidth="2" />
      {room(20, 20, 110, 120, '201-A')}{room(142, 20, 110, 120, '202-A')}{room(264, 20, 110, 120, '203-B')}{room(386, 20, 114, 120, '204-B', true)}
      {room(20, 240, 170, 120, 'Emergency ward')}{room(202, 240, 140, 120, 'Nurse station')}{room(354, 240, 146, 120, 'ICU')}
      <path d="M165 285 V190 H443 V100" fill="none" stroke="#5bb8f0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 11" />
      <g transform="translate(158 318)"><circle r="19" fill="#1b8fd6" /><path d="M-8 0h16M0 -8v16" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" /></g>
      <g transform="translate(443 88)"><circle r="17" fill="#d3261c" /><circle r="17" fill="none" stroke="#ff7b72" strokeWidth="2"><animate attributeName="r" values="17;34" dur="1.8s" repeatCount="indefinite" /><animate attributeName="opacity" values="1;0" dur="1.8s" repeatCount="indefinite" /></circle><text textAnchor="middle" y="4.5" fill="#fff" fontSize="12" fontWeight="800">SOS</text></g>
    </svg>
  );
}
