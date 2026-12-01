/**
 * ระบบเรียกคิวรับยา — ตัวกลางซิงค์ข้อมูลข้ามเครื่อง (Google Apps Script)
 * ภก.พงศ์ดนัย วินิจฉัย · กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค โรงพยาบาลเขวาสินรินทร์
 *
 * วิธีติดตั้ง
 * 1) script.google.com > New project > วางโค้ดนี้แทนทั้งหมด > Save
 * 2) Deploy > New deployment > Select type: Web app
 *      Execute as: Me   |   Who has access: Anyone
 * 3) คัดลอก Web app URL (ลงท้าย /exec) ไปใส่ใน config.js ช่อง gasUrl บน GitHub
 * 4) แก้โค้ดภายหลัง: Deploy > Manage deployments > Edit > Version: New version (URL เดิม)
 */

// รหัสเข้าใช้หน้าลงข้อมูล — ใส่ใน Apps Script เท่านั้น ห้ามใส่ใน GitHub (repo เป็นสาธารณะ)
// เปลี่ยนรหัสได้ทุกเมื่อ: แก้ตรงนี้ > Save > Deploy เป็น New version (ไม่ต้องแก้ GitHub)
const PASS = '';
const PARTS = ['meta', 'settings', 'waiting', 'serving', 'missed', 'done', 'calls'];

/* อ่านผ่าน CacheService เป็นหลัก — กันโควตา Properties (Gmail ฟรี อ่านได้ ~50,000 ครั้ง/วัน)
   snap = {v, state} เก็บรวมเป็นก้อนเดียว → เลข version กับข้อมูลตรงกันเสมอ */
function doGet(e) {
  const p = (e && e.parameter) || {};
  const cache = CacheService.getScriptCache();
  if (p.role === 'display') cache.put('ping', String(Date.now()), 120);
  const snap = getSnap_(cache);
  const out = { ok: true, v: snap.v, ping: Number(cache.get('ping') || 0) };
  if (String(p.v) !== String(snap.v)) out.state = snap.state;
  return json_(out);
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'ข้อมูลไม่ถูกต้อง' }); }
  const okPass = !!PASS && String(b.pass || '') === PASS;
  if (!okPass) Utilities.sleep(1500);                       // ชะลอการเดารหัส
  if (b.action === 'login') return json_({ ok: okPass });
  if (!okPass) return json_({ ok: false, error: 'unauthorized' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return json_({ ok: false, conflict: true, v: -1, state: null });
  try {
    const cache = CacheService.getScriptCache();
    const props = PropertiesService.getScriptProperties();
    const cur = readProps_(props);          // ใน lock อ่านจาก Properties ตรง ๆ เพื่อความถูกต้อง
    if (Number(b.base) !== cur.v) { putSnap_(cache, cur); return json_({ ok: false, conflict: true, v: cur.v, state: cur.state }); }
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
    // จำกัด ~9KB ต่อ property: ตัดรายการเก่าออกถ้าใหญ่เกิน
    ['done', 'missed', 'waiting', 'calls'].forEach(function (k) {
      let arr = s[k] || [];
      while (bytes_(data[k]) > 8800 && arr.length) { arr = arr.slice(Math.ceil(arr.length * 0.1)); data[k] = JSON.stringify(arr); }
    });
    const put = {};
    PARTS.forEach(function (k) { put['s_' + k] = data[k]; });
    const nv = cur.v + 1;
    put.v = String(nv);
    props.setProperties(put);
    putSnap_(cache, { v: nv, state: assemble_(put) });
    return json_({ ok: true, v: nv });
  } finally {
    lock.releaseLock();
  }
}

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

/** ล้างข้อมูลทั้งหมด (รันเองจาก editor หากต้องการรีเซ็ต) */
function resetAll() { PropertiesService.getScriptProperties().deleteAllProperties(); CacheService.getScriptCache().remove('snap'); }
