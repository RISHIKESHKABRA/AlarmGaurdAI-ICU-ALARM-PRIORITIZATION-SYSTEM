import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, session } from './api.js';

// ---- One shared socket per tab -------------------------------------------
let socket = null;
const listeners = new Set();
const tell = (type, data) => listeners.forEach((fn) => fn(type, data));

export function connectSocket() {
  disconnectSocket();
  socket = io({ auth: { token: session.get() } });
  let first = true;
  socket.on('connect', () => { tell('online', true); if (!first) tell('sync', { resources: ['*'] }); first = false; });
  socket.on('disconnect', () => tell('online', false));
  socket.on('sync', (m) => tell('sync', m));
  socket.on('notification', (n) => tell('notification', n));
}
export function disconnectSocket() { socket?.removeAllListeners(); socket?.disconnect(); socket = null; }

export function useSocketEvent(type, fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const l = (t, d) => t === type && ref.current(d);
    listeners.add(l);
    return () => listeners.delete(l);
  }, [type]);
}

/**
 * Loads data and keeps it live. When the server says one of `resources` changed,
 * the data is read again through the normal, permission-checked API.
 */
export function useResource(url, resources = []) {
  const [state, setState] = useState({ url: null, data: null, error: null });
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!url) return;
    const n = ++seq.current;
    try {
      const data = await api.get(url);
      if (n === seq.current) setState({ url, data, error: null });
    } catch (error) {
      if (n === seq.current) setState((s) => ({ url, data: error.status || s.url !== url ? null : s.data, error }));
    }
  }, [url]);
  useEffect(() => { load(); return () => { seq.current++; }; }, [load]);
  useSocketEvent('sync', (m) => { if (m.resources.some((r) => r === '*' || resources.includes(r))) load(); });
  const fresh = state.url === url;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: Boolean(url) && !fresh, reload: load };
}

/** Current time, refreshed every `ms`, for countdowns and "time elapsed". */
export function useNow(ms = 1000) {
  const [now, set] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** Wraps a button or form action with busy and error state. */
export function useAction(fn) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (...args) => {
    setBusy(true); setError('');
    try { return await fn(...args); } catch (e) { setError(e.message); return undefined; } finally { setBusy(false); }
  };
  return { run, busy, error, setError };
}

export const formData = (e) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)); };
