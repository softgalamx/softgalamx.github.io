#!/usr/bin/env node
// Genera una ficha ligera por prenda en naroa-boutique/p/<id>.html con su foto en las etiquetas og:
// Al mandar ese enlace por WhatsApp, el chat muestra la foto y el nombre de la prenda, y al abrirlo
// redirige al catálogo con la prenda abierta. También escribe p/ids.json para que el catálogo sepa
// qué prendas tienen ficha.
//
//   node tools/fichas-naroa.mjs          (correr después de cambiar naroa-boutique/data.json)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SLUG = 'naroa-boutique';
const reg = JSON.parse(readFileSync(join(RAIZ, 'tiendas.json'), 'utf8'));
const base = (reg.baseUrl || '').replace(/\/?$/, '/') + SLUG + '/';
const data = JSON.parse(readFileSync(join(RAIZ, SLUG, 'data.json'), 'utf8'));
const S = data.store || {};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const abs = (u) => (/^https?:\/\//i.test(u) ? u : base + String(u || 'img/icon-512.png').replace(/^\.?\//, ''));
const money = (v) => '$' + Number(v).toLocaleString('es-MX');

const dir = join(RAIZ, SLUG, 'p');
mkdirSync(dir, { recursive: true });
for (const f of readdirSync(dir)) if (f.endsWith('.html')) rmSync(join(dir, f));

const ids = [];
for (const p of data.products || []) {
  if (p.active === false || !/^[A-Za-z0-9_-]+$/.test(String(p.id))) continue;
  const foto = abs((p.photos && p.photos[0]) || '');
  const precio = p.price === '' || p.price == null ? 'Precio por WhatsApp' : money(p.price) + ' MXN';
  const desc = [p.collection, p.colors, precio].filter(Boolean).join(' · ');
  const destino = '../#' + encodeURIComponent(p.id);
  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<title>${esc(p.name)} · ${esc(S.name || 'Naroa Boutique')}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:type" content="product">
<meta property="og:site_name" content="${esc(S.name || 'Naroa Boutique')}">
<meta property="og:title" content="${esc(p.name)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(foto)}">
<meta property="og:url" content="${esc(base + 'p/' + p.id + '.html')}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${esc(destino)}">
<link rel="canonical" href="${esc(base + '#' + p.id)}">
</head><body style="font-family:system-ui;text-align:center;padding:40px">
<p><a href="${esc(destino)}">Ver ${esc(p.name)} en el catálogo</a></p>
<script>location.replace(${JSON.stringify(destino)})</script>
</body></html>
`;
  writeFileSync(join(dir, p.id + '.html'), html);
  ids.push(p.id);
}
writeFileSync(join(dir, 'ids.json'), JSON.stringify(ids));
console.log(`Fichas generadas: ${ids.length} en ${SLUG}/p/`);
