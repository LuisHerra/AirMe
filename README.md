# airMe

Puente efímero entre tus dispositivos: mándate **texto, imágenes y PDF** del móvil al ordenador. No hace falta cuenta y todo caduca.

- **Emparejamiento por QR:** el ordenador crea un canal y el móvil escanea el código (8 caracteres, un solo uso, válido 5 min).
- **Caducidad visible:** 10 min, 1 h o 24 h, con un anillo de cuenta atrás hecho solo con CSS.
- **Al leer:** el contenido se borra del servidor en cuanto lo abre el otro dispositivo.
- **Sensible:** se envía difuminado y se borra del servidor al copiarlo. Se sugiere solo cuando el texto parece un secreto.
- **Acciones inteligentes:** según lo que llegue se ofrece abrir el enlace, copiar el código OTP, mostrar variables `.env` o comandos en monoespaciado, copiar una imagen como imagen o descargar el PDF.
- **Copia local:** "Guardar" lo pasa a IndexedDB de ese dispositivo. El servidor nunca es el almacén.

## Estructura

```
AirMe/
├─ src/
│  ├─ lib/        api.js (cliente), vault.js (IndexedDB), smart.js (detección), useItems.js (polling)
│  └─ components/ Pairing, Main, Composer, ItemCard, VaultCard, QrSheet, Toast, Aurora, Logo
├─ build-for-portfolio.js
└─ vite.config.js (base /airme/, proxy /api → :4321)
```

El **backend** vive en `KokoPortfolio/src/pages/api/airme`, porque es lo que despliega Vercel. Usa Supabase (tablas `airme_*` y el bucket privado `airme`). El contrato está en `KokoPortfolio/docs/airme-api.md`.

## Desarrollo

```bash
# 1. backend: en KokoPortfolio
npm run dev            # astro en :4321

# 2. frontend: aquí
npm install
npm run dev            # vite en :5180 (accesible desde el móvil en la LAN)
```

## Publicar en el portfolio

```bash
npm run portfolio      # build → KokoPortfolio/public/airme + src/pages/airme.astro
```
