import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* reducedMotion="user": respeta prefers-reduced-motion en todas las animaciones */}
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.9 }}>
      <App />
    </MotionConfig>
  </StrictMode>
);
