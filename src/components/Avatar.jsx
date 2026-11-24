import { useState } from 'react';

/** Foto de perfil de Koko Account; si no hay o no carga, la inicial sobre el acento. */
export default function Avatar({ name, src, size = 28 }) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.45) };
  if (src && !failed) {
    return (
      <img
        className="avatar avatar-img"
        src={src}
        alt=""
        style={style}
        referrerPolicy="no-referrer"
        decoding="async"
        onError={() => setFailed(true)}
      />
    );
  }
  return <span className="avatar" style={style} aria-hidden="true">{(name || '?').slice(0, 1).toUpperCase()}</span>;
}
