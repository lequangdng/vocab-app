// Service worker: cho phép VocabNote chạy offline.
const CACHE = 'vocabnote-v1.11.1';
const SHELL = ['./', './index.html', './styles.css', './app.js', './learn.js', './visual.js', './config.js', './manifest.webmanifest',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './vendor/xlsx.full.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Font Google: cache-first
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(req)) || fetch(req).then(r => { c.put(req, r.clone()); return r; })));
    return;
  }
  if (url.origin !== location.origin) return; // Google API, từ điển: luôn đi mạng
  if (url.pathname.includes('/vdict/')) return; // tra vdict.com qua máy chủ: luôn đi mạng
  if (/^\/(api|login|admin)(\/|$)/.test(url.pathname)) return; // đăng nhập, quản trị: luôn đi mạng
  // File của ứng dụng: lấy mạng trước (để luôn có bản mới), mất mạng thì dùng cache
  e.respondWith(
    fetch(req).then(r => {
      // Bị chuyển sang trang đăng nhập (chưa đăng nhập / bị khoá) → không lưu vào bộ nhớ đệm
      if (r.ok && !r.redirected && r.type !== 'opaqueredirect') caches.open(CACHE).then(c => c.put(req, r.clone()));
      return r;
    })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
