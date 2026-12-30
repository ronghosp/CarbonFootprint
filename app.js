/* ระบบ Carbon Footprint รพ.ร้องกวาง — หน้าเว็บ
 * หน้าเว็บมีไว้แสดงผลและกรอกเท่านั้น: สิทธิ์ สถานะ และการคำนวณทั้งหมดตัดสินที่หลังบ้าน */
(function () {
'use strict';
var WEB = '0.4.0';
var $ = function (id) { return document.getElementById(id); };
var MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
var MONL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
var ROLE = { ADMIN: 'Admin', ENV: 'เจ้าหน้าที่ ENV', VIEWER: 'ผู้ดูข้อมูล' };
var STX = { NOT_RECORDED: ['ยังไม่บันทึก', 't-none'], RECORDED: ['บันทึกแล้ว', 't-rec'], NO_ACTIVITY: ['ไม่มีกิจกรรม', 't-na'], PENDING_REVIEW: ['รอตรวจสอบ', 't-pend'], VERIFIED: ['ตรวจสอบแล้ว', 't-ok'] };
var TABS = [['1', 'Scope 1'], ['2', 'Scope 2'], ['3', 'Scope 3'], ['Reduction', 'กิจกรรมลดโลกร้อน'], ['Removal', 'การดูดกลับ']];
var FNAME = { 'S1-DIESEL-MB': 'ดีเซล', 'S1-BENZ-MB': 'เบนซิน / แก๊สโซฮอล', 'S1-CNG': 'CNG', 'S1-DIESEL-ST': 'ดีเซล', 'S1-BENZ-ST': 'เบนซิน' };
var ACT = { CREATE: 'บันทึกใหม่', UPDATE: 'แก้ไข', SUBMIT: 'ส่งตรวจ', VERIFY: 'ตรวจแล้ว', UNLOCK: 'ปลดล็อก', NA_PROPOSE: 'เสนอไม่เกี่ยวข้อง', NA_DECIDE: 'พิจารณารายการ', LOGIN: 'เข้าระบบด้วยรหัสเมล', LOGIN_PIN: 'เข้าระบบด้วย PIN', PIN_BAD: 'ใส่ PIN ผิด', PIN_LOCK: 'ใส่ PIN ผิดครบ', DEV_ADD: 'ตั้ง PIN จำเครื่อง', DEV_FORGET: 'เลิกจำเครื่อง', OTP_LOCK: 'ใส่รหัสผิดครบ', OTP_BAD: 'ใส่รหัสผิด', LOGOUT: 'ออกจากระบบ', EXPORT: 'บันทึกเป็น Excel', VEHICLE_VOID: 'เอาการ์ดออก', DENIED: 'ถูกปฏิเสธสิทธิ์', IMPORT: 'นำเข้า Excel', IMPORT_REPLACE: 'แทนที่ด้วยไฟล์', FUEL_CREATE: 'บันทึกน้ำมัน', FUEL_UPDATE: 'แก้น้ำมัน', FUEL_SUM: 'รวมยอดน้ำมัน', VEHICLE_CREATE: 'เพิ่มรถ/เครื่อง', VEHICLE_UPDATE: 'แก้การ์ดรถ', PHOTO_SAVE: 'ใส่รูป', PHOTO_REMOVE: 'เอารูปออก', USER_CREATE: 'เพิ่มผู้ใช้', USER_UPDATE: 'แก้ผู้ใช้', ITEM_UPDATE: 'แก้รายการ', SETTING: 'ตั้งค่า', YEAR_ADD: 'เปิดปีงบ', ROLLBACK: 'คืนค่าเดิม' };

var token = null, D = null, page = 'home', month = null, tab = '1', onlyMissing = false, focusItem = null, busy = 0, seq = 0;
var draft = {}, fdraft = {}, photos = {}, aux = {}, email = '', step = 1, otp = {}, keep = true, lastMe = '', failed = false, imp = null, sel = {}, menu = false, xp = {}, tplBuf = null;

/* ---------- เครื่องมือ ---------- */
function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function fmt(n, d) { return n === null || n === undefined || isNaN(n) ? '–' : Number(n).toLocaleString('en-US', { maximumFractionDigits: d === undefined ? 2 : d }); }
function mShort(m) { return MON[+m.slice(5) - 1] + ' ' + String(+m.slice(0, 4) + 543).slice(2); }
function mLong(m) { return MONL[+m.slice(5) - 1] + ' ' + (+m.slice(0, 4) + 543); }
function dt(s) { return s ? +s.slice(8, 10) + ' ' + MON[+s.slice(5, 7) - 1] + ' ' + String(+s.slice(0, 4) + 543).slice(2) + (s.length > 10 ? ' ' + s.slice(11, 16) : '') : '–'; }
function store(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { } return null; }
function lstore(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } return null; }
function toast(msg, bad) { var t = $('toast'); t.innerHTML = '<div class="fixed bottom-4 left-1/2 z-50 w-[min(92vw,34rem)] -translate-x-1/2 rounded-lg px-4 py-3 text-white shadow-lg ' + (bad ? 'bg-red-800' : 'bg-green-900') + '">' + esc(msg) + '</div>'; clearTimeout(toast.t); toast.t = setTimeout(function () { t.innerHTML = ''; }, bad ? 9000 : 4500); }
function tag(st) { var x = STX[st] || STX.NOT_RECORDED; return '<span class="tag ' + x[1] + '">' + x[0] + '</span>'; }
/** รับเลขไทยและจุลภาค · คืน null เมื่อว่าง, NaN เมื่อไม่ใช่ตัวเลข */
function toNum(s) { s = String(s).trim().replace(/[๐-๙]/g, function (c) { return c.charCodeAt(0) - 0x0E50; }); if (!s) return null; if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) return NaN; return Number(s.replace(/,/g, '')); }
function can(r) { return D && r.indexOf(D.me.role) >= 0; }
function editor() { return can(['ADMIN', 'ENV']); }

/* ---------- เครื่องที่จำไว้ ---------- */
/** เครื่องเก็บ token ของตัวเอง ชื่อ และวันหมดอายุ ไม่เก็บ PIN · step: 1 อีเมล 2 รหัส 3 ตั้ง PIN 4 ใส่ PIN */
function dev() { try { var o = JSON.parse(lstore('cf_dev') || 'null'); if (o && /^[0-9a-f]{64}$/.test(o.t) && Date.parse(o.x) > Date.now()) return o; if (o) lstore('cf_dev', null); } catch (e) { } return null; }
function firstStep() { return dev() ? 4 : 1; }
function canKeep() { lstore('cf_p', '1'); var y = lstore('cf_p') === '1'; lstore('cf_p', null); return y && !!(window.crypto && crypto.getRandomValues); }
function rand64() { var a = new Uint8Array(32); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
function dropDev(t) { var o = dev(); if (o && o.t === t) lstore('cf_dev', null); }
function digits(s) { return String(s).replace(/[๐-๙]/g, function (c) { return c.charCodeAt(0) - 0x0E50; }).replace(/\s/g, ''); }

/* ---------- ติดต่อหลังบ้าน ---------- */
function api(p) {
  if (token) p.t = token;
  if (window.CARBON_DEMO) return window.CARBON_DEMO(p);
  if (!/^https:\/\/script\.google\.com\//.test(window.CARBON_API || '')) return Promise.reject({ code: 'NOAPI', msg: 'ยังไม่ได้ตั้งค่าหลังบ้าน ให้ผู้ดูแลดูคู่มือติดตั้ง' });
  var c = new AbortController(), to = setTimeout(function () { c.abort(); }, 90000);
  return fetch(window.CARBON_API, { method: 'POST', body: JSON.stringify(p), signal: c.signal, credentials: 'omit' }).then(function (r) { return r.json(); }).catch(function () { throw { code: 'NET', msg: 'ติดต่อระบบไม่ได้ จึงยังไม่ยืนยันว่าบันทึกแล้ว ค่าที่กรอกยังอยู่ กดบันทึกซ้ำได้ ไม่นับซ้ำ' }; }).finally(function () { clearTimeout(to); });
}
function call(p, quiet) {
  busy++; paintBusy();
  return api(p).then(function (r) { if (!r.ok) throw r; return r; }).catch(function (e) {
    if (!e || !e.code) e = { code: 'ERR', msg: 'หน้าเว็บขัดข้อง โหลดหน้าใหม่แล้วลองอีกครั้ง' };
    if (e.code === 'AUTH') { token = null; store('cf_t', null); D = null; step = firstStep(); toast('หมดเวลาเข้าระบบ เข้าใหม่แล้วค่าที่กรอกค้างไว้ยังอยู่', true); render(); } else if (!quiet) toast(e.msg, true);
    throw e;
  }).finally(function () { busy--; paintBusy(); });
}
function paintBusy() { document.querySelectorAll('[data-busy]').forEach(function (b) { b.disabled = busy > 0 || b.hasAttribute('data-off'); }); var s = $('busy'); if (s) s.classList.toggle('hidden', !busy); }
function load(fy, after) {
  var my = ++seq;
  return call({ a: 'load', fy: fy || (D && D.fy) || undefined }).then(function (r) {
    if (my !== seq) return; var first = !D || D.fy !== r.fy; D = r; if (xp.bk && r.bk && xp.bk.m === r.bk.m && !r.bk.at) r.bk = xp.bk; lastMe = r.me.id; D.by = {}; D.recs.forEach(function (x) { D.by[x.m + '|' + x.i] = x; }); D.item = {}; var dup = {}; D.items.forEach(function (x) { D.item[x.id] = x; dup[x.nm] = (dup[x.nm] || 0) + 1; });
    D.items.forEach(function (x) { x.lb = x.nm.replace(/\.{4,}/, '') + (dup[x.nm] > 1 ? ' (' + (/^S1-WW/.test(x.id) ? x.ds : x.cat) + ')' : ''); }); // ชื่อใน V7 ซ้ำกันได้ จึงบอกหมวดกำกับในรายการรวม
    D.na = {}; D.iy.forEach(function (x) { D.na[x.i] = x; }); D.fby = {}; D.fuel.forEach(function (x) { D.fby[x.m + '|' + x.c] = x; });
    Object.keys(sel).forEach(function (k) { if (k[0] !== 'n' && !(D.by[k] && D.by[k].rev === sel[k])) delete sel[k]; }); // ติ๊กไว้แล้วมีคนแก้ค่า ต้องดูและติ๊กใหม่
    if (first) readDrafts(); var open = D.months.filter(function (m) { return m.open; }); if (!month || !D.months.some(function (m) { return m.m === month; })) month = open.length ? open[open.length - 1].m : D.months[0].m;
    settle(); if (after) after(); render();
  });
}

/* ---------- ร่างที่ยังไม่บันทึก: เก็บในเครื่องนี้ จนหลังบ้านยืนยัน ---------- */
function dk() { return 'cf_draft_' + D.me.id + '_' + D.fy; }
function readDrafts() { try { var o = JSON.parse(lstore(dk()) || '{}'); draft = o.d || {}; fdraft = o.f || {}; } catch (e) { draft = {}; fdraft = {}; } }
function keepDrafts() { if (!D) return; lstore(dk(), Object.keys(draft).length || Object.keys(fdraft).length ? JSON.stringify({ d: draft, f: fdraft }) : null); }
function serverVal(i, m) { var r = D.by[m + '|' + i]; return { v: r && r.v !== null && r.st !== 'NOT_RECORDED' ? String(r.v) : '', tx: r ? r.tx : '', na: !!(r && r.na), rm: r ? r.rm : '', rev: r ? r.rev : 0, st: r ? r.st : 'NOT_RECORDED', r: r }; }
function cur(i, m) { var s = serverVal(i, m), d = draft[m + '|' + i]; return d ? { v: d.v, tx: d.tx, na: d.na, rm: d.rm, rev: d.rev, st: s.st, r: s.r, dirty: true, stale: d.rev !== s.rev, sv: s } : s; }
function setDraft(i, m, k, v) { var s = serverVal(i, m), key = m + '|' + i, d = draft[key] || { v: s.v, tx: s.tx, na: s.na, rm: s.rm, rev: s.rev }; d[k] = v; if (k === 'na' && v) { d.v = ''; d.tx = ''; } if ((k === 'v' || k === 'tx') && v) d.na = false; if (d.v === s.v && d.tx === s.tx && d.na === s.na && d.rm === s.rm) delete draft[key]; else draft[key] = d; keepDrafts(); }
function dirtyOf(m) { return Object.keys(draft).filter(function (k) { return k.slice(0, 7) === m; }).map(function (k) { return k.slice(8); }); }
function fcur(c, m) { var r = D.fby[m + '|' + c], d = fdraft[m + '|' + c], s = { v: r && r.v !== null && !r.nu ? String(r.v) : '', nu: !!(r && r.nu), rm: r ? r.rm : '', rev: r ? r.rev : 0, r: r }; return d ? { v: d.v, nu: d.nu, rm: d.rm, rev: d.rev, r: r, dirty: true, stale: d.rev !== s.rev, sv: s } : s; }
function setF(c, m, k, v) { var key = m + '|' + c, had = fdraft[key]; delete fdraft[key]; var s = fcur(c, m), d = had || { v: s.v, nu: s.nu, rm: s.rm, rev: s.rev }; d[k] = v; if (k === 'nu' && v) d.v = ''; if (k === 'v' && v) d.nu = false; if (d.v !== s.v || d.nu !== s.nu || d.rm !== s.rm) fdraft[key] = d; keepDrafts(); }
function fdirty(m) { return Object.keys(fdraft).filter(function (k) { return k.slice(0, 7) === m; }).map(function (k) { return k.slice(8); }); }

/** หลังโหลดใหม่: ค่าที่ตรงกับฐานข้อมูลแล้วไม่ใช่ค่าค้าง (เช่น บันทึกถึงแล้วแต่คำตอบหาย) */
function settle() {
  var n = function (v) { var x = toNum(v); return x === null || isNaN(x) ? String(v) : String(x); };
  Object.keys(draft).forEach(function (k) { var d = draft[k], s = serverVal(k.slice(8), k.slice(0, 7)); if (n(d.v) === n(s.v) && d.tx === s.tx && d.na === s.na && d.rm.trim() === s.rm) delete draft[k]; });
  Object.keys(fdraft).forEach(function (k) { var d = fdraft[k]; delete fdraft[k]; var s = fcur(k.slice(8), k.slice(0, 7)); if (n(d.v) !== n(s.v) || d.nu !== s.nu) fdraft[k] = d; });
  keepDrafts();
}
/** บันทึกสำเร็จ: ลบเฉพาะค่าที่ส่งไป ถ้าผู้ใช้พิมพ์ต่อระหว่างรอ ให้เก็บค่าใหม่ไว้และอ้างอิงรุ่นล่าสุด */
function saved(box, sent, rev) { Object.keys(sent).forEach(function (k) { if (!box[k]) return; if (JSON.stringify(box[k]) === sent[k]) delete box[k]; else sent[k] = 1; }); keepDrafts(); return function () { Object.keys(sent).forEach(function (k) { if (sent[k] === 1 && box[k]) box[k].rev = rev(k); }); keepDrafts(); }; }
function snap(box, keys) { var o = {}; keys.forEach(function (k) { if (box[k]) o[k] = JSON.stringify(box[k]); }); return o; }
function staleBox(x, kind, id) {
  var s = x.sv, v = s.na || s.nu ? 'ไม่มีกิจกรรม' : s.tx || (s.v === '' ? 'ว่าง' : fmt(Number(s.v)));
  return '<span class="tag t-none">มีคนแก้เป็น ' + esc(v) + '</span><button class="btn3 min-h-0 py-0.5" data-act="useMine" data-k="' + kind + '" data-i="' + id + '">ใช้ค่าของฉัน</button><button class="btn3 min-h-0 py-0.5" data-act="useTheirs" data-k="' + kind + '" data-i="' + id + '">ใช้ค่าในระบบ</button>';
}

/* ---------- ความหมายของแต่ละรายการ ---------- */
function mo(m) { return D.months.filter(function (x) { return x.m === m; })[0]; }
function naState(i) { return D.na[i] ? D.na[i].st : ''; }
function needed(i) { return i.ty !== 'auto' && i.ac && naState(i.id) !== 'APPROVED'; }
function serves(c, m) { return c.s <= m && (!c.e || m <= c.e); }
function carsOf(item, m) { return D.cars.filter(function (c) { return c.f === item && serves(c, m); }); }
/** รายการเชื้อเพลิงที่มีรถใช้งาน → กรอกในแท็บน้ำมัน (ยกเว้นเดือนที่บันทึกยอดรวมไว้แล้ว) */
function fromFuel(i, m) { if (!D.fuelItems[i]) return false; var r = D.by[m + '|' + i]; return r && r.st !== 'NOT_RECORDED' ? r.src === 'FUEL_TAB' : carsOf(i, m).length > 0; }
function missingOf(m) { return D.items.filter(function (i) { return needed(i) && i.rq && serverVal(i.id, m).st === 'NOT_RECORDED'; }); }

/* ---------- โครงหน้า ---------- */
function render() { // วาดใหม่แล้วคืนเคอร์เซอร์ให้ช่องที่กำลังพิมพ์
  var f = document.activeElement, id = f && f.id && $('app').contains(f) ? f.id : '', a = null, b = null; if (id) try { a = f.selectionStart; b = f.selectionEnd; } catch (e) { }
  draw(); var n = id && !focusItem ? $(id) : null; if (n && n !== document.activeElement && !n.disabled) { n.focus({ preventScroll: true }); try { if (a !== null) n.setSelectionRange(a, b); } catch (e) { } }
}
function draw() {
  var A = $('app');
  if (!token || !D || step === 3) { A.innerHTML = token && step !== 3 && failed ? '<div class="flex min-h-screen flex-col items-center justify-center gap-3 p-4 text-center"><p>เข้าระบบแล้ว แต่ยังโหลดข้อมูลไม่ได้</p><button class="btn" data-act="retry" data-busy>ลองใหม่</button><button class="btn3" data-act="logout">ออกจากระบบ</button></div>' : token && step !== 3 ? '<div class="flex min-h-screen items-center justify-center gap-3 text-green-900"><span class="spin"></span>กำลังโหลดข้อมูล</div>' : loginView(); var f = $(['', 'em', 'cd', 'p1', dev() ? 'pn' : 'em'][step]); if (f) f.focus(); paintBusy(); return; }
  var P = [['home', 'ภาพรวมข้อมูล'], ['entry', 'บันทึกรายเดือน'], ['fuel', 'น้ำมัน'], ['na', 'รายการที่ใช้ในปีนี้'], ['result', 'ผลคำนวณ'], ['ef', 'ค่า EF']], pend = can(['ADMIN']) ? reviewList().length : 0, naP = D.iy.filter(function (x) { return x.st === 'PROPOSED'; }).length;
  if (can(['ADMIN'])) P.splice(3, 0, ['review', 'ตรวจสอบข้อมูล', pend]); if (editor() && D.imp) P.splice(P.length - 2, 0, ['import', 'นำเข้า Excel']); if (D.xp) P.splice(P.length - 2, 0, ['export', 'บันทึกเป็น Excel']); if (can(['ADMIN'])) P.push(['users', 'ผู้ใช้'], ['settings', 'ตั้งค่า'], ['audit', 'ประวัติการแก้ไข']);
  P.forEach(function (x) { if (x[0] === 'na' && can(['ADMIN'])) x[2] = naP; }); if (!P.some(function (x) { return x[0] === page; })) page = 'home';
  A.innerHTML = '<div class="md:flex">' +
    '<header class="sticky top-0 z-30 flex items-center gap-3 bg-green-800 px-3 py-2 text-white md:hidden"><button class="rounded-lg px-3 py-2 text-xl" data-act="menu" aria-label="เปิดเมนู" aria-expanded="' + menu + '">☰</button><b class="truncate">Carbon Footprint</b></header>' +
    (menu ? '<div class="fixed inset-0 z-30 bg-black/40 md:hidden" data-act="menu"></div>' : '') +
    '<aside class="' + (menu ? 'fixed inset-y-0 left-0 z-40 flex' : 'hidden') + ' w-64 shrink-0 flex-col bg-green-800 p-3 md:sticky md:top-0 md:flex md:h-screen"><div class="px-2 pb-4 pt-2 text-white"><b class="text-lg">Carbon Footprint</b><div class="text-green-100">รพ.ร้องกวาง</div></div><nav class="flex-1 space-y-1 overflow-y-auto">' +
    P.map(function (x) { return '<button class="nav ' + (page === x[0] ? 'on' : '') + '" data-act="go" data-p="' + x[0] + '"' + (page === x[0] ? ' aria-current="page"' : '') + '><span>' + x[1] + '</span>' + (x[2] ? '<span class="rounded-full bg-amber-300 px-2 text-sm font-bold text-amber-950">' + x[2] + '</span>' : '') + '</button>'; }).join('') +
    '</nav><div class="border-t border-green-600 px-2 pt-3 text-green-50"><div class="truncate font-bold">' + esc(D.me.name) + '</div><div class="text-sm">' + ROLE[D.me.role] + '</div><button class="mt-1 underline" data-act="logout">ออกจากระบบ</button>' + (dev() ? '<button class="mt-1 block text-sm underline" data-act="forget">เลิกจำเครื่องนี้</button>' : '') + '<div class="mt-2 text-xs text-green-100">เว็บ ' + WEB + ' · หลังบ้าน ' + esc(D.ver) + '</div></div></aside>' +
    '<main class="min-w-0 flex-1 p-3 pb-28 md:p-6 md:pb-28"><div class="mx-auto max-w-6xl">' + head(P) + VIEW[page]() + '</div></main></div>';
  paintBusy(); if (page === 'fuel') fillPhotos();
  if (focusItem) { var el = $('f-' + focusItem); focusItem = null; if (el) { el.focus(); if (el.scrollIntoView) el.scrollIntoView({ block: 'center' }); } }
}
function head(P) {
  var t = P.filter(function (x) { return x[0] === page; })[0][1], noYear = ['users', 'settings', 'audit', 'ef', 'import', 'export'].indexOf(page) >= 0;
  return '<div class="mb-4 flex flex-wrap items-center justify-between gap-3"><h1>' + t + '</h1><div class="flex items-center gap-2"><span id="busy" class="spin hidden text-green-800" aria-label="กำลังทำงาน"></span><button class="btn3 whitespace-nowrap" data-act="refresh" data-busy title="ดึงข้อมูลล่าสุด อยู่หน้าเดิม">↻ รีเฟรช</button>' + (noYear ? '' : '<label for="fy" class="whitespace-nowrap text-slate-600">ปีงบประมาณ</label><select id="fy" class="w-28" data-ch="fy">' + D.years.map(function (y) { return '<option' + (y.fy === D.fy ? ' selected' : '') + '>' + y.fy + '</option>'; }).join('') + '</select>') + '</div></div>' +
    (needBackup() && page !== 'export' ? '<div class="note mb-4 flex flex-wrap items-center justify-between gap-2"><span>เดือน' + mLong(D.bk.m) + ' ยังไม่ได้สำรองข้อมูลเป็นไฟล์ Excel</span><button class="btn" data-act="xpGo" data-fy="' + D.bk.fy + '" data-busy>บันทึก Excel</button></div>' : '') +
    (!noYear && D.fy < 2570 ? '<div class="info mb-4">ปีงบ ' + D.fy + ' เป็นข้อมูลย้อนหลัง' + (!D.imp ? ' ดูได้อย่างเดียว' : (editor() ? ' นำเข้าจาก Excel หรือกรอกเองได้' : '') + ' ค่าที่ Admin ตรวจแล้วเท่านั้นจึงนับในผลคำนวณ' + (histWait() ? ' ตอนนี้รอตรวจ ' + histWait() + ' ค่า' : '')) + '</div>' : '');
}
function loginView() {
  return '<div class="flex min-h-screen items-center justify-center p-4"><div class="w-full max-w-sm"><div class="mb-5 text-center"><div class="text-2xl font-bold text-green-900">Carbon Footprint</div><div class="text-slate-600">โรงพยาบาลร้องกวาง</div></div><div class="card space-y-4 p-6">' +
    (step === 4 && dev() ? '<form data-sub="pin" class="space-y-4"><p>สวัสดี <b>' + esc(dev().n) + '</b></p><div><label class="lb" for="pn">PIN 6 หลัก</label><input id="pn" type="password" class="text-center text-2xl tracking-[.4em]" inputmode="numeric" autocomplete="off" maxlength="6" required></div><button class="btn w-full" data-busy>เข้าระบบ</button><button type="button" class="btn3 w-full" data-act="useMail">ลืม PIN หรือใช้บัญชีอื่น</button><button type="button" class="btn3 w-full" data-act="forget">เลิกจำเครื่องนี้</button><p class="text-sm text-slate-600">เครื่องนี้จำไว้ถึง ' + dt(dev().x).replace(/ \d\d:\d\d$/, '') + '</p></form>'
      : step === 3 ? '<form data-sub="setpin" class="space-y-4"><p><b>ตั้ง PIN 6 หลัก</b> ใช้เข้าระบบบนเครื่องนี้ ' + otp.pin + ' วัน โดยไม่ต้องรอรหัสทางอีเมล</p>' + (dev() && dev().u !== otp.me.id ? '<div class="note">เครื่องนี้จำ ' + esc(dev().n) + ' ไว้อยู่ ถ้าตั้ง PIN จะแทนที่ของคนเดิม</div>' : '') + '<div><label class="lb" for="p1">PIN ใหม่</label><input id="p1" type="password" class="text-center text-2xl tracking-[.4em]" inputmode="numeric" autocomplete="off" maxlength="6" required></div><div><label class="lb" for="p2">ใส่ PIN เดิมอีกครั้ง</label><input id="p2" type="password" class="text-center text-2xl tracking-[.4em]" inputmode="numeric" autocomplete="off" maxlength="6" required></div><button class="btn w-full" data-busy>ตั้ง PIN และเข้าระบบ</button><button type="button" class="btn3 w-full" data-act="skipPin" data-busy>ไม่จำเครื่องนี้</button></form>'
      : step === 1 || step === 4 ? '<form data-sub="otp" class="space-y-4"><div><label class="lb" for="em">อีเมล Gmail ที่ได้รับสิทธิ์</label><input id="em" type="email" autocomplete="email" inputmode="email" required value="' + esc(email) + '"></div><button class="btn w-full" data-busy>ขอรหัสเข้าระบบ</button>' + (dev() ? '<button type="button" class="btn3 w-full" data-act="usePin">เข้าด้วย PIN ของ ' + esc(dev().n) + '</button>' : '') + '</form>' + (window.CARBON_DEMO_LOGIN ? window.CARBON_DEMO_LOGIN() : '')
      : '<form data-sub="code" class="space-y-4"><p>ถ้า <b class="break-all">' + esc(email) + '</b> มีสิทธิ์ จะได้รับรหัส 6 หลักทางอีเมล ใช้ได้ 5 นาที</p><p class="text-sm text-slate-600">อ้างอิง <b>' + esc(otp.ref) + '</b> ต้องตรงกับในอีเมล ถ้าไม่ได้รับใน 2 นาที ดูในโฟลเดอร์สแปม หรือรอ 1 ชั่วโมงแล้วขอใหม่ ถ้ายังไม่ได้ ให้แจ้งผู้ดูแลระบบ</p>' + (window.CARBON_DEMO_MAIL ? window.CARBON_DEMO_MAIL() : '') + '<div><label class="lb" for="cd">รหัส 6 หลัก</label><input id="cd" class="text-center text-2xl tracking-[.4em]" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></div>' + (otp.pin && canKeep() ? '<label class="flex items-start gap-2"><input id="kp" type="checkbox" class="mt-1" data-ch="keep"' + (keep ? ' checked' : '') + '><span>จำเครื่องนี้ ' + otp.pin + ' วัน ครั้งต่อไปใช้ PIN<span class="block text-sm text-slate-600">ถ้าเป็นเครื่องที่ใช้ร่วมกันหลายคน ให้เอาออก</span></span></label>' : '') + '<button class="btn w-full" data-busy>เข้าระบบ</button><button type="button" class="btn3 w-full" data-act="back">เปลี่ยนอีเมลหรือขอรหัสใหม่</button></form>') +
    '</div><p class="mt-4 text-center text-sm text-slate-500">เว็บ ' + WEB + '</p></div></div>';
}

var VIEW = {};
/* ---------- ภาพรวมข้อมูล ---------- */
VIEW.home = function () {
  var c = mo(month), miss = c.open ? missingOf(month) : [], pct = c.n ? Math.floor(c.x / c.n * 100) : 0;
  var strip = '<div class="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">' + D.months.map(function (x) { var w = { green: 'ครบ ตรวจแล้ว', yellow: x.y ? 'ขาด ' + x.y : 'รอตรวจ ' + (x.x - x.ok), red: 'ขาด ' + x.y, grey: x.open ? 'ไม่มีข้อมูล' : 'ยังไม่ถึงรอบ' }[x.color]; return '<button class="rounded-lg border-l-4 px-3 py-2 text-left c-' + x.color + (x.m === month ? ' ring-2 ring-blue-500' : '') + '" data-act="month" data-m="' + x.m + '" aria-pressed="' + (x.m === month) + '"><b>' + mShort(x.m) + '</b><div class="text-sm">' + w + '</div></button>'; }).join('') + '</div>';
  var kp = function (l, v, k) { return '<div class="card"><div class="text-slate-600">' + l + '</div><div class="text-3xl font-bold ' + (k || 'text-slate-800') + '">' + v + '</div></div>'; };
  return '<section class="card mb-4"><h2 class="mb-3">ความครบถ้วน 12 เดือน</h2>' + strip + '</section><h2 class="mb-2 text-lg">เดือน' + mLong(month) + '</h2>' +
    (!c.open ? '<div class="info">เดือนนี้ยังไม่สิ้นสุด จึงยังไม่ต้องบันทึก</div>' :
      '<div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">' + kp('ต้องบันทึก', c.n) + kp('บันทึกแล้ว', c.x, 'text-green-800') + kp('ยังไม่บันทึก', c.y, c.y ? 'text-red-700' : '') + kp('ความครบถ้วน', pct + '%') + '</div>' +
      (miss.length ? '<section class="card"><div class="mb-2 flex flex-wrap items-center justify-between gap-2"><h2>ยังไม่บันทึก ' + miss.length + ' รายการ</h2><span class="text-sm text-slate-600">ครบกำหนด ' + dt(c.due) + '</span></div>' + (sugLeft().length && editor() ? '<div class="note mb-2">ในนี้มี ' + sugLeft().length + ' รายการที่ V7 ไม่เคยมีข้อมูลเลย 3 ปี <button class="font-bold underline" data-act="go" data-p="na">ตั้งเป็นไม่เกี่ยวข้องทีเดียว</button></div>' : '') + '<ul class="divide-y divide-slate-200">' + miss.map(function (i) { return '<li><button class="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:text-blue-700" data-act="jump" data-i="' + i.id + '"><span class="min-w-0">' + esc(i.lb) + '</span><span class="tag t-na">' + tabName(i.sc) + '</span></button></li>'; }).join('') + '</ul></section>' : '<div class="card text-green-900">บันทึกครบทุกรายการแล้ว' + (c.ok < c.n ? ' เหลือรอตรวจสอบ ' + (c.n - c.ok) + ' รายการ' : ' และตรวจสอบครบแล้ว') + '</div>'));
};
function tabName(s) { return TABS.filter(function (t) { return t[0] === s; })[0][1]; }
function sugLeft() { return D.items.filter(function (i) { return i.sug && i.ac && !/APPROVED|PROPOSED/.test(naState(i.id)) && !D.recs.some(function (r) { return r.i === i.id && r.st !== 'NOT_RECORDED'; }) && !(D.fuelItems[i.id] && D.cars.some(function (c) { return c.f === i.id; })); }); }
function pills() { return '<div class="mb-4 flex gap-2 overflow-x-auto pb-1">' + D.months.map(function (x) { return '<button class="whitespace-nowrap rounded-full border px-3 py-1.5 c-' + x.color + (x.m === month ? ' font-bold ring-2 ring-blue-500' : '') + '" data-act="month" data-m="' + x.m + '" aria-pressed="' + (x.m === month) + '">' + mShort(x.m) + '</button>'; }).join('') + '</div>'; }

/* ---------- บันทึกรายเดือน ---------- */
VIEW.entry = function () {
  var c = mo(month), last = D.recs.filter(function (r) { return r.m === month; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; })[0];
  var h = pills(); if (!c.open) return h + '<div class="info">' + mLong(month) + ' ยังไม่สิ้นสุด จึงยังบันทึกไม่ได้</div>';
  h += '<div class="card mb-4 flex flex-wrap gap-x-8 gap-y-1"><div>เดือน <b>' + mLong(month) + '</b></div><div>ผู้บันทึก <b>' + esc(D.me.name) + '</b></div><div>บันทึกล่าสุด <b>' + (last ? dt(last.at) : 'ยังไม่มี') + '</b></div><div>ทั้งหมด <b>' + c.n + '</b> · บันทึกแล้ว <b class="text-green-800">' + c.x + '</b> · ยังไม่บันทึก <b class="' + (c.y ? 'text-red-700' : '') + '">' + c.y + '</b></div></div>';
  h += '<div class="flex gap-1 overflow-x-auto" role="tablist">' + TABS.map(function (t) { var n = missingOf(month).filter(function (i) { return i.sc === t[0]; }).length; return '<button class="tab ' + (tab === t[0] ? 'on' : '') + '" role="tab" aria-selected="' + (tab === t[0]) + '" data-act="tab" data-t="' + t[0] + '">' + t[1] + (n ? ' <span class="tag t-none">' + n + '</span>' : '') + '</button>'; }).join('') + '</div><section class="rounded-b-xl rounded-tr-xl border border-slate-200 bg-white pb-2">';
  h += '<label class="flex items-center gap-2 px-3 py-3"><input type="checkbox" data-ch="only"' + (onlyMissing ? ' checked' : '') + '>แสดงเฉพาะที่ยังไม่บันทึก</label>';
  var cat = '', any = false;
  D.items.filter(function (i) { return i.sc === tab && i.ac; }).forEach(function (i) {
    if (naState(i.id) === 'APPROVED') return; var x = cur(i.id, month); if (onlyMissing && (i.ty === 'auto' || (x.st !== 'NOT_RECORDED' && !x.dirty))) return; any = true;
    if (i.cat !== cat) { cat = i.cat; h += '<h2 class="border-t border-slate-200 bg-slate-50 px-3 py-2">' + esc(cat) + '</h2>'; } h += entryRow(i, x);
  });
  if (!any) h += '<p class="px-3 py-6 text-slate-600">ไม่มีรายการที่ยังไม่บันทึกในแท็บนี้</p>'; h += '</section>';
  var na = D.items.filter(function (i) { return i.sc === tab && naState(i.id) === 'APPROVED'; }).length; if (na) h += '<p class="mt-2 text-sm text-slate-600">ซ่อน ' + na + ' รายการที่อนุมัติแล้วว่าปีนี้ไม่เกี่ยวข้อง</p>';
  if (editor()) { var d = dirtyOf(month).length, sub = submitList(month).length; h += bar((d ? 'ยังไม่บันทึกลงระบบ ' + d + ' รายการ' : 'ไม่มีค่าที่ค้างบันทึก'), '<button class="btn" data-act="saveAll" data-busy' + (d ? '' : ' data-off disabled') + '>บันทึกทั้งหมด</button><button class="btn2" data-act="submit" data-busy' + (sub && !d ? '' : ' data-off disabled') + '>ส่งตรวจ ' + (sub || '') + '</button>'); }
  return h;
};
function bar(l, r) { return '<div class="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 md:left-64"><div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2 md:px-6"><span id="barl">' + l + '</span><span class="flex gap-2">' + r + '</span></div></div>'; }
function entryRow(i, x) {
  var name = '<div class="min-w-0"><label for="f-' + i.id + '" class="font-medium">' + esc(i.nm) + '</label>' + (i.ds && i.sc !== '2' && i.ty !== 'auto' && i.ds !== i.cat ? '<div class="text-sm text-slate-500">' + esc(i.ds) + '</div>' : '') + '</div>';
  if (i.ty === 'auto') { var s = D.by[month + '|' + i.au]; return '<div class="row text-slate-600">' + '<div>' + esc(i.nm) + '<div class="text-sm">คำนวณเองจาก' + esc(D.item[i.au].nm) + '</div></div><div class="num">' + (s && s.st !== 'NOT_RECORDED' ? fmt(s.v) + ' ' + esc(i.un) : '–') + '</div><span></span><span class="tag t-na">ไม่ต้องกรอก</span></div>'; }
  if (fromFuel(i.id, month)) return '<div class="row"><div>' + esc(i.nm) + '<div class="text-sm text-slate-500">รวมจากแท็บน้ำมัน ' + carsOf(i.id, month).length + ' คัน/เครื่อง</div></div><div class="num font-bold">' + (x.st === 'NOT_RECORDED' ? '–' : fmt(x.r.v) + ' ' + esc(i.un)) + '</div><button id="f-' + i.id + '" class="btn3" data-act="go" data-p="fuel">ไปแท็บน้ำมัน</button>' + tag(x.st) + '</div>';
  var lock = x.st === 'VERIFIED' || !editor(), dis = lock ? ' disabled' : '';
  var inp = i.ty === 'list' ? '<select id="f-' + i.id + '" data-in="tx" data-i="' + i.id + '"' + dis + '><option value="">เลือก</option>' + D.types.map(function (t) { return '<option' + (x.tx === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>'
    : '<div class="flex items-center gap-2"><input id="f-' + i.id + '" class="num" inputmode="decimal" autocomplete="off" placeholder="ยังไม่บันทึก" value="' + esc(x.v) + '" data-in="v" data-i="' + i.id + '"' + dis + '><span class="w-20 shrink-0 text-sm text-slate-600">' + esc(i.un) + '</span></div>';
  return '<div class="row" id="r-' + i.id + '">' + name + inp + '<label class="flex items-center gap-2 text-sm"><input type="checkbox" data-in="na" data-i="' + i.id + '"' + (x.na ? ' checked' : '') + dis + '>ไม่มีกิจกรรม</label><div class="flex flex-wrap items-center gap-1" id="s-' + i.id + '">' + rowState(i.id, x) + '</div>' +
    '<details class="md:col-span-4 text-sm"' + (x.rm ? ' open' : '') + '><summary class="cursor-pointer text-slate-500">หมายเหตุ' + (x.r ? ' · ' + esc(D.names[x.r.by] || '') + ' ' + dt(x.r.at) : '') + '</summary><input class="mt-1" maxlength="300" placeholder="หมายเหตุ (ไม่บังคับ)" value="' + esc(x.rm) + '" data-in="rm" data-i="' + i.id + '"' + dis + '></details></div>';
}
function rowState(id, x) { return x.stale ? staleBox(x, 'd', id) : x.dirty ? '<span class="tag t-draft">ยังไม่ได้บันทึก</span><button class="btn3 min-h-0 py-0.5" data-act="saveOne" data-i="' + id + '" data-busy>บันทึก</button>' : tag(x.st) + (x.st === 'VERIFIED' && can(['ADMIN']) ? '<button class="btn3 min-h-0 py-0.5" data-act="unlock" data-i="' + id + '" data-busy>ปลดล็อก</button>' : ''); }
function submitList(m) { return D.recs.filter(function (r) { return r.m === m && (r.st === 'RECORDED' || r.st === 'NO_ACTIVITY'); }); }

function saveItems(ids, opt) {
  opt = opt || {}; var m = opt.m || (opt.m = month), list = [], bad = null, keys = ids.map(function (i) { return m + '|' + i; }); if (ids.some(function (i) { return cur(i, m).stale; })) { toast('มีรายการที่คนอื่นแก้ไว้ เลือกก่อนว่าจะใช้ค่าไหน', true); return Promise.resolve(); } var sent = snap(draft, keys);
  ids.forEach(function (i) { var x = cur(i, m), v = D.item[i].ty === 'list' ? null : toNum(x.v); if (v !== null && isNaN(v)) bad = bad || i; list.push({ i: i, v: x.na ? null : v, tx: x.tx, na: x.na, rm: x.rm, rev: x.rev }); });
  if (bad) { toast(D.item[bad].nm + ': ใส่ได้เฉพาะตัวเลขตั้งแต่ 0 ขึ้นไป', true); if ($('f-' + bad)) $('f-' + bad).focus(); return Promise.resolve(); }
  return call({ a: 'save', month: m, list: list, reason: opt.reason, okOdd: opt.okOdd }, true).then(function (r) { return load(null, saved(draft, sent, function (k) { return serverVal(k.slice(8), m).rev; })).then(function () { toast(r.saved ? 'บันทึกแล้ว ' + r.saved + ' รายการ ยืนยันจากฐานข้อมูล' : 'บันทึกแล้ว ค่าตรงกับฐานข้อมูล'); }); })
    .catch(function (e) { return retryAsk(e, opt, function (o) { return saveItems(ids, o); }, function (r) { return D.item[r.i] && D.item[r.i].nm; }); });
}
/** เหตุผล / ค่าผิดปกติ / มีคนแก้ก่อน: ถามแล้วส่งซ้ำ โดยค่าที่กรอกยังอยู่ */
function retryAsk(e, opt, again, name) {
  if (e.code === 'REASON') return ask('แก้ข้อมูลเดิม', '<p class="mb-2">' + (opt.m ? '<b>' + mLong(opt.m) + '</b> ' : '') + esc(e.msg) + '</p><ul class="mb-3 list-disc pl-5">' + (e.extra || []).slice(0, 8).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul><label class="lb" for="why">เหตุผลที่แก้</label><input id="why" maxlength="300">', 'บันทึก').then(function (ok) { if (!ok) return; var w = ok.why.trim(); if (w.length < 3) { toast('กรุณาระบุเหตุผล', true); return retryAsk(e, opt, again, name); } opt.reason = w; return again(opt); });
  if (e.code === 'ODD') return ask('ตรวจตัวเลขอีกครั้ง', '<p class="mb-2">ค่าเหล่านี้ต่างจากเดือนก่อน ๆ มาก อาจผิดหน่วยหรือเกินหลัก</p><table class="tb"><tr><th>รายการ</th><th class="num">ที่กรอก</th><th class="num">ปกติราว</th></tr>' + e.extra.map(function (o) { return '<tr><td>' + esc(o.nm) + '</td><td class="num font-bold">' + fmt(o.v) + '</td><td class="num">' + fmt(o.md) + '</td></tr>'; }).join('') + '</table>', 'ตัวเลขถูกต้อง บันทึก', 'กลับไปแก้').then(function (ok) { if (ok) { opt.okOdd = true; return again(opt); } });
  if (e.code === 'CONFLICT') return load().then(function () { toast('มีคนแก้ข้อมูลนี้ก่อนหน้าแล้ว ค่าที่คุณกรอกยังอยู่ เลือกว่าจะใช้ค่าไหน', true); });
  if (e.code !== 'AUTH') toast(e.msg, true);
}
function ask(title, body, yes, no) {
  return new Promise(function (res) {
    var M = $('modal'), back = document.activeElement; M.innerHTML = '<div class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center"><form class="card max-h-[90vh] w-full max-w-lg overflow-y-auto p-5" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><h2 class="mb-3 text-lg">' + esc(title) + '</h2><div>' + body + '</div><div class="mt-4 flex flex-wrap justify-end gap-2"><button type="button" class="btn2" data-x>' + esc(no || 'ยกเลิก') + '</button><button class="btn">' + esc(yes) + '</button></div></form></div>';
    var f = M.querySelector('form'), end = function (v) { M.innerHTML = ''; document.removeEventListener('keydown', key); if (back && back.focus && document.contains(back)) back.focus(); res(v); }, key = function (e) { if (e.key === 'Escape') end(null); };
    document.addEventListener('keydown', key); f.querySelector('[data-x]').onclick = function () { end(null); };
    f.addEventListener('submit', function (e) { e.preventDefault(); e.stopPropagation(); var o = {}; f.querySelectorAll('input,select').forEach(function (i) { if (i.id) o[i.id] = i.type === 'checkbox' ? i.checked : i.value; }); end(o); }); var q = f.querySelector('input,select') || f.querySelector('.btn'); if (q) q.focus();
  });
}

/* ---------- น้ำมัน ---------- */
VIEW.fuel = function () {
  var c = mo(month), h = pills(), groups = [['VEHICLE', 'รถของโรงพยาบาล', 'คัน'], ['MACHINE', 'เครื่องจักร เช่น เครื่องปั่นไฟ เครื่องสูบน้ำ เครื่องตัดหญ้า', 'เครื่อง']];
  if (D.fy < 2570) return h + '<div class="info">ข้อมูลก่อน ต.ค. 2569 มีเฉพาะยอดรวมทั้งโรงพยาบาล จึงไม่แยกรายคัน</div>';
  h += '<section class="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">' + Object.keys(D.fuelItems).filter(function (it) { return carsOf(it, month).length || serverVal(it, month).st !== 'NOT_RECORDED'; }).map(function (it) {
    var L = carsOf(it, month), done = L.filter(function (v) { var r = D.fby[month + '|' + v.id]; return r && r.v !== null; }), sum = done.reduce(function (p, v) { return p + D.fby[month + '|' + v.id].v; }, 0), s = serverVal(it, month), whole = s.st !== 'NOT_RECORDED' && s.r.src !== 'FUEL_TAB', full = L.length && done.length === L.length;
    return '<div class="card"><div class="text-slate-600">' + FNAME[it] + ' · ' + (D.fuelItems[it] === 'VEHICLE' ? 'รถ' : 'เครื่องจักร') + '</div><div class="text-2xl font-bold">' + (whole ? fmt(s.r.v) : done.length ? fmt(sum) : '–') + ' <span class="text-base font-normal">' + esc(D.item[it].un) + '</span></div><div class="mt-1 text-sm">' + (whole ? 'บันทึกเป็นยอดรวมทั้งโรงพยาบาล ไม่แยกคัน' : full ? '<span class="tag t-ok">ครบ ' + L.length + '</span> ส่งเข้า Scope 1 แล้ว' : '<span class="tag t-none">ขาด ' + (L.length - done.length) + ' จาก ' + L.length + '</span> ยังไม่ส่งเข้า Scope 1') + '</div></div>'; }).join('') + '</section>';
  if (!c.open) h += '<div class="info mb-4">' + mLong(month) + ' ยังไม่สิ้นสุด จึงยังกรอกไม่ได้ แต่เพิ่มรถและใส่รูปได้</div>';
  groups.forEach(function (g) {
    var L = D.cars.filter(function (v) { return D.fuelItems[v.f] === g[0] && serves(v, month); });
    h += '<div class="mb-2 mt-4 flex flex-wrap items-center justify-between gap-2"><h2 class="text-lg">' + g[1] + '</h2>' + (editor() ? '<button class="btn2" data-act="carNew" data-k="' + g[0] + '">+ เพิ่ม' + (g[0] === 'VEHICLE' ? 'รถ' : 'เครื่อง') + '</button>' : '') + '</div>' + (L.length ? '<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">' + L.map(function (v) { return carCard(v, c.open); }).join('') + '</div>' : '<div class="card text-slate-600">ยังไม่มี' + (g[0] === 'VEHICLE' ? 'รถ' : 'เครื่อง') + 'ในเดือนนี้ ระหว่างนี้กรอกเป็นยอดรวมใน Scope 1 ได้</div>');
  });
  var off = D.cars.filter(function (v) { return !serves(v, month); }); if (off.length) h += '<p class="mt-4 text-sm text-slate-600">ไม่ได้ใช้ในเดือนนี้: ' + off.map(function (v) { return '<button class="underline" data-act="carEdit" data-c="' + v.id + '">' + esc(v.nm) + '</button>'; }).join(', ') + '</p>';
  if (editor() && c.open) { var d = fdirty(month).length; h += bar(d ? 'ยังไม่บันทึกลงระบบ ' + d + ' รายการ' : 'ไม่มีค่าที่ค้างบันทึก', '<button class="btn" data-act="fuelSave" data-busy' + (d ? '' : ' data-off disabled') + '>บันทึกน้ำมัน</button>'); }
  return h;
};
function carCard(v, open) {
  var x = fcur(v.id, month), tot = serverVal(v.f, month), whole = tot.st !== 'NOT_RECORDED' && tot.r.src !== 'FUEL_TAB', lock = !open || !editor() || tot.st === 'VERIFIED' || whole, dis = lock ? ' disabled' : '', un = D.item[v.f].un;
  return '<article class="car"><div class="pic" data-ph="' + v.id + '">' + (v.ph ? '<span class="spin"></span>' : '<span>ยังไม่มีรูป</span>') + '</div><div class="flex flex-1 flex-col gap-2 p-3"><div class="flex items-start justify-between gap-2"><div class="min-w-0"><b>' + esc(v.nm) + '</b><div class="text-sm text-slate-600">' + (v.pl ? esc(v.pl) + ' · ' : '') + FNAME[v.f] + '</div></div>' + (editor() ? '<button class="btn3 min-h-0 py-1 text-sm" data-act="carEdit" data-c="' + v.id + '">แก้ไข</button>' : '') + '</div>' +
    '<div><label class="lb" for="c-' + v.id + '">ใช้เดือนนี้</label><div class="flex items-center gap-2"><input id="c-' + v.id + '" class="num" inputmode="decimal" autocomplete="off" placeholder="ยังไม่บันทึก" value="' + esc(x.v) + '" data-fu="v" data-c="' + v.id + '"' + dis + '><span class="shrink-0">' + esc(un) + '</span></div></div>' +
    '<div class="flex items-center justify-between gap-2"><label class="flex items-center gap-2 text-sm whitespace-nowrap"><input type="checkbox" data-fu="nu" data-c="' + v.id + '"' + (x.nu ? ' checked' : '') + dis + '>ไม่ได้ใช้เดือนนี้</label><span id="fs-' + v.id + '">' + fuelTag(tagId(x, v.id), tot, whole) + '</span></div></div></article>';
}
function fuelTag(x, tot, whole) { return x.stale ? staleBox(x, 'f', x.id) : x.dirty ? '<span class="tag t-draft">ยังไม่ได้บันทึก</span>' : whole ? '<span class="tag t-na">ยอดรวม</span>' : tot.st === 'VERIFIED' ? tag('VERIFIED') : x.r && x.r.v !== null ? tag('RECORDED') : tag('NOT_RECORDED'); }
function tagId(x, id) { x.id = id; return x; }
function fuelSave(opt) {
  opt = opt || {}; var m = opt.m || (opt.m = month), ids = opt.ids || (opt.ids = fdirty(m)), bad = null, list = ids.map(function (c) { var x = fcur(c, m), v = toNum(x.v); if (v !== null && isNaN(v)) bad = bad || c; return { c: c, v: v, nu: x.nu, rm: x.rm, rev: x.rev }; }), sent = snap(fdraft, ids.map(function (c) { return m + '|' + c; }));
  if (ids.some(function (c) { return fcur(c, m).stale; })) { toast('มีรายการที่คนอื่นแก้ไว้ เลือกก่อนว่าจะใช้ค่าไหน', true); return; }
  if (bad) { toast('ใส่ได้เฉพาะตัวเลขตั้งแต่ 0 ขึ้นไป', true); $('c-' + bad).focus(); return; }
  return call({ a: 'fuelSave', month: m, list: list, reason: opt.reason, okOdd: opt.okOdd }, true).then(function (r) { return load(null, saved(fdraft, sent, function (k) { var z = D.fby[k]; return z ? z.rev : 0; })).then(function () { toast(r.saved ? 'บันทึกน้ำมันแล้ว ' + r.saved + ' รายการ ยืนยันจากฐานข้อมูล' : 'บันทึกแล้ว ค่าตรงกับฐานข้อมูล'); }); }).catch(function (e) { return retryAsk(e, opt, fuelSave); });
}
function hex(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return (x & 15).toString(16); }).join(''); }
function carForm(id, kind, keep) {
  var v = id ? D.cars.filter(function (c) { return c.id === id; })[0] : null; kind = v ? D.fuelItems[v.f] : kind; var used = v && D.fuel.some(function (r) { return r.c === id; }), first = D.months.filter(function (x) { return !x.open; })[0], nid = keep ? keep.nid : 'V' + hex(12), w = keep ? keep.o : v ? { c1: v.nm, c2: v.pl, c3: v.f, c4: v.s, c5: v.e } : { c1: '', c2: '', c3: '', c4: month, c5: '' };
  var ms = D.months.map(function (x) { return x.m; }); if (v && ms.indexOf(v.s) < 0) ms.unshift(v.s); var opt = function (s, none) { return (none ? '<option value="">' + none + '</option>' : '') + ms.map(function (m) { return '<option value="' + m + '"' + (m === s ? ' selected' : '') + '>' + mShort(m) + '</option>'; }).join(''); }, pic = keep ? keep.pic : null;
  var p = ask((v ? 'แก้ไข' : 'เพิ่ม') + (kind === 'VEHICLE' ? 'รถ' : 'เครื่องจักร'), '<div class="space-y-3"><div class="pic rounded-lg overflow-hidden" id="pv">' + (pic ? '<img alt="" src="data:image/jpeg;base64,' + pic + '">' : v && photos[id] && photos[id].src && pic === null ? '<img alt="" src="' + photos[id].src + '">' : '<span>ยังไม่มีรูป</span>') + '</div><div class="flex flex-wrap gap-2"><label class="btn2 cursor-pointer">เลือกรูปหรือถ่ายรูป<input type="file" accept="image/*" class="sr-only" data-file></label>' + (v && v.ph ? '<button type="button" class="btnr" data-rm>เอารูปออก</button>' : '') + '</div><div><label class="lb" for="c1">ชื่อ</label><input id="c1" maxlength="60" required placeholder="' + (kind === 'VEHICLE' ? 'เช่น รถพยาบาล 1' : 'เช่น เครื่องปั่นไฟ') + '" value="' + esc(w.c1) + '"></div><div><label class="lb" for="c2">' + (kind === 'VEHICLE' ? 'ทะเบียน' : 'หมายเลขเครื่อง (ถ้ามี)') + '</label><input id="c2" maxlength="30" value="' + esc(w.c2) + '"></div><div><label class="lb" for="c3">ชนิดน้ำมัน</label><select id="c3"' + (used ? ' disabled' : '') + '>' + Object.keys(D.fuelItems).filter(function (k) { return D.fuelItems[k] === kind && (D.item[k].ac || (v && v.f === k)); }).map(function (k) { return '<option value="' + k + '"' + (w.c3 === k ? ' selected' : '') + '>' + FNAME[k] + '</option>'; }).join('') + '</select></div><div class="grid grid-cols-2 gap-3"><div><label class="lb" for="c4">เริ่มกรอกตั้งแต่</label><select id="c4">' + opt(w.c4) + '</select></div><div><label class="lb" for="c5">เดือนสุดท้ายที่ใช้</label><select id="c5">' + opt(w.c5, 'ยังใช้อยู่') + '</select></div></div></div>', 'บันทึก');
  var M = $('modal'), file = M.querySelector('[data-file]'), rm = M.querySelector('[data-rm]');
  file.onchange = function () { if (!file.files[0]) return; shrink(file.files[0]).then(function (b) { pic = b; M.querySelector('#pv').innerHTML = '<img alt="" src="data:image/jpeg;base64,' + b + '">'; }).catch(function (e) { toast(e.message || 'เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG', true); }); };
  if (v && !used && editor()) { var del = document.createElement('button'); del.type = 'button'; del.className = 'btnr mt-3'; del.textContent = 'เพิ่มผิด เอาการ์ดนี้ออก'; del.onclick = function () { M.querySelector('[data-x]').click(); call({ a: 'vehicleSave', 'void': true, car: { id: id, rev: v.rev } }).then(done('เอาการ์ดออกแล้ว')).catch(function () { }); }; M.querySelector('form > div').appendChild(del); }
  if (rm) rm.onclick = function () { pic = ''; M.querySelector('#pv').innerHTML = '<span>ยังไม่มีรูป</span>'; };
  p.then(function (o) {
    if (!o) return; return call({ a: 'vehicleSave', car: { id: id || '', nid: id ? '' : nid, nm: o.c1, pl: o.c2, f: o.c3, s: o.c4, e: o.c5, rev: v ? v.rev : 0 } }).then(function (r) { return pic === null ? null : call({ a: 'photoSave', id: r.id, jpeg: pic }); }).then(function () { return load(); }).then(function () { toast('บันทึกการ์ดแล้ว'); }).catch(function (e) { // เน็ตหลุดหรือข้อมูลไม่ผ่าน: เปิดฟอร์มเดิมพร้อมค่าที่กรอก ส่งซ้ำได้การ์ดใบเดิม
      if (e.code === 'AUTH' || !D) return; if (e.code === 'CONFLICT') return load(); carForm(id, kind, { nid: nid, o: o, pic: pic }); });
  }).catch(function () { });
}
/** ย่อรูปในเครื่องก่อนส่ง (ตัดข้อมูลตำแหน่งที่ฝังในรูปไปด้วย) */
function shrink(file) {
  return new Promise(function (res, rej) {
    var u = URL.createObjectURL(file), im = new Image(); im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG')); };
    im.onload = function () {
      var side = 720, q, b; for (; side >= 240; side -= 120) { var k = Math.min(1, side / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); for (q = .8; q >= .45; q -= .1) { b = c.toDataURL('image/jpeg', q).split(',')[1]; if (b.length <= 44000) { URL.revokeObjectURL(u); return res(b); } } }
      URL.revokeObjectURL(u); rej(new Error('ย่อรูปนี้ไม่สำเร็จ'));
    }; im.src = u;
  });
}
/** ขอรูปแต่ละรุ่นครั้งเดียว ไม่ผูกกับปุ่มบันทึก · ได้รุ่นใหม่กว่าก็ใช้ได้ ไม่มีรูปกลับมาก็แสดงว่าไม่มี */
function fillPhotos() {
  var want = []; document.querySelectorAll('[data-ph]').forEach(function (el) {
    var id = el.getAttribute('data-ph'), v = D.cars.filter(function (c) { return c.id === id; })[0], p = photos[id]; if (!v || !v.ph) return;
    if (p && p.src && p.ph >= v.ph) el.innerHTML = '<img alt="รูป' + esc(v.nm) + '" src="' + p.src + '">'; else if (p && p.asked >= v.ph) el.innerHTML = '<span>ยังไม่มีรูป</span>'; else want.push(v);
  });
  want = want.slice(0, 20); if (!want.length || fillPhotos.on) return; fillPhotos.on = true;
  api({ a: 'photos', ids: want.map(function (v) { return v.id; }) }).then(function (r) {
    if (!r.ok) return; want.forEach(function (v) { photos[v.id] = { ph: 0, src: '', asked: v.ph }; }); r.list.forEach(function (x) { photos[x.id] = { ph: x.ph, src: 'data:image/jpeg;base64,' + x.jpeg, asked: x.ph }; });
    fillPhotos.on = false; if (D && page === 'fuel') fillPhotos();
  }).catch(function () { }).then(function () { fillPhotos.on = false; });
}

/* ---------- ตรวจสอบข้อมูล (Admin) ---------- */
function reviewList() { return D.recs.filter(function (r) { return r.st === 'PENDING_REVIEW'; }); }
VIEW.review = function () {
  var L = reviewList(), h = ''; var ot = Object.keys(D.hw || {}).filter(function (y) { return +y !== D.fy; }).map(function (y) { return 'ปีงบ ' + y + ' (' + D.hw[y] + ' ค่า)'; }); if (ot.length) h += '<div class="info mb-4">ยังมีข้อมูลย้อนหลังรอตรวจใน ' + ot.join(', ') + ' เลือกปีงบมุมขวาบน</div>';
  if (!L.length) return h + '<div class="card text-slate-600">ไม่มีรายการรอตรวจสอบ</div>';
  D.months.forEach(function (x) { var R = L.filter(function (r) { return r.m === x.m; }); if (!R.length) return; h += '<section class="card mb-4 overflow-x-auto p-0"><div class="flex flex-wrap items-center justify-between gap-2 p-3"><h2>' + mLong(x.m) + ' · ' + R.length + ' รายการ</h2><button class="btn3" data-act="selAll" data-m="' + x.m + '">เลือกทั้งเดือน</button></div><table class="tb"><tr><th></th><th>รายการ</th><th class="num">ค่า</th><th>ผู้บันทึก</th><th>หมายเหตุ</th></tr>' + R.map(function (r) { var i = D.item[r.i], k = r.m + '|' + r.i; return '<tr><td><input type="checkbox" aria-label="เลือก ' + esc(i.lb) + '" data-ch="sel" data-k="' + k + '"' + (sel[k] ? ' checked' : '') + '></td><td>' + esc(i.lb) + '</td><td class="num whitespace-nowrap">' + (r.na ? 'ไม่มีกิจกรรม' : r.tx ? esc(r.tx) : fmt(r.v) + ' ' + esc(i.un)) + '</td><td class="whitespace-nowrap">' + esc(D.names[r.by] || '') + '<div class="text-sm text-slate-500">' + dt(r.at) + '</div></td><td>' + esc(r.rm) + '</td></tr>'; }).join('') + '</table></section>'; });
  var n = L.filter(function (r) { return sel[r.m + '|' + r.i]; }).length; return h + bar('เลือก ' + n + ' รายการ', '<button class="btn" data-act="verify" data-busy' + (n ? '' : ' data-off disabled') + '>ยืนยันว่าตรวจแล้ว</button>');
};

/* ---------- รายการที่ใช้ในปีนี้ ---------- */
VIEW.na = function () {
  if (D.fy < 2570 && !D.imp) return ''; var h = '', P = D.iy.filter(function (x) { return x.st === 'PROPOSED'; }), Ok = D.iy.filter(function (x) { return x.st === 'APPROVED'; }), S = sugLeft(), adm = can(['ADMIN']);
  var li = function (id, ex) { var i = D.item[id]; return '<li class="flex items-start justify-between gap-3 py-2"><span class="min-w-0">' + esc(i.lb) + (i.cat ? '<span class="block text-sm text-slate-500">' + tabName(i.sc) + ' · ' + esc(i.cat) + '</span>' : '') + '</span>' + (ex || '') + '</li>'; };
  h += '<p class="mb-4">รายการที่โรงพยาบาลไม่มีเลยทั้งปี ตั้งครั้งเดียว แล้วไม่ต้องกรอกทุกเดือน ต้องมีเหตุผลและให้ Admin อนุมัติ</p>';
  if (P.length) h += '<section class="card mb-4"><div class="mb-2 flex flex-wrap items-center justify-between gap-2"><h2>รออนุมัติ ' + P.length + ' รายการ</h2>' + (adm ? '<span class="flex gap-2"><button class="btnr" data-act="naNo" data-busy>ไม่อนุมัติ</button><button class="btn" data-act="naYes" data-busy>อนุมัติทั้งหมด</button></span>' : '') + '</div><p class="text-sm text-slate-600">เหตุผล: ' + esc(P[0].why) + '</p><ul class="divide-y divide-slate-200">' + P.map(function (x) { return li(x.i, adm ? '<span class="flex shrink-0 gap-1"><button class="btn3 min-h-0 py-0.5" data-act="naYes1" data-i="' + x.i + '" data-busy>อนุมัติ</button><button class="btn3 min-h-0 py-0.5" data-act="naBack" data-i="' + x.i + '" data-busy>ไม่อนุมัติ</button></span>' : ''); }).join('') + '</ul></section>';
  if (S.length) h += '<section class="card mb-4"><div class="mb-2 flex flex-wrap items-center justify-between gap-2"><h2>แนะนำให้ตั้งเป็นไม่เกี่ยวข้อง ' + S.length + ' รายการ</h2>' + (editor() ? '<button class="btn" data-act="naSug" data-busy>เสนอที่เลือก</button>' : '') + '</div><p class="mb-1 text-sm text-slate-600">ใน V7 เป็น 0 หรือว่างครบ ม.ค. 2567–พ.ย. 2569 เอาเครื่องหมายออกถ้ามีใช้จริง</p><ul class="divide-y divide-slate-200">' + S.map(function (i) { return li(i.id, editor() ? '<input type="checkbox" aria-label="เลือก ' + esc(i.lb) + '" data-ch="nas" data-i="' + i.id + '"' + (sel['n' + i.id] === false ? '' : ' checked') + '>' : ''); }).join('') + '</ul></section>';
  if (Ok.length) h += '<section class="card mb-4"><h2 class="mb-2">ไม่เกี่ยวข้องในปีงบ ' + D.fy + ' · ' + Ok.length + ' รายการ</h2><ul class="divide-y divide-slate-200">' + Ok.map(function (x) { return li(x.i, adm ? '<button class="btn3 min-h-0 shrink-0 py-0.5" data-act="naBack" data-i="' + x.i + '" data-busy>นำกลับมาใช้</button>' : ''); }).join('') + '</ul></section>';
  var U = D.items.filter(function (i) { return needed(i) && !naState(i.id).match(/PROPOSED/) && S.indexOf(i) < 0; }); return h + '<section class="card"><h2 class="mb-2">ต้องกรอกทุกเดือน ' + U.length + ' รายการ</h2><ul class="divide-y divide-slate-200">' + U.map(function (i) { return li(i.id, editor() && !D.recs.some(function (r) { return r.i === i.id && r.v > 0; }) && !(D.fuelItems[i.id] && D.cars.some(function (c) { return c.f === i.id; })) ? '<button class="btn3 min-h-0 shrink-0 py-0.5" data-act="naOne" data-i="' + i.id + '" data-busy>ปีนี้ไม่มี</button>' : ''); }).join('') + '</ul></section>';
};

/* ---------- ผลคำนวณ ---------- */
VIEW.result = function () {
  var T = D.calc.total, Ms = D.months, C = D.calc.months, t = function (v) { return fmt(v, 0); };
  if (!D.calc.n) return '<div class="card text-slate-600">ยังไม่มีเดือนที่คำนวณได้</div>'; var bad = !T.complete;
  var has = function (c, sc) { return D.items.some(function (i) { return (sc ? i.sc === sc : /^[123]$/.test(i.sc)) && c.lines[i.id] && c.lines[i.id].v !== null; }); }, pick = function (sc, f) { return function (c) { return has(c, sc) ? f(c) : null; }; };
  var kp = function (l, v, s) { return '<div class="card"><div class="text-slate-600">' + l + '</div><div class="text-2xl font-bold text-green-900">' + t(v) + '</div><div class="text-sm text-slate-500">' + s + '</div></div>'; };
  var row = function (l, f, b) { return '<tr' + (b ? ' class="font-bold"' : '') + '><td class="whitespace-nowrap">' + l + '</td>' + Ms.map(function (m, k) { return '<td class="num">' + (C[k] ? t(f(C[k])) : '') + '</td>'; }).join('') + '</tr>'; };
  var L = D.items.filter(function (i) { return T.lines[i.id] && T.lines[i.id].v !== null && /[123]/.test(i.sc); }).map(function (i) { return { i: i, v: T.lines[i.id].v, m: T.lines[i.id].miss }; }).sort(function (a, b) { return b.v - a.v; }).filter(function (x) { return x.v > 0; });
  return (histWait() ? '<div class="info mb-4">มีข้อมูลย้อนหลังรอตรวจ ' + histWait() + ' ค่า ยังไม่นับในตารางนี้</div>' : '') + (bad ? '<div class="note mb-4">ข้อมูลยังไม่ครบ ' + T.missing + ' กิจกรรม ตัวเลขนี้เป็นยอดเท่าที่บันทึกแล้ว ยังใช้สรุปว่าเพิ่มหรือลดไม่ได้</div>' : '') +
    '<div class="mb-4 grid gap-3 sm:grid-cols-3">' + kp('ปล่อยก๊าซเรือนกระจก', has(T) ? T.emission : null, 'kgCO2e · ' + D.calc.n + ' เดือน') + kp('ลดได้จากกิจกรรม', has(T, 'Reduction') ? T.reduction : null, 'kgCO2e') + kp('ต้นไม้ดูดกลับ', has(T, 'Removal') ? T.removal : null, 'kgCO2e ต่อปี') + '</div><p class="mb-4 text-sm text-slate-600">แสดงแยกกัน ไม่นำมาหักลบกัน · ใช้ค่า EF ชุด ' + esc(D.efSet) + '</p>' +
    '<section class="card mb-4 overflow-x-auto p-0"><table class="tb"><tr><th>kgCO2e</th>' + Ms.map(function (m) { return '<th class="num whitespace-nowrap">' + mShort(m.m) + '</th>'; }).join('') + '</tr>' + row('Scope 1', pick('1', function (c) { return c.scope['1']; })) + row('Scope 2', pick('2', function (c) { return c.scope['2']; })) + row('Scope 3', pick('3', function (c) { return c.scope['3']; })) + row('รวม', pick('', function (c) { return c.emission; }), true) + '<tr><td class="whitespace-nowrap">กิจกรรมที่ขาด</td>' + Ms.map(function (m, k) { return '<td class="num ' + (C[k] && C[k].missing ? 'text-red-700' : '') + '">' + (C[k] ? C[k].missing : '') + '</td>'; }).join('') + '</tr></table></section>' +
    '<section class="card overflow-x-auto p-0"><h2 class="p-3">แยกตามกิจกรรม มากไปน้อย</h2><table class="tb"><tr><th>กิจกรรม</th><th>Scope</th><th class="num">kgCO2e</th><th class="num">สัดส่วน</th></tr>' + (L.length ? L.map(function (x) { return '<tr><td>' + esc(x.i.nm) + (x.m ? ' <span class="tag t-none">ขาด ' + x.m + ' เดือน</span>' : '') + '</td><td>' + x.i.sc + '</td><td class="num">' + t(x.v) + '</td><td class="num">' + fmt(x.v / T.emission * 100, 1) + '%</td></tr>'; }).join('') : '<tr><td colspan="4">ยังไม่มีข้อมูล</td></tr>') + '</table></section>';
};
VIEW.ef = function () {
  var sets = {}; D.ef.forEach(function (e) { (sets[e.set] = sets[e.set] || []).push(e); });
  return Object.keys(sets).map(function (s) { return '<section class="card mb-4 overflow-x-auto p-0"><div class="flex flex-wrap items-center gap-2 p-3"><h2>ชุด ' + esc(s) + '</h2>' + (s === D.efSet ? '<span class="tag t-ok">ใช้คำนวณ</span>' : '<span class="tag t-na">เก็บไว้อ้างอิง</span>') + '</div><table class="tb"><tr><th>รายการ</th><th>ส่วน</th><th class="num">ค่า</th><th>หน่วย</th><th>ที่มา</th></tr>' + sets[s].map(function (e) { return '<tr><td>' + esc(D.item[e.i] ? D.item[e.i].lb : e.i) + '</td><td>' + esc(e.c === 'MAIN' ? '' : e.c.replace('T:', '')) + '</td><td class="num">' + esc(e.ex) + '</td><td>' + esc(e.un) + '</td><td>' + esc(e.src + ' ' + e.ver) + (e.cell ? '<div class="text-sm text-slate-500">' + esc(e.cell) + '</div>' : '') + (e.note ? '<div class="text-sm text-amber-800">' + esc(e.note) + '</div>' : '') + '</td></tr>'; }).join('') + '</table></section>'; }).join('');
};

/* ---------- นำเข้า Excel แบบ V7 ---------- */
function histWait() { return D.recs.filter(function (r) { return r.src === 'HISTORICAL_IMPORT' && r.st !== 'VERIFIED' && r.st !== 'NOT_RECORDED'; }).length; }
function hexOf(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
function impOpen(file) {
  imp = { name: file.name, busy: true, choice: {}, rep: {}, off: {}, done: {} }; render(); var X = window.CARBON_XLSX, me = imp;
  if (!/\.xlsx$/i.test(file.name)) { imp = { err: 'ต้องเป็นไฟล์ Excel นามสกุล .xlsx ถ้าเป็นไฟล์แบบอื่น เปิดใน Excel แล้วบันทึกเป็น .xlsx' }; return render(); }
  return file.arrayBuffer().then(function (buf) {
    return crypto.subtle.digest('SHA-256', buf).then(function (h) { me.hash = hexOf(h); return X.read(buf, X.sheets(D.items)); });
  }).then(function (book) {
    var R = me.R = X.extract(book, D.items), need = D.items.length;
    if (!R.months || R.miss.length > need / 4) throw { msg: 'ไฟล์นี้ไม่ใช่แบบ V7 ที่ระบบรู้จัก (' + (R.months ? 'ไม่พบ ' + R.miss.length + ' จาก ' + need + ' รายการ' : 'อ่านหัวเดือนในชีต ' + (R.head || 'ขอบเขตที่ 1') + ' ไม่ได้') + ')' };
    if (R.head) throw { msg: 'หัวเดือนในชีต ' + R.head + ' ไม่ตรงกับชีตอื่น แก้ในไฟล์ก่อนแล้วเลือกใหม่' };
    return call({ a: 'importCheck', m0: R.months[0], n: R.months.length, d: X.plain(R, D.items) }, true);
  }).then(function (r) {
    if (imp !== me) return; var open = {}, na = {}; r.months.forEach(function (m) { if (m.open) open[m.m] = 1; }); r.na.forEach(function (k) { na[k] = 1; }); me.chk = r; me.cur = {}; r.cur.forEach(function (x) { me.cur[x.m + '|' + x.i] = x; }); me.kg = {}; r.months.forEach(function (m) { me.kg[m.m] = m.c; });
    me.A = X.analyze(me.R, D.items, { med: r.med, open: open, na: na, types: D.types, hi: Number(D.set.ODD_HIGH), lo: Number(D.set.ODD_LOW) }); me.G = {}; me.A.groups.forEach(function (g) { me.G[g.id] = g; });
    me.A.cells = me.A.cells.filter(function (c) { return r.years.indexOf(c.fy) >= 0; }); me.id = rand64().slice(0, 12); me.busy = false; me.kgOf = ''; render(); impKg();
  }).catch(function (e) { if (imp !== me) return; imp = { err: e && e.msg || 'อ่านไฟล์ไม่สำเร็จ เปิดใน Excel แล้วบันทึกใหม่' }; if (D) render(); });
}
/** สถานะของช่องเทียบกับที่มีในระบบ */
function impState(c, w) {
  var r = imp.cur[c.m + '|' + c.i], live = r && r.st !== 'NOT_RECORDED';
  if (D.fuelItems[c.i] && (live ? r.src === 'FUEL_TAB' : carsOf(c.i, c.m).length)) return 'fuel'; if (!live) return 'new';
  if (w.tx !== undefined ? r.tx === w.tx : r.na ? w.v === 0 : r.v === w.v) return 'same'; return r.st === 'VERIFIED' ? 'lock' : 'diff';
}
function impPlan() {
  var P = { list: [], by: {}, wait: imp.A.groups.filter(function (g) { return g.t === 'unit' && !imp.choice[g.id]; }), same: 0, lock: 0, fuel: 0, skip: 0 };
  imp.R.months.forEach(function (m) { P.by[m] = { n: 0, same: 0, diff: 0, lock: 0, fuel: 0, rows: [] }; });
  imp.A.cells.forEach(function (c) {
    var w = window.CARBON_XLSX.pick(c, imp.G, imp.choice), b = P.by[c.m]; if (!w) { P.skip++; b.rows.push({ c: c, s: 'skip' }); return; } var s = impState(c, w); b.rows.push({ c: c, w: w, s: s }); if (s !== 'new') b[s]++; if (s === 'same' || s === 'lock' || s === 'fuel') P[s]++;
    if (imp.off[c.m] || !(s === 'new' || (s === 'diff' && imp.rep[c.m]))) return; b.n++; var r = imp.cur[c.m + '|' + c.i], x = { m: c.m, i: c.i, rev: r ? r.rev : 0, cell: D.item[c.i].sh + '!' + c.a };
    if (w.tx !== undefined) x.tx = w.tx; else x.v = w.v; if (s === 'diff') x.rep = true; var why = [w.why, c.why].filter(Boolean).join(' · '); if (why) { x.why = why; x.orig = c.v; } P.list.push([c.fy, x]);
  });
  return P;
}
/** ยอด kgCO2e รายเดือนตามที่เลือก ให้หลังบ้านคำนวณใหม่เมื่อเปลี่ยนตัวเลือก */
function impKg() {
  var me = imp, d = {}, k = JSON.stringify(me.choice), n = me.R.months.length; if (me.kgOf === k) return Promise.resolve(); me.kgOf = k;
  me.A.cells.forEach(function (c) { var w = window.CARBON_XLSX.pick(c, me.G, me.choice); if (!w) return; if (!d[c.i]) { d[c.i] = []; for (var j = 0; j < n; j++) d[c.i].push(null); } d[c.i][c.k] = w.tx !== undefined ? w.tx : w.v; });
  me.kgSt = 'wait'; render(); return call({ a: 'importCheck', m0: me.R.months[0], n: n, d: d }, true).then(function (r) { if (imp !== me || me.kgOf !== k) return; r.months.forEach(function (m) { me.kg[m.m] = m.c; }); me.kgSt = 'ok'; render(); }).catch(function () { if (imp !== me || me.kgOf !== k) return; me.kgOf = ''; me.kgSt = 'bad'; if (D) render(); });
}
function monthsText(ks) { var L = ks.map(function (k) { return imp.R.months[k]; }), run = [], out = []; L.forEach(function (m, j) { if (j && ks[j] === ks[j - 1] + 1) run.push(m); else { if (run.length) out.push(run); run = [m]; } }); if (run.length) out.push(run); return out.map(function (r) { return mShort(r[0]) + (r.length > 1 ? (r.length > 2 ? '–' : ', ') + mShort(r[r.length - 1]) : ''); }).join(', '); }
VIEW.import = function () {
  var pickBox = '<section class="card mb-4 space-y-3"><p>เลือกไฟล์ Excel แบบ V7 ที่บันทึกไว้แล้ว ระบบจะตรวจให้ดูก่อน ยังไม่บันทึก และไฟล์ไม่ถูกส่งออกจากเครื่องนี้</p><div><label class="lb" for="xl">ไฟล์ .xlsx</label><input id="xl" type="file" accept=".xlsx" data-ch="xl" data-busy></div></section>';
  if (!imp) return pickBox; if (imp.err) return '<div class="note mb-4">' + esc(imp.err) + '</div>' + pickBox; if (imp.busy) return '<div class="card flex items-center gap-3"><span class="spin"></span>กำลังตรวจ ' + esc(imp.name) + '</div>';
  if (imp.end) return '<section class="card mb-4 space-y-3"><h2>นำเข้าแล้ว ' + fmt(imp.end.saved) + ' ค่า</h2><p>จาก ' + esc(imp.name) + ' ทุกค่าเป็น "รอตรวจสอบ" และยังไม่นับในผลคำนวณจนกว่า Admin จะตรวจ' + (imp.end.same ? ' · มีค่าเดิมตรงกันอยู่แล้ว ' + fmt(imp.end.same) + ' ค่า' : '') + '</p><p class="note">รายการที่โรงพยาบาลไม่มี ให้ตั้งเป็นไม่เกี่ยวข้องที่หน้า "รายการที่ใช้ในปีนี้" ทีละปีงบ ถ้ายังไม่ตั้ง ระบบถือว่าข้อมูลขาด และจะยังไม่คิดยอดน้ำเสีย</p><div class="flex flex-wrap gap-2"><button class="btn" data-act="impGo">' + (can(['ADMIN']) ? 'ไปตรวจสอบ' : 'ดูข้อมูลที่นำเข้า') + '</button><button class="btn2" data-act="impNew">นำเข้าไฟล์อื่น</button></div></section>';
  var A = imp.A, P = impPlan(), lock = imp.sent ? ' disabled' : '', nm = function (id) { return esc(D.item[id].lb); }, h = '';
  h += '<section class="card mb-4"><div class="flex flex-wrap items-center justify-between gap-2"><div class="min-w-0"><h2 class="break-all">' + esc(imp.name) + '</h2><p class="text-sm text-slate-600">ข้อมูล ' + mShort(imp.R.months[0]) + ' ถึง ' + mShort(imp.R.months[imp.R.months.length - 1]) + '</p></div><button class="btn3" data-act="impNew" data-busy>เลือกไฟล์อื่น</button></div></section>';
  var U = A.groups.filter(function (g) { return g.t === 'unit'; }), Z = A.groups.filter(function (g) { return g.t === 'zero'; }), O = A.groups.filter(function (g) { return g.t === 'odd' || g.t === 'dup'; });
  var sel1 = function (g, L) { return '<select class="sm:w-56" aria-label="' + nm(g.i) + '" data-ch="impc" data-k="' + g.id + '"' + lock + '>' + L.map(function (o) { return '<option value="' + o[0] + '"' + ((imp.choice[g.id] || '') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
  var ex = function (g) { var c = A.cells.filter(function (c) { return c.i === g.i && g.ks.indexOf(c.k) >= 0; }).slice(0, 3); return c.map(function (c) { return fmt(c.v); }).join(', ') + (g.ks.length > 3 ? ' …' : '') + ' ' + esc(D.item[g.i].un); };
  if (U.length) h += '<section class="card mb-4 border-amber-400"><h2 class="mb-1">ต้องเลือกก่อน ' + U.length + ' รายการ' + (P.wait.length ? '' : ' · เลือกครบแล้ว') + '</h2><p class="mb-2 text-sm text-slate-600">หน่วยหรือจำนวนหลักน่าจะไม่ตรง ถ้ายังไม่แน่ใจให้เลือก "ยังไม่นำเข้า" แล้วถามหน่วยงานก่อน</p><ul class="divide-y divide-slate-200">' + U.map(function (g) { return '<li class="flex flex-wrap items-center justify-between gap-2 py-3"><div class="min-w-0 flex-1"><b>' + nm(g.i) + '</b><div class="text-sm">' + esc(g.note) + '</div><div class="text-sm text-slate-600">' + monthsText(g.ks) + ' · ในไฟล์ ' + ex(g) + '</div></div>' + sel1(g, [['', 'เลือก'], ['skip', 'ยังไม่นำเข้า'], ['keep', 'ใช้ตามไฟล์']].concat(g.f ? [['conv', 'หารด้วย ' + g.f]] : [])) + '</li>'; }).join('') + '</ul></section>';
  var cmp = imp.chk.cal.filter(function (c) { return imp.R.sum[c.y]; }).map(function (c) { var f = imp.R.sum[c.y], t = f[0] + f[1] + f[2], q = c.e - t; return '<tr><td>' + c.y + '</td><td class="num">' + fmt(t, 0) + '</td><td class="num">' + fmt(c.e, 0) + '</td><td class="num ' + (Math.abs(q) > Math.max(1, t * .001) ? 'font-bold text-red-700' : 'text-green-800') + '">' + (Math.abs(q) > Math.max(1, t * .001) ? (q > 0 ? '+' : '') + fmt(q, 0) : 'ตรงกัน') + '</td></tr>'; }).join('');
  h += '<section class="card mb-4 overflow-x-auto p-0"><h2 class="p-3">เทียบกับยอดสรุปในไฟล์ (ปีปฏิทิน ค่าตามไฟล์)</h2>' + (cmp ? '<table class="tb"><tr><th>ปี</th><th class="num">สรุปในไฟล์ kgCO2e</th><th class="num">ระบบคำนวณ</th><th class="num">ต่างกัน</th></tr>' + cmp + '</table>' : '<p class="px-3 pb-3 text-slate-600">ในไฟล์ไม่มียอดสรุปที่อ่านได้</p>') + A.calc.map(function (x) { return '<p class="px-3 py-2 text-sm text-amber-900">' + nm(x.i) + ': ในไฟล์พิมพ์ตัวเลขทับสูตร ' + monthsText(x.ks) + ' ระบบคำนวณจากข้อมูลต้นทางแทน จึงต่างจากสรุปในไฟล์</p>'; }).join('') + '</section>';
  h += '<section class="card mb-4 overflow-x-auto p-0"><h2 class="p-3">รายเดือนที่จะบันทึก</h2>' + (imp.kgSt === 'bad' ? '<p class="note mx-3 mb-3">คำนวณยอดรายเดือนไม่สำเร็จ <button class="font-bold underline" data-act="impKg" data-busy>ลองใหม่</button></p>' : '') + (A.early ? '<p class="px-3 pb-2 text-sm text-slate-600">เดือนที่ยังไม่สิ้นสุดมีค่าในไฟล์ ' + A.early + ' ช่อง ยังไม่นำเข้า</p>' : '') + '<table class="tb"><tr><th>เดือน</th><th class="num">นำเข้า</th><th class="num">Scope 1</th><th class="num">Scope 2</th><th class="num">Scope 3</th><th class="num">รวม kgCO2e</th><th>มีในระบบแล้ว</th><th></th></tr>' + imp.R.months.filter(function (m) { return P.by[m].rows.length; }).map(function (m) {
    var b = P.by[m], c = imp.kg[m], has = b.rows.some(function (r) { return r.w; }), k = function (v) { return '<td class="num">' + (imp.kgSt !== 'ok' ? '…' : has ? fmt(v, 0) : '–') + '</td>'; };
    return '<tr><td class="whitespace-nowrap"><label class="flex items-center gap-2"><input type="checkbox" data-ch="impm" data-m="' + m + '"' + (imp.off[m] ? '' : ' checked') + lock + '>' + mShort(m) + '</label></td><td class="num font-bold">' + b.n + '</td>' + k(c.s[0]) + k(c.s[1]) + k(c.s[2]) + k(c.e) + '<td>' + [b.same ? 'ตรงกัน ' + b.same : '', b.lock ? 'ตรวจแล้ว ไม่แตะ ' + b.lock : '', b.fuel ? 'กรอกในแท็บน้ำมัน ' + b.fuel : ''].filter(Boolean).join(' · ') + (b.diff ? '<label class="flex items-center gap-2 text-amber-900"><input type="checkbox" data-ch="impr" data-m="' + m + '"' + (imp.rep[m] ? ' checked' : '') + lock + '>แทนที่ค่าที่ต่าง ' + b.diff + '</label>' : '') + '</td><td><button class="btn3 min-h-0 py-0.5" data-act="impShow" data-m="' + m + '" aria-expanded="' + (imp.show === m) + '">' + (imp.show === m ? 'ปิด' : 'ดู') + '</button></td></tr>' +
      (imp.show === m ? '<tr><td colspan="8" class="bg-slate-50"><table class="tb"><tr><th>รายการ</th><th class="num">ในไฟล์</th><th class="num">จะบันทึก</th><th class="num">ในระบบ</th><th>หมายเหตุ</th></tr>' + b.rows.map(function (r) { var q = imp.cur[m + '|' + r.c.i], f = function (o) { return o.tx !== undefined && o.tx !== '' ? esc(o.tx) : fmt(o.v); }, note = r.s === 'skip' ? (imp.G[r.c.g + '|' + r.c.i].t === 'unit' ? 'ยังไม่นำเข้า รอเลือกหรือรอหน่วยงานยืนยัน' : '0 อาจยังไม่ได้กรอก') : [r.w.why, r.c.why, { lock: 'ตรวจแล้ว', fuel: 'กรอกในแท็บน้ำมัน', same: 'ตรงกัน' }[r.s]].filter(Boolean).join(' · '); return '<tr><td>' + nm(r.c.i) + '</td><td class="num">' + f(r.c) + '</td><td class="num font-bold">' + (r.w && !imp.off[m] && (r.s === 'new' || r.s === 'diff' && imp.rep[m]) ? f(r.w) : '–') + '</td><td class="num">' + (q && q.st !== 'NOT_RECORDED' ? (q.na ? 'ไม่มีกิจกรรม' : f(q)) : '') + '</td><td class="text-sm">' + esc(note) + '</td></tr>'; }).join('') + '</table></td></tr>' : '');
  }).join('') + '</table></section>';
  var more = function (id, t, body) { return '<details class="card mb-4" data-dt="' + id + '"' + (imp.dt && imp.dt[id] ? ' open' : '') + '><summary class="cursor-pointer font-bold text-slate-700">' + t + '</summary><div class="mt-2">' + body + '</div></details>'; }, ul = function (L) { return '<ul class="divide-y divide-slate-200">' + L.join('') + '</ul>'; };
  if (Z.length) h += more('z', 'ค่า 0 ในไฟล์ ' + Z.reduce(function (p, g) { return p + g.ks.length; }, 0) + ' ช่อง · ไม่นำเข้า', '<p class="mb-1 text-sm text-slate-600">แม่แบบ V7 ใส่ 0 ไว้ก่อน จึงแยกไม่ออกว่าเป็น 0 จริงหรือยังไม่ได้กรอก ถ้าไม่เลือก จะเป็น "ยังไม่บันทึก"</p>' + ul(Z.map(function (g) { return '<li class="flex flex-wrap items-center justify-between gap-2 py-2"><div class="min-w-0 flex-1">' + nm(g.i) + '<div class="text-sm text-slate-600">' + monthsText(g.ks) + (g.tail ? ' · หลังเดือนสุดท้ายที่กรอก' : '') + '</div></div>' + sel1(g, [['', 'ไม่นำเข้า'], ['keep', 'เป็น 0 จริง']]) + '</li>'; })));
  if (O.length) h += more('o', 'ค่าที่ต่างจากปกติ ' + O.reduce(function (p, g) { return p + g.ks.length; }, 0) + ' ช่อง · นำเข้าพร้อมหมายเหตุให้ผู้ตรวจ', ul(O.map(function (g) { return '<li class="py-2">' + nm(g.i) + '<div class="text-sm text-slate-600">' + (g.t === 'dup' ? esc(g.note) + ' ' + monthsText(g.ks) : g.ks.map(function (k) { var c = A.cells.filter(function (c) { return c.i === g.i && c.k === k; })[0]; return mShort(imp.R.months[k]) + ' ' + fmt(c.v) + ' (' + esc(c.why) + ')'; }).join(', ')) + '</div></li>'; })));
  if (A.bad.length || imp.R.miss.length) h += more('b', 'อ่านไม่ได้ ' + (A.bad.length + imp.R.miss.length) + ' จุด · ไม่นำเข้า', ul(A.bad.map(function (b) { return '<li class="py-2">' + nm(b.i) + ' ' + mShort(imp.R.months[b.k]) + ': ' + esc(b.why) + '</li>'; }).concat(imp.R.miss.map(function (i) { return '<li class="py-2">' + nm(i) + ': ไม่พบแถวนี้ในไฟล์</li>'; }))));
  if (A.naHit.length) h += more('n', 'มีค่าในไฟล์ แต่ปีนั้นตั้งไว้ว่าไม่เกี่ยวข้อง ' + A.naHit.length + ' ช่อง · ไม่นำเข้า', ul(A.naHit.map(function (b) { return '<li class="py-2">' + nm(b.i) + ' ' + mShort(imp.R.months[b.k]) + '</li>'; })));
  if (A.allZero.length) h += '<p class="mb-4 text-sm text-slate-600">อีก ' + A.allZero.length + ' รายการว่างหรือเป็น 0 ทุกเดือน จึงไม่นำเข้า ถ้าโรงพยาบาลไม่มีจริง ตั้งที่หน้า "รายการที่ใช้ในปีนี้"</p>';
  return h + bar(P.wait.length ? 'เลือกให้ครบก่อน เหลือ ' + P.wait.length + ' รายการ' : 'จะบันทึก ' + fmt(P.list.length) + ' ค่า เป็น "รอตรวจสอบ"', '<button class="btn" data-act="impSave" data-busy' + (P.wait.length || !P.list.length || imp.kgSt !== 'ok' ? ' data-off disabled' : '') + '>' + (imp.sent ? 'ส่งต่อ' : 'นำเข้า') + '</button>');
};
function impSave() {
  var me = imp, P = impPlan(), by = {}, rep = P.list.filter(function (x) { return x[1].rep; }).length; if (P.wait.length || !P.list.length) return; P.list.forEach(function (x) { (by[x[0]] = by[x[0]] || []).push(x[1]); });
  var parts = me.parts || Object.keys(by).sort().map(function (fy) { return { fy: +fy, list: by[fy] }; });
  return (me.sent ? Promise.resolve({}) : ask('นำเข้า ' + fmt(P.list.length) + ' ค่า', '<p>ปีงบ ' + parts.map(function (x) { return x.fy; }).join(', ') + ' เป็น "รอตรวจสอบ" ยังไม่นับในผลคำนวณ' + (rep ? '</p><p class="mt-2 font-bold text-amber-900">แทนที่ค่าที่มีอยู่แล้ว ' + rep + ' ค่า ค่าเดิมเก็บไว้ในประวัติการแก้ไข' : '') + '</p>', 'นำเข้า')).then(function (o) {
    if (!o) return; me.sent = true; me.parts = parts; render(); // ส่งแล้วห้ามเปลี่ยนตัวเลือก: ถ้าเน็ตหลุด กดส่งต่อ ปีที่ถึงแล้วไม่บันทึกซ้ำ
    return parts.reduce(function (p, x) { return p.then(function () { if (me.done[x.fy]) return; return call({ a: 'importSave', imp: me.id, name: me.name, hash: me.hash, fy: x.fy, list: x.list }).then(function (r) { me.done[x.fy] = r; }); }); }, Promise.resolve()).then(function () {
      me.end = { saved: 0, same: P.same }; Object.keys(me.done).forEach(function (k) { me.end.saved += me.done[k].saved; }); me.first = parts[parts.length - 1].fy; me.R = me.A = me.parts = null; return load();
    }).catch(function (e) { if (!/^(NET|ERR|BUSY|AUTH)$/.test(e.code)) { imp = { err: e.msg + (Object.keys(me.done).length ? ' · ปีงบที่นำเข้าแล้ว: ' + Object.keys(me.done).join(', ') : ' · ยังไม่ได้บันทึกอะไร') }; } if (D) render(); throw e; });
  });
}

/* ---------- Admin ---------- */
/* ---------- บันทึกเป็น Excel ---------- */
/** เตือน ENV ตั้งแต่วันที่ 1 ของเดือน จนมีคนบันทึกไฟล์ของเดือนนั้น (หลังบ้านเป็นผู้จำ) */
function needBackup() { return !!(D.xp && D.bk && D.bk.any && !D.bk.at && can(['ENV'])); }
function unsaved() { return Object.keys(draft).length + Object.keys(fdraft).length; }
VIEW.export = function () {
  var fy = xp.fy || D.bk.fy, b = D.bk;
  return '<section class="card mb-4 space-y-4"><div class="flex flex-wrap items-end gap-3"><div><label class="lb" for="xfy">ปีงบประมาณ</label><select id="xfy" class="w-32" data-ch="xfy">' + D.years.map(function (y) { return '<option' + (y.fy === fy ? ' selected' : '') + '>' + y.fy + '</option>'; }).join('') + '</select></div><button class="btn" data-act="xpGo" data-fy="' + fy + '" data-busy>บันทึกเป็น Excel</button></div>' +
    (unsaved() ? '<div class="note">มี ' + unsaved() + ' รายการที่กรอกค้างไว้ ยังไม่ได้บันทึกลงระบบ จึงไม่อยู่ในไฟล์</div>' : '') + (xp.msg ? '<div class="info" role="status">' + esc(xp.msg) + '</div>' : '') +
    '<ul class="list-disc space-y-1 pl-5"><li>แบบ V7 เดิม พร้อมสูตร ครอบ 3 ปีปฏิทินถึงปีงบที่เลือก</li><li>สรุปปีงบ สถานะรายเดือน และน้ำมันรายคัน อยู่ในชีตแรก ๆ</li><li>ช่องที่ยังไม่บันทึกเว้นว่าง ค่าที่ยังไม่ตรวจมีบอกในชีต "ยังไม่ผ่านการตรวจ"</li></ul></section>' +
    '<p class="text-slate-600">' + (b.at ? 'สำรองของเดือน' + mLong(b.m) + ' แล้ว โดย ' + esc(D.names[b.by] || '') + ' เมื่อ ' + dt(b.at) : 'เดือน' + mLong(b.m) + ' ยังไม่ได้สำรองข้อมูล ปีงบ ' + b.fy) + '</p>';
};
function template() { // แม่แบบเปล่าอยู่คู่กับหน้าเว็บ
  if (tplBuf) return Promise.resolve(tplBuf); if (window.CARBON_TPL) return Promise.resolve(tplBuf = Uint8Array.from(atob(window.CARBON_TPL), function (c) { return c.charCodeAt(0); }));
  return fetch('v7-template.xlsx?v=' + WEB).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) { return tplBuf = new Uint8Array(b); }).catch(function () { throw { code: 'NET', msg: 'โหลดแม่แบบ Excel ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่' }; });
}
function download(blob, nm) { var a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = nm; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }
function xpGo(fy) {
  xp.fy = fy; xp.msg = ''; busy++; paintBusy(); var ver = D.ver, me = D.me.id, out, mon, same = function () { return D && D.me.id === me; };
  return Promise.all([template(), call({ a: 'exportData', fy: fy }, true)]).then(function (q) { mon = q[1].bm; if (!same()) throw { quiet: 1 }; return window.CARBON_OUT.build(q[0], q[1], D.items, { mShort: mShort, dt: dt, ver: WEB, back: ver, fnm: FNAME }); }).then(function (r) {
    if (!same()) throw { quiet: 1 }; out = r; download(r.blob, r.name); xp.msg = 'สร้างไฟล์ ' + r.name + ' แล้ว ' + fmt(r.n) + ' ค่า' + (r.wait ? ' ในนี้ยังไม่ผ่านการตรวจ ' + fmt(r.wait) + ' ค่า' : '') + ' ดูในโฟลเดอร์ดาวน์โหลด';
    var must = editor() && fy === D.bk.fy && !D.bk.at; busy--; render(); // เบราว์เซอร์ในแอปแชตบางตัวไม่ดาวน์โหลดไฟล์ จึงถามก่อนนับว่าสำรองแล้ว
    return (must ? ask('ได้ไฟล์แล้วใช่ไหม', '<p>ดูในโฟลเดอร์ดาวน์โหลดว่ามี <b class="break-all">' + esc(r.name) + '</b></p><p class="mt-2 text-slate-600">ถ้าไม่มีไฟล์ ให้เปิดหน้านี้ใน Chrome หรือ Safari แล้วลองใหม่</p>', 'ได้ไฟล์แล้ว', 'ยังไม่ได้') : Promise.resolve({})).finally(function () { busy++; });
  }).then(function (y) {
    if (!same()) throw { quiet: 1 }; if (!y) { xp.msg = 'ยังไม่นับว่าสำรองแล้ว ถ้าไม่ได้ไฟล์ ให้เปิดหน้านี้ใน Chrome หรือ Safari แล้วลองใหม่'; return; }
    return call({ a: 'exportDone', fy: fy, m: mon }, true).then(function (z) { if (same()) D.bk = xp.bk = z.bk; }, function () { xp.msg += ' แต่ระบบยังไม่ได้จดว่าสำรองแล้ว แถบเตือนอาจยังขึ้น'; });
  }).catch(function (e) { if (e && (e.code === 'AUTH' || e.quiet)) return; toast(e && e.msg || 'สร้างไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง', true); }).finally(function () { busy--; if (D) { render(); if (out && page !== 'export') toast(xp.msg); } });
}
function need(k, p, f) { if (aux[k]) return true; call(p).then(function (r) { aux[k] = f(r); render(); }).catch(function () { }); return false; }
VIEW.users = function () {
  if (!need('users', { a: 'users' }, function (r) { return r.users; })) return '<span class="spin"></span>';
  return '<button class="btn mb-4" data-act="userNew">+ เพิ่มผู้ใช้</button><section class="card overflow-x-auto p-0"><table class="tb"><tr><th>ชื่อ</th><th>อีเมล</th><th>บทบาท</th><th>สถานะ</th><th>เข้าล่าสุด</th><th></th></tr>' + aux.users.map(function (u, k) { return '<tr><td>' + esc(u.name) + '</td><td class="break-all">' + esc(u.email) + '</td><td class="whitespace-nowrap">' + ROLE[u.role] + '</td><td>' + (u.st === 'ACTIVE' ? '<span class="tag t-ok">ใช้งาน</span>' : '<span class="tag t-na">ปิดแล้ว</span>') + '</td><td class="whitespace-nowrap">' + dt(u.last) + '</td><td><button class="btn3 min-h-0 py-0.5" data-act="userEdit" data-k="' + k + '">แก้ไข</button></td></tr>'; }).join('') + '</table></section>';
};
function userForm(u) {
  ask(u ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้', '<div class="space-y-3"><div><label class="lb" for="u1">ชื่อ</label><input id="u1" required maxlength="80" value="' + esc(u ? u.name : '') + '"></div><div><label class="lb" for="u2">Gmail</label><input id="u2" type="email" required value="' + esc(u ? u.email : '') + '"' + (u ? ' disabled' : '') + '>' + (u ? '<p class="mt-1 text-sm text-slate-600">เปลี่ยนอีเมลไม่ได้ ถ้าคนเปลี่ยน ให้ปิดบัญชีนี้แล้วเพิ่มผู้ใช้ใหม่</p>' : '') + '</div><div><label class="lb" for="u3">บทบาท</label><select id="u3">' + ['ENV', 'VIEWER', 'ADMIN'].map(function (r) { return '<option value="' + r + '"' + (u && u.role === r ? ' selected' : '') + '>' + ROLE[r] + '</option>'; }).join('') + '</select></div>' + (u ? '<label class="flex items-center gap-2"><input type="checkbox" id="u4"' + (u.st === 'ACTIVE' ? ' checked' : '') + '>ใช้งานได้</label><p class="text-sm text-slate-600">เปลี่ยนบทบาทหรือปิดบัญชี ผู้ใช้จะหลุดจากระบบทันที</p>' + (D.pin ? '<label class="flex items-start gap-2"><input type="checkbox" id="u5" class="mt-1"><span>ให้ทุกเครื่องของผู้ใช้นี้เข้าใหม่ด้วยรหัสทางอีเมล<span class="block text-sm text-slate-600">ใช้เมื่อเครื่องหาย หรือสงสัยว่ามีคนอื่นรู้ PIN</span></span></label>' : '') : '') + '</div>', 'บันทึก').then(function (o) { if (!o) return; return call({ a: 'userSave', user: { id: u ? u.id : '', rv: u ? u.rv : undefined, name: o.u1, email: o.u2, role: o.u3, active: u ? o.u4 : true, kick: !!o.u5 } }).then(function (r) { aux.users = r.users; render(); toast('บันทึกผู้ใช้แล้ว'); }); }).catch(function () { });
}
VIEW.settings = function () {
  return '<section class="card mb-4 space-y-4"><h2>ค่าตั้งต้น</h2>' + D.setDef.map(function (s) { var v = D.set[s.k]; return '<div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_6rem] sm:items-center"><label for="s_' + s.k + '">' + esc(s.d) + '</label>' + (s.ty === 'bool' ? '<select id="s_' + s.k + '"><option value="FALSE">ไม่</option><option value="TRUE"' + (v === 'TRUE' ? ' selected' : '') + '>ได้</option></select>' : '<input id="s_' + s.k + '" inputmode="decimal" value="' + esc(v) + '">') + '<button class="btn2" data-act="setSave" data-k="' + s.k + '" data-busy>บันทึก</button></div>'; }).join('') + '</section>' +
    '<section class="card mb-4"><h2 class="mb-2">ตรวจฐานข้อมูล</h2><p class="mb-3 text-slate-600">หาแถวซ้ำ ปีงบไม่ตรงเดือน และยอดน้ำมันที่ไม่เท่ากับผลรวมรายคัน เช่น เมื่อมีคนแก้ในชีตโดยตรง</p><button class="btn2" data-act="health" data-busy>ตรวจตอนนี้</button>' + (aux.health ? '<div class="mt-3 ' + (aux.health.n ? 'note' : 'info') + '">' + (aux.health.n ? 'พบ ' + aux.health.n + ' จุด<ul class="list-disc pl-5">' + aux.health.bad.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul>' : 'ไม่พบความผิดปกติ') + '</div>' : '') + '</section>' +
    '<section class="card overflow-x-auto p-0"><h2 class="p-3">รายการกิจกรรม</h2><p class="px-3 pb-2 text-sm text-slate-600">ชื่อ หน่วย และสูตรยึดตาม V7 จึงแก้ที่นี่ไม่ได้</p><table class="tb"><tr><th>รายการ</th><th>หน่วย</th><th>เจ้าของข้อมูล</th><th>ใช้งาน</th><th>ต้องกรอก</th><th></th></tr>' + D.items.filter(function (i) { return i.ty !== 'auto'; }).map(function (i) { return '<tr><td>' + esc(i.lb) + '<div class="text-sm text-slate-500">' + esc(i.id) + ' · ' + esc(i.sh) + '!' + esc(i.cell) + '</div></td><td>' + esc(i.un) + '</td><td>' + esc(i.ow) + '</td><td>' + (i.ac ? 'ใช่' : 'ไม่') + '</td><td>' + (i.rq ? 'ใช่' : 'ไม่') + '</td><td><button class="btn3 min-h-0 py-0.5" data-act="itemEdit" data-i="' + i.id + '">แก้ไข</button></td></tr>'; }).join('') + '</table></section>';
};
VIEW.audit = function () {
  if (!need('audit', { a: 'audit' }, function (r) { return r; })) return '<span class="spin"></span>'; var cn = {}; D.cars.forEach(function (c) { cn[c.id] = c.nm; });
  var sv = function (s, v) { return esc(v) + (s ? '<div class="text-sm text-slate-500">' + esc((STX[s] || [s])[0]) + '</div>' : ''); };
  return '<p class="mb-3 text-slate-600">ทั้งหมด ' + fmt(aux.audit.total) + ' รายการ แสดง 300 รายการล่าสุด หน้าเว็บลบหรือแก้ไม่ได้</p><section class="card overflow-x-auto p-0"><table class="tb"><tr><th>เวลา</th><th>ผู้ทำ</th><th>การทำ</th><th>เดือน</th><th>รายการ</th><th>เดิม</th><th>ใหม่</th><th>เหตุผล</th></tr>' + aux.audit.logs.map(function (l) { return '<tr><td class="whitespace-nowrap">' + dt(l.at) + '</td><td>' + esc(D.names[l.u] || (l.u === 'SYSTEM' ? 'ระบบ' : '')) + '</td><td class="whitespace-nowrap">' + esc(ACT[l.a] || l.a) + '</td><td class="whitespace-nowrap">' + (l.m ? mShort(l.m) : '') + '</td><td>' + esc(D.item[l.i] ? D.item[l.i].lb : l.i) + (l.c ? '<div class="text-sm text-slate-500">' + esc(cn[l.c] || '') + '</div>' : '') + '</td><td>' + sv(l.os, l.ov) + '</td><td>' + sv(l.ns, l.nv) + '</td><td>' + esc(l.why) + '</td></tr>'; }).join('') + '</table></section>';
};

/* ---------- เหตุการณ์ ---------- */
/** เข้าระบบสำเร็จ: คนเดิมกลับมาหลังหมดเวลา ให้อยู่หน้าเดิม */
function enter(r) { token = r.token; store('cf_t', token); D = null; if (r.me.id !== lastMe) { page = 'home'; month = null; aux = {}; photos = {}; sel = {}; imp = null; xp = {}; } }
function go() { step = 1; failed = false; render(); return load().catch(function (e) { if (token && !D) { failed = true; render(); } throw e; }); }
/** ดึงข้อมูลล่าสุดโดยอยู่หน้าเดิม · ค่าที่พิมพ์ค้างไม่หาย แต่เตือนว่ายังไม่บันทึก */
function refresh() {
  var was = {}, set = D.set;
  return load(D.fy, function () {
    ['users', 'audit', 'health'].forEach(function (k) { delete aux[k]; });
    if (page === 'settings') D.setDef.forEach(function (s) { var i = $('s_' + s.k); if (i && i.value.trim() !== String(set[s.k])) was[s.k] = i.value; });
  }).then(function () {
    if (!D) return; var n = Object.keys(draft).length + Object.keys(fdraft).length; Object.keys(was).forEach(function (k) { var i = $('s_' + k); if (i) { i.value = was[k]; n++; } });
    toast('ข้อมูลล่าสุดแล้ว' + (n ? ' แต่ยังมี ' + n + ' รายการที่ไม่ได้บันทึกลงระบบ ค่าที่กรอกยังอยู่' : ''), n > 0);
  });
}
function done(msg) { return function () { return load().then(function () { toast(msg); }); }; }
function naSend(list, why) { return ask('ปีงบ ' + D.fy + ' ไม่มีกิจกรรมนี้', '<p class="mb-3">เสนอ ' + list.length + ' รายการให้ Admin อนุมัติ</p><label class="lb" for="why">เหตุผล</label><input id="why" maxlength="300" value="' + esc(why || '') + '">', 'เสนอ').then(function (o) { if (o) return call({ a: 'naPropose', fy: D.fy, list: list, reason: o.why }).then(done('เสนอแล้ว รอ Admin อนุมัติ')); }); }
function naDecide(list, yes, title) { return (yes ? Promise.resolve({ why: '' }) : ask(title, '<label class="lb" for="why">เหตุผล</label><input id="why" maxlength="300">', 'ยืนยัน')).then(function (o) { if (o) return call({ a: 'naDecide', fy: D.fy, list: list, yes: yes, reason: o.why }).then(done('บันทึกแล้ว ' + list.length + ' รายการ')); }); }
var ON = {
  menu: function () { menu = !menu; render(); }, go: function (b) { page = b.dataset.p; menu = false; if (page === 'users' || page === 'audit') delete aux[page]; render(); window.scrollTo(0, 0); },
  month: function (b) { month = b.dataset.m; render(); }, tab: function (b) { tab = b.dataset.t; render(); }, jump: function (b) { var i = D.item[b.dataset.i]; onlyMissing = false; if (fromFuel(i.id, month)) page = 'fuel'; else { page = 'entry'; tab = i.sc; focusItem = i.id; } render(); },
  refresh: function () { return refresh(); }, xpGo: function (b) { return xpGo(Number(b.dataset.fy)); }, impKg: function () { return impKg(); }, impNew: function () { var k = imp && !imp.end ? Object.keys(imp.done || {}) : []; return (k.length || imp && imp.sent && !imp.end ? ask('เลือกไฟล์อื่น', '<p>' + (k.length ? 'ปีงบที่บันทึกแล้ว: ' + k.join(', ') + ' ส่วนที่เหลือยังไม่ได้บันทึก' : 'รอบที่ส่งไปอาจบันทึกแล้วบางส่วน เลือกไฟล์เดิมอีกครั้งจะเห็นว่าส่วนไหนตรงกันแล้ว') + '</p>', 'เลือกไฟล์อื่น') : Promise.resolve({})).then(function (y) { if (y) { imp = null; render(); } }); }, impShow: function (b) { imp.show = imp.show === b.dataset.m ? '' : b.dataset.m; render(); }, impSave: function () { return impSave(); },
  impGo: function () { page = can(['ADMIN']) ? 'review' : 'home'; var fy = imp.first; imp = null; month = null; return load(fy).catch(function () { }); }, useMail: function () { step = 1; render(); }, usePin: function () { step = firstStep(); render(); }, retry: function () { return go(); },
  skipPin: function () { return go(); },
  forget: function () { var o = dev(); if (!o) { step = 1; return render(); } return ask('เลิกจำเครื่องนี้', '<p>ครั้งต่อไปต้องใช้รหัสทางอีเมล แล้วตั้ง PIN ใหม่</p>', 'เลิกจำ').then(function (y) { if (!y) return; lstore('cf_dev', null); if (!token) step = 1; render(); return call({ a: 'devForget', dev: o.t }, true).then(function () { toast('เลิกจำเครื่องนี้แล้ว'); }).catch(function () { toast('ลบออกจากเครื่องนี้แล้ว แต่ติดต่อระบบไม่ได้ ถ้าเครื่องหายหรือมีคนอื่นใช้ ให้แจ้ง Admin', true); }); }); },
  back: function () { step = 1; render(); }, logout: function () { var p = call({ a: 'logout' }, true); token = null; store('cf_t', null); if (D && (Object.keys(draft).length || Object.keys(fdraft).length)) toast('ออกจากระบบแล้ว ค่าที่ยังไม่บันทึกเก็บไว้ในเครื่องนี้'); D = null; aux = {}; photos = {}; step = firstStep(); render(); return p; },
  saveOne: function (b) { return saveItems([b.dataset.i]); }, saveAll: function () { return saveItems(dirtyOf(month)); }, fuelSave: function () { return fuelSave(); },
  submit: function () { var L = submitList(month).map(function (r) { return { m: r.m, i: r.i, rev: r.rev }; }); return call({ a: 'submit', list: L }).then(done('ส่งตรวจแล้ว ' + L.length + ' รายการ')); },
  unlock: function (b) { var r = D.by[month + '|' + b.dataset.i]; return ask('ปลดล็อกข้อมูลที่ตรวจแล้ว', '<label class="lb" for="why">เหตุผล</label><input id="why" maxlength="300">', 'ปลดล็อก').then(function (o) { if (o) return call({ a: 'unlock', reason: o.why, list: [{ m: r.m, i: r.i, rev: r.rev }] }).then(done('ปลดล็อกแล้ว แก้ไขได้')); }); },
  selAll: function (b) { reviewList().forEach(function (r) { if (r.m === b.dataset.m) sel[r.m + '|' + r.i] = r.rev; }); render(); },
  verify: function () { var L = reviewList().filter(function (r) { return sel[r.m + '|' + r.i]; }).map(function (r) { return { m: r.m, i: r.i, rev: r.rev }; }); return call({ a: 'verify', list: L }).then(function () { sel = {}; }).then(done('ตรวจแล้ว ' + L.length + ' รายการ')); },
  useMine: function (b) { var f = b.dataset.k === 'f', k = month + '|' + b.dataset.i; if (f) { fdraft[k].rev = D.fby[k] ? D.fby[k].rev : 0; } else draft[k].rev = serverVal(b.dataset.i, month).rev; keepDrafts(); render(); },
  useTheirs: function (b) { delete (b.dataset.k === 'f' ? fdraft : draft)[month + '|' + b.dataset.i]; keepDrafts(); render(); },
  carNew: function (b) { carForm('', b.dataset.k); }, carEdit: function (b) { if (editor()) carForm(b.dataset.c); },
  naSug: function () { var L = sugLeft().filter(function (i) { return sel['n' + i.id] !== false; }).map(function (i) { return i.id; }); if (!L.length) return toast('ยังไม่ได้เลือกรายการ', true); return naSend(L, 'ใน V7 เป็น 0 หรือว่างทุกเดือน ม.ค. 2567–พ.ย. 2569'); }, naOne: function (b) { return naSend([b.dataset.i]); },
  naYes1: function (b) { return naDecide([b.dataset.i], true); },
  naYes: function () { return naDecide(D.iy.filter(function (x) { return x.st === 'PROPOSED'; }).map(function (x) { return x.i; }), true); }, naNo: function () { return naDecide(D.iy.filter(function (x) { return x.st === 'PROPOSED'; }).map(function (x) { return x.i; }), false, 'ไม่อนุมัติทั้งหมด'); }, naBack: function (b) { return naDecide([b.dataset.i], false, 'นำรายการกลับมาใช้'); },
  userNew: function () { userForm(null); }, userEdit: function (b) { userForm(aux.users[+b.dataset.k]); },
  setSave: function (b) { var k = b.dataset.k; return call({ a: 'settingSave', k: k, v: $('s_' + k).value.trim() }).then(done('ตั้งค่าแล้ว')); }, health: function () { return call({ a: 'health' }).then(function (r) { aux.health = r; render(); }); },
  itemEdit: function (b) { var i = D.item[b.dataset.i]; return ask(i.nm, '<div class="space-y-3"><label class="flex items-center gap-2"><input type="checkbox" id="i1"' + (i.ac ? ' checked' : '') + '>ใช้งานรายการนี้</label><label class="flex items-center gap-2"><input type="checkbox" id="i2"' + (i.rq ? ' checked' : '') + '>ต้องกรอกทุกเดือน</label><div><label class="lb" for="i3">เจ้าของข้อมูล</label><input id="i3" maxlength="60" value="' + esc(i.ow) + '"></div><div><label class="lb" for="why">เหตุผลที่แก้</label><input id="why" maxlength="300"></div></div>', 'บันทึก').then(function (o) { if (o) return call({ a: 'itemSave', i: i.id, ac: o.i1, rq: o.i2, ow: o.i3, reason: o.why }).then(done('แก้รายการแล้ว')); }); }
};
document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-act]'); if (!b || b.disabled) return; var f = ON[b.dataset.act]; if (f) { var p = f(b); if (p && p.catch) p.catch(function () { }); } else if (window.CARBON_DEMO_ACT) window.CARBON_DEMO_ACT(b.dataset.act, b); });
document.addEventListener('submit', function (e) {
  var k = e.target.dataset.sub; if (!k) return; e.preventDefault(); if (busy) return;
  if (k === 'otp') { email = $('em').value.trim(); call({ a: 'otpSend', email: email }).then(function (r) { otp = r; keep = true; step = 2; render(); }).catch(function () { }); }
  else if (k === 'pin') { var d = dev(); if (!d) { step = 1; return render(); } call({ a: 'pinLogin', dev: d.t, pin: digits($('pn').value) }).then(function (r) { enter(r); return go(); }).catch(function (e) { if (e.code === 'NODEV') { dropDev(d.t); step = 1; render(); } else if ($('pn')) { $('pn').value = ''; $('pn').focus(); } }); }
  else if (k === 'setpin') {
    var a = digits($('p1').value); if (!/^\d{6}$/.test(a)) return toast('PIN ต้องเป็นตัวเลข 6 หลัก', true); if (a !== digits($('p2').value)) { $('p2').value = ''; $('p2').focus(); return toast('PIN สองช่องไม่ตรงกัน', true); }
    var od = dev(), nt = otp.tk = otp.tk || rand64(); call({ a: 'devAdd', pin: a, dev: nt, old: od && od.t !== nt ? od.t : '' }).then(function (r) { lstore('cf_dev', JSON.stringify({ t: nt, n: otp.me.name, u: otp.me.id, x: r.exp })); toast('จำเครื่องนี้แล้ว ครั้งต่อไปใช้ PIN'); return go(); }).catch(function (e) { if (e.code === 'PINTIME') go().catch(function () { }); });
  }
  else call({ a: 'otpVerify', email: email, rid: otp.rid, code: digits($('cd').value) }).then(function (r) { var ask3 = otp.pin && keep && canKeep(); enter(r); otp.me = r.me; if (ask3) { step = 3; return render(); } return go(); }).catch(function () { });
});
document.addEventListener('input', function (e) {
  var t = e.target, k; if (!D) return;
  if ((k = t.dataset.in) && k !== 'na' && k !== 'tx') { setDraft(t.dataset.i, month, k, k === 'v' ? t.value.trim() : t.value); if (k === 'v' && t.value.trim()) { var n = document.querySelector('[data-in="na"][data-i="' + t.dataset.i + '"]'); if (n) n.checked = false; } touch(t.dataset.i); }
  if (t.dataset.fu === 'v') { setF(t.dataset.c, month, 'v', t.value.trim()); if (t.value.trim()) document.querySelector('[data-fu="nu"][data-c="' + t.dataset.c + '"]').checked = false; ftouch(t.dataset.c); }
});
document.addEventListener('change', function (e) {
  var t = e.target, k = t.dataset.ch; if (k === 'keep') keep = t.checked; if (!D) return;
  if (k === 'xfy') { xp.fy = Number(t.value); xp.msg = ''; render(); return; } if (k === 'xl') { if (t.files[0]) impOpen(t.files[0]); return; } if (k === 'impc') { if (t.value) imp.choice[t.dataset.k] = t.value; else delete imp.choice[t.dataset.k]; render(); impKg(); return; } if (k === 'impm') { imp.off[t.dataset.m] = !t.checked; return render(); } if (k === 'impr') { imp.rep[t.dataset.m] = t.checked; return render(); }
  if (t.dataset.in === 'tx') { setDraft(t.dataset.i, month, 'tx', t.value); touch(t.dataset.i); } if (t.dataset.in === 'na') { setDraft(t.dataset.i, month, 'na', t.checked); if (t.checked) { var f = $('f-' + t.dataset.i); if (f) f.value = ''; } touch(t.dataset.i); }
  if (t.dataset.fu === 'nu') { setF(t.dataset.c, month, 'nu', t.checked); if (t.checked) $('c-' + t.dataset.c).value = ''; ftouch(t.dataset.c); }
  if (k === 'fy') load(Number(t.value)).catch(function () { if (D) render(); }); if (k === 'only') { onlyMissing = t.checked; render(); } if (k === 'sel') { if (t.checked && D.by[t.dataset.k]) sel[t.dataset.k] = D.by[t.dataset.k].rev; else delete sel[t.dataset.k]; render(); } if (k === 'nas') sel['n' + t.dataset.i] = t.checked;
});
/** ปรับเฉพาะสถานะของแถวที่กำลังพิมพ์ ไม่วาดทั้งหน้า เคอร์เซอร์จึงไม่หลุด */
function touch(i) { var s = $('s-' + i); if (s) s.innerHTML = rowState(i, cur(i, month)); setBar(dirtyOf(month).length, 'saveAll'); var b = document.querySelector('[data-act="submit"]'); if (b && dirtyOf(month).length) { b.setAttribute('data-off', ''); b.disabled = true; } }
function ftouch(c) { var v = D.cars.filter(function (x) { return x.id === c; })[0], tot = serverVal(v.f, month); $('fs-' + c).innerHTML = fuelTag(tagId(fcur(c, month), c), tot, false); setBar(fdirty(month).length, 'fuelSave'); }
function setBar(n, act) { var l = $('barl'), b = document.querySelector('[data-act="' + act + '"]'); if (!l || !b) return; l.textContent = n ? 'ยังไม่บันทึกลงระบบ ' + n + ' รายการ' : 'ไม่มีค่าที่ค้างบันทึก'; if (n) b.removeAttribute('data-off'); else b.setAttribute('data-off', ''); b.disabled = !n || busy > 0; }
document.addEventListener('toggle', function (e) { var k = e.target.dataset && e.target.dataset.dt; if (k && imp) (imp.dt = imp.dt || {})[k] = e.target.open; }, true); // วาดหน้าใหม่แล้วกล่องที่เปิดไว้ไม่ปิด
window.addEventListener('beforeunload', function (e) { if (Object.keys(draft).length || Object.keys(fdraft).length) { e.preventDefault(); e.returnValue = ''; } });

window.CARBON_START = function (tk) { token = (typeof tk === 'string' && tk) || store('cf_t') || null; step = token ? 1 : firstStep(); render(); if (token) go().catch(function () { }); };
if (!window.CARBON_WAIT) window.CARBON_START();
})();
