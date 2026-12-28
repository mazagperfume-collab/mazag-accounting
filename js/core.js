/* ============================================================
   مزاج — محرك المحاسبة (منطق فقط، بدون واجهة)
   يعمل في المتصفح وفي Node للاختبار
   ============================================================ */
(function (root) {
  'use strict';

  /* رقم إصدار التطبيق — بيتحدث مع كل نشر (نفس رقم الكاش في sw.js و?v= في index.html) */
  var APP_VERSION = '1.9.24';

  /* ---------- أدوات عامة ---------- */
  function uid(p) {
    return (p || 'r') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
      .replace(/[,\s\u00a0]/g, '').replace(/[^\d.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function r2(n) { return Math.round((num(n) + Number.EPSILON) * 100) / 100; }
  function money(n) {
    var v = r2(n);
    var neg = v < 0; v = Math.abs(v);
    var s = v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function qty(n) {
    var v = Math.round(num(n) * 1000) / 1000;
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function todayISO() {
    var d = new Date();
    return isoOf(d);
  }
  function isoOf(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var p = String(iso).slice(0, 10).split('-');
    if (p.length !== 3) return iso;
    return p[2] + '/' + p[1] + '/' + p[0];
  }
  function parseDate(v) {
    if (!v) return '';
    v = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    var m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (m) {
      var d = +m[1], mo = +m[2], y = +m[3];
      if (y < 100) y += 2000;
      if (mo > 12 && d <= 12) { var t = d; d = mo; mo = t; }
      if (d < 1 || d > 31 || mo < 1 || mo > 12) return '';
      var dt = new Date(y, mo - 1, d);
      if (dt.getMonth() !== mo - 1) return '';
      return isoOf(dt);
    }
    var m2 = v.match(/^(\d{8})$/);
    if (m2) return parseDate(v.slice(0, 2) + '/' + v.slice(2, 4) + '/' + v.slice(4));
    return '';
  }
  function monthStart(d) { var x = new Date(d); return isoOf(new Date(x.getFullYear(), x.getMonth(), 1)); }
  function yearStart(d) { var x = new Date(d); return isoOf(new Date(x.getFullYear(), 0, 1)); }
  function addDays(iso, n) {
    var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    d.setDate(d.getDate() + n); return isoOf(d);
  }
  function periodLabel(from, to) { return fmtDate(from) + ' ← ' + fmtDate(to); }

  /* ---------- دليل الحسابات الافتراضي ---------- */
  var CHART = [
    ['1000', 'الأصول', 'asset', null, false],
    ['1100', 'النقدية والبنوك', 'asset', '1000', false],
    ['1111', 'الخزينة الرئيسية', 'asset', '1100', true],
    ['1121', 'البنك', 'asset', '1100', true],
    ['1200', 'المخزون', 'asset', '1000', false],
    ['1201', 'مخزون الزيوت', 'asset', '1200', true],
    ['1202', 'مخزون الزجاجات', 'asset', '1200', true],
    ['1203', 'مخزون الكحول', 'asset', '1200', true],
    ['1204', 'مخزون المنتج النهائي', 'asset', '1200', true],
    ['1205', 'مخزون أخرى', 'asset', '1200', true],
    ['1301', 'ض.ق.م مشتريات (مدخلات)', 'asset', '1000', true],
    ['1400', 'المدينون', 'asset', '1000', false],
    ['1401', 'العملاء', 'asset', '1400', true],
    ['1501', 'أصول ثابتة', 'asset', '1000', true],
    ['2000', 'الالتزامات', 'liability', null, false],
    ['2100', 'الدائنون', 'liability', '2000', false],
    ['2101', 'الموردون', 'liability', '2100', true],
    ['2201', 'ض.ق.م مبيعات (مستحقة)', 'liability', '2000', true],
    ['2301', 'مصروفات مستحقة', 'liability', '2000', true],
    ['3000', 'حقوق الملكية', 'equity', null, false],
    ['3101', 'رأس المال', 'equity', '3000', true],
    ['3201', 'مسحوبات المالك', 'equity', '3000', true],
    ['3901', 'أرباح مرحلة', 'equity', '3000', true],
    ['4000', 'الإيرادات', 'revenue', null, false],
    ['4101', 'مبيعات البرفان', 'revenue', '4000', true],
    ['4201', 'إيرادات أخرى', 'revenue', '4000', true],
    ['4901', 'مردودات ومسموحات المبيعات', 'revenue', '4000', true],
    ['5000', 'المصروفات', 'expense', null, false],
    ['5101', 'تكلفة المبيعات', 'expense', '5000', true],
    ['5201', 'إيجار', 'expense', '5000', true],
    ['5202', 'رواتب وأجور', 'expense', '5000', true],
    ['5203', 'كهرباء ومياه', 'expense', '5000', true],
    ['5204', 'تسويق وإعلان', 'expense', '5000', true],
    ['5205', 'شحن وتوصيل', 'expense', '5000', true],
    ['5206', 'تغليف ومستلزمات', 'expense', '5000', true],
    ['5207', 'عمولات', 'expense', '5000', true],
    ['5209', 'مصروفات أخرى', 'expense', '5000', true],
    ['5301', 'فروق جرد', 'expense', '5000', true]
  ];
  var ACC = {
    CASH: '1111', BANK: '1121', AR: '1401', AP: '2101',
    VAT_OUT: '2201', VAT_IN: '1301', SALES: '4101', SALES_RET: '4901',
    OTHER_REV: '4201', COGS: '5101', CAPITAL: '3101', DRAW: '3201',
    RETAINED: '3901', STOCK_DIFF: '5301'
  };
  var STOCK_ACC = { oil: '1201', bottle: '1202', alcohol: '1203', finished: '1204', other: '1205' };
  var ITEM_CATS = [
    ['oil', 'زيوت'], ['bottle', 'زجاجات'], ['alcohol', 'كحول'],
    ['finished', 'منتج نهائي'], ['other', 'أخرى']
  ];

  function emptyDb() {
    var db = {
      version: 1,
      accounts: [], entries: [], invoices: [], items: [], moves: [],
      parties: [], payments: [], cash: [], recipes: [], productions: [],
      warehouses: [], transfers: [], tombstones: [], settings: {}, counters: {}
    };
    CHART.forEach(function (c) {
      db.accounts.push({
        id: 'a' + c[0], code: c[0], name: c[1], type: c[2], parent: c[3],
        leaf: c[4], opening: 0, updatedAt: 1
      });
    });
    db.cash = [
      { id: 'c_cash', name: 'الخزينة', kind: 'cash', account: ACC.CASH, opening: 0, updatedAt: 1 },
      { id: 'c_bank', name: 'البنك', kind: 'bank', account: ACC.BANK, opening: 0, updatedAt: 1 }
    ];
    db.warehouses = defaultWarehouses();
    db.settings = {
      id: 'settings', company: 'مزاج للبرفان', phone: '', address: '', taxNo: '',
      currency: 'ج.م', vatRate: 14, updatedAt: 1
    };
    return db;
  }

  /* ---------- الحسابات ---------- */
  function acc(db, code) {
    for (var i = 0; i < db.accounts.length; i++) if (db.accounts[i].code === code) return db.accounts[i];
    return null;
  }
  function accName(db, code) { var a = acc(db, code); return a ? a.name : code; }
  function accSort(db) {
    return db.accounts.slice().sort(function (a, b) { return a.code.localeCompare(b.code); });
  }
  function isType(db, code, type) { var a = acc(db, code); return !!a && a.type === type; }

  /* كل أرقام الحساب من الشجرة (الأب + الأبناء) */
  function codeFamily(db, code) {
    var out = [code];
    var changed = true;
    while (changed) {
      changed = false;
      db.accounts.forEach(function (a) {
        if (a.parent && out.indexOf(a.parent) >= 0 && out.indexOf(a.code) < 0) { out.push(a.code); changed = true; }
      });
    }
    return out;
  }

  /* ---------- القيود ---------- */
  function entryTotals(e) {
    var d = 0, c = 0;
    (e.lines || []).forEach(function (l) { d += num(l.debit); c += num(l.credit); });
    return { debit: r2(d), credit: r2(c), diff: r2(d - c) };
  }
  function validateEntry(e) {
    var t = entryTotals(e);
    if (!e.lines || e.lines.length < 2) return 'القيد لازم يكون سطرين على الأقل';
    if (Math.abs(t.diff) > 0.009) return 'القيد غير متوازن: المدين ' + money(t.debit) + ' والدائن ' + money(t.credit);
    for (var i = 0; i < e.lines.length; i++) {
      var l = e.lines[i];
      if (!l.account) return 'فيه سطر من غير حساب';
      if (!num(l.debit) && !num(l.credit)) return 'فيه سطر من غير مبلغ';
      if (num(l.debit) && num(l.credit)) return 'السطر فيه مدين ودائن مع بعض';
    }
    return '';
  }
  function nextNo(db, kind, prefix) {
    db.counters = db.counters || {};
    var k = db.counters[kind] || 0;
    k++; db.counters[kind] = k;
    var year = new Date().getFullYear();
    return (prefix || '') + year + '-' + String(k).padStart(4, '0');
  }
  /* نفس الرقم من غير ما يزوّد العدّاد — للعرض في الفورم قبل الحفظ */
  function peekNo(db, kind, prefix) {
    var k = (db.counters && db.counters[kind]) || 0;
    var year = new Date().getFullYear();
    return (prefix || '') + year + '-' + String(k + 1).padStart(4, '0');
  }
  /* الرقم اللي في الفورم (تلقائي أو معدّل) لازم يرفع العدّاد عشان اللي بعده مايتكررش */
  function ensureCounter(db, kind, no) {
    var m = String(no == null ? '' : no).match(/([0-9]+)[^0-9]*$/);
    if (!m) return;
    db.counters = db.counters || {};
    var n = parseInt(m[1], 10);
    if (n > (db.counters[kind] || 0)) db.counters[kind] = n;
  }
  /* أكواد رئيسية بالتسلسل: OIL-001، CUS-001، RC-001 … */
  function nextCode(list, prefix, key, pad) {
    var k = key || 'code';
    var pre = String(prefix).toUpperCase();
    var max = 0;
    (list || []).forEach(function (x) {
      var v = String(x[k] == null ? '' : x[k]).toUpperCase();
      if (v.indexOf(pre + '-') !== 0) return;
      var rest = v.slice(pre.length + 1);
      if (!/^[0-9]+$/.test(rest)) return;
      max = Math.max(max, parseInt(rest, 10));
    });
    return pre + '-' + String(max + 1).padStart(pad || 3, '0');
  }
  var ITEM_PREFIX = { oil: 'OIL', alcohol: 'ALC', bottle: 'BTL', finished: 'FIN', other: 'ITM' };
  function itemPrefix(cat) { return ITEM_PREFIX[cat] || 'ITM'; }
  function nextItemCode(db, cat) { return nextCode(db.items, itemPrefix(cat)); }
  function nextPartyCode(db, type) { return nextCode(db.parties, type === 'supplier' ? 'SUP' : 'CUS'); }
  function nextRecipeCode(db) { return nextCode(db.recipes, 'RC'); }
  function nextAccountCode(db, parent) {
    var codes = (db.accounts || []).map(function (a) { return String(a.code == null ? '' : a.code); });
    if (parent) {
      var p = String(parent), max = 0;
      codes.forEach(function (c) {
        if (c.indexOf(p) !== 0 || c.length <= p.length) return;
        var rest = c.slice(p.length);
        if (/^[0-9]+$/.test(rest)) max = Math.max(max, parseInt(rest, 10));
      });
      return p + String(max + 1).padStart(2, '0');
    }
    var top = 0;
    codes.forEach(function (c) { if (/^[0-9]+$/.test(c)) top = Math.max(top, parseInt(c, 10)); });
    return String(top + 1);
  }
  // علامة حذف عشان الحذف يتزامن بين الأجهزة (مش يرجع تاني بعد السحب)
  function tomb(db, coll, id) {
    if (!db || !coll || !id) return;
    db.tombstones = db.tombstones || [];
    var key = coll + ':' + id;
    var ex = db.tombstones.filter(function (t) { return t.id === key; })[0];
    if (ex) { ex.updatedAt = Date.now(); return ex; }
    var t = { id: key, coll: coll, recId: id, updatedAt: Date.now() };
    db.tombstones.push(t);
    return t;
  }
  function normCode(v) { return String(v == null ? '' : v).trim().toUpperCase(); }
  // تطبيع اسم عربي/لاتيني للمقارنة: تشكيل، همزات، ى/ي، ة/ه، تطويل، مسافات، حالة الحروف
  function normName(v) {
    var t = String(v == null ? '' : v);
    t = t.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
    t = t.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    t = t.replace(/[\u200e\u200f\u061c]/g, '');
    t = t.replace(/\s+/g, ' ').trim().toLowerCase();
    return t;
  }
  // بيدور على الأصناف بالاسم بمراحل: حرفي → مطبّع → من غير «ال» → من غير مسافات
  function findItemsByName(db, name) {
    var raw = String(name == null ? '' : name).trim();
    if (!raw) return { matches: [], tier: -1 };
    var items = db.items || [];
    var exact = items.filter(function (x) { return x.name === raw || x.code === raw; });
    if (exact.length) return { matches: exact, tier: 0 };
    var n = normName(raw);
    var t1 = items.filter(function (x) { return normName(x.name) === n || normCode(x.code) === normCode(raw); });
    if (t1.length) return { matches: t1, tier: 1 };
    var s2 = n.replace(/^ال/, '');
    var t2 = items.filter(function (x) { return normName(x.name).replace(/^ال/, '') === s2; });
    if (t2.length) return { matches: t2, tier: 2 };
    var s3 = n.replace(/ /g, '');
    var t3 = items.filter(function (x) { return normName(x.name).replace(/ /g, '') === s3; });
    if (t3.length) return { matches: t3, tier: 3 };
    return { matches: [], tier: -1 };
  }
  function dupCode(list, code, exceptId, key) {
    var c = normCode(code);
    if (!c) return null;
    var k = key || 'code';
    var hit = null;
    (list || []).forEach(function (x) {
      if (!hit && (!exceptId || x.id !== exceptId) && normCode(x[k]) === c) hit = x;
    });
    return hit;
  }
  function addEntry(db, e) {
    e.id = e.id || uid('e');
    e.lines = (e.lines || []).map(function (l) {
      return { account: l.account, debit: r2(l.debit), credit: r2(l.credit), party: l.party || null, note: l.note || '' };
    });
    e.date = e.date || todayISO();
    ensureCounter(db, 'entry', e.no);
    e.updatedAt = Date.now();
    e.createdAt = e.createdAt || e.updatedAt;
    var idx = db.entries.findIndex(function (x) { return x.id === e.id; });
    if (idx >= 0) db.entries[idx] = e; else db.entries.push(e);
    return e;
  }
  function removeEntriesBySource(db, sourceType, sourceId) {
    db.entries = db.entries.filter(function (e) {
      return !(e.source && e.source.type === sourceType && e.source.id === sourceId);
    });
  }


  /* ---------- تحويل بين المخازن ---------- */
  function saveTransfer(db, tr) {
    tr.id = tr.id || uid('trn');
    tr.no = tr.no || nextNo(db, 'transfer', 'TR');
    ensureCounter(db, 'transfer', tr.no);
    tr.date = tr.date || todayISO();
    if (!tr.fromWh || !tr.toWh) return { error: 'اختر المخزن اللي منه واللي له' };
    if (tr.fromWh === tr.toWh) return { error: 'المخزن نفسه — اختر مخزنين مختلفين' };
    var items = (tr.items || []).filter(function (l) { return l.itemId && num(l.qty) > 0; });
    if (!items.length) return { error: 'ضيف صنف وكمية' };
    var shorts = items.filter(function (l) { return stockOf(db, l.itemId, tr.fromWh) < num(l.qty); });
    if (shorts.length) {
      return {
        error: 'الرصيد مش كافي في ' + whName(db, tr.fromWh) + ': ' + shorts.map(function (l) {
          var it = itemById(db, l.itemId) || {};
          return (it.name || '') + ' (المتاح ' + qty(stockOf(db, l.itemId, tr.fromWh)) + ' ' + unitLabel(it.unit) + ')';
        }).join(' — ')
      };
    }
    db.moves = db.moves.filter(function (m) { return m.source !== tr.id; });
    items.forEach(function (l) {
      var it = itemById(db, l.itemId) || {};
      addMove(db, { date: tr.date, itemId: l.itemId, qty: -num(l.qty), cost: num(it.cost), wh: tr.fromWh, type: 'transfer_out', ref: tr.no, source: tr.id, note: tr.note || 'تحويل' });
      addMove(db, { date: tr.date, itemId: l.itemId, qty: num(l.qty), cost: num(it.cost), wh: tr.toWh, type: 'transfer_in', ref: tr.no, source: tr.id, note: tr.note || 'تحويل' });
    });
    tr.items = items;
    tr.updatedAt = Date.now();
    var idx = (db.transfers || []).findIndex(function (x) { return x.id === tr.id; });
    db.transfers = db.transfers || [];
    if (idx >= 0) db.transfers[idx] = tr; else db.transfers.push(tr);
    return { transfer: tr };
  }
  function deleteTransfer(db, id) {
    db.moves = (db.moves || []).filter(function (m) { return m.source !== id; });
    db.transfers = (db.transfers || []).filter(function (t) { return t.id !== id; });
    tomb(db, 'transfers', id);
  }
  function finishProduction(db, id, toWh) {
    var pr = (db.productions || []).filter(function (x) { return x.id === id; })[0];
    if (!pr) return { error: 'الأمر مش موجود' };
    if (pr.status !== 'wip') return { error: 'الأمر خلص بالفعل' };
    var target = toWh || whOfKind(db, 'finished');
    var itemId = pr.productId || ((recipeById(db, pr.recipeId) || {}).productId);
    if (!itemId) return { error: 'المنتج النهائي مش معروف للأمر ده' };
    if ((pr.wh || '') === (target || '')) return { error: 'الأمر بالفعل في المخزن النهائي' };
    addMove(db, { date: todayISO(), itemId: itemId, qty: num(pr.qty), cost: num(pr.unitCost), wh: target, type: 'transfer_in', ref: pr.no, source: pr.id + '_fin', note: 'استلام من تحت التشغيل' });
    addMove(db, { date: todayISO(), itemId: itemId, qty: -num(pr.qty), cost: num(pr.unitCost), wh: pr.wh, type: 'transfer_out', ref: pr.no, source: pr.id + '_fin', note: 'استلام من تحت التشغيل' });
    pr.status = 'done';
    pr.doneWh = target;
    pr.doneAt = todayISO();
    pr.history = (pr.history || []).concat([{ at: Date.now(), action: 'finish', note: 'استلام ونقل إلى ' + (whName(db, target) || '') }]);
    pr.updatedAt = Date.now();
    return { production: pr };
  }

  /* ---------- تسوية رصيد صنف في مخزن معيّن (جرد) ---------- */
  function whSetQty(db, itemId, whId, targetQty, cost) {
    var it = itemById(db, itemId);
    if (!it) return { error: 'الصنف مش موجود' };
    if (!whId) return { error: 'المخزن مطلوب' };
    var cur = stockOf(db, itemId, whId);
    var diff = r2(num(targetQty) - cur);
    if (!diff) return { changed: false, qty: cur };
    var c = num(cost) || num(it.cost);
    addMove(db, { date: todayISO(), itemId: itemId, qty: diff, cost: c, wh: whId, type: 'count', ref: 'جرد', note: 'تسوية رصيد من الإكسل' });
    if (diff > 0) it.cost = weightedCostRaw(cur > 0 ? cur : 0, it.cost, diff, c);
    var val = Math.abs(diff) * (c || num(it.cost));
    var stockAcc = STOCK_ACC[it.cat || 'other'] || STOCK_ACC.other;
    var lines = diff > 0
      ? [{ account: stockAcc, debit: val, credit: 0 }, { account: ACC.STOCK_DIFF, debit: 0, credit: val }]
      : [{ account: ACC.STOCK_DIFF, debit: val, credit: 0 }, { account: stockAcc, debit: 0, credit: val }];
    addEntry(db, {
      date: todayISO(), desc: 'تسوية رصيد — ' + it.name + ' (' + whName(db, whId) + ')',
      ref: 'جرد', lines: lines, auto: true
    });
    return { changed: true, from: cur, to: r2(num(targetQty)), diff: diff };
  }
  /* ---------- المخزن الصح للصنف + نقل الأرصدة ---------- */
  var CAT_WH_KIND = { oil: 'oil', alcohol: 'alcohol', bottle: 'bottles', finished: 'finished' };
  // المخزن الصح: المخزن المحدد للصنف لو من نوعه، وإلا المخزن المخصص لنوعه، وإلا الافتراضي
  function itemHomeWh(db, item) {
    if (!item) return defaultWhId(db);
    var own = item.wh ? whById(db, item.wh) : null;
    var kind = CAT_WH_KIND[item.cat];
    if (own && own.kind !== 'main' && whAllowsItem(db, own.id, item)) return own.id;
    if (kind) {
      var w = warehouses(db).filter(function (x) { return x.kind === kind; })[0];
      if (w) return w.id;
    }
    return own ? own.id : defaultWhId(db);
  }
  // كل صنف رصيده في مخزن مش مخزنه → خطة نقل
  function rebalancePlan(db) {
    var plan = [];
    (db.items || []).forEach(function (it) {
      var home = itemHomeWh(db, it);
      var by = stockByWh(db, it.id);
      var from = warehouses(db).map(function (w) { return w.id; }).filter(function (w) {
        return w !== home && num(by[w]) > 0.0001;
      });
      if (!from.length) return;
      plan.push({
        itemId: it.id, name: it.name, code: it.code || '', unit: it.unit,
        home: home, homeName: whName(db, home),
        from: from, fromNames: from.map(function (w) { return whName(db, w); }),
        qty: r2(from.reduce(function (s, w) { return s + num(by[w]); }, 0)),
        whQty: by
      });
    });
    return plan;
  }
  // التنفيذ: تحويل مسجل لكل (من مخزن → لمخزن الصنف)، وتحديث مخزن الصنف، وقابل للتراجع
  function rebalanceToItemWhs(db) {
    var plan = rebalancePlan(db);
    if (!plan.length) return { moved: 0, transfers: [], plan: [] };
    var prevWh = {};
    plan.forEach(function (p) {
      var it = itemById(db, p.itemId);
      prevWh[p.itemId] = (it && it.wh) || '';
    });
    var groups = {}, order = [];
    plan.forEach(function (p) {
      p.from.forEach(function (w) {
        var key = w + '|' + p.home;
        if (!groups[key]) { groups[key] = { fromWh: w, toWh: p.home, items: [] }; order.push(key); }
        groups[key].items.push({ itemId: p.itemId, qty: num(p.whQty[w]) });
      });
    });
    var made = [];
    order.forEach(function (key) {
      var g = groups[key];
      var res = saveTransfer(db, {
        fromWh: g.fromWh, toWh: g.toWh, items: g.items, date: todayISO(),
        note: 'نقل أرصدة لمخزن الصنف'
      });
      if (res && res.transfer) {
        res.transfer.meta = { rebalance: true, prevWh: prevWh };
        made.push(res.transfer);
      }
    });
    plan.forEach(function (p) {
      var it = itemById(db, p.itemId);
      if (it && it.wh !== p.home) { it.wh = p.home; it.updatedAt = Date.now(); }
    });
    return { moved: plan.length, transfers: made, plan: plan };
  }
  function undoRebalance(db, ids) {
    var n = 0;
    (ids || []).forEach(function (id) {
      var t = (db.transfers || []).filter(function (x) { return x.id === id; })[0];
      if (!t) return;
      var prev = (t.meta && t.meta.prevWh) || {};
      Object.keys(prev).forEach(function (itemId) {
        var it = itemById(db, itemId);
        if (it) { it.wh = prev[itemId] || defaultWhId(db); it.updatedAt = Date.now(); }
      });
      deleteTransfer(db, id);
      n++;
    });
    return { undone: n };
  }
  /* ---------- الأرصدة ---------- */
  function inPeriod(date, from, to) {
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  }
  function sumsByAccount(db, from, to, codes) {
    var map = {};
    db.entries.forEach(function (e) {
      if (!inPeriod(e.date, from, to)) return;
      e.lines.forEach(function (l) {
        if (codes && codes.indexOf(l.account) < 0) return;
        var m = map[l.account] || (map[l.account] = { debit: 0, credit: 0 });
        m.debit += num(l.debit); m.credit += num(l.credit);
      });
    });
    Object.keys(map).forEach(function (k) { map[k].debit = r2(map[k].debit); map[k].credit = r2(map[k].credit); });
    return map;
  }
  function accountBalance(db, code, to, from) {
    var fam = codeFamily(db, code);
    var m = sumsByAccount(db, from || null, to || null, fam);
    var d = 0, c = 0;
    Object.keys(m).forEach(function (k) { d += m[k].debit; c += m[k].credit; });
    var a = acc(db, code);
    var sign = (a && (a.type === 'liability' || a.type === 'equity' || a.type === 'revenue')) ? -1 : 1;
    return r2((d - c) * sign);
  }
  function rawBalance(db, code, to, from) {
    var fam = codeFamily(db, code);
    var m = sumsByAccount(db, from || null, to || null, fam);
    var d = 0, c = 0;
    Object.keys(m).forEach(function (k) { d += m[k].debit; c += m[k].credit; });
    return { debit: r2(d), credit: r2(c), net: r2(d - c) };
  }

  function ledgerRows(db, code, from, to) {
    var fam = codeFamily(db, code);
    var rows = [];
    db.entries.slice().sort(byDateThenNo).forEach(function (e) {
      e.lines.forEach(function (l) {
        if (fam.indexOf(l.account) < 0) return;
        if (!inPeriod(e.date, from, to)) return;
        rows.push({
          date: e.date, no: e.no, desc: e.desc, ref: e.ref || '', party: l.party || '',
          debit: num(l.debit), credit: num(l.credit)
        });
      });
    });
    var run = 0;
    rows.forEach(function (r) { run += r.debit - r.credit; r.balance = r2(run); });
    return rows;
  }
  function byDateThenNo(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return String(a.no || '').localeCompare(String(b.no || ''));
  }

  function trialBalance(db, from, to) {
    var m = sumsByAccount(db, from, to, null);
    var rows = [];
    db.accounts.forEach(function (a) {
      var v = m[a.code];
      if (!v) return;
      var d = v.debit, c = v.credit;
      if (!d && !c) return;
      rows.push({
        code: a.code, name: a.name, type: a.type,
        debit: r2(d), credit: r2(c),
        balance: r2(d - c)
      });
    });
    rows.sort(function (x, y) { return x.code.localeCompare(y.code); });
    var td = 0, tc = 0;
    rows.forEach(function (r) { td += r.debit; tc += r.credit; });
    return { rows: rows, debit: r2(td), credit: r2(tc) };
  }

  function incomeStatement(db, from, to) {
    var rev = [], exp = [];
    db.accounts.forEach(function (a) {
      if (a.type !== 'revenue' && a.type !== 'expense') return;
      var fam = codeFamily(db, a.code);
      // فقط الحسابات الورقية بدون أبناء لتفادي التكرار
      if (db.accounts.some(function (x) { return x.parent === a.code; })) return;
      var m = sumsByAccount(db, from, to, fam);
      var d = 0, c = 0;
      Object.keys(m).forEach(function (k) { d += m[k].debit; c += m[k].credit; });
      var amount = a.type === 'revenue' ? r2(c - d) : r2(d - c);
      if (!amount) return;
      (a.type === 'revenue' ? rev : exp).push({ code: a.code, name: a.name, amount: amount });
    });
    var tr = r2(rev.reduce(function (s, x) { return s + x.amount; }, 0));
    var te = r2(exp.reduce(function (s, x) { return s + x.amount; }, 0));
    return { revenue: rev, expense: exp, totalRevenue: tr, totalExpense: te, profit: r2(tr - te) };
  }

  function balanceSheet(db, to) {
    var assets = [], liab = [], equity = [];
    db.accounts.forEach(function (a) {
      if (db.accounts.some(function (x) { return x.parent === a.code; })) return;
      if (['asset', 'liability', 'equity'].indexOf(a.type) < 0) return;
      var bal = accountBalance(db, a.code, to);
      if (!bal) return;
      var row = { code: a.code, name: a.name, amount: bal };
      if (a.type === 'asset') assets.push(row);
      else if (a.type === 'liability') liab.push(row);
      else equity.push(row);
    });
    var ta = r2(assets.reduce(function (s, x) { return s + x.amount; }, 0));
    var tl = r2(liab.reduce(function (s, x) { return s + x.amount; }, 0));
    var te = r2(equity.reduce(function (s, x) { return s + x.amount; }, 0));
    var pl = incomeStatement(db, null, to);
    var totalEquity = r2(te + pl.profit);
    return {
      assets: assets, liabilities: liab, equity: equity,
      totalAssets: ta, totalLiabilities: tl, totalEquity: totalEquity,
      profit: pl.profit, diff: r2(ta - (tl + totalEquity))
    };
  }

  /* ---------- العملاء والموردون ---------- */
  function partyStatement(db, partyId, from, to) {
    var rows = [];
    db.entries.slice().sort(byDateThenNo).forEach(function (e) {
      e.lines.forEach(function (l) {
        if (l.party !== partyId) return;
        if (!inPeriod(e.date, from, to)) return;
        rows.push({ date: e.date, no: e.no, desc: e.desc, ref: e.ref || '', debit: num(l.debit), credit: num(l.credit) });
      });
    });
    var run = 0;
    rows.forEach(function (r) { run += r.debit - r.credit; r.balance = r2(run); });
    return rows;
  }
  function partyBalance(db, partyId, to) {
    var b = 0;
    db.entries.forEach(function (e) {
      if (to && e.date > to) return;
      e.lines.forEach(function (l) { if (l.party === partyId) b += num(l.debit) - num(l.credit); });
    });
    return r2(b);
  }

  /* ---------- المخزون ---------- */
  function defaultWarehouses() {
    return [
      { id: 'wh_main', code: 'WH-01', name: 'المخزن الرئيسي', kind: 'main', isDefault: true, updatedAt: 1 },
      { id: 'wh_oil', code: 'WH-02', name: 'مخزن الزيوت', kind: 'oil', updatedAt: 1 },
      { id: 'wh_alcohol', code: 'WH-03', name: 'مخزن الكحول', kind: 'alcohol', updatedAt: 1 },
      { id: 'wh_bottles', code: 'WH-04', name: 'مخزن الزجاجات', kind: 'bottles', updatedAt: 1 },
      { id: 'wh_finished', code: 'WH-05', name: 'مخزن المنتجات التامة', kind: 'finished', updatedAt: 1 },
      { id: 'wh_wip', code: 'WH-06', name: 'مخزن تحت التشغيل', kind: 'wip', updatedAt: 1 }
    ];
  }
  var WH_KINDS = { main: 'رئيسي', oil: 'زيوت', alcohol: 'كحول', bottles: 'زجاجات', finished: 'منتجات تامة', wip: 'تحت التشغيل' };
  /* كل نوع مخزن بيستقبل أنهي أنواع أصناف — الرئيسي بياخد الكل */
  var WH_CATS = { oil: ['oil'], alcohol: ['alcohol'], bottles: ['bottle'], finished: ['finished'], wip: ['finished', 'other'] };
  function whCats(kind) { return WH_CATS[kind] === undefined ? null : WH_CATS[kind]; }
  function whAllowsItem(db, whId, item) {
    var w = whById(db, whId);
    if (!w || !item) return true;
    var cats = whCats(w.kind);
    if (!cats) return true;
    return cats.indexOf(item.cat) >= 0;
  }
  function whCode(db, id) { var w = whById(db, id); return w ? (w.code || '') : ''; }
  // المخازن مرتبة بالكود، وأي مخزن قديم من غير كود بياخد كود تلقائي
  function warehouses(db) {
    var list = (db.warehouses && db.warehouses.length) ? db.warehouses : defaultWarehouses();
    list.forEach(function (w) {
      if (!w.code) {
        var n = 1, code;
        do { code = 'WH-' + String(n).padStart(2, '0'); n++; }
        while (list.some(function (x) { return x !== w && x.code === code; }));
        w.code = code;
      }
    });
    return list.slice().sort(function (a, b) {
      return String(a.code).localeCompare(String(b.code), 'ar', { numeric: true });
    });
  }
  function whById(db, id) { return warehouses(db).filter(function (w) { return w.id === id; })[0] || null; }
  function defaultWhId(db) {
    var ws = warehouses(db);
    var d = ws.filter(function (w) { return w.isDefault; })[0] || ws[0];
    return d ? d.id : 'wh_main';
  }
  function whName(db, id) { var w = whById(db, id); return w ? w.name : ''; }
  function whOfKind(db, kind) {
    var w = warehouses(db).filter(function (x) { return x.kind === kind; })[0];
    return w ? w.id : defaultWhId(db);
  }
  function stockOf(db, itemId, whId) {
    var q = 0;
    db.moves.forEach(function (m) {
      if (m.itemId !== itemId) return;
      if (whId && (m.wh || defaultWhId(db)) !== whId) return;
      q += num(m.qty);
    });
    return Math.round(q * 1000) / 1000;
  }
  /* وارد / صادر / رصيد لصنف (في مخزن معين أو الكل) — محسوبين من الحركات الفعلية */
  function stockInOut(db, itemId, whId) {
    var inQ = 0, outQ = 0;
    (db.moves || []).forEach(function (m) {
      if (m.itemId !== itemId) return;
      if (whId && (m.wh || defaultWhId(db)) !== whId) return;
      var q = num(m.qty);
      if (q > 0) inQ += q; else outQ += -q;
    });
    var r3 = function (v) { return Math.round(v * 1000) / 1000; };
    return { inQ: r3(inQ), outQ: r3(outQ), balance: r3(inQ - outQ) };
  }
  function stockByWh(db, itemId) {
    var out = {};
    warehouses(db).forEach(function (w) { out[w.id] = 0; });
    db.moves.forEach(function (m) {
      if (m.itemId !== itemId) return;
      var w = m.wh || defaultWhId(db);
      out[w] = Math.round(((out[w] || 0) + num(m.qty)) * 1000) / 1000;
    });
    return out;
  }
  function stockValue(db, whId) {
    return r2(db.items.reduce(function (s, it) { return s + stockOf(db, it.id, whId) * num(it.cost); }, 0));
  }
  function whValue(db, whId) {
    return r2(db.items.reduce(function (s, it) { return s + Math.max(stockOf(db, it.id, whId), 0) * num(it.cost); }, 0));
  }
  function itemById(db, id) { return db.items.find(function (i) { return i.id === id; }) || null; }
  function addMove(db, mv) {
    mv.id = mv.id || uid('mv');
    if (!mv.wh) mv.wh = defaultWhId(db);
    mv.qty = Math.round(num(mv.qty) * 1000) / 1000;
    mv.cost = r2(mv.cost);
    mv.updatedAt = Date.now();
    db.moves.push(mv);
    return mv;
  }
  function weightedCostRaw(curQty, curCost, inQty, inCost) {
    var cur = num(curQty), newQty = cur + num(inQty);
    if (newQty <= 0) return r2(inCost || curCost);
    return r2(((cur > 0 ? cur : 0) * num(curCost) + num(inQty) * num(inCost)) / newQty);
  }
  function weightedCost(db, item, inQty, inCost) {
    return weightedCostRaw(stockOf(db, item.id), num(item.cost), inQty, inCost);
  }

  /* ---------- الفواتير ---------- */
  var INV_TYPES = {
    sale: { label: 'فاتورة بيع', party: 'customer' },
    purchase: { label: 'فاتورة شراء', party: 'supplier' },
    sale_return: { label: 'مرتجع بيع', party: 'customer' },
    purchase_return: { label: 'مرتجع شراء', party: 'supplier' }
  };
  function invoiceTotals(inv) {
    var sub = 0, vat = 0;
    (inv.items || []).forEach(function (l) {
      var line = r2(num(l.qty) * num(l.price));
      var v = r2(line * num(l.vat) / 100);
      sub += line; vat += v;
    });
    var disc = r2(num(inv.discount));
    sub = r2(sub - disc);
    if (num(inv.discount) && inv.vatAfterDiscount !== false) {
      // الضريبة محسوبة على السطور؛ لو فيه خصم نوزعها نسبيًا
      var before = r2(sub + disc);
      if (before > 0) vat = r2(vat * (sub / before));
    }
    var total = r2(sub + vat);
    return { subtotal: sub, vat: r2(vat), total: total };
  }
  function invoiceCost(inv) {
    var c = 0;
    (inv.items || []).forEach(function (l) {
      var it = itemById(inv.__db || {}, l.itemId);
      var cost = l.cost !== undefined && l.cost !== null && l.cost !== '' ? num(l.cost) : (it ? num(it.cost) : 0);
      c += num(l.qty) * cost;
    });
    return r2(c);
  }

  function saveInvoice(db, inv) {
    inv.items = (inv.items || []).filter(function (l) { return l.itemId || l.name; });
    if (!inv.items.length) return { error: 'الفاتورة من غير سطور' };
    var t = invoiceTotals(inv);
    if (t.total <= 0) return { error: 'إجمالي الفاتورة صفر' };
    inv.id = inv.id || uid('inv');
    inv.no = inv.no || nextNo(db, inv.type, inv.type === 'sale' ? 'S' : inv.type === 'purchase' ? 'P' : inv.type === 'sale_return' ? 'SR' : 'PR');
    ensureCounter(db, inv.type, inv.no);
    inv.date = inv.date || todayISO();
    var sameNo = null;
    db.invoices.forEach(function (x) {
      if (!sameNo && x.id !== inv.id && normCode(x.no) === normCode(inv.no)) sameNo = x;
    });
    if (sameNo) {
      return { error: 'رقم ' + inv.no + ' مستخدم بالفعل في ' + (INV_TYPES[sameNo.type] ? INV_TYPES[sameNo.type].label : sameNo.type) + ' — غيّر الرقم' };
    }
    inv.wh = inv.wh || defaultWhId(db);
    inv.updatedAt = Date.now();
    inv.totals = t;

    // إزالة القيود والحركات القديمة لنفس الفاتورة
    removeEntriesBySource(db, 'invoice', inv.id);
    db.moves = db.moves.filter(function (m) { return !(m.source === inv.id); });

    var kind = inv.type;
    var isSale = kind === 'sale' || kind === 'sale_return';
    var sign = (kind === 'sale' || kind === 'purchase') ? 1 : -1;

    // تكلفة السطور + حركة المخزون
    var lines = [];
    var stockLines = {};
    inv.items.forEach(function (l) {
      var it = itemById(db, l.itemId) || {};
      var cost = isSale ? r2(num(it.cost)) : r2(num(l.price));
      l.cost = cost;
      var direction = isSale ? -sign : sign; // بيع: خروج، شراء: دخول
      if (!isSale && sign > 0 && it.id) {
        var curQ = stockOf(db, it.id);
        it.cost = weightedCostRaw(curQ, num(it.cost), num(l.qty), cost);
      }
      var lineWh = l.wh || inv.wh || defaultWhId(db);
      // لو الفاتورة بتخرج صنف من مخزن مفيهوش رصيد كفاية، نسحبه من مخزن الصنف الأساسي بدل ما الرصيد يبقى سالب
      if (direction < 0 && it.wh && lineWh !== it.wh && stockOf(db, it.id, lineWh) < num(l.qty)) lineWh = it.wh;
      // شراء/مرتجع شراء: الدخول يتحط في مخزن الصنف نفسه، إلا لو المخزن المختار من نوع الصنف فعلاً
      if (direction > 0 && it.wh && lineWh !== it.wh) {
        var chosen = whById(db, lineWh);
        var chosenFits = chosen && chosen.kind !== 'main' && whAllowsItem(db, lineWh, it);
        if (!chosenFits) lineWh = it.wh;
      }
      addMove(db, {
        date: inv.date, itemId: l.itemId, qty: r2(num(l.qty) * direction), cost: cost,
        wh: lineWh,
        type: isSale ? (sign > 0 ? 'sale' : 'sale_return') : (sign > 0 ? 'purchase' : 'purchase_return'),
        ref: inv.no, source: inv.id, note: l.name || ''
      });
      var accCode = STOCK_ACC[it.cat || 'other'] || STOCK_ACC.other;
      stockLines[accCode] = r2((stockLines[accCode] || 0) + num(l.qty) * cost);
    });

    var partyAcc = isSale ? ACC.AR : ACC.AP;
    if (isSale) {
      lines.push({ account: partyAcc, debit: sign > 0 ? t.total : 0, credit: sign > 0 ? 0 : t.total, party: inv.partyId });
      lines.push({ account: ACC.SALES, debit: sign > 0 ? 0 : t.subtotal, credit: sign > 0 ? t.subtotal : 0 });
      if (t.vat) lines.push({ account: ACC.VAT_OUT, debit: sign > 0 ? 0 : t.vat, credit: sign > 0 ? t.vat : 0 });
      // التكلفة
      var totalCost = r2(inv.items.reduce(function (s, l) { return s + num(l.qty) * num(l.cost); }, 0));
      if (totalCost) {
        lines.push({ account: ACC.COGS, debit: sign > 0 ? totalCost : 0, credit: sign > 0 ? 0 : totalCost });
        Object.keys(stockLines).forEach(function (c) {
          lines.push({ account: c, debit: sign > 0 ? 0 : stockLines[c], credit: sign > 0 ? stockLines[c] : 0 });
        });
      }
    } else {
      lines.push({ account: partyAcc, debit: sign > 0 ? 0 : t.total, credit: sign > 0 ? t.total : 0, party: inv.partyId });
      Object.keys(stockLines).forEach(function (c) {
        lines.push({ account: c, debit: sign > 0 ? stockLines[c] : 0, credit: sign > 0 ? 0 : stockLines[c] });
      });
      if (t.vat) lines.push({ account: ACC.VAT_IN, debit: sign > 0 ? t.vat : 0, credit: sign > 0 ? 0 : t.vat });
    }
    var e = {
      date: inv.date, desc: INV_TYPES[kind].label + ' ' + inv.no + (inv.partyName ? ' — ' + inv.partyName : ''),
      ref: inv.no, lines: lines, source: { type: 'invoice', id: inv.id }, auto: true
    };
    var err = validateEntry(e);
    if (err) return { error: err };
    addEntry(db, e);

    var idx = db.invoices.findIndex(function (x) { return x.id === inv.id; });
    if (idx >= 0) db.invoices[idx] = inv; else db.invoices.push(inv);
    return { invoice: inv, totals: t };
  }

  function deleteInvoice(db, id) {
    removeEntriesBySource(db, 'invoice', id);
    db.moves = db.moves.filter(function (m) { return m.source !== id; });
    db.invoices = db.invoices.filter(function (i) { return i.id !== id; });
    tomb(db, 'invoices', id);
  }

  /* ---------- الخزينة والبنك ---------- */
  function savePayment(db, p) {
    p.id = p.id || uid('pay');
    p.date = p.date || todayISO();
    p.no = p.no || nextNo(db, 'pay', 'R');
    ensureCounter(db, 'pay', p.no);
    p.amount = r2(p.amount);
    if (p.amount <= 0) return { error: 'المبلغ لازم يكون أكبر من صفر' };
    p.updatedAt = Date.now();
    removeEntriesBySource(db, 'payment', p.id);
    var lines = [];
    var cashAcc = p.cashAccount || ACC.CASH;
    if (p.type === 'receipt') {
      lines.push({ account: cashAcc, debit: p.amount, credit: 0 });
      lines.push({ account: p.account || ACC.AR, debit: 0, credit: p.amount, party: p.partyId });
    } else if (p.type === 'payment') {
      lines.push({ account: p.account || ACC.AP, debit: p.amount, credit: 0, party: p.partyId });
      lines.push({ account: cashAcc, debit: 0, credit: p.amount });
    } else if (p.type === 'transfer') {
      lines.push({ account: p.toAccount, debit: p.amount, credit: 0 });
      lines.push({ account: p.fromAccount, debit: 0, credit: p.amount });
    } else if (p.type === 'expense') {
      lines.push({ account: p.expenseAccount || '5209', debit: p.amount, credit: 0 });
      lines.push({ account: cashAcc, debit: 0, credit: p.amount });
    } else if (p.type === 'capital') {
      lines.push({ account: cashAcc, debit: p.amount, credit: 0 });
      lines.push({ account: ACC.CAPITAL, debit: 0, credit: p.amount });
    } else if (p.type === 'draw') {
      lines.push({ account: ACC.DRAW, debit: p.amount, credit: 0 });
      lines.push({ account: cashAcc, debit: 0, credit: p.amount });
    }
    var e = {
      date: p.date, desc: (p.note || PAY_LABEL[p.type]) + (p.partyName ? ' — ' + p.partyName : ''),
      ref: p.no, lines: lines, source: { type: 'payment', id: p.id }, auto: true
    };
    var err = validateEntry(e);
    if (err) return { error: err };
    addEntry(db, e);
    var idx = db.payments.findIndex(function (x) { return x.id === p.id; });
    if (idx >= 0) db.payments[idx] = p; else db.payments.push(p);
    return { payment: p };
  }
  var PAY_LABEL = {
    receipt: 'تحصيل من عميل', payment: 'دفعة لمورد', transfer: 'تحويل بين الخزائن',
    expense: 'مصروف', capital: 'إيداع رأس مال', draw: 'مسحوبات'
  };
  function deletePayment(db, id) {
    removeEntriesBySource(db, 'payment', id);
    db.payments = db.payments.filter(function (p) { return p.id !== id; });
    tomb(db, 'payments', id);
  }

  /* ---------- الضريبة ---------- */
  function vatReport(db, from, to) {
    var out = 0, inn = 0, salesNet = 0, purchNet = 0;
    db.invoices.forEach(function (inv) {
      if (!inPeriod(inv.date, from, to)) return;
      var t = inv.totals || invoiceTotals(inv);
      if (inv.type === 'sale') { out += t.vat; salesNet += t.subtotal; }
      if (inv.type === 'sale_return') { out -= t.vat; salesNet -= t.subtotal; }
      if (inv.type === 'purchase') { inn += t.vat; purchNet += t.subtotal; }
      if (inv.type === 'purchase_return') { inn -= t.vat; purchNet -= t.subtotal; }
    });
    return { output: r2(out), input: r2(inn), due: r2(out - inn), salesNet: r2(salesNet), purchNet: r2(purchNet) };
  }

  /* ---------- CSV ---------- */
  function toCSV(rows) {
    return rows.map(function (r) {
      return r.map(function (c) {
        var s = c === null || c === undefined ? '' : String(c);
        if (/[",\n;]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
        return s;
      }).join(',');
    }).join('\r\n');
  }
  function parseCSV(text) {
    text = String(text).replace(/^\ufeff/, '');
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',' || ch === ';') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch === '\r') { }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }

  /* ---------- إحصاءات لوحة التحكم ---------- */
  function dashboard(db, from, to) {
    var sales = 0, purch = 0, vat = 0;
    db.invoices.forEach(function (inv) {
      if (!inPeriod(inv.date, from, to)) return;
      var t = inv.totals || invoiceTotals(inv);
      if (inv.type === 'sale') sales += t.total;
      if (inv.type === 'sale_return') sales -= t.total;
      if (inv.type === 'purchase') purch += t.total;
      if (inv.type === 'purchase_return') purch -= t.total;
    });
    var pl = incomeStatement(db, from, to);
    var cashBal = 0;
    db.cash.forEach(function (c) { cashBal += accountBalance(db, c.account, to); });
    var ar = accountBalance(db, ACC.AR, to);
    var ap = accountBalance(db, ACC.AP, to);
    var low = db.items.filter(function (i) { return num(i.minQty) > 0 && stockOf(db, i.id) <= num(i.minQty); });
    return {
      sales: r2(sales), purchases: r2(purch), profit: pl.profit, revenue: pl.totalRevenue,
      expense: pl.totalExpense, cash: r2(cashBal), ar: r2(ar), ap: r2(ap),
      stockValue: stockValue(db), lowStock: low, invoices: db.invoices.length
    };
  }


  /* ---------- وحدات القياس ---------- */
  var UNITS = {
    g:  { label: 'جرام',  family: 'mass',  factor: 1 },
    kg: { label: 'كيلو',  family: 'mass',  factor: 1000 },
    ml: { label: 'مل',    family: 'vol',   factor: 1 },
    l:  { label: 'لتر',   family: 'vol',   factor: 1000 },
    pc: { label: 'قطعة',  family: 'count', factor: 1 },
    dz: { label: 'دستة',  family: 'count', factor: 12 }
  };
  var UNIT_ALIAS = {
    'جرام': 'g', 'جم': 'g', 'غرام': 'g', 'g': 'g', 'gram': 'g',
    'كيلو': 'kg', 'كجم': 'kg', 'كيلوجرام': 'kg', 'kg': 'kg',
    'مل': 'ml', 'ملي': 'ml', 'مللي': 'ml', 'ml': 'ml',
    'لتر': 'l', 'ل': 'l', 'l': 'l', 'liter': 'l',
    'قطعة': 'pc', 'قطعه': 'pc', 'حبة': 'pc', 'pc': 'pc', 'pcs': 'pc',
    'دستة': 'dz', 'dz': 'dz'
  };
  function unitCode(u) {
    if (!u) return 'pc';
    var k = String(u).trim();
    return UNIT_ALIAS[k] || UNIT_ALIAS[k.toLowerCase()] || 'pc';
  }
  function unitLabel(u) { var c = unitCode(u); return (UNITS[c] || UNITS.pc).label; }
  function unitFamily(u) { var c = unitCode(u); return (UNITS[c] || UNITS.pc).family; }
  function unitFactor(u) { var c = unitCode(u); return (UNITS[c] || UNITS.pc).factor; }
  /* الوحدات المتاحة لنفس العائلة */
  function unitsOf(item) {
    var fam = unitFamily(item && item.unit);
    return Object.keys(UNITS).filter(function (k) { return UNITS[k].family === fam; });
  }
  /* تحويل كمية من وحدة إلى الوحدة الأساسية للصنف */
  function toItemQty(item, qty, fromUnit) {
    var base = unitCode(item && item.unit);
    var f = unitFactor(fromUnit) / unitFactor(base);
    return Math.round(num(qty) * f * 1000) / 1000;
  }
  /* تحويل سعر من وحدة إلى سعر الوحدة الأساسية */
  function toItemPrice(item, price, fromUnit) {
    var base = unitCode(item && item.unit);
    var f = unitFactor(fromUnit) / unitFactor(base);
    return r2(num(price) / (f || 1));
  }
  /* عرض كمية بوحدتين (الأساسية + الكبيرة) */
  function qtyLabel(item, q) {
    var u = unitCode(item && item.unit);
    var fam = unitsOf(item);
    var txt = qty(q) + ' ' + unitLabel(u);
    var other = fam.filter(function (k) { return k !== u; }).sort(function (a, b) { return unitFactor(b) - unitFactor(a); })[0];
    if (other) {
      var v = num(q) * unitFactor(u) / unitFactor(other);
      if (Math.abs(v) >= 0.001) txt += ' (= ' + (Math.round(v * 1000) / 1000).toLocaleString('en-US') + ' ' + unitLabel(other) + ')';
    }
    return txt;
  }

  /* ---------- التركيبات (BOM) ---------- */
  function recipeById(db, id) { return (db.recipes || []).find(function (r) { return r.id === id; }) || null; }
  function recipeCost(db, recipe) {
    var rows = [], total = 0;
    (recipe.items || []).forEach(function (l) {
      var it = itemById(db, l.itemId) || { name: l.name || '', unit: 'pc', cost: 0 };
      var q = num(l.qty);
      var c = num(it.cost);
      var line = r2(q * c);
      total += line;
      rows.push({ itemId: l.itemId, name: it.name || l.name, qty: q, unit: it.unit, cost: c, line: line });
    });
    var outQty = num(recipe.outputQty) || 1;
    return { rows: rows, total: r2(total), outQty: outQty, unitCost: r2(total / outQty) };
  }
  /* المطلوب من كل مكون لعدد وحدات معين */
  function productionNeeds(db, recipe, outQty, wastePct) {
    var rc = recipeCost(db, recipe);
    var factor = num(outQty) / (rc.outQty || 1);
    var w = 1 + num(wastePct) / 100;
    return rc.rows.map(function (r) {
      var it = itemById(db, r.itemId) || {};
      var need = Math.round(r.qty * factor * w * 1000) / 1000;
      // المتاح = إجمالي رصيد الصنف في كل المخازن (المكوّن ممكن يكون في أي مخزن)
      var have = stockOf(db, r.itemId);
      // توزيع الرصيد على المخازن (عشان يبان الرصيد فين)
      var byWh = [];
      (db.warehouses || []).forEach(function (w) {
        var q = stockOf(db, r.itemId, w.id);
        if (Math.abs(q) > 0.0001) byWh.push({ id: w.id, name: w.name, qty: q });
      });
      return {
        itemId: r.itemId, name: r.name, unit: it.unit, need: need, wh: it.wh || null,
        have: have, byWh: byWh, cost: r.cost, line: r2(need * r.cost),
        short: Math.max(0, Math.round((need - have) * 1000) / 1000)
      };
    });
  }
  /* من أنهي مخزن نسحب المكوّن: المفضّل → مخزن الصنف → أي مخزن فيه رصيد كفاية → أكبر رصيد */
  function pickSourceWh(db, itemId, need, prefer) {
    var it = itemById(db, itemId) || {};
    var order = [prefer, it.wh, defaultWhId(db)];
    for (var i = 0; i < order.length; i++) {
      if (order[i] && stockOf(db, itemId, order[i]) >= num(need)) return order[i];
    }
    var best = null, bestQ = -Infinity;
    (db.warehouses || []).forEach(function (w) {
      var q = stockOf(db, itemId, w.id);
      if (q > bestQ) { bestQ = q; best = w.id; }
    });
    return best || it.wh || prefer || defaultWhId(db);
  }
  function productionCheck(db, recipe, outQty, wastePct) {
    var needs = productionNeeds(db, recipe, outQty, wastePct);
    var shorts = needs.filter(function (n) { return n.short > 0; });
    var totalCost = r2(needs.reduce(function (s, n) { return s + n.line; }, 0));
    return {
      ok: shorts.length === 0, needs: needs, shortages: shorts,
      totalCost: totalCost,
      unitCost: r2(totalCost / (num(outQty) || 1))
    };
  }

  function saveProduction(db, prod) {
    var recipe = recipeById(db, prod.recipeId);
    if (!recipe) return { error: 'اختر تركيبة' };
    var outQty = num(prod.qty);
    if (outQty <= 0) return { error: 'اكتب الكمية المطلوبة' };
    var waste = prod.wastePct !== undefined && prod.wastePct !== '' ? num(prod.wastePct) : num(recipe.wastePct);

    // تعديل أمر موجود: بنشيل حركاته وقيده الأول عشان ما يتكرروش، وبترجع لو الفحص فشل
    var old = null, backupMoves = [], backupEntries = [];
    if (prod.id) {
      old = (db.productions || []).filter(function (x) { return x.id === prod.id; })[0] || null;
      if (old) {
        backupMoves = db.moves.filter(function (m) { return m.source === prod.id || m.source === prod.id + '_fin'; });
        backupEntries = (db.entries || []).filter(function (e) { return e.source && e.source.type === 'production' && e.source.id === prod.id; });
        db.moves = db.moves.filter(function (m) { return m.source !== prod.id && m.source !== prod.id + '_fin'; });
        removeEntriesBySource(db, 'production', prod.id);
      }
    }
    function restoreOld() {
      if (!old) return;
      db.moves = db.moves.concat(backupMoves);
      db.entries = db.entries.concat(backupEntries);
    }

    var chk = productionCheck(db, recipe, outQty, waste);
    if (!chk.ok) {
      restoreOld();
      var msg = chk.shortages.map(function (s) {
        var it = itemById(db, s.itemId) || {};
        return s.name + ': ناقص ' + qty(s.short) + ' ' + unitLabel(it.unit) + ' (المطلوب ' + qty(s.need) + '، المتاح ' + qty(s.have) + ')';
      }).join(' — ');
      return { error: 'المخزون مش كافي: ' + msg, shortages: chk.shortages };
    }
    var product = itemById(db, recipe.productId);
    if (!product) { restoreOld(); return { error: 'المنتج النهائي مش موجود في المخزون' }; }

    prod.id = prod.id || uid('prd');
    prod.no = prod.no || nextNo(db, 'production', 'PRD');
    ensureCounter(db, 'production', prod.no);
    prod.date = prod.date || todayISO();
    prod.updatedAt = Date.now();
    prod.wastePct = waste;
    prod.totalCost = chk.totalCost;
    prod.unitCost = chk.unitCost;
    prod.productId = product.id;

    // إزالة أي أثر قديم لنفس الأمر (لو لسه موجود)
    removeEntriesBySource(db, 'production', prod.id);
    db.moves = db.moves.filter(function (m) { return m.source !== prod.id && m.source !== prod.id + '_fin'; });

    var lines = [];
    var credits = {};
    var srcWh = prod.sourceWh || defaultWhId(db);
    chk.needs.forEach(function (n) {
      var it = itemById(db, n.itemId) || {};
      addMove(db, {
        date: prod.date, itemId: n.itemId, qty: -n.need, cost: n.cost,
        wh: pickSourceWh(db, n.itemId, n.need, srcWh),
        type: 'production_out', ref: prod.no, source: prod.id, note: 'تصنيع ' + recipe.name
      });
      var acc = STOCK_ACC[it.cat || 'other'] || STOCK_ACC.other;
      credits[acc] = r2((credits[acc] || 0) + n.line);
    });

    // أمر كان مستلم خلاص: يفضل في نفس مخزن الاستلام حتى لو اتعدل
    if (old && old.status === 'done' && old.doneWh && (!prod.wh || prod.wh === whOfKind(db, 'wip'))) {
      prod.wh = old.doneWh;
      prod.doneWh = old.doneWh;
      prod.doneAt = old.doneAt || prod.doneAt;
    }
    var before = stockOf(db, product.id);
    var newCost = r2((Math.max(before, 0) * num(product.cost) + outQty * chk.unitCost) / (Math.max(before, 0) + outQty));
    prod.wh = prod.wh || whOfKind(db, 'finished');
    prod.status = prod.wh === whOfKind(db, 'wip') ? 'wip' : 'done';
    addMove(db, {
      date: prod.date, itemId: product.id, qty: outQty, cost: chk.unitCost,
      wh: prod.wh,
      type: 'production_in', ref: prod.no, source: prod.id, note: 'إنتاج ' + recipe.name
    });
    product.cost = newCost;

    var prodAcc = STOCK_ACC[product.cat || 'finished'] || STOCK_ACC.finished;
    lines.push({ account: prodAcc, debit: chk.totalCost, credit: 0 });
    Object.keys(credits).forEach(function (acc) {
      lines.push({ account: acc, debit: 0, credit: credits[acc] });
    });
    var e = {
      date: prod.date,
      desc: 'أمر تصنيع ' + prod.no + ' — ' + recipe.name + ' (' + qty(outQty) + ' ' + unitLabel(product.unit) + ')',
      ref: prod.no, lines: lines, source: { type: 'production', id: prod.id }, auto: true
    };
    var err = validateEntry(e);
    if (err) return { error: err };
    addEntry(db, e);

    // سجل بسيط: إيه اللي اتغير في الأمر
    prod.history = (old && old.history) ? old.history.slice() : (prod.history || []);
    if (old) {
      var ch = [];
      if (num(old.qty) !== outQty) ch.push('الكمية: ' + qty(old.qty) + ' ← ' + qty(outQty));
      if (old.date !== prod.date) ch.push('التاريخ: ' + fmtDate(old.date) + ' ← ' + fmtDate(prod.date));
      if ((old.recipeId || '') !== (prod.recipeId || '')) ch.push('التركيبة اتغيرت');
      if (num(old.wastePct) !== num(waste)) ch.push('الهالك: ' + qty(old.wastePct) + '% ← ' + qty(waste) + '%');
      if ((old.wh || '') !== (prod.wh || '')) ch.push('المخزن: ' + (whName(db, old.wh) || '—') + ' ← ' + (whName(db, prod.wh) || '—'));
      prod.history.push({ at: Date.now(), action: 'edit', note: ch.length ? ch.join(' • ') : 'إعادة حفظ بدون تغيير' });
    } else {
      prod.history.push({ at: Date.now(), action: 'create', note: 'إنشاء الأمر — ' + qty(outQty) + ' ' + unitLabel(product.unit) });
    }
    var idx = (db.productions || []).findIndex(function (x) { return x.id === prod.id; });
    db.productions = db.productions || [];
    if (idx >= 0) db.productions[idx] = prod; else db.productions.push(prod);
    return { production: prod, check: chk };
  }

  function deleteProduction(db, id) {
    removeEntriesBySource(db, 'production', id);
    db.moves = db.moves.filter(function (m) { return m.source !== id && m.source !== id + '_fin'; });
    db.productions = (db.productions || []).filter(function (p) { return p.id !== id; });
    tomb(db, 'productions', id);
  }

  function recipeMargin(db, recipe) {
    var rc = recipeCost(db, recipe);
    var p = itemById(db, recipe.productId) || {};
    var price = num(p.salePrice);
    var profit = r2(price - rc.unitCost);
    return {
      unitCost: rc.unitCost, price: price, profit: profit,
      margin: price ? r2(profit / price * 100) : 0
    };
  }


  /* ---------- نسبة التركيز وحجم الزجاجة ---------- */
  function oilDensity(db) {
    var d = num((db.settings || {}).oilDensity);
    return d > 0 ? d : 1;
  }
  /* كمية الزيت والكحول المحسوبة من الحجم والنسبة */
  function mixQuantities(db, recipe) {
    var size = num(recipe && recipe.sizeMl);
    var pct = num(recipe && recipe.concPct);
    var oil = itemById(db, recipe && recipe.oilItemId);
    var alc = itemById(db, recipe && recipe.alcoholItemId);
    var oilMl = r2(size * pct / 100);
    var alcMl = r2(size - oilMl);
    var dens = oilDensity(db);
    var oilQty = null, oilGrams = null;
    if (oil) {
      if (unitFamily(oil.unit) === 'mass') {
        oilGrams = r2(oilMl * dens);
        oilQty = Math.round(toItemQty(oil, oilGrams, 'g') * 1000) / 1000;
      } else {
        oilQty = Math.round(toItemQty(oil, oilMl, 'ml') * 1000) / 1000;
      }
    }
    var alcQty = alc ? Math.round(toItemQty(alc, alcMl, 'ml') * 1000) / 1000 : null;
    return {
      sizeMl: size, concPct: pct, oilMl: oilMl, alcMl: alcMl,
      oilGrams: oilGrams, oilQty: oilQty, alcQty: alcQty,
      oil: oil, alc: alc, density: dens
    };
  }
  /* تحديث سطري الزيت والكحول في التركيبة حسب النسبة (ما لم يكن معدّل يدويًا) */
  function applyRecipeMix(db, recipe) {
    var m = mixQuantities(db, recipe);
    if (!m.sizeMl || !m.concPct) return recipe;
    recipe.items = recipe.items || [];
    function put(role, itemId, qty) {
      if (!itemId || qty === null) return;
      var row = recipe.items.filter(function (l) { return l.role === role; })[0];
      if (row) {
        if (!row.manual) row.qty = qty;
        row.itemId = itemId;
      } else {
        recipe.items.push({ itemId: itemId, qty: qty, role: role });
      }
    }
    put('oil', recipe.oilItemId, m.oilQty);
    put('alcohol', recipe.alcoholItemId, m.alcQty);
    return recipe;
  }
  /* تكلفة الزيت والكحول منفصلين + الباقي */
  function recipeBreakdown(db, recipe) {
    var m = mixQuantities(db, recipe);
    var rc = recipeCost(db, recipe);
    var oilCost = 0, alcCost = 0, otherCost = 0;
    rc.rows.forEach(function (r) {
      var line = recipe.items.filter(function (l) { return l.itemId === r.itemId; })[0] || {};
      if (line.role === 'oil') oilCost += r.line;
      else if (line.role === 'alcohol') alcCost += r.line;
      else otherCost += r.line;
    });
    return {
      mix: m, rows: rc.rows, total: rc.total, unitCost: rc.unitCost,
      oilCost: r2(oilCost), alcoholCost: r2(alcCost), otherCost: r2(otherCost)
    };
  }

  var Core = {
    uid: uid, num: num, r2: r2, money: money, qty: qty,
    todayISO: todayISO, isoOf: isoOf, fmtDate: fmtDate, parseDate: parseDate,
    monthStart: monthStart, yearStart: yearStart, addDays: addDays, periodLabel: periodLabel,
    emptyDb: emptyDb, CHART: CHART, ACC: ACC, STOCK_ACC: STOCK_ACC, ITEM_CATS: ITEM_CATS, INV_TYPES: INV_TYPES, PAY_LABEL: PAY_LABEL,
    acc: acc, accName: accName, accSort: accSort, codeFamily: codeFamily,
    entryTotals: entryTotals, validateEntry: validateEntry, addEntry: addEntry, nextNo: nextNo,
    peekNo: peekNo, ensureCounter: ensureCounter, nextCode: nextCode, itemPrefix: itemPrefix,
    nextItemCode: nextItemCode, nextPartyCode: nextPartyCode, nextRecipeCode: nextRecipeCode, nextAccountCode: nextAccountCode, ITEM_PREFIX: ITEM_PREFIX,
    removeEntriesBySource: removeEntriesBySource,
    accountBalance: accountBalance, rawBalance: rawBalance, sumsByAccount: sumsByAccount,
    ledgerRows: ledgerRows, trialBalance: trialBalance, incomeStatement: incomeStatement, balanceSheet: balanceSheet,
    partyStatement: partyStatement, partyBalance: partyBalance,
    stockOf: stockOf, stockValue: stockValue, itemById: itemById, addMove: addMove,
    invoiceTotals: invoiceTotals, saveInvoice: saveInvoice, deleteInvoice: deleteInvoice,
    savePayment: savePayment, deletePayment: deletePayment, vatReport: vatReport,
    VERSION: APP_VERSION, toCSV: toCSV, parseCSV: parseCSV, dashboard: dashboard, inPeriod: inPeriod, byDateThenNo: byDateThenNo,
    defaultWarehouses: defaultWarehouses, warehouses: warehouses, whById: whById, defaultWhId: defaultWhId,
    whName: whName, whCode: whCode, whOfKind: whOfKind, stockByWh: stockByWh, stockInOut: stockInOut, whValue: whValue, WH_KINDS: WH_KINDS,
    tomb: tomb, whSetQty: whSetQty, whCats: whCats, whAllowsItem: whAllowsItem, WH_CATS: WH_CATS,
    itemHomeWh: itemHomeWh, rebalancePlan: rebalancePlan, rebalanceToItemWhs: rebalanceToItemWhs, undoRebalance: undoRebalance,
    normCode: normCode, dupCode: dupCode, normName: normName, findItemsByName: findItemsByName,
    saveTransfer: saveTransfer, deleteTransfer: deleteTransfer, finishProduction: finishProduction,
    UNITS: UNITS, unitCode: unitCode, unitLabel: unitLabel, unitFamily: unitFamily, unitFactor: unitFactor,
    unitsOf: unitsOf, toItemQty: toItemQty, toItemPrice: toItemPrice, qtyLabel: qtyLabel,
    recipeById: recipeById, recipeCost: recipeCost, productionNeeds: productionNeeds,
    productionCheck: productionCheck, pickSourceWh: pickSourceWh, saveProduction: saveProduction, deleteProduction: deleteProduction,
    recipeMargin: recipeMargin, oilDensity: oilDensity, mixQuantities: mixQuantities,
    applyRecipeMix: applyRecipeMix, recipeBreakdown: recipeBreakdown
  };

  root.Core = Core;
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
})(typeof window !== 'undefined' ? window : globalThis);
