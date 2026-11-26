import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, session } from './lib/api.js';
import { getSession, signOut } from './lib/account.js';
import Pairing from './components/Pairing.jsx';
import Main from './components/Main.jsx';
import Aurora from './components/Aurora.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { cache } from './lib/cache.js';

const JOIN_KEY = 'airme.pendingJoin';
const store = {
  get: () => { try { return sessionStorage.getItem(JOIN_KEY); } catch { return null; } },
  set: (v) => { try { v ? sessionStorage.setItem(JOIN_KEY, v) : sessionStorage.removeItem(JOIN_KEY); } catch {} },
};

export default function App() {
  // Arranque instantáneo: si este dispositivo ya estaba enlazado, se pinta el último canal conocido
  // al momento y se revalida en segundo plano (sin pantalla de carga).
  const [channel, setChannel] = useState(() => (session.token ? cache.get('me') : null));
  const [phase, setPhase] = useState(() => (session.token && cache.get('me') ? 'ready' : 'boot')); // boot | pair | ready | offline
  const showChannel = useCallback((me) => { cache.set('me', me); setChannel(me); setPhase('ready'); }, []);
  const [active, setActive] = useState(null); // null = canal propio; id = grupo
  const [invite, setInvite] = useState(null); // { token, name, members } pendiente de login
  const [notice, setNotice] = useState(null);

  /**
   * Refresca el canal. Un fallo puntual (red, servidor) NO saca de la app: se conserva lo que hay.
   * Solo un 401 (token de dispositivo inválido) obliga a recuperar la sesión.
   */
  const loadChannel = useCallback(async () => {
    try {
      const me = await api.me();
      showChannel(me);
      return me;
    } catch (e) {
      if (e.status === 401) await recoverRef.current();
      else setPhase((p) => (p === 'boot' ? 'offline' : p));
      return null;
    }
  }, [showChannel]);

  /** Arranque: sesión de Koko Account ↔ token de dispositivo, y la invitación pendiente. */
  // Con Koko Account nunca se muestra la pantalla de enlace: si algo falla, se reintenta.
  const boot = useCallback(async () => {
    // Sesión y canal en paralelo (antes iban uno detrás de otro).
    let netError = false;
    let [auth, me] = await Promise.all([
      getSession(),
      session.token
        ? api.me().catch((e) => { if (e.status !== 401) netError = true; return null; })
        : null,
    ]);

    if (auth) {
      // Con cuenta: este dispositivo entra (o sigue) en el canal personal.
      if (!me?.account || me.account.userId !== auth.user.id) {
        try {
          const r = await api.link(auth.access_token);
          if (r.merged) setNotice(`${r.merged} elemento(s) pasados a tu canal personal`);
          me = await api.me();
        } catch (e) {
          if (e.status === 401) {
            // La sesión de Koko Account ya no es válida: se cierra y toca volver a entrar.
            await signOut();
            auth = null;
            setNotice('Tu sesión de Koko Account ha caducado. Vuelve a entrar.');
          } else if (!me) {
            // Sin conexión o error del servidor: con cuenta no se cae a la pantalla de enlace.
            setPhase('offline');
            return;
          } else setNotice(e.message);
        }
      }
    } else if (me?.account) {
      // Cerró sesión en Koko Account: el dispositivo deja de estar vinculado a la cuenta.
      await api.leave().catch(() => {});
      me = null;
    }

    const pending = store.get();
    if (pending) {
      if (me?.account) {
        try {
          const { group } = await api.groups.join(pending);
          setActive(group.id);
          setNotice(`Te has unido a «${group.name}»`);
          me = await api.me();
        } catch (e) {
          setNotice(e.message);
        }
        store.set(null);
      } else {
        const preview = await api.groups.preview(pending).catch(() => null);
        if (preview) setInvite({ token: pending, ...preview.group });
        else store.set(null);
      }
    }

    if (me) showChannel(me);
    // Sin red pero con canal en caché: se sigue mostrando lo último conocido.
    else if (netError && cache.get('me')) setPhase('ready');
    else if (auth || netError) setPhase('offline');
    else { cache.clear(); setPhase('pair'); }
  }, [showChannel]);

  // Token inválido: con cuenta se vuelve a vincular solo; sin cuenta, toca enlazar de nuevo.
  const recoverRef = useRef(null);
  recoverRef.current = async () => {
    if (await getSession()) { setPhase('boot'); await boot(); }
    else { cache.clear(); setChannel(null); setActive(null); setPhase('pair'); }
  };

  useEffect(() => {
    const url = new URL(location.href);
    const pair = url.searchParams.get('pair');
    const join = url.searchParams.get('join');
    if (join) store.set(join);
    if (pair || join) {
      url.searchParams.delete('pair');
      url.searchParams.delete('join');
      history.replaceState(null, '', url);
    }
    (async () => {
      // QR de invitado: solo si no hay ya sesión de dispositivo.
      if (pair && !session.token) {
        try { await api.pair(pair); } catch (e) { setNotice(e.message); }
      }
      await boot();
    })();
  }, [boot]);

  // Al salir (o si el servidor ya no reconoce el dispositivo): si sigue la sesión de Koko Account,
  // se vuelve a entrar directamente en el canal personal en lugar de mostrar el enlace.
  const onLeave = () => recoverRef.current();

  // Al volver la conexión, si estábamos reconectando, reintentar solo.
  useEffect(() => {
    if (phase !== 'offline') return;
    const retry = () => { setPhase('boot'); boot(); };
    addEventListener('online', retry);
    const t = setTimeout(retry, 8000);
    return () => { removeEventListener('online', retry); clearTimeout(t); };
  }, [phase, boot]);

  // Si el grupo activo desaparece (lo dejaste o lo borraron), volver al canal propio.
  useEffect(() => {
    if (active && channel && !channel.groups?.some((g) => g.id === active)) setActive(null);
  }, [active, channel]);

  return (
    <ToastProvider>
      <Aurora />
      <AnimatePresence mode="wait">
        {phase === 'boot' && (
          <motion.div key="boot" className="boot" exit={{ opacity: 0 }}>
            <span className="boot-dot" />
          </motion.div>
        )}
        {phase === 'offline' && (
          <motion.div key="offline" className="boot offline" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <span className="boot-dot" />
            <p>Reconectando…</p>
            <span className="muted small">Comprueba tu conexión.</span>
            <button className="btn" onClick={() => { setPhase('boot'); boot(); }}>Reintentar</button>
          </motion.div>
        )}
        {phase === 'pair' && (
          <Pairing key="pair" initialError={notice} invite={invite} onPaired={loadChannel} />
        )}
        {phase === 'ready' && channel && (
          <Main
            key="main"
            channel={channel}
            active={active}
            setActive={setActive}
            refreshChannel={loadChannel}
            onLeave={onLeave}
            notice={notice}
            clearNotice={() => setNotice(null)}
          />
        )}
      </AnimatePresence>
    </ToastProvider>
  );
}
