let ctx;
/** Short alert tone made in the browser. Silent if the browser blocks audio before the first click. */
export function beep(times = 1) {
  try {
    ctx ||= new AudioContext();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.28;
      o.frequency.value = i % 2 ? 660 : 880;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t); o.stop(t + 0.24);
    }
  } catch { /* audio not available */ }
}

export const canNotify = () => 'Notification' in window && Notification.permission === 'granted';
export function browserNotify(title, body) {
  if (!canNotify()) return;
  try { new Notification(title, { body, icon: '/logo.svg' }); } catch { /* some mobile browsers only allow this from a service worker */ }
}
