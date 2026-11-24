// Detecta qué es un texto para ofrecer la acción adecuada en el ordenador.
const URL_RE = /^(https?:\/\/|www\.)\S+$/i;
const OTP_RE = /^\s*(\d{3}[\s-]?\d{3}|\d{4,8})\s*$/;
const ENV_LINE = /^\s*(export\s+)?[A-Z_][A-Z0-9_]*\s*=\s*.+$/;
const CMD_RE = /^\s*(\$ |sudo |npm |npx |pnpm |yarn |git |docker |kubectl |ssh |curl |cd |node |python3? )/;

export function analyze(text) {
  const t = (text || '').trim();
  if (!t) return { type: 'text' };
  if (URL_RE.test(t)) return { type: 'link', url: t.startsWith('www.') ? `https://${t}` : t };
  if (OTP_RE.test(t)) return { type: 'otp', code: t.replace(/[\s-]/g, '') };
  const lines = t.split(/\r?\n/).filter(Boolean);
  if (lines.length && lines.every((l) => ENV_LINE.test(l) || l.trim().startsWith('#'))) {
    return { type: 'env', count: lines.filter((l) => ENV_LINE.test(l)).length };
  }
  if (lines.length <= 3 && CMD_RE.test(t)) return { type: 'command' };
  return { type: 'text' };
}

export const LABELS = {
  link: 'Enlace',
  otp: 'Código',
  env: 'Variables de entorno',
  command: 'Comando',
  text: 'Texto',
  image: 'Imagen',
  pdf: 'PDF',
};

/** Al escribir: si parece un secreto, sugerimos marcarlo como sensible. */
export const looksSensitive = (text) => {
  const a = analyze(text).type;
  return a === 'env' || a === 'otp' || /(password|passwd|secret|token|api[_-]?key)\s*[:=]/i.test(text);
};

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Copia una imagen como imagen (para pegarla directamente). Convierte a PNG si hace falta. */
export async function copyImage(blob) {
  try {
    let png = blob;
    if (blob.type !== 'image/png') {
      const bmp = await createImageBitmap(blob);
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      c.getContext('2d').drawImage(bmp, 0, 0);
      png = await c.convertToBlob({ type: 'image/png' });
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch { return false; }
}

/**
 * Abre un archivo guardado EN ESTE DISPOSITIVO (blob de IndexedDB) en una pestaña nueva:
 * el navegador lo muestra con su visor (imagen, PDF o texto). Sin red: no sale del dispositivo.
 */
export function openBlob(blob, name) {
  const typed = blob.type ? blob : new Blob([blob], { type: name?.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream' });
  const url = URL.createObjectURL(typed);
  const win = window.open(url, '_blank');
  if (!win) {
    // Plan B (p. ej. app instalada en iOS, que bloquea window.open): enlace con target _blank.
    Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener' }).click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Texto guardado → se abre como documento de texto plano. */
export const openText = (text) => openBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'airme.txt');

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name || 'airme' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const formatBytes = (n) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`;

export function formatRemaining(ms) {
  if (ms <= 0) return 'caducado';
  const s = Math.ceil(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.ceil(m / 60)} h`;
}
