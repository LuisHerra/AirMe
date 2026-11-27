// Google Drive del propio usuario, desde el navegador (Google Identity Services + Picker).
// Permiso `drive.file`: airMe solo ve los archivos que el usuario elige en el selector o que crea airMe.
// No pide auditoría de Google y el servidor de airMe nunca recibe ni guarda tokens de Drive.
//
// Configuración (variables públicas de Vite; sin ellas, Drive simplemente no aparece):
//   VITE_GOOGLE_CLIENT_ID  ID de cliente OAuth «Aplicación web» con origen https://kokoworks.es
//   VITE_GOOGLE_API_KEY    clave de API restringida a kokoworks.es (la pide el selector de archivos)
//   VITE_GOOGLE_APP_ID     número del proyecto de Google Cloud (para que el selector dé acceso al archivo)

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const API_KEY = import.meta.env.VITE_GOOGLE_API_KEY;
const APP_ID = import.meta.env.VITE_GOOGLE_APP_ID;
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const CARPETA = 'airMe';
const KEY = { token: 'airme.drive.token', granted: 'airme.drive.granted', folder: 'airme.drive.folder' };

export const driveDisponible = Boolean(CLIENT_ID);
export const pickerDisponible = Boolean(CLIENT_ID && API_KEY);

const ss = {
  get: (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const ls = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};

const scripts = {};
function cargar(src) {
  return (scripts[src] ||= new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = src; s.async = true; s.onload = ok; s.onerror = () => { delete scripts[src]; mal(new Error('No se pudo cargar Google')); };
    document.head.appendChild(s);
  }));
}

export const conectado = () => ls.get(KEY.granted) === '1';

/** Token de acceso (1 h). La primera vez abre la ventana de permiso de Google; luego es silencioso. */
export async function token({ interactivo = true } = {}) {
  const t = ss.get(KEY.token);
  if (t && t.exp > Date.now() + 60_000) return t.value;
  if (!interactivo) return null;
  await cargar('https://accounts.google.com/gsi/client');
  return new Promise((ok, mal) => {
    const cliente = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) { mal(new Error(r.error === 'access_denied' ? 'Has cancelado el permiso de Drive' : 'Google no ha dado acceso a Drive')); return; }
        ss.set(KEY.token, { value: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 });
        ls.set(KEY.granted, '1');
        ok(r.access_token);
      },
      error_callback: (e) => mal(new Error(e?.type === 'popup_closed' ? 'Has cerrado la ventana de Google' : 'No se pudo abrir Google')),
    });
    cliente.requestAccessToken({ prompt: conectado() ? '' : 'consent' });
  });
}

export function desconectar() {
  const t = ss.get(KEY.token);
  if (t?.value && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(t.value, () => {});
  ss.set(KEY.token, null); ls.set(KEY.granted, null); ls.set(KEY.folder, null);
}

async function g(path, opts = {}, tk) {
  const res = await fetch(`https://www.googleapis.com${path}`, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${tk}` } });
  if (res.status === 401) { ss.set(KEY.token, null); throw new Error('El permiso de Drive ha caducado. Vuelve a intentarlo.'); }
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e.error?.message || `Drive respondió ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

/** Carpeta «airMe» del usuario (la crea airMe, así que `drive.file` la ve). */
async function carpeta(tk) {
  const guardada = ls.get(KEY.folder);
  if (guardada) {
    const f = await g(`/drive/v3/files/${guardada}?fields=id,trashed`, {}, tk).catch(() => null);
    if (f && !f.trashed) return f.id;
  }
  const q = encodeURIComponent(`name = '${CARPETA}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const { files } = await g(`/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`, {}, tk);
  const id = files?.[0]?.id || (await g('/drive/v3/files?fields=id', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: CARPETA, mimeType: 'application/vnd.google-apps.folder' }),
  }, tk)).id;
  ls.set(KEY.folder, id);
  return id;
}

/**
 * Sube un archivo a «airMe» en el Drive del usuario. Subida reanudable: sirve para archivos grandes.
 * onProgress(0..1). → { id, name, webViewLink, size }
 */
export async function subir(blob, nombre, onProgress) {
  const tk = await token();
  const padre = await carpeta(tk);
  const inicio = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink,size', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': blob.type || 'application/octet-stream', 'X-Upload-Content-Length': String(blob.size),
    },
    body: JSON.stringify({ name: nombre, parents: [padre], description: 'Guardado desde airMe' }),
  });
  if (!inicio.ok) throw new Error('Drive no ha aceptado la subida');
  const url = inicio.headers.get('Location');
  return new Promise((ok, mal) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? ok(JSON.parse(xhr.responseText)) : mal(new Error('La subida a Drive falló')));
    xhr.onerror = () => mal(new Error('Sin conexión con Drive'));
    xhr.send(blob);
  });
}

/** Datos de un archivo elegido o subido por airMe. */
export async function info(id) {
  return g(`/drive/v3/files/${id}?fields=id,name,mimeType,size,webViewLink`, {}, await token());
}

/** Hace que cualquiera con el enlace pueda verlo (solo para mandarlo a un grupo). */
export async function enlacePublico(id) {
  const tk = await token();
  await g(`/drive/v3/files/${id}/permissions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  }, tk);
}

/** Selector de Google Drive. → [{ id, name, mimeType, sizeBytes }] (vacío si se cancela). */
export async function elegir({ mimeTypes, multiple = true } = {}) {
  const tk = await token();
  await cargar('https://apis.google.com/js/api.js');
  await new Promise((ok) => gapi.load('picker', ok));
  return new Promise((ok) => {
    // Móvil: selector a pantalla completa, en lista y sin el menú lateral (el de Google está pensado para escritorio)
    const movil = matchMedia('(max-width: 700px)').matches;
    const vista = new google.picker.DocsView(google.picker.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(false);
    if (movil) vista.setMode(google.picker.DocsViewMode.LIST);
    if (mimeTypes) vista.setMimeTypes(mimeTypes);
    const b = new google.picker.PickerBuilder()
      .addView(vista)
      .setOAuthToken(tk)
      .setDeveloperKey(API_KEY)
      .setLocale('es')
      .setTitle('Elige qué mandar con airMe')
      .setCallback((d) => {
        if (d.action !== 'loaded') document.documentElement.classList.remove('picker-movil');
        if (d.action === google.picker.Action.PICKED) ok(d.docs.map((x) => ({ id: x.id, name: x.name, mimeType: x.mimeType, sizeBytes: Number(x.sizeBytes) || 0 })));
        else if (d.action === google.picker.Action.CANCEL) ok([]);
      });
    if (APP_ID) b.setAppId(APP_ID);
    if (multiple) b.enableFeature(google.picker.Feature.MULTISELECT_ENABLED);
    if (movil) b.enableFeature(google.picker.Feature.NAV_HIDDEN).setSize(window.innerWidth, window.innerHeight);
    b.build().setVisible(true);
    if (movil) document.documentElement.classList.add('picker-movil');   // CSS: lo pega a los bordes de la pantalla
  });
}

/** Descarga un archivo elegido en el selector como File (para mandarlo por airMe como siempre). */
export async function descargar(doc) {
  const tk = await token();
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${doc.id}?alt=media`, { headers: { Authorization: `Bearer ${tk}` } });
  if (!res.ok) throw new Error(`No se pudo bajar «${doc.name}» de Drive`);
  const blob = await res.blob();
  return new File([blob], doc.name, { type: doc.mimeType || blob.type });
}

const RE_DRIVE = /https:\/\/(?:drive|docs)\.google\.com\/\S*?\/d\/([\w-]+)/;
/** Mensaje que representa un archivo grande compartido por Drive (se manda como texto: no cambia la API). */
export const mensajeEnlace = (f) => `📎 ${f.name} · ${Number(f.size) ? formatoMB(f.size) : 'archivo'} · Google Drive\n${f.webViewLink}`;
export function leerEnlace(texto) {
  const m = texto?.match(RE_DRIVE);
  if (!m || !texto.startsWith('📎 ')) return null;
  const [cab] = texto.split('\n');
  const [, nombre = 'Archivo', tam = ''] = cab.match(/^📎 (.+?) · (.+?) · Google Drive$/) || [];
  return { id: m[1], nombre, tam, url: texto.split('\n')[1] };
}
const formatoMB = (b) => (Number(b) >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${(Number(b) / 1e6).toFixed(1)} MB`).replace('.', ',');
