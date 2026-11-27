import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUp, Paperclip, Flame, EyeOff, X, Loader2, FileText, Image as ImageIcon, Camera, FolderOpen } from 'lucide-react';
import { api, deviceKind } from '../lib/api.js';
import { looksSensitive, formatBytes } from '../lib/smart.js';
import * as drive from '../lib/drive.js';
import DriveIcon from './DriveIcon.jsx';
import { useToast } from './Toast.jsx';

const TTLS = [[600, '10 min'], [3600, '1 h'], [86400, '24 h']];
const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,application/pdf';
const MAX = 15 * 1024 * 1024;
const DRIVE_MAX = 5 * 1024 ** 3;   // por Drive: hasta 5 GB, cualquier tipo de archivo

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
  // Archivo grande u otro tipo → se sube a TU Drive y se manda el enlace (el envío normal sigue igual).
  const viaDrive = (f) => !ACCEPT.split(',').includes(f.type) || f.size > MAX;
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
      if (viaDrive(f)) {
        if (!drive.driveDisponible) {
          toast(`${f.name}: ${ACCEPT.split(',').includes(f.type) ? 'máximo 15 MB' : 'solo imágenes y PDF'}`, 'error'); continue;
        }
        if (f.size > DRIVE_MAX) { toast(`${f.name}: máximo 5 GB`, 'error'); continue; }
      }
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
      const pasos = files.length + (text.trim() ? 1 : 0);
      for (let i = 0; i < files.length; i++) {
        const f = files[i], avance = (p) => setProgress((i + p) / pasos);
        if (f.driveDoc || viaDrive(f)) {
          // Por Drive: el archivo vive en tu Drive; airMe solo lleva el enlace (que caduca como todo lo demás)
          const subido = f.driveDoc ? f.driveDoc : await drive.subir(f, f.name, avance);
          if (channelId) await drive.enlacePublico(subido.id);       // en un grupo, el resto tiene que poder abrirlo
          const { item } = await api.sendText(drive.mensajeEnlace({ ...subido, size: subido.size ?? f.size }), opts);
          onSent({ ...item, text: item.burnAfterRead || item.sensitive ? null : item.text });
        } else {
          onSent(await api.sendFile(f, opts, avance));
        }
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

  // Móvil: el clip abre una hoja con fuentes grandes (galería, cámara, archivos, Drive), como las apps nativas
  const movil = deviceKind() === 'mobile';
  const [hoja, setHoja] = useState(false);
  const galeriaRef = useRef(); const camaraRef = useRef();
  const desde = (ref) => { setHoja(false); ref.current.click(); };

  // «Desde Drive»: lo pequeño se baja y se manda como siempre; lo grande u otros tipos, como enlace de Drive
  const [eligiendo, setEligiendo] = useState(false);
  const desdeDrive = async () => {
    setHoja(false); setEligiendo(true);
    try {
      const docs = await drive.elegir();
      for (const d of docs) {
        if (ACCEPT.split(',').includes(d.mimeType) && d.sizeBytes && d.sizeBytes <= MAX) addFiles([await drive.descargar(d)]);
        else {
          const meta = await drive.info(d.id);
          setFiles((cur) => [...cur, { name: d.name, type: d.mimeType, size: Number(meta.size) || d.sizeBytes, driveDoc: meta }].slice(0, 6));
        }
      }
    } catch (e) { toast(e.message, 'error'); }
    finally { setEligiendo(false); }
  };

  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send(); }
  };

  return (
    <div className="composer-wrap">
      <AnimatePresence>
        {hoja && (
          <motion.div className="sheet-backdrop sheet-abajo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setHoja(false)}>
            <motion.div className="sheet adjuntar" role="dialog" aria-label="Adjuntar"
              initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} onClick={(e) => e.stopPropagation()}>
              <span className="tirador" aria-hidden="true" />
              <button className="fuente" onClick={() => desde(galeriaRef)}><span className="fuente-ico"><ImageIcon size={22} /></span>Galería<small>Fotos de tu móvil</small></button>
              <button className="fuente" onClick={() => desde(camaraRef)}><span className="fuente-ico"><Camera size={22} /></span>Cámara<small>Haz una foto ahora</small></button>
              <button className="fuente" onClick={() => desde(inputRef)}><span className="fuente-ico"><FolderOpen size={22} /></span>Archivos<small>{drive.driveDisponible ? 'PDF, vídeos y lo que sea' : 'PDF e imágenes'}</small></button>
              {drive.pickerDisponible && (
                <button className="fuente" onClick={desdeDrive}><span className="fuente-ico drive"><DriveIcon size={24} /></span>Google Drive<small>De tu Drive, sin descargar</small></button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div layout className="composer" data-tour="composer">
        <AnimatePresence initial={false}>
          {files.length > 0 && (
            <motion.div className="chips" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              {files.map((f, i) => (
                <motion.span layout key={f.name + i} className={`file-chip ${f.driveDoc || viaDrive(f) ? 'via-drive' : ''}`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                  {f.driveDoc ? <DriveIcon size={16} /> : f.type?.startsWith('image/') && !viaDrive(f) ? <img src={URL.createObjectURL(f)} alt="" /> : <FileText size={16} />}
                  <span>{f.name}<small>{formatBytes(f.size)}{f.driveDoc || viaDrive(f) ? ' · por Drive' : ''}</small></span>
                  <button onClick={() => setFiles((l) => l.filter((_, j) => j !== i))} aria-label="Quitar"><X size={13} /></button>
                </motion.span>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="composer-row">
          <button className="icon-btn" onClick={() => (movil ? setHoja(true) : inputRef.current.click())} aria-label="Adjuntar" title="Imagen o PDF">
            {eligiendo ? <Loader2 className="spin" size={18} /> : <Paperclip size={18} />}
          </button>
          <input ref={galeriaRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles([...e.target.files]); e.target.value = ''; }} />
          <input ref={camaraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles([...e.target.files]); e.target.value = ''; }} />
          {drive.pickerDisponible && !movil && (
            <button className="icon-btn" onClick={desdeDrive} disabled={eligiendo} aria-label="Mandar desde Google Drive" title="Desde Google Drive">
              {eligiendo ? <Loader2 className="spin" size={18} /> : <DriveIcon size={18} />}
            </button>
          )}
          <input ref={inputRef} type="file" accept={drive.driveDisponible ? undefined : ACCEPT} multiple hidden onChange={(e) => { addFiles([...e.target.files]); e.target.value = ''; }} />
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
