import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Monitor, Smartphone, ArrowRight, Loader2, UserRound, Users, PenLine, Send, Wind } from 'lucide-react';
import { api, deviceKind } from '../lib/api.js';
import { loginUrl } from '../lib/account.js';
import Logo from './Logo.jsx';
import ThemeToggle from './ThemeToggle.jsx';

const stagger = { animate: { transition: { staggerChildren: 0.07, delayChildren: 0.1 } } };
const rise = {
  initial: { opacity: 0, y: 18, filter: 'blur(8px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
};

export default function Pairing({ onPaired, initialError, invite }) {
  const isMobile = deviceKind() === 'mobile';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  const create = async () => {
    setBusy(true); setError(null);
    try { await api.createChannel(); await onPaired(); }
    catch (e) { setError(e.message); setBusy(false); }
  };

  return (
    <motion.main
      className="pairing"
      variants={stagger}
      initial="initial"
      animate="animate"
      exit={{ opacity: 0, scale: 0.98, filter: 'blur(10px)', transition: { duration: 0.25 } }}
    >
      <div className="corner-actions"><ThemeToggle /></div>
      <motion.div variants={rise} className="pairing-brand"><Logo size={64} /></motion.div>
      <motion.h1 variants={rise} className="pairing-title">
        Lo que mandas <span className="grad">se evapora</span>.
      </motion.h1>
      <motion.p variants={rise} className="pairing-sub">
        Texto, imágenes y PDF del móvil al ordenador. Sin cuentas, sin nube: todo caduca.
      </motion.p>

      {/* Cómo funciona, integrado en la propia página */}
      <motion.ol variants={rise} className="how" aria-label="Cómo funciona">
        <li><PenLine size={18} /><strong>Escribe o arrastra</strong>texto, imagen o PDF</li>
        <li className="how-sep" aria-hidden="true" />
        <li><Send size={18} /><strong>Llega al instante</strong>a tu otro dispositivo</li>
        <li className="how-sep" aria-hidden="true" />
        <li><Wind size={18} /><strong>Y se evapora</strong>caduca sola</li>
      </motion.ol>

      {invite && (
        <motion.div variants={rise} className="invite-banner">
          <span className="card-icon"><Users size={18} /></span>
          <span>
            Te han invitado a <strong>«{invite.name}»</strong> · {invite.members} miembro{invite.members === 1 ? '' : 's'}.
            <br />Inicia sesión con Koko Account para unirte.
          </span>
        </motion.div>
      )}

      <motion.div variants={rise} className="pairing-cards">
        <a className="card card-action card-account" href={loginUrl()}>
          <span className="card-icon"><UserRound size={20} /></span>
          <span className="card-body">
            <strong>Entrar con Koko Account</strong>
            <span>Tus dispositivos quedan enlazados para siempre, sin QR. Y desbloquea los enlaces grupales.</span>
          </span>
          <ArrowRight size={18} />
        </a>

        <div className="or"><span>o sin cuenta, temporal</span></div>

        <button className="card card-action" onClick={create} disabled={busy}>
          <span className="card-icon"><Monitor size={20} /></span>
          <span className="card-body">
            <strong>{isMobile ? 'Empezar aquí' : 'Usar este ordenador'}</strong>
            <span>Crea un canal y muestra un QR para enlazar tu móvil.</span>
          </span>
          {busy ? <Loader2 className="spin" size={18} /> : <ArrowRight size={18} />}
        </button>

        <CodeEntry onPaired={onPaired} setError={setError} autoFocus={isMobile} />
      </motion.div>

      {error && (
        <motion.p className="pairing-error" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
          {error}
        </motion.p>
      )}
    </motion.main>
  );
}

function CodeEntry({ onPaired, setError, autoFocus }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef();
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

  const submit = async (e) => {
    e.preventDefault();
    if (clean.length !== 8) return;
    setBusy(true); setError(null);
    try { await api.pair(clean); await onPaired(); }
    catch (err) { setError(err.message); setBusy(false); ref.current?.select(); }
  };

  return (
    <form className="card card-code" onSubmit={submit}>
      <span className="card-icon"><Smartphone size={20} /></span>
      <span className="card-body">
        <strong>Tengo un código</strong>
        <span>Escanea el QR con la cámara o escribe el código.</span>
        <span className="code-row">
          <input
            ref={ref}
            className="code-input"
            value={clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean}
            onChange={(e) => setCode(e.target.value)}
            placeholder="XXXX-XXXX"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus={autoFocus}
            aria-label="Código de emparejamiento"
          />
          <button className="btn btn-primary" disabled={clean.length !== 8 || busy}>
            {busy ? <Loader2 className="spin" size={16} /> : 'Unir'}
          </button>
        </span>
      </span>
    </form>
  );
}
