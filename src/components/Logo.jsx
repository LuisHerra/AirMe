const SRC = `${import.meta.env.BASE_URL}brand/logo.webp`;

/** Logo Koko (K de pinceladas). `size` = alto en px; el ancho sale de la proporción (~1.65:1). */
export default function Logo({ size = 28, withText = false }) {
  return (
    <span className="logo">
      <img className="logo-mark" src={SRC} alt={withText ? '' : 'airMe'} height={size} width={Math.round(size * 1.655)} decoding="async" />
      {withText && <span className="logo-text">air<b>Me</b></span>}
    </span>
  );
}
