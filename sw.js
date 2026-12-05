// sw.js - Service Worker for the Trivia Night PWA
//
// Strategy:
//   - App shell assets (HTML/JS/CSS) are precached on install and served
//     cache-first, so the app opens instantly and works offline.
//   - Firebase requests always go to the network (game state must be live),
//     falling back to cache only when the network is unavailable.
//   - Old caches are deleted on activate so a new deploy does not leave
//     stale files behind.

const CACHE_NAME = 'trivia-v1.4';

// The application shell. Every page's own script must be listed here,
// otherwise the app cannot start while offline.
const ASSETS = [
    './',
    './player.html',
    './player-alpine.js',
    './host/host.html',
    './host/host-alpine.js',
    './host/host-data.js',
    './host/dashboard.html',
    './host/dashboard-data.js',
    './host/editor.html',
    './host/editor-data.js',
    './host/browser.html',
    './host/browser-data.js',
    './host/review.html',
    './host/review-data.js',
    './host/login.html',
    './shared/styles.css',
    './shared/head-helper.js',
    './shared/version.js',
    './shared/ui-components.js',
    './shared/sanitizer.js',
    './shared/corruption-detector.js',
    './shared/data-service.js',
    './shared/firebase-helper.js',
    './shared/quiz-parser.js',
    './shared/ai-helper.js',
    './config/firebase-config.js',
    './manifest.json',
    './images/favicon.svg'
];

// Paths that must never be served from a stale cache.
const NEVER_CACHE = [
    '/questions',
    '/quizzes',
    '/players',
    '/gameState',
    '/answers',
    '/connected'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            // addAll rejects the whole install if any single asset fails.
            // Cache each asset individually so one missing file (e.g. a
            // config that is not deployed yet) cannot break installation.
            return Promise.all(
                ASSETS.map((asset) =>
                    cache.add(asset).catch((error) => {
                        console.warn('[sw] Failed to precache', asset, error);
                    })
                )
            );
        }).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((key) => key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            )
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    // Only intercept same-origin requests; leave external CDNs and
    // analytics alone.
    if (url.origin !== self.location.origin) return;

    // Firebase data must always be fresh. Never serve it from the cache.
    if (request.method !== 'GET' || NEVER_CACHE.some((path) => url.pathname.includes(path))) {
        return;
    }

    // Cache-first for the app shell, with a background refresh so a new
    // deploy is picked up on the next load.
    event.respondWith(
        caches.match(request).then((cached) => {
            const networkResponse = fetch(request)
                .then((response) => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return response;
                })
                .catch(() => cached);

            return cached || networkResponse;
        })
    );
});
