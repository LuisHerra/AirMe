// Micro-animación de iconos al pulsar. Un único listener delegado: al pulsar un botón o enlace,
// su icono (SVG de lucide) recibe la clase `tap`; el CSS decide la animación según el icono
// (.lucide-wind → ráfaga, .lucide-trash-2 → sacudida…). Se reinicia en cada pulsación.
export function installTapAnimations() {
  const onDown = (e) => {
    const host = e.target.closest?.('button, a, [role="tab"]');
    if (!host || host.disabled) return;
    const svg = host.querySelector('svg.lucide');
    if (!svg) return;
    svg.classList.remove('tap');
    void svg.getBoundingClientRect(); // reflow → reinicia la animación
    svg.classList.add('tap');
  };
  const onEnd = (e) => e.target.classList?.contains('tap') && e.target.classList.remove('tap');
  document.addEventListener('pointerdown', onDown, { passive: true });
  document.addEventListener('animationend', onEnd);
}
