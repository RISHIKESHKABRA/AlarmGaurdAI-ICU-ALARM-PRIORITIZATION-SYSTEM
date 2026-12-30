import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Siren, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { fmtTime } from '../lib/format.js';
import { useResource } from '../lib/hooks.js';
import { useApp } from '../context/AppContext.jsx';
import { Button, FormError, Loading, btn, cx } from './ui.jsx';

/** Renders the small part of Markdown the assistants use. Builds elements, never raw HTML. */
function Rich({ text }) {
  const inline = (s) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
  const blocks = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(?:[-*]|(\d+)[.)])\s+(.*)/);
    const last = blocks.at(-1);
    if (m) { const type = m[1] ? 'ol' : 'ul'; if (last?.type === type) last.items.push(m[2]); else blocks.push({ type, items: [m[2]] }); }
    else if (line.trim()) blocks.push({ type: 'p', text: line.replace(/^#+\s*/, '') });
  }
  return <div className="space-y-2">{blocks.map((b, i) => (b.type === 'p' ? <p key={i}>{inline(b.text)}</p> : <b.type key={i} className={cx('space-y-1 pl-5', b.type === 'ol' ? 'list-decimal' : 'list-disc')}>{b.items.map((x, j) => <li key={j}>{inline(x)}</li>)}</b.type>))}</div>;
}

const SOURCE = { simulated: 'Prepared reply', records: 'From records', ai: 'AI reply', safety: 'Safety advice' };

export default function Chat({ bot, name, intro, prompts, patientId = null, className, onAction }) {
  const { config } = useApp();
  const saved = useResource(`/chat/${bot}`, ['chat']);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef(null);
  useEffect(() => { if (saved.data) setMessages(saved.data); }, [saved.data]);
  useEffect(() => { const el = end.current; if (el) el.scrollTop = el.scrollHeight; }, [messages, busy]);

  const send = async (value) => {
    const t = value.trim();
    if (!t || busy) return;
    const temp = { id: 'temp', from: 'user', text: t, at: new Date().toISOString() };
    setText(''); setError(''); setBusy(true);
    setMessages((m) => [...m, temp]);
    try {
      const added = await api.post(`/chat/${bot}`, { text: t, patientId });
      setMessages((m) => [...m.filter((x) => x.id !== 'temp'), ...added]);
    } catch (e) { setMessages((m) => m.filter((x) => x.id !== 'temp')); setText(t); setError(e.message); }
    setBusy(false);
  };
  const clear = async () => { try { await api.del(`/chat/${bot}`); setMessages([]); } catch (e) { setError(e.message); } };

  return (
    <div className={cx('flex min-h-0 flex-col', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2 text-sm text-muted">
        <span>{config.aiEnabled ? 'AI replies are on. Check important information.' : 'Simulated replies (no AI key set).'}</span>
        <button type="button" onClick={clear} disabled={!messages.length} className="flex min-h-9 items-center gap-1.5 rounded px-2 font-semibold hover:bg-sky-100 disabled:opacity-50"><Trash2 size={15} aria-hidden />Clear chat</button>
      </div>
      <div ref={end} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite" tabIndex={0} aria-label={`Chat with ${name}`}>
        {saved.loading ? <Loading /> : (
          <>
            <Bubble name={name}><p>{intro}</p></Bubble>
            {messages.map((m) => (m.from === 'user'
              ? <div key={m.id} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-navy-900 px-4 py-2.5 text-white">{m.text}</div>
              : (
                <Bubble key={m.id} name={name} urgent={m.urgent} meta={`${SOURCE[m.source] || ''}, ${fmtTime(m.at)}`}>
                  <Rich text={m.text} />
                  {m.actions?.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{m.actions.map((a) => <Link key={a.to + a.label} to={a.to} onClick={onAction} className={btn(m.urgent ? 'danger' : 'outline', 'sm')}>{m.urgent && <Siren size={16} aria-hidden />}{a.label}</Link>)}</div>}
                </Bubble>
              )))}
            {busy && <Bubble name={name}><span className="inline-flex gap-1.5 py-1.5" aria-label="Typing">{[0, 150, 300].map((d) => <i key={d} className="size-2 animate-bounce rounded-full bg-sky-500" style={{ animationDelay: `${d}ms` }} />)}</span></Bubble>}
          </>
        )}
      </div>
      <div className="border-t border-line p-3">
        <div className="mb-2.5 flex gap-2 overflow-x-auto pb-1">{prompts.map((p) => <button key={p} type="button" disabled={busy} onClick={() => send(p)} className="min-h-9 shrink-0 rounded-full border border-sky-300 bg-sky-50 px-3 text-sm font-medium text-navy-800 hover:bg-sky-100">{p}</button>)}</div>
        <FormError>{error}</FormError>
        <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <input className="input" aria-label={`Message ${name}`} placeholder="Type your message" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" busy={busy} disabled={!text.trim()} icon={Send} aria-label="Send message"><span className="hidden sm:inline">Send</span></Button>
        </form>
      </div>
    </div>
  );
}

const Bubble = ({ name, children, urgent, meta }) => (
  <div className="flex max-w-[94%] gap-2.5">
    <span className={cx('mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-white', urgent ? 'bg-critical' : 'bg-sky-600')} aria-hidden><Bot size={18} /></span>
    <div className="min-w-0"><div className={cx('break-words rounded-2xl rounded-tl-md border px-4 py-2.5', urgent ? 'border-critical/50 bg-critical-soft' : 'border-line bg-white')}>{children}</div><p className="mt-1 text-[13px] text-muted">{name}{meta && `. ${meta}`}</p></div>
  </div>
);
