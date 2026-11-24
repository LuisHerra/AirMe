import { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import { X, RefreshCw } from 'lucide-react';
import { api } from '../lib/api.js';
import { useNow } from '../lib/useItems.js';
import { formatRemaining } from '../lib/smart.js';

export default function QrSheet({ channel, onClose }) {
  const [code, setCode] = useState(
    channel.pairCode ? { pairCode: channel.pairCode, pairCodeExpiresAt: channel.pairCodeExpiresAt } : null
  );
  const [qr, setQr] = useState(null);
  const now = useNow();

  const regenerate = useCallback(async () => {
    setQr(null);
    setCode(await api.newPairCode());
  }, []);

  useEffect(() => { if (!code) regenerate(); }, [code, regenerate]);

  const remaining = code ? new Date(code.pairCodeExpiresAt) - now : 0;
  const expired = code && remaining <= 0;

  useEffect(() => {
    if (!code) return;
    const url = `${location.origin}/airme/?pair=${code.pairCode}`;
    QRCode.toDataURL(url, { margin: 1, width: 440, color: { dark: '#07080cff', light: '#ffffffff' } }).then(setQr);
  }, [code]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pretty = code ? `${code.pairCode.slice(0, 4)}-${code.pairCode.slice(4)}` : '····-····';

  return (
    <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="sheet"
        role="dialog"
        aria-label="Enlazar dispositivo"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 24, scale: 0.97, transition: { duration: 0.18 } }}
      >
        <button className="icon-btn sheet-close" onClick={onClose} aria-label="Cerrar"><X size={18} /></button>
        <h2>Enlaza tu móvil</h2>
        <p className="muted">Escanéalo con la cámara. El código sirve una vez y caduca en 5 minutos.</p>

        <div className={`qr ${expired ? 'qr-expired' : ''}`}>
          {qr ? (
            <motion.img key={qr} src={qr} alt="Código QR de emparejamiento" initial={{ opacity: 0, scale: 0.94, filter: 'blur(6px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} />
          ) : (
            <div className="qr-skeleton" />
          )}
          {expired && (
            <button className="btn btn-primary qr-refresh" onClick={regenerate}><RefreshCw size={16} /> Nuevo código</button>
          )}
        </div>

        <div className="pair-code" aria-label="Código">{pretty}</div>
        <p className="muted small">
          {expired ? 'Caducado' : `Caduca en ${formatRemaining(remaining)}`} ·{' '}
          <button className="link-btn" onClick={regenerate}>generar otro</button>
        </p>
        <div className="waiting"><span className="pulse" /> Esperando dispositivo…</div>
      </motion.div>
    </motion.div>
  );
}
