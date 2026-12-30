/**
 * Code.gs — ระบบจัดการ Carbon Footprint รพ.ร้องกวาง (หลังบ้าน)
 * ติดตั้งแบบผูกกับ Google Sheet (Extensions → Apps Script) แล้วรัน setup() 1 ครั้ง
 * ไม่มีอีเมล รหัสชีต หรือค่าลับในไฟล์นี้: ค่าลับสร้างเองและเก็บใน Script Properties
 * ทุกคำสั่งตรวจ token และบทบาทจากชีต Users ใหม่ทุกครั้ง ไม่เชื่อบทบาทที่หน้าเว็บส่งมา
 */
var VER = '0.4.0';
var TZ = 'Asia/Bangkok';

/* ---------- โครงตาราง ---------- */
var REC_HEAD_ = ['RecordID', 'FiscalYear', 'CalendarYear', 'Month', 'ItemID', 'Value', 'ValueText', 'Unit', 'Status', 'NoActivity', 'NoActivityBy', 'NoActivityAt',
  'RecordedBy', 'RecordedAt', 'UpdatedBy', 'UpdatedAt', 'SubmittedBy', 'SubmittedAt', 'VerifiedBy', 'VerifiedAt', 'UnlockedBy', 'UnlockReason', 'Remark', 'SourceType', 'SourceRef', 'Revision'];
var HEADS_ = {
  Users: ['UserID', 'Email', 'Name', 'Role', 'Status', 'SessionVersion', 'CreatedAt', 'CreatedBy', 'LastLogin'],
  Devices: ['DeviceHash', 'UserID', 'UserVersion', 'PinHash', 'PinSalt', 'Fails', 'State', 'CreatedAt', 'ExpiresAt', 'LastUsed'],
  ActivityMaster: MASTER_HEAD_,
  ItemYearStatus: ['Key', 'FiscalYear', 'ItemID', 'State', 'Reason', 'ProposedBy', 'ProposedAt', 'DecidedBy', 'DecidedAt', 'DecisionNote'],
  MonthlyRecords: REC_HEAD_,
  Vehicles: ['VehicleID', 'Kind', 'Name', 'Plate', 'FuelItem', 'StartMonth', 'EndMonth', 'PhotoRev', 'SortOrder', 'CreatedBy', 'CreatedAt', 'UpdatedBy', 'UpdatedAt', 'Revision'],
  VehiclePhotos: ['VehicleID', 'PhotoRev', 'Jpeg', 'UpdatedBy', 'UpdatedAt'],
  FuelRecords: ['FuelID', 'FiscalYear', 'Month', 'VehicleID', 'FuelItem', 'Value', 'Unit', 'NoUse', 'Remark', 'Flag', 'RecordedBy', 'RecordedAt', 'UpdatedBy', 'UpdatedAt', 'Revision'],
  EmissionFactors: EF_HEAD_,
  FiscalYears: ['FiscalYear', 'StartDate', 'EndDate', 'EFSet', 'Status', 'CreatedAt'],
  AuditLogs: ['LogID', 'At', 'UserID', 'Role', 'Action', 'FiscalYear', 'Month', 'ItemID', 'VehicleID', 'OldValue', 'NewValue', 'OldStatus', 'NewStatus', 'Reason', 'RequestID'],
  NotificationLogs: ['Key', 'SentAt', 'Kind', 'Month', 'UserID', 'MissingCount', 'Result', 'Error'],
  ImportLogs: ['ImportID', 'SourceName', 'FileHash', 'MappingVersion', 'ImportedBy', 'ImportedAt', 'RowsRead', 'Imported', 'Flagged', 'Skipped', 'Status'],
  HistoricalRaw: ['Key', 'ImportID', 'SourceSheet', 'SourceCell', 'ItemID', 'Month', 'OriginalValue', 'ProposedValue', 'Reason', 'ConfirmedBy', 'ConfirmedAt'],
  ExportMap: ['Key', 'TemplateVersion', 'ItemID', 'Month', 'Sheet', 'Cell'],
  Settings: ['Key', 'Value', 'Type', 'Description', 'UpdatedBy', 'UpdatedAt']
};
/** คอลัมน์ตัวเลข: คอลัมน์อื่นตั้งเป็นข้อความทั้งหมด กัน Google Sheets แปลง "2026-12" เป็นวันที่ */
var NUM_COLS_ = { FiscalYear: 1, CalendarYear: 1, Value: 1, Revision: 1, PhotoRev: 1, SessionVersion: 1, UserVersion: 1, Fails: 1, SortOrder: 1, MissingCount: 1, RowsRead: 1, Imported: 1, Flagged: 1, Skipped: 1 };
var TEXT_VALUE_SHEETS_ = { Settings: 1 };

var ST = { NONE: 'NOT_RECORDED', REC: 'RECORDED', NA: 'NO_ACTIVITY', PEND: 'PENDING_REVIEW', OK: 'VERIFIED' };
var FIRST_FY = 2570; // ปีงบแรกที่กรอกผ่านระบบ ก่อนหน้านี้เป็นข้อมูลย้อนหลัง
var OLD_FY = 2567; // ปีงบย้อนหลังเก่าสุดที่ V7 มีข้อมูล
var HIST = 'HISTORICAL_IMPORT';
var FUEL = 'FUEL_TAB'; // ยอดรวมที่มาจากแท็บน้ำมัน
/** รายการเชื้อเพลิงของ V7 ที่กรอกแยกคัน/เครื่องในแท็บน้ำมัน */
var FUEL_ITEMS_ = { 'S1-DIESEL-MB': 'VEHICLE', 'S1-BENZ-MB': 'VEHICLE', 'S1-CNG': 'VEHICLE', 'S1-DIESEL-ST': 'MACHINE', 'S1-BENZ-ST': 'MACHINE' };

var SETTINGS_ = [
  ['DUE_DAY', '10', 'int', 'วันที่ครบกำหนดบันทึกข้อมูลของเดือนก่อน (1–28)', 1, 28],
  ['SESSION_IDLE_MIN', '30', 'int', 'ออกจากระบบเมื่อไม่ใช้งานกี่นาที (5–60)', 5, 60],
  ['ALLOW_CURRENT_MONTH', 'FALSE', 'bool', 'ให้บันทึกเดือนที่ยังไม่สิ้นสุดได้'],
  ['ODD_HIGH', '2', 'num', 'เตือนเมื่อค่ามากกว่าค่ากลางของเดือนก่อน ๆ กี่เท่า', 1.1, 100],
  ['ODD_LOW', '0.45', 'num', 'เตือนเมื่อค่าน้อยกว่าค่ากลางของเดือนก่อน ๆ กี่เท่า', 0, 0.95],
  ['OTP_DAILY_MAX', '60', 'int', 'จำนวนรหัสที่ส่งได้ทั้งระบบต่อวัน (5–90)', 5, 90]
];

/* ---------- เครื่องมือพื้นฐาน ---------- */
function E_(code, msg, extra) { var e = new Error(msg); e.code = code; e.extra = extra; return e; }
function iso_(ms) { return Utilities.formatDate(new Date(ms), TZ, "yyyy-MM-dd'T'HH:mm:ss") + '+07:00'; }
function nowIso_() { return iso_(Date.now()); }
function thisMonth_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM'); }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function ss_() { return SpreadsheetApp.getActive(); }
function sheet_(n) { var s = ss_().getSheetByName(n); if (!s) throw E_('SETUP', 'ฐานข้อมูลยังไม่พร้อม ให้ผู้ดูแลรัน setup() ก่อน'); return s; }
function truthy_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function props_() { return PropertiesService.getScriptProperties(); }
function cache_() { return CacheService.getScriptCache(); }
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function hmac_(s) {
  var k = props_().getProperty('PEPPER'); if (!k) throw E_('SETUP', 'ฐานข้อมูลยังไม่พร้อม ให้ผู้ดูแลรัน setup() ก่อน');
  return hex_(Utilities.computeHmacSha256Signature(String(s), k, Utilities.Charset.UTF_8));
}
/** ข้อความที่ผู้ใช้พิมพ์: ตัดอักขระควบคุม จำกัดความยาว และกันไม่ให้กลายเป็นสูตรในชีต */
function text_(v, max) {
  return String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 300);
}
function cellOut_(v) { return typeof v === 'string' && /^[=+\-@']/.test(v) ? "'" + v : v; }

function withLock_(fn) {
  var l = LockService.getScriptLock();
  try { l.waitLock(20000); } catch (e) { throw E_('BUSY', 'มีคนกำลังบันทึกอยู่ ลองใหม่อีกครั้ง'); }
  try { SpreadsheetApp.flush(); recheck_(); var r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}
/** ผู้ใช้ของคำขอนี้ · ตรวจซ้ำหลังได้คิว เพราะระหว่างรอ Admin อาจปิดบัญชีหรือเปลี่ยนบทบาทไปแล้ว */
var REQ_ = null;
function recheck_() {
  if (!REQ_) return; var u = userBy_('UserID', REQ_.id);
  if (!u || String(u.Status) !== 'ACTIVE' || (Number(u.SessionVersion) || 0) !== REQ_.v || REQ_.roles.indexOf(String(u.Role)) < 0) throw E_('AUTH', 'สิทธิ์ของคุณเปลี่ยนไป กรุณาเข้าสู่ระบบใหม่');
}
function openYear_(fy) { if (!read_('FiscalYears').some(function (y) { return Number(y.FiscalYear) === Number(fy) && /^(OPEN|HISTORICAL)$/.test(String(y.Status)); })) throw E_('LOCKED', 'ปีงบประมาณ ' + fy + ' ปิดแล้วหรือยังไม่เปิด'); }

/** อ่านทั้งชีตครั้งเดียวเป็นอ็อบเจกต์ตามหัวคอลัมน์ (_r = เลขแถวจริง) */
function read_(name) {
  var s = sheet_(name), n = s.getLastRow(), H = HEADS_[name];
  var head = s.getRange(1, 1, 1, H.length).getValues()[0].map(String);
  if (head.join('|') !== H.join('|')) throw E_('SETUP', 'หัวตาราง ' + name + ' ไม่ตรงกับที่ระบบใช้ ให้ผู้ดูแลตรวจ');
  if (n < 2) return [];
  return s.getRange(2, 1, n - 1, H.length).getValues().map(function (v, i) {
    var o = { _r: i + 2 }; H.forEach(function (h, j) { o[h] = v[j]; }); return o;
  }).filter(function (o) { return String(o[H[0]]) !== ''; });
}
function row_(name, o) { return HEADS_[name].map(function (h) { var v = o[h]; return v === undefined || v === null ? '' : cellOut_(v); }); }
function fmtRow_(name) { return HEADS_[name].map(function (h) { return NUM_COLS_[h] && !TEXT_VALUE_SHEETS_[name] ? 'General' : '@'; }); }
/** เขียนต่อท้ายหลายแถวพร้อมกัน ตั้งรูปแบบเซลล์ก่อนเขียนเสมอ */
function append_(name, objs) {
  if (!objs.length) return;
  var s = sheet_(name), r = s.getLastRow() + 1, w = HEADS_[name].length, need = r + objs.length - 1 - s.getMaxRows();
  if (need > 0) s.insertRowsAfter(s.getMaxRows(), need + 200);
  var g = s.getRange(r, 1, objs.length, w), f = fmtRow_(name);
  g.setNumberFormats(objs.map(function () { return f; })); g.setValues(objs.map(function (o) { return row_(name, o); }));
  objs.forEach(function (o, i) { o._r = r + i; });
}
/** แก้หลายแถว: แถวที่ติดกันเขียนครั้งเดียว */
function updates_(name, objs) {
  var s = sheet_(name), w = HEADS_[name].length; objs = objs.slice().sort(function (a, b) { return a._r - b._r; });
  for (var i = 0; i < objs.length;) { var j = i + 1; while (j < objs.length && objs[j]._r === objs[j - 1]._r + 1) j++; s.getRange(objs[i]._r, 1, j - i, w).setValues(objs.slice(i, j).map(function (o) { return row_(name, o); })); i = j; }
}

/* ---------- ปีงบประมาณ ---------- */
function isMonth_(m) { return /^20\d\d-(0[1-9]|1[0-2])$/.test(String(m)); }
function fyOf_(m) { var y = +m.slice(0, 4), k = +m.slice(5, 7); return y + 543 + (k >= 10 ? 1 : 0); }
function fyMonths_(fy) {
  var out = [], y = fy - 544; // ปีงบ 2570 เริ่ม 2026-10
  for (var k = 0; k < 12; k++) { var m = (9 + k) % 12 + 1; out.push((k < 3 ? y : y + 1) + '-' + ('0' + m).slice(-2)); }
  return out;
}
function fyRow_(fy) { return { FiscalYear: fy, StartDate: (fy - 544) + '-10-01', EndDate: (fy - 543) + '-09-30', EFSet: 'V7', Status: fy < FIRST_FY ? 'HISTORICAL' : 'OPEN', CreatedAt: nowIso_() }; }
/** เพิ่มปีงบใหม่เองเมื่อถึง 1 ต.ค. */
function ensureYears_(rows) {
  var cur = Math.max(fyOf_(thisMonth_()), FIRST_FY), have = {}, add = [];
  rows.forEach(function (r) { have[+r.FiscalYear] = 1; });
  for (var y = FIRST_FY; y <= cur; y++) if (!have[y]) add.push(y);
  if (!add.length) return rows;
  return withLock_(function () {
    var now = read_('FiscalYears'), h = {}; now.forEach(function (r) { h[+r.FiscalYear] = 1; });
    append_('FiscalYears', add.filter(function (y) { return !h[y]; }).map(fyRow_)); SpreadsheetApp.flush();
    return read_('FiscalYears');
  });
}
/** เดือนนี้บันทึกได้หรือยัง: OPEN = สิ้นเดือนแล้ว, EARLY = ยังไม่ถึงรอบ */
function monthOpen_(m, S) { var t = thisMonth_(); return m < t || (m === t && truthy_(S.ALLOW_CURRENT_MONTH)); }

/* ---------- ตั้งค่า ---------- */
function settings_() {
  var o = {}; SETTINGS_.forEach(function (s) { o[s[0]] = s[1]; });
  read_('Settings').forEach(function (r) { if (o[r.Key] !== undefined && String(r.Value) !== '') { var c = checkSetting_(String(r.Key), r.Value); if (c !== null) o[r.Key] = c; } });
  return o;
}
function checkSetting_(key, v) {
  var d = SETTINGS_.filter(function (s) { return s[0] === key; })[0]; if (!d) return null;
  if (d[2] === 'bool') return /^(true|false)$/i.test(String(v)) ? String(v).toUpperCase() : null;
  var n = Number(v); if (!isFinite(n) || String(v).trim() === '' || n < d[4] || n > d[5] || (d[2] === 'int' && n !== Math.floor(n))) return null;
  return String(n);
}

/* ---------- Login: Gmail + OTP ---------- */
var OTP_MS = 5 * 60000, OTP_TRIES = 5, OTP_PER_HOUR = 5, OTP_PER_DAY = 10, SESSION_MAX_MS = 6 * 3600000, OTP_WAIT_MS = 1200;
function mail_(v) { var e = String(v || '').trim().toLowerCase(); if (!/^[a-z0-9._%+\-]{1,64}@[a-z0-9.\-]{1,190}\.[a-z]{2,}$/.test(e)) throw E_('BAD', 'รูปแบบอีเมลไม่ถูกต้อง'); return e; }
function userBy_(col, v) { v = String(v).toLowerCase(); return read_('Users').filter(function (u) { return String(u[col]).toLowerCase() === v; })[0] || null; }
function code6_() { // เลขสุ่มจาก UUID (ตัวสุ่มที่ปลอดภัยของ Google) ตัดช่วงที่ทำให้เลขไม่สม่ำเสมอ
  for (;;) { var n = parseInt(hmac_(Utilities.getUuid() + Utilities.getUuid()).slice(0, 12), 16); if (n < 281474976000000) return ('00000' + (n % 1000000)).slice(-6); }
}
/** รอให้ทุกกรณีใช้เวลาใกล้กัน จะได้เดาจากความเร็วไม่ได้ว่าอีเมลไหนมีสิทธิ์ */
function pad_(t0) { var w = OTP_WAIT_MS + Math.floor(Math.random() * 400) - (Date.now() - t0); if (w > 0) Utilities.sleep(w); }
/* ---------- ส่งเมลในชื่อ noreply ----------
 * ชื่อผู้ส่งอยู่ในชีต Settings แถว MAIL_FROM (ไม่เขียนในโค้ด) ต้องเป็น "Send mail as" ของบัญชีที่รันสคริปต์
 * ใช้ Gmail API สิทธิ์ gmail.send: ส่งได้อย่างเดียว อ่านกล่องเมลไม่ได้
 * ชื่อนั้นใช้ไม่ได้ Gmail จะส่งจากบัญชีเจ้าของเอง · ส่งผ่าน API ไม่ได้ → ส่งจากบัญชีเจ้าของด้วย MailApp คนจะได้ไม่เข้าระบบไม่ได้ */
var MAIL_NAME = 'Carbon Footprint รพ.ร้องกวาง (ไม่ต้องตอบกลับ)';
function mailFrom_() { var r = read_('Settings').filter(function (x) { return x.Key === 'MAIL_FROM'; })[0]; try { return r && r.Value ? mail_(r.Value) : ''; } catch (e) { return ''; } }
function b64_(s) { return Utilities.base64Encode(s, Utilities.Charset.UTF_8); }
/** หัวเมลภาษาไทย: แบ่งเป็นท่อนสั้น ๆ ตามมาตรฐาน (ไม่เกิน 75 ตัวต่อท่อน) */
function mimeWord_(s) { var a = []; for (var i = 0; i < s.length; i += 14) a.push('=?UTF-8?B?' + b64_(s.slice(i, i + 14)) + '?='); return a.join('\r\n '); }
function mimeRaw_(from, m) {
  return Utilities.base64EncodeWebSafe(['From: ' + mimeWord_(MAIL_NAME) + ' <' + from + '>', 'To: ' + mail_(m.to), 'Subject: ' + mimeWord_(m.subject), 'Auto-Submitted: auto-generated', 'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64_(m.body).replace(/(.{76})/g, '$1\r\n')].join('\r\n'), Utilities.Charset.UTF_8);
}
function sendMail_(m) {
  try { var f = mailFrom_(); if (f) { Gmail.Users.Messages.send({ raw: mimeRaw_(f, m) }, 'me'); return 'noreply'; } } catch (e) { console.warn('ส่งในชื่อ noreply ไม่ได้ ส่งจากบัญชีเดิมแทน: ' + e.message); }
  MailApp.sendEmail({ to: m.to, name: MAIL_NAME, subject: m.subject, body: m.body }); return 'owner';
}
/** เจ้าของสคริปต์กด Run หลังวางโค้ด: อนุญาตสิทธิ์ แล้วส่งเมลทดสอบหาตัวเอง */
function mailTest() {
  var via = sendMail_({ to: Session.getEffectiveUser().getEmail(), subject: 'ทดสอบเมล noreply ระบบ Carbon Footprint', body: 'ถ้าผู้ส่งของเมลนี้เป็น noreply แปลว่าระบบส่งรหัสในชื่อใหม่ได้แล้ว' });
  console.log(via === 'noreply' ? 'ส่งแล้ว ดูชื่อผู้ส่งในเมล' : 'ยังส่งในชื่อ noreply ไม่ได้ ส่งจากบัญชีเดิมแทน');
}
/** นับรหัสที่ส่งต่อวันใน Script Properties (cache หายได้) · ต้องเรียกขณะถือคิว */
function otpQuota_(e) {
  var d = today_(), o = {}, k = hmac_('day|' + e).slice(0, 12); try { o = JSON.parse(props_().getProperty('OTP_DAY') || '{}'); } catch (x) { }
  if (o.d !== d) o = { d: d, n: 0, e: {} };
  if (o.n >= Number(settings_().OTP_DAILY_MAX) || (o.e[k] || 0) >= OTP_PER_DAY) { console.warn('OTP quota ' + o.n); return false; }
  o.n++; o.e[k] = (o.e[k] || 0) + 1; props_().setProperty('OTP_DAY', JSON.stringify(o)); return true;
}
/** รหัสผูกกับคำขอ (rid): คนนอกที่รู้อีเมลเดารหัสหรือทำให้รหัสของเจ้าตัวเสียไม่ได้ · ตอบเหมือนกันทุกกรณี */
function otpSend_(p) {
  var t0 = Date.now(), e = mail_(p.email), q = Utilities.getUuid().replace(/-/g, ''), ref = q.slice(0, 4).toUpperCase(), same = { sent: true, ttl: OTP_MS / 60000, rid: q, ref: ref, pin: DEV_DAYS };
  try {
    var u = userBy_('Email', e);
    if (u && String(u.Status) === 'ACTIVE' && JSON.parse(cache_().get('R:' + hmac_('rate|' + e)) || '[]').filter(function (x) { return t0 - x < 3600000; }).length < OTP_PER_HOUR) {
      var code = withLock_(function () {
        var C = cache_(), kr = 'R:' + hmac_('rate|' + e), t = Date.now(), hist = JSON.parse(C.get(kr) || '[]').filter(function (x) { return t - x < 3600000; });
        if (hist.length >= OTP_PER_HOUR || !otpQuota_(e)) return null;
        var c = code6_(); hist.push(t); C.put(kr, JSON.stringify(hist), 3600);
        C.put('O:' + hmac_('otp|' + e + '|' + q), JSON.stringify({ h: hmac_('code|' + e + '|' + q + '|' + c), exp: t + OTP_MS, n: 0 }), OTP_MS / 1000);
        return c;
      });
      if (code) sendMail_({ to: e, subject: 'รหัสเข้าระบบ Carbon Footprint (อ้างอิง ' + ref + ')',
        body: 'รหัสเข้าระบบของคุณคือ ' + code + '\nอ้างอิง ' + ref + ' (ต้องตรงกับที่แสดงบนหน้าเข้าระบบ)\n\nใช้ได้ภายใน 5 นาที และใช้ได้ครั้งเดียว\nถ้าไม่ได้ขอรหัสนี้ ไม่ต้องทำอะไร และอย่าส่งรหัสให้ใคร' });
    }
  } catch (x) { if (x.code === 'SETUP') throw x; console.error('otp: ' + (x.stack || x)); } // ไม่บอกคนนอกว่าส่งไม่สำเร็จ ผู้ดูแลเห็นใน log
  pad_(t0); return same;
}
function otpVerify_(p) {
  var t0 = Date.now(), e = mail_(p.email), code = String(p.code || '').trim(), q = String(p.rid || ''), bad = 'รหัสไม่ถูกต้อง หมดอายุ หรือระบบไม่ว่าง ลองอีกครั้ง ถ้าใส่ผิดครบ 5 ครั้ง ต้องขอรหัสใหม่';
  if (!/^\d{6}$/.test(code) || !/^[0-9a-f]{32}$/.test(q)) throw E_('OTP', bad);
  var C = cache_(), k = 'O:' + hmac_('otp|' + e + '|' + q); if (!C.get(k)) { pad_(t0); throw E_('OTP', bad); } // ไม่มีรหัสค้างอยู่: ไม่ต้องเข้าคิว
  var got = null; try { got = withLock_(function () { // นับจำนวนครั้งในคิวเดียวกัน กันการยิงเดารหัสพร้อมกันหลายคำขอ
    var o = JSON.parse(C.get(k) || 'null'), t = Date.now(), u;
    if (!o || t > o.exp) { if (o) C.remove(k); return null; }
    if (o.h !== hmac_('code|' + e + '|' + q + '|' + code)) {
      o.n++; if (o.n >= OTP_TRIES) C.remove(k); else C.put(k, JSON.stringify(o), Math.max(1, Math.ceil((o.exp - t) / 1000)));
      u = userBy_('Email', e); logQuiet_(u, o.n >= OTP_TRIES ? 'OTP_LOCK' : 'OTP_BAD'); return null;
    }
    C.remove(k); u = userBy_('Email', e); if (!u || String(u.Status) !== 'ACTIVE') return null;
    return newSession_(u, 'otp', 'LOGIN');
  }); } catch (x) { if (x.code !== 'BUSY') throw x; } // คิวไม่ว่าง: รหัสยังไม่ถูกใช้ ลองใหม่ได้ และไม่บอกคนนอกว่าอีเมลนี้มีจริง
  if (!got) { pad_(t0); throw E_('OTP', bad); }
  return got;
}
/** เปิด session ใหม่ · how = เข้าด้วยอะไร (otp/pin) · ต้องเรียกขณะถือคิว */
function newSession_(u, how, action) {
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), t = Date.now();
  cache_().put('S:' + hmac_('ses|' + token), JSON.stringify({ u: u.UserID, v: Number(u.SessionVersion) || 0, i: t, l: t, m: how }), SESSION_MAX_MS / 1000);
  try { var x = copy_(u); x.LastLogin = nowIso_(); updates_('Users', [x]); } catch (z) { console.error('last login: ' + z.message); }
  logQuiet_(u, action); return { token: token, me: meOut_(u) };
}

/* ---------- จำเครื่อง 30 วันด้วย PIN ----------
 * เครื่องถือ token สุ่มของตัวเอง ชีต Devices เก็บเฉพาะค่าแฮชของ token และ PIN (ผสมค่าลับใน Script Properties)
 * PIN ผูกกับเครื่องเดียว: รู้ PIN อย่างเดียวเข้าจากเครื่องอื่นไม่ได้ และคนนอกทำให้ PIN ของเจ้าตัวล็อกไม่ได้
 * ใช้ไม่ได้ทันทีเมื่อ: ครบ 30 วันนับจากวันที่ใส่รหัสทางอีเมล, ผิดครบ 5 ครั้ง, ปิดบัญชี/เปลี่ยนบทบาท/สั่งให้ทุกเครื่องเข้าใหม่ (SessionVersion เปลี่ยน) */
var DEV_DAYS = 30, DEV_PER_USER = 5, PIN_TRIES = 5, PIN_SET_MS = 10 * 60000;
function devHash_(tk) { return hmac_('dev|' + tk); }
function pinHash_(tk, pin, salt) { return hmac_('pin|' + tk + '|' + salt + '|' + pin); }
function devUser_(d, users) { // คืนผู้ใช้ของเครื่องนี้ ถ้าเครื่องยังใช้ได้
  if (String(d.State) !== 'ACTIVE' || !(Date.parse(String(d.ExpiresAt)) > Date.now())) return null;
  var u = users.filter(function (x) { return x.UserID === d.UserID; })[0];
  return u && String(u.Status) === 'ACTIVE' && ROLES_[u.Role] && (Number(u.SessionVersion) || 0) === Number(d.UserVersion) ? u : null;
}
function devices_() { return ss_().getSheetByName('Devices') ? read_('Devices') : []; }
function devFind_(tk) { var h = devHash_(tk); return devices_().filter(function (d) { return d.DeviceHash === h; })[0] || null; }
/** เขียนให้ถึงชีตก่อนทำต่อ: ถ้าเขียนจำนวนครั้งที่ผิดไม่ได้ ต้องไม่ตอบต่อ */
function devPut_(o) { updates_('Devices', [o]); SpreadsheetApp.flush(); }
/** ปิดเครื่อง: ล้างค่าแฮชของ PIN และเก็บแถวไว้ใช้ซ้ำ */
function devOff_(d) { var o = copy_(d); o.State = 'OFF'; o.PinHash = ''; o.PinSalt = ''; devPut_(o); }
function pin_(v) {
  var s = String(v === undefined || v === null ? '' : v); if (!/^\d{6}$/.test(s)) throw E_('PIN', 'PIN ต้องเป็นตัวเลข 6 หลัก'); return s;
}
/** ตั้ง PIN จำเครื่อง: ทำได้เฉพาะภายใน 10 นาทีหลังใส่รหัสทางอีเมล คนที่มาเจอหน้าจอเปิดค้างจึงตั้งเองไม่ได้ */
function devAdd_(p, u) {
  var pin = pin_(p.pin), o = JSON.parse(cache_().get('S:' + hmac_('ses|' + p.t)) || 'null');
  if (/^(\d)\1{5}$/.test(pin) || '01234567890'.indexOf(pin) >= 0 || '09876543210'.indexOf(pin) >= 0) throw E_('PIN', 'PIN นี้เดาง่าย เลือกเลขอื่น');
  if (!o || o.m !== 'otp' || Date.now() - o.i > PIN_SET_MS) throw E_('PINTIME', 'เลยเวลาตั้ง PIN แล้ว ออกจากระบบแล้วเข้าใหม่ด้วยรหัสทางอีเมล');
  var tk = String(p.dev || ''), old = String(p.old || ''), hex = /^[0-9a-f]{64}$/; if (!hex.test(tk)) throw E_('BAD', 'คำขอไม่ถูกต้อง'); // เบราว์เซอร์สุ่ม token เอง ส่งซ้ำเมื่อเน็ตหลุดจึงไม่เกิดเครื่องซ้ำ
  return withLock_(function () {
    ensureSheet_('Devices'); var users = read_('Users'), now = Date.now(), all = read_('Devices'), salt = Utilities.getUuid();
    var same = all.filter(function (d) { return d.DeviceHash === devHash_(tk); })[0]; if (same && same.UserID !== u.UserID) throw E_('BAD', 'คำขอไม่ถูกต้อง');
    all.forEach(function (d) { if ((d === same || (hex.test(old) && d.DeviceHash === devHash_(old))) && String(d.State) !== 'OFF') { devOff_(d); d.State = 'OFF'; } }); // เครื่องเดิมตั้งใหม่: ของเก่าใช้ไม่ได้
    var mine = all.filter(function (d) { return d.UserID === u.UserID && devUser_(d, users); }).sort(function (a, b) { return Date.parse(b.CreatedAt) - Date.parse(a.CreatedAt); });
    mine.slice(DEV_PER_USER - 1).forEach(function (d) { devOff_(d); d.State = 'OFF'; }); // เกิน 5 เครื่อง: ปิดเครื่องเก่าสุด
    var row = { DeviceHash: devHash_(tk), UserID: u.UserID, UserVersion: Number(u.SessionVersion) || 0, PinHash: pinHash_(tk, pin, salt), PinSalt: salt, Fails: 0, State: 'ACTIVE', CreatedAt: iso_(now), ExpiresAt: iso_(o.i + DEV_DAYS * 86400000), LastUsed: '' };
    var free = same || all.filter(function (d) { return !devUser_(d, users); })[0];
    if (free) { row._r = free._r; devPut_(row); } else { append_('Devices', [row]); SpreadsheetApp.flush(); }
    logQuiet_(u, 'DEV_ADD'); return { exp: row.ExpiresAt, days: DEV_DAYS };
  });
}
function pinLogin_(p) {
  var t0 = Date.now(), tk = String(p.dev || ''), none = 'เครื่องนี้ไม่ได้จำไว้แล้ว เข้าด้วยรหัสทางอีเมล แล้วตั้ง PIN ใหม่'; if (!/^[0-9a-f]{64}$/.test(tk)) throw E_('NODEV', none);
  var pin = pin_(p.pin); if (!devFind_(tk)) { pad_(t0); throw E_('NODEV', none); }
  var r = withLock_(function () { // นับจำนวนครั้งในคิวเดียวกัน กันการยิงเดา PIN พร้อมกันหลายคำขอ
    var d = devFind_(tk), u = d && devUser_(d, read_('Users')); if (!u) { if (d && String(d.State) !== 'OFF') devOff_(d); return { c: 'NODEV', m: none }; }
    var n = Number(d.Fails) || 0, o;
    if (n >= PIN_TRIES || pinHash_(tk, pin, d.PinSalt) !== d.PinHash) {
      n++; if (n >= PIN_TRIES) { devOff_(d); logQuiet_(u, 'PIN_LOCK'); return { c: 'NODEV', m: 'ใส่ PIN ผิดครบ ' + PIN_TRIES + ' ครั้ง เข้าด้วยรหัสทางอีเมล แล้วตั้ง PIN ใหม่' }; }
      o = copy_(d); o.Fails = n; devPut_(o); logQuiet_(u, 'PIN_BAD'); return { c: 'PIN', m: 'PIN ไม่ถูกต้อง เหลืออีก ' + (PIN_TRIES - n) + ' ครั้ง' };
    }
    o = copy_(d); o.Fails = 0; o.LastUsed = nowIso_(); devPut_(o); return newSession_(u, 'pin', 'LOGIN_PIN');
  });
  if (r.c) throw E_(r.c, r.m); return r;
}
/** เลิกจำเครื่องนี้: ต้องมี token ของเครื่องนั้นเอง · ตอบเหมือนกันทุกกรณี */
function devForget_(p) {
  var tk = String(p.dev || ''), d = /^[0-9a-f]{64}$/.test(tk) ? devFind_(tk) : null;
  if (d && String(d.State) !== 'OFF') withLock_(function () { var x = devFind_(tk); if (!x || String(x.State) === 'OFF') return; devOff_(x); logQuiet_(userBy_('UserID', x.UserID), 'DEV_FORGET'); });
  return {};
}
/** เจ้าของสคริปต์กด Run เอง: ล้างโควตาขอรหัส เมื่อมีคนนอกแกล้งขอรหัสจนเจ้าตัวเข้าระบบไม่ได้ */
function clearLoginLimit() {
  withLock_(function () { props_().deleteProperty('OTP_DAY'); read_('Users').forEach(function (u) { cache_().remove('R:' + hmac_('rate|' + String(u.Email).toLowerCase())); }); });
  console.log('ล้างแล้ว ขอรหัสใหม่ได้ทันที');
}
/** ประวัติการเข้าระบบ: เขียนไม่ได้ก็ไม่ทำให้เข้าระบบไม่ได้ · ต้องเรียกขณะถือคิว */
function logQuiet_(u, action) { try { append_('AuditLogs', auditRows_(u, action, [{}])); } catch (e) { console.error('audit: ' + e.message); } }
function meOut_(u) { return { id: String(u.UserID), name: String(u.Name), role: String(u.Role) }; }
/** ตรวจ token และอ่านบทบาทจากชีตทุกครั้ง */
function session_(token, S) {
  var out = E_('AUTH', 'กรุณาเข้าสู่ระบบใหม่'); if (!/^[0-9a-f]{64}$/.test(String(token || ''))) throw out;
  var h = hmac_('ses|' + token), k = 'S:' + h, o = JSON.parse(cache_().get(k) || 'null'), t = Date.now(); if (!o || cache_().get('X:' + h)) throw out;
  if (t - o.i > SESSION_MAX_MS || t - o.l > Number(S.SESSION_IDLE_MIN) * 60000) { cache_().remove(k); throw out; }
  var u = userBy_('UserID', o.u);
  if (!u || String(u.Status) !== 'ACTIVE' || (Number(u.SessionVersion) || 0) !== o.v || !ROLES_[u.Role]) { cache_().remove(k); throw out; }
  if (t - o.l > 30000) { o.l = t; cache_().put(k, JSON.stringify(o), Math.max(60, Math.ceil((SESSION_MAX_MS - (t - o.i)) / 1000))); }
  if (cache_().get('X:' + h)) { cache_().remove(k); throw out; } // ออกจากระบบระหว่างที่คำขอนี้ทำงานอยู่
  return u;
}
var ROLES_ = { ADMIN: 1, ENV: 1, VIEWER: 1 };

/* ---------- ประตูเดียวของทุกคำสั่ง ---------- */
var A_ = ['ADMIN'], AE_ = ['ADMIN', 'ENV'], ALL_ = ['ADMIN', 'ENV', 'VIEWER'];
var ROUTES_ = {
  otpSend: { open: true, fn: otpSend_ }, otpVerify: { open: true, fn: otpVerify_ }, pinLogin: { open: true, fn: pinLogin_ }, devForget: { open: true, fn: devForget_ },
  devAdd: { roles: ALL_, fn: devAdd_ },
  logout: { roles: ALL_, fn: logout_ }, load: { roles: ALL_, fn: load_ },
  exportData: { roles: ALL_, fn: exportData_ }, exportDone: { roles: ALL_, fn: exportDone_ },
  importCheck: { roles: AE_, fn: importCheck_ }, importSave: { roles: AE_, fn: importSave_ },
  save: { roles: AE_, fn: save_ }, submit: { roles: AE_, fn: submit_ }, naPropose: { roles: AE_, fn: naPropose_ },
  fuelSave: { roles: AE_, fn: fuelSave_ }, vehicleSave: { roles: AE_, fn: vehicleSave_ }, photoSave: { roles: AE_, fn: photoSave_ }, photos: { roles: ALL_, fn: photos_ },
  verify: { roles: A_, fn: verify_ }, unlock: { roles: A_, fn: unlock_ }, naDecide: { roles: A_, fn: naDecide_ },
  users: { roles: A_, fn: users_ }, userSave: { roles: A_, fn: userSave_ }, itemSave: { roles: A_, fn: itemSave_ },
  settingSave: { roles: A_, fn: settingSave_ }, yearAdd: { roles: A_, fn: yearAdd_ }, audit: { roles: A_, fn: auditList_ }, health: { roles: A_, fn: health_ }
};
function doGet() { return json_({ ok: true, app: 'carbon', ver: VER }); }
function doPost(ev) {
  var rid = Utilities.getUuid().slice(0, 8), prev = REQ_; REQ_ = null;
  try {
    var raw = ev && ev.postData && ev.postData.contents || ''; if (!raw || raw.length > 200000) throw E_('BAD', 'คำขอไม่ถูกต้อง');
    var p; try { p = JSON.parse(raw); } catch (x) { throw E_('BAD', 'คำขอไม่ถูกต้อง'); }
    var R = p && Object.prototype.hasOwnProperty.call(ROUTES_, p.a) ? ROUTES_[p.a] : null; if (!R) throw E_('BAD', 'ไม่รู้จักคำสั่ง');
    var out;
    if (R.open) out = R.fn(p);
    else {
      var S = settings_(), u = session_(p.t, S);
      if (R.roles.indexOf(String(u.Role)) < 0) { denied_(u, p.a); throw E_('DENY', 'บทบาทของคุณไม่มีสิทธิ์ทำรายการนี้'); }
      REQ_ = { id: u.UserID, v: Number(u.SessionVersion) || 0, roles: R.roles };
      out = R.fn(p, u, S, rid);
    }
    out.ok = true; out.ver = VER; return json_(out);
  } catch (e) {
    if (e.code) return json_({ ok: false, code: e.code, msg: e.message, extra: e.extra, ver: VER });
    console.error(rid + ' ' + (e.stack || e)); // รายละเอียดอยู่ใน log ของผู้ดูแลเท่านั้น
    return json_({ ok: false, code: 'ERR', msg: 'ระบบขัดข้อง ข้อมูลที่กรอกยังอยู่บนหน้าจอ ลองใหม่ หรือแจ้งผู้ดูแลพร้อมรหัส ' + rid, ver: VER });
  } finally { REQ_ = prev; }
}
/** บันทึกการถูกปฏิเสธไม่เกิน 20 ครั้งต่อคนต่อ 10 นาที กันการยิงให้ประวัติเต็ม */
function denied_(u, a) { var k = 'N:' + u.UserID, n = Number(cache_().get(k) || 0); cache_().put(k, String(n + 1), 600); if (n < 20) audit_(u, 'DENIED', [{ Reason: String(a).slice(0, 30) }]); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function logout_(p, u) {
  var h = hmac_('ses|' + p.t); cache_().put('X:' + h, '1', SESSION_MAX_MS / 1000); cache_().remove('S:' + h);
  try { audit_(u, 'LOGOUT', [{}]); } catch (e) { console.error('logout: ' + e.message); } return {};
}

/* ---------- ประวัติ: เพิ่มอย่างเดียว ---------- */
function auditRows_(u, action, list, rid) {
  var at = nowIso_(); return list.map(function (x) {
    return { LogID: Utilities.getUuid(), At: at, UserID: u ? u.UserID : 'SYSTEM', Role: u ? u.Role : '', Action: x.Action || action, FiscalYear: x.FiscalYear || '', Month: x.Month || '', ItemID: x.ItemID || '', VehicleID: x.VehicleID || '',
      OldValue: str_(x.OldValue), NewValue: str_(x.NewValue), OldStatus: x.OldStatus || '', NewStatus: x.NewStatus || '', Reason: x.Reason || '', RequestID: rid || '' };
  });
}
function str_(v) { return v === undefined || v === null ? '' : String(v); }
function audit_(u, action, list, rid) { withLock_(function () { append_('AuditLogs', auditRows_(u, action, list, rid)); }); }

/* ---------- โหลดข้อมูลหนึ่งปีงบ ---------- */
function master_() { return read_('ActivityMaster').sort(function (a, b) { return a.SortOrder - b.SortOrder; }); }
function records_() { return read_('MonthlyRecords').map(function (r) { r.FiscalYear = Number(r.FiscalYear); r.Month = String(r.Month); r.Revision = Number(r.Revision) || 0; r.NoActivity = truthy_(r.NoActivity) ? 'TRUE' : 'FALSE'; return r; }); }
function efMap_(set) {
  var m = {}; read_('EmissionFactors').forEach(function (e) { if (String(e.EFSet) === set) m[e.ItemID + '|' + e.Component] = Number(e.Value); });
  return function (id, c) { var v = m[id + '|' + c]; if (v === undefined || isNaN(v)) throw E_('EF', 'ไม่พบค่า EF ของ ' + id + ' (' + c + ') ในชุด ' + set); return v; };
}
function hist_(r) { return r.SourceType === HIST; }
function getter_(recs, na, off) {
  var m = {}; recs.forEach(function (r) { m[r.Month + '|' + r.ItemID] = r; });
  return function (id, month) {
    if (na[fyOf_(month) + '|' + id] || (off && off[id])) return { s: 'X' };
    var r = m[month + '|' + id]; if (!r || r.Status === ST.NONE) return null;
    if (hist_(r) && r.Status !== ST.OK) return null; // ข้อมูลย้อนหลัง: ตรวจสอบแล้วเท่านั้นจึงนับในผล
    if (r.NoActivity === 'TRUE') return { s: 'N' };
    return { s: 'V', v: r.Value === '' ? 0 : Number(r.Value), t: String(r.ValueText || '') };
  };
}
function naMap_(rows, withProposed) { var o = {}; rows.forEach(function (r) { if (r.State === 'APPROVED' || (withProposed && r.State === 'PROPOSED')) o[r.FiscalYear + '|' + r.ItemID] = 1; }); return o; }
/** N / X / Y ของหนึ่งเดือน: นับเฉพาะรายการที่ต้องกรอก */
function completeness_(master, by, na, fy, month, S) {
  var c = { n: 0, x: 0, y: 0, pend: 0, ok: 0 };
  master.forEach(function (i) {
    if (i.InputType === 'auto' || !truthy_(i.Active) || !truthy_(i.Required) || na[fy + '|' + i.ItemID]) return;
    c.n++; var r = by[month + '|' + i.ItemID]; if (!r || r.Status === ST.NONE) { c.y++; return; }
    c.x++; if (r.Status === ST.PEND) c.pend++; if (r.Status === ST.OK) c.ok++;
  });
  c.color = fy < FIRST_FY && !c.x ? 'grey' : monthColor_(c, month, S); return c;
}
/** เขียว = ครบและตรวจแล้ว · เหลือง = บันทึกบางส่วน/รอตรวจ · แดง = เลยกำหนดแล้วยังขาด · เทา = ยังไม่ถึงรอบ */
function monthColor_(c, month, S) {
  if (!monthOpen_(month, S)) return 'grey';
  if (c.y === 0) return c.ok === c.n ? 'green' : 'yellow';
  return today_() > dueDate_(month, S) ? 'red' : 'yellow';
}
function dueDate_(month, S) { var y = +month.slice(0, 4), m = +month.slice(5, 7) + 1; if (m > 12) { m = 1; y++; } return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + S.DUE_DAY).slice(-2); }

function recOut_(r) {
  return { m: r.Month, i: r.ItemID, v: r.Value === '' ? null : Number(r.Value), tx: String(r.ValueText || ''), st: r.Status, na: r.NoActivity === 'TRUE', by: r.UpdatedBy || r.RecordedBy, at: String(r.UpdatedAt || r.RecordedAt), vb: r.VerifiedBy, rm: String(r.Remark || ''), src: r.SourceType, rev: r.Revision };
}
function load_(p, u, S) {
  var years = ensureYears_(read_('FiscalYears')), fy = Number(p.fy) || Math.max(fyOf_(prevMonth_(thisMonth_())), FIRST_FY);
  var yr = years.filter(function (y) { return Number(y.FiscalYear) === fy; })[0]; if (!yr) throw E_('BAD', 'ยังไม่มีปีงบประมาณนี้');
  var master = master_(), iy = read_('ItemYearStatus'), na = naMap_(iy), hw = {}, all = records_(), recs = all.filter(function (r) { if (hist_(r) && r.Status === ST.PEND) hw[r.FiscalYear] = (hw[r.FiscalYear] || 0) + 1; return r.FiscalYear === fy; }), by = {};
  recs.forEach(function (r) { by[r.Month + '|' + r.ItemID] = r; });
  var months = fyMonths_(fy), set = String(yr.EFSet), names = {};
  read_('Users').forEach(function (x) { names[x.UserID] = String(x.Name); }); // ส่งเฉพาะชื่อ ไม่ส่งอีเมล
  return {
    me: meOut_(u), pin: DEV_DAYS, imp: true, xp: true, bk: backup_(all), hw: hw, now: nowIso_(), fy: fy, years: years.map(function (y) { return { fy: Number(y.FiscalYear), st: String(y.Status), ef: String(y.EFSet) }; }).sort(function (a, b) { return b.fy - a.fy; }), efSet: set,
    months: months.map(function (m) { var c = completeness_(master, by, na, fy, m, S); c.m = m; c.open = monthOpen_(m, S); c.due = dueDate_(m, S); return c; }),
    items: master.map(function (i) { return { id: i.ItemID, sc: String(i.Scope), cat: i.Category, nm: i.ItemName, un: i.Unit, ty: i.InputType, rq: truthy_(i.Required), ac: truthy_(i.Active), rule: i.RuleType, ow: i.OwnerUnit, au: i.AutoSource, ds: i.Description, sh: i.SourceSheet, cell: i.SourceCell, sug: truthy_(i.SuggestNA) }; }),
    types: animalTypes_(set), iy: iy.filter(function (r) { return Number(r.FiscalYear) === fy; }).map(function (r) { return { i: r.ItemID, st: r.State, why: String(r.Reason), pb: r.ProposedBy, db: r.DecidedBy, note: String(r.DecisionNote || '') }; }),
    cars: vehicles_().filter(function (c) { return c.EndMonth !== VOID; }).map(carOut_), fuel: fuels_().filter(function (r) { return r.FiscalYear === fy && (r.Value !== '' || r.Revision); }).map(fuelOut_), fuelItems: FUEL_ITEMS_,
    recs: recs.filter(function (r) { return r.Status !== ST.NONE || r.Revision; }).map(recOut_), names: names,
    calc: fyCalc_(master, recs, na, months, set, S),
    ef: read_('EmissionFactors').map(function (e) { return { set: e.EFSet, i: e.ItemID, c: e.Component, v: Number(e.Value), ex: String(e.Expression), un: e.Unit, src: e.Source, ver: e.SourceVersion, cell: e.SourceCell, fr: String(e.EffectiveFrom), note: String(e.Note) }; }),
    set: S, setDef: u.Role === 'ADMIN' ? SETTINGS_.map(function (s) { return { k: s[0], ty: s[2], d: s[3] }; }) : []
  };
}
/** ผลคำนวณของปีงบ: หน้าผลคำนวณและไฟล์ Excel ใช้ตัวเดียวกัน */
function fyCalc_(master, recs, na, months, set, S) {
  var off = {}, ef = efMap_(set), get = getter_(recs, na, off), live = master.filter(function (i) { return truthy_(i.Active); }), open = months.filter(function (m) { return monthOpen_(m, S); });
  master.forEach(function (i) { if (!truthy_(i.Active)) off[i.ItemID] = 1; });
  return { months: months.map(function (m) { return monthOpen_(m, S) ? calcPeriod_(live, [m], get, ef) : null; }), total: calcPeriod_(live, open, get, ef), n: open.length };
}
function prevMonth_(m) { var y = +m.slice(0, 4), k = +m.slice(5, 7) - 1; if (!k) { k = 12; y--; } return y + '-' + ('0' + k).slice(-2); }
function animalTypes_(set) { return read_('EmissionFactors').filter(function (e) { return e.EFSet === set && e.ItemID === 'RD-ANIM-FOOD' && String(e.Component).slice(0, 2) === 'T:'; }).map(function (e) { return String(e.Component).slice(2); }); }

/* ---------- บันทึกรายเดือน ---------- */
function numIn_(v, name) {
  if (typeof v === 'string') { v = v.trim(); if (!/^\d+(\.\d+)?$/.test(v)) throw E_('BAD', name + ': ใส่ได้เฉพาะตัวเลขตั้งแต่ 0 ขึ้นไป'); v = Number(v); }
  if (typeof v !== 'number' || !isFinite(v) || v < 0 || v > 1e9) throw E_('BAD', name + ': ใส่ได้เฉพาะตัวเลขตั้งแต่ 0 ถึง 1,000,000,000');
  return Math.round(v * 1e6) / 1e6;
}
function key_(fy, m, id) { return fy + '|' + m + '|' + id; }
function listIn_(p, max) { if (!Array.isArray(p.list) || !p.list.length || p.list.length > (max || 100)) throw E_('BAD', 'ไม่มีรายการให้ทำ หรือมากเกินไป');
  p.list.forEach(function (x) { // รหัสทุกตัวต้องเป็นข้อความจริง ไม่ใช่ array ที่แปลงแล้วหน้าตาเหมือนกัน
    if (typeof x === 'string') return; if (!x || typeof x !== 'object' || Array.isArray(x)) throw E_('BAD', 'รูปแบบรายการไม่ถูกต้อง');
    ['i', 'c', 'm'].forEach(function (k) { if (x[k] !== undefined && typeof x[k] !== 'string') throw E_('BAD', 'รูปแบบรายการไม่ถูกต้อง'); });
  }); return p.list; }
function reason_(v, must) { var r = text_(v, 300); if (must && r.length < 3) throw E_('REASON', 'กรุณาระบุเหตุผล'); return r; }
function median_(a) { a = a.slice().sort(function (x, y) { return x - y; }); var n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : null; }

/**
 * save: { month, list:[{ i, v | null, tx, na, rm, rev }], reason, okOdd }
 * ค่าว่าง = ยังไม่บันทึก, 0 = บันทึกแล้ว, na = ยืนยันว่าไม่มีกิจกรรมในเดือนนั้น
 */
function save_(p, u, S, rid) {
  var m = String(p.month || ''); if (!isMonth_(m)) throw E_('BAD', 'เดือนไม่ถูกต้อง');
  var fy = fyOf_(m);
  if (!monthOpen_(m, S)) throw E_('EARLY', 'เดือนนี้ยังไม่สิ้นสุด จึงยังบันทึกไม่ได้');
  var list = listIn_(p), why = reason_(p.reason), seen = {};
  return withLock_(function () {
    openYear_(fy);
    var mm = {}, all = records_(), by = {}, na = naMap_(read_('ItemYearStatus')), odd = [], conflict = [], needWhy = [], work = [], at = nowIso_(), types = null, cars = vehicles_();
    read_('ActivityMaster').forEach(function (i) { mm[i.ItemID] = i; }); all.forEach(function (r) { by[r.RecordID] = r; });
    list.forEach(function (x) {
      var it = mm[x.i]; if (!it || !truthy_(it.Active)) throw E_('BAD', 'ไม่พบรายการ ' + text_(x.i, 30));
      if (it.InputType === 'auto') throw E_('BAD', it.ItemName + ': ระบบคำนวณเอง ไม่ต้องกรอก');
      if (seen[x.i]) throw E_('BAD', 'มีรายการซ้ำในคำขอ'); seen[x.i] = 1;
      if (na[fy + '|' + x.i]) throw E_('BAD', it.ItemName + ': ปีนี้อนุมัติแล้วว่าไม่เกี่ยวข้อง');
      var r = by[key_(fy, m, x.i)], v = '', tx = '', noact = x.na === true;
      if (!noact) {
        if (it.InputType === 'list') { tx = text_(x.tx, 40); types = types || animalTypes_('V7'); if (tx && types.indexOf(tx) < 0) throw E_('BAD', it.ItemName + ': เลือกจากรายการเท่านั้น'); }
        else if (x.v !== null && x.v !== undefined && x.v !== '') v = numIn_(x.v, it.ItemName);
      }
      var blank = !noact && v === '' && !tx, old = r && r.Status !== ST.NONE, rm = text_(x.rm, 300);
      var same = old ? (!blank && (r.NoActivity === 'TRUE') === noact && String(r.Value) === String(v) && String(r.ValueText || '') === tx && String(r.Remark || '') === rm) : blank;
      if (!old && blank && rm) throw E_('BAD', it.ItemName + ': ใส่ค่าหรือเลือกไม่มีกิจกรรมก่อน แล้วจึงใส่หมายเหตุได้');
      if (same) return; // ส่งซ้ำหลังเน็ตหลุด: ไม่เพิ่มแถวและไม่เพิ่มประวัติ
      if (FUEL_ITEMS_[x.i] && (old ? r.SourceType === FUEL : inService_(cars, x.i, m).length > 0)) throw E_('LOCKED', it.ItemName + ': กรอกแยกคันในแท็บน้ำมัน ระบบรวมยอดให้เอง');
      if (r && r.Status === ST.OK) throw E_('LOCKED', it.ItemName + ': ตรวจสอบแล้ว ต้องให้ Admin ปลดล็อกก่อน');
      if ((r ? r.Revision : 0) !== (Number(x.rev) || 0)) { conflict.push(r ? recOut_(r) : { i: x.i, rev: 0 }); return; }
      var valueChange = old && ((r.NoActivity === 'TRUE') !== noact || String(r.Value) !== String(v) || String(r.ValueText || '') !== tx); if (valueChange && !why) needWhy.push(it.ItemName);
      var isOdd = false;
      if (v !== '' && v > 0) {
        var past = all.filter(function (q) { return q.ItemID === x.i && q.Month < m && q.Status !== ST.NONE && Number(q.Value) > 0 && !(hist_(q) && q.Status !== ST.OK); }).sort(function (a, b) { return a.Month < b.Month ? 1 : -1; }).slice(0, 12).map(function (q) { return Number(q.Value); });
        if (past.length >= 3) { var md = median_(past); if (v > md * Number(S.ODD_HIGH) || v < md * Number(S.ODD_LOW)) { isOdd = true; odd.push({ i: x.i, nm: it.ItemName, v: v, md: md }); } }
      }
      work.push({ it: it, r: r, v: v, tx: tx, na: noact, rm: rm, blank: blank, odd: isOdd, rm0: r ? String(r.Remark || '') : '', hist: fy < FIRST_FY || !!(old && hist_(r)) });
    });
    if (conflict.length) throw E_('CONFLICT', 'มีคนแก้ข้อมูลนี้ก่อนหน้าแล้ว ' + conflict.length + ' รายการ โหลดค่าล่าสุดก่อนบันทึก', conflict);
    if (needWhy.length) throw E_('REASON', 'แก้ข้อมูลเดิม ' + needWhy.length + ' รายการ กรุณาระบุเหตุผล', needWhy);
    if (odd.length && p.okOdd !== true) throw E_('ODD', 'มีค่าที่ต่างจากเดือนก่อน ๆ มาก กรุณาตรวจหน่วยและจำนวนหลัก', odd);
    if (!work.length) return { saved: 0, recs: list.map(function (x) { return by[key_(fy, m, x.i)]; }).filter(Boolean).map(recOut_) };
    var ops = [], logs = [], done = [];
    work.forEach(function (w) {
      var o = w.r ? copy_(w.r) : { RecordID: key_(fy, m, w.it.ItemID), FiscalYear: fy, CalendarYear: +m.slice(0, 4), Month: m, ItemID: w.it.ItemID, Unit: w.it.Unit, RecordedBy: u.UserID, RecordedAt: at, Revision: 0, SourceType: 'MANUAL', NoActivity: 'FALSE', Status: ST.NONE };
      var os = o.Status, ov = valStr_(o);
      o.Value = w.v; o.ValueText = w.tx; o.NoActivity = w.na ? 'TRUE' : 'FALSE'; o.NoActivityBy = w.na ? u.UserID : ''; o.NoActivityAt = w.na ? at : ''; o.Remark = w.rm;
      o.Status = w.blank ? ST.NONE : w.odd || w.hist ? ST.PEND : w.na ? ST.NA : ST.REC;
      o.SubmittedBy = w.odd || w.hist ? u.UserID : ''; o.SubmittedAt = w.odd || w.hist ? at : ''; o.VerifiedBy = ''; o.VerifiedAt = '';
      o.SourceType = w.hist && !w.blank ? HIST : 'MANUAL'; o.SourceRef = w.hist && !w.blank ? 'แก้ด้วยมือ' : ''; o.UpdatedBy = u.UserID; o.UpdatedAt = at; o.Revision = (Number(o.Revision) || 0) + 1; // ข้อมูลย้อนหลังที่แก้ ต้องตรวจสอบก่อนนับ
      ops.push({ t: 'MonthlyRecords', o: o, old: w.r || null }); done.push(o); logs.push({ Action: w.r ? 'UPDATE' : 'CREATE', FiscalYear: fy, Month: m, ItemID: o.ItemID, OldValue: ov, NewValue: valStr_(o), OldStatus: os, NewStatus: o.Status, Reason: [why, w.odd ? 'ยืนยันค่าที่ต่างจากปกติ' : ''].filter(Boolean).join(' · ') });
    });
    commit_(ops, auditRows_(u, 'UPDATE', logs, rid), rid);
    return { saved: done.length, recs: done.map(recOut_) };
  });
}
function copy_(o) { var n = {}; Object.keys(o).forEach(function (k) { n[k] = o[k]; }); return n; }
function valStr_(o) { return o.NoActivity === 'TRUE' ? 'ไม่มีกิจกรรม' : o.ValueText ? String(o.ValueText) : o.Value === undefined ? '' : String(o.Value); }

/**
 * เขียนทุกตารางที่เกี่ยวข้อง + ประวัติ แล้วอ่านกลับมาเทียบก่อนตอบว่าสำเร็จ · ถ้าพลาดกลางทาง คืนค่าเดิมทั้งหมด
 * ops = [{ t: ตาราง, o: แถวใหม่, old: แถวเดิม หรือ null }] · ทุกตารางมีคีย์อยู่คอลัมน์แรก · ใช้กับทุกคำสั่งที่แก้ฐานข้อมูล
 */
function commit_(ops, logs, rid) {
  if (!ops.length) return;
  var tables = {}; ops.forEach(function (x) { (tables[x.t] = tables[x.t] || []).push(x); });
  try {
    Object.keys(tables).forEach(function (t) {
      updates_(t, tables[t].filter(function (x) { return x.old; }).map(function (x) { return x.o; }));
      append_(t, tables[t].filter(function (x) { return !x.old; }).map(function (x) { return x.o; }));
    });
    append_('AuditLogs', logs); SpreadsheetApp.flush();
    Object.keys(tables).forEach(function (t) {
      if (t === 'VehiclePhotos') return; // รูปใหญ่ ไม่อ่านซ้ำทั้งตาราง
      var k = HEADS_[t][0], now = {}; read_(t).forEach(function (r) { (now[r[k]] = now[r[k]] || []).push(r); });
      tables[t].forEach(function (x) {
        var r = now[x.o[k]], o = x.o; if (!r || r.length !== 1) throw new Error('readback ' + t + ' ' + o[k]);
        ['Revision', 'Value', 'Status', 'Month', 'State', 'Role', 'Active'].forEach(function (h) { if (o[h] !== undefined && String(r[0][h]) !== String(o[h])) throw new Error('readback ' + t + ' ' + o[k] + ' ' + h); });
      });
    });
  } catch (e) {
    Object.keys(tables).forEach(function (t) { // แถวที่เพิ่งต่อท้ายอยู่ติดกัน: ล้างทีเดียว (นำเข้าครั้งละพันแถว ล้างทีละแถวไม่ทันเวลา)
      var A = tables[t].filter(function (x) { return !x.old && x.o._r; }), a = A.length ? A[0].o._r : 0;
      if (A.length > 1 && A.every(function (x, i) { return x.o._r === a + i; })) try { sheet_(t).getRange(a, 1, A.length, HEADS_[t].length).clearContent(); A.forEach(function (x) { x.gone = true; }); } catch (z) { console.error('rollback ' + t + ': ' + z.message); }
    });
    ops.forEach(function (x) { if (x.gone) return; // คืนทีละแถว ลองซ้ำหนึ่งครั้ง แถวหนึ่งพลาดไม่ทำให้แถวอื่นค้าง
      for (var n = 0; n < 2; n++) try { if (x.old) updates_(x.t, [x.old]); else if (x.o._r) sheet_(x.t).getRange(x.o._r, 1, 1, HEADS_[x.t].length).clearContent(); break; } catch (z) { console.error('rollback ' + x.t + ' แถว ' + (x.o._r || '') + ': ' + z.message); }
    });
    try {
      append_('AuditLogs', auditRows_(null, 'ROLLBACK', ops.map(function (x) { return { FiscalYear: x.o.FiscalYear, Month: x.o.Month, ItemID: x.o.ItemID || x.o.FuelItem, VehicleID: x.o.VehicleID, Reason: 'บันทึกไม่สำเร็จ คืนค่าเดิม' }; }), rid)); SpreadsheetApp.flush();
    } catch (x) { console.error('rollback: ' + x.message); }
    throw e;
  }
}
/* ---------- บันทึกเป็น Excel แบบ V7 ----------
 * หลังบ้านส่งข้อมูล หน้าเว็บประกอบไฟล์ในเครื่องผู้ใช้ · แม่แบบมี 36 เดือน (3 ปีปฏิทิน) จึงเลื่อนปีให้ครอบปีงบที่เลือก */
var BACKUP_ = 'BACKUP';
/** การสำรองของเดือนนี้: เตือนตั้งแต่วันที่ 1 จนมีคนบันทึกไฟล์ปีงบปัจจุบัน */
function backup_(recs) {
  var m = thisMonth_(), r = read_('NotificationLogs').filter(function (x) { return x.Key === BACKUP_ + '|' + m; })[0];
  return { m: m, fy: backupFy_(), any: recs.some(function (x) { return x.Status !== ST.NONE; }), by: r ? r.UserID : '', at: r ? String(r.SentAt) : '' };
}
function backupFy_(m) { return Math.max(fyOf_(prevMonth_(m || thisMonth_())), FIRST_FY); }
function exportYear_(p) { var fy = Number(p.fy), yr = read_('FiscalYears').filter(function (y) { return Number(y.FiscalYear) === fy; })[0]; if (!yr) throw E_('BAD', 'ยังไม่มีปีงบประมาณนี้'); return yr; }
function exportData_(p, u, S) {
  var yr = exportYear_(p), fy = Number(yr.FiscalYear), all = records_(), first = OLD_FY, months = [], inW = {}, names = {}, by = {};
  all.forEach(function (r) { if (r.Status !== ST.NONE && isMonth_(r.Month)) first = Math.min(first, +r.Month.slice(0, 4) + 543); });
  var y0 = Math.max(fy - 2, first); // ปีแรกในไฟล์ ไม่เก่ากว่าข้อมูลที่มี และไม่ทิ้งเดือนใดของปีงบที่เลือก
  for (var y = y0; y < y0 + 3; y++) for (var k = 1; k <= 12; k++) { var m = (y - 543) + '-' + ('0' + k).slice(-2); months.push(m); inW[m] = 1; }
  var master = master_(), na = naMap_(read_('ItemYearStatus')), recs = all.filter(function (r) { return inW[r.Month] && r.Status !== ST.NONE; });
  recs.forEach(function (r) { by[r.Month + '|' + r.ItemID] = r; }); read_('Users').forEach(function (x) { names[x.UserID] = String(x.Name); });
  var types = animalTypes_('V7'), get = function (id, m) { // แบบ V7: ช่องว่างนับเป็น 0 และรวมค่าที่รอตรวจ ใช้ตรวจว่าสูตรในไฟล์ให้ยอดเท่ากัน
    var r = by[m + '|' + id]; if (!r || na[fyOf_(m) + '|' + id] || r.NoActivity === 'TRUE') return { s: 'N' }; var t = String(r.ValueText || ''); return { s: 'V', v: r.Value === '' ? 0 : Number(r.Value), t: types.indexOf(t) < 0 ? '' : t };
  }, ef = efMap_('V7'), strict = function (id, m) { if (na[fyOf_(m) + '|' + id] || off[id]) return { s: 'X' }; return by[m + '|' + id] ? get(id, m) : null; }, off = {}, live = master.filter(function (i) { return truthy_(i.Active); }), full = function (j, n) { return calcPeriod_(live, months.slice(j * 12, j * 12 + n), strict, ef).complete; };
  master.forEach(function (i) { if (!truthy_(i.Active)) off[i.ItemID] = 1; });
  return {
    bm: thisMonth_(), full: { y: full(0, 12) && full(2, 12), five: full(0, 5) && full(2, 5) }, // ร้อยละที่ลดลงใน V7 แสดงได้เมื่อปีแรกและปีที่สามครบเท่านั้น
    fy: fy, y0: y0, months: months, now: nowIso_(), who: String(u.Name), names: names, naKeys: Object.keys(na), recs: recs.map(recOut_),
    calc: fyCalc_(master, all.filter(function (r) { return r.FiscalYear === fy; }), na, fyMonths_(fy), String(yr.EFSet), S), efSet: String(yr.EFSet), open: fyMonths_(fy).map(function (m) { return monthOpen_(m, S); }),
    cal: [0, 1, 2].map(function (j) { var c = calcPeriod_(master, months.slice(j * 12, j * 12 + 12), get, ef); return [c.scope['1'], c.scope['2'], c.scope['3']]; }),
    cars: vehicles_().filter(function (c) { return c.EndMonth !== VOID; }).map(carOut_), fuel: fuels_().filter(function (r) { return r.FiscalYear === fy && (r.Value !== '' || r.NoUse === 'TRUE'); }).map(fuelOut_)
  };
}
/** หน้าเว็บสร้างไฟล์เสร็จแล้ว: ลงประวัติ และถ้าเป็นปีงบปัจจุบัน นับเป็นการสำรองของเดือนนี้ */
function exportDone_(p, u, S, rid) {
  var fy = Number(exportYear_(p).FiscalYear), m = p.m === prevMonth_(thisMonth_()) ? p.m : thisMonth_(), key = BACKUP_ + '|' + m, isBk = fy === backupFy_(m) && u.Role !== 'VIEWER';
  withLock_(function () {
    var logs = auditRows_(u, 'EXPORT', [{ FiscalYear: fy, NewValue: isBk ? 'สำรองเดือน ' + m : '' }], rid);
    if (isBk && !read_('NotificationLogs').some(function (x) { return x.Key === key; })) commit_([{ t: 'NotificationLogs', o: { Key: key, SentAt: nowIso_(), Kind: BACKUP_, Month: m, UserID: u.UserID, Result: 'SAVED' }, old: null }], logs, rid); else append_('AuditLogs', logs);
  }); return { bk: backup_(records_()) };
}
/* ---------- นำเข้าไฟล์ Excel แบบ V7 ----------
 * หน้าเว็บอ่านไฟล์ในเครื่องผู้ใช้ ส่งมาเฉพาะค่าตัวเลข ไม่ส่งตัวไฟล์ · ทุกค่าที่นำเข้าเป็น "รอตรวจสอบ" และยังไม่นับในผล */
/** ลองคำนวณค่าจากไฟล์โดยไม่บันทึก: { m0, n, d: { รหัส: [ค่า n เดือน หรือ null] } } */
function importCheck_(p, u, S) {
  var m0 = String(p.m0 || ''), n = Number(p.n), d = p.d; if (!isMonth_(m0) || !(n >= 1 && n <= 60) || n !== Math.floor(n) || !d || typeof d !== 'object' || Array.isArray(d)) throw E_('BAD', 'รูปแบบข้อมูลไม่ถูกต้อง');
  var months = [], y = +m0.slice(0, 4), k = +m0.slice(5, 7); for (var j = 0; j < n; j++) { months.push(y + '-' + ('0' + k).slice(-2)); if (++k > 12) { k = 1; y++; } }
  var master = master_(), at = {}, inM = {}, mm = {}; months.forEach(function (m, i) { at[m] = i; inM[m] = 1; }); master.forEach(function (i) { mm[i.ItemID] = i; });
  Object.keys(d).forEach(function (id) {
    if (!Object.prototype.hasOwnProperty.call(mm, id) || !Array.isArray(d[id]) || d[id].length !== n) throw E_('BAD', 'รูปแบบข้อมูลไม่ถูกต้อง');
    d[id].forEach(function (v) { if (v === null || (mm[id].InputType === 'list' ? typeof v === 'string' && v.length < 60 : typeof v === 'number' && isFinite(v) && Math.abs(v) <= 1e12)) return; throw E_('BAD', 'รูปแบบข้อมูลไม่ถูกต้อง'); });
  });
  var types = animalTypes_('V7'), get = function (id, m) { // แบบเดียวกับ V7: ช่องว่างนับเป็น 0 ใช้เทียบกับสรุปในไฟล์เท่านั้น
    var v = Object.prototype.hasOwnProperty.call(d, id) ? d[id][at[m]] : null; if (v === null || (typeof v === 'string' && types.indexOf(v) < 0)) return { s: 'N' };
    return typeof v === 'string' ? { s: 'V', v: 0, t: v } : { s: 'V', v: v, t: '' };
  };
  var ef = efMap_('V7'), cut = function (c) { return { s: [c.scope['1'], c.scope['2'], c.scope['3']], e: c.emission }; }, cal = {};
  months.forEach(function (m) { (cal[+m.slice(0, 4) + 543] = cal[+m.slice(0, 4) + 543] || []).push(m); });
  var past = {}, cur = []; records_().forEach(function (r) {
    if (r.Status === ST.NONE && !inM[r.Month]) return; if (r.Status !== ST.NONE && Number(r.Value) > 0 && r.SourceType !== FUEL && !(hist_(r) && r.Status !== ST.OK)) (past[r.ItemID] = past[r.ItemID] || []).push(Number(r.Value));
    if (inM[r.Month]) cur.push({ m: r.Month, i: r.ItemID, v: r.Value === '' ? null : Number(r.Value), tx: String(r.ValueText || ''), st: r.Status, na: r.NoActivity === 'TRUE', src: r.SourceType, rev: r.Revision });
  });
  var med = {}; Object.keys(past).forEach(function (id) { if (past[id].length >= 3) med[id] = median_(past[id]); });
  return {
    months: months.map(function (m) { return { m: m, fy: fyOf_(m), open: monthOpen_(m, S), c: cut(calcPeriod_(master, [m], get, ef)) }; }),
    cal: Object.keys(cal).map(function (y) { var c = cut(calcPeriod_(master, cal[y], get, ef)); c.y = Number(y); c.n = cal[y].length; return c; }),
    cur: cur, med: med, na: Object.keys(naMap_(read_('ItemYearStatus'))), years: read_('FiscalYears').map(function (y) { return Number(y.FiscalYear); })
  };
}
/** บันทึกหนึ่งปีงบต่อครั้ง: { imp, name, hash, fy, list: [{ m, i, v | tx, rev, rep, cell, orig, why }] } · ส่งซ้ำด้วยรหัสเดิมไม่บันทึกซ้ำ */
function importSave_(p, u, S, rid) {
  var fy = Number(p.fy), imp = String(p.imp || ''), name = text_(p.name, 120), hash = String(p.hash || ''); if (!/^[0-9a-f]{12}$/.test(imp) || !/^[0-9a-f]{64}$/.test(hash) || fy !== Math.floor(fy) || !(fy >= OLD_FY)) throw E_('BAD', 'รูปแบบข้อมูลไม่ถูกต้อง');
  var list = listIn_(p, 1100), key = imp + '-' + fy;
  return withLock_(function () {
    var done = read_('ImportLogs').filter(function (r) { return r.ImportID === key; })[0]; if (done) return { saved: Number(done.Imported), same: Number(done.Skipped), again: true };
    openYear_(fy); var mm = {}, by = {}, na = naMap_(read_('ItemYearStatus')), cars = vehicles_(), types = animalTypes_('V7'), at = nowIso_(), seen = {}, ops = [], logs = [], conflict = [], same = 0, flagged = 0;
    read_('ActivityMaster').forEach(function (i) { mm[i.ItemID] = i; }); records_().forEach(function (r) { by[r.RecordID] = r; });
    list.forEach(function (x) {
      var m = String(x.m || ''), it = Object.prototype.hasOwnProperty.call(mm, x.i) ? mm[x.i] : null; if (!isMonth_(m) || fyOf_(m) !== fy) throw E_('BAD', 'เดือนไม่ตรงกับปีงบประมาณ'); if (!monthOpen_(m, S)) throw E_('EARLY', 'มีเดือนที่ยังไม่สิ้นสุด จึงยังนำเข้าไม่ได้');
      if (!it || !truthy_(it.Active) || it.InputType === 'auto') throw E_('BAD', 'ไม่พบรายการ ' + text_(x.i, 30)); var k = key_(fy, m, x.i), r = by[k], v = '', tx = ''; if (seen[k]) throw E_('BAD', 'มีรายการซ้ำในคำขอ'); seen[k] = 1;
      if (na[fy + '|' + x.i]) throw E_('BAD', it.ItemName + ': ปีนี้อนุมัติแล้วว่าไม่เกี่ยวข้อง');
      if (it.InputType === 'list') { tx = text_(x.tx, 40); if (types.indexOf(tx) < 0) throw E_('BAD', it.ItemName + ': เลือกจากรายการเท่านั้น'); } else { if (typeof x.v !== 'number') throw E_('BAD', it.ItemName + ': ไม่มีตัวเลข'); v = numIn_(x.v, it.ItemName); }
      var live = r && r.Status !== ST.NONE; if (live && !tx && (r.NoActivity === 'TRUE' ? v === 0 : r.Value !== '' && Number(r.Value) === v) || live && tx && String(r.ValueText) === tx) { same++; return; }
      if (FUEL_ITEMS_[x.i] && (live ? r.SourceType === FUEL : inService_(cars, x.i, m).length > 0)) throw E_('LOCKED', it.ItemName + ': เดือนนี้กรอกแยกคันในแท็บน้ำมัน');
      if (live && r.Status === ST.OK) throw E_('LOCKED', it.ItemName + ': ตรวจสอบแล้ว ต้องให้ Admin ปลดล็อกก่อน');
      if ((r ? r.Revision : 0) !== (Number(x.rev) || 0) || (live && x.rep !== true)) { conflict.push(k); return; }
      var o = live || r ? copy_(r) : { RecordID: k, FiscalYear: fy, CalendarYear: +m.slice(0, 4), Month: m, ItemID: it.ItemID, Unit: it.Unit, Revision: 0, Status: ST.NONE, Value: '' }, os = o.Status, ov = valStr_(o), cell = text_(x.cell, 60), why = text_(x.why, 300);
      ['NoActivityBy', 'NoActivityAt', 'VerifiedBy', 'VerifiedAt', 'UnlockedBy', 'UnlockReason'].forEach(function (h) { o[h] = ''; });
      if (!live) { o.RecordedBy = u.UserID; o.RecordedAt = at; } o.Value = v; o.ValueText = tx; o.NoActivity = 'FALSE'; o.Status = ST.PEND; o.SubmittedBy = u.UserID; o.SubmittedAt = at; o.UpdatedBy = u.UserID; o.UpdatedAt = at; o.Remark = why; o.SourceType = HIST; o.SourceRef = key + ' ' + cell; o.Revision = (Number(o.Revision) || 0) + 1;
      ops.push({ t: 'MonthlyRecords', o: o, old: r || null });
      if (live) logs.push({ Action: 'IMPORT_REPLACE', FiscalYear: fy, Month: m, ItemID: it.ItemID, OldValue: ov, NewValue: valStr_(o), OldStatus: os, NewStatus: o.Status, Reason: 'นำเข้าจาก ' + name });
      if (why) { flagged++; ops.push({ t: 'HistoricalRaw', o: { Key: key + '|' + m + '|' + it.ItemID, ImportID: key, SourceSheet: it.SourceSheet, SourceCell: cell, ItemID: it.ItemID, Month: m, OriginalValue: text_(x.orig === undefined ? tx || v : x.orig, 60), ProposedValue: String(tx || v), Reason: why }, old: null }); }
    });
    if (conflict.length) throw E_('CONFLICT', 'มีคนบันทึก ' + conflict.length + ' ช่องหลังจากที่ตรวจไฟล์ เลือกไฟล์ใหม่แล้วตรวจอีกครั้ง');
    var n = ops.filter(function (x) { return x.t === 'MonthlyRecords'; }).length;
    ops.push({ t: 'ImportLogs', o: { ImportID: key, SourceName: name, FileHash: hash, MappingVersion: 'V7', ImportedBy: u.UserID, ImportedAt: at, RowsRead: list.length, Imported: n, Flagged: flagged, Skipped: same, Status: 'DONE' }, old: null });
    logs.push({ Action: 'IMPORT', FiscalYear: fy, NewValue: n + ' ค่า', NewStatus: ST.PEND, Reason: name + ' (' + key + ')' });
    commit_(ops, auditRows_(u, 'IMPORT', logs, rid), rid); return { saved: n, same: same };
  });
}
/** เปลี่ยนสถานะหลายรายการ: list = [{ m, i, rev }] */
function changeStatus_(p, u, rid, action, from, fn, why, did) {
  var list = listIn_(p, 1000), seen = {};
  return withLock_(function () {
    var by = {}, done = [], ops = [], logs = [], at = nowIso_(); records_().forEach(function (r) { by[r.RecordID] = r; });
    var yrs = {}; list.forEach(function (x) { if (isMonth_(x.m)) yrs[fyOf_(x.m)] = 1; }); Object.keys(yrs).forEach(openYear_);
    list.forEach(function (x) {
      if (!isMonth_(x.m)) throw E_('BAD', 'เดือนไม่ถูกต้อง'); var k = key_(fyOf_(x.m), x.m, x.i), r = by[k]; if (seen[k]) return; seen[k] = 1;
      if (!r) throw E_('BAD', 'ไม่พบข้อมูลที่เลือก');
      if (r.Revision === Number(x.rev) + 1 && did(r)) { done.push(r); return; } // ส่งซ้ำหลังเน็ตหลุด: ทำไปแล้ว
      if (r.Revision !== Number(x.rev)) throw E_('CONFLICT', 'ข้อมูลเปลี่ยนหลังจากที่เปิดหน้านี้ โหลดใหม่แล้วตรวจอีกครั้ง', [recOut_(r)]);
      if (from.indexOf(r.Status) < 0) throw E_('BAD', 'บางรายการอยู่ในสถานะที่ทำขั้นนี้ไม่ได้ โหลดหน้าใหม่');
      var o = copy_(r); fn(o, at); o.Revision++; ops.push({ t: 'MonthlyRecords', o: o, old: r }); done.push(o);
      logs.push({ FiscalYear: r.FiscalYear, Month: r.Month, ItemID: r.ItemID, OldValue: valStr_(r), NewValue: valStr_(o), OldStatus: r.Status, NewStatus: o.Status, Reason: why || '' });
    });
    commit_(ops, auditRows_(u, action, logs, rid), rid); return { saved: done.length, recs: done.map(recOut_) };
  });
}
function submit_(p, u, S, rid) { return changeStatus_(p, u, rid, 'SUBMIT', [ST.REC, ST.NA], function (o, at) { o.Status = ST.PEND; o.SubmittedBy = u.UserID; o.SubmittedAt = at; }, '', function (r) { return r.Status === ST.PEND && r.SubmittedBy === u.UserID; }); }
function verify_(p, u, S, rid) { return changeStatus_(p, u, rid, 'VERIFY', [ST.REC, ST.NA, ST.PEND], function (o, at) { o.Status = ST.OK; o.VerifiedBy = u.UserID; o.VerifiedAt = at; o.UnlockedBy = ''; o.UnlockReason = ''; }, '', function (r) { return r.Status === ST.OK && r.VerifiedBy === u.UserID; }); }
function unlock_(p, u, S, rid) { var why = reason_(p.reason, true); return changeStatus_(p, u, rid, 'UNLOCK', [ST.OK], function (o) { o.Status = hist_(o) ? ST.PEND : o.NoActivity === 'TRUE' ? ST.NA : ST.REC; o.VerifiedBy = ''; o.VerifiedAt = ''; o.UnlockedBy = u.UserID; o.UnlockReason = why; }, why, function (r) { return (r.Status === ST.REC || r.Status === ST.NA || r.Status === ST.PEND) && r.UnlockedBy === u.UserID && r.UnlockReason === why; }); }

/* ---------- แท็บน้ำมัน: กรอกแยกคัน แล้วรวมเข้า Scope 1 ให้เอง ---------- */
function vehicles_() { return read_('Vehicles').map(function (c) { c.Revision = Number(c.Revision) || 0; c.StartMonth = String(c.StartMonth); c.EndMonth = String(c.EndMonth || ''); return c; }).sort(function (a, b) { return a.SortOrder - b.SortOrder; }); }
function fuels_() { return read_('FuelRecords').map(function (r) { r.FiscalYear = Number(r.FiscalYear); r.Month = String(r.Month); r.Revision = Number(r.Revision) || 0; r.NoUse = truthy_(r.NoUse) ? 'TRUE' : 'FALSE'; return r; }); }
var VOID = '0000-00'; // การ์ดที่เพิ่มผิดและไม่มีข้อมูล: ซ่อน แต่ประวัติยังอยู่
function serves_(c, m) { return c.StartMonth <= m && (!c.EndMonth || m <= c.EndMonth); }
function inService_(cars, item, m) { return cars.filter(function (c) { return c.FuelItem === item && serves_(c, m); }); }
function carOut_(c) { return { id: c.VehicleID, kd: c.Kind, nm: String(c.Name), pl: String(c.Plate), f: c.FuelItem, s: c.StartMonth, e: c.EndMonth, ph: Number(c.PhotoRev) || 0, rev: c.Revision }; }
function fuelOut_(r) { return { m: r.Month, c: r.VehicleID, f: r.FuelItem, v: r.Value === '' ? null : Number(r.Value), nu: r.NoUse === 'TRUE', rm: String(r.Remark || ''), by: r.UpdatedBy || r.RecordedBy, at: String(r.UpdatedAt || r.RecordedAt), rev: r.Revision }; }

/**
 * ยอดของรายการเชื้อเพลิงหนึ่งเดือน = ผลรวมทุกคันที่ใช้งานในเดือนนั้น
 * ถ้ายังขาดแม้คันเดียว ยอดรวมต้องเป็น "ยังไม่บันทึก" ไม่ใช่ยอดบางส่วน
 */
function fuelTotal_(cars, fuels, item, m) {
  var need = inService_(cars, item, m), by = {}, sum = 0, miss = 0, odd = false; fuels.forEach(function (r) { if (r.Month === m) by[r.VehicleID] = r; });
  need.forEach(function (c) { var r = by[c.VehicleID]; if (!r || r.Value === '') miss++; else { sum += Number(r.Value); if (r.Flag === 'ODD') odd = true; } });
  return { n: need.length, miss: miss, odd: odd, v: need.length && !miss ? Math.round(sum * 1e6) / 1e6 : '' };
}
/** เตรียมแถว MonthlyRecords ให้ตรงกับผลรวม · คืน null ถ้าไม่ต้องเปลี่ยน */
function fuelSync_(u, cars, fuels, recBy, item, m, unit, why) {
  var fy = fyOf_(m), k = key_(fy, m, item), r = recBy[k], t = fuelTotal_(cars, fuels, item, m), live = r && r.Status !== ST.NONE, at = nowIso_();
  if (live && r.SourceType !== FUEL) return null; // เดือนที่บันทึกเป็นยอดรวมทั้ง รพ. คงไว้ ไม่กระจายรายคัน
  if (live ? String(r.Value) === String(t.v) && !(t.odd && r.Status === ST.REC) : t.v === '') return null;
  if (r && r.Status === ST.OK) throw E_('LOCKED', 'ยอดน้ำมันเดือนนี้ตรวจสอบแล้ว ต้องให้ Admin ปลดล็อกก่อน');
  var o = r ? copy_(r) : { RecordID: k, FiscalYear: fy, CalendarYear: +m.slice(0, 4), Month: m, ItemID: item, Unit: unit, RecordedBy: u.UserID, RecordedAt: at, Revision: 0, Status: ST.NONE, Value: '' }, os = o.Status, ov = str_(o.Value);
  ['ValueText', 'NoActivityBy', 'NoActivityAt', 'SubmittedBy', 'SubmittedAt', 'VerifiedBy', 'VerifiedAt'].forEach(function (h) { o[h] = ''; });
  o.NoActivity = 'FALSE'; o.Value = t.v; o.Status = t.v === '' ? ST.NONE : t.odd ? ST.PEND : ST.REC; if (t.odd && t.v !== '') { o.SubmittedBy = u.UserID; o.SubmittedAt = at; } o.SourceType = FUEL; o.SourceRef = t.v === '' ? '' : 'รวม ' + t.n + ' คัน/เครื่อง'; o.UpdatedBy = u.UserID; o.UpdatedAt = at; o.Revision = (Number(o.Revision) || 0) + 1;
  return { op: { t: 'MonthlyRecords', o: o, old: r || null }, log: { Action: 'FUEL_SUM', FiscalYear: fy, Month: m, ItemID: item, OldValue: ov, NewValue: str_(t.v), OldStatus: os, NewStatus: o.Status, Reason: why || '' } };
}
/** fuelSave: { month, list:[{ c, v | null, nu, rm, rev }], reason, okOdd } */
function fuelSave_(p, u, S, rid) {
  var m = String(p.month || ''); if (!isMonth_(m)) throw E_('BAD', 'เดือนไม่ถูกต้อง'); var fy = fyOf_(m); if (fy < FIRST_FY) throw E_('LOCKED', 'ข้อมูลย้อนหลังแก้ไขผ่านหน้านี้ไม่ได้');
  if (!monthOpen_(m, S)) throw E_('EARLY', 'เดือนนี้ยังไม่สิ้นสุด จึงยังบันทึกไม่ได้'); var list = listIn_(p), why = reason_(p.reason);
  return withLock_(function () {
    openYear_(fy);
    var cars = vehicles_(), fuels = fuels_(), car = {}, cur = {}, recBy = {}, unit = {}, seen = {}, odd = [], conflict = [], need = [], ops = [], logs = [], hit = {}, at = nowIso_(), out = [];
    cars.forEach(function (c) { car[c.VehicleID] = c; }); var na = naMap_(read_('ItemYearStatus'), true); fuels.forEach(function (r) { cur[r.FuelID] = r; }); records_().forEach(function (r) { recBy[r.RecordID] = r; }); var off = {}; read_('ActivityMaster').forEach(function (i) { unit[i.ItemID] = i.Unit; if (!truthy_(i.Active)) off[i.ItemID] = 1; });
    list.forEach(function (x) {
      var c = car[x.c]; if (!c || !serves_(c, m)) throw E_('BAD', 'ไม่พบรถหรือเครื่องที่ใช้งานในเดือนนี้'); if (seen[x.c]) throw E_('BAD', 'มีรายการซ้ำในคำขอ'); seen[x.c] = 1;
      if (off[c.FuelItem]) throw E_('BAD', c.Name + ': Admin ปิดเชื้อเพลิงชนิดนี้ไว้');
      if (na[fy + '|' + c.FuelItem]) throw E_('BAD', c.Name + ': ปีนี้เสนอหรืออนุมัติไว้ว่าไม่ใช้เชื้อเพลิงชนิดนี้ ให้ Admin นำกลับมาใช้ก่อน');
      var nu = x.nu === true, v = nu ? 0 : x.v === null || x.v === undefined || x.v === '' ? '' : numIn_(x.v, c.Name), rm = text_(x.rm, 300), k = key_(fy, m, x.c), r = cur[k], old = r && r.Value !== '';
      if (old ? v !== '' && Number(r.Value) === v && (r.NoUse === 'TRUE') === nu && String(r.Remark || '') === rm : v === '') return; // ส่งซ้ำ: ไม่นับซ้ำ
      var tot = recBy[key_(fy, m, c.FuelItem)];
      if (tot && tot.Status === ST.OK) throw E_('LOCKED', c.Name + ': ยอดน้ำมันเดือนนี้ตรวจสอบแล้ว ต้องให้ Admin ปลดล็อกก่อน');
      if (tot && tot.Status !== ST.NONE && tot.SourceType !== FUEL) throw E_('LOCKED', c.Name + ': เดือนนี้บันทึกเป็นยอดรวมทั้ง รพ. ไว้แล้ว ถ้าจะแยกคัน ให้ล้างยอดรวมใน Scope 1 ก่อน');
      if ((r ? r.Revision : 0) !== (Number(x.rev) || 0)) { conflict.push(r ? fuelOut_(r) : { c: x.c, rev: 0 }); return; }
      if (old && Number(r.Value) !== v && !why) need.push(c.Name);
      var isOdd = false;
      if (v > 0) { var past = fuels.filter(function (q) { return q.VehicleID === x.c && q.Month < m && Number(q.Value) > 0; }).sort(function (a, b) { return a.Month < b.Month ? 1 : -1; }).slice(0, 12).map(function (q) { return Number(q.Value); }); if (past.length >= 3) { var md = median_(past); if (v > md * Number(S.ODD_HIGH) || v < md * Number(S.ODD_LOW)) { isOdd = true; odd.push({ i: x.c, nm: c.Name, v: v, md: md }); } } }
      var o = r ? copy_(r) : { FuelID: k, FiscalYear: fy, Month: m, VehicleID: x.c, FuelItem: c.FuelItem, Unit: unit[c.FuelItem], RecordedBy: u.UserID, RecordedAt: at, Revision: 0, Value: '' }, ov = str_(o.Value);
      o.Value = v; o.NoUse = nu ? 'TRUE' : 'FALSE'; o.Remark = rm; o.Flag = isOdd ? 'ODD' : ''; o.UpdatedBy = u.UserID; o.UpdatedAt = at; o.Revision++;
      ops.push({ t: 'FuelRecords', o: o, old: r || null }); out.push(o); hit[c.FuelItem] = 1;
      logs.push({ Action: r ? 'FUEL_UPDATE' : 'FUEL_CREATE', FiscalYear: fy, Month: m, ItemID: c.FuelItem, VehicleID: x.c, OldValue: ov, NewValue: str_(v), Reason: [why, isOdd ? 'ยืนยันค่าที่ต่างจากปกติ' : ''].filter(Boolean).join(' · ') });
    });
    if (conflict.length) throw E_('CONFLICT', 'มีคนแก้ข้อมูลนี้ก่อนหน้าแล้ว ' + conflict.length + ' รายการ โหลดค่าล่าสุดก่อนบันทึก', conflict);
    if (need.length) throw E_('REASON', 'แก้ข้อมูลเดิม ' + need.length + ' รายการ กรุณาระบุเหตุผล', need);
    if (odd.length && p.okOdd !== true) throw E_('ODD', 'มีค่าที่ต่างจากเดือนก่อน ๆ มาก กรุณาตรวจหน่วยและจำนวนหลัก', odd);
    if (!ops.length) return { saved: 0 };
    var next = fuels.filter(function (r) { return !out.some(function (o) { return o.FuelID === r.FuelID; }); }).concat(out);
    Object.keys(hit).forEach(function (it) { var z = fuelSync_(u, cars, next, recBy, it, m, unit[it], why); if (z) { ops.push(z.op); logs.push(z.log); } });
    commit_(ops, auditRows_(u, 'FUEL_UPDATE', logs, rid), rid); return { saved: out.length };
  });
}
/** การ์ดรถ/เครื่อง: ชนิดน้ำมันเปลี่ยนไม่ได้เมื่อมีข้อมูลแล้ว · เลิกใช้ = ใส่เดือนสุดท้าย ไม่ลบประวัติ */
function vehicleSave_(p, u, S, rid) {
  var x = p.car || {}, nm = text_(x.nm, 60), pl = text_(x.pl, 30), f = String(x.f), s = String(x.s || ''), e = String(x.e || ''), nid = typeof x.nid === 'string' && /^V[0-9a-f]{12}$/.test(x.nid) ? x.nid : '';
  if (p['void'] === true) return vehicleVoid_(x, u, rid);
  if (!nm) throw E_('BAD', 'กรุณาใส่ชื่อรถหรือเครื่อง'); if (!Object.prototype.hasOwnProperty.call(FUEL_ITEMS_, f)) throw E_('BAD', 'กรุณาเลือกชนิดน้ำมัน');
  if (!isMonth_(s) || fyOf_(s) < FIRST_FY) throw E_('BAD', 'เดือนที่เริ่มกรอกต้องตั้งแต่ ต.ค. 2569'); if (e && (!isMonth_(e) || e < s)) throw E_('BAD', 'เดือนสุดท้ายที่ใช้ต้องไม่ก่อนเดือนที่เริ่ม');
  var id = withLock_(function () {
    var cars = vehicles_(), old = x.id ? cars.filter(function (c) { return c.VehicleID === x.id; })[0] : null, fuels = fuels_(), recs = records_(), recBy = {}, unit = {}; if (x.id && (!old || old.EndMonth === VOID)) throw E_('BAD', 'ไม่พบการ์ดนี้');
    if (!old && nid) { var again = cars.filter(function (c) { return c.VehicleID === nid; })[0]; if (again) { if (again.CreatedBy !== u.UserID) throw E_('BAD', 'เพิ่มการ์ดไม่สำเร็จ ลองใหม่'); return nid; } } // ส่งซ้ำหลังเน็ตหลุด
    if (old && old.Revision !== Number(x.rev)) throw E_('CONFLICT', 'มีคนแก้การ์ดนี้ก่อนหน้าแล้ว โหลดใหม่ก่อน');
    if (pl && cars.some(function (c) { return (!old || c.VehicleID !== old.VehicleID) && !c.EndMonth && String(c.Plate).replace(/\s/g, '') === pl.replace(/\s/g, ''); })) throw E_('BAD', 'มีทะเบียนนี้แล้ว');
    var mine = fuels.filter(function (r) { return old && r.VehicleID === old.VehicleID && r.Value !== ''; });
    if (old && old.FuelItem !== f && fuels.some(function (r) { return r.VehicleID === old.VehicleID; })) throw E_('BAD', 'คันนี้มีข้อมูลน้ำมันแล้ว ถ้าเปลี่ยนชนิดน้ำมัน ให้เลิกใช้การ์ดเดิมแล้วเพิ่มการ์ดใหม่');
    var o = old ? copy_(old) : { VehicleID: nid || 'V' + Utilities.getUuid().replace(/-/g, '').slice(0, 12), PhotoRev: 0, SortOrder: (cars.length + 1) * 10, CreatedBy: u.UserID, CreatedAt: nowIso_(), Revision: 0 };
    o.Kind = FUEL_ITEMS_[f]; o.Name = nm; o.Plate = pl; o.FuelItem = f; o.StartMonth = s; o.EndMonth = e; o.UpdatedBy = u.UserID; o.UpdatedAt = nowIso_(); o.Revision++;
    if (mine.some(function (r) { return !serves_(o, r.Month); })) throw E_('BAD', 'มีข้อมูลน้ำมันอยู่นอกช่วงเดือนที่ใช้งาน');
    recs.forEach(function (r) {
      recBy[r.RecordID] = r;
      if (r.ItemID === f && r.SourceType === FUEL && r.Status !== ST.NONE && serves_(o, r.Month) && (!old || old.FuelItem !== f || !serves_(old, r.Month))) throw E_('BAD', 'ยอดน้ำมันเดือน ' + r.Month.slice(5) + '/' + (+r.Month.slice(0, 4) + 543) + ' รวมครบแล้ว ให้เลือกเดือนเริ่มหลังจากนั้น');
    });
    read_('ActivityMaster').forEach(function (i) { unit[i.ItemID] = i.Unit; if (i.ItemID === f && !truthy_(i.Active)) throw E_('BAD', 'Admin ปิดเชื้อเพลิงชนิดนี้ไว้ ให้เปิดในหน้าตั้งค่าก่อน'); });
    var na = naMap_(read_('ItemYearStatus'), true); Object.keys(na).forEach(function (k) { var a = k.split('|'); if (a[1] === f && fyMonths_(+a[0]).some(function (m) { return serves_(o, m); })) throw E_('BAD', 'ปีงบ ' + a[0] + ' เสนอหรืออนุมัติไว้ว่าไม่ใช้เชื้อเพลิงชนิดนี้ ให้ Admin นำกลับมาใช้ก่อน'); });
    var next = cars.filter(function (c) { return !old || c.VehicleID !== old.VehicleID; }).concat([o]), ops = [{ t: 'Vehicles', o: o, old: old }], d = function (c) { return c ? [c.Name, c.Plate, c.FuelItem, c.StartMonth, c.EndMonth].join(' / ') : ''; };
    var logs = [{ Action: old ? 'VEHICLE_UPDATE' : 'VEHICLE_CREATE', ItemID: f, VehicleID: o.VehicleID, OldValue: d(old), NewValue: d(o) }], months = {}; fuels.forEach(function (r) { if (r.FuelItem === f || (old && r.FuelItem === old.FuelItem)) months[r.FuelItem + '|' + r.Month] = 1; });
    Object.keys(months).forEach(function (k) { var a = k.split('|'), z = fuelSync_(u, next, fuels, recBy, a[0], a[1], unit[a[0]], 'เปลี่ยนรายการรถ'); if (z) { openYear_(fyOf_(a[1])); ops.push(z.op); logs.push(z.log); } }); // เลิกใช้คันที่ค้าง → เดือนนั้นอาจครบ
    commit_(ops, auditRows_(u, 'VEHICLE_UPDATE', logs, rid), rid); return o.VehicleID;
  });
  return { id: id };
}
/** เอาการ์ดที่เพิ่มผิดออก: ได้เฉพาะการ์ดที่ไม่เคยมีข้อมูลน้ำมัน */
function vehicleVoid_(x, u, rid) {
  return withLock_(function () {
    var cars = vehicles_(), old = cars.filter(function (c) { return c.VehicleID === x.id; })[0], fuels = fuels_(), recBy = {}, unit = {}, months = {}; if (!old) throw E_('BAD', 'ไม่พบการ์ดนี้');
    if (old.EndMonth === VOID) return { id: old.VehicleID }; if (old.Revision !== Number(x.rev)) throw E_('CONFLICT', 'มีคนแก้การ์ดนี้ก่อนหน้าแล้ว โหลดใหม่ก่อน');
    if (fuels.some(function (r) { return r.VehicleID === old.VehicleID; })) throw E_('BAD', 'การ์ดนี้มีข้อมูลน้ำมันแล้ว ให้ใส่เดือนสุดท้ายที่ใช้แทน');
    var o = copy_(old); o.EndMonth = VOID; o.UpdatedBy = u.UserID; o.UpdatedAt = nowIso_(); o.Revision++;
    records_().forEach(function (r) { recBy[r.RecordID] = r; }); read_('ActivityMaster').forEach(function (i) { unit[i.ItemID] = i.Unit; }); fuels.forEach(function (r) { if (r.FuelItem === old.FuelItem) months[r.Month] = 1; });
    var next = cars.filter(function (c) { return c.VehicleID !== old.VehicleID; }), ops = [{ t: 'Vehicles', o: o, old: old }], logs = [{ Action: 'VEHICLE_VOID', ItemID: old.FuelItem, VehicleID: old.VehicleID, OldValue: old.Name }];
    Object.keys(months).forEach(function (m) { var z = fuelSync_(u, next, fuels, recBy, old.FuelItem, m, unit[old.FuelItem], 'เอาการ์ดที่เพิ่มผิดออก'); if (z) { openYear_(fyOf_(m)); ops.push(z.op); logs.push(z.log); } });
    commit_(ops, auditRows_(u, 'VEHICLE_VOID', logs, rid), rid); return { id: old.VehicleID };
  });
}
/** รูปรถเก็บในชีต VehiclePhotos (ไม่มีลิงก์สาธารณะ) หน้าเว็บย่อรูปก่อนส่ง · 1 เซลล์รับได้ 50,000 ตัวอักษร */
function photoSave_(p, u, S, rid) {
  var b = String(p.jpeg || ''); if (b && (b.length > 48000 || b.length % 4 || !/^\/9j\/[A-Za-z0-9+\/]+={0,2}$/.test(b))) throw E_('BAD', 'รูปใหญ่เกินไปหรือไม่ใช่ไฟล์รูปที่ใช้ได้');
  var rev = withLock_(function () {
    var c = vehicles_().filter(function (v) { return v.VehicleID === p.id && v.EndMonth !== VOID; })[0]; if (!c) throw E_('BAD', 'ไม่พบการ์ดนี้');
    var old = read_('VehiclePhotos').filter(function (r) { return r.VehicleID === p.id; })[0] || null, n = Date.now(), o = { VehicleID: p.id, PhotoRev: n, Jpeg: b, UpdatedBy: u.UserID, UpdatedAt: nowIso_() }; if (old) o._r = old._r;
    var d = copy_(c); d.PhotoRev = b ? n : 0;
    commit_([{ t: 'VehiclePhotos', o: o, old: old }, { t: 'Vehicles', o: d, old: c }], auditRows_(u, b ? 'PHOTO_SAVE' : 'PHOTO_REMOVE', [{ VehicleID: p.id, ItemID: c.FuelItem }], rid), rid); return d.PhotoRev;
  });
  return { ph: rev };
}
function photos_(p) {
  var want = {}; listIn_({ list: p.ids }, 60).forEach(function (i) { want[i] = 1; });
  return { list: read_('VehiclePhotos').filter(function (r) { return want[r.VehicleID] && r.Jpeg; }).map(function (r) { return { id: r.VehicleID, ph: Number(r.PhotoRev), jpeg: String(r.Jpeg) }; }) };
}

/* ---------- รายการที่ไม่เกี่ยวข้องทั้งปี: ENV เสนอ → Admin อนุมัติ ---------- */
/** เหตุที่ตั้งรายการนี้เป็นไม่เกี่ยวข้องไม่ได้: มีข้อมูล หรือมีรถใช้อยู่ · ใช้ทั้งตอนเสนอและตอนอนุมัติ */
function naBlock_(fy) {
  var used = {}, cars = vehicles_(), ms = fyMonths_(fy); records_().forEach(function (r) { if (r.FiscalYear === fy && r.Status !== ST.NONE && r.NoActivity !== 'TRUE' && (Number(r.Value) > 0 || r.ValueText)) used[r.ItemID] = 1; });
  return function (id, name) {
    if (used[id]) throw E_('BAD', name + ': ปีนี้มีข้อมูลบันทึกแล้ว จึงตั้งเป็นไม่เกี่ยวข้องไม่ได้');
    if (FUEL_ITEMS_[id] && cars.some(function (c) { return c.FuelItem === id && ms.some(function (m) { return serves_(c, m); }); })) throw E_('BAD', name + ': มีรถหรือเครื่องที่ใช้อยู่ในแท็บน้ำมัน');
  };
}
function naPropose_(p, u, S, rid) {
  var fy = Number(p.fy), why = reason_(p.reason, true), list = listIn_(p); if (!(fy >= OLD_FY)) throw E_('BAD', 'ปีงบประมาณไม่ถูกต้อง');
  return withLock_(function () {
    openYear_(fy); var mm = {}, cur = {}, ops = [], logs = [], at = nowIso_(), chk = naBlock_(fy);
    read_('ActivityMaster').forEach(function (i) { mm[i.ItemID] = i; }); read_('ItemYearStatus').forEach(function (r) { cur[r.Key] = r; });
    list.forEach(function (id) {
      var it = typeof id === 'string' && Object.prototype.hasOwnProperty.call(mm, id) ? mm[id] : null; if (!it || it.InputType === 'auto') throw E_('BAD', 'ไม่พบรายการ'); chk(id, it.ItemName);
      var k = fy + '|' + id, r = cur[k]; if (r && (r.State === 'APPROVED' || r.State === 'PROPOSED')) return;
      var o = r ? copy_(r) : { Key: k, FiscalYear: fy, ItemID: id }; o.State = 'PROPOSED'; o.Reason = why; o.ProposedBy = u.UserID; o.ProposedAt = at; o.DecidedBy = ''; o.DecidedAt = ''; o.DecisionNote = '';
      cur[k] = o; ops.push({ t: 'ItemYearStatus', o: o, old: r || null }); logs.push({ FiscalYear: fy, ItemID: id, OldStatus: r ? r.State : '', NewStatus: 'PROPOSED', Reason: why });
    });
    commit_(ops, auditRows_(u, 'NA_PROPOSE', logs, rid), rid); return { saved: logs.length };
  });
}
/** Admin: ok=true อนุมัติ, ok=false ไม่อนุมัติหรือยกเลิกที่เคยอนุมัติ (ต้องมีเหตุผล) */
function naDecide_(p, u, S, rid) {
  var fy = Number(p.fy), list = listIn_(p), yes = p.yes === true, note = reason_(p.reason, !yes); if (!(fy >= OLD_FY)) throw E_('BAD', 'ปีงบประมาณไม่ถูกต้อง');
  return withLock_(function () {
    openYear_(fy); var cur = {}, nm = {}, seen = {}, ops = [], logs = [], at = nowIso_(), chk = yes ? naBlock_(fy) : null, to = yes ? 'APPROVED' : 'REJECTED';
    read_('ItemYearStatus').forEach(function (r) { cur[r.Key] = r; }); read_('ActivityMaster').forEach(function (i) { nm[i.ItemID] = i.ItemName; });
    list.forEach(function (id) {
      if (seen[id]) return; seen[id] = 1; var r = cur[fy + '|' + id]; if (r && r.State === to && r.DecidedBy === u.UserID) return; // ส่งซ้ำ
      if (!r || (yes ? r.State !== 'PROPOSED' : r.State === 'REJECTED')) throw E_('BAD', 'บางรายการเปลี่ยนสถานะไปแล้ว โหลดหน้าใหม่'); if (yes) chk(r.ItemID, nm[r.ItemID]);
      var o = copy_(r); o.State = to; o.DecidedBy = u.UserID; o.DecidedAt = at; o.DecisionNote = note; ops.push({ t: 'ItemYearStatus', o: o, old: r }); logs.push({ FiscalYear: fy, ItemID: r.ItemID, OldStatus: r.State, NewStatus: to, Reason: note || r.Reason });
    });
    commit_(ops, auditRows_(u, 'NA_DECIDE', logs, rid), rid); return { saved: logs.length };
  });
}

/* ---------- Admin ---------- */
function users_() { return { users: read_('Users').map(function (x) { return { id: x.UserID, email: x.Email, name: String(x.Name), role: x.Role, st: x.Status, rv: Number(x.SessionVersion) || 0, last: String(x.LastLogin) }; }) }; }
function userSave_(p, u, S, rid) {
  var x = p.user || {}, e = mail_(x.email), name = text_(x.name, 80), role = String(x.role), st = x.active === false ? 'DISABLED' : 'ACTIVE';
  if (!name) throw E_('BAD', 'กรุณาใส่ชื่อ'); if (!Object.prototype.hasOwnProperty.call(ROLES_, role)) throw E_('BAD', 'บทบาทไม่ถูกต้อง');
  withLock_(function () {
    var all = read_('Users'), old = x.id ? all.filter(function (y) { return y.UserID === x.id; })[0] : null; if (x.id && !old) throw E_('BAD', 'ไม่พบผู้ใช้');
    if (old && String(old.Email).toLowerCase() !== e) throw E_('BAD', 'เปลี่ยนอีเมลของผู้ใช้เดิมไม่ได้ ให้ปิดบัญชีนี้แล้วเพิ่มผู้ใช้ใหม่ ประวัติจะได้ไม่ปนกัน');
    if (old && x.rv !== (Number(old.SessionVersion) || 0)) throw E_('CONFLICT', 'มีคนแก้ผู้ใช้นี้ก่อนหน้าแล้ว โหลดใหม่แล้วตรวจอีกครั้ง');
    if (all.some(function (y) { return String(y.Email).toLowerCase() === e && (!old || y.UserID !== old.UserID); })) throw E_('BAD', 'มีอีเมลนี้แล้ว');
    if (old && old.Role === 'ADMIN' && old.Status === 'ACTIVE' && (role !== 'ADMIN' || st !== 'ACTIVE') && all.filter(function (y) { return y.Role === 'ADMIN' && y.Status === 'ACTIVE'; }).length < 2) throw E_('BAD', 'ต้องมี Admin ที่ใช้งานได้อย่างน้อย 1 คน');
    var o = old ? copy_(old) : { UserID: 'U' + Utilities.getUuid().slice(0, 8), SessionVersion: 0, CreatedAt: nowIso_(), CreatedBy: u.UserID, LastLogin: '' }, d = function (y) { return [y.Name, y.Role, y.Status].join(' / '); };
    if (old && (old.Role !== role || old.Status !== st || x.kick === true)) o.SessionVersion = (Number(old.SessionVersion) || 0) + 1; // บังคับเข้าระบบใหม่ทุกเครื่อง เครื่องที่จำไว้ก็ใช้ไม่ได้
    o.Email = e; o.Name = name; o.Role = role; o.Status = st;
    commit_([{ t: 'Users', o: o, old: old }], auditRows_(u, old ? 'USER_UPDATE' : 'USER_CREATE', [{ OldValue: old ? d(old) : '', NewValue: d(o), Reason: o.UserID + (old && x.kick === true ? ' ให้ทุกเครื่องเข้าใหม่' : '') }], rid), rid);
  });
  return users_();
}
function itemSave_(p, u, S, rid) { // ชื่อ หน่วย และสูตรตรงตาม Excel จึงแก้ผ่านหน้าเว็บไม่ได้
  withLock_(function () {
    var r = read_('ActivityMaster').filter(function (i) { return i.ItemID === p.i; })[0]; if (!r || r.InputType === 'auto') throw E_('BAD', 'ไม่พบรายการที่แก้ได้');
    var o = copy_(r), why = reason_(p.reason, true), d = function (y) { return [y.Active, y.Required, y.OwnerUnit].join(' / '); }; o.Active = p.ac === true ? 'TRUE' : 'FALSE'; o.Required = p.rq === true ? 'TRUE' : 'FALSE'; o.OwnerUnit = text_(p.ow, 60);
    if (truthy_(r.Active) && o.Active === 'FALSE' && (records_().some(function (q) { return q.ItemID === r.ItemID && q.Status !== ST.NONE; }) || vehicles_().some(function (c) { return c.FuelItem === r.ItemID && c.EndMonth !== VOID; }))) throw E_('BAD', 'รายการนี้มีข้อมูลหรือมีรถใช้อยู่ ปิดแล้วผลเดิมจะหาย ถ้าปีนี้ไม่ใช้ ให้ตั้งเป็นไม่เกี่ยวข้องแทน');
    commit_([{ t: 'ActivityMaster', o: o, old: r }], auditRows_(u, 'ITEM_UPDATE', [{ ItemID: r.ItemID, OldValue: d(r), NewValue: d(o), Reason: why }], rid), rid);
  }); return {};
}
function settingSave_(p, u, S, rid) {
  var k = String(p.k), v = checkSetting_(k, p.v); if (v === null) throw E_('BAD', 'ค่าที่ตั้งไม่อยู่ในช่วงที่ใช้ได้');
  withLock_(function () {
    var r = read_('Settings').filter(function (x) { return x.Key === k; })[0]; if (!r) throw E_('BAD', 'ไม่พบการตั้งค่านี้'); var o = copy_(r); o.Value = v; o.UpdatedBy = u.UserID; o.UpdatedAt = nowIso_();
    commit_([{ t: 'Settings', o: o, old: r }], auditRows_(u, 'SETTING', [{ OldValue: r.Value, NewValue: v, Reason: k }], rid), rid);
  }); return { set: settings_() };
}
function yearAdd_(p, u, S, rid) { // เปิดปีถัดไปล่วงหน้าได้ไม่เกิน 1 ปี
  var fy = Number(p.fy); if (fy !== Math.floor(fy) || fy < FIRST_FY || fy > fyOf_(thisMonth_()) + 1) throw E_('BAD', 'เปิดล่วงหน้าได้ไม่เกิน 1 ปีงบ');
  withLock_(function () { if (read_('FiscalYears').some(function (y) { return Number(y.FiscalYear) === fy; })) throw E_('BAD', 'มีปีงบนี้แล้ว'); commit_([{ t: 'FiscalYears', o: fyRow_(fy), old: null }], auditRows_(u, 'YEAR_ADD', [{ FiscalYear: fy }], rid), rid); }); return {};
}
function auditList_(p) {
  var rows = read_('AuditLogs'); if (p.i) rows = rows.filter(function (r) { return r.ItemID === p.i; }); if (p.m) rows = rows.filter(function (r) { return String(r.Month) === p.m; });
  return { total: rows.length, logs: rows.slice(-300).reverse().map(function (r) { return { at: String(r.At), u: r.UserID, a: r.Action, m: String(r.Month), i: r.ItemID, c: r.VehicleID, ov: String(r.OldValue), nv: String(r.NewValue), os: r.OldStatus, ns: r.NewStatus, why: String(r.Reason) }; }) };
}
/** ตรวจฐานข้อมูล: คีย์ซ้ำ ปีงบไม่ตรงเดือน รายการที่ไม่รู้จัก (เช่นมีคนแก้ในชีตโดยตรง) */
function health_() {
  var bad = [], seen = {}, mm = {}; read_('ActivityMaster').forEach(function (i) { mm[i.ItemID] = 1; });
  records_().forEach(function (r) {
    var at = 'แถว ' + r._r; if (!isMonth_(r.Month)) { bad.push(at + ': เดือนไม่ถูกต้อง'); return; }
    var k = key_(fyOf_(r.Month), r.Month, r.ItemID); if (seen[k]) bad.push(at + ': ข้อมูลซ้ำกับแถว ' + seen[k]); seen[k] = seen[k] || r._r;
    if (r.FiscalYear !== fyOf_(r.Month) || r.RecordID !== k) bad.push(at + ': ปีงบหรือรหัสไม่ตรงกับเดือน'); if (!mm[r.ItemID]) bad.push(at + ': ไม่รู้จักรายการ');
    if (r.Value !== '' && (typeof r.Value !== 'number' || r.Value < 0)) bad.push(at + ': ค่าไม่ใช่ตัวเลข'); if (r.Status === ST.NONE && r.Value !== '') bad.push(at + ': มีค่าแต่สถานะยังไม่บันทึก');
  });
  var cars = vehicles_(), fuels = fuels_(), dup = {}; fuels.forEach(function (r) { if (dup[r.FuelID]) bad.push('น้ำมัน แถว ' + r._r + ': ข้อมูลซ้ำ'); dup[r.FuelID] = 1; });
  records_().forEach(function (r) { if (r.SourceType === FUEL && r.Status !== ST.NONE && String(fuelTotal_(cars, fuels, r.ItemID, r.Month).v) !== String(r.Value)) bad.push('แถว ' + r._r + ': ยอดน้ำมันไม่เท่ากับผลรวมรายคัน'); });
  var got = {}, seenF = {}; records_().forEach(function (r) { if (r.Status !== ST.NONE) got[r.Month + '|' + r.ItemID] = 1; });
  fuels.forEach(function (r) { var k = r.Month + '|' + r.FuelItem; if (seenF[k] || got[k]) return; seenF[k] = 1; if (fuelTotal_(cars, fuels, r.FuelItem, r.Month).v !== '') bad.push('น้ำมัน ' + k + ': กรอกครบทุกคันแล้ว แต่ไม่มียอดรวมใน Scope 1'); });
  var na = naMap_(read_('ItemYearStatus')); records_().forEach(function (r) { if (r.Status !== ST.NONE && Number(r.Value) > 0 && na[r.FiscalYear + '|' + r.ItemID]) bad.push('แถว ' + r._r + ': มีข้อมูล แต่ปีนี้อนุมัติว่าไม่เกี่ยวข้อง ยอดจึงไม่ถูกนับ'); });
  return { bad: bad.slice(0, 100), n: bad.length };
}

/* ---------- ติดตั้ง: รันซ้ำได้ ไม่ทับข้อมูลเดิม ---------- */
/** สร้างตารางที่ยังไม่มี ไม่แตะตารางที่มีข้อมูลแล้ว · ต้องเรียกขณะถือคิว */
function ensureSheet_(n) {
  var s = ss_().getSheetByName(n), H = HEADS_[n]; if (!s) s = ss_().insertSheet(n);
  if (s.getMaxColumns() < H.length) s.insertColumnsAfter(s.getMaxColumns(), H.length - s.getMaxColumns());
  if (s.getLastRow() === 0) {
    var f = fmtRow_(n); H.forEach(function (h, j) { s.getRange(1, j + 1, s.getMaxRows(), 1).setNumberFormat(f[j]); });
    s.getRange(1, 1, 1, H.length).setNumberFormat('@').setValues([H]).setFontWeight('bold').setBackground('#DCFCE7'); s.setFrozenRows(1); SpreadsheetApp.flush();
  }
}
function setup() {
  if (!props_().getProperty('PEPPER')) props_().setProperty('PEPPER', Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
  withLock_(function () {
    Object.keys(HEADS_).forEach(ensureSheet_);
    SpreadsheetApp.flush();
    seed_('ActivityMaster', MASTER_HEAD_, MASTER_ROWS_); seed_('EmissionFactors', EF_HEAD_, EF_ROWS_);
    seed_('Settings', ['Key', 'Value', 'Type', 'Description'], SETTINGS_.map(function (s) { return s.slice(0, 4); }));
    var fy = {}; read_('FiscalYears').forEach(function (r) { fy[Number(r.FiscalYear)] = 1; }); append_('FiscalYears', [2567, 2568, 2569, 2570].filter(function (y) { return !fy[y]; }).map(fyRow_));
    if (!read_('Users').length) { // Admin คนแรก = เจ้าของสคริปต์ ไม่ต้องใส่อีเมลในโค้ด
      var e = mail_(Session.getEffectiveUser().getEmail()); append_('Users', [{ UserID: 'U' + Utilities.getUuid().slice(0, 8), Email: e, Name: 'ผู้ดูแลระบบ', Role: 'ADMIN', Status: 'ACTIVE', SessionVersion: 0, CreatedAt: nowIso_(), CreatedBy: 'SETUP' }]);
    }
  });
  console.log('ติดตั้งเสร็จ รุ่น ' + VER);
}
function seed_(name, head, rows) {
  var have = {}, k = HEADS_[name][0]; read_(name).forEach(function (r) { have[r[k]] = 1; });
  append_(name, rows.map(function (r) { var o = {}; head.forEach(function (h, j) { o[h] = r[j]; }); return o; }).filter(function (o) { return !have[o[k]]; }));
}
