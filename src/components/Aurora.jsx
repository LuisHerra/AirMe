// Fondo ambiental: degradado de malla con movimiento lento (todo en CSS, sin WebGL ni JS por frame).
export default function Aurora() {
  return (
    <div className="aurora" aria-hidden="true">
      <div className="aurora-grain" />
    </div>
  );
}
