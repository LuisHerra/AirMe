import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check, ImageIcon, Loader2, ShieldCheck, X } from 'lucide-react';
import { getSession, loginUrl } from '../lib/account.js';
import Logo from './Logo.jsx';
import Aurora from './Aurora.jsx';

/**
 * Autorizar una app de escritorio del entorno Koko (p. ej. Kroma) a usar tu airMe, estilo OAuth para apps nativas:
 *   /airme/?autorizar=kroma&state=<aleatorio>&port=<puerto local>
 * 1. Sin sesión de Koko Account → login del portfolio, que vuelve aquí.
 * 2. Con sesión → pantalla de permiso. Al aceptar se vincula un dispositivo nuevo al canal personal
 *    (POST /account/link, la API de siempre) y su token se entrega SOLO a 127.0.0.1:<puerto> con un POST.
 */
const APPS = {
  kroma: { nombre: 'Kroma', logo: `${import.meta.env.BASE_URL}brand/kroma.webp`, desc: 'Estudio de vídeo con IA', permiso: 'Ver las fotos que te mandas a airMe para recortarlas' },
};

export function leerPeticion() {
  const q = new URLSearchParams(location.search);
  const app = APPS[q.get('autorizar')];
  const state = q.get('state') || '';
  const port = Number(q.get('port'));
  if (!app || !/^[A-Za-z0-9_-]{16,128}$/.test(state) || !Number.isInteger(port) || port < 1024 || port > 65535) return null;
  return { id: q.get('autorizar'), app, state, port };
}

export default function Autorizar({ peticion }) {
  const { app, state, port } = peticion;
  const [fase, setFase] = useState('cargando'); // cargando | permiso | enviando | hecho | error
  const [cuenta, setCuenta] = useState(null);
  const [error, setError] = useState('');
  const form = useRef();

  useEffect(() => {
    getSession().then((s) => {
      if (!s) { location.href = loginUrl(); return; }      // vuelve aquí con los mismos parámetros
      setCuenta(s); setFase('permiso');
    });
  }, []);

  const permitir = async () => {
    setFase('enviando'); setError('');
    try {
      const s = (await getSession()) || cuenta;
      const res = await fetch('/api/airme/account/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.access_token}` },
        body: JSON.stringify({ label: app.nombre, kind: 'desktop' }),   // sin mergeToken: no toca el canal de este navegador
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error?.message || `Error ${res.status}`);
      form.current.token.value = data.deviceToken;
      form.current.submit();                                // navegación POST a la app local: el token no queda en la URL
      setFase('hecho');
    } catch (e) { setError(e.message); setFase('permiso'); }
  };

  const nombreCuenta = cuenta?.user?.user_metadata?.full_name || cuenta?.user?.email || 'tu Koko Account';

  return (
    <>
      <Aurora />
      <motion.main className="pairing autorizar" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <div className="autorizar-logos">
          {app.logo ? <img className="autorizar-app-logo" src={app.logo} alt={app.nombre} width="56" height="56" />
            : <span className="autorizar-app">{app.nombre[0]}</span>}
          <span className="autorizar-enlace" aria-hidden="true"><ArrowRight size={16} /></span>
          <Logo size={44} />
        </div>
        {fase === 'cargando' && <Loader2 className="spin" size={22} />}
        {(fase === 'permiso' || fase === 'enviando') && (
          <>
            <h1 className="pairing-title"><span className="grad">{app.nombre}</span> quiere usar tu airMe</h1>
            <p className="pairing-sub">{app.desc} · del entorno Koko</p>
            <ul className="autorizar-lista">
              <li><ImageIcon size={18} />{app.permiso}</li>
              <li><ShieldCheck size={18} />Aparecerá como dispositivo «{app.nombre}» en tu canal y puedes quitarlo cuando quieras</li>
            </ul>
            <p className="muted small">Con la cuenta <b>{nombreCuenta}</b></p>
            <div className="autorizar-botones">
              <button className="btn" onClick={() => window.close()} disabled={fase === 'enviando'}><X size={16} /> Cancelar</button>
              <button className="btn btn-primary" onClick={permitir} disabled={fase === 'enviando'}>
                {fase === 'enviando' ? <Loader2 className="spin" size={16} /> : <Check size={16} />} Permitir
              </button>
            </div>
            {error && <p className="pairing-error">{error}</p>}
          </>
        )}
        {fase === 'hecho' && <h1 className="pairing-title">Listo. Vuelve a <span className="grad">{app.nombre}</span>.</h1>}
        {/* destino fijo: solo el propio ordenador (127.0.0.1), nunca otro host */}
        <form ref={form} method="POST" action={`http://127.0.0.1:${port}/api/airme/callback`} hidden>
          <input name="state" defaultValue={state} />
          <input name="token" defaultValue="" />
        </form>
      </motion.main>
    </>
  );
}
