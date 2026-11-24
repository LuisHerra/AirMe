import { useMemo, useState } from 'react';
import { useObjectUrl } from '../lib/useObjectUrl.js';
import { motion } from 'motion/react';
import { Copy, Check, Download, Trash2, FileText, ExternalLink, HardDrive } from 'lucide-react';
import { vault } from '../lib/vault.js';
import { analyze, LABELS, copyText, copyImage, downloadBlob, openBlob, openText } from '../lib/smart.js';
import { evaporate } from './ItemCard.jsx';
import { useToast } from './Toast.jsx';

export default function VaultCard({ entry, onRemoved }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const smart = useMemo(() => (entry.text ? analyze(entry.text) : null), [entry.text]);
  const preview = useObjectUrl(entry.kind === 'image' ? entry.blob : null);

  const copy = async () => {
    const ok = entry.kind === 'image' ? await copyImage(entry.blob) : await copyText(entry.text);
    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1400); toast('Copiado', 'accent'); }
  };

  /** Abre la copia guardada en el dispositivo (no la descarga de nuevo del servidor). */
  const open = () => {
    if (smart?.type === 'link') return window.open(smart.url, '_blank', 'noopener');
    if (entry.blob) return openBlob(entry.blob, entry.name);
    if (entry.text) return openText(entry.text);
    toast('No hay copia local de este elemento', 'error');
  };

  return (
    <motion.article layout {...evaporate} className="item vault">
      <header className="item-head">
        <span className="item-kind">{entry.kind === 'text' ? LABELS[smart?.type || 'text'] : LABELS[entry.kind]}</span>
        <span className="item-from"><HardDrive size={11} /> En este dispositivo · {new Date(entry.savedAt).toLocaleDateString()}</span>
      </header>
      {entry.kind === 'text' && <div className={`item-text ${smart?.type === 'env' ? 'mono' : ''}`}>{entry.text}</div>}
      {entry.kind === 'image' && preview && (
        <button className="item-media item-media-btn" onClick={open} aria-label="Abrir imagen">
          <img src={preview} alt={entry.name || ''} loading="lazy" />
        </button>
      )}
      {entry.kind === 'pdf' && (
        <button className="item-file item-file-btn" onClick={open} aria-label={`Abrir ${entry.name || 'PDF'}`}>
          <FileText size={28} />
          <div><strong>{entry.name}</strong><span>Toca para abrir</span></div>
        </button>
      )}
      <footer className="item-actions">
        <button className="btn btn-primary" onClick={open}><ExternalLink size={15} /> Abrir</button>
        {entry.kind !== 'pdf' && <button className="btn" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />} Copiar</button>}
        {entry.blob && <button className="btn" onClick={() => downloadBlob(entry.blob, entry.name)}><Download size={15} /> Descargar</button>}
        <span className="spacer" />
        <button className="icon-btn danger" onClick={async () => { await vault.remove(entry.id); onRemoved(); }} aria-label="Quitar del dispositivo" title="Quitar del dispositivo"><Trash2 size={16} /></button>
      </footer>
    </motion.article>
  );
}
