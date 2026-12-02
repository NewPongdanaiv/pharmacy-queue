/* Service worker — ทำให้ติดตั้งเป็นแอปได้
 * โหลดจากเน็ตก่อนเสมอ (ได้โค้ดล่าสุด) · ถ้าเน็ตหลุดใช้ไฟล์ที่เคยโหลดไว้แทน
 * ข้อมูลคิว (Google Apps Script) ไม่ผ่าน cache นี้ */
const CACHE = 'pharmq-v4';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  // เฉพาะไฟล์ของแอป — ข้อมูลคิว (Apps Script / /exec) ห้ามผ่าน cache เด็ดขาด กันได้ข้อมูลเก่า
  if (req.method !== 'GET' || u.origin !== location.origin || /\/exec$/.test(u.pathname) || u.searchParams.has('action')) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
