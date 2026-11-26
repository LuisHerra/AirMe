// Caché local para arrancar al instante: se pinta lo último conocido y se revalida en segundo plano.
// Solo metadatos y textos ya visibles (lo "al leer" / "sensible" nunca trae texto en la lista).
const PREFIX = 'airme.cache.';

export const cache = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(PREFIX + key)); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch {}
  },
  clear() {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
    } catch {}
  },
};

export const itemsKey = (channel) => `items:${channel || 'own'}`;

/** Items cacheados de un canal, sin los ya caducados. */
export function cachedItems(channel) {
  const list = cache.get(itemsKey(channel));
  if (!Array.isArray(list)) return null;
  const now = Date.now();
  return list.filter((i) => new Date(i.expiresAt) > now);
}
