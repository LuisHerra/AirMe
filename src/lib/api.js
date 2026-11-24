// Cliente de la API de airMe (contrato: KokoPortfolio/docs/airme-api.md).
const BASE = '/api/airme';
const TOKEN_KEY = 'airme.deviceToken';

export const session = {
  get token() {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(token) {
    try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch {}
  },
};

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function call(method, path, body) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (session.token) headers.Authorization = `Bearer ${session.token}`;

  const res = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) session.set(null);
    throw new ApiError(res.status, data.error?.code || 'http_error', data.error?.message || `Error ${res.status}`);
  }
  return data;
}

export const deviceKind = () =>
  matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820 ? 'mobile' : 'desktop';

export function guessLabel() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  if (/Mac/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Dispositivo';
}

export const api = {
  async createChannel() {
    const r = await call('POST', '/channels', { label: guessLabel(), kind: deviceKind() });
    session.set(r.deviceToken);
    return r;
  },
  async pair(code) {
    const r = await call('POST', '/channels/pair', { code, label: guessLabel(), kind: deviceKind() });
    session.set(r.deviceToken);
    return r;
  },
  /** Entra con Koko Account: canal personal permanente (y fusiona el de invitado, si lo hay). */
  async link(accessToken) {
    const res = await fetch(`${BASE}/account/link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ label: guessLabel(), kind: deviceKind(), mergeToken: session.token || undefined }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data.error?.code || 'http_error', data.error?.message || `Error ${res.status}`);
    session.set(data.deviceToken);
    return data;
  },
  me: () => call('GET', '/channels/me'),
  newPairCode: () => call('POST', '/channels/me'),
  async leave(scope) {
    await call('DELETE', `/channels/me${scope === 'channel' ? '?scope=channel' : ''}`);
    session.set(null);
  },

  // `channel`: null = canal propio; id = grupo.
  list: (channel) => call('GET', `/items${channel ? `?channel=${channel}` : ''}`),
  open: (id) => call('GET', `/items/${id}`),
  remove: (id) => call('DELETE', `/items/${id}`),
  sendText: (text, opts) => call('POST', '/items', { kind: 'text', text, ...opts }),

  groups: {
    create: (name) => call('POST', '/groups', { name }),
    get: (id) => call('GET', `/groups/${id}`),
    leave: (id) => call('DELETE', `/groups/${id}`),
    rotateInvite: (id) => call('POST', `/groups/${id}/invite`),
    revokeInvite: (id) => call('DELETE', `/groups/${id}/invite`),
    preview: (token) => call('GET', `/groups/join?token=${encodeURIComponent(token)}`),
    join: (token) => call('POST', '/groups/join', { token }),
  },

  /** Declara → sube directo a Storage → confirma. onProgress(0..1). */
  async sendFile(file, opts, onProgress) {
    const kind = file.type === 'application/pdf' ? 'pdf' : 'image';
    const { item, upload } = await call('POST', '/items', {
      kind, filename: file.name || (kind === 'pdf' ? 'documento.pdf' : 'imagen'), mime: file.type, size: file.size, ...opts,
    });
    await putWithProgress(upload.signedUrl, file, upload.headers, onProgress);
    const { item: ready } = await call('POST', `/items/${item.id}/commit`);
    return ready;
  },
};

function putWithProgress(url, file, headers, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    Object.entries(headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status, 'upload_failed', 'La subida falló')));
    xhr.onerror = () => reject(new ApiError(0, 'network', 'Sin conexión'));
    xhr.send(file);
  });
}
