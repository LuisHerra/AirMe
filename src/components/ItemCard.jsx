import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Copy, Check, ExternalLink, Download, Trash2, Pin, Flame, EyeOff, Eye, FileText, Loader2, KeyRound, Terminal, Link2, X } from 'lucide-react';
import DriveIcon from './DriveIcon.jsx';
import { api } from '../lib/api.js';
import * as drive from '../lib/drive.js';
import { vault } from '../lib/vault.js';
import { useNow } from '../lib/useItems.js';
import { useObjectUrl } from '../lib/useObjectUrl.js';
import { analyze, LABELS, copyText, copyImage, downloadBlob, openBlob, formatBytes, formatRemaining } from '../lib/smart.js';
import { useToast } from './Toast.jsx';

export const evaporate = {
  initial: { opacity: 0, y: 14, scale: 0.98, filter: 'blur(8px)' },
  animate: { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' },
  exit: { opacity: 0, y: -10, scale: 0.97, filter: 'blur(12px)', transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } },
};

const KIND_ICON = { link: Link2, otp: KeyRound, env: KeyRound, command: Terminal };

export default function ItemCard({ item, inGroup, onGone, onConsumed, onSaved }) {
  const toast = useToast();
  const now = useNow();
  const locked = item.text === null && item.kind === 'text';
  const autoLoadFile = item.kind !== 'text' && !item.burnAfterRead;

  const [text, setText] = useState(item.text);
  const [blob, setBlob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [consumed, setConsumed] = useState(false);
  const [blurred, setBlurred] = useState(item.sensitive);
  const [copied, setCopied] = useState(false);

  const total = new Date(item.expiresAt) - new Date(item.createdAt);
  const left = new Date(item.expiresAt) - now;
  const smart = useMemo(() => (text ? analyze(text) : null), [text]);

  // Imagen/PDF normales: se cargan solos para ver la vista previa.
  useEffect(() => {
    if (!autoLoadFile) return;
    let alive = true;
    (async () => {
      try {
        const { download } = await api.open(item.id);
        const res = await fetch(download.url);
        if (alive) setBlob(await res.blob());
      } catch {}
    })();
    return () => { alive = false; };
  }, [autoLoadFile, item.id]);

  const preview = useObjectUrl(item.kind === 'image' ? blob : null);

  const reveal = async () => {
    setBusy(true);
    try {
      const r = await api.open(item.id);
      if (item.kind === 'text') setText(r.item.text);
      else setBlob(await (await fetch(r.download.url)).blob());
      if (r.consumed) {
        setConsumed(true);
        onConsumed(item);
        toast('Abierto · se ha borrado del servidor', 'warn');
      }
    } catch (e) {
      toast(e.message, 'error');
      if (e.status === 404 || e.status === 410) onGone(item.id);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    const ok = item.kind === 'image' && blob ? await copyImage(blob) : await copyText(smart?.type === 'otp' ? smart.code : text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
      toast(item.kind === 'image' ? 'Imagen copiada · pégala donde quieras' : 'Copiado', 'accent');
      // Los sensibles se borran del servidor al copiarlos.
      if (item.sensitive && !consumed && item.canDelete !== false) remove(true);
    } else toast('No se pudo copiar', 'error');
  };

  const save = async () => {
    await vault.put({ id: item.id, kind: item.kind, text, blob, name: item.file?.name, mime: item.file?.mime });
    onSaved();
    toast('Guardado en este dispositivo', 'accent');
  };

  // Guardar en TU Google Drive (carpeta «airMe»): lo que aquí caduca, allí se queda
  const [subiendo, setSubiendo] = useState(false);
  const guardarDrive = async () => {
    setSubiendo(true);
    try {
      const fecha = new Date(item.createdAt).toISOString().slice(0, 16).replace('T', ' ').replace(':', '.');
      const archivo = item.kind === 'text'
        ? new Blob([text], { type: 'text/plain;charset=utf-8' })
        : blob;
      const nombre = item.kind === 'text' ? `airMe ${fecha}.txt` : item.file?.name || `airMe ${fecha}`;
      const f = await drive.subir(archivo, nombre);
      toast(<>Guardado en tu Drive · <a href={f.webViewLink} target="_blank" rel="noopener noreferrer">Abrir</a></>, 'accent');
    } catch (e) { toast(e.message, 'error'); }
    finally { setSubiendo(false); }
  };

  const remove = async (silent) => {
    onGone(item.id);
    if (!consumed) await api.remove(item.id).catch(() => {});
    if (!silent) toast('Borrado', 'info');
  };

  const enlaceDrive = item.kind === 'text' ? drive.leerEnlace(text) : null;
  const SmartIcon = enlaceDrive ? DriveIcon : smart && KIND_ICON[smart.type];
  const label = item.kind === 'text' ? LABELS[smart?.type || 'text'] : LABELS[item.kind];
  const hasContent = item.kind === 'text' ? text != null : blob != null;

  return (
    <motion.article layout {...evaporate} className={`item ${item.fromSelf ? 'self' : 'other'} ${consumed ? 'consumed' : ''}`}>
      <header className="item-head">
        <span className="item-kind">
          {SmartIcon ? <SmartIcon size={13} /> : item.kind === 'pdf' ? <FileText size={13} /> : null}
          {label}
        </span>
        {item.burnAfterRead && <span className="badge badge-burn"><Flame size={11} /> al leer</span>}
        {item.sensitive && <span className="badge badge-sensitive"><EyeOff size={11} /> sensible</span>}
        <span className="item-from">
          {item.fromSelf ? 'Tú' : inGroup ? item.sender || 'Alguien' : item.sender ? `Desde ${item.sender}` : 'Recibido'}
        </span>
        {!consumed && (
          <span className="expiry" title={`Caduca ${new Date(item.expiresAt).toLocaleTimeString()}`}>
            <svg viewBox="0 0 20 20" className="ring" style={{ '--dur': `${total}ms`, '--delay': `${-(total - left)}ms` }}>
              <circle cx="10" cy="10" r="8" className="ring-track" />
              <circle cx="10" cy="10" r="8" className="ring-fill" pathLength="100" />
            </svg>
            {formatRemaining(left)}
          </span>
        )}
      </header>

      {!hasContent && (locked || item.burnAfterRead) ? (
        <button className="reveal" onClick={reveal} disabled={busy}>
          {busy ? <Loader2 className="spin" size={16} /> : <Eye size={16} />}
          {item.burnAfterRead && !item.fromSelf ? 'Toca para abrir · se autodestruye' : 'Toca para ver'}
        </button>
      ) : enlaceDrive ? (
        <div className="item-file item-drive">
          <DriveIcon size={28} />
          <div><strong>{enlaceDrive.nombre}</strong><span>{enlaceDrive.tam} · en Google Drive</span></div>
        </div>
      ) : item.kind === 'text' ? (
        <div
          className={`item-text ${smart?.type === 'otp' ? 'otp' : ''} ${['env', 'command'].includes(smart?.type) ? 'mono' : ''} ${blurred ? 'blurred' : ''}`}
          onClick={() => blurred && setBlurred(false)}
        >
          {smart?.type === 'otp' ? smart.code : text}
        </div>
      ) : item.kind === 'image' ? (
        <div className="item-media">
          {preview ? <img src={preview} alt={item.file?.name || 'Imagen'} loading="lazy" decoding="async" /> : <div className="media-skeleton" />}
        </div>
      ) : (
        <div className="item-file">
          <FileText size={28} />
          <div><strong>{item.file?.name}</strong><span>{formatBytes(item.file?.size || 0)}</span></div>
        </div>
      )}

      {hasContent && (
        <footer className="item-actions">
          {enlaceDrive ? (
            <a className="btn btn-primary" href={enlaceDrive.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Abrir en Drive</a>
          ) : smart?.type === 'link' && (
            <a className="btn btn-primary" href={smart.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Abrir</a>
          )}
          {(item.kind === 'text' || item.kind === 'image') && !enlaceDrive && (
            <button className={`btn ${smart?.type === 'link' ? '' : 'btn-primary'}`} onClick={copy}>
              {copied ? <Check size={15} /> : <Copy size={15} />} {smart?.type === 'otp' ? 'Copiar código' : 'Copiar'}
            </button>
          )}
          {blob && (
            <button className={`btn ${item.kind === 'pdf' ? 'btn-primary' : ''}`} onClick={() => downloadBlob(blob, item.file?.name)}>
              <Download size={15} /> Descargar
            </button>
          )}
          {item.kind === 'pdf' && blob && (
            <button className="btn" onClick={() => openBlob(blob, item.file?.name)}><ExternalLink size={15} /> Abrir</button>
          )}
          <span className="spacer" />
          {drive.driveDisponible && !enlaceDrive && (
            <button className="icon-btn" onClick={guardarDrive} disabled={subiendo} title="Guardar en tu Google Drive" aria-label="Guardar en Drive">
              {subiendo ? <Loader2 className="spin" size={16} /> : <DriveIcon size={17} />}
            </button>
          )}
          <button className="icon-btn" onClick={save} title="Guardar en este dispositivo" aria-label="Guardar"><Pin size={16} /></button>
          {item.canDelete !== false && !consumed && (
            <button className="icon-btn danger" onClick={() => remove()} title="Borrar ya" aria-label="Borrar"><Trash2 size={16} /></button>
          )}
          {consumed && (
            <button className="icon-btn" onClick={() => onGone(item.id)} title="Cerrar" aria-label="Cerrar"><X size={16} /></button>
          )}
        </footer>
      )}
    </motion.article>
  );
}
