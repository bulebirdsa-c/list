// 휴대폰 앱 오프라인 실행용: 인터넷이 되면 항상 새 파일, 안 되면 마지막으로 받은 파일
// 서버(script.google.com) 호출은 건드리지 않음 — 같은 주소(앱 파일)만 저장
const CACHE = 'deskcal-2.1.17';
const SHARED = 'deskcal-shared'; // 다른 앱의 '보내기'로 받은 글을 앱이 메모로 옮길 때까지 잠깐 두는 곳 (app.js 와 같은 이름)
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== SHARED).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // 다른 앱의 '보내기' → 내용은 휴대폰 안에만 두고(서버로 안 감) 앱을 엶
  if (req.method === 'POST' && new URL(req.url).href === new URL('share', self.registration.scope).href) {
    e.respondWith((async () => {
      try {
        const f = await req.formData();
        const [title, text, url] = ['title', 'text', 'url'].map((k) => String(f.get(k) || ''));
        const key = new URL(`shared-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, self.registration.scope).href;
        await (await caches.open(SHARED)).put(key, new Response(JSON.stringify({ title, text, url, at: Date.now() })));
      } catch (err) { /* 읽지 못하면 앱만 엶 */ }
      return Response.redirect(self.registration.scope, 303);
    })());
    return;
  }
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // no-cache: 휴대폰에 저장된 파일(GitHub 는 10분)을 그냥 쓰지 않고, 바뀌었는지 서버에 먼저 물어봄 → 새 버전이 바로 적용됨
  e.respondWith(fetch(req.url, { cache: 'no-cache' }).then((res) => {
    if (!res.ok) return caches.match(req, { ignoreSearch: true }).then((r) => r || res);
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
