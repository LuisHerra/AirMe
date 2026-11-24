import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App.jsx';
import './styles.css';
import { installTapAnimations } from './lib/tap.js';

// Service worker (solo en producción): necesario para instalar airMe como app.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('/airme/sw.js', { scope: '/airme/' }).catch(() => {}));
}

installTapAnimations();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* reducedMotion="user": respeta prefers-reduced-motion en todas las animaciones */}
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.9 }}>
      <App />
    </MotionConfig>
  </StrictMode>
);
