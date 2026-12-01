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

// SHA-256 ของรหัสเข้าใช้ (ต้องตรงกับ PASS_HASH ใน common.js)
const PASS_HASH = 'de524ef869480860797f8ffe1656721f779df1e03e338b6b043cda0ec3ba21cf';
const PARTS = ['meta', 'settings', 'waiting', 'serving', 'missed', 'done', 'calls'];

function doGet(e) {
  const p = (e && e.parameter) || {};
  const cache = CacheService.getScriptCache();
  if (p.role === 'display') cache.put('ping', String(Date.now()), 120);
  const props = PropertiesService.getScriptProperties();
  const v = Number(props.getProperty('v') || 0);
  const out = { ok: true, v: v, ping: Number(cache.get('ping') || 0) };
  if (String(p.v) !== String(v)) out.state = readState_(props);
  return json_(out);
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: 'ข้อมูลไม่ถูกต้อง' }); }
  if (b.key !== PASS_HASH) return json_({ ok: false, error: 'unauthorized' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return json_({ ok: false, conflict: true, v: -1, state: null });
  try {
    const props = PropertiesService.getScriptProperties();
    const v = Number(props.getProperty('v') || 0);
    if (Number(b.base) !== v) return json_({ ok: false, conflict: true, v: v, state: readState_(props) });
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
    put.v = String(v + 1);
    props.setProperties(put);
    return json_({ ok: true, v: v + 1 });
  } finally {
    lock.releaseLock();
  }
}

function readState_(props) {
  const all = props.getProperties();
  if (!all.s_meta) return null;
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
function resetAll() { PropertiesService.getScriptProperties().deleteAllProperties(); }
