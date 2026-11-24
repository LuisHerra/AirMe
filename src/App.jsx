import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api, session } from './lib/api.js';
import { getSession } from './lib/account.js';
import Pairing from './components/Pairing.jsx';
import Main from './components/Main.jsx';
import Aurora from './components/Aurora.jsx';
import { ToastProvider } from './components/Toast.jsx';

const JOIN_KEY = 'airme.pendingJoin';
const store = {
  get: () => { try { return sessionStorage.getItem(JOIN_KEY); } catch { return null; } },
  set: (v) => { try { v ? sessionStorage.setItem(JOIN_KEY, v) : sessionStorage.removeItem(JOIN_KEY); } catch {} },
};

export default function App() {
  const [phase, setPhase] = useState('boot'); // boot | pair | ready
  const [channel, setChannel] = useState(null);
  const [active, setActive] = useState(null); // null = canal propio; id = grupo
  const [invite, setInvite] = useState(null); // { token, name, members } pendiente de login
  const [notice, setNotice] = useState(null);

  const loadChannel = useCallback(async () => {
    try {
      const me = await api.me();
      setChannel(me);
      setPhase('ready');
      return me;
    } catch {
      setPhase('pair');
      return null;
    }
  }, []);

  /** Arranque: sesión de Koko Account ↔ token de dispositivo, y la invitación pendiente. */
  const boot = useCallback(async () => {
    const auth = await getSession();
    let me = session.token ? await api.me().catch(() => null) : null;

    if (auth) {
      // Con cuenta: este dispositivo entra (o sigue) en el canal personal.
      if (!me?.account || me.account.userId !== auth.user.id) {
        try {
          const r = await api.link(auth.access_token);
          if (r.merged) setNotice(`${r.merged} elemento(s) pasados a tu canal personal`);
          me = await api.me();
        } catch (e) {
          setNotice(e.message);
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

    if (me) { setChannel(me); setPhase('ready'); }
    else setPhase('pair');
  }, []);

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

  const onLeave = () => { setChannel(null); setActive(null); setPhase('pair'); };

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
