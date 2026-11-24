import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, Paperclip, Flame, EyeOff, X, Loader2, FileText } from 'lucide-react';
import { api } from '../lib/api.js';
import { looksSensitive, formatBytes } from '../lib/smart.js';
import { useToast } from './Toast.jsx';

const TTLS = [[600, '10 min'], [3600, '1 h'], [86400, '24 h']];
const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,application/pdf';
const MAX = 15 * 1024 * 1024;

/** "Compartir con airMe" (share_target del manifest): llega como ?title=&text=&url= y se precarga aquí. */
function takeShared() {
  const url = new URL(location.href);
  const parts = ['title', 'text', 'url'].map((k) => url.searchParams.get(k)).filter(Boolean);
  if (!parts.length) return '';
  ['title', 'text', 'url', 'source'].forEach((k) => url.searchParams.delete(k));
  history.replaceState(null, '', url);
  return [...new Set(parts)].join('\n');
}

export default function Composer({ channelId, target, onSent, dropped, clearDropped }) {
  const toast = useToast();
  const [text, setText] = useState(takeShared);
  const [files, setFiles] = useState([]);
  const [ttl, setTtl] = useState(3600);
  const [burn, setBurn] = useState(false);
  const [sensitive, setSensitive] = useState(false);
  const [progress, setProgress] = useState(null);
  const inputRef = useRef();
  const areaRef = useRef();
  const sending = progress !== null;

  const addFiles = (list) => {
    const ok = [];
    for (const f of list) {
      if (!ACCEPT.split(',').includes(f.type)) { toast(`${f.name}: solo imágenes y PDF`, 'error'); continue; }
      if (f.size > MAX) { toast(`${f.name}: máximo 15 MB`, 'error'); continue; }
      ok.push(f);
    }
    if (ok.length) setFiles((cur) => [...cur, ...ok].slice(0, 6));
  };

  useEffect(() => { if (dropped) { addFiles(dropped); clearDropped(); } }, [dropped]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sugerir "sensible" si el texto parece un secreto.
  const suggestSensitive = !sensitive && text && looksSensitive(text);

  const onPaste = (e) => {
    const pasted = [...e.clipboardData.files];
    if (pasted.length) { e.preventDefault(); addFiles(pasted); }
  };

  const send = async () => {
    if (sending || (!text.trim() && !files.length)) return;
    const opts = { ttl, burnAfterRead: burn, sensitive, channelId: channelId || undefined };
    setProgress(0);
    try {
      for (let i = 0; i < files.length; i++) {
        const item = await api.sendFile(files[i], opts, (p) => setProgress((i + p) / (files.length + (text.trim() ? 1 : 0))));
        onSent(item);
      }
      if (text.trim()) {
        const { item } = await api.sendText(text, opts);
        onSent({ ...item, text: item.burnAfterRead || item.sensitive ? null : item.text });
      }
      setText(''); setFiles([]); setBurn(false); setSensitive(false);
      areaRef.current?.focus();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setProgress(null);
    }
  };

  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send(); }
  };

  return (
    <div className="composer-wrap">
      <motion.div layout className="composer" data-tour="composer">
        <AnimatePresence initial={false}>
          {files.length > 0 && (
            <motion.div className="chips" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              {files.map((f, i) => (
                <motion.span layout key={f.name + i} className="file-chip" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                  {f.type.startsWith('image/') ? <img src={URL.createObjectURL(f)} alt="" /> : <FileText size={16} />}
                  <span>{f.name}<small>{formatBytes(f.size)}</small></span>
                  <button onClick={() => setFiles((l) => l.filter((_, j) => j !== i))} aria-label="Quitar"><X size={13} /></button>
                </motion.span>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="composer-row">
          <button className="icon-btn" onClick={() => inputRef.current.click()} aria-label="Adjuntar imagen o PDF" title="Imagen o PDF">
            <Paperclip size={18} />
          </button>
          <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { addFiles([...e.target.files]); e.target.value = ''; }} />
          <textarea
            ref={areaRef}
            className={`composer-input ${sensitive ? 'masked' : ''}`}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            onPaste={onPaste}
            placeholder={target ? `Enviar a «${target}»…` : 'Escribe o pega algo…'}
            maxLength={20000}
          />
          <motion.button
            className="send"
            onClick={send}
            disabled={sending || (!text.trim() && !files.length)}
            whileTap={{ scale: 0.9 }}
            aria-label="Enviar"
          >
            {sending ? <Loader2 className="spin" size={18} /> : <ArrowUp size={18} />}
            {sending && <span className="send-progress" style={{ '--p': progress }} />}
          </motion.button>
        </div>

        <div className="composer-opts" data-tour="ttl">
          <div className="seg" role="radiogroup" aria-label="Caducidad">
            {TTLS.map(([v, l]) => (
              <button key={v} role="radio" aria-checked={ttl === v} className={ttl === v ? 'on' : ''} onClick={() => setTtl(v)}>
                {ttl === v && <motion.span layoutId="ttl-pill" className="seg-pill" />}
                <span>{l}</span>
              </button>
            ))}
          </div>
          <button className={`toggle ${burn ? 'on burn' : ''}`} onClick={() => setBurn(!burn)} aria-pressed={burn}>
            <Flame size={14} /> Al leer
          </button>
          <button className={`toggle ${sensitive ? 'on sensitive' : ''} ${suggestSensitive ? 'hint' : ''}`} onClick={() => setSensitive(!sensitive)} aria-pressed={sensitive}>
            <EyeOff size={14} /> Sensible
          </button>
        </div>
      </motion.div>
    </div>
  );
}
