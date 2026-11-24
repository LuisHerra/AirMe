#!/usr/bin/env node
/**
 * build-for-portfolio.js — compila airMe y lo publica dentro de KokoPortfolio.
 *
 * Uso:  node build-for-portfolio.js [--portfolio-path ../KokoPortfolio] [--skip-build]
 *
 *   1. `vite build` (base: /airme/)
 *   2. dist/ → KokoPortfolio/public/airme/   (limpia los hashes antiguos)
 *   3. Regenera KokoPortfolio/src/pages/airme.astro con el <head>/<body> reales de Vite
 *
 * La API NO vive aquí: está en KokoPortfolio/src/pages/api/airme (contrato en docs/airme-api.md).
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = args.indexOf('--portfolio-path');
const PORTFOLIO = path.resolve(__dirname, flag !== -1 ? args[flag + 1] : '../KokoPortfolio');
const DIST = path.join(__dirname, 'dist');
const PUBLIC = path.join(PORTFOLIO, 'public', 'airme');
const PAGE = path.join(PORTFOLIO, 'src', 'pages', 'airme.astro');

if (!fs.existsSync(path.join(PORTFOLIO, 'astro.config.mjs'))) {
  console.error(`✖ No encuentro KokoPortfolio en ${PORTFOLIO}`);
  process.exit(1);
}

console.log('\n☁  airMe → KokoPortfolio\n');

if (!args.includes('--skip-build')) {
  console.log('1/3 Compilando…');
  execSync('npm run build', { cwd: __dirname, stdio: 'inherit' });
}

console.log('2/3 Copiando dist → public/airme');
fs.rmSync(PUBLIC, { recursive: true, force: true });
fs.cpSync(DIST, PUBLIC, { recursive: true });

console.log('3/3 Generando src/pages/airme.astro');
const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf-8');
const head = html.match(/<head>([\s\S]*?)<\/head>/)?.[1];
const body = html.match(/<body>([\s\S]*?)<\/body>/)?.[1];
if (!head || !body) {
  console.error('✖ No se pudo extraer <head>/<body> de dist/index.html');
  process.exit(1);
}

fs.writeFileSync(PAGE, `---
// airMe — puente efímero entre dispositivos. Accesible en /airme
// ⚠️  Autogenerado por AirMe/build-for-portfolio.js — no editar a mano.
---
<!doctype html>
<html lang="es">
  <head>${head}</head>
  <body>${body}</body>
</html>
`, 'utf-8');

console.log('\n✔ Listo: /airme en KokoPortfolio\n');
