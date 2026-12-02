/* Service worker — ทำให้ติดตั้งเป็นแอปได้
 * โหลดจากเน็ตก่อนเสมอ (ได้โค้ดล่าสุด) · ถ้าเน็ตหลุดใช้ไฟล์ที่เคยโหลดไว้แทน
 * ข้อมูลคิว (Google Apps Script) ไม่ผ่าน cache นี้ */
const CACHE = 'pharmq-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
