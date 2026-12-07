/* ระบบเรียกคิวรับยา — โค้ดที่ใช้ร่วมกัน (หน้าลงข้อมูล + จอแสดงผล)
 * ภก.พงศ์ดนัย วินิจฉัย · กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค โรงพยาบาลเขวาสินรินทร์
 */
(function () {
  /* เวอร์ชันของโค้ดชุดนี้ — ต้องตรงกับ version.json (เปลี่ยนทั้ง 2 ที่ทุกครั้งที่อัปเดต) */
  const APP_VER = '42';
  const CFG = Object.assign({ gasUrl: '', pollMs: 2000 }, window.PHARMQ_CONFIG || {});
  const KEY = 'pharmq_state_v2', PING = 'pharmq_display_ping', AUTH = 'pharmq_auth';
  const LIM = { done: 200, missed: 100, calls: 20, waiting: 300 };

  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const hhmm = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const clone = o => JSON.parse(JSON.stringify(o));
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { return null; } }

  const DEF_SET = {
    hospital: 'โรงพยาบาลเขวาสินรินทร์', dept: 'ห้องจ่ายยาผู้ป่วยนอก', counters: 3, open: [1, 2, 3], cstat: {}, repeat: 2, rate: 0.85, voice: '',
    suffix: 'ค่ะ', digit: false, chime: true, waitShow: 15, theme: 'teal',
    marquee: 'กรุณาตรวจสอบชื่อ-นามสกุล และจำนวนยาให้ถูกต้องก่อนออกจากห้องยา  •  หากมีข้อสงสัยเรื่องการใช้ยา สอบถามเภสัชกรได้ทุกช่อง  •  ผู้ที่ถูกเรียกแล้วแต่ไม่อยู่ กรุณาติดต่อเจ้าหน้าที่ห้องยา'
  };
  /* ช่องที่เปิดใช้งาน เช่น [2,4] (ข้อมูลเก่าที่มีแค่ counters:3 → [1,2,3]) */
  function openCounters(st) {
    let a = Array.isArray(st && st.open) ? st.open.map(Number).filter(n => n >= 1 && n <= 9) : [];
    if (!a.length) { const n = Math.min(9, Math.max(1, +(st && st.counters) || 3)); for (let i = 1; i <= n; i++) a.push(i); }
    return [...new Set(a)].sort((x, y) => x - y);
  }
  /* สถานะช่อง */
  /* ธีมจอแสดงผล [ชื่อ, สีพื้น, สีเน้น, 1=โทนสว่าง] */
  const THEMES = { teal: ['เขียวน้ำทะเล', '#0b2630', '#2dd4bf'], navy: ['น้ำเงิน', '#0b1733', '#60a5fa'], purple: ['ม่วง', '#1a1033', '#c084fc'], forest: ['เขียวป่า', '#0a2416', '#4ade80'], wine: ['แดงเลือดหมู', '#2a0f17', '#fb7185'], light: ['สว่าง เขียวน้ำทะเล', '#f4f8f9', '#0d9488', 1], sky: ['สว่าง ฟ้า', '#e8f1fc', '#1d4ed8', 1], mint: ['สว่าง มิ้นท์', '#e6f6ef', '#047857', 1], cream: ['สว่าง ครีมอบอุ่น', '#faf3e8', '#c2410c', 1], xmas: ['🎄 คริสต์มาส (สว่าง)', '#f7f2ea', '#c62828', 1] };
  const CSTAT = { urgent: { t: 'จ่ายยาด่วน/ฉุกเฉิน', i: '🚨' }, ipd: { t: 'จ่ายยาผู้ป่วยใน', i: '🏥' }, counsel: { t: 'ให้คำปรึกษาด้านยา', i: '💬' } };
  const fresh = seq => ({ date: today(), settings: clone(DEF_SET), waiting: [], serving: {}, missed: [], done: [], doneCount: 0, calls: [], seq: seq || 0 });
  function normalize(s) {
    if (!s || typeof s !== 'object') return fresh();
    const o = fresh(s.seq);
    o.date = s.date || o.date;
    o.settings = Object.assign(clone(DEF_SET), s.settings || {});
    o.settings.open = openCounters(o.settings); o.settings.counters = Math.max.apply(null, o.settings.open);
    const cs = o.settings.cstat && typeof o.settings.cstat === 'object' ? o.settings.cstat : {}; o.settings.cstat = {};
    Object.keys(cs).forEach(k => { if (CSTAT[cs[k]]) o.settings.cstat[k] = cs[k]; });
    if (!THEMES[o.settings.theme]) o.settings.theme = 'teal';
    ['waiting', 'missed', 'done', 'calls'].forEach(k => { o[k] = Array.isArray(s[k]) ? s[k].slice(-LIM[k]) : []; });
    o.serving = s.serving && typeof s.serving === 'object' ? s.serving : {};
    o.doneCount = Math.max(+s.doneCount || 0, o.done.length);
    return o;
  }

  /* ---------- เสียงภาษาไทย ---------- */
  const TD = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  function thaiNum(v) {
    const s = String(parseInt(v, 10)); if (s === 'NaN') return String(v); if (s === '0') return 'ศูนย์';
    const U = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน']; let o = ''; const L = s.length;
    for (let i = 0; i < L; i++) {
      const d = +s[i], p = L - 1 - i; if (!d) continue;
      if (p === 1) o += d === 1 ? 'สิบ' : d === 2 ? 'ยี่สิบ' : TD[d] + 'สิบ';
      else if (p === 0 && d === 1 && L > 1) o += 'เอ็ด';
      else o += TD[d] + U[p];
    }
    return o;
  }
  const spokenQ = (q, digit) => String(q).replace(/\d+/g, m => ' ' + (digit ? m.split('').map(d => TD[+d]).join(' ') : thaiNum(m)) + ' ').replace(/\s+/g, ' ').trim();
  const buildText = (q, c, s) => ('ขอเชิญหมายเลข ' + spokenQ(q, s.digit) + ' รับยาที่ช่อง ' + thaiNum(c) + ' ' + (s.suffix || '')).trim();
  const voices = () => ('speechSynthesis' in window ? speechSynthesis.getVoices() : []);
  const thaiVoices = () => voices().filter(x => /^th/i.test(x.lang));
  const pickVoice = name => { const v = voices(); return v.find(x => x.name === name) || v.find(x => /^th/i.test(x.lang) && /natural|premwadee|niwat/i.test(x.name)) || v.find(x => /^th/i.test(x.lang)) || null; };
  function speak(text, s, maxMs) {
    return new Promise(res => {
      if (!('speechSynthesis' in window)) return res();
      const u = new SpeechSynthesisUtterance(text); u.lang = 'th-TH';
      const v = pickVoice(s.voice); if (v) u.voice = v; u.rate = +s.rate || 0.9;
      let done = false; const fin = () => { if (!done) { done = true; clearTimeout(t); res(); } };
      u.onend = fin; u.onerror = fin;
      const t = setTimeout(() => { try { speechSynthesis.cancel(); } catch (e) {} fin(); }, maxMs || 15000);   // เสียงค้าง → ยกเลิก ไม่ให้คิวถัดไปเงียบ
      if (speechSynthesis.paused) speechSynthesis.resume(); speechSynthesis.speak(u);   // resume เฉพาะตอนถูกพัก (Edge บางรุ่นเล่นประโยคเดิมซ้ำ)
    });
  }
  let actx;
  function chime() {
    return new Promise(res => {
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        if (actx.state === 'suspended') actx.resume();
        const now = actx.currentTime;
        [[784, 0], [587.3, 0.42]].forEach(([f, d]) => {
          const o = actx.createOscillator(), g = actx.createGain(), o2 = actx.createOscillator(), g2 = actx.createGain();
          o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2;
          g.gain.setValueAtTime(0.0001, now + d); g.gain.exponentialRampToValueAtTime(0.5, now + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + d + 1.3);
          g2.gain.setValueAtTime(0.0001, now + d); g2.gain.exponentialRampToValueAtTime(0.08, now + d + 0.02); g2.gain.exponentialRampToValueAtTime(0.0001, now + d + 0.6);
          o.connect(g).connect(actx.destination); o2.connect(g2).connect(actx.destination);
          o.start(now + d); o.stop(now + d + 1.4); o2.start(now + d); o2.stop(now + d + 0.7);
        });
        setTimeout(res, 850);
      } catch (e) { res(); }
    });
  }

  /* ---------- รับส่งข้อมูลกับ Apps Script (แปลข้อผิดพลาดเป็นภาษาคน) ---------- */
  async function readJSON(res) {
    const txt = await res.text();
    if (!res.ok) throw new Error('เซิร์ฟเวอร์ตอบกลับผิดพลาด (HTTP ' + res.status + ')');
    try { return JSON.parse(txt); }
    catch (e) {
      const msg = txt.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
      throw new Error('Apps Script ทำงานผิดพลาด' + (msg ? ': ' + msg : '') + ' — ตรวจว่า Deploy เป็น New version และ Who has access = Anyone');
    }
  }
  function netErr(e) { return /Failed to fetch|NetworkError|Load failed|network/i.test(e && e.message || '') ? 'ติดต่อเซิร์ฟเวอร์ไม่ได้ (อินเทอร์เน็ตหลุด หรือเครือข่าย รพ. บล็อก script.google.com)' : (e && e.message) || 'ไม่ทราบสาเหตุ'; }
  /* ทุกคำขอมีเวลาจำกัด 20 วิ — เดิมถ้าเน็ตค้างกลางทาง คำขอจะรอตลอดไป ทำให้จอ “ค้าง” ไม่ดึงข้อมูลอีกเลย */
  async function tfetch(url, opt) {
    const ac = 'AbortController' in window ? new AbortController() : null, t = ac && setTimeout(() => ac.abort(), 20000);
    try { return await fetch(url, Object.assign({}, opt, ac ? { signal: ac.signal } : {})); }
    catch (e) { if (e && e.name === 'AbortError') throw new Error('เซิร์ฟเวอร์ไม่ตอบสนองเกิน 20 วินาที'); throw e; }
    finally { t && clearTimeout(t); }
  }
  async function post(body) { return readJSON(await tfetch(CFG.gasUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })); }

  /* ---------- ระบบผู้ใช้ (เก็บใน Google Apps Script) ---------- */
  async function api(action, body) { return post(Object.assign({ action: action, token: auth().token || '' }, body || {})); }
  /* token: sessionStorage (แท็บนี้) หรือ localStorage (ติ๊ก “จดจำ” — เปิดแอปใหม่ไม่ต้องล็อกอิน) */
  function auth() { try { return JSON.parse(ss(AUTH) || ls(AUTH) || '{}') || {}; } catch (e) { return {}; } }
  function setAuth(o, remember) {
    try { localStorage.removeItem(AUTH); } catch (e) {}
    ss(AUTH, o ? JSON.stringify(o) : null);
    if (o && remember) ls(AUTH, JSON.stringify(o));
  }
  function remembered() { return !!ls(AUTH); }

  /* ---------- ตัวจับเวลาที่ไม่ถูกเบราว์เซอร์ชะลอ ----------
     แท็บที่ถูกย่อ/สลับไปหลัง Chrome/Edge จะชะลอ setTimeout เหลือนาทีละครั้ง → จอไม่ส่งสัญญาณ/เรียกคิวช้า
     ใช้ Web Worker นับเวลาแทน (ไม่ถูกชะลอ) — ถ้าเครื่องไม่รองรับ ใช้ setTimeout ปกติ */
  const wtimer = (() => {
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data.id),e.data.ms)'], { type: 'text/javascript' })));
      let n = 0; const cbs = {};
      w.onmessage = e => { const f = cbs[e.data]; delete cbs[e.data]; f && f(); };
      return { set(fn, ms) { const id = ++n; cbs[id] = fn; w.postMessage({ id, ms }); return id; }, clear(id) { delete cbs[id]; } };
    } catch (e) { return { set: (fn, ms) => setTimeout(fn, ms), clear: id => clearTimeout(id) }; }
  })();

  /* ---------- Store: เครื่องเดียว (localStorage) หรือ ออนไลน์ (Google Apps Script) ---------- */
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('pharmq') : null;
  const Store = {
    mode: CFG.gasUrl ? 'cloud' : 'local',
    S: fresh(), serverS: fresh(), v: 0, pending: [], busy: false, gen: 0, lastChange: Date.now(),
    online: true, lastOk: 0, lastErr: '', ping: 0, listeners: [], role: 'operator',
    on(cb) { this.listeners.push(cb); },
    emit() { this.listeners.forEach(cb => { try { cb(this.S); } catch (e) { console.error(e); } }); },
    /* จอแสดงผลออนไลน์ไหม — โหมดออนไลน์ดูว่า “สัญญาณจากจอ” ขยับอยู่หรือเปล่า (เทียบเวลาเครื่องตัวเอง)
       ไม่เอาเวลา Google ไปเทียบนาฬิกาคอม เพราะนาฬิกาคอมที่เพี้ยนเกิน 12 วิ จะขึ้น “ยังไม่เปิด” ตลอด */
    displayAge() { const t = this.mode === 'local' ? (+ls(PING) || 0) : (this.pingSeen || 0); return t ? Date.now() - t : null; },
    displayAlive() { return this.mode === 'local' ? Date.now() - (+ls(PING) || 0) < 12000 : Date.now() - (this.pingSeen || 0) < 20000; },

    async init(role) {
      this.role = role || 'operator';
      if (this.mode === 'local') {
        this.S = normalize(JSON.parse(ls(KEY) || 'null'));
        const reload = () => { this.S = normalize(JSON.parse(ls(KEY) || 'null')); this.emit(); };
        window.addEventListener('storage', e => { if (e.key === KEY) reload(); });
        if (bc) bc.onmessage = reload;
        if (this.role === 'display') { const hb = () => { ls(PING, Date.now()); wtimer.set(hb, 3000); }; hb(); }
        this.emit(); return;
      }
      if (bc) bc.onmessage = e => { if (e.data === 'poll' && this.pollNow) this.pollNow(); };   // บันทึกแล้วบนเครื่องเดียวกัน → ดึงทันที
      await this.poll(); this.emit();
      /* ความถี่ดึงข้อมูล: ปกติ 2 วิ (จอ 1.5 วิ) · เงียบเกิน 10 นาที (เช่น กลางคืน) ช้าลงเป็น 5 วิ
         · หน้าลงข้อมูลที่ถูกย่อ/สลับแท็บ 10 วิ — ลดภาระ Apps Script */
      const gap = () => {
        const h = new Date().getHours(), work = h >= 6 && h < 20;   // 06:00–20:00 = เวลาทำการ
        let ms = this.role === 'display' ? (work ? 1000 : Math.max(1000, CFG.pollMs * 0.75)) : CFG.pollMs;
        /* จอแสดงผลช่วงเวลาทำการ: เร็วตลอด (ไม่ชะลอแม้คนไข้ซา) · นอกเวลา/หน้าลงข้อมูลที่เงียบ: ชะลอ 5 วิ */
        if (Date.now() - this.lastChange > 600000 && !(this.role === 'display' && work)) ms = Math.max(ms, 5000);
        if (this.role !== 'display' && document.hidden) ms = Math.max(ms, 10000);
        return ms;
      };
      let timer, running = false;
      let again = false;
      const loop = async () => {
        if (running) { again = true; return; } running = true; wtimer.clear(timer);
        try { await this.poll(); } finally { running = false; const now = again; again = false; timer = wtimer.set(loop, now ? 0 : gap()); }
      };
      this.pollNow = loop;
      timer = wtimer.set(loop, gap());
      document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });
      ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => { if (Date.now() - this.lastChange > 600000) { this.lastChange = Date.now(); loop(); } }, { passive: true }));
    },

    async poll() {
      if (this.busy) return;
      if (this.pending.length) { await this.flush(); return; }   // ส่งค้างจากเน็ตหลุด → ส่งซ้ำ
      const g = this.gen;
      try {
        const r = await readJSON(await tfetch(CFG.gasUrl + '?action=get&v=' + this.v + '&role=' + this.role + '&_=' + Date.now()));
        if (this.busy || g !== this.gen) return;   // ระหว่างรอ มีการบันทึกใหม่แล้ว → ทิ้งผลเก่า (กันหน้าจอย้อนกลับ)
        this.online = true; this.lastOk = Date.now(); this.lastErr = '';
        const pg = +r.ping || 0;
        if (this.ping && pg && pg !== this.ping) this.pingSeen = Date.now();   // ค่าเปลี่ยน = จอยังส่งสัญญาณอยู่
        this.ping = pg;
        if (r.state !== undefined && (r.v !== this.v || !this.inited)) {
          this.serverS = normalize(r.state); this.v = r.v; this.inited = true; this.recompute();
        }
        this.inited = true;
      } catch (e) { const was = this.online; this.online = false; this.lastErr = netErr(e); if (was) this.emit(); }
    },
    /* ปุ่ม “เชื่อมต่อใหม่”: ลองส่ง/ดึงข้อมูลทันที ไม่ต้องรีเฟรชหน้า (รีเฟรชตอนยังไม่บันทึกจะทำให้ข้อมูลค้างหาย) */
    async reconnect() { if (this.pending.length) await this.flush(); else await this.poll(); this.emit(); return this.online; },
    /* โหลดข้อมูลใหม่ทั้งชุดจากเซิร์ฟเวอร์ (ใช้ตอนสั่งรีเฟรชจอ) */
    async resync() { if (this.mode !== 'cloud') { this.S = normalize(JSON.parse(ls(KEY) || 'null')); this.emit(); return; } this.v = -1; this._js = ''; await this.poll(); this.emit(); },
    /* emit เฉพาะเมื่อข้อมูลเปลี่ยนจริง — กันหน้าจอ re-render ทุก 2 วิ (ทำให้คลิกปุ่มหลุด) */
    recompute() {
      const s = clone(this.serverS); this.pending.forEach(f => f(s));
      const n = normalize(s), js = JSON.stringify(n);
      if (js !== this._js) { this._js = js; this.S = n; this.lastChange = Date.now(); this.emit(); }
    },

    /* fn(state) เปลี่ยนข้อมูลในสถานะ — ต้องไม่มีผลข้างเคียงอื่น */
    mutate(fn) {
      if (this.mode === 'local') {
        const s = normalize(JSON.parse(ls(KEY) || 'null')); fn(s); this.S = normalize(s);
        ls(KEY, JSON.stringify(this.S)); bc && bc.postMessage('u'); this.emit(); return Promise.resolve(true);
      }
      this.pending.push(fn); fn(this.S); this.S = normalize(this.S); this._js = JSON.stringify(this.S); this.lastChange = Date.now(); this.emit();
      return this.flush();
    },
    async flush() {
      if (this.busy) return this.busyP;
      this.busy = true;
      this.busyP = (async () => {
        let tries = 0, failed = false;
        while (this.pending.length && tries < 8) {
          tries++;
          const fns = this.pending.slice(), draft = clone(this.serverS);
          fns.forEach(f => f(draft));
          const st = normalize(draft);
          try {
            const r = await post({ action: 'set', base: this.v, token: auth().token || '', state: st });
            this.online = true; this.lastOk = Date.now(); this.lastErr = '';
            if (r.ok) { this.gen++; this.serverS = st; this.v = r.v; this.pending.splice(0, fns.length); }
            else if (r.conflict) { if (r.v >= 0) { this.gen++; this.serverS = normalize(r.state); this.v = r.v; } else await new Promise(z => setTimeout(z, 800)); }
            else { failed = true; this.pending = []; this.serverS = r.state ? normalize(r.state) : this.serverS; PQ.onError && PQ.onError(r.error || 'บันทึกไม่สำเร็จ'); break; }
          } catch (e) { this.online = false; this.lastErr = netErr(e); this.emit(); break; }
        }
        this.busy = false; this.recompute();
        if (!failed && tries && bc) bc.postMessage('poll');   // จอแสดงผลที่เปิดบนเครื่องนี้ ดึงข้อมูลใหม่ทันที ไม่ต้องรอรอบ
        return !this.pending.length && !failed;   // true = ถึงเซิร์ฟเวอร์แล้วจริง
      })();
      return this.busyP;
    }
  };

  /* ===== ตรวจอัปเดต: ถาม version.json ทุก 60 วิ (ไม่ผ่าน cache) → มีเวอร์ชันใหม่ เรียก cb(เลขใหม่) ===== */
  function watchUpdate(cb) {
    let told = '';
    const chk = async () => {
      try {
        const r = await fetch('version.json?_=' + Date.now(), { cache: 'no-store' });
        if (r.ok) { const j = await r.json(); const nv = String(j.v || ''); if (nv && nv !== APP_VER && nv !== told) { told = nv; cb(nv); } }
      } catch (e) {}
      wtimer.set(chk, CFG.updMs || 60000);
    };
    wtimer.set(chk, Math.min(15000, CFG.updMs || 15000));
  }

  window.PQ = { APP_VER, watchUpdate, wtimer, CFG, AUTH, openCounters, CSTAT, THEMES, api, auth, setAuth, remembered, LIM, pad, esc, today, hhmm, clone, ls, ss, DEF_SET, fresh, normalize, TD, thaiNum, spokenQ, buildText, voices, thaiVoices, pickVoice, speak, chime, Store };
})();
