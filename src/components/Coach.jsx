import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { markGuideSeen } from '../lib/guide.js';

// Recorrido integrado: resalta elementos reales de la interfaz (data-tour="…") y explica cada uno.
const STEPS = [
  { target: 'composer', title: 'Escribe aquí', body: 'Texto, una imagen pegada con Ctrl+V o un PDF arrastrado a la ventana. Llega al instante a tus otros dispositivos.' },
  { target: 'ttl', title: 'Todo caduca', body: 'Elige cuánto dura: 10 min, 1 h o 24 h. «Al leer» se borra en cuanto lo abren; «Sensible» llega difuminado.' },
  { target: 'feed', title: 'Lo que está en el aire', body: 'Aquí aparece lo que envías y recibes: enlaces para abrir, códigos para copiar… y se evapora al caducar.' },
  { target: 'channels', title: 'Tus canales', body: 'Tu canal y tus grupos. Con Koko Account tus dispositivos quedan enlazados para siempre y puedes compartir con otras personas.' },
  { target: 'devices', title: 'Enlaza el móvil', body: 'Escanea el QR con la cámara del móvil y quedan conectados.' },
];

const PAD = 8;
const BUBBLE_W = 300;

function findTarget(name) {
  return [...document.querySelectorAll(`[data-tour~="${name}"]`)].find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

export default function Coach({ onDone }) {
  // Solo los pasos cuyo elemento está visible en este tamaño de pantalla.
  const steps = useMemo(() => STEPS.filter((s) => findTarget(s.target)), []);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const step = steps[i];
  const last = i === steps.length - 1;

  const finish = useCallback(() => { markGuideSeen(); onDone(); }, [onDone]);

  const measure = useCallback(() => {
    const el = step && findTarget(step.target);
    if (!el) return;
    const r = el.getBoundingClientRect();
    // Recortar a la ventana (el feed puede ser más alto que la pantalla).
    const top = Math.max(r.top, 8), bottom = Math.min(r.bottom, innerHeight - 8);
    setRect({ top: top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: Math.max(bottom - top, 40) + PAD * 2 });
  }, [step]);

  useLayoutEffect(() => {
    const el = step && findTarget(step.target);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    measure();
    const t = setTimeout(measure, 350); // tras el scroll suave
    return () => clearTimeout(t);
  }, [step, measure]);

  useEffect(() => {
    addEventListener('resize', measure);
    addEventListener('scroll', measure, true);
    const onKey = (e) => {
      if (e.key === 'Escape') finish();
      if (e.key === 'ArrowRight' || e.key === 'Enter') last ? finish() : setI((n) => n + 1);
      if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    addEventListener('keydown', onKey);
    return () => {
      removeEventListener('resize', measure);
      removeEventListener('scroll', measure, true);
      removeEventListener('keydown', onKey);
    };
  }, [measure, finish, last]);

  useEffect(() => { if (!steps.length) finish(); }, [steps.length, finish]);
  if (!step || !rect) return null;

  // Texto debajo del elemento si cabe; si no, encima. Centrado horizontalmente y dentro de la ventana.
  const below = rect.top + rect.height + 190 < innerHeight;
  const bubbleLeft = Math.min(Math.max(rect.left + rect.width / 2 - BUBBLE_W / 2, 12), innerWidth - BUBBLE_W - 12);
  // Siempre por `top`; si va encima, CSS la sube su propia altura (translate: 0 -100%).
  const bubbleTop = below ? rect.top + rect.height + 14 : rect.top - 14;
  const arrowLeft = Math.min(Math.max(rect.left + rect.width / 2 - bubbleLeft, 20), BUBBLE_W - 20);
  const spring = { type: 'spring', stiffness: 260, damping: 32 };

  return (
    <div className="coach" role="dialog" aria-label="Recorrido por airMe">
      {/* Bloquea clics fuera mientras dura el recorrido */}
      <div className="coach-catch" onClick={() => (last ? finish() : setI(i + 1))} />

      <motion.div
        className="coach-spot"
        initial={{ opacity: 0, ...rect }}
        animate={{ opacity: 1, ...rect }}
        transition={spring}
      />

      <motion.div
        className={`coach-bubble ${below ? 'below' : 'above'}`}
        style={{ width: BUBBLE_W, '--arrow': `${arrowLeft}px` }}
        initial={{ opacity: 0, y: below ? -6 : 6, left: bubbleLeft, top: bubbleTop }}
        animate={{ opacity: 1, y: 0, left: bubbleLeft, top: bubbleTop }}
        transition={spring}
      >
        <motion.div key={i} initial={{ opacity: 0, filter: 'blur(4px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 0.25 }}>
          <span className="coach-count">{i + 1} de {steps.length}</span>
          <strong>{step.title}</strong>
          <p>{step.body}</p>
        </motion.div>
        <div className="coach-actions">
          {!last && <button className="link-btn small" onClick={finish}>Saltar</button>}
          <button className="btn btn-primary btn-sm" onClick={() => (last ? finish() : setI(i + 1))} autoFocus>
            {last ? 'Entendido' : 'Siguiente'} {!last && <ArrowRight size={14} />}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
