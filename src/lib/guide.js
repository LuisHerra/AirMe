// Estado de la guía de bienvenida (separado del componente para poder cargarlo en diferido).
const KEY = 'airme.guideSeen';
export const guideSeen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } };
export const markGuideSeen = () => { try { localStorage.setItem(KEY, '1'); } catch {} };
