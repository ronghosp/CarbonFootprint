/* ประกอบไฟล์ Excel แบบ V7 ในเครื่องผู้ใช้ จากแม่แบบเปล่า (v7-template.xlsx) กับข้อมูลที่หลังบ้านส่งมา
 * แม่แบบมีแต่โครง หัวตาราง ค่า EF และสูตร ไม่มีตัวเลขของโรงพยาบาล · ไฟล์ที่ได้ไม่ถูกส่งไปที่ใด */
(function () {
'use strict';
function fail(m) { return { code: 'XLSX', msg: m }; }
var enc = new TextEncoder(), dec = new TextDecoder(), OLD = 'เบราว์เซอร์นี้เก่าเกินไป ใช้ Chrome, Edge หรือ Safari รุ่นใหม่';

/* ---------- ไฟล์ zip: ส่วนที่ไม่แก้คัดลอกทั้งก้อน ---------- */
function pipe(bytes, S) { if (typeof S === 'undefined') return Promise.reject(fail(OLD)); var s; try { s = new S('deflate-raw'); } catch (e) { return Promise.reject(fail(OLD)); } return new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
function unzip(buf) {
  var b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.length), e = b.length - 22, L = []; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw fail('โหลดแม่แบบไม่ได้ ลองใหม่อีกครั้ง');
  var n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true);
  for (var i = 0; i < n; i++) { var nl = v.getUint16(p + 28, true), o = v.getUint32(p + 42, true), cs = v.getUint32(p + 20, true), s = o + 30 + v.getUint16(o + 26, true) + v.getUint16(o + 28, true); L.push({ n: dec.decode(b.subarray(p + 46, p + 46 + nl)), m: v.getUint16(p + 10, true), crc: v.getUint32(p + 16, true), us: v.getUint32(p + 24, true), d: b.subarray(s, s + cs) }); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
  return L;
}
var T = null; function crc(b) { if (!T) { T = []; for (var i = 0; i < 256; i++) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[i] = c >>> 0; } } var r = 0xFFFFFFFF; for (var j = 0; j < b.length; j++) r = T[(r ^ b[j]) & 255] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0; }
function text(f) { return f.m === 0 ? Promise.resolve(dec.decode(f.d)) : pipe(f.d, window.DecompressionStream).then(function (b) { return dec.decode(b); }); }
function put(f, s) { var b = enc.encode(s); return pipe(b, window.CompressionStream).then(function (d) { f.m = 8; f.crc = crc(b); f.us = b.length; f.d = d; }); }
function zip(L, at) {
  var day = ((at.y - 1980) << 9 | at.m << 5 | at.d) >>> 0, out = [], dir = [], off = 0, u16 = function (v) { return [v & 255, v >>> 8 & 255]; }, u32 = function (v) { return [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255]; };
  L.forEach(function (f) { var nm = enc.encode(f.n), h = [].concat([20, 0], u16(0x800), u16(f.m), [0, 0], u16(day), u32(f.crc), u32(f.d.length), u32(f.us), u16(nm.length), [0, 0]); out.push(new Uint8Array([80, 75, 3, 4].concat(h)), nm, f.d); dir.push(new Uint8Array([80, 75, 1, 2, 20, 0].concat(h, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], u32(off))), nm); off += 30 + nm.length + f.d.length; });
  var ds = dir.reduce(function (a, x) { return a + x.length; }, 0); return new Blob(out.concat(dir, [new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0].concat(u16(L.length), u16(L.length), u32(ds), u32(off), [0, 0]))]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ---------- เซลล์ ---------- */
function X(s) { return String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function U(s) { return s.replace(/&(lt|gt|quot|apos|amp);/g, function (a, k) { return { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[k]; }); }
function col(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n; }
function name(n) { var s = ''; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; }
var CELL = /<c r="([A-Z]+\d+)"((?: [a-z]+="[^"]*")*)(?:\/>|>(.*?)<\/c>)/g;
function parse(xml, SS) {
  var m = {}; xml.replace(CELL, function (_, a, at, body) {
    var c = { s: (/ s="(\d+)"/.exec(at) || [])[1], v: null }, f = body && /<f>([^<]*)<\/f>/.exec(body), v = body && /<v>([^<]*)<\/v>/.exec(body);
    if (f) c.f = U(f[1]); else if (v && / t="s"/.test(at)) { c.ss = v[1]; c.v = SS[+v[1]]; } else if (v) c.v = Number(v[1]); m[a] = c; return _;
  }); return m;
}
function cellXml(a, c) {
  var h = '<c r="' + a + '"' + (c.s ? ' s="' + c.s + '"' : ''), v = c.f !== undefined ? c.r : c.v;
  if (c.ss !== undefined) return h + ' t="s"><v>' + c.ss + '</v></c>'; if (c.f === undefined && (v === null || v === '')) return h + '/>';
  if (c.f === undefined && typeof v === 'string') return h + ' t="inlineStr"><is><t xml:space="preserve">' + X(v) + '</t></is></c>';
  var f = c.f === undefined ? '' : '<f>' + X(c.f) + '</f>'; if (v && v.err) return h + ' t="e">' + f + '<v>' + v.err + '</v></c>'; if (typeof v === 'string') return h + ' t="str">' + f + '<v>' + X(v) + '</v></c>';
  return h + '>' + f + '<v>' + (v === null ? 0 : v) + '</v></c>';
}

/* ---------- คำนวณสูตรของแม่แบบ: ให้โปรแกรมที่ไม่คำนวณเอง (ดูตัวอย่างบนมือถือ) เห็นตัวเลข และใช้ตรวจว่ายอดตรงกับระบบ ----------
 * รองรับเฉพาะที่ V7 ใช้: + - * / วงเล็บ อ้างเซลล์ SUM AVERAGE IFERROR VLOOKUP(ตรงตัว) ROUNDDOWN */
function Err(e) { this.err = e; }
function calc(book) {
  var stack = {};
  function val(sh, a) {
    var c = book[sh] && book[sh][a]; if (!book[sh]) throw fail('แม่แบบไม่ถูกต้อง ' + sh); if (!c) return null; if (c.f === undefined) return c.v; if (c.r !== undefined) return c.r;
    var k = sh + '!' + a; if (stack[k]) throw fail('แม่แบบมีสูตรวนกัน ' + k); stack[k] = 1;
    try { c.r = num(run(c.f, sh)); } catch (e) { if (!(e instanceof Err)) throw e; c.r = { err: e.err }; } delete stack[k]; return c.r;
  }
  function num(v) { return v === null ? 0 : v; }
  function N(v) { if (v && v.err) throw new Err(v.err); if (v === null) return 0; if (typeof v === 'number') return v; throw new Err('#VALUE!'); }
  function run(s, home) {
    var p = 0, TK = /\s*(?:(\d+(?:\.\d+)?)|((?:'[^']+'|[^\s'()+\-*\/,:!$<>=&"\d][^\s'()+\-*\/,:!$<>=&"]*)!)?(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?(?![A-Z(])|([A-Z]+)(?=\()|(FALSE|TRUE)|([+\-*\/(),]))/y, t; next();
    function next() { TK.lastIndex = p; t = TK.exec(s); if (!t) { if (s.slice(p).trim()) throw fail('อ่านสูตรไม่ได้: ' + s); return; } p = TK.lastIndex; }
    function is(c) { return t && t[7] === c; }
    function eat(c) { if (!is(c)) throw fail('อ่านสูตรไม่ได้: ' + s); next(); }
    function rng(q) { var h = q[2] ? q[2].slice(0, -1).replace(/^'|'$/g, '') : home, A = /([A-Z]+)(\d+)/.exec(q[3].replace(/\$/g, '')), B = q[4] ? /([A-Z]+)(\d+)/.exec(q[4].replace(/\$/g, '')) : A, R = []; for (var r = +A[2]; r <= +B[2]; r++) { var w = []; for (var c = col(A[1]); c <= col(B[1]); c++) w.push(val(h, name(c) + r)); R.push(w); } return R; }
    function flat(a) { var o = []; a.forEach(function (x) { if (Array.isArray(x)) x.forEach(function (r) { r.forEach(function (v) { if (v && v.err) throw new Err(v.err); if (typeof v === 'number') o.push(v); }); }); else o.push(N(x)); }); return o; }
    function expr() { var a = term(); while (is('+') || is('-')) { var o = t[7]; next(); var b = term(); a = both(a, b, function (x, y) { return o === '+' ? x + y : x - y; }); } return a; }
    function term() { var a = un(); while (is('*') || is('/')) { var o = t[7]; next(); var b = un(); a = both(a, b, function (x, y) { if (o === '*') return x * y; if (y === 0) throw new Err('#DIV/0!'); return x / y; }); } return a; }
    function both(a, b, f) { try { return f(N(one(a)), N(one(b))); } catch (e) { if (e instanceof Err) return { err: e.err }; throw e; } } // ความผิดพลาดเดินต่อเป็นค่า ให้ IFERROR รับได้
    function one(v) { return Array.isArray(v) ? v[0][0] : v; }
    function un() { if (is('-')) { next(); return both(0, un(), function (x, y) { return x - y; }); } if (is('+')) { next(); return un(); } return atom(); }
    function atom() {
      var q = t; if (!q) throw fail('อ่านสูตรไม่ได้: ' + s); if (q[1]) { next(); return Number(q[1]); } if (q[6]) { next(); return q[6] === 'TRUE' ? 1 : 0; } if (q[3]) { next(); return rng(q); } if (is('(')) { next(); var v = expr(); eat(')'); return v; }
      if (!q[5]) throw fail('อ่านสูตรไม่ได้: ' + s); next(); eat('('); var A = []; if (!is(')')) { A.push(expr()); while (is(',')) { next(); A.push(expr()); } } eat(')');
      try { return fn(q[5], A); } catch (e) { if (e instanceof Err) return { err: e.err }; throw e; }
    }
    function fn(f, A) {
      var L; if (f === 'SUM') return flat(A).reduce(function (a, b) { return a + b; }, 0); if (f === 'AVERAGE') { L = flat(A); if (!L.length) throw new Err('#DIV/0!'); return L.reduce(function (a, b) { return a + b; }, 0) / L.length; }
      if (f === 'IFERROR') { L = one(A[0]); return L && L.err ? one(A[1]) : L; } if (f === 'ROUNDDOWN') { var d = Math.pow(10, N(one(A[1]))), x = N(one(A[0])) * d; return (x < 0 ? Math.ceil(x) : Math.floor(x)) / d; }
      if (f === 'VLOOKUP') { var k = one(A[0]); if (k && k.err) throw new Err(k.err); if (k === null || k === '') throw new Err('#N/A'); L = A[1].filter(function (r) { return typeof r[0] === typeof k && String(r[0]).toLowerCase() === String(k).toLowerCase(); })[0]; if (!L) throw new Err('#N/A'); return L[N(one(A[2])) - 1]; }
      throw fail('แม่แบบมีสูตรที่ไม่รู้จัก ' + f);
    }
    var r = one(expr()); if (t) throw fail('อ่านสูตรไม่ได้: ' + s); if (r && r.err) throw new Err(r.err); return r;
  }
  Object.keys(book).forEach(function (sh) { Object.keys(book[sh]).forEach(function (a) { if (book[sh][a].f !== undefined) val(sh, a); }); }); return val;
}

/* ---------- เลื่อนปี ---------- */
var BASE = 2567;
function shiftText(s, k) { if (!k) return s; return s.replace(/\s*ครั้งที่ \d\/25\d\d/, '').replace(/ปีฐาน (?=25\d\d)/g, 'ปี ').replace(/ปีฐาน/g, 'ปีแรกในไฟล์').replace(/(25)(6[789])(?!\d)/g, function (_, a, b) { return String(+(a + b) + k); }).replace(/(พ\.ค\.|รวม ?)(6[789])(?!\d)/g, function (_, a, b) { return a + (+b + k); }); }
/** หัวเดือนของ V7 เป็นวันที่ 1 ของเดือน เก็บปีเป็น 1967 (แทน 2567) หรือ 2567 */
function shiftDate(n, k) { var d = new Date(Date.UTC(1899, 11, 30) + n * 864e5); return Math.round((Date.UTC(d.getUTCFullYear() + k, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(1899, 11, 30)) / 864e5); }

/* ---------- ชีตสรุปที่เพิ่ม ---------- */
var STY = { t: 0, title: 1, head: 2, int: 3, num: 4, b: 5, bint: 6, wait: 7, grey: 8, miss: 9, note: 10 }, NSTY = 11;
function sheetXml(base, rows, o) {
  var M = [], R = rows.map(function (r, i) {
    var n = i + 1, h = r && r.h, cs = (r && r.c || []).map(function (c, j) { if (c === null || c === undefined) return ''; var st = base + STY[c[1] || 't'], a = name(j + 1) + n; if (r.span && !j) M.push(a + ':' + name(r.span) + n); return typeof c[0] === 'object' && c[0] ? cellXml(a, { s: String(st), f: c[0].f, r: c[0].r }) : cellXml(a, { s: String(st), v: c[0] === undefined ? null : c[0] }); }).join('');
    return '<row r="' + n + '"' + (h ? ' ht="' + h + '" customHeight="1"' : '') + '>' + cs + '</row>';
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><tabColor rgb="FF166534"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView ' + (o.first ? 'tabSelected="1" ' : '') + 'showGridLines="0" workbookViewId="0">' + (o.fr ? '<pane ' + (o.fc ? 'xSplit="' + o.fc + '" ' : '') + 'ySplit="' + o.fr + '" topLeftCell="' + name((o.fc || 0) + 1) + (o.fr + 1) + '" activePane="' + (o.fc ? 'bottomRight' : 'bottomLeft') + '" state="frozen"/>' : '') + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="21"/><cols>' + o.w.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' + R + '</sheetData>' + (M.length ? '<mergeCells count="' + M.length + '">' + M.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>' : '') + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>';
}
var SUM = 'ภาพรวมการปล่อย GHGs (เต็มปี)', STN = { NOT_RECORDED: 'ยังไม่บันทึก', RECORDED: 'ยังไม่ส่งตรวจ', NO_ACTIVITY: 'ไม่มีกิจกรรม', PENDING_REVIEW: 'รอตรวจสอบ', VERIFIED: 'ตรวจแล้ว' };
var TAB = { '1': 'Scope 1', '2': 'Scope 2', '3': 'Scope 3', Reduction: 'กิจกรรมลดโลกร้อน', Removal: 'การดูดกลับ' };

/**
 * tpl = ไบต์ของแม่แบบ · d = คำตอบ exportData · items = รายการของระบบ (รหัส ชื่อ ชีต ช่วงเซลล์) · H = { mShort, dt, ver, fnm }
 * คืน { blob, name, n: จำนวนค่าในชีต V7, wait: ค่าที่ยังไม่ผ่านการตรวจ }
 */
function build(tpl, d, items, H) {
  var F = unzip(tpl), at = {}, k = d.y0 - BASE, now = d.now; F.forEach(function (f) { at[f.n] = f; }); var need = ['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml', 'xl/styles.xml'], P = {};
  return Promise.all(need.map(function (n) { return text(at[n]).then(function (s) { P[n] = s; }); })).then(function () {
    var rel = {}, path = {}; P[need[1]].replace(/<Relationship ([^>]*)\/>/g, function (_, a) { rel[/Id="([^"]+)"/.exec(a)[1]] = /Target="([^"]+)"/.exec(a)[1]; }); P[need[0]].replace(/<sheet ([^>]*)\/>/g, function (_, a) { path[U(/ ?name="([^"]+)"/.exec(a)[1])] = 'xl/' + rel[/r:id="([^"]+)"/.exec(a)[1]]; });
    P.path = path; return Promise.all(Object.keys(path).map(function (n) { return text(at[path[n]]).then(function (s) { P[n] = s; }); }));
  }).then(function () {
    var path = P.path, ss = P[need[2]].split('<si>'), SS = ss.slice(1).map(function (x) { return U((x.match(/<t(?: [^>]*)?>([^<]*)<\/t>/g) || []).map(function (t) { return t.replace(/<[^>]+>/g, ''); }).join('')); });
    var nsty = Number(/<cellXfs count="(\d+)"/.exec(P[need[3]])[1]) - NSTY, NEW = ['สรุปปีงบ', 'สถานะรายเดือน', 'ยังไม่ผ่านการตรวจ', 'น้ำมันรายคัน'], book = {}, V7 = Object.keys(path).filter(function (n) { return NEW.indexOf(n) < 0; });
    if (V7.length !== 26 || Object.keys(path).length !== 30) throw fail('แม่แบบไม่ถูกต้อง โหลดหน้าใหม่แล้วลองอีกครั้ง'); V7.forEach(function (n) { book[n] = parse(P[n], SS); });
    // หัวเดือนและปี
    V7.forEach(function (n) { Object.keys(book[n]).forEach(function (a) { var c = book[n][a]; if (!k || c.f !== undefined || typeof c.v !== 'number') return; if (c.v > 24000 && c.v < 27400 || c.v > 243000 && c.v < 245000) c.v = shiftDate(c.v, k); else if (n.indexOf('ภาพรวม') === 0 && c.v >= BASE && c.v <= BASE + 2) c.v += k; }); });
    // ค่ารายเดือน
    var it = {}, na = {}, col0 = {}, cnt = 0, wait = [], pos = {}, rec = {}; d.naKeys.forEach(function (x) { na[x] = 1; }); d.months.forEach(function (m, j) { pos[m] = j; }); items.forEach(function (i) { it[i.id] = i; });
    var fyOf = function (m) { return +m.slice(0, 4) + 543 + (+m.slice(5) >= 10 ? 1 : 0); }, cellOf = function (i, m) { var g = /^([A-Z]+)(\d+):/.exec(i.cell); return name(col(g[1]) + pos[m]) + g[2]; };
    d.recs.forEach(function (r) {
      var i = it[r.i]; rec[r.m + '|' + r.i] = r; if (!i || i.ty === 'auto') return; var a = cellOf(i, r.m), c = book[i.sh] && book[i.sh][a]; if (!c || c.f !== undefined || c.v !== null) throw fail('แม่แบบไม่ตรงกับรายการ ' + i.nm); if (na[fyOf(r.m) + '|' + r.i]) return;
      c.v = r.na ? (/COD/.test(r.i) || i.ty === 'list' ? null : 0) : i.ty === 'list' ? r.tx || null : r.v; if (c.v !== null) cnt++; if (r.st !== 'VERIFIED') wait.push({ r: r, i: i, a: a }); // COD ที่ไม่มีการตรวจวัด: เว้นว่าง ไม่ให้ 0 ดึงค่าเฉลี่ยลง
    });
    [['รอยเท้าคาร์บอนของ รพ. (เต็มปี)', d.full.y], ['รอยเท้าคาร์บอนของ รพ. (5 เดือน)', d.full.five]].forEach(function (x) { if (!x[1]) { var u = book[x[0]].U6; delete u.f; u.v = 'ข้อมูลยังไม่ครบ'; } }); // ปีที่ยังไม่ครบทำให้ดูเหมือนลดได้มาก
    var val = calc(book), get = function (a) { var v = val(SUM, a); return typeof v === 'number' ? v : NaN; }, cal = ['C', 'D', 'E'].map(function (c) { return [21, 22, 23].map(function (r) { return get(c + r); }); });
    cal.forEach(function (y, j) { y.forEach(function (v, s) { var w = d.cal[j][s]; if (!(Math.abs(v - w) <= Math.max(0.01, Math.abs(w) * 1e-9))) throw fail('ยอดในไฟล์ไม่ตรงกับระบบ (ปี ' + (d.y0 + j) + ' Scope ' + (s + 1) + ') จึงยังไม่บันทึกไฟล์ แจ้งผู้ดูแลระบบ'); }); });
    var out = [], q = function (f, s) { out.push(put(f, s)); };
    V7.forEach(function (n) { q(at[path[n]], P[n].replace(CELL, function (_, a) { return cellXml(a, book[n][a]); })); });
    if (k) q(at[need[2]], P[need[2]].replace(/(<t(?: [^>]*)?>)([^<]*)(<\/t>)/g, function (_, a, t, b) { return a + shiftText(t, k) + b; }));
    if (k) F.filter(function (f) { return /^xl\/charts\/chart\d+\.xml$/.test(f.n); }).forEach(function (f) { out.push(text(f).then(function (x) { return put(f, x.replace(/(<a:t>)([^<]*)/g, function (_, h, t) { return h + shiftText(t, k); })); })); }); // ชื่อกราฟมีปีอยู่ด้วย
    var S = extra(d, items, H, rec, na, wait, cal, k); NEW.forEach(function (n, j) { q(at[path[n]], sheetXml(nsty, S[j].rows, S[j])); });
    return Promise.all(out).then(function () { return { blob: zip(F, { y: +now.slice(0, 4), m: +now.slice(5, 7), d: +now.slice(8, 10) }), name: 'CarbonFootprint-ปีงบ' + d.fy + '-' + now.slice(0, 10).replace(/-/g, '') + '.xlsx', n: cnt, wait: wait.length }; });
  });
}
function extra(d, items, H, rec, na, wait, cal, k) {
  var Ms = []; for (var j = 0; j < 12; j++) { var y = d.fy - 544 + (j > 2 ? 1 : 0), m = (9 + j) % 12 + 1; Ms.push(y + '-' + ('0' + m).slice(-2)); }
  var C = d.calc, T = C.total, hd = function (a) { return { c: a.map(function (x) { return [x, 'head']; }), h: 24 }; }, note = function (s, n, h) { return { c: [[s, 'note']], span: n, h: h || 21 }; }, gap = { c: [] }, r2 = function (v) { return v === null || v === undefined ? null : Math.round(v * 100) / 100; };
  var has = function (c, sc) { return items.some(function (i) { return (sc ? i.sc === sc : /^[123]$/.test(i.sc)) && c.lines[i.id] && c.lines[i.id].v !== null; }); };
  var line = function (l, sc, f, st) { return { c: [[l, st === 'bint' ? 'b' : 't']].concat(C.months.map(function (c) { return [c && has(c, sc) ? r2(f(c)) : null, st || 'int']; }), [[has(T, sc) ? r2(f(T)) : null, 'bint']]) }; };
  var who = function (id) { return d.names[id] || ''; }, wy = [0, 0, 0], ny = [0, 0, 0]; d.recs.forEach(function (r) { ny[+r.m.slice(0, 4) + 543 - d.y0]++; }); wait.forEach(function (w) { wy[+w.r.m.slice(0, 4) + 543 - d.y0]++; });
  var A = [{ c: [['Carbon Footprint โรงพยาบาลร้องกวาง ปีงบประมาณ ' + d.fy, 'title']], h: 30 }, note('บันทึกจากระบบเมื่อ ' + H.dt(d.now) + ' โดย ' + d.who + ' · เว็บ ' + H.ver + ' หลังบ้าน ' + H.back + ' · ค่า EF ชุด ' + d.efSet, 14),
    note(!C.n ? 'ปีงบนี้ยังไม่มีเดือนที่คำนวณได้' : T.complete ? 'ข้อมูลครบทุกกิจกรรม ' + C.n + ' เดือน' : 'ข้อมูลยังไม่ครบ ' + T.missing + ' กิจกรรม ยอดนี้เป็นยอดเท่าที่บันทึกแล้ว ยังใช้สรุปว่าเพิ่มหรือลดไม่ได้', 14), gap,
    { c: [['1. ยอดที่ระบบนับ (kgCO2e) ตรงกับหน้า "ผลคำนวณ" ณ เวลาที่บันทึก', 'title']], h: 28 }, hd(['รายการ'].concat(Ms.map(H.mShort), ['ทั้งปีงบ'])),
    line('Scope 1', '1', function (c) { return c.scope['1']; }), line('Scope 2', '2', function (c) { return c.scope['2']; }), line('Scope 3', '3', function (c) { return c.scope['3']; }), line('รวม', '', function (c) { return c.emission; }, 'bint'),
    { c: [['กิจกรรมที่ขาดข้อมูล']].concat(C.months.map(function (c) { return [c ? c.missing : null, 'int']; }), [[C.n ? T.missing : null, 'bint']]) }, line('ลดได้จากกิจกรรม', 'Reduction', function (c) { return c.reduction; }), line('ต้นไม้ดูดกลับ (ต่อปี)', 'Removal', function (c) { return c.removal; }),
    note('น้ำเสียคิดจาก COD เฉลี่ยของทั้งช่วง ผลรวม 12 เดือนจึงอาจต่างจากช่องทั้งปีงบ · เดือนที่ยังไม่ถึงรอบเว้นว่าง · ค่าย้อนหลังที่ยังไม่ตรวจไม่นับในตารางนี้', 14), gap,
    { c: [['2. ยอดในชีตแบบ V7 (kgCO2e ปีปฏิทิน) รวมค่าที่ยังไม่ผ่านการตรวจด้วย', 'title']], h: 28 }, hd(['ปี', 'Scope 1', 'Scope 2', 'Scope 3', 'รวม', 'ค่าที่ยังไม่ตรวจ'])
  ].concat([0, 1, 2].map(function (j) { var c = 'CDE'[j], f = function (r, v) { return [{ f: "'" + SUM + "'!" + c + r, r: v }, 'int']; }; if (!ny[j]) return { c: [[String(d.y0 + j)], ['ยังไม่มีข้อมูล', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey'], ['', 'grey']] }; return { c: [[String(d.y0 + j)], f(21, cal[j][0]), f(22, cal[j][1]), f(23, cal[j][2]), f(24, cal[j][0] + cal[j][1] + cal[j][2]), [wy[j], 'int']] }; }), [gap, { c: [['หมายเหตุ', 'title']], h: 28 }],
    ['ช่องกรอกที่ว่างในชีต V7 คือยังไม่บันทึก ช่องที่เป็นสูตรจะแสดง 0 เมื่อช่องกรอกยังว่าง', 'ชีต V7 มี 36 เดือน ไฟล์นี้เลื่อนให้เป็น ม.ค. ' + d.y0 + ' ถึง ธ.ค. ' + (d.y0 + 2) + ' เพื่อให้ครอบปีงบ ' + d.fy,
      'ร้อยละที่ลดลงในชีต "รอยเท้าคาร์บอนของ รพ." เทียบปีแรกกับปีที่สามในไฟล์ แสดงเมื่อข้อมูลครบทั้งสองปีเท่านั้น' + (k ? ' และในไฟล์นี้ปีแรกไม่ใช่ปีฐาน 2567' : ''), 'ยอดลดได้และต้นไม้ดูดกลับในชีต V7 คิดตามสูตร V7 เดิม จึงอาจต่างจากข้อ 1 ให้ใช้ยอดในข้อ 1', 'ถ้านำไฟล์นี้กลับเข้าระบบ ช่องที่เป็น 0 หรือ "ไม่มีกิจกรรม" ต้องยืนยันใหม่ และน้ำมันจะเข้าเป็นยอดรวม ไม่แยกคัน', 'ชีต "ยังไม่ผ่านการตรวจ" บอกทุกค่าที่ยังไม่ตรวจ พร้อมช่องในชีต V7',
      'แก้สูตรที่ผิดในแม่แบบเดิม: ค่าเฉลี่ย COD บ่อตื้นของปีที่สาม (ขอบเขตที่ 1 ช่อง AP33), Telemedicine ในชีต 5 เดือน และปี 2569 ในชีต Solar cell 2 · ค่าเฉลี่ยของช่วงที่ว่างทั้งหมดแสดง 0 แทนข้อผิดพลาด · ไม่มีรูปประกอบ'].map(function (s, i) { return note((i + 1) + '. ' + s, 14, i === 6 ? 44 : 22); }));
  var L = items.filter(function (i) { return i.ty !== 'auto'; }), stOf = function (i, m, j) { var r = rec[m + '|' + i.id]; if (na[d.fy + '|' + i.id]) return ['ไม่เกี่ยวข้อง', 'grey']; if (!r) return !i.ac ? ['ปิดใช้', 'grey'] : d.open[j] ? ['ยังไม่บันทึก', 'miss'] : ['', 'grey']; return [(r.na && r.st !== 'NO_ACTIVITY' ? 'ไม่มีกิจกรรม ' : '') + (STN[r.st] || r.st), r.st === 'VERIFIED' ? 'grey' : 'wait']; };
  var B = [{ c: [['สถานะข้อมูลรายเดือน ปีงบ ' + d.fy, 'title']], h: 30 }, hd(['หมวด', 'รายการ', 'หน่วย'].concat(Ms.map(H.mShort)))].concat(L.map(function (i) { return { c: [[TAB[i.sc]], [i.lb || i.nm], [i.un]].concat(Ms.map(function (m, j) { return stOf(i, m, j); })) }; }));
  var W = wait.slice().sort(function (a, b) { return a.r.m < b.r.m ? -1 : a.r.m > b.r.m ? 1 : 0; }), D = [{ c: [['ค่าที่ยังไม่ผ่านการตรวจ ' + W.length + ' ค่า (ทุกเดือนในไฟล์)', 'title']], h: 30 }, hd(['เดือน', 'หมวด', 'รายการ', 'ค่า', 'หน่วย', 'สถานะ', 'ผู้บันทึก', 'เมื่อ', 'หมายเหตุ', 'ชีต V7', 'ช่อง'])].concat(W.length ? W.map(function (w) { var r = w.r; return { c: [[H.mShort(r.m)], [TAB[w.i.sc]], [w.i.lb || w.i.nm], [r.na ? 'ไม่มีกิจกรรม' : r.tx || r.v, 'num'], [w.i.un], [STN[r.st] || r.st, 'wait'], [who(r.by)], [H.dt(r.at)], [r.rm], [w.i.sh], [w.a]] }; }) : [{ c: [['ไม่มี ทุกค่าผ่านการตรวจแล้ว']] }]);
  var fb = {}; d.fuel.forEach(function (f) { fb[f.m + '|' + f.c] = f; }); var used = {}; d.fuel.forEach(function (f) { used[f.c] = 1; });
  var cars = d.cars.filter(function (c) { return used[c.id] || (c.s <= Ms[11] && (!c.e || c.e >= Ms[0])); }), G = [{ c: [['น้ำมันรายคัน ปีงบ ' + d.fy, 'title']], h: 30 }, hd(['รถ / เครื่อง', 'ทะเบียน', 'เชื้อเพลิง', 'หน่วย'].concat(Ms.map(H.mShort), ['รวม']))]; if (!cars.length) G.push({ c: [['ยังไม่มีรถหรือเครื่องในระบบ']] });
  var groups = {}; cars.forEach(function (c) { (groups[c.f] = groups[c.f] || []).push(c); }); // แยกชนิดเชื้อเพลิง แต่ละชนิดมียอดรวม
  Object.keys(groups).sort().forEach(function (f) {
    var from = G.length + 1, un = itemUnit(items, f), fn = H.fnm[f] || f, tot = Ms.map(function () { return 0; });
    groups[f].forEach(function (c) { var n = G.length + 1, sum = 0, cs = Ms.map(function (m, j) { var x = fb[m + '|' + c.id]; if (!x) return [null, 'num']; if (x.nu) return ['ไม่ได้ใช้', 'grey']; sum += x.v || 0; tot[j] += x.v || 0; return [x.v, 'num']; }); G.push({ c: [[c.nm], [c.pl], [fn], [un]].concat(cs, [[{ f: 'SUM(E' + n + ':P' + n + ')', r: sum }, 'bint']]) }); });
    var to = G.length; G.push({ c: [['รวม ' + fn, 'b'], ['', 'b'], ['', 'b'], [un, 'b']].concat(tot.concat([tot.reduce(function (p, q) { return p + q; }, 0)]).map(function (v, j) { var l = name(5 + j); return [{ f: 'SUM(' + l + from + ':' + l + to + ')', r: v }, 'bint']; })) });
  });
  G.push(gap, note('ช่องว่าง = ยังไม่กรอก · ยอดรวมนี้เป็นยอดเท่าที่กรอกแยกคัน เดือนที่ยังกรอกไม่ครบทุกคันจะยังไม่ขึ้นใน Scope 1', 17));
  return [{ rows: A, w: [30].concat(Ms.map(function () { return 15; }), [16]), first: true }, { rows: B, w: [18, 62, 12].concat(Ms.map(function () { return 13; })), fr: 2, fc: 2 }, { rows: D, w: [11, 18, 62, 14, 12, 14, 20, 18, 34, 26, 9], fr: 2 }, { rows: G, w: [28, 14, 20, 9].concat(Ms.map(function () { return 11; }), [13]), fr: 2, fc: 2 }];
}
function itemUnit(items, id) { var i = items.filter(function (x) { return x.id === id; })[0]; return i ? i.un : ''; }
window.CARBON_OUT = { build: build, _t: { unzip: unzip, text: text, parse: parse, calc: calc, shiftText: shiftText } };
})();
