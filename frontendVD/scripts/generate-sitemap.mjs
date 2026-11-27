/**
 * Genera dist/sitemap.xml después de `vite build`.
 * Si la API no responde, deja al menos las rutas públicas estáticas.
 */
import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = (process.env.VITE_SITE_URL || 'https://variedadesdanii.com').replace(/\/$/, '');
const API_URL = (process.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const DIST = path.resolve('dist');

const staticRoutes = [
  { loc: '/', priority: '1.0', changefreq: 'weekly' },
  { loc: '/catalogo', priority: '0.9', changefreq: 'weekly' },
  { loc: '/catalogo?tipo=essence', priority: '0.8', changefreq: 'weekly' },
  { loc: '/catalogo?tipo=lotion&genero=mujer', priority: '0.8', changefreq: 'weekly' },
  { loc: '/catalogo?tipo=lotion&genero=hombre', priority: '0.8', changefreq: 'weekly' },
  { loc: '/politicas/terminos', priority: '0.3', changefreq: 'yearly' },
  { loc: '/politicas/privacidad', priority: '0.3', changefreq: 'yearly' },
  { loc: '/politicas/envios', priority: '0.3', changefreq: 'yearly' },
  { loc: '/politicas/cambios', priority: '0.3', changefreq: 'yearly' },
];

function escapeXml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

async function fetchCollection(pathname) {
  try {
    const res = await fetch(`${API_URL}${pathname}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const body = json?.data ?? json;
    return Array.isArray(body) ? body : (body?.products ?? body?.essences ?? []);
  } catch {
    return [];
  }
}

async function main() {
  if (!fs.existsSync(DIST)) {
    console.warn('[sitemap] dist no existe; se omite.');
    return;
  }

  const [products, essences] = await Promise.all([
    fetchCollection('/api/products'),
    fetchCollection('/api/essences?limit=200'),
  ]);

  const routes = [...staticRoutes];
  for (const product of products) {
    if (product?.id) {
      routes.push({
        loc: `/productos/${product.id}`,
        priority: '0.7',
        changefreq: 'weekly',
      });
    }
  }
  for (const essence of essences) {
    if (essence?.id && essence.active !== false) {
      routes.push({
        loc: `/esencia/${essence.id}`,
        priority: '0.7',
        changefreq: 'weekly',
      });
    }
  }

  const urls = routes
    .map(
      (route) =>
        `  <url><loc>${escapeXml(`${SITE_URL}${route.loc}`)}</loc>` +
        `<changefreq>${route.changefreq}</changefreq>` +
        `<priority>${route.priority}</priority></url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), xml, 'utf8');
  console.log(`[sitemap] ${routes.length} URLs generadas.`);
}

main().catch((error) => {
  console.warn('[sitemap] fallo la generación:', error.message);
});
