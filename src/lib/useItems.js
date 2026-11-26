import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { cache, cachedItems, itemsKey } from './cache.js';

const POLL_MS = 3000;

/**
 * Items vivos de un canal (null = el propio; id = grupo).
 * Polling solo con la pestaña visible; refresco inmediato al volver o al cambiar de canal.
 */
export function useItems(channel, { onUnauthorized, onNewFromOther }) {
  // Se arranca con lo último conocido de este canal (caché local) y se revalida enseguida.
  const [items, setItems] = useState(() => cachedItems(channel) || []);
  const [loaded, setLoaded] = useState(() => cachedItems(channel) !== null);
  const known = useRef(null);
  // Items consumidos ("al leer") que ya no están en el servidor pero el usuario aún está viendo.
  const held = useRef(new Map());
  const cb = useRef({ onUnauthorized, onNewFromOther });
  cb.current = { onUnauthorized, onNewFromOther };
  const current = useRef(channel);

  const refresh = useCallback(async () => {
    const ch = current.current;
    try {
      const { items: next } = await api.list(ch);
      if (ch !== current.current) return; // respuesta de un canal que ya no está activo
      // Avisar de lo que llega desde otro dispositivo/persona (no en la primera carga).
      if (known.current) {
        const fresh = next.filter((i) => !known.current.has(i.id) && !i.fromSelf);
        if (fresh.length) cb.current.onNewFromOther?.(fresh);
      }
      known.current = new Set(next.map((i) => i.id));
      cache.set(itemsKey(ch), next);
      const kept = [...held.current.values()].filter((h) => !known.current.has(h.id));
      setItems([...next, ...kept].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setLoaded(true);
    } catch (e) {
      if (e.status === 401) cb.current.onUnauthorized?.();
    }
  }, []);

  // Cambio de canal: vaciar y cargar de cero.
  useEffect(() => {
    current.current = channel;
    known.current = null;
    held.current = new Map();
    const cached = cachedItems(channel);
    setItems(cached || []);
    setLoaded(cached !== null);
    refresh();
  }, [channel, refresh]);

  useEffect(() => {
    let timer;
    const loop = async () => {
      if (document.visibilityState === 'visible') await refresh();
      timer = setTimeout(loop, POLL_MS);
    };
    timer = setTimeout(loop, POLL_MS);
    const onVis = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', onVis); };
  }, [refresh]);

  // Quitar de la vista lo que caduca, sin esperar al siguiente poll.
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      const alive = (i) => held.current.has(i.id) || new Date(i.expiresAt) > now;
      setItems((list) => (list.every(alive) ? list : list.filter(alive)));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const add = useCallback((item) => {
    known.current?.add(item.id);
    setItems((l) => [item, ...l.filter((i) => i.id !== item.id)]);
  }, []);
  const drop = useCallback((id) => {
    held.current.delete(id);
    const key = itemsKey(current.current);
    const list = cache.get(key);
    if (Array.isArray(list)) cache.set(key, list.filter((i) => i.id !== id));
    setItems((l) => l.filter((i) => i.id !== id));
  }, []);
  const hold = useCallback((item) => held.current.set(item.id, item), []);

  return { items, loaded, refresh, add, drop, hold };
}

/** Reloj compartido (1 s) para las cuentas atrás. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
