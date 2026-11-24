import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Copy, Check, Download, Trash2, FileText, ExternalLink } from 'lucide-react';
import { vault } from '../lib/vault.js';
import { analyze, LABELS, copyText, copyImage, downloadBlob } from '../lib/smart.js';
import { evaporate } from './ItemCard.jsx';
import { useToast } from './Toast.jsx';

export default function VaultCard({ entry, onRemoved }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const smart = useMemo(() => (entry.text ? analyze(entry.text) : null), [entry.text]);
  const preview = useMemo(() => (entry.blob && entry.kind === 'image' ? URL.createObjectURL(entry.blob) : null), [entry]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const copy = async () => {
    const ok = entry.kind === 'image' ? await copyImage(entry.blob) : await copyText(entry.text);
    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1400); toast('Copiado', 'accent'); }
  };

  return (
    <motion.article layout {...evaporate} className="item vault">
      <header className="item-head">
        <span className="item-kind">{entry.kind === 'text' ? LABELS[smart?.type || 'text'] : LABELS[entry.kind]}</span>
        <span className="item-from">Guardado {new Date(entry.savedAt).toLocaleDateString()}</span>
      </header>
      {entry.kind === 'text' && <div className={`item-text ${smart?.type === 'env' ? 'mono' : ''}`}>{entry.text}</div>}
      {entry.kind === 'image' && preview && <div className="item-media"><img src={preview} alt={entry.name || ''} loading="lazy" /></div>}
      {entry.kind === 'pdf' && <div className="item-file"><FileText size={28} /><div><strong>{entry.name}</strong></div></div>}
      <footer className="item-actions">
        {smart?.type === 'link' && <a className="btn" href={smart.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Abrir</a>}
        {entry.kind !== 'pdf' && <button className="btn btn-primary" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />} Copiar</button>}
        {entry.blob && <button className="btn" onClick={() => downloadBlob(entry.blob, entry.name)}><Download size={15} /> Descargar</button>}
        <span className="spacer" />
        <button className="icon-btn danger" onClick={async () => { await vault.remove(entry.id); onRemoved(); }} aria-label="Quitar"><Trash2 size={16} /></button>
      </footer>
    </motion.article>
  );
}
