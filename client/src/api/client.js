let session = null;
let pendingRefresh;
const listeners = new Set();

export function subscribe(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
export const currentUser = () => session?.user ?? null;

function update(value) {
  session = value;
  listeners.forEach(callback => callback());
}

export function url(path, query = {}) {
  const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '' && v != null));
  return '/api' + path + (params.size ? '?' + params : '');
}

async function send(path, { method = 'GET', body, query, signal, blob = false } = {}, token) {
  const headers = { 'X-Requested-With': 'MunicipalPortal' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(url(path, query), { method, headers, signal, body, credentials: 'same-origin' });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Cannot reach the server. Check your connection.');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const retry = Number(response.headers.get('Retry-After'));
    const message = retry ? 'Too many requests. Try again in ' + Math.ceil(retry / 60) + ' min.'
      : data?.error?.message || 'Request failed (' + response.status + ').';
    throw Object.assign(new Error(message), { status: response.status, code: data?.error?.code });
  }
  if ([202, 204].includes(response.status)) return null;
  return blob ? response.blob() : response.json();
}

// A refresh token is single-use, including across tabs sharing the cookie.
function serialized(action) {
  return navigator.locks ? navigator.locks.request('municipal-session', action) : action();
}
export function restore() {
  pendingRefresh ??= serialized(async () => {
    try {
      update(await send('/auth/refresh', { method: 'POST' }));
    } catch (error) {
      if (error.status !== 401) throw error;
      update(null);
    }
  }).finally(() => { pendingRefresh = undefined; });
  return pendingRefresh;
}

export async function request(path, options) {
  const before = session;
  try {
    return await send(path, options, before?.accessToken);
  } catch (error) {
    if (!before || error.code !== 'SESSION_INVALID') throw error;
    if (session === before) await restore();
    if (session?.sessionId !== before.sessionId) throw error;
    return send(path, options, session.accessToken);
  }
}

export function signIn(mode, body) {
  return serialized(async () => {
    const result = await send('/auth/' + mode, { method: 'POST', body });
    if (result) update(result);
  });
}

export async function signOut(everywhere = false) {
  if (everywhere) await request('/auth/revoke', { method: 'POST' });
  else await serialized(() => send('/auth/logout', { method: 'POST' }));
  update(null);
}
