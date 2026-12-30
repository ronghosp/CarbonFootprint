/* อ่านไฟล์ Excel แบบ V7 ในเครื่องผู้ใช้ และหาจุดที่ต้องตรวจก่อนบันทึก
 * ไฟล์ไม่ถูกส่งออกจากเครื่อง ส่งเฉพาะค่าที่เลือกนำเข้า · ไม่มีตัวเลขของโรงพยาบาลในไฟล์นี้ */
(function () {
'use strict';
var MAX_FILE = 15e6, MAX_PART = 60e6;
function fail(m) { return { code: 'XLSX', msg: m }; }

/* ---------- แตกไฟล์ .xlsx ---------- */
function unzip(buf) {
  var b = new Uint8Array(buf), v = new DataView(buf), n = b.length, e = -1, i, out = {};
  if (n < 4 || (b[0] === 0xD0 && b[1] === 0xCF)) throw fail('ไฟล์นี้เป็น .xls รุ่นเก่า หรือตั้งรหัสผ่านไว้ เปิดใน Excel แล้วบันทึกเป็น .xlsx แบบไม่มีรหัสผ่าน');
  for (i = n - 22; i >= 0 && i > n - 66000; i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw fail('เปิดไฟล์ไม่ได้ ต้องเป็นไฟล์ Excel (.xlsx)');
  var cnt = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true);
  for (i = 0; i < cnt; i++) {
    if (p + 46 > n || v.getUint32(p, true) !== 0x02014b50) throw fail('ไฟล์เสียหาย เปิดใน Excel แล้วบันทึกใหม่');
    var m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), us = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    out[new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)).replace(/^\//, '')] = { m: m, cs: cs, us: us, off: off }; p += 46 + nl + xl + cl;
  }
  return function (name) {
    var f = out[name]; if (!f) return Promise.resolve(null); if (f.us > MAX_PART || f.off + 30 > n) return Promise.reject(fail('ไฟล์ใหญ่เกินไป'));
    var s = f.off + 30 + v.getUint16(f.off + 26, true) + v.getUint16(f.off + 28, true), d = b.subarray(s, s + f.cs);
    if (f.m === 0) return Promise.resolve(new TextDecoder().decode(d)); if (f.m !== 8) return Promise.reject(fail('ไฟล์นี้บีบอัดแบบที่อ่านไม่ได้ เปิดใน Excel แล้วบันทึกใหม่'));
    if (typeof DecompressionStream === 'undefined') return Promise.reject(fail('เบราว์เซอร์นี้เก่าเกินไป ใช้ Chrome, Edge หรือ Safari รุ่นใหม่'));
    var ds; try { ds = new DecompressionStream('deflate-raw'); } catch (z) { return Promise.reject(fail('เบราว์เซอร์นี้เก่าเกินไป ใช้ Chrome, Edge หรือ Safari รุ่นใหม่')); }
    var rd = new Blob([d]).stream().pipeThrough(ds).getReader(), parts = [], tot = 0;
    return (function next() { return rd.read().then(function (r) { if (r.done) { var a = new Uint8Array(tot), o = 0; parts.forEach(function (q) { a.set(q, o); o += q.length; }); return new TextDecoder().decode(a); } tot += r.value.length; if (tot > MAX_PART) { rd.cancel(); throw fail('ไฟล์ใหญ่เกินไป'); } parts.push(r.value); return next(); }); })().catch(function (x) { throw x && x.code ? x : fail('ไฟล์เสียหาย เปิดใน Excel แล้วบันทึกใหม่'); });
  };
}
function xml(t) { var d = new DOMParser().parseFromString(t, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw fail('ไฟล์เสียหาย เปิดใน Excel แล้วบันทึกใหม่'); return d; }
function tags(d, n) { return Array.prototype.slice.call(d.getElementsByTagNameNS('*', n)); }
function colNo(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n; }
function colName(n) { var s = ''; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }
/** ข้อความในเซลล์ ไม่รวมคำอ่าน (rPh) */
function txt(el) { return tags(el, 't').filter(function (t) { return t.parentNode.localName !== 'rPh'; }).map(function (t) { return t.textContent; }).join(''); }

/** อ่านเฉพาะชีตที่ต้องใช้ · คืน { ชื่อชีต: { 'D4': { v: ค่า, f: มีสูตร } } } */
function read(buf, want) {
  if (buf.byteLength > MAX_FILE) return Promise.reject(fail('ไฟล์ใหญ่เกิน 15 MB'));
  var get; try { get = unzip(buf); } catch (x) { return Promise.reject(x && x.code ? x : fail('เปิดไฟล์ไม่ได้ ต้องเป็นไฟล์ Excel (.xlsx)')); }
  var dir = 'xl/'; return get('_rels/.rels').then(function (t) { // ปกติคือ xl/workbook.xml แต่บางโปรแกรมตั้งชื่ออื่น
    var w = 'xl/workbook.xml'; if (t) tags(xml(t), 'Relationship').forEach(function (r) { if (/\/officeDocument$/.test(r.getAttribute('Type') || '')) w = (r.getAttribute('Target') || w).replace(/^\//, ''); });
    dir = w.slice(0, w.lastIndexOf('/') + 1); return Promise.all([get(w), get(dir + '_rels/' + w.slice(dir.length) + '.rels'), get(dir + 'sharedStrings.xml')]);
  }).then(function (q) {
    if (!q[0] || !q[1]) throw fail('เปิดไฟล์ไม่ได้ ต้องเป็นไฟล์ Excel (.xlsx)');
    var rel = {}, ss = q[2] ? tags(xml(q[2]), 'si').map(txt) : []; tags(xml(q[1]), 'Relationship').forEach(function (r) { rel[r.getAttribute('Id')] = r.getAttribute('Target'); });
    var book = {}, L = tags(xml(q[0]), 'sheet').map(function (s) { return { n: s.getAttribute('name'), t: rel[s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')] }; }).filter(function (s) { return want.indexOf(s.n) >= 0 && s.t; });
    return L.reduce(function (p, s) {
      return p.then(function () { return get(s.t[0] === '/' ? s.t.slice(1) : dir + s.t); }).then(function (t) {
        var o = book[s.n] = {}, rn = 0; if (!t) return; tags(xml(t), 'row').forEach(function (rw) { rn = Number(rw.getAttribute('r')) || rn + 1; var cn = 0; tags(rw, 'c').forEach(function (c) {
          var ref = c.getAttribute('r'); if (ref) cn = colNo(ref.replace(/\d+/g, '')); else { cn++; ref = colName(cn) + rn; }
          var k = c.getAttribute('t'), f = null, v = null, x = c.firstElementChild; for (; x; x = x.nextElementSibling) { if (x.localName === 'f') f = true; if (x.localName === 'v') v = x.textContent; if (x.localName === 'is') v = txt(x); }
          if (v === null && !f) return; var r = { v: null, f: !!f, e: v === '' };
          if (v !== null) r.v = k === 's' ? (ss[+v] === undefined ? '' : ss[+v]) : k === 'str' || k === 'inlineStr' ? v : k === 'e' ? { err: v } : k === 'b' ? { err: 'TRUE/FALSE' } : v === '' ? null : isFinite(Number(v)) ? Number(v) : { err: String(v).slice(0, 30) }; if (r.v === '') { r.v = null; r.e = true; } o[ref] = r;
        }); });
      });
    }, Promise.resolve()).then(function () { return book; });
  });
}

/* ---------- จับคู่กับรายการของระบบ ---------- */
var SUM = 'ภาพรวมการปล่อย GHGs (เต็มปี)', THM = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
function norm(s) { return typeof s === 'string' ? s.replace(/[\s\u200b\u00a0]+/g, '').toLowerCase() : ''; }
function med(a) { a = a.slice().sort(function (x, y) { return x - y; }); var n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : null; }
/** หัวเดือน: V7 พิมพ์ปี 2567 เป็น 1967 (ปี 2 หลัก 67) · รับ ค.ศ. และ พ.ศ. เต็มด้วย */
function monthOf(v) {
  var y, m; if (typeof v === 'number' && v > 1000 && v < 400000) { var d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); y = d.getUTCFullYear(); m = d.getUTCMonth() + 1; }
  else if (typeof v === 'string') { var k = -1; THM.forEach(function (t, i) { if (v.replace(/\s/g, '').indexOf(t) === 0) k = i; }); var g = /(\d{4}|\d{2})\s*$/.exec(v.trim()); if (k < 0 || !g) return null; y = +g[1]; m = k + 1; } else return null;
  if (y < 100) y += 2500; else if (y >= 1950 && y < 2000) y += 600; if (y > 2400) y -= 543; return y >= 2015 && y < 2060 ? y + '-' + ('0' + m).slice(-2) : null;
}
/** ชีตที่ต้องอ่านทั้งหมด */
function sheets(items) { var o = {}; items.forEach(function (i) { o[i.sh] = 1; }); o[SUM] = 1; return Object.keys(o); }

/** ขั้นที่ 1: ดึงค่าดิบตามตำแหน่งในแม่แบบ ตรวจชื่อแถว หน่วย และหัวเดือน */
function extract(book, items) {
  var R = { months: null, raw: {}, bad: [], unit: [], miss: [], sum: {}, over: [] }, heads = {};
  items.forEach(function (i) {
    var s = book[i.sh], g = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(i.cell); if (!s || !g) { R.miss.push(i.id); return; }
    var c0 = colNo(g[1]), n = colNo(g[3]) - c0 + 1, r = g[2], h = heads[i.sh + c0];
    if (!h) { h = heads[i.sh + c0] = []; for (var k = 0; k < n; k++) { var q = s[colName(c0 + k) + '3']; h.push(q ? monthOf(q.v) : null); } }
    if (h.some(function (m, k) { return !m || (k && next(h[k - 1]) !== m); })) { R.head = i.sh; return; }
    if (!R.months) R.months = h; else if (R.months.join() !== h.join()) { R.head = i.sh; return; }
    var lab = []; for (var c = 1; c < c0; c++) { var z = s[colName(c) + r]; if (z) lab.push(norm(z.v)); }
    if (lab.indexOf(norm(i.nm)) < 0) { R.miss.push(i.id); return; }
    if (norm(i.un) && lab.indexOf(norm(i.un)) < 0 && i.ty !== 'list') R.unit.push(i.id);
    R.raw[i.id] = h.map(function (m, k) { var a = colName(c0 + k) + r, x = s[a]; return { a: a, v: x ? x.v : null, f: !!(x && x.f), nov: !!(x && x.f && x.v === null && !x.e) }; });
  });
  var same = {}; items.forEach(function (i) { var k = i.sh + '|' + norm(i.nm) + '|' + norm(i.un); (same[k] = same[k] || []).push(i.id); }); // แถวชื่อซ้ำกัน (COD บ่อตื้น/ลึก): หายหนึ่งแถว แยกไม่ออกว่าแถวไหน จึงไม่ใช้ทั้งคู่
  Object.keys(same).forEach(function (k) { var L = same[k]; if (L.length > 1 && L.some(function (id) { return R.miss.indexOf(id) >= 0; })) L.forEach(function (id) { if (R.miss.indexOf(id) < 0) { R.miss.push(id); delete R.raw[id]; } }); });
  var o = book[SUM] || {}, col = {}, row = {}; Object.keys(o).forEach(function (a) { var g = /^([A-Z]+)(\d+)$/.exec(a), v = o[a].v; if (typeof v === 'number' && v >= 2560 && v < 2600 && v === Math.floor(v)) col[g[1]] = [v, +g[2]]; if (g[1] === 'A' && typeof v === 'string') { var k = { 'ขอบเขต1': 0, 'ขอบเขต2': 1, 'ขอบเขต3': 2 }[norm(v)]; if (k !== undefined) row[k] = g[2]; } });
  Object.keys(col).forEach(function (c) { var a = [0, 1, 2].map(function (k) { var x = o[c + row[k]]; return x && typeof x.v === 'number' ? x.v : null; }); if (a.every(function (x) { return x !== null; })) R.sum[col[c][0]] = a; });
  return R;
}
function next(m) { var y = +m.slice(0, 4), k = +m.slice(5) + 1; if (k > 12) { k = 1; y++; } return y + '-' + ('0' + k).slice(-2); }
/** ค่าตัวเลขทั้งไฟล์ สำหรับให้หลังบ้านลองคำนวณ */
function plain(R, items) { var d = {}; items.forEach(function (i) { if (i.ty === 'auto' || !R.raw[i.id]) return; d[i.id] = R.raw[i.id].map(function (c) { return i.ty === 'list' ? (typeof c.v === 'string' && c.v.length < 60 ? c.v.trim() : null) : typeof c.v === 'number' && c.v >= 0 && c.v <= 1e9 ? c.v : null; }); }); return d; }

/** แยกค่าเป็นสองกลุ่มเมื่อมีช่องว่างใหญ่ระหว่างกัน (หน่วยปนกัน หรือพิมพ์ผิดหลัก) */
function split(ks, V) {
  var s = ks.slice().sort(function (a, b) { return V(a) - V(b); }), at = -1, gap = 5; for (var j = 1; j < s.length; j++) if (V(s[j]) / V(s[j - 1]) >= gap) { gap = V(s[j]) / V(s[j - 1]); at = j; }
  if (at < 0) return null; var lo = s.slice(0, at), hi = s.slice(at); return med(hi.map(V)) / med(lo.map(V)) >= 8 ? { lo: lo, hi: hi } : null;
}
function times(q) { return q >= 1 ? 'ราว ' + (q < 10 ? Math.round(q * 10) / 10 : Math.round(q)) + ' เท่า' : 'ราว 1 ใน ' + Math.round(1 / q); }
/**
 * ขั้นที่ 2: แยกแต่ละช่องว่านำเข้าได้ ต้องเลือกก่อน หรือไม่นำเข้า
 * ctx = { med: ค่ากลางที่มีในระบบ, open: {เดือน}, na: {ปีงบ|รหัส}, types: [ชนิดสัตว์], hi, lo }
 * กลุ่ม: unit = หน่วยหรือหลักน่าจะไม่ตรง ต้องเลือกเอง · zero = ค่า 0 (แม่แบบใส่ 0 ไว้ก่อน จึงตั้งต้นไม่นำเข้า) · odd/dup = นำเข้าพร้อมหมายเหตุ
 */
function analyze(R, items, ctx) {
  var A = { cells: [], groups: [], bad: [], allZero: [], early: 0, calc: [], naHit: [] }, n = R.months.length, per = [], act = 0;
  function fyOf(m) { return +m.slice(0, 4) + 543 + (+m.slice(5) >= 10 ? 1 : 0); }
  function usable(i, k) { var m = R.months[k]; return ctx.open[m] && !ctx.na[fyOf(m) + '|' + i.id]; }
  var nums = items.filter(function (i) { return i.ty === 'number' && i.ac && R.raw[i.id]; });
  for (var k = 0; k < n; k++) { per[k] = 0; nums.forEach(function (i) { if (R.raw[i.id][k].v > 0) per[k]++; }); act = Math.max(act, per[k]); }
  var end = -1; per.forEach(function (c, k) { if (c && c >= act / 2) end = k; }); // เดือนสุดท้ายที่กรอกครบเป็นส่วนใหญ่
  nums.forEach(function (i) {
    var X = R.raw[i.id], tagOf = {}, why = {}, nz = [], bad = [], skip = {}, add = function (id, t, ks, f, note) { if (!ks.length) return; var L = ks.filter(function (k) { return usable(i, k); }); if (t === 'unit' || t === 'zero') ks.forEach(function (k) { tagOf[k] = id; }); if (L.length) A.groups.push({ id: id + '|' + i.id, t: t, i: i.id, ks: L.sort(function (a, b) { return a - b; }), f: f, note: note, tail: id === 'zerob' }); };
    X.forEach(function (c, k) { if (c.nov) bad.push([k, 'สูตรไม่มีผลลัพธ์ เปิดใน Excel แล้วบันทึกใหม่']); else if (c.v === null) return; else if (typeof c.v !== 'number') bad.push([k, c.v.err ? 'เซลล์ผิดพลาด ' + c.v.err : 'ไม่ใช่ตัวเลข']); else if (c.v < 0 || c.v > 1e9) bad.push([k, 'ค่าติดลบหรือมากเกินไป']); else if (c.v > 0) nz.push(k); });
    bad.forEach(function (b) { skip[b[0]] = 1; A.bad.push({ i: i.id, k: b[0], why: b[1] }); });
    if (!nz.length) { if (!bad.length) A.allZero.push(i.id); return; }
    var V = function (k) { return X[k].v; }, box = norm(i.un) === 'กล่อง', hund = function (ks) { return ks.filter(function (k) { return V(k) >= 100 && V(k) % 100 === 0; }).length >= ks.length * .8; }, sys = ctx.med[i.id], rest = nz.slice();
    var p10 = function (q) { var f = Math.pow(10, Math.round(Math.log(q) / Math.LN10)); return f === 10 || f === 100 || f === 1000 ? f : 0; };
    if (R.unit.indexOf(i.id) >= 0) { add('unit', 'unit', rest, 0, 'หน่วยในไฟล์ไม่ตรงกับระบบ (' + i.un + ')'); rest = []; }
    else {
      var S = split(rest, V); if (S) { // สองกลุ่มต่างกันมาก: เลือกว่ากลุ่มไหนน่าสงสัย จัดเฉพาะกลุ่มนั้น เดือนที่ถูกอยู่แล้วต้องไม่โดนแปลง
        var mh = med(S.hi.map(V)), ml = med(S.lo.map(V)), far = function (m) { return Math.abs(Math.log(m / sys)); }, hiBad = box && hund(S.hi) ? true : sys ? far(mh) > far(ml) : S.hi.length <= S.lo.length, q = hiBad ? mh / ml : ml / mh;
        add('unit', 'unit', hiBad ? S.hi : S.lo, hiBad ? p10(q) : 0, (hiBad ? 'สูงกว่าเดือนอื่น' : 'ต่ำกว่าเดือนอื่น ') + times(q) + (box && hiBad && hund(S.hi) ? ' และหาร 100 ลงตัว น่าจะเป็นจำนวนเม็ด ไม่ใช่กล่อง' : ' อาจคนละหน่วยหรือพิมพ์ผิดหลัก')); rest = hiBad ? S.lo : S.hi;
      }
      if (box && rest.length >= 3 && hund(rest)) { add('unitb', 'unit', rest, 100, 'เกือบทุกเดือนหาร 100 ลงตัว น่าจะเป็นจำนวนเม็ด ไม่ใช่กล่อง'); rest = []; }
      else if (sys && rest.length) { var qs = med(rest.map(V)) / sys; if (qs >= 8 || qs <= 1 / 8) { add('unitb', 'unit', rest, p10(qs), 'ต่างจากค่าที่มีในระบบ ' + times(qs) + ' อาจคนละหน่วย'); rest = []; } }
    }
    var m2 = med(rest.map(V)), odd = [], dup = [];
    if (rest.length >= 3) rest.forEach(function (k) { if (V(k) > m2 * ctx.hi) { odd.push(k); why[k] = 'สูงราว ' + (Math.round(V(k) / m2 * 10) / 10) + ' เท่าของค่ากลาง'; } else if (V(k) < m2 * ctx.lo) { odd.push(k); why[k] = 'เหลือราว ' + Math.round(V(k) / m2 * 100) + '% ของค่ากลาง'; } });
    else if (!sys) rest.forEach(function (k) { odd.push(k); why[k] = 'มีข้อมูลน้อย ไม่มีเดือนอื่นให้เทียบ'; });
    for (var a = 12; a < n; a++) { var b = a; while (b < n && V(b) > 0 && V(b) === V(b - 12)) b++; if (b - a >= 4 && X.slice(a, b).some(function (c) { return c.v !== X[a].v; })) for (var q2 = a; q2 < b; q2++) { dup.push(q2); why[q2] = (why[q2] ? why[q2] + ' · ' : '') + 'เท่ากับปีก่อนทุกหลัก'; } if (b > a) a = b; }
    var zs = []; X.forEach(function (c, k) { if (c.v === 0 && !skip[k]) zs.push(k); }); var lastV = Math.max(end, nz[nz.length - 1]);
    add('zero', 'zero', zs.filter(function (k) { return k <= lastV; }), 0, ''); add('zerob', 'zero', zs.filter(function (k) { return k > lastV; }), 0, ''); add('odd', 'odd', odd, 0, ''); add('dup', 'dup', dup, 0, 'เท่ากับเดือนเดียวกันของปีก่อนทุกหลัก');
    X.forEach(function (c, k) { if (skip[k] || typeof c.v !== 'number') return; if (!usable(i, k)) { if (c.v > 0) { if (ctx.open[R.months[k]]) A.naHit.push({ i: i.id, k: k }); else A.early++; } return; }
      A.cells.push({ i: i.id, k: k, m: R.months[k], fy: fyOf(R.months[k]), v: c.v, a: c.a, g: tagOf[k] || '', why: why[k] || '' }); });
  });
  items.filter(function (i) { return i.ty === 'list' && i.ac && R.raw[i.id]; }).forEach(function (i) { // ชนิดสัตว์: ใช้เฉพาะเดือนที่มีน้ำหนัก ไม่ใช่ค่าที่เลือกค้างไว้ในแม่แบบ
    var w = R.raw[i.id.replace('-TYPE', '-FOOD')]; R.raw[i.id].forEach(function (c, k) { if (typeof c.v !== 'string' || !w || !(w[k].v > 0) || !usable(i, k)) return; var t = c.v.trim(); if (ctx.types.indexOf(t) < 0) { A.bad.push({ i: i.id, k: k, why: 'ไม่รู้จัก "' + t.slice(0, 40) + '"' }); return; } A.cells.push({ i: i.id, k: k, m: R.months[k], fy: fyOf(R.months[k]), tx: t, a: c.a, g: '', why: '' }); });
  });
  items.filter(function (i) { return i.ty === 'auto' && R.raw[i.id] && R.raw[i.au]; }).forEach(function (i) { // แถวที่ V7 ดึงจากแถวอื่น ถูกพิมพ์ตัวเลขทับสูตร
    var L = []; R.raw[i.id].forEach(function (c, k) { var s = R.raw[i.au][k].v; if (typeof c.v === 'number' && !c.f && c.v !== (s || 0)) L.push(k); }); if (L.length) A.calc.push({ i: i.id, ks: L });
  });
  A.end = end; return A;
}
function r6(v) { return Math.round(v * 1e6) / 1e6; }
/** ค่าที่จะบันทึกของช่องหนึ่งตามที่ผู้ใช้เลือก · undefined = ไม่นำเข้า */
function pick(c, G, choice) {
  if (c.tx !== undefined) return { tx: c.tx }; if (!c.g) return { v: r6(c.v) }; var g = G[c.g + '|' + c.i], ch = choice[g.id];
  if (g.t === 'zero') return ch === 'keep' ? { v: 0, why: 'ผู้นำเข้ายืนยันว่าเป็น 0 จริง' } : undefined;
  return ch === 'keep' ? { v: r6(c.v), why: g.note + ' · ใช้ตามไฟล์' } : ch === 'conv' && g.f ? { v: r6(c.v / g.f), why: 'ในไฟล์ ' + c.v + ' หารด้วย ' + g.f + ' ตามที่ผู้นำเข้าเลือก' } : undefined;
}
window.CARBON_XLSX = { read: read, sheets: sheets, extract: extract, plain: plain, analyze: analyze, pick: pick };
})();
