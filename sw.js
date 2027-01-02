/** Service worker do Meu Cutting.
 *  Estratégia: REDE PRIMEIRO, com o cache como reserva. Online, você recebe sempre a
 *  versão publicada; offline (ou com rede travada), abre a cópia guardada.
 *  Os seus dados ficam no LocalStorage e não passam por aqui.
 *  Ao criar, renomear ou remover um arquivo do app, atualize FILES e aumente VERSION. */
const PREFIX = 'meucutting-';
const VERSION = `${PREFIX}v12`;
const TIMEOUT = 4000;
// Caminhos relativos a este arquivo: funcionam em /meu-cutting/ ou em qualquer pasta.
const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/styles.css',
  'js/util.js',
  'js/nutrition.js',
  'js/adherence.js',
  'js/library.js',
  'js/seed.js',
  'js/storage.js',
  'js/report.js',
  'js/pet.js',
  'js/phases.js',
  'js/cycles.js',
  'js/theme.js',
  'js/ui.js',
  'js/views/free.js',
  'js/views/mascot.js',
  'js/views/pet.js',
  'js/views/dashboard.js',
  'js/views/home.js',
  'js/views/foods.js',
  'js/views/picker.js',
  'js/views/diet.js',
  'js/views/swap.js',
  'js/views/gym.js',
  'js/views/cardio.js',
  'js/views/tracking.js',
  'js/views/chart.js',
  'js/views/weight.js',
  'js/views/report.js',
  'js/views/progress.js',
  'js/views/phases.js',
  'js/views/profile.js',
  'js/views/data.js',
  'js/app.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png',
];
const URLS = new Set(FILES.map((f) => new URL(f, self.location).href));

self.addEventListener('install', (event) => {
  // cache: 'reload' ignora o cache HTTP do navegador ao baixar a cópia offline.
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  // Apaga só caches antigos DESTE app (o domínio github.io é compartilhado entre projetos).
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = request.url.split(/[?#]/)[0];
  if (request.method !== 'GET' || !URLS.has(url)) return; // o resto segue direto para a rede

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const network = fetch(url, { cache: 'no-cache' }).then(async (response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await cache.put(url, response.clone());
      return response;
    });
    event.waitUntil(network.catch(() => {}));
    const slow = new Promise((resolve) => setTimeout(resolve, TIMEOUT));
    try {
      const fresh = await Promise.race([network, slow]);
      if (fresh) return fresh;
      return (await cache.match(url)) || network;
    } catch (error) {
      const saved = await cache.match(url);
      if (saved) return saved;
      throw error;
    }
  })());
});
