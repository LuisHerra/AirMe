import { useSyncExternalStore } from 'react';

// Claro SIEMPRE por defecto. El oscuro solo si la persona lo elige; se recuerda en este dispositivo.
// (Clave v2: descarta preferencias antiguas guardadas por error.)
const KEY = 'airme.theme.v2';
const META = { light: '#f5f6fa', dark: '#07080c' };

const read = () => {
  try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
};

let theme = read();
const listeners = new Set();

export function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META[t]);
}

function setTheme(t) {
  theme = t;
  applyTheme(t);
  try { t === 'dark' ? localStorage.setItem(KEY, 'dark') : localStorage.removeItem(KEY); } catch {}
  listeners.forEach((l) => l());
}

/** Un único estado compartido por todos los botones de tema. */
export function useTheme() {
  const current = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => theme,
  );
  return [current, () => setTheme(current === 'dark' ? 'light' : 'dark')];
}
