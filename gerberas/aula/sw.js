// Scope /gerberas/aula/. Las sesiones y las clases siempre usan la red.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
