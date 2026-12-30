import { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Inbox, LoaderCircle, Search, X } from 'lucide-react';
import { PRIORITY } from '../lib/brand.js';

export const cx = (...a) => a.filter(Boolean).join(' ');

const KIND = {
  primary: 'bg-navy-900 text-white hover:bg-navy-700',
  sky: 'bg-sky-600 text-white hover:bg-navy-800',
  outline: 'border border-[#a9bdd3] bg-white text-navy-900 hover:border-navy-700 hover:bg-sky-50',
  ghost: 'text-navy-700 hover:bg-sky-100',
  danger: 'bg-critical text-white hover:bg-[#a81c14]',
  light: 'bg-white text-navy-900 hover:bg-sky-100',
};
export const btn = (kind = 'primary', size = 'md', extra = '') => cx(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:opacity-55',
  size === 'sm' ? 'min-h-9 px-3 py-1.5 text-sm' : size === 'lg' ? 'min-h-12 px-6 py-3 text-base' : 'min-h-11 px-4 py-2 text-[15px]', KIND[kind], extra);

export function Button({ kind, size, className, busy, icon: Icon, children, type = 'button', disabled, ...rest }) {
  return (
    <button type={type} className={btn(kind, size, className)} disabled={disabled || busy} {...rest}>
      {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : Icon && <Icon size={size === 'sm' ? 16 : 18} aria-hidden />}
      {children}
    </button>
  );
}

export function Card({ title, action, children, className, bodyClass = 'p-5' }) {
  return (
    <section className={cx('card min-w-0', className)}>
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
          <h2 className="text-[17px] font-bold">{title}</h2>{action}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">{title}</h1>{sub && <p className="mt-1 max-w-2xl text-muted">{sub}</p>}</div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-sm font-semibold text-navy-900">{label}</span>{children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}
export const Input = ({ className, ...p }) => <input className={cx('input', className)} {...p} />;
export const Textarea = ({ className, ...p }) => <textarea rows={3} className={cx('input', className)} {...p} />;
export function Select({ options, placeholder, className, ...p }) {
  return (
    <select className={cx('input', className)} {...p}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}
    </select>
  );
}
export function Toggle({ label, hint, checked, onChange, disabled }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span><span className="block font-semibold">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="relative mt-0.5 h-7 w-12 shrink-0 rounded-full bg-[#9fb2c8] transition-colors after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-ok peer-checked:after:translate-x-5 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-500" />
    </label>
  );
}

export const FormError = ({ children }) => (children ? (
  <p role="alert" className="flex items-start gap-2 rounded-lg border border-critical/40 bg-critical-soft px-3 py-2.5 text-[15px] text-[#8f1812]"><AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />{children}</p>
) : null);

export const Loading = ({ label = 'Loading' }) => (
  <div className="flex items-center justify-center gap-3 py-16 text-muted" role="status"><LoaderCircle className="animate-spin text-sky-500" aria-hidden />{label}…</div>
);
export const Empty = ({ icon: Icon = Inbox, title, children }) => (
  <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center"><Icon size={30} className="mb-1 text-sky-500" aria-hidden /><p className="font-semibold">{title}</p>{children && <div className="max-w-sm text-sm text-muted">{children}</div>}</div>
);
export function Async({ res, children }) {
  if (res.data) return children(res.data);
  if (res.error) return <div className="card p-6 text-center"><p className="mb-3">{res.error.message}</p><Button kind="outline" onClick={res.reload}>Try again</Button></div>;
  return <Loading />;
}

const TONES = { sky: 'bg-sky-100 text-navy-800', ok: 'bg-ok-soft text-[#0f5f2d]', warn: 'bg-high-soft text-[#8a3f00]', bad: 'bg-critical-soft text-[#9b1a13]', grey: 'bg-[#e8eef5] text-[#3d4e66]' };
export const Tag = ({ tone = 'sky', children }) => <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] font-semibold', TONES[tone])}>{children}</span>;
export const PriorityTag = ({ value, unconfirmed }) => (
  <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] font-bold', PRIORITY[value].chip)}>
    {value === 'CRITICAL' && <AlertTriangle size={14} aria-hidden />}{PRIORITY[value].label}{unconfirmed && <span className="font-medium">(suggested)</span>}
  </span>
);
export const StatusTag = ({ value }) => <Tag tone={value === 'Resolved' ? 'ok' : value === 'Request Received' ? 'bad' : 'sky'}>{value}</Tag>;
export const AvailTag = ({ value }) => <Tag tone={value === 'Available' ? 'ok' : value === 'Busy' ? 'warn' : 'grey'}>{value}</Tag>;

export function Modal({ open, onClose, title, children, wide }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} className={cx('w-[calc(100%-1.5rem)] rounded-2xl bg-white p-0 text-ink', wide ? 'max-w-3xl' : 'max-w-xl')}>
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
            <h2 id={id} className="text-lg font-bold">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-muted hover:bg-sky-100"><X size={20} /></button>
          </header>
          <div className="overflow-y-auto p-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function Confirm({ open, title, children, confirmLabel, onConfirm, onClose, busy }) {
  return <Modal open={open} onClose={onClose} title={title}><div className="mb-5 text-muted">{children}</div><div className="flex justify-end gap-2"><Button kind="outline" onClick={onClose}>Cancel</Button><Button kind="danger" busy={busy} onClick={onConfirm}>{confirmLabel}</Button></div></Modal>;
}

export function Tabs({ tabs, value, onChange }) {
  const move = (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    const i = (tabs.findIndex((t) => t.id === value) + d + tabs.length) % tabs.length;
    onChange(tabs[i].id);
    e.currentTarget.children[i].focus();
  };
  return (
    <div role="tablist" onKeyDown={move} className="flex overflow-x-auto border-b border-line px-2">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} tabIndex={value === t.id ? 0 : -1} onClick={() => onChange(t.id)}
          className={cx('whitespace-nowrap border-b-[3px] px-3.5 py-3 text-[15px] font-semibold -outline-offset-2', value === t.id ? 'border-sky-500 text-navy-900' : 'border-transparent text-muted hover:text-navy-900')}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 text-sm font-medium text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Label and value pairs. */
export const Facts = ({ items, cols = 'sm:grid-cols-2' }) => (
  <dl className={cx('grid gap-x-8 gap-y-4', cols)}>
    {items.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-sm text-muted">{k}</dt><dd className="mt-0.5 break-words font-medium">{v || v === 0 ? v : <span className="text-muted">Not recorded</span>}</dd></div>)}
  </dl>
);
export const Chips = ({ items, tone, empty = 'None recorded' }) => (items?.length ? <div className="flex flex-wrap gap-1.5">{items.map((x) => <Tag key={x} tone={tone}>{x}</Tag>)}</div> : <span className="text-muted">{empty}</span>);

/** Searchable patient dropdown: matches name, patient ID and contact number. */
export function PatientSelect({ patients, value, onChange, label = 'Select a patient' }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const id = useId();
  const box = useRef(null);
  const selected = patients.find((p) => p.id === value);
  const digits = (s) => s.replace(/\D/g, '');
  const hits = patients.filter((p) => !q || `${p.name} ${p.id}`.toLowerCase().includes(q.toLowerCase().trim()) || (/^[+\d\s-]{3,}$/.test(q) && digits(p.phone).includes(digits(q))));
  useEffect(() => {
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  const pick = (p) => { onChange(p.id); setOpen(false); setQ(''); };
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, hits.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    if (e.key === 'Enter' && open) { e.preventDefault(); if (hits[active]) pick(hits[active]); }
    if (e.key === 'Escape') setOpen(false);
  };
  return (
    <div ref={box} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-navy-900">{label}</label>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden />
        <input id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-activedescendant={open && hits[active] ? `${id}-${hits[active].id}` : undefined} autoComplete="off"
          className="input pl-10" placeholder="Search by name, patient ID or phone" value={open ? q : selected ? `${selected.name} (${selected.id})` : ''}
          onFocus={() => { setOpen(true); setQ(''); setActive(0); }} onClick={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); }} onKeyDown={key} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) setTimeout(() => setOpen(false), 120); }} />
      </div>
      {open && (
        <ul id={`${id}-list`} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-xl shadow-navy-950/15">
          {hits.length ? hits.map((p, i) => (
            <li key={p.id} id={`${id}-${p.id}`} role="option" aria-selected={p.id === value} onPointerDown={(e) => { e.preventDefault(); pick(p); }} onPointerMove={() => setActive(i)}
              className={cx('flex items-center justify-between gap-3 rounded-lg px-3 py-2', i === active && 'bg-sky-100')}>
              <span className="min-w-0"><span className="block truncate font-semibold">{p.name}</span><span className="block text-sm text-muted">{p.id}, {p.phone}</span></span>
              {p.openEmergency ? <PriorityTag value={p.openEmergency.priority} /> : p.restricted ? <Tag tone="grey">Restricted</Tag> : null}
            </li>
          )) : <li className="px-3 py-4 text-center text-muted">No patient matches “{q}”.</li>}
        </ul>
      )}
    </div>
  );
}
