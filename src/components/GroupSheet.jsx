import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import { X, Users, Copy, Check, RefreshCw, Ban, LogOut, Trash2, Crown, Loader2, Share2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { copyText } from '../lib/smart.js';
import { useToast } from './Toast.jsx';
import Avatar from './Avatar.jsx';

/** mode 'create': nombre → crea y pasa a gestionar. mode 'manage': miembros + invitación. */
export default function GroupSheet({ mode, id, onClose, onChanged }) {
  const toast = useToast();
  const [groupId, setGroupId] = useState(id || null);
  const [group, setGroup] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!groupId) return;
    api.groups.get(groupId).then((r) => setGroup(r.group)).catch((e) => { toast(e.message, 'error'); onClose(); });
  }, [groupId, toast, onClose]);

  const create = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const { group: g } = await api.groups.create(name.trim());
      setGroupId(g.id);
      await onChanged(g.id);
    } catch (err) { toast(err.message, 'error'); }
    finally { setBusy(false); }
  };

  const leaveOrDelete = async () => {
    const owner = group.role === 'owner';
    if (!confirm(owner ? `¿Eliminar «${group.name}» para todos? Se borra todo su contenido.` : `¿Salir de «${group.name}»?`)) return;
    await api.groups.leave(group.id).catch((e) => toast(e.message, 'error'));
    toast(owner ? 'Grupo eliminado' : 'Has salido del grupo');
    await onChanged(null);
    onClose();
  };

  return (
    <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="sheet sheet-group"
        role="dialog"
        aria-label={groupId ? 'Enlace grupal' : 'Nuevo enlace grupal'}
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.97, transition: { duration: 0.18 } }}
      >
        <button className="icon-btn sheet-close" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>

        {!groupId ? (
          <form onSubmit={create}>
            <span className="sheet-icon"><Users size={22} /></span>
            <h2>Nuevo enlace grupal</h2>
            <p className="muted">Comparte texto, imágenes y PDF con otras personas. Todo caduca igual que en tu canal.</p>
            <input
              className="text-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre del grupo"
              maxLength={40}
              autoFocus
            />
            <button className="btn btn-primary btn-wide" disabled={!name.trim() || busy}>
              {busy ? <Loader2 className="spin" size={16} /> : 'Crear grupo'}
            </button>
          </form>
        ) : !group ? (
          <div className="sheet-loading"><Loader2 className="spin" size={20} /></div>
        ) : (
          <>
            <span className="sheet-icon"><Users size={22} /></span>
            <h2>{group.name}</h2>
            <p className="muted">{group.members.length} miembro{group.members.length === 1 ? '' : 's'}</p>

            {group.role === 'owner' && (
              <Invite group={group} onUpdate={(inviteToken) => setGroup({ ...group, inviteToken })} />
            )}

            <ul className="members">
              {group.members.map((m, i) => (
                <li key={i}>
                  <Avatar name={m.name} src={m.avatarUrl} />
                  <span className="dev-name">{m.name}{m.isSelf && <small> · tú</small>}</span>
                  {m.role === 'owner' && <Crown size={14} className="crown" aria-label="Dueño" />}
                </li>
              ))}
            </ul>

            <button className="btn btn-danger btn-wide" onClick={leaveOrDelete}>
              {group.role === 'owner' ? <><Trash2 size={15} /> Eliminar grupo</> : <><LogOut size={15} /> Salir del grupo</>}
            </button>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}

function Invite({ group, onUpdate }) {
  const toast = useToast();
  const [qr, setQr] = useState(null);
  const [copied, setCopied] = useState(false);
  const url = group.inviteToken ? `${location.origin}/airme/?join=${group.inviteToken}` : null;

  useEffect(() => {
    setQr(null);
    if (url) QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#07080cff', light: '#ffffffff' } }).then(setQr);
  }, [url]);

  const copy = async () => {
    if (await copyText(url)) { setCopied(true); setTimeout(() => setCopied(false), 1400); toast('Enlace copiado', 'accent'); }
  };
  const share = () => navigator.share?.({ title: `Únete a «${group.name}» en airMe`, url }).catch(() => {});
  const rotate = async () => onUpdate((await api.groups.rotateInvite(group.id)).inviteToken);
  const revoke = async () => {
    if (!confirm('¿Revocar la invitación? Nadie más podrá unirse hasta que generes otra.')) return;
    await api.groups.revokeInvite(group.id);
    onUpdate(null);
  };

  if (!url) {
    return (
      <div className="invite invite-off">
        <p className="muted small">Invitación revocada: nadie puede unirse.</p>
        <button className="btn" onClick={rotate}><RefreshCw size={15} /> Nueva invitación</button>
      </div>
    );
  }

  return (
    <div className="invite">
      <div className="qr qr-sm">{qr ? <img src={qr} alt="QR de invitación" /> : <div className="qr-skeleton" />}</div>
      <div className="invite-link"><code>{url.replace(/^https?:\/\//, '')}</code></div>
      <div className="invite-actions">
        <button className="btn btn-primary" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />} Copiar enlace</button>
        {'share' in navigator && <button className="btn" onClick={share}><Share2 size={15} /> Compartir</button>}
      </div>
      <div className="invite-actions">
        <button className="link-btn small" onClick={rotate}>Generar otra</button>
        <span className="muted small">·</span>
        <button className="link-btn small danger-link" onClick={revoke}><Ban size={12} /> Revocar</button>
      </div>
    </div>
  );
}
