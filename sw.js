/* Hassanfit service worker: يخلّي التطبيق يفتح بدون إنترنت، ويجيب النسخة الجديدة لما يكون في نت. */
const CACHE = 'hassanfit-v123';
/* صور التمارين ليها مخزن لوحدها: بتفضل على الموبايل حتى بعد تحديث التطبيق */
const IMG = 'rz-ex-v1';
const IMG_PATH = new URL('ex/', self.location).pathname;
const SHELL = ['./', 'index.html', 'cloud.js', 'firebase-config.js', 'push-config.js', 'manifest.webmanifest', 'foods.js', 'foods2.js', 'lang-en.js', 'ryze-theme.css', 'exercises.js',
  'avatar-fb.webp', 'fm7-192.png', 'fm7-512.png', 'fm7-light.png', 'fm7-touch.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== IMG).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  /* بيانات Firestore والتسجيل لازم تروح مباشرة للسيرفر */
  if (/googleapis\.com$/.test(url.hostname) && !/fonts\./.test(url.hostname)) return;
  if (url.hostname.endsWith('openfoodfacts.org')) return;
  /* صور الوصفات من Pexels: المتصفح بيكاشيها لوحده. مفيش داعي نخزنها هنا (الردود المعتمة بتاكل مساحة كبيرة) */
  if (url.hostname === 'images.pexels.com') return;
  if (url.hostname.endsWith('firebaseio.com') || url.hostname.endsWith('identitytoolkit.googleapis.com')) return;

  /* صور التمارين: من الكاش على طول، ومبنحفظش غير صورة سليمة (مش رد فاشل) */
  if (url.origin === location.origin && url.pathname.startsWith(IMG_PATH)) {
    e.respondWith(caches.open(IMG).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok && /^image\//.test(res.headers.get('content-type') || '')) e.waitUntil(c.put(req, res.clone()).catch(() => {}));
      return res;
    }))));
    return;
  }

  if (url.origin === location.origin) {
    /* ملفات التطبيق: من الكاش فورًا (فتح سريع) وتتحدّث في الخلفية. النسخة الجديدة بتوصل بإشعار التحديث */
    const key = req.mode === 'navigate' ? 'index.html' : req;
    e.respondWith(caches.match(key).then(cached => {
      const net = fetch(req).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
        return res;
      }).catch(() => null);
      if (cached) { e.waitUntil(net); return cached; }
      return net.then(r => r || caches.match('index.html') || Response.error());
    }));
    return;
  }
  /* الخطوط ومكتبات Firebase: من الكاش لو موجودة وتتحدّث في الخلفية */
  e.respondWith(
    caches.match(req).then(cached => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});

/* تنبيهات الدفع: بتوصل حتى والتطبيق مقفول */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (cs.some(c => c.visibilityState === 'visible')) return; /* التطبيق قدامه: الإشعار جوه التطبيق كفاية */
    await self.registration.showNotification(d.title || 'Hassanfit', {
      body: d.body || '', icon: 'fm7-192.png', badge: 'fm7-192.png',
      tag: d.tag || 'hf', renotify: true, data: { url: d.url || './' }
    });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  })());
});
