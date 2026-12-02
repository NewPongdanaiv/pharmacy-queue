/* ติดตั้งเป็นแอป (PWA) — ปุ่ม [data-install]
 * Android / Chrome / Edge: เด้งหน้าติดตั้งของระบบ · iPhone/iPad: แสดงวิธีเพิ่มไปยังหน้าจอโฮม
 * เปิดจากแอปที่ติดตั้งแล้ว → ซ่อนปุ่ม */
(function () {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIOSSafari = isIOS && !/CriOS|FxiOS|EdgiOS|Line\//.test(ua);
  const inApp = /Line\/|FBAN|FBAV|Instagram/.test(ua);   // เปิดจากใน LINE/Facebook ติดตั้งไม่ได้
  let deferred = null;
  const btns = () => document.querySelectorAll('[data-install]');
  const show = on => btns().forEach(b => { b.hidden = !on; });

  show(!standalone());
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; show(true); });
  window.addEventListener('appinstalled', () => { deferred = null; show(false); });

  function guide() {
    const d = document.getElementById('dlgInst'), body = document.getElementById('instBody');
    let h;
    if (inApp) h = `<p>ตอนนี้เปิดผ่านแอป LINE/Facebook ซึ่งติดตั้งไม่ได้</p><ol class="ios-steps"><li>กดเมนู <b>⋮</b> หรือ <b>⋯</b> มุมขวา</li><li>เลือก <b>เปิดในเบราว์เซอร์</b> (Safari / Chrome)</li><li>กดปุ่ม <b>ติดตั้งแอป</b> อีกครั้ง</li></ol>`;
    else if (isIOSSafari) h = `<ol class="ios-steps"><li>แตะปุ่ม <span class="ios-ico">⬆️</span> <b>แชร์</b> ด้านล่าง (หรือมุมขวาบนบน iPad)</li><li>เลื่อนลงแล้วเลือก <span class="ios-ico">➕</span> <b>เพิ่มไปยังหน้าจอโฮม</b></li><li>แตะ <b>เพิ่ม</b> — ไอคอน “คิวรับยา” จะอยู่บนหน้าจอโฮม</li></ol>`;
    else if (isIOS) h = `<p>บน iPhone/iPad ต้องติดตั้งผ่าน <b>Safari</b></p><ol class="ios-steps"><li>คัดลอกลิงก์หน้านี้ แล้วเปิดใน Safari</li><li>แตะ <span class="ios-ico">⬆️</span> <b>แชร์</b> → <b>เพิ่มไปยังหน้าจอโฮม</b></li></ol>`;
    else h = `<ol class="ios-steps"><li>เปิดหน้านี้ด้วย <b>Chrome</b> (Android) หรือ <b>Edge / Chrome</b> (คอม)</li><li>กดเมนู <b>⋮</b> มุมขวาบน</li><li>เลือก <b>ติดตั้งแอป</b> หรือ <b>เพิ่มลงในหน้าจอหลัก</b></li></ol>`;
    if (d && body) { body.innerHTML = h; d.showModal(); }
  }

  document.addEventListener('click', async e => {
    if (!e.target.closest('[data-install]')) return;
    if (deferred) {
      deferred.prompt();
      const r = await deferred.userChoice.catch(() => null);
      if (r && r.outcome === 'accepted') show(false);
      deferred = null;
    } else guide();
  });
})();
