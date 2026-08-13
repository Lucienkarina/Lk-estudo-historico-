'use strict';

/* =========================================================================
   CLIO - Service Worker
   Cacheia todos os arquivos do app para funcionamento 100% offline.
   ========================================================================= */

const CACHE_VERSION = 'clio-v2';
const CACHE_ARQUIVOS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './docgen.js',
  './manifest.json',
  './Img2745.png',
  './Img2746.png',
];

// Instala o Service Worker e guarda todos os arquivos do app no cache
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(CACHE_ARQUIVOS))
      .then(() => self.skipWaiting())
  );
});

// Ativa o novo Service Worker e remove caches antigos de versões anteriores
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then((nomes) => {
      return Promise.all(
        nomes
          .filter((nome) => nome !== CACHE_VERSION)
          .map((nome) => caches.delete(nome))
      );
    }).then(() => self.clients.claim())
  );
});

// Estratégia: cache primeiro, com atualização em segundo plano quando online.
// Caso o recurso não esteja em cache e não haja internet, cai no fallback do index.html
// para que a navegação entre telas do app continue funcionando offline.
self.addEventListener('fetch', (evento) => {
  if (evento.request.method !== 'GET') return;

  evento.respondWith(
    caches.match(evento.request).then((respostaCache) => {
      const buscaRede = fetch(evento.request)
        .then((respostaRede) => {
          if (respostaRede && respostaRede.status === 200 && respostaRede.type === 'basic') {
            const clone = respostaRede.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(evento.request, clone));
          }
          return respostaRede;
        })
        .catch(() => {
          // Sem internet: se for navegação de página, devolve o index.html do cache
          if (evento.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return respostaCache;
        });

      return respostaCache || buscaRede;
    })
  );
});
