import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { QrCode, LogOut, Wind, Archive, Monitor, Smartphone, Plus, Users, UserRound, Settings2, LogIn, HelpCircle } from 'lucide-react';
import ThemeToggle from './ThemeToggle.jsx';
import { api } from '../lib/api.js';
import { loginUrl, signOut } from '../lib/account.js';
import { useItems } from '../lib/useItems.js';
import { vault } from '../lib/vault.js';
import Logo from './Logo.jsx';
import Avatar from './Avatar.jsx';
import Composer from './Composer.jsx';
import ItemCard from './ItemCard.jsx';
import VaultCard from './VaultCard.jsx';
import { useToast } from './Toast.jsx';
import { guideSeen } from '../lib/guide.js';
// Hojas (y la librería de QR) solo se descargan cuando hacen falta.
const QrSheet = lazy(() => import('./QrSheet.jsx'));
const GroupSheet = lazy(() => import('./GroupSheet.jsx'));
const Coach = lazy(() => import('./Coach.jsx'));

export default function Main({ channel, active, setActive, refreshChannel, onLeave, notice, clearNotice }) {
  const toast = useToast();
  const account = channel.account;
  const groups = channel.groups || [];
  const group = groups.find((g) => g.id === active) || null;

  const [tab, setTab] = useState('air'); // air | vault
  // QR automático: solo sin Koko Account, con un único dispositivo y la primera vez en este navegador.
  const [qrOpen, setQrOpen] = useState(() => {
    if (account || channel.devices.length > 1) return false;
    try {
      if (localStorage.getItem('airme.qrAutoShown')) return false;
      localStorage.setItem('airme.qrAutoShown', '1');
    } catch {}
    return true;
  });
  const [groupSheet, setGroupSheet] = useState(null); // null | { mode: 'create' } | { mode: 'manage', id }
  const [saved, setSaved] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [dropped, setDropped] = useState(null);
  const [feedRef, cols] = useColumns(320, 14);
  const [tour, setTour] = useState(false);

  // Recorrido integrado: la primera vez en este dispositivo (sin el QR abierto encima).
  useEffect(() => {
    if (guideSeen() || qrOpen) return;
    const t = setTimeout(() => setTour(true), 700);
    return () => clearTimeout(t);
  }, [qrOpen]);

  useEffect(() => { if (notice) { toast(notice, 'accent'); clearNotice(); } }, [notice, toast, clearNotice]);

  const { items, loaded, add, drop, hold } = useItems(active, {
    onUnauthorized: onLeave,
    onNewFromOther: (fresh) => {
      const who = group && fresh[0].sender ? `${fresh[0].sender}: ` : '';
      toast(fresh.length === 1 ? `${who}ha llegado algo nuevo` : `Han llegado ${fresh.length} elementos`, 'accent');
      if (qrOpen) { setQrOpen(false); refreshChannel(); }
    },
  });

  // Dispositivos, grupos y estado "online": refresco suave.
  useEffect(() => {
    const id = setInterval(() => document.visibilityState === 'visible' && refreshChannel(), 20000);
    return () => clearInterval(id);
  }, [refreshChannel]);

  const reloadVault = useCallback(() => vault.all().then(setSaved), []);
  useEffect(() => { reloadVault(); }, [reloadVault]);

  // Mientras se muestra el QR, refrescamos el canal para detectar el emparejamiento.
  useEffect(() => {
    if (!qrOpen) return;
    const id = setInterval(async () => {
      const me = await api.me().catch(() => null);
      if (me && me.devices.length > channel.devices.length) {
        toast(`${me.devices.at(-1).label} enlazado`, 'accent');
        setQrOpen(false);
        refreshChannel();
      }
    }, 2500);
    return () => clearInterval(id);
  }, [qrOpen, channel.devices.length, refreshChannel, toast]);

  // Arrastrar archivos a cualquier parte de la ventana.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const enter = (e) => { if (hasFiles(e)) { depth++; setDragging(true); } };
    const leave = () => { depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const over = (e) => hasFiles(e) && e.preventDefault();
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); depth = 0; setDragging(false);
      setDropped([...e.dataTransfer.files]);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const leave = async () => {
    const msg = account
      ? '¿Cerrar sesión de Koko Account en este dispositivo? Lo guardado en local se mantiene.'
      : '¿Desenlazar este dispositivo? Lo guardado en local se mantiene.';
    if (!confirm(msg)) return;
    await api.leave().catch(() => {});
    if (account) await signOut();
    onLeave();
  };

  const isOnline = (d) => d.isSelf || Date.now() - new Date(d.last_seen_at) < 15000;
  const ownLabel = account ? 'Mis dispositivos' : 'Este enlace';
  const channels = [{ id: null, name: ownLabel, icon: account ? UserRound : Smartphone }, ...groups.map((g) => ({ ...g, icon: Users }))];

  const switcher = (variant) => (
    <LayoutGroup id={`ch-${variant}`}>
      <div className={`channels channels-${variant}`} role="tablist" aria-label="Canales">
        {channels.map((c) => {
          const on = c.id === active;
          const Icon = c.icon;
          return (
            <button key={c.id || 'own'} role="tab" aria-selected={on} className={`channel ${on ? 'on' : ''}`} onClick={() => setActive(c.id)}>
              {on && <motion.span layoutId="channel-pill" className="channel-pill" />}
              {c.id && <Icon size={15} />}
              <span className="channel-name">{c.name}</span>
              {c.members > 1 && <span className="channel-meta">{c.members}</span>}
            </button>
          );
        })}
        {account ? (
          <button className="channel channel-add" onClick={() => setGroupSheet({ mode: 'create' })}>
            <Plus size={15} /> <span className="channel-name">Nuevo grupo</span>
          </button>
        ) : (
          <a className="channel channel-add" href={loginUrl()}>
            <LogIn size={15} /> <span className="channel-name channel-name-long">Grupos con Koko Account</span><span className="channel-name channel-name-short">Grupos</span>
          </a>
        )}
      </div>
    </LayoutGroup>
  );

  const current = channels.find((c) => c.id === active) || channels[0];
  const CurrentIcon = current.icon;
  const subtitle = group
    ? `${group.members} miembro${group.members === 1 ? '' : 's'} · lo ve todo el grupo`
    : account
      ? `${channel.devices.length} dispositivo${channel.devices.length === 1 ? '' : 's'} · enlace permanente`
      : `${channel.devices.length} dispositivo${channel.devices.length === 1 ? '' : 's'} · enlace temporal`;

  const tabs = (id) => (
    <LayoutGroup id={id}>
      <nav className="tabs" role="tablist">
        {[
          ['air', 'En el aire', Wind, items.length],
          ['vault', 'Guardado', Archive, saved.length],
        ].map(([key, label, Icon, n]) => (
          <button key={key} role="tab" aria-selected={tab === key} className={`tab ${tab === key ? 'on' : ''}`} onClick={() => setTab(key)}>
            {tab === key && <motion.span layoutId="tab-pill" className="tab-pill" />}
            <Icon size={15} /> <span>{label}</span> {n > 0 && <span className="tab-count">{n}</span>}
          </button>
        ))}
      </nav>
    </LayoutGroup>
  );

  const accountBlock = account ? (
    <span className="account-chip" title={account.email}>
      <Avatar name={account.name} src={account.avatarUrl} />
      <span className="account-name">{account.name}</span>
    </span>
  ) : (
    <a className="btn btn-ghost" href={loginUrl()}><LogIn size={15} /> Koko Account</a>
  );

  const helpBtn = (
    <button className="icon-btn" onClick={() => setTour(true)} aria-label="¿Cómo funciona?" title="¿Cómo funciona?">
      <HelpCircle size={18} />
    </button>
  );

  const leaveBtn = (
    <button className="icon-btn" onClick={leave} aria-label={account ? 'Cerrar sesión' : 'Desenlazar'} title={account ? 'Cerrar sesión' : 'Desenlazar'}>
      <LogOut size={18} />
    </button>
  );

  return (
    <motion.div
      className="app"
      initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, filter: 'blur(8px)' }}
    >
      {/* ── Barra lateral (escritorio): dónde estás y con quién ── */}
      <aside className="nav" aria-label="Navegación">
        <div className="nav-brand"><Logo size={30} withText /></div>

        <section className="nav-section" data-tour="channels">
          <h2 className="nav-label">Canales</h2>
          {switcher('list')}
        </section>

        {!group && (
          <section className="nav-section" data-tour="devices">
            <h2 className="nav-label">
              Dispositivos
              <button className="btn btn-ghost btn-xs" onClick={() => setQrOpen(true)}><QrCode size={13} /> {account ? 'Sin cuenta' : 'Enlazar'}</button>
            </h2>
            <ul className="dev-list">
              {channel.devices.map((d) => (
                <li key={d.id} className={isOnline(d) ? 'online' : ''}>
                  <span className="dev-icon">{d.kind === 'mobile' ? <Smartphone size={15} /> : <Monitor size={15} />}</span>
                  <span className="dev-name">
                    {d.label}{d.isSelf && <small> · este</small>}
                    {account && !d.viaAccount && <small> · QR</small>}
                  </span>
                  <i className="dev-dot" />
                </li>
              ))}
            </ul>
            <p className="nav-hint">
              {account ? 'Inicia sesión en otro dispositivo y aparecerá aquí solo.' : 'Escanea el QR desde el móvil para enlazarlo.'}
            </p>
          </section>
        )}

        <div className="nav-foot">
          {accountBlock}
          <span className="spacer" />
          {helpBtn}
          <ThemeToggle />
          {leaveBtn}
        </div>
      </aside>

      {/* ── Zona principal: canal actual → contenido → escribir ── */}
      <main className="stage">
        <header className="topbar">
          <span className="brand-mobile"><Logo withText /></span>

          <div className="stage-title">
            <span className="stage-icon"><CurrentIcon size={18} /></span>
            <div>
              <h1>{current.name}</h1>
              <p>{subtitle}</p>
            </div>
            {group && (
              <button className="btn btn-sm" onClick={() => setGroupSheet({ mode: 'manage', id: group.id })}>
                <Settings2 size={14} /> {group.role === 'owner' ? 'Invitar y gestionar' : 'Miembros'}
              </button>
            )}
          </div>

          <div className="topbar-tabs">{tabs('tabs-desktop')}</div>

          <div className="topbar-actions">
            {!group && (
              <button className="icon-btn" data-tour="devices" onClick={() => setQrOpen(true)} aria-label="Enlazar dispositivo" title="Enlazar dispositivo">
                <QrCode size={18} />
              </button>
            )}
            {helpBtn}
            <ThemeToggle />
            {leaveBtn}
          </div>
        </header>

        <div className="mobile-channels" data-tour="channels">{switcher('chips')}</div>
        {group && (
          <button className="group-title" onClick={() => setGroupSheet({ mode: 'manage', id: group.id })}>
            <Users size={16} /> {group.name} <span className="muted">· {group.members}</span> <Settings2 size={15} className="muted" />
          </button>
        )}
        <div className="feed-head">{tabs('tabs-mobile')}</div>

        <section className="feed" ref={feedRef} aria-live="polite" data-tour="feed">
          {tab === 'air' && loaded && !items.length && <Empty group={group} />}
          {tab === 'vault' && !saved.length && <p className="empty-small">Lo que guardes se queda solo en este dispositivo.</p>}
          {/* Masonry: reparto round-robin para que lo más nuevo quede siempre arriba */}
          {Array.from({ length: cols }, (_, c) => (
            <div className="feed-col" key={c}>
              <AnimatePresence initial={false} mode="popLayout">
                {tab === 'air'
                  ? items.filter((_, i) => i % cols === c).map((item) => (
                      <ItemCard key={item.id} item={item} inGroup={Boolean(group)} onGone={drop} onConsumed={hold} onSaved={reloadVault} />
                    ))
                  : saved.filter((_, i) => i % cols === c).map((e) => <VaultCard key={e.id} entry={e} onRemoved={reloadVault} />)}
              </AnimatePresence>
            </div>
          ))}
        </section>

        <div className="dock">
          <Composer channelId={active} target={group ? group.name : null} onSent={add} dropped={dropped} clearDropped={() => setDropped(null)} />
        </div>
      </main>

      <AnimatePresence>
        {dragging && (
          <motion.div className="drop-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div initial={{ scale: 0.92 }} animate={{ scale: 1 }} className="drop-target">
              Suelta para enviar{group ? ` a «${group.name}»` : ''} · imágenes y PDF
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Suspense fallback={null}>
        <AnimatePresence>{qrOpen && <QrSheet channel={channel} onClose={() => setQrOpen(false)} />}</AnimatePresence>
        {tour && <Coach onDone={() => setTour(false)} />}
        <AnimatePresence>
          {groupSheet && (
            <GroupSheet
              {...groupSheet}
              onClose={() => setGroupSheet(null)}
              onChanged={async (openId) => {
                await refreshChannel();
                if (openId !== undefined) setActive(openId);
              }}
            />
          )}
        </AnimatePresence>
      </Suspense>
    </motion.div>
  );
}

/** Nº de columnas según el ancho real del feed (ResizeObserver). */
function useColumns(minWidth, gap) {
  const [cols, setCols] = useState(1);
  const [el, setEl] = useState(null);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const n = window.innerWidth >= 1024 ? Math.max(1, Math.floor((e.contentRect.width + gap) / (minWidth + gap))) : 1;
      setCols((c) => (c === n ? c : n));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, minWidth, gap]);
  return [setEl, cols];
}

function Empty({ group }) {
  return (
    <motion.div className="empty" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.2 } }}>
      <div className="empty-waves" aria-hidden="true"><span /><span /><span /></div>
      <p>{group ? `Nada en «${group.name}».` : 'Nada en el aire.'}</p>
      <span>{group ? 'Lo que envíes aquí lo ve todo el grupo.' : 'Escribe, pega una imagen o arrastra un PDF.'}</span>
    </motion.div>
  );
}
