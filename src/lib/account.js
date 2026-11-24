// Koko Account = Supabase Auth del portfolio. airMe se sirve en el mismo dominio (/airme),
// así que comparte la sesión que guarda el portfolio en localStorage: no hay segundo login.
// supabase-js (~60 KB gz) solo se descarga si hay una sesión guardada: los invitados no lo pagan.

// Valores PÚBLICOS (la anon key está pensada para el cliente), los mismos que usa el portfolio.
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://sptdttocpixdexguxirb.supabase.co';
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNwdGR0dG9jcGl4ZGV4Z3V4aXJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzExMTM1NzUsImV4cCI6MjA4NjY4OTU3NX0.GY5oiell0mh2FiZkaj-mNZ6ure-fLbYB8uY9oW9bjH8';

// Clave por defecto de supabase-js: sb-<ref>-auth-token
const STORAGE_KEY = `sb-${new globalThis.URL(URL).hostname.split('.')[0]}-auth-token`;

let client;
async function supabase() {
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(URL, ANON);
  }
  return client;
}

const hasStoredSession = () => {
  try { return Boolean(localStorage.getItem(STORAGE_KEY)); } catch { return false; }
};

export async function getSession() {
  if (!hasStoredSession()) return null;
  try {
    const { data } = await (await supabase()).auth.getSession(); // refresca el token si ha caducado
    return data.session;
  } catch {
    return null;
  }
}

/** Login del portfolio; vuelve a airMe (conservando ?join=… si lo hay). */
export function loginUrl() {
  const back = location.pathname + location.search;
  return `/login?redirect=${encodeURIComponent(back)}`;
}

export async function signOut() {
  if (!hasStoredSession()) return;
  try { await (await supabase()).auth.signOut(); } catch {}
}
