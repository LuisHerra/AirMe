import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Se sirve dentro de KokoPortfolio en /airme/ y habla con la API del mismo dominio (/api/airme).
// En desarrollo, /api se redirige al `astro dev` del portfolio (puerto 4321).
export default defineConfig({
  base: '/airme/',
  plugins: [react()],
  server: {
    port: 5180,
    host: true, // accesible desde el móvil en la red local
    proxy: { '/api': 'http://localhost:4321' },
  },
});
