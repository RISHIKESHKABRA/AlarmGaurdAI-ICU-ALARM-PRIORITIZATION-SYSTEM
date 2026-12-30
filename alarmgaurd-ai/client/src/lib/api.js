/**
 * API client. The login token lives in sessionStorage, so each browser tab has its own session:
 * you can be a patient in one tab and a doctor in another. The simulation page uses two named
 * frames, so window.name keeps their sessions apart too.
 */
const KEY = `alarmgaurd-session-${window.name || 'tab'}`;

export const session = {
  get() { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set(token) { try { token ? sessionStorage.setItem(KEY, token) : sessionStorage.removeItem(KEY); } catch { /* storage blocked */ } },
};

export async function request(method, url, body, token = session.get()) {
  const isForm = body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api${url}`, {
      method,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && !isForm && { 'Content-Type': 'application/json' }) },
      body: isForm ? body : body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check that it is running and try again.');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token && token === session.get()) window.dispatchEvent(new Event('session-ended'));
    throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status, data });
  }
  return res;
}
const json = (method) => async (url, body) => (await request(method, url, body)).json();
export const api = { get: json('GET'), post: json('POST'), put: json('PUT'), patch: json('PATCH'), del: json('DELETE') };

/** Opens a protected file in a new tab. */
export async function openFile(url) {
  const tab = window.open('', '_blank'); // opened first so pop-up blockers allow it
  try {
    const blob = await (await request('GET', url)).blob();
    const link = URL.createObjectURL(blob);
    if (tab) tab.location = link; else window.location.assign(link);
    setTimeout(() => URL.revokeObjectURL(link), 60_000);
  } catch (e) { tab?.close(); throw e; }
}
