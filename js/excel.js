/* ============================================================
   مزاج — محاسبة | إكسيل: تصدير، نموذج، استيراد
   ============================================================ */
(function () {
  'use strict';
  var C = window.Core;

  function X() { return window.XLSX; }
  function ready() { return !!window.XLSX; }
  function db() { return window.App.db; }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function save() { window.App.save(); }

  /* ---------- أدوات ---------- */
  function sheet(aoa, widths) {
    var ws = X().utils.aoa_to_sheet(aoa);
    if (widths) ws['!cols'] = widths.map(function (w) { return { wch: w }; });
    return ws;
  }
  function writeBook(name, sheets) {
    var wb = X().utils.book_new();
    sheets.forEach(function (s) {
      X().utils.book_append_sheet(wb, sheet(s.aoa, s.widths), String(s.name).slice(0, 31));
    });
    X().writeFile(wb, name + '-' + C.todayISO() + '.xlsx', { bookType: 'xlsx' });
  }
  function readFile(cb) {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.xlsx,.xls,.csv';
    inp.onchange = function () {
      var f = inp.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var wb = X().read(new Uint8Array(r.result), { type: 'array' });
          cb(wb, f.name);
        } catch (e) { window.App.toast('الملف مش مقروء: ' + e.message, true); }
      };
      r.readAsArrayBuffer(f);
    };
    inp.click();
  }
  function rowsOf(wb, nameOrIndex) {
    var ws = typeof nameOrIndex === 'number' ? wb.Sheets[wb.SheetNames[nameOrIndex]] : (wb.Sheets[nameOrIndex] || wb.Sheets[wb.SheetNames[0]]);
    if (!ws) return [];
    var aoa = X().utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    return aoa.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }
  function mapHeader(row) {
    var m = {};
    row.forEach(function (h, i) { m[String(h).trim()] = i; });
    return m;
  }
  function cell(row, m, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (m[keys[i]] !== undefined) {
        var v = row[m[keys[i]]];
        return v === undefined || v === null ? '' : String(v).trim();
      }
    }
    return '';
  }
  function numv(row, m, keys) { return C.num(cell(row, m, keys)); }
  function datev(row, m, keys) {
    var v = cell(row, m, keys);
    if (!v) return C.todayISO();
    if (/^\d+(\.\d+)?$/.test(v) && +v > 20000) { // تاريخ إكسيل الرقمي
      var d = new Date(Math.round((+v - 25569) * 86400 * 1000));
      return C.isoOf(d);
    }
    return C.parseDate(v) || C.todayISO();
  }

  /* ---------- تحويلات القيم ---------- */
  var CAT_AR = { oil: 'زيوت', bottle: 'زجاجات', alcohol: 'كحول', finished: 'منتج نهائي', other: 'أخرى' };
  var CAT_EN = { 'زيوت': 'oil', 'زيت': 'oil', 'oil': 'oil', 'زجاجات': 'bottle', 'زجاجة': 'bottle', 'bottle': 'bottle', 'كحول': 'alcohol', 'alcohol': 'alcohol', 'منتج نهائي': 'finished', 'منتج': 'finished', 'finished': 'finished', 'أخرى': 'other', 'اخرى': 'other', 'other': 'other' };
  var TYPE_AR = { asset: 'أصول', liability: 'التزامات', equity: 'حقوق ملكية', revenue: 'إيرادات', expense: 'مصروفات' };
  var TYPE_EN = { 'أصول': 'asset', 'asset': 'asset', 'التزامات': 'liability', 'liability': 'liability', 'حقوق ملكية': 'equity', 'equity': 'equity', 'إيرادات': 'revenue', 'revenue': 'revenue', 'مصروفات': 'expense', 'expense': 'expense' };
  var INV_AR = { sale: 'فاتورة بيع', purchase: 'فاتورة شراء', sale_return: 'مرتجع بيع', purchase_return: 'مرتجع شراء' };
  var INV_EN = { 'فاتورة بيع': 'sale', 'بيع': 'sale', 'sale': 'sale', 'فاتورة شراء': 'purchase', 'شراء': 'purchase', 'purchase': 'purchase', 'مرتجع بيع': 'sale_return', 'sale_return': 'sale_return', 'مرتجع شراء': 'purchase_return', 'purchase_return': 'purchase_return' };
  var PAY_AR = { receipt: 'تحصيل', payment: 'دفعة', expense: 'مصروف', transfer: 'تحويل', capital: 'رأس مال', draw: 'مسحوبات' };
  var PAY_EN = { 'تحصيل': 'receipt', 'receipt': 'receipt', 'دفعة': 'payment', 'دفع': 'payment', 'payment': 'payment', 'مصروف': 'expense', 'expense': 'expense', 'تحويل': 'transfer', 'transfer': 'transfer', 'رأس مال': 'capital', 'capital': 'capital', 'مسحوبات': 'draw', 'draw': 'draw' };
  var PTYPE_AR = { customer: 'عميل', supplier: 'مورد' };
  var PTYPE_EN = { 'عميل': 'customer', 'customer': 'customer', 'مورد': 'supplier', 'supplier': 'supplier' };

  function unitOf(v, fallback) { var u = C.unitCode(v); return u || fallback || 'pc'; }

  /* ---------- مطابقة أسماء الأصناف بمرونة ---------- */
  function findItem(nameOrCode) {
    var r = C.findItemsByName(db(), nameOrCode);
    if (!r.matches.length) return null;
    if (r.matches.length > 1) return { ambiguous: r.matches, tier: r.tier };
    return { item: r.matches[0], fuzzy: r.tier > 0 };
  }

  /* ---------- أصناف جديدة من الاستيراد ---------- */
  var WEIGHT_U = ['g', 'kg'], VOL_U = ['ml', 'l'];
  function guessCat(unit) {
    if (WEIGHT_U.indexOf(unit) >= 0) return 'oil';
    if (VOL_U.indexOf(unit) >= 0) return 'alcohol';
    return 'other';
  }
  function nextItemCode() {
    var n = db().items.length + 1, code;
    do { code = 'IT-' + String(n).padStart(4, '0'); n++; } while (C.dupCode(db().items, code));
    return code;
  }
  function createMissingItems(list) {
    var made = [];
    list.forEach(function (m) {
      var it = {
        id: C.uid('it'), code: nextItemCode(), name: m.name, cat: guessCat(m.unit || 'pc'),
        unit: m.unit || 'pc', cost: 0, salePrice: 0, minQty: 0,
        wh: C.defaultWhId(db()), updatedAt: Date.now()
      };
      db().items.push(it);
      made.push(it);
    });
    return made;
  }

  /* ---------- منع تكرار الأكواد ---------- */
  // بيرجع أول كود متكرر جوه الملف نفسه، مع أرقام السطور (سطر الهيدر = 1)
  function dupInFile(rows, getCode) {
    var seen = {};
    var out = [];
    rows.forEach(function (r, idx) {
      var code = C.normCode(getCode(r));
      if (!code) return;
      var line = idx + 2;
      if (seen[code]) out.push({ code: code, first: seen[code], again: line });
      else seen[code] = line;
    });
    return out;
  }
  function dupMsg(what, dups) {
    return dups.slice(0, 3).map(function (d) {
      return what + ' ' + d.code + ' مكرر — السطر ' + d.first + ' والسطر ' + d.again;
    }).join(' | ');
  }

  /* ---------- مواصفات الشاشات ---------- */
  var SPECS = {};

  /* 1) الأصناف */
  SPECS.items = {
    title: 'الأصناف',
    exportSheets: function () {
      // لو فيه مخزن مختار في شاشة المخزون، بنصدّر أصناف المخزن ده برصيده هو بس
      var wf = window.App && window.App.whFilter ? window.App.whFilter : null;
      var w = wf ? C.whById(db(), wf) : null;
      var aoa = [['الكود', 'الاسم', 'النوع', 'الوحدة', 'التكلفة', 'سعر البيع', 'الحد الأدنى', 'المخزن', 'وارد', 'صادر', wf ? 'رصيد المخزن' : 'الرصيد', 'القيمة']];
      db().items.forEach(function (i) {
        var io = C.stockInOut(db(), i.id, wf || null);
        var q = io.balance;
        if (wf && !C.whAllowsItem(db(), wf, i)) return; // المخزن بيصدّر أصنافه هو بس (بالرصيد أو من غيره)
        aoa.push([i.code || '', i.name, CAT_AR[i.cat] || 'أخرى', C.unitLabel(i.unit), C.num(i.cost), C.num(i.salePrice), C.num(i.minQty), wf ? ((w && w.code ? w.code + ' • ' : '') + (w ? w.name : '')) : C.whName(db(), i.wh), io.inQ, io.outQ, q, C.r2(q * C.num(i.cost))]);
      });
      var nm = wf ? ('أصناف ' + ((w && w.code ? w.code + ' ' : '') + (w ? w.name : ''))).slice(0, 31) : 'الأصناف';
      return [{ name: nm, aoa: aoa, widths: [12, 32, 12, 10, 12, 12, 12, 20, 10, 10, 14, 14] }];
    },
    template: function () {
      return [{ name: 'الأصناف', aoa: [
        ['الكود', 'الاسم', 'النوع', 'الوحدة', 'التكلفة', 'سعر البيع', 'الحد الأدنى', 'المخزن'],
        ['OIL-100', 'زيت عود هندي', 'زيوت', 'جرام', 0.35, 0, 100, 'مخزن الزيوت'],
        ['BTL-050', 'زجاجة 50 مل', 'زجاجات', 'قطعة', 12, 0, 50, 'مخزن الزجاجات'],
        ['FIN-100', 'برفان عود رويال 50 مل', 'منتج نهائي', 'قطعة', 0, 850, 5, 'مخزن المنتجات التامة']
      ], widths: [12, 32, 12, 10, 12, 12, 12, 20] }];
    },
    importable: true,
    importFn: function (wb) {
      var rows = rowsOf(wb, 0), h = mapHeader(rows[0]), n = { added: 0, updated: 0, errors: [], notes: [] };
      var dup = dupInFile(rows.slice(1), function (r) { return cell(r, h, ['الكود', 'كود', 'code']); });
      if (dup.length) { n.errors.push(dupMsg('كود الصنف', dup)); return n; }
      rows.slice(1).forEach(function (r, idx) {
        var name = cell(r, h, ['الاسم', 'اسم الصنف', 'name']);
        if (!name) return;
        var code = cell(r, h, ['الكود', 'كود', 'code']);
        if (code) {
          var clash = db().items.filter(function (x) { return C.normCode(x.code) === C.normCode(code) && C.normCode(x.name) !== C.normCode(name); })[0];
          if (clash) { n.errors.push('السطر ' + (idx + 2) + ': الكود ' + code + ' مستخدم بالفعل في الصنف «' + clash.name + '»'); return; }
        }
        var it = db().items.filter(function (x) { return (code && x.code === code) || (!code && x.name === name); })[0];
        var isNew = !it;
        if (!it) it = { id: C.uid('it'), cost: 0, updatedAt: 1 };
        it.name = name;
        if (code) it.code = code;
        it.cat = CAT_EN[cell(r, h, ['النوع', 'التصنيف'])] || it.cat || 'other';
        it.unit = unitOf(cell(r, h, ['الوحدة']), it.unit || 'pc');
        var cost = numv(r, h, ['التكلفة', 'تكلفة الوحدة']);
        if (cost) it.cost = cost;
        it.salePrice = numv(r, h, ['سعر البيع', 'السعر']);
        it.minQty = numv(r, h, ['الحد الأدنى', 'حد الطلب']);
        var whNameVal = cell(r, h, ['المخزن']);
        if (whNameVal) {
          var w = C.warehouses(db()).filter(function (x) { return x.name === whNameVal; })[0];
          if (w) it.wh = w.id; else { n.notes = n.notes || []; n.notes.push('مخزن غير معروف: ' + whNameVal); }
        }
        if (!it.wh) it.wh = C.defaultWhId(db());
        it.updatedAt = Date.now();
        if (isNew) { db().items.push(it); n.added++; } else n.updated++;
      });
      return n;
    }
  };

  /* 2) العملاء والموردون */
  SPECS.parties = {
    title: 'العملاء والموردون',
    exportSheets: function () {
      var aoa = [['الاسم', 'النوع', 'التليفون', 'العنوان', 'الرصيد', 'ملاحظات']];
      db().parties.forEach(function (p) {
        aoa.push([p.name, PTYPE_AR[p.type] || p.type, p.phone || '', p.address || '', C.partyBalance(db(), p.id), p.notes || '']);
      });
      return [{ name: 'العملاء والموردون', aoa: aoa, widths: [28, 10, 16, 30, 14, 26] }];
    },
    template: function () {
      return [{ name: 'العملاء والموردون', aoa: [
        ['الاسم', 'النوع', 'التليفون', 'العنوان', 'ملاحظات'],
        ['محل عطور النور', 'عميل', '01000000000', 'الجيزة', ''],
        ['مورد زيوت جولدن مان', 'مورد', '01111111111', 'القاهرة', '']
      ], widths: [28, 10, 16, 30, 26] }];
    },
    importable: true,
    importFn: function (wb) {
      var rows = rowsOf(wb, 0), h = mapHeader(rows[0]), n = { added: 0, updated: 0, errors: [], notes: [] };
      var dup = dupInFile(rows.slice(1), function (r) { return cell(r, h, ['الاسم', 'اسم العميل', 'الاسم / الشركة']); });
      if (dup.length) { n.errors.push(dupMsg('الاسم', dup)); return n; }
      rows.slice(1).forEach(function (r) {
        var name = cell(r, h, ['الاسم', 'اسم العميل', 'الاسم / الشركة']);
        if (!name) return;
        var p = db().parties.filter(function (x) { return x.name === name; })[0];
        var isNew = !p;
        if (!p) p = { id: C.uid('pt'), updatedAt: 1 };
        p.name = name;
        p.type = PTYPE_EN[cell(r, h, ['النوع'])] || p.type || 'customer';
        p.phone = cell(r, h, ['التليفون', 'الهاتف', 'الموبايل']) || p.phone || '';
        p.address = cell(r, h, ['العنوان']) || p.address || '';
        p.notes = cell(r, h, ['ملاحظات']) || p.notes || '';
        p.updatedAt = Date.now();
        if (isNew) { db().parties.push(p); n.added++; } else n.updated++;
      });
      return n;
    }
  };

  /* 3) دليل الحسابات */
  SPECS.accounts = {
    title: 'دليل الحسابات',
    exportSheets: function () {
      var aoa = [['الكود', 'الاسم', 'النوع', 'الحساب الأب', 'الرصيد']];
      C.accSort(db()).forEach(function (a) {
        aoa.push([a.code, a.name, TYPE_AR[a.type] || a.type, a.parent || '', C.accountBalance(db(), a.code)]);
      });
      return [{ name: 'دليل الحسابات', aoa: aoa, widths: [10, 34, 14, 12, 14] }];
    },
    template: function () {
      return [{ name: 'دليل الحسابات', aoa: [
        ['الكود', 'الاسم', 'النوع', 'الحساب الأب'],
        ['5210', 'مصروف صيانة', 'مصروفات', '5000'],
        ['1130', 'خزينة الفرع', 'أصول', '1100']
      ], widths: [10, 34, 14, 12] }];
    },
    importable: true,
    importFn: function (wb) {
      var rows = rowsOf(wb, 0), h = mapHeader(rows[0]), n = { added: 0, updated: 0, errors: [], notes: [] };
      var dup = dupInFile(rows.slice(1), function (r) { return cell(r, h, ['الكود', 'كود الحساب']); });
      if (dup.length) { n.errors.push(dupMsg('كود الحساب', dup)); return n; }
      rows.slice(1).forEach(function (r, idx) {
        var code = cell(r, h, ['الكود', 'كود الحساب']), name = cell(r, h, ['الاسم', 'اسم الحساب']);
        if (!code || !name) return;
        var a = C.acc(db(), code);
        if (a && C.normCode(a.name) !== C.normCode(name)) {
          n.errors.push('السطر ' + (idx + 2) + ': كود الحساب ' + code + ' مستخدم بالفعل في «' + a.name + '»');
          return;
        }
        var isNew = !a;
        if (!a) a = { id: C.uid('acc'), updatedAt: 1, opening: 0 };
        a.code = code; a.name = name;
        a.type = TYPE_EN[cell(r, h, ['النوع'])] || a.type || 'expense';
        a.parent = cell(r, h, ['الحساب الأب', 'الأب']) || a.parent || null;
        a.leaf = !db().accounts.some(function (x) { return x.parent === a.code && x.code !== a.code; });
        a.updatedAt = Date.now();
        if (isNew) { db().accounts.push(a); n.added++; } else n.updated++;
      });
      return n;
    }
  };

  /* 4) الخزينة والبنك */
  SPECS.cash = {
    title: 'الخزينة والبنك',
    exportSheets: function () {
      var aoa = [['الاسم', 'النوع', 'الحساب', 'الرصيد']];
      db().cash.forEach(function (c) {
        aoa.push([c.name, c.kind === 'bank' ? 'بنك' : 'خزينة', C.accName(db(), c.account), C.accountBalance(db(), c.account)]);
      });
      var moves = [['رقم', 'التاريخ', 'النوع', 'الطرف', 'المبلغ', 'الخزينة/البنك', 'البيان']];
      db().payments.forEach(function (p) {
        moves.push([p.no, C.fmtDate(p.date), PAY_AR[p.type] || p.type, p.partyName || '', C.num(p.amount), C.accName(db(), p.cashAccount || p.fromAccount || ''), p.note || '']);
      });
      return [
        { name: 'الخزائن', aoa: aoa, widths: [22, 10, 26, 14] },
        { name: 'الحركات', aoa: moves, widths: [12, 12, 12, 24, 14, 22, 26] }
      ];
    },
    template: function () {
      return [
        { name: 'الخزائن', aoa: [['الاسم', 'النوع'], ['خزينة الفرع', 'خزينة'], ['بنك CIB', 'بنك']], widths: [22, 10] },
        { name: 'الحركات', aoa: [
          ['الرقم', 'التاريخ', 'النوع', 'الطرف', 'المبلغ', 'الخزينة/البنك', 'البيان'],
          ['', '25/12/2026', 'تحصيل', 'محل عطور النور', 1500, 'الخزينة', 'دفعة من عميل'],
          ['', '25/12/2026', 'مصروف', '', 300, 'الخزينة', 'شحن أوردر']
        ], widths: [12, 12, 12, 24, 14, 22, 26] }
      ];
    },
    importable: true,
    importFn: function (wb) {
      var n = { added: 0, updated: 0, errors: [] };
      var rows = rowsOf(wb, 0), h = mapHeader(rows[0]);
      rows.slice(1).forEach(function (r) {
        var name = cell(r, h, ['الاسم']);
        if (!name) return;
        var c = db().cash.filter(function (x) { return x.name === name; })[0];
        if (c) { n.updated++; return; }
        var parent = '1100', maxc = 0;
        db().accounts.forEach(function (a) { if (a.parent === parent && /^11\d\d$/.test(a.code)) maxc = Math.max(maxc, +a.code); });
        var code = String(maxc ? maxc + 1 : 1111);
        db().accounts.push({ id: C.uid('acc'), code: code, name: name, type: 'asset', parent: parent, leaf: true, updatedAt: Date.now() });
        db().cash.push({ id: C.uid('c'), name: name, kind: cell(r, h, ['النوع']) === 'بنك' ? 'bank' : 'cash', account: code, opening: 0, updatedAt: Date.now() });
        n.added++;
      });
      // حركات الخزينة
      var mv = rowsOf(wb, 'الحركات');
      if (mv.length > 1) {
        var hm = mapHeader(mv[0]);
        mv.slice(1).forEach(function (r) {
          var type = PAY_EN[cell(r, hm, ['النوع'])] || 'expense';
          var amount = numv(r, hm, ['المبلغ']);
          if (!amount) return;
          var partyName = cell(r, hm, ['الطرف']);
          var party = db().parties.filter(function (x) { return x.name === partyName; })[0];
          var cashName = cell(r, hm, ['الخزينة/البنك', 'الخزينة']);
          var cash = db().cash.filter(function (x) { return x.name === cashName; })[0] || db().cash[0];
          var obj = {
            id: C.uid('pay'), type: type, date: datev(r, hm, ['التاريخ']), amount: amount,
            cashAccount: cash.account, partyId: party ? party.id : null, partyName: party ? party.name : '',
            note: cell(r, hm, ['البيان', 'ملاحظات']) || PAY_AR[type]
          };
          if (type === 'transfer') { obj.fromAccount = cash.account; obj.toAccount = C.ACC.BANK; }
          if (type === 'expense') obj.expenseAccount = '5209';
          var res = C.savePayment(db(), obj);
          if (res.error) n.errors.push('حركة: ' + res.error); else n.added++;
        });
      }
      return n;
    }
  };

  /* 5) الفواتير — مواصفة لكل نوع على حدة (بيع / شراء / مرتجع بيع / مرتجع شراء) */
  function invSpec(type) {
    var label = type ? INV_AR[type] : 'كل الفواتير';
    var isSale = type === 'sale' || type === 'sale_return';
    var partyWord = isSale ? 'العميل' : 'المورد';
    function headCols() {
      return (type ? [] : ['النوع']).concat(['رقم الفاتورة', 'التاريخ', 'الطرف', 'المخزن', 'الخصم', 'ملاحظات']);
    }
    function lineCols() { return ['رقم الفاتورة', 'كود الصنف', 'الصنف', 'الكمية', 'الوحدة', 'السعر', 'الضريبة %']; }
    function partyOf(inv) {
      return inv.partyName || (C.partyById ? (C.partyById(db(), inv.partyId) || {}).name : '') || '';
    }
    var SAMPLE_NO = { sale: 'S-1001', purchase: 'P-1001', sale_return: 'SR-1001', purchase_return: 'PR-1001' };
    function sample() {
      var party = db().parties.filter(function (p) { return p.type === (isSale ? 'customer' : 'supplier'); })[0];
      var item = db().items[0];
      return {
        no: SAMPLE_NO[type] || 'INV-1001',
        party: party ? party.name : (isSale ? 'محل عطور النور' : 'مورد الزيوت'),
        item: item ? item.name : 'برفان عود رويال 50 مل',
        itemCode: item ? (item.code || '') : 'FIN-001',
        itemUnit: item ? C.unitLabel(item.unit) : 'قطعة',
        price: item ? C.num(item.cost || item.salePrice || 0) : 850
      };
    }
    return {
      title: label,
      type: type || null,
      exportSheets: function () {
        var head = [headCols()];
        var lines = [lineCols()];
        db().invoices.filter(function (inv) { return !type || inv.type === type; }).forEach(function (inv) {
          head.push((type ? [] : [INV_AR[inv.type] || inv.type]).concat([inv.no, C.fmtDate(inv.date), partyOf(inv), C.whName(db(), inv.wh), C.num(inv.discount), inv.notes || '']));
          inv.items.forEach(function (l) {
            var it = C.itemById(db(), l.itemId) || {};
            lines.push([inv.no, it.code || l.code || '', it.name || l.name, C.num(l.qty), C.unitLabel(it.unit), C.num(l.price), C.num(l.vat)]);
          });
        });
        return [
          { name: label.slice(0, 31), aoa: head, widths: (type ? [14, 12, 26, 18, 10, 26] : [14, 14, 12, 26, 18, 10, 26]) },
          { name: 'البنود', aoa: lines, widths: [14, 12, 30, 10, 10, 12, 10] }
        ];
      },
      template: function () {
        var sm = sample();
        var head = [headCols()];
        head.push((type ? [] : [label]).concat([sm.no, '25/12/2026', sm.party, C.whName(db(), C.defaultWhId(db)), 0, '']));
        var lines = [lineCols(), [sm.no, sm.itemCode, sm.item, 2, sm.itemUnit, sm.price, 14]];
        var help = [['إزاي تستخدم الملف ده'], ['']];
        if (type === 'sale') help = help.concat([
          ['1) املا صف في شيت «' + label + '» لكل فاتورة، وسطر في شيت «البنود» لكل صنف.'],
          ['2) رقم الفاتورة لازم يكون واحد في الراس وفي كل بنودها — لو الرقم موجود عندك قبل كده، الفاتورة بتتحدّث مش بتتكرر.'],
          ['3) التاريخ بصيغة يوم/شهر/سنة (25/12/2026) أو تاريخ إكسيل.'],
          ['4) المخزن: اسم المخزن اللي البضاعة هتخرج منه (مخزن المنتجات التامة مثلًا). سايبه فاضي = المخزن الرئيسي.'],
          ['5) فاتورة البيع بتنزّل المخزون وتزوّد مديونية العميل.']
        ]);
        else if (type === 'purchase') help = help.concat([
          ['1) املا صف في شيت «' + label + '» لكل فاتورة، وسطر في شيت «البنود» لكل صنف.'],
          ['2) رقم الفاتورة لازم يكون واحد في الراس وفي كل بنودها — لو الرقم موجود عندك قبل كده، الفاتورة بتتحدّث مش بتتكرر.'],
          ['3) التاريخ بصيغة يوم/شهر/سنة (25/12/2026) أو تاريخ إكسيل.'],
          ['4) المخزن: اسم المخزن اللي البضاعة هتدخل عليه (مخزن الزيوت، الكحول، الزجاجات). سايبه فاضي = المخزن الرئيسي.'],
          ['5) السعر في البنود هو سعر الشراء — التطبيق بيحدّث متوسط تكلفة الصنف على أساسه.']
        ]);
        else if (type === 'sale_return') help = help.concat([
          ['1) ده مرتجع بيع: بضاعة راجعة من العميل — المخزون بيرجع للمخزن ومديونية العميل بتقل.'],
          ['2) رقم الفاتورة هنا رقم إشعار المرتجع (مثلًا SR-1001)، مش رقم فاتورة البيع الأصلية.'],
          ['3) المخزن: المخزن اللي البضاعة هترجع له. سايبه فاضي = المخزن الرئيسي.'],
          ['4) السعر هو سعر البيع اللي هيتخصم للعميل.']
        ]);
        else if (type === 'purchase_return') help = help.concat([
          ['1) ده مرتجع شراء: بضاعة راجعة للمورد — المخزون بيخرج من المخزن ومديونية المورد بتقل.'],
          ['2) رقم الفاتورة هنا رقم إشعار المرتجع (مثلًا PR-1001)، مش رقم فاتورة الشراء الأصلية.'],
          ['3) المخزن: المخزن اللي البضاعة هتخرج منه. سايبه فاضي = المخزن الرئيسي.'],
          ['4) لو الكمية أكبر من رصيد المخزن، التطبيق بيسحب من مخزن الصنف الأساسي.']
        ]);
        else help = help.concat([['الملف ده فيه كل أنواع الفواتير مع بعض — عمود «النوع» هو اللي بيحدد نوع كل فاتورة.']]);
        return [
          { name: label.slice(0, 31), aoa: head, widths: (type ? [14, 12, 26, 18, 10, 26] : [14, 14, 12, 26, 18, 10, 26]) },
          { name: 'البنود', aoa: lines, widths: [14, 12, 30, 10, 10, 12, 10] },
          { name: 'تعليمات', aoa: help, widths: [90] }
        ];
      },
      importable: true,
      importFn: function (wb) {
        var n = { added: 0, updated: 0, errors: [], notes: [] };
        var heads = rowsOf(wb, 0);
        if (!heads.length) { n.errors.push('الملف فاضي'); return n; }
        var hh = mapHeader(heads[0]);
        var lines = rowsOf(wb, 'البنود');
        var lh = lines.length ? mapHeader(lines[0]) : {};
        // منع تكرار رقم الفاتورة جوه الملف نفسه (لكل نوع على حدة)
        var seenNo = {};
        heads.slice(1).forEach(function (r, idx) {
          var no = C.normCode(cell(r, hh, ['رقم الفاتورة', 'الفاتورة', 'رقم الإشعار']));
          if (!no) return;
          var line = idx + 2;
          if (seenNo[no]) n.errors.push('رقم الفاتورة ' + no + ' مكرر — السطر ' + seenNo[no] + ' والسطر ' + line);
          else seenNo[no] = line;
        });
        if (n.errors.length) return n;

        // أصناف مش موجودة؟ في الشراء ومرتجع الشراء نقدر نعملها أصناف جديدة بعد موافقة المستخدم
        var canCreate = type === 'purchase' || type === 'purchase_return';
        var seenNames = {}, toCreate = [], matched = [];
        lines.slice(1).forEach(function (r, idx) {
          var itemName = cell(r, lh, ['الصنف', 'اسم الصنف']);
          var itemCode = cell(r, lh, ['كود الصنف', 'الكود']);
          if (!itemName && !itemCode) return;
          var found = (itemCode && findItem(itemCode)) || findItem(itemName);
          if (found && found.ambiguous) {
            n.errors.push('السطر ' + (idx + 2) + ': فيه أكتر من صنف مطابق لـ «' + itemName + '» — ' +
              found.ambiguous.map(function (x) { return x.name; }).join('، ') + '. اكتب الاسم بالظبط زي ما هو في المخزون.');
            return;
          }
          if (found) {
            if (found.fuzzy) matched.push(itemName + ' ← ' + found.item.name);
            return;
          }
          var key = C.normName(itemName);
          if (seenNames[key]) return;
          seenNames[key] = true;
          if (canCreate) {
            toCreate.push({ name: itemName, unit: unitOf(cell(r, lh, ['الوحدة']), 'pc'), line: idx + 2 });
          } else {
            n.errors.push('السطر ' + (idx + 2) + ': صنف مش موجود في قائمة الأصناف — ' + itemName);
          }
        });
        if (n.errors.length) return n;
        if (toCreate.length) {
          createMissingItems(toCreate);
          n.created = toCreate.map(function (m) { return m.name; });
          n.notes.push('اتعمل ' + toCreate.length + ' صنف جديد');
        }
        if (matched.length) n.notes.push('اتطابق ' + matched.length + ' صنف بأسماء قريبة');

        var byNo = {};
        lines.slice(1).forEach(function (r) {
          var no = cell(r, lh, ['رقم الفاتورة', 'الفاتورة', 'رقم الإشعار']);
          if (!no) return;
          var itemName = cell(r, lh, ['الصنف', 'اسم الصنف']);
          var itemCode = cell(r, lh, ['كود الصنف', 'الكود']);
          var f = (itemCode && findItem(itemCode)) || findItem(itemName);
          if (f && f.ambiguous) {
            n.errors.push('السطر ' + (idx + 2) + ': فيه أكتر من صنف مطابق لـ «' + itemName + '» — ' +
              f.ambiguous.map(function (x) { return x.name; }).join('، '));
            return;
          }
          var item = f && f.item;
          if (!item) { n.errors.push('السطر ' + (idx + 2) + ': صنف مش موجود — ' + itemName); return; }
          var unit = unitOf(cell(r, lh, ['الوحدة']), item.unit);
          (byNo[no] = byNo[no] || []).push({
            itemId: item.id, name: item.name,
            qty: C.toItemQty(item, numv(r, lh, ['الكمية']), unit),
            price: C.toItemPrice(item, numv(r, lh, ['السعر']), unit),
            vat: numv(r, lh, ['الضريبة %', 'الضريبة'])
          });
        });
        heads.slice(1).forEach(function (r) {
          var no = cell(r, hh, ['رقم الفاتورة', 'الفاتورة', 'رقم الإشعار']);
          if (!no) { n.errors.push('فيه فاتورة من غير رقم'); return; }
          var rowType = type || INV_EN[cell(r, hh, ['النوع'])] || 'sale';
          var partyName = cell(r, hh, ['الطرف', partyWord, 'العميل', 'المورد']);
          if (!partyName) { n.errors.push('فاتورة ' + no + ': من غير طرف'); return; }
          var party = db().parties.filter(function (x) { return x.name === partyName; })[0];
          if (!party) {
            party = { id: C.uid('pt'), name: partyName, type: (rowType === 'sale' || rowType === 'sale_return') ? 'customer' : 'supplier', updatedAt: Date.now() };
            db().parties.push(party);
            n.notes.push('طرف جديد: ' + partyName);
          }
          var items = byNo[no];
          if (!items || !items.length) { n.errors.push('فاتورة ' + no + ' من غير بنود'); return; }
          var existing = db().invoices.filter(function (x) { return x.no === no; })[0];
          var obj = existing ? Object.assign({}, existing) : { id: C.uid('inv'), no: no };
          obj.type = rowType; obj.date = datev(r, hh, ['التاريخ']);
          obj.partyId = party.id; obj.partyName = party.name;
          obj.items = items; obj.discount = numv(r, hh, ['الخصم']);
          obj.notes = cell(r, hh, ['ملاحظات']);
          var whName = cell(r, hh, ['المخزن']);
          if (whName) {
            var w = C.warehouses(db()).filter(function (x) { return x.name === whName; })[0];
            if (w) obj.wh = w.id;
            else { n.errors.push('فاتورة ' + no + ': مخزن مش موجود (' + whName + ')'); return; }
          }
          if (!obj.wh) obj.wh = C.defaultWhId(db());
          var res = C.saveInvoice(db(), obj);
          if (res.error) n.errors.push(no + ': ' + res.error);
          else {
            if (existing) n.updated++; else n.added++;
            items.forEach(function (l) {
              var it = C.itemById(db(), l.itemId) || {};
              if (C.stockOf(db(), l.itemId) < -0.0001) n.notes.push('رصيد ' + (it.name || '') + ' بقى سالب (' + C.qty(C.stockOf(db(), l.itemId)) + ')');
            });
          }
        });
        return n;
      }
    };
  }
  SPECS.inv_sale = invSpec('sale');
  SPECS.inv_purchase = invSpec('purchase');
  SPECS.inv_sale_return = invSpec('sale_return');
  SPECS.inv_purchase_return = invSpec('purchase_return');
  SPECS.invoices = invSpec(null);

  /* 6) القيود */
  SPECS.journal = {
    title: 'القيود',
    exportSheets: function () {
      var aoa = [['رقم القيد', 'التاريخ', 'البيان', 'الحساب', 'اسم الحساب', 'مدين', 'دائن']];
      db().entries.forEach(function (e) {
        e.lines.forEach(function (l) {
          aoa.push([e.no || '', C.fmtDate(e.date), e.desc, l.account, C.accName(db(), l.account), C.num(l.debit), C.num(l.credit)]);
        });
      });
      return [{ name: 'القيود', aoa: aoa, widths: [12, 12, 36, 10, 26, 14, 14] }];
    },
    template: function () {
      return [{ name: 'القيود', aoa: [
        ['رقم القيد', 'التاريخ', 'البيان', 'الحساب', 'مدين', 'دائن'],
        ['J-1001', '25/12/2026', 'إيجار الشهر', '5201', 3000, 0],
        ['J-1001', '25/12/2026', 'إيجار الشهر', '1111', 0, 3000]
      ], widths: [12, 12, 36, 10, 14, 14] }];
    },
    importable: true,
    importFn: function (wb) {
      var rows = rowsOf(wb, 0), h = mapHeader(rows[0]), n = { added: 0, updated: 0, errors: [] };
      var groups = {};
      rows.slice(1).forEach(function (r) {
        var no = cell(r, h, ['رقم القيد', 'القيد']) || ('J-' + C.uid('x'));
        var g = groups[no] || (groups[no] = { no: no, date: datev(r, h, ['التاريخ']), desc: cell(r, h, ['البيان']), lines: [] });
        var acc = cell(r, h, ['الحساب']);
        var a = C.acc(db(), acc) || db().accounts.filter(function (x) { return x.name === acc; })[0];
        if (!a) { n.errors.push('حساب مش موجود: ' + acc); return; }
        g.lines.push({ account: a.code, debit: numv(r, h, ['مدين']), credit: numv(r, h, ['دائن']) });
      });
      Object.keys(groups).forEach(function (k) {
        var g = groups[k];
        var err = C.validateEntry(g);
        if (err) { n.errors.push(g.no + ': ' + err); return; }
        var existing = db().entries.filter(function (e) { return e.no === g.no; })[0];
        if (existing) { n.errors.push(g.no + ': القيد موجود بالفعل'); return; }
        C.addEntry(db(), { no: g.no, date: g.date, desc: g.desc, lines: g.lines });
        n.added++;
      });
      return n;
    }
  };

  /* 7) التركيبات */
  SPECS.recipes = {
    title: 'التركيبات',
    exportSheets: function () {
      var head = [['اسم التركيبة', 'المنتج', 'حجم الزجاجة (مل)', 'نسبة التركيز %', 'الهالك %', 'الزيت', 'الكحول', 'تكلفة الوحدة']];
      var lines = [['اسم التركيبة', 'المكوّن', 'الكمية', 'الوحدة', 'الدور']];
      var ROLE = { oil: 'زيت', alcohol: 'كحول', bottle: 'زجاجة' };
      (db().recipes || []).forEach(function (r) {
        var p = C.itemById(db(), r.productId) || {};
        var oil = C.itemById(db(), r.oilItemId) || {}, alc = C.itemById(db(), r.alcoholItemId) || {};
        head.push([r.name, p.name || '', C.num(r.sizeMl), C.num(r.concPct), C.num(r.wastePct), oil.name || '', alc.name || '', C.recipeCost(db(), r).unitCost]);
        (r.items || []).forEach(function (l) {
          var it = C.itemById(db(), l.itemId) || {};
          lines.push([r.name, it.name || '', C.num(l.qty), C.unitLabel(it.unit), ROLE[l.role] || 'مكوّن']);
        });
      });
      return [
        { name: 'التركيبات', aoa: head, widths: [26, 28, 16, 16, 10, 24, 24, 14] },
        { name: 'المكونات', aoa: lines, widths: [26, 28, 10, 10, 12] }
      ];
    },
    template: function () {
      var prod = db().items.filter(function (i) { return i.cat === 'finished'; })[0] || db().items[0];
      var oil = db().items.filter(function (i) { return i.cat === 'oil'; })[0];
      var alc = db().items.filter(function (i) { return i.cat === 'alcohol'; })[0];
      var btl = db().items.filter(function (i) { return i.cat === 'bottle'; })[0];
      var nm = prod ? 'تركيبة ' + prod.name : 'عود رويال 50 مل';
      return [
        { name: 'التركيبات', aoa: [
          ['اسم التركيبة', 'المنتج', 'حجم الزجاجة (مل)', 'نسبة التركيز %', 'الهالك %', 'الزيت', 'الكحول'],
          [nm, prod ? prod.name : 'برفان عود رويال 50 مل', 50, 30, 3, oil ? oil.name : 'زيت عود كمبودي', alc ? alc.name : 'كحول إيثيلي 96%']
        ], widths: [26, 28, 16, 16, 10, 24, 24] },
        { name: 'المكونات', aoa: [
          ['اسم التركيبة', 'المكوّن', 'الكمية', 'الوحدة', 'الدور'],
          [nm, btl ? btl.name : 'زجاجة 50 مل', 1, 'قطعة', 'زجاجة']
        ], widths: [26, 28, 10, 10, 12] },
        { name: 'تعليمات', aoa: [
          ['إزاي تستخدم الملف ده'],
          [''],
          ['1) صف في شيت «التركيبات» لكل تركيبة: اسمها، والمنتج النهائي، وحجم الزجاجة، ونسبة التركيز.'],
          ['2) سطر في شيت «المكونات» لكل مكوّن (الزجاجة، الغطاء، البخاخ…). اسم التركيبة لازم يطابق اللي في الشيت الأول.'],
          ['3) الزيت والكحول بيتحسبوا تلقائي من الحجم ونسبة التركيز — مش لازم تكتبهم في المكونات.'],
          ['4) نفس اسم التركيبة = تحديث للتركيبة الموجودة، مش تكرار.'],
          ['5) الأسماء بتتطابق بمرونة (همزات، ى/ي، ة/ه، مسافات، تشكيل) — لكن المكوّن لازم يكون موجود في المخزون.'],
          ['6) أي مشكلة في الملف بتوقف الاستيراد كله، ومفيش ولا سطر بيتسجل.']
        ], widths: [90] }
      ];
    },
    importable: true,
    importFn: function (wb) {
      var n = { added: 0, updated: 0, errors: [], notes: [] };
      var heads = rowsOf(wb, 0);
      if (!heads.length) { n.errors.push('الملف فاضي'); return n; }
      var hh = mapHeader(heads[0]);
      var lines = rowsOf(wb, 'المكونات'), lh = lines.length ? mapHeader(lines[0]) : {};
      var ROLE_EN = { 'زيت': 'oil', 'كحول': 'alcohol', 'زجاجة': 'bottle', 'غطاء': 'cap', 'بخاخ': 'spray' };
      var dup = dupInFile(heads.slice(1), function (r) { return cell(r, hh, ['اسم التركيبة', 'التركيبة']); });
      if (dup.length) { n.errors.push(dupMsg('اسم التركيبة', dup)); return n; }
      var byName = {};
      lines.slice(1).forEach(function (r, idx) {
        var nm = cell(r, lh, ['اسم التركيبة', 'التركيبة']);
        var itemName = cell(r, lh, ['المكوّن', 'الصنف']);
        if (!nm || !itemName) return;
        var f = findItem(itemName);
        if (f && f.ambiguous) {
          n.errors.push('السطر ' + (idx + 2) + ': فيه أكتر من صنف مطابق لـ «' + itemName + '» — ' + f.ambiguous.map(function (x) { return x.name; }).join('، '));
          return;
        }
        if (!f || !f.item) { n.errors.push('السطر ' + (idx + 2) + ': المكوّن «' + itemName + '» مش موجود في المخزون'); return; }
        var it = f.item;
        var unit = unitOf(cell(r, lh, ['الوحدة']), it.unit);
        var role = ROLE_EN[cell(r, lh, ['الدور'])] || null;
        var line = { itemId: it.id, qty: C.toItemQty(it, numv(r, lh, ['الكمية']), unit) };
        if (role) line.role = role;
        (byName[C.normName(nm)] = byName[C.normName(nm)] || []).push(line);
      });
      heads.slice(1).forEach(function (r, idx) {
        var nm = cell(r, hh, ['اسم التركيبة', 'التركيبة']);
        if (!nm) { n.errors.push('السطر ' + (idx + 2) + ': تركيبة من غير اسم'); return; }
        var prodName = cell(r, hh, ['المنتج', 'المنتج النهائي']);
        var prodF = findItem(prodName);
        if (prodF && prodF.ambiguous) {
          n.errors.push('السطر ' + (idx + 2) + ': فيه أكتر من منتج مطابق لـ «' + prodName + '» — ' + prodF.ambiguous.map(function (x) { return x.name; }).join('، '));
          return;
        }
        var prod = prodF && prodF.item;
        if (!prod) { n.errors.push('السطر ' + (idx + 2) + ': المنتج «' + prodName + '» مش موجود في المخزون'); return; }
        var oilF = findItem(cell(r, hh, ['الزيت'])), alcF = findItem(cell(r, hh, ['الكحول']));
        var rec = (db().recipes || []).filter(function (x) { return C.normName(x.name) === C.normName(nm); })[0];
        var isNew = !rec;
        if (!rec) rec = { id: C.uid('rec'), updatedAt: 1, items: [] };
        rec.name = nm; rec.productId = prod.id;
        rec.sizeMl = numv(r, hh, ['حجم الزجاجة (مل)', 'الحجم', 'حجم الزجاجة']);
        rec.concPct = numv(r, hh, ['نسبة التركيز %', 'النسبة', 'نسبة التركيز']);
        rec.wastePct = numv(r, hh, ['الهالك %', 'الهالك']);
        rec.oilItemId = oilF && oilF.item ? oilF.item.id : (rec.oilItemId || null);
        rec.alcoholItemId = alcF && alcF.item ? alcF.item.id : (rec.alcoholItemId || null);
        rec.outputQty = rec.outputQty || 1;
        var rl = byName[C.normName(nm)];
        if (rl && rl.length) rec.items = rl;
        if (!rec.items || !rec.items.length) { n.errors.push('السطر ' + (idx + 2) + ': تركيبة «' + nm + '» من غير مكونات'); return; }
        if (rec.sizeMl && rec.concPct) C.applyRecipeMix(db(), rec);
        if (isNew) { db().recipes.push(rec); n.added++; } else n.updated++;
      });
      return n;
    }
  };

  /* 7أ) أرصدة مخزن واحد — تصدير/نموذج/استيراد */
  var whTarget = null;
  function setWh(id) { whTarget = id; }
  function whLabel() {
    var w = C.whById(db(), whTarget) || {};
    return (w.code ? w.code + ' • ' : '') + (w.name || 'مخزن');
  }
  SPECS.wh_stock = {
    title: 'أرصدة المخزن',
    exportSheets: function () {
      var aoa = [['الكود', 'الصنف', 'الوحدة', 'وارد', 'صادر', 'الرصيد', 'التكلفة', 'القيمة']];
      db().items.forEach(function (i) {
        var io = C.stockInOut(db(), i.id, whTarget);
        if (!C.whAllowsItem(db(), whTarget, i)) return; // أصناف المخزن من نوعه بس (وإن كان رصيدها صفر)
        aoa.push([i.code || '', i.name, C.unitLabel(i.unit), io.inQ, io.outQ, io.balance, C.num(i.cost), C.r2(io.balance * C.num(i.cost))]);
      });
      return [{ name: ('أرصدة ' + whLabel()).slice(0, 31), aoa: aoa, widths: [12, 32, 10, 12, 12, 14] }];
    },
    template: function () {
      var items = db().items.slice(0, 2);
      var aoa = [['الكود', 'الصنف', 'الوحدة', 'الكمية', 'التكلفة']];
      if (items.length) {
        items.forEach(function (i) {
          aoa.push([i.code || '', i.name, C.unitLabel(i.unit), C.num(C.stockOf(db(), i.id, whTarget)), C.num(i.cost)]);
        });
      } else {
        aoa.push(['OIL-100', 'زيت عود هندي', 'جرام', 100, 0.35]);
      }
      return [
        { name: ('أرصدة ' + whLabel()).slice(0, 31), aoa: aoa, widths: [12, 32, 10, 12, 12] },
        { name: 'تعليمات', aoa: [
          ['إزاي تستخدم الملف ده'],
          [''],
          ['1) الملف ده لأرصدة مخزن واحد: ' + whLabel()],
          ['2) عمود «الكمية» هو الرصيد النهائي المطلوب في المخزن ده — مش حركة زيادة أو نقص.'],
          ['3) لو كتبت كمية مختلفة عن الموجود، التطبيق يعمل تسوية (جرد) بالفرق ويعمل قيده.'],
          ['4) سطر بكمية صفر بيصفّر رصيد الصنف في المخزن ده.'],
          ['5) الأسماء بتتطابق بمرونة، وأي مشكلة بتوقف الاستيراد كله وتقولك السطر.']
        ], widths: [90] }
      ];
    },
    importable: true,
    importFn: function (wb) {
      var n = { added: 0, updated: 0, errors: [], notes: [] };
      var rows = rowsOf(wb, 0);
      if (!rows.length) { n.errors.push('الملف فاضي'); return n; }
      if (!whTarget) { n.errors.push('اختار المخزن الأول'); return n; }
      var h = mapHeader(rows[0]);
      var seen = {};
      rows.slice(1).forEach(function (r, idx) {
        var line = idx + 2;
        var nameOrCode = cell(r, h, ['الصنف', 'اسم الصنف', 'الكود']);
        if (!nameOrCode) return;
        var f = findItem(nameOrCode);
        if (f && f.ambiguous) {
          n.errors.push('السطر ' + line + ': أكتر من صنف مطابق لـ «' + nameOrCode + '» — ' + f.ambiguous.map(function (x) { return x.name; }).join('، '));
          return;
        }
        if (!f || !f.item) { n.errors.push('السطر ' + line + ': صنف مش موجود — ' + nameOrCode); return; }
        if (seen[f.item.id]) { n.errors.push('السطر ' + line + ': الصنف «' + f.item.name + '» متكرر في الملف'); return; }
        seen[f.item.id] = true;
        var qty = numv(r, h, ['الكمية', 'الرصيد']);
        var cost = numv(r, h, ['التكلفة']);
        var res = C.whSetQty(db(), f.item.id, whTarget, qty, cost);
        if (res.error) { n.errors.push('السطر ' + line + ': ' + res.error); return; }
        if (res.changed) n.updated++;
      });
      if (!n.errors.length && !n.updated) n.notes.push('مفيش فروق — الأرصدة زي ما هي');
      return n;
    }
  };

  /* 7ب) المخازن */
  SPECS.warehouses = {
    title: 'المخازن',
    exportSheets: function () {
      var aoa = [['الاسم', 'النوع', 'قيمة المخزون']];
      C.warehouses(db()).forEach(function (w) {
        aoa.push([w.name, C.WH_KINDS[w.kind] || w.kind, C.whValue(db(), w.id)]);
      });
      return [{ name: 'المخازن', aoa: aoa, widths: [24, 16, 16] }];
    },
    template: function () {
      return [{ name: 'المخازن', aoa: [['الاسم', 'النوع'], ['مخزن الهدايا', 'رئيسي']], widths: [24, 16] }];
    },
    importable: true,
    importFn: function (wb) {
      var rows = rowsOf(wb, 0), h = mapHeader(rows[0]), n = { added: 0, updated: 0, errors: [] };
      var kinds = {}; Object.keys(C.WH_KINDS).forEach(function (k) { kinds[C.WH_KINDS[k]] = k; });
      rows.slice(1).forEach(function (r) {
        var name = cell(r, h, ['الاسم', 'اسم المخزن']);
        if (!name) return;
        var ex = C.warehouses(db()).filter(function (w) { return w.name === name; })[0];
        if (ex) { n.updated++; return; }
        db().warehouses.push({ id: C.uid('wh'), name: name, kind: kinds[cell(r, h, ['النوع'])] || 'main', updatedAt: Date.now() });
        n.added++;
      });
      return n;
    }
  };

  /* 8) أوامر التصنيع (تصدير فقط) */
  SPECS.productions = {
    title: 'أوامر التصنيع',
    exportSheets: function () {
      var aoa = [['رقم الأمر', 'التاريخ', 'التركيبة', 'المنتج', 'الكمية', 'إنتاج في مخزن', 'سحب الخامات من', 'الحالة', 'تكلفة الوحدة', 'الإجمالي']];
      (db().productions || []).forEach(function (p) {
        var rec = C.recipeById(db(), p.recipeId) || {};
        var prod = C.itemById(db(), rec.productId) || {};
        aoa.push([p.no, C.fmtDate(p.date), rec.name || '', prod.name || '', C.num(p.qty),
          C.whName(db(), p.wh), C.whName(db(), p.sourceWh), p.status === 'wip' ? 'تحت التشغيل' : 'تم',
          C.num(p.unitCost), C.num(p.totalCost)]);
      });
      return [{ name: 'أوامر التصنيع', aoa: aoa, widths: [14, 12, 26, 28, 10, 20, 20, 14, 14, 14] }];
    },
    template: function () {
      var rec = (db().recipes || [])[0];
      var pname = rec ? rec.name : 'تركيبة عود رويال 50 مل';
      return [
        { name: 'أوامر التصنيع', aoa: [
          ['رقم الأمر', 'التاريخ', 'التركيبة', 'المنتج', 'الكمية', 'إنتاج في مخزن', 'سحب الخامات من', 'الحالة'],
          ['PRD-1001', '27/12/2026', pname, '', 10, 'مخزن المنتجات التامة', 'مخزن الزيوت', 'تم']
        ], widths: [14, 12, 26, 28, 10, 20, 20, 14] },
        { name: 'تعليمات', aoa: [
          ['إزاي تستخدم الملف ده'],
          [''],
          ['1) صف لكل أمر تصنيع: رقم الأمر، التاريخ، اسم التركيبة (أو اسم المنتج)، والكمية.'],
          ['2) «إنتاج في مخزن»: مخزن المنتجات التامة لو الأمر خلص، أو «مخزن تحت التشغيل» لو لسه شغال.'],
          ['3) «سحب الخامات من»: المخزن اللي هتتسحب منه الخامات (اللي ملهاش مخزن محدد في الصنف).'],
          ['4) الأمر بيخصم الخامات ويزوّد المنتج ويعمل قيده — زي ما بتعمله بالإيد.'],
          ['5) لو الخامات مش كافية، الأمر مايتسجلش والملف كله بيوقف ويقولك السطر والناقص.'],
          ['6) رقم أمر موجود قبل كده: بيتحدّث لو لسه «تحت التشغيل»، وبيترفض لو خلص واستلمته.']
        ], widths: [90] }
      ];
    },
    importable: true,
    importFn: function (wb) {
      var n = { added: 0, updated: 0, errors: [], notes: [] };
      var rows = rowsOf(wb, 0);
      if (!rows.length) { n.errors.push('الملف فاضي'); return n; }
      var h = mapHeader(rows[0]);
      var dup = dupInFile(rows.slice(1), function (r) { return cell(r, h, ['رقم الأمر', 'رقم أمر التصنيع', 'الأمر']); });
      if (dup.length) { n.errors.push(dupMsg('رقم الأمر', dup)); return n; }
      rows.slice(1).forEach(function (r, idx) {
        var line = idx + 2;
        var no = cell(r, h, ['رقم الأمر', 'رقم أمر التصنيع', 'الأمر']);
        var recName = cell(r, h, ['التركيبة', 'اسم التركيبة']);
        var prodName = cell(r, h, ['المنتج']);
        var qty = numv(r, h, ['الكمية']);
        if (!recName && !prodName) { n.errors.push('السطر ' + line + ': اكتب اسم التركيبة أو المنتج'); return; }
        if (!qty || qty <= 0) { n.errors.push('السطر ' + line + ': الكمية لازم تكون أكبر من صفر'); return; }
        var rec = null;
        if (recName) {
          var rn = C.normName(recName);
          rec = (db().recipes || []).filter(function (x) { return C.normName(x.name) === rn; })[0] || null;
          if (!rec) {
            rec = (db().recipes || []).filter(function (x) {
              var it = C.itemById(db(), x.productId) || {};
              return C.normName(it.name) === rn;
            })[0] || null;
          }
        }
        if (!rec && prodName) {
          var pf = findItem(prodName);
          if (pf && pf.item) rec = (db().recipes || []).filter(function (x) { return x.productId === pf.item.id; })[0] || null;
        }
        if (!rec) { n.errors.push('السطر ' + line + ': مفيش تركيبة بالاسم «' + (recName || prodName) + '»'); return; }
        var whName = cell(r, h, ['إنتاج في مخزن', 'المخزن']);
        var srcName = cell(r, h, ['سحب الخامات من', 'مخزن الخامات']);
        var status = cell(r, h, ['الحالة', 'الوضع']);
        var whId;
        if (whName) {
          var w = C.warehouses(db()).filter(function (x) { return C.normName(x.name) === C.normName(whName); })[0];
          if (!w) { n.errors.push('السطر ' + line + ': مخزن مش موجود — ' + whName); return; }
          whId = w.id;
        } else {
          whId = (status && status.indexOf('تحت') >= 0) ? C.whOfKind(db(), 'wip') : C.whOfKind(db(), 'finished');
        }
        var srcId = null;
        if (srcName) {
          var sr = C.warehouses(db()).filter(function (x) { return C.normName(x.name) === C.normName(srcName); })[0];
          if (!sr) { n.errors.push('السطر ' + line + ': مخزن السحب مش موجود — ' + srcName); return; }
          srcId = sr.id;
        }
        if (no) {
          var ex = (db().productions || []).filter(function (x) { return C.normCode(x.no) === C.normCode(no); })[0];
          if (ex && ex.status !== 'wip') {
            n.errors.push('السطر ' + line + ': الأمر ' + no + ' خلص واستلمته — مش ممكن يتعدّل بالاستيراد');
            return;
          }
          if (ex) {
            var res0 = C.saveProduction(db(), { id: ex.id, no: ex.no, recipeId: rec.id, qty: qty, date: datev(r, h, ['التاريخ']), wh: whId, sourceWh: srcId, note: ex.note });
            if (res0.error) { n.errors.push('السطر ' + line + ': ' + res0.error); return; }
            n.updated++; return;
          }
        }
        var res = C.saveProduction(db(), {
          recipeId: rec.id, qty: qty, date: datev(r, h, ['التاريخ']),
          wh: whId, sourceWh: srcId, no: no || null
        });
        if (res.error) { n.errors.push('السطر ' + line + ': ' + res.error); return; }
        n.added++;
      });
      return n;
    }
  };

  /* 9) الحركات (الخزينة) — تصدير + استيراد */
  SPECS.payments = {
    title: 'الحركات',
    exportSheets: function () { return SPECS.cash.exportSheets().slice(1); },
    template: function () { return SPECS.cash.template().slice(1); },
    importable: true,
    importFn: function (wb) {
      var n = { added: 0, updated: 0, errors: [] };
      var mv = rowsOf(wb, 0);
      if (!mv.length) return n;
      var hm = mapHeader(mv[0]);
      mv.slice(1).forEach(function (r) {
        var type = PAY_EN[cell(r, hm, ['النوع'])] || 'expense';
        var amount = numv(r, hm, ['المبلغ']);
        if (!amount) return;
        var partyName = cell(r, hm, ['الطرف']);
        var party = db().parties.filter(function (x) { return x.name === partyName; })[0];
        var cashName = cell(r, hm, ['الخزينة/البنك', 'الخزينة']);
        var cash = db().cash.filter(function (x) { return x.name === cashName; })[0] || db().cash[0];
        var obj = {
          id: C.uid('pay'), type: type, date: datev(r, hm, ['التاريخ']), amount: amount,
          cashAccount: cash.account, partyId: party ? party.id : null, partyName: party ? party.name : '',
          note: cell(r, hm, ['البيان', 'ملاحظات']) || PAY_AR[type]
        };
        if (type === 'transfer') { obj.fromAccount = cash.account; obj.toAccount = C.ACC.BANK; }
        if (type === 'expense') obj.expenseAccount = '5209';
        var res = C.savePayment(db(), obj);
        if (res.error) n.errors.push('حركة: ' + res.error); else n.added++;
      });
      return n;
    }
  };

  /* ---------- واجهة ---------- */
  function bar(key) {
    var s = SPECS[key];
    if (!s) return '';
    var tag = s.type ? ' — ' + s.title : '';
    return '<div class="btn-row xl-bar" style="margin-bottom:10px">' +
      '<button class="btn sm" data-xl="export:' + key + '">⤓ تصدير Excel' + esc(tag) + '</button>' +
      (s.template ? '<button class="btn sm" data-xl="template:' + key + '">⤓ نموذج Excel' + esc(tag) + '</button>' : '') +
      (s.importable ? '<button class="btn sm" data-xl="import:' + key + '">⤒ استيراد Excel' + esc(tag) + '</button>' : '') +
      '</div>';
  }

  function doExport(key) {
    var s = SPECS[key];
    if (!s || !ready()) return;
    writeBook('mazag-' + key, s.exportSheets());
    window.App.toast('اتنزّل ملف الإكسيل');
  }
  function doTemplate(key) {
    var s = SPECS[key];
    if (!s || !s.template || !ready()) return;
    writeBook('mazag-template-' + key, s.template());
    window.App.toast('اتنزّل النموذج — املا الأعمدة وارجع استورده');
  }
  function finishImport(n, key) {
    save();
    var msg = 'اتضاف ' + (n.added || 0) + ' واتحدّث ' + (n.updated || 0);
    if (n.notes && n.notes.length) msg += ' • ' + n.notes.slice(0, 2).join(' • ');
    window.App.toast(msg);
  }
  function doImport(key) {
    var s = SPECS[key];
    if (!s || !s.importable || !ready()) return;
    readFile(function (wb) {
      var snapshot = JSON.stringify(window.App.db); // عشان لو فيه أي مشكلة مايتسجلش نص استيراد
      var n = s.importFn(wb);
      if (n.errors && n.errors.length) {
        window.App.db = JSON.parse(snapshot);
        save();
        var more = n.errors.length > 10 ? '\n… وفيه ' + (n.errors.length - 10) + ' مشكلة كمان' : '';
        window.App.alert('اتوقف الاستيراد — مفيش ولا سطر اتسجل',
          n.errors.slice(0, 10).join('\n') + more + '\n\nصلّح الملف واستورد تاني، أو استخدم «نموذج Excel» واملا الأعمدة زي ما هي.');
        return;
      }
      save();
      var msg = 'اتضاف ' + (n.added || 0) + ' واتحدّث ' + (n.updated || 0);
      if (n.created && n.created.length) {
        var list = n.created.slice(0, 12).join('، ') + (n.created.length > 12 ? ' … وغيرهم' : '');
        window.App.alert('الاستيراد تم — اتعمل ' + n.created.length + ' صنف جديد',
          list + '\n\nالأصناف دي اتضافت بالمخزن الرئيسي والنوع على حسب الوحدة (جرام = زيوت، مل = كحول، قطعة = أخرى). ' +
          'تقدر تعدّل الاسم أو النوع أو المخزن من شاشة المخزون.');
        return;
      }
      if (n.notes && n.notes.length) msg += ' • ' + n.notes.slice(0, 2).join(' • ');
      window.App.toast(msg);
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-xl]');
    if (!b) return;
    var parts = b.getAttribute('data-xl').split(':');
    if (parts[0] === 'export') doExport(parts[1]);
    if (parts[0] === 'template') doTemplate(parts[1]);
    if (parts[0] === 'import') doImport(parts[1]);
  });

  /* تصدير الجدول الظاهر في التقارير */
  function exportVisibleTable() {
    var out = document.getElementById('repOut');
    var tables = out ? Array.prototype.slice.call(out.querySelectorAll('table')) : [];
    if (!tables.length) { window.App.toast('مفيش جدول في التقرير', true); return; }
    // بنصدّر أكبر جدول في التقرير (جدول التفاصيل مش ملخص صغير)
    var table = tables[0], best = -1;
    tables.forEach(function (t) {
      var n = t.querySelectorAll('tbody tr').length;
      if (n > best) { best = n; table = t; }
    });
    var aoa = Array.prototype.map.call(table.querySelectorAll('tr'), function (tr) {
      return Array.prototype.map.call(tr.children, function (td) { return String(td.textContent || '').trim(); });
    });
    writeBook('mazag-report', [{ name: 'التقرير', aoa: aoa, widths: aoa[0].map(function () { return 18; }) }]);
    window.App.toast('اتنزّل التقرير');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-xl-report]');
    if (b) exportVisibleTable();
  });

  window.Excel = { bar: bar, export: doExport, template: doTemplate, import: doImport, exportVisibleTable: exportVisibleTable, ready: ready, specs: SPECS, createMissingItems: createMissingItems, setWh: setWh };
})();
