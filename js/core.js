/* ============================================================
   مزاج — محرك المحاسبة (منطق فقط، بدون واجهة)
   يعمل في المتصفح وفي Node للاختبار
   ============================================================ */
(function (root) {
  'use strict';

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
      parties: [], payments: [], cash: [], settings: {}, counters: {}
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
  function addEntry(db, e) {
    e.id = e.id || uid('e');
    e.lines = (e.lines || []).map(function (l) {
      return { account: l.account, debit: r2(l.debit), credit: r2(l.credit), party: l.party || null, note: l.note || '' };
    });
    e.date = e.date || todayISO();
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
  function stockOf(db, itemId) {
    var q = 0;
    db.moves.forEach(function (m) { if (m.itemId === itemId) q += num(m.qty); });
    return Math.round(q * 1000) / 1000;
  }
  function stockValue(db) {
    return r2(db.items.reduce(function (s, it) { return s + stockOf(db, it.id) * num(it.cost); }, 0));
  }
  function itemById(db, id) { return db.items.find(function (i) { return i.id === id; }) || null; }
  function addMove(db, mv) {
    mv.id = mv.id || uid('mv');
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
    inv.date = inv.date || todayISO();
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
      addMove(db, {
        date: inv.date, itemId: l.itemId, qty: r2(num(l.qty) * direction), cost: cost,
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
  }

  /* ---------- الخزينة والبنك ---------- */
  function savePayment(db, p) {
    p.id = p.id || uid('pay');
    p.date = p.date || todayISO();
    p.no = p.no || nextNo(db, 'pay', 'R');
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

  var Core = {
    uid: uid, num: num, r2: r2, money: money, qty: qty,
    todayISO: todayISO, isoOf: isoOf, fmtDate: fmtDate, parseDate: parseDate,
    monthStart: monthStart, yearStart: yearStart, addDays: addDays, periodLabel: periodLabel,
    emptyDb: emptyDb, CHART: CHART, ACC: ACC, STOCK_ACC: STOCK_ACC, ITEM_CATS: ITEM_CATS, INV_TYPES: INV_TYPES, PAY_LABEL: PAY_LABEL,
    acc: acc, accName: accName, accSort: accSort, codeFamily: codeFamily,
    entryTotals: entryTotals, validateEntry: validateEntry, addEntry: addEntry, nextNo: nextNo,
    removeEntriesBySource: removeEntriesBySource,
    accountBalance: accountBalance, rawBalance: rawBalance, sumsByAccount: sumsByAccount,
    ledgerRows: ledgerRows, trialBalance: trialBalance, incomeStatement: incomeStatement, balanceSheet: balanceSheet,
    partyStatement: partyStatement, partyBalance: partyBalance,
    stockOf: stockOf, stockValue: stockValue, itemById: itemById, addMove: addMove,
    invoiceTotals: invoiceTotals, saveInvoice: saveInvoice, deleteInvoice: deleteInvoice,
    savePayment: savePayment, deletePayment: deletePayment, vatReport: vatReport,
    toCSV: toCSV, parseCSV: parseCSV, dashboard: dashboard, inPeriod: inPeriod, byDateThenNo: byDateThenNo
  };

  root.Core = Core;
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
})(typeof window !== 'undefined' ? window : globalThis);
