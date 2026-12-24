// Dešifrovací service worker.
const CFG = {"base":"/rodokmen-martina/","salt":"e3dba31be1dca64053f7e1d3de9989da","iter":600000,"check":"/idqZHpDLZ9fhSpAGgL/i27uWjNa5TnM/lKJbYpt","v":"my20jz3g"};
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml', json: 'application/json', jpg: 'image/jpeg', png: 'image/png', wasm: 'application/wasm',
  woff2: 'font/woff2', xml: 'application/xml', txt: 'text/plain; charset=utf-8' };
const enc = new TextEncoder();
const salt = Uint8Array.from(CFG.salt.match(/../g), (h) => parseInt(h, 16));

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const getKey = () => new Promise((res) => {
  const o = indexedDB.open('rodokmen', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('k');
  o.onerror = () => res(null);
  o.onsuccess = () => {
    const g = o.result.transaction('k').objectStore('k').get(CFG.salt + ':2');
    g.onsuccess = () => res(g.result ? crypto.subtle.importKey('raw', g.result, 'AES-GCM', false, ['decrypt']) : null);
    g.onerror = () => res(null);
  };
});

async function load(rel) {
  const d = await crypto.subtle.digest('SHA-256', new Uint8Array([...salt, ...enc.encode(rel)]));
  const name = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
  const r = await fetch(`${CFG.base}d/${name}?v=${CFG.v}`);
  return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
}

async function handle(request, url) {
  const key = await getKey();
  if (!key) return fetch(request);
  let rel = decodeURIComponent(url.pathname.slice(CFG.base.length));
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  let data = await load(rel), status = 200;
  if (!data && !/\.[a-z0-9]+$/i.test(rel)) { rel += '/index.html'; data = await load(rel); }
  if (!data) { rel = '404.html'; data = await load(rel); status = 404; }
  if (!data) return new Response('Nenalezeno', { status: 404 });
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
    return new Response(plain, { status, headers: { 'content-type': TYPES[rel.split('.').pop()] || 'application/octet-stream' } });
  } catch {
    return fetch(request);
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // adresy uložené v indexu hledání (náhledy) jsou bez předpony webu
  if (/^\/(img|zdroje)\//.test(url.pathname)) url.pathname = CFG.base + url.pathname.slice(1);
  if (!url.pathname.startsWith(CFG.base)) return;
  const rest = url.pathname.slice(CFG.base.length);
  if (rest === 'sw.js' || rest.startsWith('inter') || rest.startsWith('d/')) return;
  e.respondWith(handle(e.request, url));
});
