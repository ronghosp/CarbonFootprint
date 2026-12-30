/**
 * Calc.gs — สูตรคำนวณตาม V7 (ไม่เรียกบริการของ Google จึงทดสอบแยกได้)
 *
 * get(itemId, month) คืนค่าหนึ่งใน
 *   { s:'V', v:ตัวเลข, t:ข้อความ }  บันทึกแล้ว (รวม 0)
 *   { s:'N' }                       ไม่มีกิจกรรม (นับเป็น 0)
 *   { s:'X' }                       ไม่เกี่ยวข้องในปีนี้ (ไม่นับ)
 *   null                            ยังไม่บันทึก  → ห้ามนับเป็น 0
 * ef(itemId, component) คืนค่า EF ของชุดที่เลือก
 */
var CALC_WW_ = { vol: 'S1-WW-VOL', sh: 'S1-WW-COD-SH', dp: 'S1-WW-COD-DP' };

function calcNum_(r) { return r && r.s === 'V' ? Number(r.v) || 0 : 0; }
function calcHas_(r) { return !!r; }

/** รายการผลลัพธ์หนึ่งบรรทัดต่อหนึ่งกิจกรรมที่คำนวณได้ */
function calcLines_(master) {
  return master.filter(function (m) { return m.RuleType !== 'PARAM'; }).map(function (m) {
    var k = m.Scope === 'Reduction' ? 'R' : m.Scope === 'Removal' ? 'S' : 'E';
    return { id: m.ItemID, kind: k, scope: m.Scope, rule: m.RuleType, cat: m.Category, name: m.ItemName, auto: m.AutoSource || '' };
  });
}

/** คำนวณหนึ่งบรรทัดในช่วงเดือนที่ให้ · คืน { v: kgCO2e หรือ null, miss: [เดือนที่ขาด] } */
function calcLine_(line, months, get, ef) {
  var miss = [], sum = 0, any = false;
  function each(fn) { months.forEach(function (m) { var r = fn(m); if (r === null) miss.push(m); else if (r !== undefined) { sum += r; any = true; } }); }
  var id = line.id, r;
  switch (line.rule) {
    case 'LINEAR':
    case 'AUTO': // ข้อมูลต้นทางกรอกครั้งเดียว (ขอบเขตที่ 3 แถว 35–40)
      var src = line.rule === 'AUTO' ? line.auto : id, f = ef(id, 'MAIN');
      each(function (m) { r = get(src, m); return !r ? null : r.s === 'X' ? undefined : calcNum_(r) * f; });
      break;
    case 'DIRECT': // กรอกเป็น kgCO2e มาแล้ว
      each(function (m) { r = get(id, m); return !r ? null : r.s === 'X' ? undefined : calcNum_(r); });
      break;
    case 'WASTEWATER': // V7: ผลรวมปริมาตร × COD เฉลี่ยของช่วง (ผล_scope1!K53)
      return calcWaste_(months, get, ef);
    case 'COMPOST': // ปุ๋ยหมัก!C22
      each(function (m) {
        var a = get('RD-COMP-FOOD', m), b = get('RD-COMP-BRANCH', m), k = get('RD-COMP-KWH', m);
        if (!a || !b || !k) return null;
        if (a.s === 'X' && b.s === 'X') return undefined;
        var F = calcNum_(a), B = calcNum_(b), e = function (c) { return ef('RD-COMP-FOOD', c); };
        return F * e('FOOD') + B * e('BRANCH') - ((F + B) * (e('PROC1') + e('PROC2')) + calcNum_(k) * e('KWH'));
      });
      break;
    case 'ANIMAL': // เลี้ยงสัตว์!C21
      each(function (m) {
        r = get('RD-ANIM-FOOD', m); var t = get('RD-ANIM-TYPE', m);
        if (!r) return null;
        if (r.s === 'X') return undefined;
        var w = calcNum_(r); if (!w) return 0;
        if (!t || t.s !== 'V' || !t.t) return null; // มีน้ำหนักแต่ยังไม่เลือกชนิดสัตว์
        return w * ef('RD-ANIM-FOOD', 'SWD') + ef('RD-ANIM-FOOD', 'T:' + t.t) * w * ef('RD-ANIM-FOOD', 'WASTEFOOD');
      });
      break;
    case 'SOLAR_METER': // Solar cell!D23
      each(function (m) {
        r = get(id, m); if (!r) return null; if (r.s === 'X') return undefined;
        var g = ef(id, 'GRID'), use = get(id.replace('-KWH', '-USE'), m); if (!use && calcNum_(r)) return null; return calcNum_(r) * g - calcNum_(use) * g; // ยังไม่รู้ไฟที่ใช้เอง: ห้ามนับว่าลดได้เต็ม
      });
      break;
    case 'SOLAR_NOMETER': // Solar cell!D24 · ถ้ามีมิเตอร์แล้ว ไม่หักไฟที่ใช้ซ้ำอีกรอบ (V7 หักทั้งสองแถว)
      each(function (m) {
        var w = get(id, m), p = get(id.replace('-WATT', '-PANEL'), m), d = get(id.replace('-WATT', '-DAYS'), m), k = get(id.replace('-WATT', '-KWH'), m);
        if (!w || !p || !d) return null; if (w.s === 'X') return undefined;
        var gross = calcNum_(w) / 1000 * calcNum_(p) * calcNum_(d) * ef(id, 'GRID') * ef(id, 'HOURS'); if (!gross) return 0;
        if (!(k && k.s === 'V') && !get(id.replace('-WATT', '-USE'), m)) return null;
        return gross - (k && k.s === 'V' ? 0 : calcNum_(get(id.replace('-WATT', '-USE'), m)) * ef(id, 'GRID'));
      });
      break;
    case 'TREE_AVG': // 9.5 × จำนวนต้นไม้เฉลี่ย: ไม่บวกทุกเดือน และเฉลี่ยเฉพาะเดือนที่บันทึก
      var n = 0;
      months.forEach(function (m) { r = get(id, m); if (!r) { miss.push(m); return; } if (r.s === 'X') return; n++; sum += calcNum_(r); });
      return { v: n ? sum / n * ef(id, 'MAIN') : null, miss: miss };
    default:
      throw new Error('ไม่รู้จักสูตร ' + line.rule);
  }
  return { v: any ? sum : null, miss: miss };
}

function calcWaste_(months, get, ef) {
  var vol = 0, any = false, miss = [], cod = { sh: [0, 0], dp: [0, 0] };
  months.forEach(function (m) {
    var v = get(CALC_WW_.vol, m), a = get(CALC_WW_.sh, m), b = get(CALC_WW_.dp, m), bad = !v;
    if (v && v.s === 'X') return;
    [['sh', a], ['dp', b]].forEach(function (x) {
      if (!x[1]) { bad = true; return; }
      if (x[1].s === 'V') { cod[x[0]][0] += calcNum_(x[1]); cod[x[0]][1]++; }
    });
    if (bad) { miss.push(m); return; }
    any = true; vol += calcNum_(v);
  });
  var avg = function (c) { return c[1] ? c[0] / c[1] : 0; };
  return { v: any ? ef(CALC_WW_.vol, 'SHALLOW') * vol * avg(cod.sh) / 1000 + ef(CALC_WW_.vol, 'DEEP') * vol * avg(cod.dp) / 1000 : null, miss: miss };
}

/**
 * รวมผลของช่วงเดือน แยก Emission / Reduction / Removal ไม่หักลบกัน
 * complete=false เมื่อมีรายการปล่อยก๊าซที่ยังขาดข้อมูล → ห้ามสรุปว่าเพิ่มหรือลด
 */
function calcPeriod_(master, months, get, ef) {
  var out = { scope: { '1': 0, '2': 0, '3': 0 }, emission: 0, reduction: 0, removal: 0, lines: {}, missing: 0, complete: true };
  calcLines_(master).forEach(function (l) {
    var r = calcLine_(l, months, get, ef);
    out.lines[l.id] = { v: r.v, miss: r.miss.length };
    if (l.kind === 'E') { if (r.miss.length) { out.missing++; out.complete = false; } if (r.v !== null) { out.scope[l.scope] += r.v; out.emission += r.v; } }
    else if (r.v !== null) out[l.kind === 'R' ? 'reduction' : 'removal'] += r.v;
  });
  return out;
}
