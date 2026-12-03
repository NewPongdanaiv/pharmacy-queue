/**
 * ระบบเรียกคิวรับยา — ตัวกลางซิงค์ข้อมูล + ระบบผู้ใช้ (Google Apps Script)
 * ภก.พงศ์ดนัย วินิจฉัย · กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค โรงพยาบาลเขวาสินรินทร์
 *
 * วิธีติดตั้ง / อัปเดต
 * 1) วางโค้ดนี้แทนทั้งหมด > Save
 * 2) ครั้งแรก: Deploy > New deployment > Web app · Execute as: Me · Who has access: Anyone
 *    อัปเดต:   Deploy > Manage deployments > ดินสอ > Version: New version > Deploy (URL เดิม)
 * 3) แอดมินเริ่มต้น (สร้างอัตโนมัติเมื่อยังไม่มีผู้ใช้):  ผู้ใช้ 49388  รหัสผ่าน 1234
 *    → เข้าระบบแล้วเปลี่ยนรหัสผ่าน และเพิ่มผู้ใช้อื่นที่เมนู 👥 ผู้ใช้
 * ลืมรหัสแอดมิน: รันฟังก์ชัน resetAdmin() ใน editor → กลับเป็น 49388 / 1234
 * ประชาสัมพันธ์ (รูปเก็บใน Google Drive): ครั้งแรกหลังวางโค้ด ให้เลือกฟังก์ชัน setupPR แล้วกด Run → อนุญาตสิทธิ์ Drive
 */

const SEED_USER = '49388', SEED_PASS = '1234', SEED_NAME = 'ผู้ดูแลระบบ';
const PARTS = ['meta', 'settings', 'waiting', 'serving', 'missed', 'done', 'calls'];
const TOKEN_TTL = 12 * 3600 * 1000;     // ไม่ได้ใช้งานเกิน 12 ชม. → ต้องเข้าระบบใหม่
const MAX_FAIL = 8, FAIL_WINDOW = 900;   // ใส่รหัสผิด 8 ครั้งใน 15 นาที → ล็อกชื่อนั้นชั่วคราว
const PR_MAX = 30;                       // จำนวนเรื่องประชาสัมพันธ์สูงสุด
const PR_SEED_IMG = 'pr/howto-queue.jpg';   // รูปตัวอย่างในเว็บ (GitHub Pages)

/* ======================= GET: ดึงสถานะคิว (สาธารณะ อ่านอย่างเดียว) ======================= */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'pr') return json_({ ok: true, list: prList_() });
  if (p.action === 'img') return json_(prImg_(p.id));
  const cache = CacheService.getScriptCache();
  if (p.role === 'display') cache.put('ping', String(Date.now()), 120);
  const snap = getSnap_(cache);
  const out = { ok: true, v: snap.v, ping: Number(cache.get('ping') || 0) };
  if (String(p.v) !== String(snap.v)) out.state = snap.state;
  return json_(out);
}

/* ======================= POST: ทุกอย่างที่ต้องเข้าระบบ ======================= */
function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'ข้อมูลไม่ถูกต้อง' }); }
  const a = b.action;
  if (a === 'login') return json_(login_(b));
  const me = session_(b.token);
  if (!me) return json_({ ok: false, error: 'unauthorized' });
  switch (a) {
    case 'me': return json_({ ok: true, user: me.u, name: me.name, role: me.role, mustChange: me.mustChange });
    case 'logout': editSess_(function (s) { delete s[b.token]; }); return json_({ ok: true });
    case 'set': return json_(setState_(b));
    case 'changePass': return json_(changePass_(me, b));
    case 'users': if (me.role !== 'admin') return json_({ ok: false, error: 'เฉพาะแอดมิน' }); return json_({ ok: true, users: listUsers_() });
    case 'saveUser': if (me.role !== 'admin') return json_({ ok: false, error: 'เฉพาะแอดมิน' }); return json_(saveUser_(me, b));
    case 'deleteUser': if (me.role !== 'admin') return json_({ ok: false, error: 'เฉพาะแอดมิน' }); return json_(deleteUser_(me, b));
    case 'prSave': if (me.role !== 'admin') return json_({ ok: false, error: 'เฉพาะแอดมิน' }); return json_(prSave_(b));
    case 'prDelete': if (me.role !== 'admin') return json_({ ok: false, error: 'เฉพาะแอดมิน' }); return json_(prDelete_(b));
    case 'prOrder': if (me.role !== 'admin') return json_({ ok: false, error: 'เฉพาะแอดมิน' }); return json_(prOrder_(b));
  }
  return json_({ ok: false, error: 'ไม่รู้จักคำสั่ง' });
}

/* ---------- ผู้ใช้ ---------- */
function getUsers_() {
  const props = PropertiesService.getScriptProperties();
  let u = {};
  try { u = JSON.parse(props.getProperty('users') || '{}'); } catch (x) {}
  if (!Object.keys(u).length) {
    const salt = Utilities.getUuid();
    u[SEED_USER] = { name: SEED_NAME, role: 'admin', active: true, salt: salt, hash: hash_(SEED_PASS, salt), mustChange: true };
    props.setProperty('users', JSON.stringify(u));
  }
  return u;
}
function putUsers_(u) { PropertiesService.getScriptProperties().setProperty('users', JSON.stringify(u)); }
function hash_(pass, salt) {
  let h = salt + '|' + pass;
  for (let i = 0; i < 300; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8)
      .map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
  }
  return h;
}
function normUser_(s) { return String(s || '').trim().toLowerCase(); }

function login_(b) {
  const cache = CacheService.getScriptCache();
  const user = normUser_(b.user), fk = 'fail_' + user;
  const fails = Number(cache.get(fk) || 0);
  if (fails >= MAX_FAIL) { Utilities.sleep(1000); return { ok: false, error: 'ใส่รหัสผิดหลายครั้ง ชื่อผู้ใช้นี้ถูกล็อก 15 นาที' }; }
  const u = getUsers_()[user];
  if (!u || u.active === false || u.hash !== hash_(String(b.pass || ''), u.salt)) {
    cache.put(fk, String(fails + 1), FAIL_WINDOW);
    Utilities.sleep(1200);
    return { ok: false, error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
  }
  cache.remove(fk);
  const token = Utilities.getUuid() + Utilities.getUuid().slice(0, 8), now = Date.now();
  editSess_(function (s) {
    Object.keys(s).forEach(function (k) { if (s[k].exp < now) delete s[k]; });          // ล้างที่หมดอายุ
    const keys = Object.keys(s).sort(function (x, y) { return s[x].exp - s[y].exp; });
    while (keys.length >= 80) delete s[keys.shift()];                                   // เก็บไม่เกิน 80 เครื่อง
    s[token] = { u: user, exp: now + TOKEN_TTL };
  });
  return { ok: true, token: token, user: user, name: u.name, role: u.role, mustChange: !!u.mustChange };
}

/* session เก็บใน Script Properties (ไม่ใช้ Cache เพราะ Cache อาจถูกล้างเองกลางกะ → ผู้ใช้หลุดสุ่ม ๆ) */
function getSess_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('sessions') || '{}'); } catch (x) { return {}; } }
function editSess_(fn) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { const s = getSess_(); fn(s); PropertiesService.getScriptProperties().setProperty('sessions', JSON.stringify(s)); }
  finally { lock.releaseLock(); }
}
function session_(token) {
  if (!token) return null;
  const rec = getSess_()[token], now = Date.now();
  if (!rec || rec.exp < now) return null;
  const u = getUsers_()[rec.u];
  if (!u || u.active === false) return null;                                   // ถูกลบ/ปิดใช้ → หลุดทันที
  if (rec.exp - now < TOKEN_TTL - 3600 * 1000) {                               // ต่ออายุ (เขียนไม่เกินชั่วโมงละครั้ง)
    editSess_(function (s) { if (s[token]) s[token].exp = now + TOKEN_TTL; });
  }
  return { u: rec.u, name: u.name, role: u.role, mustChange: !!u.mustChange };
}

function changePass_(me, b) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const users = getUsers_(), u = users[me.u];
    if (u.hash !== hash_(String(b.old || ''), u.salt)) { Utilities.sleep(1000); return { ok: false, error: 'รหัสผ่านเดิมไม่ถูกต้อง' }; }
    const np = String(b.pass || '');
    if (np.length < 4) return { ok: false, error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัว' };
    u.salt = Utilities.getUuid(); u.hash = hash_(np, u.salt); u.mustChange = false;
    putUsers_(users);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function listUsers_() {
  const u = getUsers_();
  return Object.keys(u).sort().map(function (k) { return { user: k, name: u[k].name, role: u[k].role, active: u[k].active !== false }; });
}

function saveUser_(me, b) {
  const user = normUser_(b.user);
  if (!/^[a-z0-9._-]{2,30}$/.test(user)) return { ok: false, error: 'ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ยาว 2–30 ตัว' };
  const role = b.role === 'admin' ? 'admin' : 'staff';
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const users = getUsers_();
    const cur = users[user];
    if (b.isNew && cur) return { ok: false, error: 'มีชื่อผู้ใช้นี้แล้ว' };
    if (!cur && !b.pass) return { ok: false, error: 'กรุณาตั้งรหัสผ่าน' };
    if (b.pass && String(b.pass).length < 4) return { ok: false, error: 'รหัสผ่านต้องมีอย่างน้อย 4 ตัว' };
    const active = b.active !== false;
    if (user === me.u && (role !== 'admin' || !active)) return { ok: false, error: 'ลดสิทธิ์หรือปิดใช้บัญชีตัวเองไม่ได้' };
    const u = cur || {};
    u.name = String(b.name || user).slice(0, 60); u.role = role; u.active = active;
    if (b.pass) { u.salt = Utilities.getUuid(); u.hash = hash_(String(b.pass), u.salt); u.mustChange = user !== me.u; }
    users[user] = u;
    putUsers_(users);
    if (b.pass && user !== me.u) kickUser_(user);                              // ตั้งรหัสใหม่ให้ → เครื่องที่ค้างล็อกอินเดิมหลุด
    return { ok: true, users: listUsers_() };
  } finally { lock.releaseLock(); }
}

function deleteUser_(me, b) {
  const user = normUser_(b.user);
  if (user === me.u) return { ok: false, error: 'ลบบัญชีตัวเองไม่ได้' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const users = getUsers_();
    delete users[user];
    putUsers_(users);
    kickUser_(user);
    return { ok: true, users: listUsers_() };
  } finally { lock.releaseLock(); }
}

function kickUser_(user) {
  const s = getSess_();
  Object.keys(s).forEach(function (k) { if (s[k].u === user) delete s[k]; });
  PropertiesService.getScriptProperties().setProperty('sessions', JSON.stringify(s));
}

/* ---------- สถานะคิว ---------- */
function setState_(b) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, conflict: true, v: -1, state: null };
  try {
    const cache = CacheService.getScriptCache();
    const props = PropertiesService.getScriptProperties();
    const cur = readProps_(props);
    if (Number(b.base) !== cur.v) { putSnap_(cache, cur); return { ok: false, conflict: true, v: cur.v, state: cur.state }; }
    const s = b.state || {};
    const data = {
      meta: JSON.stringify({ date: s.date, seq: s.seq, doneCount: s.doneCount }),
      settings: JSON.stringify(s.settings || {}),
      waiting: JSON.stringify(s.waiting || []),
      serving: JSON.stringify(s.serving || {}),
      missed: JSON.stringify(s.missed || []),
      done: JSON.stringify(s.done || []),
      calls: JSON.stringify(s.calls || [])
    };
    ['done', 'missed', 'waiting', 'calls'].forEach(function (k) {     // จำกัด ~9KB ต่อ property
      let arr = s[k] || [];
      while (bytes_(data[k]) > 8800 && arr.length) { arr = arr.slice(Math.ceil(arr.length * 0.1)); data[k] = JSON.stringify(arr); }
    });
    const put = {};
    PARTS.forEach(function (k) { put['s_' + k] = data[k]; });
    const nv = cur.v + 1;
    put.v = String(nv);
    props.setProperties(put);
    putSnap_(cache, { v: nv, state: assemble_(put) });
    return { ok: true, v: nv };
  } finally { lock.releaseLock(); }
}

/* อ่านผ่าน CacheService เป็นหลัก — กันโควตา Properties (Gmail ฟรี ~50,000 ครั้ง/วัน) */
function getSnap_(cache) {
  const c = cache.get('snap');
  if (c) { try { return JSON.parse(c); } catch (x) {} }
  const snap = readProps_(PropertiesService.getScriptProperties());
  putSnap_(cache, snap);
  return snap;
}
function putSnap_(cache, snap) { try { cache.put('snap', JSON.stringify(snap), 21600); } catch (x) {} }
function readProps_(props) {
  const all = props.getProperties();
  return { v: Number(all.v || 0), state: all.s_meta ? assemble_(all) : null };
}
function assemble_(all) {
  const g = function (k, d) { try { return JSON.parse(all['s_' + k]); } catch (x) { return d; } };
  const meta = g('meta', {});
  return {
    date: meta.date, seq: meta.seq, doneCount: meta.doneCount,
    settings: g('settings', {}), waiting: g('waiting', []), serving: g('serving', {}),
    missed: g('missed', []), done: g('done', []), calls: g('calls', [])
  };
}

function bytes_(s) { return Utilities.newBlob(s).getBytes().length; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ======================= ประชาสัมพันธ์ =======================
   ข้อมูลแต่ละเรื่องเก็บใน Script Properties (pr_<id>) · รูปที่อัปโหลดเก็บใน Google Drive (โฟลเดอร์ของบัญชีนี้)
   จอทีวีดึงรายการ (GET action=pr) และรูป (GET action=img&id=) โดยไม่ต้องแชร์ไฟล์เป็นสาธารณะ */
function prIds_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('pr_ids') || 'null'); } catch (x) { return null; } }
function prList_() {
  let ids = prIds_();
  if (ids === null) ids = prSeed_();
  const all = PropertiesService.getScriptProperties().getProperties();
  return ids.map(function (id) { try { return JSON.parse(all['pr_' + id]); } catch (x) { return null; } }).filter(Boolean);
}
function prSeed_() {
  const it = { id: 'howto', title: 'ขั้นตอนการรับยา', rev: 1, img: '', imgUrl: PR_SEED_IMG, speak: true, dur: 20,
    text: 'เมื่อเปิดบัตรที่ห้องบัตร ท่านจะได้รับใบนำทาง กรุณาดึงส่วนท้ายที่เป็นหมายเลขเรียกรับยาเก็บไว้ และรอรับยาตามลำดับ เมื่อถึงคิวจะมีหมายเลขขึ้นที่หน้าจอ' };
  const props = PropertiesService.getScriptProperties();
  props.setProperties({ pr_howto: JSON.stringify(it), pr_ids: JSON.stringify(['howto']) });
  return ['howto'];
}
function prFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('pr_folder');
  if (id) { try { return DriveApp.getFolderById(id); } catch (x) {} }
  const f = DriveApp.createFolder('PharmQ ประชาสัมพันธ์ (รูปขึ้นจอทีวี)');
  props.setProperty('pr_folder', f.getId());
  return f;
}
function prTrash_(fileId) { if (!fileId) return; try { DriveApp.getFileById(fileId).setTrashed(true); } catch (x) {} }
function prImg_(id) {
  const raw = PropertiesService.getScriptProperties().getProperty('pr_' + String(id || ''));
  if (!raw) return { ok: false, error: 'ไม่พบรายการ' };
  const it = JSON.parse(raw);
  if (!it.img) return { ok: true, url: it.imgUrl || '' };
  try { const bl = DriveApp.getFileById(it.img).getBlob(); return { ok: true, data: 'data:' + bl.getContentType() + ';base64,' + Utilities.base64Encode(bl.getBytes()) }; }
  catch (x) { return { ok: false, error: 'โหลดรูปไม่ได้' }; }
}
function prSave_(b) {
  const x = b.item || {};
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties();
    let ids = prIds_(); if (ids === null) ids = prSeed_();
    const isNew = !x.id || ids.indexOf(x.id) < 0;
    if (isNew && ids.length >= PR_MAX) return { ok: false, error: 'มีได้สูงสุด ' + PR_MAX + ' เรื่อง' };
    let it = {};
    if (!isNew) { try { it = JSON.parse(props.getProperty('pr_' + x.id)) || {}; } catch (e) {} }
    it.id = isNew ? Utilities.getUuid().slice(0, 8) : x.id;
    it.title = String(x.title || '').trim().slice(0, 80) || 'ประชาสัมพันธ์';
    it.text = String(x.text || '').trim().slice(0, 700);
    it.speak = !!x.speak;
    it.dur = Math.min(180, Math.max(5, parseInt(x.dur, 10) || 15));
    it.rev = (it.rev || 0) + 1;
    if (b.imgData) {                                                     // อัปโหลดรูปใหม่ → เก็บใน Drive แทนรูปเดิม
      const m = /^data:(image\/[a-z+.-]+);base64,(.+)$/i.exec(String(b.imgData));
      if (!m) return { ok: false, error: 'ไฟล์รูปไม่ถูกต้อง' };
      const file = prFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], it.id + '-' + it.rev + (m[1].indexOf('png') > 0 ? '.png' : '.jpg')));
      prTrash_(it.img); it.img = file.getId(); it.imgUrl = '';
    } else if (b.removeImg) { prTrash_(it.img); it.img = ''; it.imgUrl = ''; }
    const js = JSON.stringify(it);
    if (Utilities.newBlob(js).getBytes().length > 8800) return { ok: false, error: 'ข้อความยาวเกินไป' };
    props.setProperty('pr_' + it.id, js);
    if (isNew) { ids.push(it.id); props.setProperty('pr_ids', JSON.stringify(ids)); }
    return { ok: true, id: it.id, list: prList_() };
  } finally { lock.releaseLock(); }
}
function prDelete_(b) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties();
    let ids = prIds_() || [];
    const raw = props.getProperty('pr_' + b.id);
    if (raw) { try { prTrash_(JSON.parse(raw).img); } catch (x) {} }
    props.deleteProperty('pr_' + b.id);
    props.setProperty('pr_ids', JSON.stringify(ids.filter(function (i) { return i !== b.id; })));
    return { ok: true, list: prList_() };
  } finally { lock.releaseLock(); }
}
function prOrder_(b) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const ids = prIds_() || [], want = (b.ids || []).filter(function (i) { return ids.indexOf(i) >= 0; });
    ids.forEach(function (i) { if (want.indexOf(i) < 0) want.push(i); });
    PropertiesService.getScriptProperties().setProperty('pr_ids', JSON.stringify(want));
    return { ok: true, list: prList_() };
  } finally { lock.releaseLock(); }
}
/** รันครั้งเดียวหลังวางโค้ด: ขอสิทธิ์ Google Drive + สร้างโฟลเดอร์เก็บรูปประชาสัมพันธ์ */
function setupPR() { const f = prFolder_(); prList_(); Logger.log('พร้อมใช้งาน — โฟลเดอร์รูป: ' + f.getUrl()); }

/** ลืมรหัสแอดมิน: รันฟังก์ชันนี้ใน editor → บัญชี 49388 กลับเป็นรหัส 1234 (ผู้ใช้อื่นไม่หาย) */
function resetAdmin() {
  const users = getUsers_(), salt = Utilities.getUuid();
  users[SEED_USER] = { name: SEED_NAME, role: 'admin', active: true, salt: salt, hash: hash_(SEED_PASS, salt), mustChange: true };
  putUsers_(users);
  CacheService.getScriptCache().remove('fail_' + SEED_USER);
}
/** ล้างข้อมูลคิวทั้งหมด (ผู้ใช้ไม่หาย) */
function resetQueue() {
  const props = PropertiesService.getScriptProperties();
  PARTS.forEach(function (k) { props.deleteProperty('s_' + k); });
  props.deleteProperty('v');
  CacheService.getScriptCache().remove('snap');
}
