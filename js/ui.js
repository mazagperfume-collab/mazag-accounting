/* ============================================================
   مزاج — محاسبة | الواجهة
   ============================================================ */
(function () {
  'use strict';
  var C = window.Core;
  var LS = 'mazag_acc_v1';
  var App = window.App = { db: null, route: '', period: null };

  /* ---------- تخزين ---------- */
  /* تكويد تلقائي لأي سجل قديم أو جاي من المزامنة من غير كود */
  function backfillCodes(db) {
    (db.parties || []).forEach(function (p) { if (!p.code) p.code = C.nextPartyCode(db, p.type); });
    (db.recipes || []).forEach(function (r) { if (!r.code) r.code = C.nextRecipeCode(db); });
    (db.items || []).forEach(function (i) { if (!i.code) i.code = C.nextItemCode(db, i.cat); });
    (db.warehouses || []).forEach(function (w) {
      if (!w.code) w.code = C.nextCode(C.warehouses(db), 'WH', 'code', 2);
    });
  }
  window.__backfillCodes = backfillCodes;

  function normalize(db) {
    var base = C.emptyDb();
    ['accounts', 'entries', 'invoices', 'items', 'moves', 'parties', 'payments', 'cash', 'recipes', 'productions', 'warehouses', 'transfers', 'tombstones'].forEach(function (k) {
      if (!Array.isArray(db[k])) db[k] = base[k];
    });
    if (!db.warehouses.length) db.warehouses = C.defaultWarehouses();
    var dw = C.defaultWhId(db);
    (db.items || []).forEach(function (it) { if (!it.wh) it.wh = dw; });
    (db.moves || []).forEach(function (m) { if (!m.wh) m.wh = dw; });
    (db.items || []).forEach(function (it) {
      var code = C.unitCode(it.unit);
      if (it.unit !== code) it.unit = code;
    });
    if (!db.settings || typeof db.settings !== 'object') db.settings = base.settings;
    if (!db.counters) db.counters = {};
    backfillCodes(db);
    var s = db.settings;
    s.sync = s.sync || { owner: 'mazagperfume-collab', repo: 'mazag-accounting-data', branch: 'main', token: '' };
    if (!s.company) s.company = 'مزاج للبرفان';
    if (!s.currency) s.currency = 'ج.م';
    if (s.vatRate === undefined) s.vatRate = 14;
    db.settings.updatedAt = db.settings.updatedAt || 1;
    return db;
  }
  function load() {
    try {
      var raw = localStorage.getItem(LS);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { console.warn('load failed', e); }
    return normalize(C.emptyDb());
  }
  var syncTimer = null;
  function save(silent) {
    App.db.settings.updatedAt = Date.now();
    try { localStorage.setItem(LS, JSON.stringify(App.db)); }
    catch (e) { toast('مساحة التخزين امتلت', true); }
    if (window.Sync && window.Sync.enabled()) {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(function () { window.Sync.sync(App.db); }, 2500);
    }
    if (!silent) render();
  }

  /* ---------- أدوات ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function cacheName() {
    try { return (window.__cacheName || ''); } catch (e) { return ''; }
  }
  function hardUpdate() {
    try { App.save(true); } catch (e) {}
    var go = function () { location.replace(location.pathname + '?u=' + Date.now() + (location.hash || '')); };
    if (!('serviceWorker' in navigator)) return go();
    navigator.serviceWorker.getRegistrations().then(function (rs) {
      return Promise.all(rs.map(function (r) { return r.unregister(); }));
    }).then(function () {
      if (!window.caches) return null;
      return caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); });
    }).then(go).catch(go);
  }
  window.__hardUpdate = hardUpdate;

  function checkUpdate(manual) {
    if (!('serviceWorker' in navigator)) {
      if (manual) toast('المتصفح ده مش بيدعم التحديث التلقائي — اقفل التطبيق وافتحه تاني');
      return;
    }
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) { if (manual) toast('التطبيق مش مسجل على الجهاز ده — اقفله وافتحه تاني'); return; }
      return reg.update().then(function () {
        if (reg.waiting || reg.installing) {
          toast(manual ? 'فيه نسخة جديدة — اضغط «تحديث التطبيق»' : 'فيه نسخة جديدة من التطبيق');
        } else if (manual) {
          toast('إنت على آخر نسخة (' + C.VERSION + ')');
        }
      });
    }).catch(function () { if (manual) toast('مش قادر أتأكد دلوقتي — جرّب «تحديث التطبيق»'); });
  }
  window.__checkUpdate = checkUpdate;

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function money(n) { return C.money(n); }
  function cur() { return App.db.settings.currency || 'ج.م'; }
  function toast(msg, err) {
    var box = $('#toast');
    var d = document.createElement('div');
    if (err) d.className = 'err';
    d.textContent = msg;
    box.appendChild(d);
    setTimeout(function () { d.remove(); }, 2600);
  }
  App.toast = toast;
  // رسالة خطأ ثابتة لحد ما المستخدم يقفلها بنفسه
  function alertPanel(title, msg) {
    var old = document.getElementById('alertPanel');
    if (old) old.remove();
    var d = document.createElement('div');
    d.id = 'alertPanel'; d.className = 'alert-panel';
    var t = document.createElement('div'); t.className = 'ap-t'; t.textContent = title || 'فيه مشكلة';
    var b = document.createElement('div'); b.className = 'ap-b'; b.textContent = msg || '';
    var x = document.createElement('button'); x.className = 'ap-x'; x.textContent = '×'; x.setAttribute('aria-label', 'إغلاق');
    x.onclick = function () { d.remove(); };
    d.appendChild(x); d.appendChild(t); d.appendChild(b);
    document.body.appendChild(d);
    return d;
  }
  App.alert = alertPanel;
  // تحذير في الفورم: بانل ثابت لحد ما المستخدم يقفله بنفسه
  function formErr(root, msg, title) {
    return alertPanel(title || 'مش هينفع يتسجل', msg);
  }
  App.formErr = formErr;
  App.openModal = function (t, b, o) { return openModal(t, b, o); };
  function today() { return C.todayISO(); }
  function period() {
    if (!App.period) {
      var t = today();
      App.period = { from: C.monthStart(t), to: t };
    }
    return App.period;
  }
  function inP(d) { var p = period(); return C.inPeriod(d, p.from, p.to); }
  function itemName(id) { var it = C.itemById(App.db, id); return it ? it.name : ''; }
  function partyName(id) { var p = App.db.parties.find(function (x) { return x.id === id; }); return p ? p.name : ''; }
  /* خيارات القوايم: اسم بس من غير كود، والكود محفوظ للبحث (data-q) */
  function nameOpts(list, placeholder, labelFn) {
    return [['', placeholder]].concat((list || []).map(function (x) {
      return [x.id, labelFn ? labelFn(x) : x.name, x.code || ''];
    }));
  }
  function partyList(type) { return App.db.parties.filter(function (p) { return p.type === type; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); }); }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  function csvDownload(name, rows) { download(name, '\ufeff' + C.toCSV(rows), 'text/csv;charset=utf-8'); }
  function pickFile(accept, cb) {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept || '';
    inp.onchange = function () { if (inp.files[0]) { var f = inp.files[0]; var r = new FileReader(); r.onload = function () { cb(String(r.result), f); }; r.readAsText(f, 'utf-8'); } };
    inp.click();
  }

  /* ---------- مودال ---------- */
  function openModal(title, bodyHTML, opts) {
    opts = opts || {};
    // مفيش مودالين بنفس العنوان فوق بعض — بنقفل القديم الأول
    $$('.modal').forEach(function (m) {
      var h = m.querySelector('.sheet-h h3');
      if (h && h.textContent === title) m.remove();
    });
    var wrap = document.createElement('div');
    wrap.className = 'modal';
    var footer = opts.actions === false
      ? (opts.noFooter ? '' : '<div class="sheet-f"><button class="btn" data-x data-close aria-label="إغلاق">إغلاق</button></div>')
      : '<div class="sheet-f">' +
        '<button class="btn primary" data-ok>' + esc(opts.okText || 'حفظ') + '</button>' +
        '<button class="btn" data-x data-close aria-label="إغلاق">إلغاء</button></div>';
    wrap.innerHTML = '<div class="sheet"><div class="sheet-h"><h3>' + esc(title) + '</h3><button class="x close" data-x data-close aria-label="إغلاق" title="إغلاق">×</button></div>' +
      '<div class="sheet-b">' + bodyHTML + '</div>' + footer + '</div>';
    document.body.appendChild(wrap);
    function close() { wrap.remove(); }
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap || e.target.hasAttribute('data-x')) close();
      if (e.target.hasAttribute('data-ok')) {
        var res = opts.onSave ? opts.onSave(wrap) : null;
        if (res !== false) close();
      }
    });
    if (opts.after) opts.after(wrap);
    var first = wrap.querySelector('input,select,textarea');
    // التركيز التلقائي على اللاب بس: على الموبايل الكيبورد بيزقّ الفورم وزر الإغلاق يختفي
    if (first && !opts.noFocus && window.innerWidth >= 720) setTimeout(function () { first.focus(); }, 60);
    return { el: wrap, close: close };
  }
  function confirmBox(msg, onYes, yesText) {
    openModal('تأكيد', '<p style="margin:0 0 6px">' + msg + '</p>', {
      okText: yesText || 'تأكيد', actions: true,
      onSave: function () { onYes(); }
    });
  }

  /* مستمع واحد على main: كل رندر بيلغي اللي قبله عشان الضغطة ما تتكررش وتفتح أكتر من مودال */
  var mainClickHandler = null;
  function onMain(main, handler) {
    if (mainClickHandler) { try { main.removeEventListener('click', mainClickHandler); } catch (e) {} }
    mainClickHandler = handler;
    main.addEventListener('click', handler);
  }

  /* ---------- تحديد وحذف جماعي ---------- */
  var SEL = {};
  var BULK_KINDS = [
    ['data-inv', 'inv'], ['data-item', 'item'], ['data-party', 'party'], ['data-pay-row', 'pay'],
    ['data-entry', 'entry'], ['data-acc', 'acc'], ['data-recipe', 'rec'], ['data-prod', 'prod'], ['data-tr', 'tr']
  ];
  var BULK_LABEL = {
    inv: 'فاتورة', item: 'صنف', party: 'طرف', pay: 'حركة خزينة', entry: 'قيد',
    acc: 'حساب', rec: 'تركيبة', prod: 'أمر تصنيع', tr: 'تحويل'
  };
  function selState(key) { SEL[key] = SEL[key] || {}; return SEL[key]; }
  function selIds(key) {
    var st = selState(key);
    return Object.keys(st).filter(function (k) { return st[k]; });
  }
  function bulkKindOf(tbl) {
    var row = tbl.querySelector('tbody tr');
    if (!row) return null;
    for (var i = 0; i < BULK_KINDS.length; i++) {
      if (row.hasAttribute(BULK_KINDS[i][0])) return { attr: BULK_KINDS[i][0], key: BULK_KINDS[i][1] };
    }
    return null;
  }
  /* بيضيف عمود تحديد + شريط «تحديد الكل / حذف المحدد» لأي جدول في الشاشة */
  function upgradeTables(root) {
    $$('table.tbl', root).forEach(function (tbl) {
      if (tbl.getAttribute('data-bulk-done')) return;
      var kind = bulkKindOf(tbl);
      if (!kind) return;
      tbl.setAttribute('data-bulk-done', '1');
      var key = kind.key, st = selState(key);
      var rows = $$('tbody tr', tbl).filter(function (tr) { return tr.hasAttribute(kind.attr); });
      rows.forEach(function (tr) {
        var id = tr.getAttribute(kind.attr);
        var td = document.createElement('td');
        td.className = 'selcol';
        td.innerHTML = '<input type="checkbox" class="selbox" data-sel="' + esc(key) + '" data-id="' + esc(id) + '"' + (st[id] ? ' checked' : '') + '>';
        tr.insertBefore(td, tr.firstChild);
      });
      var headRow = tbl.querySelector('thead tr');
      if (headRow) {
        var th = document.createElement('th');
        th.className = 'selcol';
        th.innerHTML = '<input type="checkbox" class="selall" data-sel="' + esc(key) + '">';
        headRow.insertBefore(th, headRow.firstChild);
      }
      var n = rows.filter(function (tr) { return st[tr.getAttribute(kind.attr)]; }).length;
      var bar = document.createElement('div');
      bar.className = 'selbar';
      bar.innerHTML = '<label class="selallwrap"><input type="checkbox" class="selall" data-sel="' + esc(key) + '"> تحديد الكل (' + rows.length + ')</label>' +
        '<span class="grow"></span>' +
        '<button class="btn sm danger" data-bulkdel="' + esc(key) + '"' + (n ? '' : ' disabled') + '>حذف المحدد (' + n + ')</button>';
      var wrap = tbl.closest('.tbl-wrap') || tbl;
      wrap.parentNode.insertBefore(bar, wrap);
      refreshSel(key);
    });
  }
  function refreshSel(key) {
    var n = selIds(key).length;
    $$('[data-bulkdel="' + key + '"]').forEach(function (b) {
      b.textContent = 'حذف المحدد (' + n + ')';
      b.disabled = !n;
    });
    $$('.selall[data-sel="' + key + '"]').forEach(function (el) {
      var scope = el.closest('.card') || el.closest('.sheet') || document;
      var boxes = $$('.selbox[data-sel="' + key + '"]', scope);
      el.checked = !!boxes.length && boxes.every(function (b) { return b.checked; });
    });
  }
  /* نسخة احتياطية تلقائية قبل أي حذف */
  var BACKUP_KEY = 'mazag_acc_backups';
  function backupNow(label) {
    var when = new Date();
    var stamp = when.toLocaleString('ar-EG');
    try {
      var list = [];
      try { list = JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]'); } catch (e) { list = []; }
      var rec = { at: when.toISOString(), label: label || '', data: JSON.stringify(App.db) };
      list.unshift(rec);
      while (list.length > 3) list.pop();
      var saved = false;
      for (var tries = 0; tries < 4 && !saved; tries++) {
        try { localStorage.setItem(BACKUP_KEY, JSON.stringify(list)); saved = true; }
        catch (e) { list.pop(); if (!list.length) break; }
      }
      return saved ? stamp : 'تعذّر الحفظ المحلي (المساحة مليانة)';
    } catch (e) { return 'تعذّر الحفظ المحلي'; }
  }
  App.backupNow = backupNow;
  function lastBackups() {
    try { return JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]'); } catch (e) { return []; }
  }
  App.lastBackups = lastBackups;
  /* حذف سجل واحد وإرجاع اللي اتأثر */
  function delRecord(key, id) {
    var db = App.db;
    var movesBefore = db.moves.slice();
    var entriesBefore = (db.entries || []).length;
    if (key === 'inv') {
      if (!db.invoices.some(function (x) { return x.id === id; })) return { skip: true };
      C.deleteInvoice(db, id);
    } else if (key === 'item') {
      if (!C.itemById(db, id)) return { skip: true };
      db.items = db.items.filter(function (x) { return x.id !== id; });
      C.tomb(db, 'items', id);
      db.moves = db.moves.filter(function (m) { return m.itemId !== id; });
    } else if (key === 'party') {
      var used = db.invoices.some(function (i) { return i.partyId === id; }) ||
        (db.payments || []).some(function (p) { return p.partyId === id; });
      if (used) return { error: 'الطرف عليه فواتير أو حركات — ما اتحذفش' };
      db.parties = db.parties.filter(function (x) { return x.id !== id; });
      C.tomb(db, 'parties', id);
    } else if (key === 'pay') {
      if (!(db.payments || []).some(function (x) { return x.id === id; })) return { skip: true };
      C.deletePayment(db, id);
    } else if (key === 'entry') {
      var en = (db.entries || []).filter(function (x) { return x.id === id; })[0];
      if (!en) return { skip: true };
      if (en.source) return { error: 'القيد ' + (en.no || '') + ' آلي مرتبط بفاتورة أو تصنيع — اتحذف من أصله' };
      db.entries = db.entries.filter(function (x) { return x.id !== id; });
      C.tomb(db, 'entries', id);
    } else if (key === 'acc') {
      var acc = (db.accounts || []).filter(function (x) { return x.id === id || x.code === id; })[0];
      if (!acc) return { skip: true };
      var usedAcc = (db.entries || []).some(function (e) {
        return (e.lines || []).some(function (l) { return l.account === acc.code; });
      });
      if (usedAcc) return { error: 'الحساب ' + acc.code + ' عليه حركات — ما اتحذفش' };
      db.accounts = db.accounts.filter(function (x) { return x !== acc; });
    } else if (key === 'rec') {
      if (!(db.recipes || []).some(function (x) { return x.id === id; })) return { skip: true };
      db.recipes = db.recipes.filter(function (x) { return x.id !== id; });
      C.tomb(db, 'recipes', id);
    } else if (key === 'prod') {
      if (!(db.productions || []).some(function (x) { return x.id === id; })) return { skip: true };
      C.deleteProduction(db, id);
    } else if (key === 'tr') {
      if (!(db.transfers || []).some(function (x) { return x.id === id; })) return { skip: true };
      C.deleteTransfer(db, id);
    }
    var afterIds = {};
    db.moves.forEach(function (m) { afterIds[m.id] = 1; });
    var removedMoves = 0, qtySum = 0;
    movesBefore.forEach(function (m) {
      if (!afterIds[m.id]) { removedMoves++; qtySum += Math.abs(C.num(m.qty)); }
    });
    return {
      moves: removedMoves, qty: Math.round(qtySum * 1000) / 1000,
      entries: entriesBefore - (db.entries || []).length
    };
  }
  function bulkDelete(key) {
    var ids = selIds(key);
    if (!ids.length) { toast('مفيش سجل محدد', true); return; }
    var label = BULK_LABEL[key] || 'سجل';
    confirmBox('هيتشال ' + ids.length + ' ' + label + ' نهائي، وهتترجّع أرصدة المخزون والقيود المرتبطة بيهم.<br>التطبيق هيعمل نسخة احتياطية تلقائية الأول.', function () {
      var bk = backupNow('قبل حذف ' + ids.length + ' ' + label);
      var okN = 0, moves = 0, qty = 0, entries = 0, errs = [];
      ids.forEach(function (id) {
        var r = delRecord(key, id);
        if (r && r.error) { errs.push(r.error); return; }
        if (r && r.skip) return;
        okN++; moves += r.moves || 0; qty += r.qty || 0; entries += r.entries || 0;
      });
      SEL[key] = {};
      save();
      var msg = 'اتحذف ' + okN + ' ' + label + '.';
      if (moves) msg += '\nحركات مخزون اتشالت: ' + moves + ' — رجع للمخزن ' + C.qty(qty) + ' إجمالًا.';
      if (entries) msg += '\nقيود محاسبية اتشالت: ' + entries + '.';
      if (errs.length) msg += '\nمتحذفش ' + errs.length + ': ' + errs.slice(0, 4).join(' — ');
      msg += '\nنسخة احتياطية قبل الحذف: ' + bk;
      alertPanel('نتيجة الحذف', msg);
      toast('اتحذف ' + okN + ' ' + label);
    }, 'تأكيد الحذف');
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t.classList && (t.classList.contains('selbox') || t.classList.contains('selall'))) { e.stopPropagation(); return; }
    var bd = t.closest && t.closest('[data-bulkdel]');
    if (bd) { e.preventDefault(); e.stopPropagation(); bulkDelete(bd.getAttribute('data-bulkdel')); }
  }, true);
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t.classList) return;
    if (t.classList.contains('selbox')) {
      var k = t.getAttribute('data-sel'), id = t.getAttribute('data-id');
      var st = selState(k);
      if (t.checked) st[id] = true; else delete st[id];
      refreshSel(k);
    } else if (t.classList.contains('selall')) {
      var k2 = t.getAttribute('data-sel');
      var scope = t.closest('.card') || t.closest('.sheet') || document;
      var st2 = selState(k2);
      $$('.selbox[data-sel="' + k2 + '"]', scope).forEach(function (b) {
        b.checked = t.checked;
        if (t.checked) st2[b.getAttribute('data-id')] = true; else delete st2[b.getAttribute('data-id')];
      });
      refreshSel(k2);
    }
  });

  /* ---------- التنقل ---------- */
  var ROUTES = {
    dash: renderDash, invoices: renderInvoices, items: renderItems, parties: renderParties,
    cash: renderCash, journal: renderJournal, accounts: renderAccounts, reports: renderReports,
    manufacturing: renderManufacturing, warehouses: renderWarehouses, settings: renderSettings
  };
  function go(hash) { location.hash = hash; }
  function route() {
    var h = (location.hash || '#/dash').replace('#/', '');
    var parts = h.split('/');
    App.route = parts[0];
    $$('#nav a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('href') === '#/' + App.route); });
    $$('.modal').forEach(function (m) { m.remove(); });
    var fn = ROUTES[App.route] || renderDash;
    var main = $('#main');
    main.innerHTML = '';
    try { fn(main, parts.slice(1)); } catch (e) { console.error(e); main.innerHTML = '<div class="card"><div class="card-b err">حصل خطأ في العرض: ' + esc(e.message) + '</div></div>'; }
    try { upgradeTables(main); } catch (e) { console.warn('bulk tables', e); }
    window.scrollTo(0, 0);
    updateSyncBadge();
  }
  function render() { route(); }
  App.render = render;
  App.save = save;

  function updateSyncBadge() {
    var el = $('#syncState');
    if (!el) return;
    if (!window.Sync || !window.Sync.enabled()) { el.textContent = 'محلي'; return; }
    el.textContent = window.Sync.state.msg;
  }

  /* ---------- أدوات نماذج ---------- */
  function fld(label, inner, hint) {
    return '<div class="field"><label>' + esc(label) + '</label>' + inner + (hint ? '<div class="hint">' + hint + '</div>' : '') + '</div>';
  }
  function input(name, value, opts) {
    opts = opts || {};
    return '<input name="' + name + '" value="' + esc(value === undefined || value === null ? '' : value) + '"' +
      (opts.type ? ' type="' + opts.type + '"' : ' type="text"') +
      (opts.num ? ' inputmode="decimal" class="num-in"' : '') +
      (opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '') +
      (opts.readonly ? ' readonly' : '') + '>';
  }
  function invPrefix(t) { return t === 'sale' ? 'S' : t === 'purchase' ? 'P' : t === 'sale_return' ? 'SR' : 'PR'; }
  /* خانة كود بتتولّد تلقائي — لو المستخدم كتب فيها بنفسه بتسيب حالها */
  function autoInput(name, value, ph) {
    return '<input name="' + name + '" value="' + esc(value == null ? '' : value) + '" data-auto="1"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>';
  }
  var comboSeq = 0;
  // قايمة اختيار أو كتابة: input ظاهر + قايمة منسدلة بتفتح باللمس + select مخفي شايل القيمة
  function select(name, options, value, extra) {
    var opts = options.map(function (o) {
      return { v: Array.isArray(o) ? o[0] : o, l: Array.isArray(o) ? o[1] : o, q: Array.isArray(o) && o[2] ? String(o[2]) : '' };
    });
    var cur = opts.filter(function (o) { return String(o.v) === String(value); })[0];
    return '<span class="combo">' +
      '<input class="combo-in" autocomplete="off" placeholder="اكتب أو اختار" value="' + esc(cur ? cur.l : '') + '">' +
      '<button type="button" class="combo-arrow" tabindex="-1" aria-label="القايمة">&#9662;</button>' +
      '<div class="combo-list" hidden></div>' +
      '<select name="' + name + '" class="' + name + ' combo-sel"' + (extra || '') + '>' + opts.map(function (o) {
        return '<option value="' + esc(o.v) + '"' + (o.q ? ' data-q="' + esc(o.q) + '"' : '') + (String(o.v) === String(value) ? ' selected' : '') + '>' + esc(o.l) + '</option>';
      }).join('') + '</select>' +
      '<span class="combo-new" hidden>جديد</span>' +
      '</span>';
  }
  /* بحث في القايمة: بالاسم أو الكود، من غير حساسية للتشكيل أو المسافات أو الأصفار الزايدة (OIL-1 = OIL-001) */
  function looseNorm(v) { return C.normName(v).replace(/[\s\-_.\/•—|،,()]/g, ''); }
  function numNorm(v) { return String(v).replace(/[0-9]+/g, function (d) { return String(parseInt(d, 10)); }); }
  function comboHit(label, q) {
    var L = C.normName(label), Q = C.normName(q);
    if (!Q) return true;
    if (L.indexOf(Q) >= 0) return true;
    var Ll = numNorm(looseNorm(label)), Ql = numNorm(looseNorm(q));
    if (Ql && Ll.indexOf(Ql) >= 0) return true;
    var words = Q.split(/\s+/).filter(Boolean);
    if (words.length > 1 && words.every(function (w) { return L.indexOf(w) >= 0; })) return true;
    return false;
  }
  function comboScore(label, q) {
    var L = C.normName(label), Q = C.normName(q);
    if (L.indexOf(Q) === 0) return 0;
    if (L.split(/\s+/).some(function (w) { return w.indexOf(Q) === 0; })) return 1;
    return 2;
  }
  // فتح/غلق القايمة المنسدلة
  function comboListHTML(sel, filter) {
    var q = String(filter == null ? '' : filter).trim();
    var hits = [];
    Array.prototype.forEach.call(sel.options, function (o, idx) {
      var label = o.textContent.trim();
      var alt = (o.getAttribute && o.getAttribute('data-q')) || '';
      if (!comboHit(label, q) && !(alt && comboHit(alt, q))) return;
      hits.push({ o: o, label: label, idx: idx, score: q ? comboScore(label, q) : 0 });
    });
    if (q) hits.sort(function (a, b) { return a.score - b.score || a.idx - b.idx; });
    var html = hits.slice(0, 80).map(function (h) {
      return '<div class="combo-opt' + (h.o.value === sel.value ? ' on' : '') + '" data-v="' + esc(h.o.value) + '">' + esc(h.label) + '</div>';
    }).join('');
    if (hits.length > 80) html += '<div class="combo-empty">فيه نتايج أكتر — كمّل الكتابة</div>';
    if (html) return html;
    var hint = sel.getAttribute && sel.getAttribute('data-empty');
    if (hint) {
      var go = (sel.getAttribute('data-empty-go') || '#/items');
      var btn = (sel.getAttribute('data-empty-btn') || 'افتح شاشة الأصناف');
      return '<div class="combo-empty">' + esc(hint) + '<button type="button" class="btn sm" data-go="' + esc(go) + '" style="margin-top:6px">' + esc(btn) + '</button></div>';
    }
    return '<div class="combo-empty">مفيش نتائج — كمّل الكتابة عشان تضيف جديد</div>';
  }
  // القايمة جوه كارت/بوكس بـ overflow:hidden بتتقص، فبنفك القص لحد ما تتقفل
  function comboHosts(wrap, on) {
    var hosts = wrap.__hosts || [];
    if (!on) {
      hosts.forEach(function (el) { el.classList.remove('combo-host'); });
      wrap.__hosts = null;
      return;
    }
    var p = wrap.parentElement, found = [], scrollBox = null;
    while (p && p !== document.body) {
      var s = getComputedStyle(p);
      if (s.overflow === 'hidden' || s.overflowX === 'hidden' || s.overflowY === 'hidden') {
        p.classList.add('combo-host');
        found.push(p);
      }
      if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && !scrollBox) scrollBox = p;
      p = p.parentElement;
    }
    wrap.__hosts = found;
    if (scrollBox) { try { wrap.scrollIntoView({ block: 'center' }); } catch (e) {} }
  }
  function openCombo(inp) {
    var wrap = inp.closest('.combo');
    if (!wrap) return;
    var sel = wrap.querySelector('.combo-sel'), list = wrap.querySelector('.combo-list');
    if (!sel || !list) return;
    list.innerHTML = comboListHTML(sel, '');
    list.removeAttribute('hidden');
    wrap.classList.add('combo-open');
    comboHosts(wrap, true);
  }
  function closeCombo(wrap) {
    if (!wrap) return;
    var list = wrap.querySelector('.combo-list');
    if (list) list.setAttribute('hidden', '');
    wrap.classList.remove('combo-open');
    comboHosts(wrap, false);
  }
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains('combo-in')) openCombo(t);
  });
  document.addEventListener('mousedown', function (e) {
    var arrow = e.target.closest && e.target.closest('.combo-arrow');
    if (arrow) {
      e.preventDefault();
      var inp = arrow.closest('.combo').querySelector('.combo-in');
      if (inp) { inp.focus(); openCombo(inp); }
    }
    var opt = e.target.closest && e.target.closest('.combo-opt');
    if (opt) {
      e.preventDefault();
      var wrap = opt.closest('.combo');
      var sel = wrap.querySelector('.combo-sel'), inp2 = wrap.querySelector('.combo-in');
      sel.value = opt.getAttribute('data-v');
      inp2.value = opt.textContent.trim();
      sel.removeAttribute('data-newtext');
      comboBadge(wrap, false);
      closeCombo(wrap);
      sel.setAttribute('data-sync', 'in');
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  /* قفل المودال: بنقفل على pointerdown كمان عشان اللمس على الموبايل ما يضيعش */
  function findCloseTarget(el) {
    var node = el;
    while (node && node !== document.body) {
      if (node.nodeType === 1) {
        var cls = ' ' + (node.getAttribute ? (node.getAttribute('class') || '') : '') + ' ';
        var label = node.getAttribute ? (node.getAttribute('aria-label') || node.getAttribute('title') || '') : '';
        if (node.hasAttribute && (node.hasAttribute('data-x') || node.hasAttribute('data-close'))) return node;
        if (cls.indexOf(' close ') >= 0) return node;
        if (label && /إغلاق|اغلاق|close/i.test(label)) return node;
      }
      node = node.parentNode;
    }
    return null;
  }
  /* مقفّل واحد على مستوى الصفحة: أي لمسة على × أو «إغلاق» أو [data-close] أو الخلفية تقفل المودال */
  function handleClose(ev) {
    var t = ev.target;
    if (!t || t.nodeType !== 1) return;
    var hit = findCloseTarget(t);
    if (hit) {
      var m = hit.closest ? hit.closest('.modal') : null;
      if (m) {
        if (ev.cancelable) ev.preventDefault();
        ev.stopPropagation();
        m.remove();
      }
      return;
    }
    if (t.classList && t.classList.contains('modal')) {
      if (ev.cancelable) ev.preventDefault();
      t.remove();
    }
  }
  ['pointerdown', 'touchstart', 'click'].forEach(function (ev) {
    document.addEventListener(ev, handleClose, true);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' || e.key === 'Esc') {
      var m = $$('.modal').pop();
      if (m) m.remove();
    }
  });
  document.addEventListener('click', function (e) {
    var goBtn = e.target.closest && e.target.closest('[data-go]');
    if (goBtn) {
      e.preventDefault(); e.stopPropagation();
      var dest = goBtn.getAttribute('data-go');
      $$('.modal').forEach(function (m) { m.remove(); });
      location.hash = dest;
      return;
    }
    if (e.target.closest && e.target.closest('.combo')) return;
    $$('.combo').forEach(closeCombo);
  });
  document.addEventListener('focusout', function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains('combo-in')) {
      var wrap = t.closest('.combo');
      setTimeout(function () { closeCombo(wrap); }, 180);
    }
  });
  function comboInputFor(sel) {
    var wrap = sel.closest ? sel.closest('.combo') : null;
    return wrap ? wrap.querySelector('.combo-in') : null;
  }
  function comboBadge(wrap, on) {
    var b = wrap && wrap.querySelector('.combo-new');
    if (b) { if (on) b.removeAttribute('hidden'); else b.setAttribute('hidden', ''); }
  }
  // الكتابة اليدوية بتحوّل للقيمة: لو الاسم موجود في القايمة بيختاره، ولو جديد بيتعلّم «جديد»
  function resolveCombo(inp) {
    var wrap = inp.closest('.combo');
    if (!wrap) return;
    var sel = wrap.querySelector('.combo-sel');
    if (!sel) return;
    var txt = String(inp.value || '').trim();
    var hit = null;
    Array.prototype.forEach.call(sel.options, function (o) { if (!hit && o.textContent.trim() === txt) hit = o; });
    if (!hit) {
      var n = C.normName(txt);
      Array.prototype.forEach.call(sel.options, function (o) { if (!hit && n && C.normName(o.textContent) === n) hit = o; });
    }
    // كود الحساب أو كود الصنف لوحده (اللي قبل «—» أو «•») كفاية للاختيار
    if (!hit && txt) {
      var tn = C.normName(txt);
      Array.prototype.forEach.call(sel.options, function (o) {
        if (hit) return;
        var head = String(o.textContent).split(/—|•|\|/)[0];
        if (C.normName(head) === tn) hit = o;
      });
    }
    if (hit) {
      sel.value = hit.value;
      sel.removeAttribute('data-newtext');
      comboBadge(wrap, false);
      sel.setAttribute('data-sync', 'in');
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      sel.value = '';
      sel.setAttribute('data-newtext', txt);
      comboBadge(wrap, !!txt);
      sel.setAttribute('data-sync', 'in');
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains('combo-in')) {
      if (t && t.getAttribute && t.getAttribute('data-auto')) t.removeAttribute('data-auto');
      return;
    }
    var wrap = t.closest('.combo');
    var list = wrap && wrap.querySelector('.combo-list');
    if (list) {
      if (list.hasAttribute('hidden')) { list.removeAttribute('hidden'); wrap.classList.add('combo-open'); comboHosts(wrap, true); }
      var sel = wrap.querySelector('.combo-sel');
      list.innerHTML = comboListHTML(sel, t.value);
    }
    resolveCombo(t);
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains('combo-sel')) return;
    if (t.getAttribute('data-sync') === 'in') { t.removeAttribute('data-sync'); return; }
    var inp = comboInputFor(t);
    if (!inp) return;
    var opt = t.options[t.selectedIndex];
    inp.value = opt ? opt.textContent : '';
    t.removeAttribute('data-newtext');
    comboBadge(inp.closest('.combo'), false);
  });
  // لو الكود القديم بدّل خيارات القايمة، نعيد بناء الاقتراحات ونزامن النص
  function refreshCombo(sel) {
    var wrap = sel.closest('.combo');
    if (!wrap) return;
    var inp = wrap.querySelector('.combo-in');
    if (!inp) return;
    if (sel.value !== '' && sel.options[sel.selectedIndex]) {
      inp.value = sel.options[sel.selectedIndex].textContent;
      sel.removeAttribute('data-newtext');
      comboBadge(wrap, false);
    }
    var list = wrap.querySelector('.combo-list');
    if (list && !list.hasAttribute('hidden')) list.innerHTML = comboListHTML(sel, '');
  }
  if (window.MutationObserver) {
    var comboObs = new MutationObserver(function (muts) {
      muts.forEach(function (mu) {
        var t = mu.target;
        if (t && t.classList && t.classList.contains('combo-sel')) refreshCombo(t);
      });
    });
    comboObs.observe(document.body, { childList: true, subtree: true });
  }
  // النص اللي اتكتب ومش موجود في القايمة
  function newText(root, name) {
    var el = $('[name=' + name + ']', root);
    return el ? (el.getAttribute('data-newtext') || '') : '';
  }
  // لو المستخدم كتب طرف/مخزن/صنف جديد، نعمله ونكمّل بدل ما نوقف
  function ensureParty(db, name, type) {
    var t = String(name || '').trim();
    if (!t) return null;
    var found = db.parties.filter(function (p) { return C.normName(p.name) === C.normName(t); })[0];
    if (found) return found;
    var p = { id: C.uid('pt'), code: C.nextPartyCode(db, type), name: t, type: type, phone: '', address: '', notes: '', updatedAt: Date.now() };
    db.parties.push(p);
    return p;
  }
  function ensureWarehouse(db, name) {
    var t = String(name || '').trim();
    if (!t) return null;
    var found = C.warehouses(db).filter(function (w) { return C.normName(w.name) === C.normName(t); })[0];
    if (found) return found;
    var w = { id: C.uid('wh'), code: C.nextCode(C.warehouses(db), 'WH', 'code', 2), name: t, kind: 'other', isDefault: false, updatedAt: Date.now() };
    db.warehouses.push(w);
    return w;
  }
  function ensureItem(db, name, unit, cat) {
    var t = String(name || '').trim();
    if (!t) return null;
    var found = C.findItemsByName(db, t);
    if (found.matches.length) return found.matches[0];
    var it = {
      id: C.uid('it'), code: C.nextItemCode(db, cat || 'other'), name: t, cat: cat || 'other', unit: unit || 'pc',
      cost: 0, salePrice: 0, minQty: 0, wh: C.defaultWhId(db), updatedAt: Date.now()
    };
    db.items.push(it);
    return it;
  }
  function dateInput(name, value) {
    return '<input name="' + name + '" value="' + C.fmtDate(value || today()) + '" placeholder="dd/mm/yyyy" inputmode="numeric" data-date>';
  }
  function readForm(rootEl) {
    var o = {};
    $$('[name]', rootEl).forEach(function (el) {
      if (el.hasAttribute('data-newtext')) {
        o[el.name] = '';
        o[el.name + '_new'] = el.getAttribute('data-newtext');
        return;
      }
      if (el.hasAttribute('data-date')) o[el.name] = C.parseDate(el.value) || C.parseDate(C.fmtDate(today()));
      else o[el.name] = el.value.trim ? el.value.trim() : el.value;
    });
    return o;
  }
  /* Enter ينقل للخانة اللي بعدها */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var t = e.target;
    if (!t || !/^(INPUT|SELECT)$/.test(t.tagName)) return;
    var scope = t.closest('.sheet') || t.closest('main') || document;
    var fields = $$('input:not([type=hidden]),select,textarea', scope).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
    var i = fields.indexOf(t);
    if (i >= 0 && i < fields.length - 1) { e.preventDefault(); fields[i + 1].focus(); if (fields[i + 1].select) fields[i + 1].select(); }
  });
  /* تنسيق الأرقام والتواريخ عند الخروج */
  document.addEventListener('focusout', function (e) {
    var t = e.target;
    if (!t || !t.tagName) return;
    if (t.classList && t.classList.contains('num-in')) {
      if (t.value !== '') t.value = C.money(t.value).replace(/\.00$/, '');
    }
    if (t.hasAttribute && t.hasAttribute('data-date')) {
      var d = C.parseDate(t.value);
      if (d) t.value = C.fmtDate(d);
    }
  }, true);

  function periodBar(onChange) {
    var p = period();
    return '<div class="card"><div class="card-b">' +
      '<div class="grid2">' +
      '<div class="field" style="margin:0"><label>من تاريخ</label><input id="pFrom" value="' + C.fmtDate(p.from) + '" data-date></div>' +
      '<div class="field" style="margin:0"><label>إلى تاريخ</label><input id="pTo" value="' + C.fmtDate(p.to) + '" data-date></div>' +
      '</div>' +
      '<div class="btn-row" style="margin-top:8px">' +
      '<button class="btn sm" id="pMonth">هذا الشهر</button>' +
      '<button class="btn sm" id="pYear">هذه السنة</button>' +
      '<button class="btn sm" id="pAll">كل الفترات</button>' +
      '</div></div></div>';
  }
  function wirePeriod(rootEl, onChange) {
    var f = $('#pFrom', rootEl), t = $('#pTo', rootEl);
    function apply() {
      var from = C.parseDate(f.value), to = C.parseDate(t.value);
      if (from && to) { App.period = { from: from, to: to }; (onChange || render)(); }
    }
    if (f) f.addEventListener('change', apply);
    if (t) t.addEventListener('change', apply);
    var m = $('#pMonth', rootEl), y = $('#pYear', rootEl), a = $('#pAll', rootEl);
    if (m) m.onclick = function () { App.period = { from: C.monthStart(today()), to: today() }; (onChange || render)(); };
    if (y) y.onclick = function () { App.period = { from: C.yearStart(today()), to: today() }; (onChange || render)(); };
    if (a) a.onclick = function () { App.period = { from: '1900-01-01', to: '2999-12-31' }; (onChange || render)(); };
  }

  function pageTitle(t, sub, actions) {
    return '<div class="page-title"><h1>' + esc(t) + '</h1>' + (actions || '') + '</div>' +
      (sub ? '<div class="sub" style="margin:-8px 2px 10px;color:var(--muted);font-size:12.5px">' + sub + '</div>' : '');
  }

  /* ---------- الطباعة ---------- */
  function printHTML(html) {
    var p = $('#print');
    p.innerHTML = '<div class="print-page">' + html + '</div>';
    document.body.classList.add('printing');
    window.print();
    setTimeout(function () { document.body.classList.remove('printing'); }, 1200);
  }
  function docHead(title, meta) {
    var s = App.db.settings;
    return '<div class="doc-head"><div><div class="co">' + esc(s.company || 'مزاج للبرفان') + '</div>' +
      '<div class="meta">' + (s.address ? esc(s.address) + '<br>' : '') +
      (s.phone ? 'ت: ' + esc(s.phone) + '<br>' : '') +
      (s.taxNo ? 'سجل ضريبي: ' + esc(s.taxNo) : '') + '</div></div>' +
      '<div class="meta" style="text-align:left">' + (meta || '') + '</div></div>' +
      '<h2>' + esc(title) + '</h2>';
  }
  App.printHTML = printHTML;
  App.docHead = docHead;

  /* ============================================================
     1) لوحة التحكم
     ============================================================ */
  function renderDash(main) {
    var db = App.db, p = period();
    var d = C.dashboard(db, p.from, p.to);
    var lastInv = db.invoices.slice().sort(function (a, b) { return (b.date + b.no).localeCompare(a.date + a.no); }).slice(0, 6);
    var low = d.lowStock.slice(0, 6);
    var html = pageTitle('الرئيسية', 'الفترة: ' + C.periodLabel(p.from, p.to));
    html += periodBar();
    html += '<div class="kpis">' +
      kpi('المبيعات', money(d.sales) + ' ' + cur(), 'green') +
      kpi('المشتريات', money(d.purchases) + ' ' + cur(), '') +
      kpi('الأرباح', money(d.profit) + ' ' + cur(), d.profit >= 0 ? 'green' : 'red') +
      kpi('النقدية', money(d.cash) + ' ' + cur(), '') +
      kpi('عملاء مدينين', money(d.ar) + ' ' + cur(), '') +
      kpi('موردين دائنين', money(d.ap) + ' ' + cur(), '') +
      kpi('قيمة المخزون', money(d.stockValue) + ' ' + cur(), '') +
      kpi('عدد الفواتير', String(d.invoices), '') +
      '</div>';
    html += '<div class="card"><div class="card-h"><h2>اختصارات</h2></div><div class="card-b"><div class="btn-row">' +
      '<button class="btn gold" data-act="new-sale">فاتورة بيع</button>' +
      '<button class="btn" data-act="new-purchase">فاتورة شراء</button>' +
      '<button class="btn" data-act="new-receipt">تحصيل</button>' +
      '<button class="btn" data-act="new-expense">مصروف</button>' +
      '<button class="btn" data-act="new-item">صنف جديد</button>' +
      '<button class="btn" data-act="new-entry">قيد يدوي</button>' +
      '<button class="btn" data-act="new-prod">أمر تصنيع</button>' +
      '</div></div></div>';
    html += '<div class="card"><div class="card-h"><h2>آخر الفواتير</h2><a class="btn sm" href="#/invoices">الكل</a></div><div class="card-b tight">' +
      (lastInv.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>رقم</th><th>التاريخ</th><th>النوع</th><th>الطرف</th><th class="num">الإجمالي</th></tr></thead><tbody>' +
        lastInv.map(function (i) {
          return '<tr data-inv="' + i.id + '"><td>' + esc(i.no) + '</td><td>' + C.fmtDate(i.date) + '</td><td>' + pill(i.type) + '</td><td>' + esc(i.partyName || partyName(i.partyId)) + '</td><td class="num">' + money((i.totals || C.invoiceTotals(i)).total) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش فواتير لسه — ابدأ بفاتورة بيع</div>') +
      '</div></div>';
    if (low.length) {
      html += '<div class="card"><div class="card-h"><h2>أصناف تحت الحد الأدنى</h2></div><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الصنف</th><th class="num">المخزون</th><th class="num">الحد</th></tr></thead><tbody>' +
        low.map(function (i) {
          return '<tr data-item="' + i.id + '"><td>' + esc(i.name) + '</td><td class="num">' + C.qty(C.stockOf(db, i.id)) + '</td><td class="num">' + C.qty(i.minQty) + '</td></tr>';
        }).join('') + '</tbody></table></div></div></div>';
    }
    main.innerHTML = html;
    wirePeriod(main);
    onMain(main, function (e) {
      var b = e.target.closest('[data-act]');
      if (b) {
        var a = b.getAttribute('data-act');
        if (a === 'new-sale') openInvoice(null, 'sale');
        if (a === 'new-purchase') openInvoice(null, 'purchase');
        if (a === 'new-receipt') openPayment(null, 'receipt');
        if (a === 'new-expense') openPayment(null, 'expense');
        if (a === 'new-item') openItem(null);
        if (a === 'new-entry') openEntry(null);
        if (a === 'new-prod') openProduction(null);
      }
      var r = e.target.closest('[data-inv]');
      if (r) viewInvoice(r.getAttribute('data-inv'));
      var it = e.target.closest('[data-item]');
      if (it) go('#/items');
    });
  }
  function kpi(k, v, cls) {
    return '<div class="kpi"><div class="k">' + esc(k) + '</div><div class="v ' + (cls || '') + '">' + v + '</div></div>';
  }
  function pill(type) {
    var cls = type === 'sale' ? 'sale' : type === 'purchase' ? 'purchase' : 'ret';
    return '<span class="pill ' + cls + '">' + esc((C.INV_TYPES[type] || {}).label || type) + '</span>';
  }
  window.App.kpi = kpi;

  /* ============================================================
     2) الفواتير
     ============================================================ */
  var invTab = 'sale';
  function renderInvoices(main) {
    var db = App.db;
    var list = db.invoices.filter(function (i) { return invTab === 'all' ? true : i.type === invTab; })
      .sort(function (a, b) { return (b.date + b.no).localeCompare(a.date + a.no); });
    var tabs = ['sale', 'purchase', 'sale_return', 'purchase_return', 'all'];
    var html = pageTitle('الفواتير', list.length + ' فاتورة', '<button class="btn gold" id="newInv">+ فاتورة</button>');
    html += Excel.bar(invTab === 'all' ? 'invoices' : 'inv_' + invTab);
    html += '<div class="tabs">' + tabs.map(function (t) {
      return '<button data-tab="' + t + '"' + (invTab === t ? ' class="active"' : '') + '>' + (t === 'all' ? 'الكل' : C.INV_TYPES[t].label) + '</button>';
    }).join('') + '</div>';
    html += '<div class="card"><div class="card-b tight">' + (list.length ?
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>رقم</th><th>التاريخ</th><th>الطرف</th><th class="num hide-sm">الصافي</th><th class="num hide-sm">ض.ق.م</th><th class="num">الإجمالي</th></tr></thead><tbody>' +
      list.map(function (i) {
        var t = i.totals || C.invoiceTotals(i);
        return '<tr data-inv="' + i.id + '"><td>' + esc(i.no) + '<div style="font-size:11px;color:var(--muted)">' + C.INV_TYPES[i.type].label + '</div></td>' +
          '<td>' + C.fmtDate(i.date) + '</td><td class="wrap">' + esc(i.partyName || partyName(i.partyId) || '—') + '</td>' +
          '<td class="num hide-sm">' + money(t.subtotal) + '</td><td class="num hide-sm">' + money(t.vat) + '</td><td class="num"><b>' + money(t.total) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش فواتير في التبويب ده</div>') + '</div></div>';
    main.innerHTML = html;
    onMain(main, function (e) {
      var t = e.target.closest('[data-tab]');
      if (t) { invTab = t.getAttribute('data-tab'); render(); return; }
      var r = e.target.closest('[data-inv]');
      if (r) viewInvoice(r.getAttribute('data-inv'));
    });
    $('#newInv').onclick = function () { openInvoice(null, invTab === 'all' ? 'sale' : invTab); };
  }

  function openInvoice(id, type) {
    var db = App.db;
    var inv = id ? db.invoices.find(function (x) { return x.id === id; }) : null;
    var t = inv ? inv.type : (type || 'sale');
    var isSale = t === 'sale' || t === 'sale_return';
    var partyType = isSale ? 'customer' : 'supplier';
    var parties = partyList(partyType);
    var items = db.items.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
    var vatDefault = C.num(db.settings.vatRate);

    var partyOpts = nameOpts(parties, '— اختر —');
    // أصناف المخزن المختار بس (مخزن الزيوت = زيوت، وهكذا)
    function itemOptsFor(whId, keepIds) {
      var w = whId ? C.whById(db, whId) : null;
      var keep = keepIds || {};
      // بنسيب أي صنف مستخدم في الفاتورة نفسها ظاهر في القايمة حتى لو مش من نوع المخزن
      if (inv && inv.items) inv.items.forEach(function (l) { if (l.itemId) keep[l.itemId] = 1; });
      var list = items.filter(function (i) { return !w || C.whAllowsItem(db, w.id, i) || keep[i.id]; });
      if (!list.length) list = items; // مخزن مفيهوش أصناف من نوعه: نعرض الكل بدل قايمة فاضية
      return nameOpts(list, '— اختر الصنف —');
    }

    var body = '<div class="grid2">' +
      fld('نوع الفاتورة', select('type', Object.keys(C.INV_TYPES).map(function (k) { return [k, C.INV_TYPES[k].label]; }), t)) +
      fld('التاريخ', dateInput('date', inv ? inv.date : today())) +
      '</div>' +
      fld('رقم الفاتورة', autoInput('no', inv ? inv.no : C.peekNo(db, t, invPrefix(t)), 'بيتولّد تلقائي — تقدر تغيّره'), 'الترقيم بالتسلسل، وتقدر تعدّله لو الرقم اتكرر بعد المزامنة') +
      fld('المخزن', select('wh', nameOpts(C.warehouses(db), '— اختر المخزن —'), inv ? (inv.wh || C.defaultWhId(db)) : C.defaultWhId(db)),
        'البيع بيخرج من المخزن ده. الشراء بيدخل مخزن كل صنف نفسه (الزيت في مخزن الزيوت…) إلا لو اخترت مخزن من نوعه.') +
      fld(isSale ? 'العميل' : 'المورد',
        '<div style="display:flex;gap:6px"><div style="flex:1">' + select('partyId', partyOpts, inv ? inv.partyId : '') + '</div>' +
        '<button class="btn sm" data-addparty="1">+ جديد</button></div>') +
      '<div class="field"><label>الأصناف</label><div class="hint" style="margin:-2px 0 4px">الصنف • الكمية • الوحدة • السعر • الضريبة %</div><div class="lines" id="lines"></div>' +
      '<button class="btn sm" id="addLine" style="margin-top:8px">+ سطر</button></div>' +
      '<div class="totbox">' +
      '<div class="row"><span>الإجمالي قبل الخصم</span><span id="tSub">0.00</span></div>' +
      '<div class="row"><span>خصم</span><input id="disc" class="num-in" style="width:110px;text-align:left;padding:4px 8px;border:1px solid var(--line);border-radius:8px" value="' + (inv ? C.num(inv.discount) : 0) + '"></div>' +
      '<div class="row"><span>ض.ق.م</span><span id="tVat">0.00</span></div>' +
      '<div class="row total"><span>الإجمالي</span><span id="tTot">0.00</span></div>' +
      '</div>' +
      fld('ملاحظات', input('notes', inv ? inv.notes : '', { ph: 'اختياري' })) +
      '<div class="err" id="invErr"></div>';

    var m = openModal(inv ? 'تعديل ' + C.INV_TYPES[t].label + ' ' + inv.no : 'فاتورة جديدة', body, {
      okText: 'حفظ',
      after: function (root) {
        function currentIds() {
          var ids = {};
          $$('.liItem', root).forEach(function (sel) { if (sel.value) ids[sel.value] = 1; });
          return ids;
        }
        function refreshItemLists() {
          var opts = itemOptsFor($('[name=wh]', root).value, currentIds());
          $$('.liItem', root).forEach(function (sel) {
            var cur = sel.value;
            sel.innerHTML = opts.map(function (o) {
              return '<option value="' + esc(o[0]) + '"' + (o[2] ? ' data-q="' + esc(o[2]) + '"' : '') + '>' + esc(o[1]) + '</option>';
            }).join('');
            sel.value = cur;
            var inp = comboInputFor(sel), op = sel.options[sel.selectedIndex];
            if (inp && op) inp.value = op.textContent;
            syncLineCode(sel);
          });
        }
        var whEl = $('[name=wh]', root);
        if (whEl) whEl.addEventListener('change', refreshItemLists);
        var tSel = $('select.type', root), noInp = $('[name=no]', root);
        if (tSel && noInp && !inv) tSel.addEventListener('change', function () {
          if (noInp.getAttribute('data-auto')) noInp.value = C.peekNo(db, tSel.value, invPrefix(tSel.value));
        });
        var linesBox = $('#lines', root);
        function unitOpts(it) {
          var u = it ? C.unitsOf(it) : ['pc'];
          return u.map(function (k) { return [k, C.UNITS[k].label]; });
        }
        function syncLineCode(sel) {
          var row = sel.closest('.line-row');
          var chip = row && row.querySelector('.liCode');
          if (!chip) return;
          var it = C.itemById(db, sel.value);
          chip.textContent = it ? (it.code || '') : '';
        }
        function addLine(line) {
          var row = document.createElement('div');
          row.className = 'line-row inv';
          var it0 = line ? C.itemById(db, line.itemId) : null;
          var lineCode = it0 ? (it0.code || '') : '';
          var keepIds = currentIds();
          if (line && line.itemId) keepIds[line.itemId] = 1;
          row.innerHTML = '<div class="li-cell">' + select('liItem', itemOptsFor($('[name=wh]', root).value, keepIds), line ? line.itemId : '') +
            '<div class="liCode">' + esc(lineCode) + '</div></div>' +
            '<input class="liQty num-in" inputmode="decimal" value="' + (line ? C.qty(line.qty) : '1') + '">' +
            select('liUnit', unitOpts(it0), it0 ? C.unitCode(it0.unit) : 'pc') +
            '<input class="liPrice num-in" inputmode="decimal" value="' + (line ? money(line.price) : '0') + '">' +
            '<input class="liVat num-in" inputmode="decimal" value="' + (line ? C.num(line.vat) : vatDefault) + '">' +
            '<button class="del" type="button">×</button>';
          linesBox.appendChild(row);
          var sel = $('.liItem', row);
          sel.addEventListener('change', function () {
            syncLineCode(sel);
            var it = C.itemById(db, sel.value);
            if (it) {
              var us = $('.liUnit', row);
              us.innerHTML = unitOpts(it).map(function (o) { return '<option value="' + o[0] + '">' + esc(o[1]) + '</option>'; }).join('');
              us.value = C.unitCode(it.unit);
              var price = isSale ? C.num(it.salePrice) : C.num(it.cost);
              if (price) $('.liPrice', row).value = money(price);
            }
            recalc();
          });
          row.addEventListener('input', recalc);
          $('.del', row).onclick = function () { row.remove(); recalc(); };
          recalc();
        }
        function readLines() {
          return $$('.line-row', linesBox).map(function (row) {
            var sel = $('.liItem', row); if (!sel) return null;
            var itemId = sel.value;
            var it = C.itemById(db, itemId);
            var uEl = $('.liUnit', row);
            var u = uEl ? uEl.value : (it ? it.unit : 'pc');
            return {
              itemId: itemId, name: it ? it.name : '', code: it ? (it.code || '') : '',
              qty: C.toItemQty(it || {}, C.num($('.liQty', row).value), u),
              price: C.toItemPrice(it || {}, C.num($('.liPrice', row).value), u),
              vat: C.num($('.liVat', row).value),
              cost: it ? C.num(it.cost) : 0
            };
          }).filter(function (l) { return l && l.itemId && l.qty; });
        }
        function recalc() {
          var ls = readLines();
          var sub = 0, vat = 0;
          ls.forEach(function (l) { var x = l.qty * l.price; sub += x; vat += x * l.vat / 100; });
          var disc = C.num($('#disc', root).value);
          var net = sub - disc;
          if (sub > 0) vat = vat * (net / sub);
          $('#tSub', root).textContent = money(sub);
          $('#tVat', root).textContent = money(vat);
          $('#tTot', root).textContent = money(net + vat) + ' ' + cur();
        }
        $('#disc', root).addEventListener('input', recalc);
        $('#addLine', root).onclick = function () { addLine(null); };
        root.addEventListener('change', function (e) {
          if (e.target.name === 'type') {
            var nt = e.target.value;
            var sale2 = nt === 'sale' || nt === 'sale_return';
            var pt = partyList(sale2 ? 'customer' : 'supplier');
            var sel = $('[name=partyId]', root);
            sel.innerHTML = nameOpts(pt, '— اختر —').map(function (o) {
              return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>';
            }).join('');
            isSale = sale2;
          }
        });
        root.addEventListener('click', function (e) {
          if (e.target.hasAttribute && e.target.hasAttribute('data-addparty')) {
            e.preventDefault();
            openParty(null, isSale ? 'customer' : 'supplier', function (np) {
              var sel = $('[name=partyId]', root);
              var o = document.createElement('option');
              o.value = np.id; o.textContent = np.name; o.selected = true;
              sel.appendChild(o);
            });
          }
        });
        if (inv && inv.items && inv.items.length) inv.items.forEach(addLine); else addLine(null);
      },
      onSave: function (root) {
        var f = readForm(root);
        var saleNow = f.type === 'sale' || f.type === 'sale_return';
        var lines = $$('.line-row', $('#lines', root)).map(function (row) {
          var itemSel = $('.liItem', row);
          var itemId = itemSel.value;
          var typed = itemSel.getAttribute('data-newtext') || '';
          var it = C.itemById(db, itemId);
          if (!it && typed) {
            if (saleNow) { $('#invErr', root).textContent = 'الصنف «' + typed + '» مش موجود في المخزون — ضيفه من شاشة المخزون الأول.'; return null; }
            var uSel = $('.liUnit', row);
            it = ensureItem(db, typed, uSel ? uSel.value : 'pc', 'other');
            itemId = it ? it.id : '';
          }
          var uEl = $('.liUnit', row);
          var u = uEl ? uEl.value : (it ? it.unit : 'pc');
          var price = C.num($('.liPrice', row).value);
          if (!price && it) price = saleNow ? C.num(it.salePrice) : C.num(it.cost);
          return {
            itemId: itemId, name: it ? it.name : '',
            qty: C.toItemQty(it || {}, C.num($('.liQty', row).value), u),
            price: C.toItemPrice(it || {}, price, u),
            vat: C.num($('.liVat', row).value)
          };
        }).filter(function (l) { return l.itemId && l.qty; });
        if (!lines.length) { $('#invErr', root).textContent = 'ضيف صنف واحد على الأقل'; return false; }
        // طرف مكتوب بإيده ومش في القايمة → يتعمل ونكمّل
        if (!f.partyId && f.partyId_new) {
          var np = ensureParty(db, f.partyId_new, saleNow ? 'customer' : 'supplier');
          if (np) f.partyId = np.id;
        }
        if (!f.partyId) { $('#invErr', root).textContent = 'اختر ' + (isSale ? 'العميل' : 'المورد'); return false; }
        var whId = f.wh;
        if (!whId && f.wh_new) { var nw = ensureWarehouse(db, f.wh_new); if (nw) whId = nw.id; }
        var obj = {
          id: inv ? inv.id : null, no: (f.no && f.no.trim() ? f.no.trim() : (inv ? inv.no : null)), type: f.type, date: f.date,
          wh: whId || C.defaultWhId(db),
          partyId: f.partyId, partyName: partyName(f.partyId), items: lines,
          discount: C.num($('#disc', root).value), notes: f.notes
        };
        var res = C.saveInvoice(db, obj);
        if (res.error) { $('#invErr', root).textContent = res.error; return false; }
        save();
        toast('اتحفظت الفاتورة ' + res.invoice.no);
        setTimeout(function () { viewInvoice(res.invoice.id); }, 120);
      }
    });
  }

  /* فاتورة: عرض/طباعة */
  function itemCode(itemId, line) {
    var it = C.itemById(App.db, itemId);
    if (it && it.code) return it.code;
    return (line && line.code) || '';
  }
  function invoicePrintHTML(inv) {
    var t = inv.totals || C.invoiceTotals(inv);
    var rows = inv.items.map(function (l, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(itemCode(l.itemId, l)) + '</td><td>' + esc(l.name || itemName(l.itemId)) + '</td>' +
        '<td class="num">' + C.qty(l.qty) + '</td><td class="num">' + money(l.price) + '</td>' +
        '<td class="num">' + money(l.qty * l.price) + '</td><td class="num">' + C.num(l.vat) + '%</td></tr>';
    }).join('');
    return docHead(C.INV_TYPES[inv.type].label + ' رقم ' + inv.no,
      'التاريخ: ' + C.fmtDate(inv.date) + '<br>' + (inv.type === 'sale' || inv.type === 'sale_return' ? 'العميل: ' : 'المورد: ') + esc(inv.partyName || partyName(inv.partyId))) +
      '<table><thead><tr><th>#</th><th>الكود</th><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th><th>ض%</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div style="margin-top:10px;width:280px;margin-right:auto">' +
      '<div style="display:flex;justify-content:space-between"><span>الإجمالي قبل الخصم</span><span class="num">' + money(t.subtotal + C.num(inv.discount)) + '</span></div>' +
      (C.num(inv.discount) ? '<div style="display:flex;justify-content:space-between"><span>خصم</span><span class="num">' + money(inv.discount) + '</span></div>' : '') +
      '<div style="display:flex;justify-content:space-between"><span>ض.ق.م</span><span class="num">' + money(t.vat) + '</span></div>' +
      '<div style="display:flex;justify-content:space-between;font-weight:700;border-top:1px solid #000;margin-top:4px;padding-top:4px"><span>الإجمالي</span><span class="num">' + money(t.total) + ' ' + esc(cur()) + '</span></div></div>' +
      (inv.notes ? '<div style="margin-top:10px">ملاحظات: ' + esc(inv.notes) + '</div>' : '') +
      '<div class="sign"><span>توقيع المستلم: ................</span><span>توقيع المسؤول: ................</span></div>';
  }

  /* ============================================================
     3) المخزون
     ============================================================ */
  function renderItems(main) {
    var db = App.db;
    var whId = App.whFilter || null;
    var wh = whId ? C.whById(db, whId) : null;
    var all = db.items.slice().sort(function (a, b) { return (a.code || '').localeCompare(b.code || '') || a.name.localeCompare(b.name, 'ar'); });
    // المخزن المختار بيعرض أصنافه هو كلها — اللي ليها رصيد واللي ملهاش — ومايعرضش أصناف مخازن تانية
    var list = whId ? all.filter(function (i) { return C.whAllowsItem(db, whId, i); }) : all;
    var strays = whId ? all.filter(function (i) {
      return !C.whAllowsItem(db, whId, i) && Math.abs(C.stockOf(db, i.id, whId)) > 0.0001;
    }) : [];
    var total = whId ? C.stockValue(db, whId) : C.stockValue(db);
    var sub = (whId ? list.length + ' صنف في ' + (wh ? (wh.code ? wh.code + ' • ' : '') + wh.name : 'المخزن') : list.length + ' صنف') +
      ' • قيمة المخزون ' + money(total) + ' ' + cur();
    var html = pageTitle('المخزون', sub, '<button class="btn gold" id="newItem">+ صنف</button>');
    html += Excel.bar('items');
    html += '<div class="card"><div class="card-b">' +
      fld('المخزن', select('whFilter', nameOpts(C.warehouses(db), 'كل المخازن'), App.whFilter || '')) +
      (whId && wh && wh.kind && wh.kind !== 'main' ? '<div class="hint">المخزن ده مخصص لـ«' + esc(C.WH_KINDS[wh.kind] || '') + '» — بيظهر فيه أصنافه كلها (بالرصيد أو من غيره)، وأصناف المخازن التانية ما بتظهرش هنا.</div>' : '') +
      (strays.length ? '<div class="hint">فيه ' + strays.length + ' صنف من نوع تاني ليه رصيد في المخزن ده — <button class="linkbtn" id="showAllWh">شوفه من «كل المخازن»</button></div>' : '') +
      '<div class="btn-row" style="margin-top:8px">' +
      '<button class="btn sm" id="cardsAll">🖨 كارت لكل الأصناف (' + list.length + ')</button>' +
      '</div>' +
      '</div></div>';
    var emptyMsg = whId
      ? 'مفيش أصناف من نوع «' + esc(wh && wh.kind ? (C.WH_KINDS[wh.kind] || '') : '') + '» — ضيف صنف واختار نوعه صح عشان يظهر في المخزن ده'
      : 'مفيش أصناف — ضيف الزيوت والزجاجات والكحول والمنتج النهائي';
    html += '<div class="card"><div class="card-b tight">' + (list.length ?
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الكود</th><th>الصنف</th><th class="hide-sm">النوع</th><th class="num hide-sm">وارد</th><th class="num hide-sm">صادر</th><th class="num">الرصيد</th><th class="num hide-sm">التكلفة</th><th class="num hide-sm">القيمة</th></tr></thead><tbody>' +
      list.map(function (i) {
        var io = C.stockInOut(db, i.id, whId);
        var q = io.balance;
        return '<tr data-item="' + i.id + '"><td>' + esc(i.code || '') + '</td><td class="wrap">' + esc(i.name) +
          (C.num(i.minQty) > 0 && q <= C.num(i.minQty) ? ' <span class="pill ret">تحت الحد</span>' : '') +
          ' <button class="chip-card" data-card="' + i.id + '">كارت</button>' +
          '<div class="only-sm">وارد ' + C.qty(io.inQ) + ' • صادر ' + C.qty(io.outQ) + '</div>' +
          '</td><td class="hide-sm">' + esc((C.ITEM_CATS.find(function (c) { return c[0] === i.cat; }) || ['', 'أخرى'])[1]) + '</td>' +
          '<td class="num hide-sm" style="color:var(--green)">' + C.qty(io.inQ) + '</td>' +
          '<td class="num hide-sm" style="color:var(--red)">' + C.qty(io.outQ) + '</td>' +
          '<td class="num"><b style="font-size:14.5px">' + C.qty(q) + '</b> <span style="font-size:10.5px;color:var(--muted)">' + esc(C.unitLabel(i.unit)) + '</span></td>' +
          '<td class="num hide-sm">' + money(i.cost) + '</td>' +
          '<td class="num hide-sm">' + money(q * C.num(i.cost)) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">' + emptyMsg + '</div>') +
      '</div></div>';
    main.innerHTML = html;
    onMain(main, function (e) {
      var cb = e.target.closest('[data-card]');
      if (cb) { openItemCard(C.itemById(db, cb.getAttribute('data-card'))); return; }
      var r = e.target.closest('[data-item]');
      if (r) openItem(r.getAttribute('data-item'));
    });
    $('#newItem').onclick = function () { openItem(null); };
    $('#cardsAll').onclick = function () { printCards(list); };
    var sa = $('#showAllWh');
    if (sa) sa.onclick = function () { App.whFilter = null; try { localStorage.setItem('mazag_wh_filter', ''); } catch (e) {} render(); };
    var wf = $('[name=whFilter]', main);
    if (wf) wf.onchange = function () { App.whFilter = this.value || null; try { localStorage.setItem('mazag_wh_filter', App.whFilter || ''); } catch (e) {} render(); };
  }

  /* ---------- كارت الصنف ---------- */
  function qrSVG(text, size) {
    try {
      if (typeof qrcode !== 'function' || !text) return '';
      var q = qrcode(0, 'M');
      q.addData(String(text));
      q.make();
      var n = q.getModuleCount(), cell = Math.max(2, Math.round((size || 90) / n));
      var path = '';
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) { if (q.isDark(r, c)) path += 'M' + c + ' ' + r + 'h1v1h-1z'; }
      }
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + (n * cell) + '" height="' + (n * cell) + '" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges">' +
        '<rect width="' + n + '" height="' + n + '" fill="#fff"/><path d="' + path + '" fill="#000"/></svg>';
    } catch (e) { return ''; }
  }
  function itemCardHTML(it) {
    if (!it) return '';
    var db = App.db;
    var io = C.stockInOut(db, it.id);
    var by = C.stockByWh(db, it.id);
    var u = C.unitLabel(it.unit);
    var qf = function (v) { return C.qty(v) + ' ' + u; };
    var catLabel = (C.ITEM_CATS.find(function (c) { return c[0] === it.cat; }) || ['', 'أخرى'])[1];
    var rec = (db.recipes || []).filter(function (x) { return x.productId === it.id; })[0];
    var mg = rec ? C.recipeMargin(db, rec) : null;
    var row = function (k, v) { return '<tr><th>' + esc(k) + '</th><td>' + v + '</td></tr>'; };
    var dist = C.warehouses(db).filter(function (w) { return Math.abs(C.num(by[w.id])) > 0.0001; });
    var distHTML = dist.length
      ? '<table><thead><tr><th>المخزن</th><th>الكود</th><th class="num">الكمية</th><th class="num">القيمة</th></tr></thead><tbody>' +
        dist.map(function (w) {
          return '<tr><td>' + esc(w.name) + '</td><td>' + esc(w.code || '') + '</td><td class="num">' + C.qty(by[w.id]) + ' ' + esc(u) + '</td>' +
            '<td class="num">' + money(C.num(by[w.id]) * C.num(it.cost)) + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<div class="icard-none">مفيش رصيد في أي مخزن</div>';
    var moves = (db.moves || []).filter(function (m) { return m.itemId === it.id; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 12);
    var movesHTML = moves.length
      ? '<table><thead><tr><th>التاريخ</th><th>النوع</th><th>المرجع</th><th>المخزن</th><th class="num">داخل</th><th class="num">خارج</th></tr></thead><tbody>' +
        moves.map(function (m) {
          var qv = C.num(m.qty);
          return '<tr><td>' + C.fmtDate(m.date) + '</td><td>' + esc(MOVE_LABEL[m.type] || m.type || '') + '</td>' +
            '<td>' + esc(m.ref || '') + '</td><td>' + esc(C.whName(db, m.wh) || '') + '</td>' +
            '<td class="num">' + (qv > 0 ? C.qty(qv) : '') + '</td><td class="num">' + (qv < 0 ? C.qty(-qv) : '') + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<div class="icard-none">مفيش حركات على الصنف</div>';
    return '<div class="icard">' +
      '<div class="icard-top"><div><div class="icard-co">' + esc(db.settings.company || 'مزاج للبرفان') + '</div>' +
      '<div class="icard-ttl">كارت صنف</div>' +
      '<div class="icard-sub">' + esc(it.name) + ' • ' + esc(it.code || '') + '</div></div>' +
      '<div class="icard-qr">' + qrSVG(it.code || it.name, 88) + '<div class="icard-qr-t">' + esc(it.code || '') + '</div></div></div>' +
      '<table class="icard-fields"><tbody>' +
      row('الكود', esc(it.code || '—')) +
      row('الاسم', esc(it.name)) +
      row('النوع', esc(catLabel)) +
      row('الوحدة', esc(u)) +
      row('سعر البيع', money(it.salePrice) + ' ' + cur()) +
      row('تكلفة الوحدة', money(it.cost) + ' ' + cur()) +
      row('الحد الأدنى', C.num(it.minQty) ? qf(it.minQty) : '—') +
      row('مخزن الصنف', esc(C.whName(db, C.itemHomeWh(db, it)) || '—')) +
      row('الرصيد الحالي', '<b>' + qf(io.balance) + '</b>') +
      row('وارد / صادر', qf(io.inQ) + ' / ' + qf(io.outQ)) +
      (mg ? row('الربح / نسبة الربح', money(mg.profit) + ' ' + cur() + ' • ' + C.qty(mg.margin) + '%') : '') +
      row('قيمة الرصيد', money(io.balance * C.num(it.cost)) + ' ' + cur()) +
      '</tbody></table>' +
      '<div class="sec">التوزيع على المخازن</div>' + distHTML +
      '<div class="sec">آخر الحركات</div>' + movesHTML +
      '<div class="icard-foot">اتطبع في ' + C.fmtDate(C.todayISO()) + ' — ' + esc(db.settings.company || 'مزاج للبرفان') + '</div>' +
      '</div>';
  }
  function printCards(items) {
    var list = (items || []).filter(Boolean);
    if (!list.length) { toast('مفيش أصناف تطبعها', true); return; }
    var p = $('#print');
    p.innerHTML = list.map(function (it) { return '<div class="print-page">' + itemCardHTML(it) + '</div>'; }).join('');
    document.body.classList.add('printing');
    window.print();
    setTimeout(function () { document.body.classList.remove('printing'); }, 1200);
  }
  function openItemCard(it) {
    if (!it) return;
    openModal('كارت صنف — ' + it.name, '<div class="icard-wrap">' + itemCardHTML(it) + '</div>' +
      '<div class="btn-row" style="margin-top:10px"><button class="btn primary" data-print-card>🖨 طباعة / PDF</button></div>', {
      actions: false,
      after: function (root) {
        root.addEventListener('click', function (e) {
          if (e.target.hasAttribute('data-print-card')) printCards([it]);
        });
      }
    });
  }

  function openItem(id) {
    var db = App.db, it = id ? C.itemById(db, id) : null;
    var body = '<div class="grid2">' +
      fld('الكود', autoInput('code', it ? it.code : C.nextItemCode(db, it ? it.cat : 'oil')), 'بيتولّد تلقائي — تقدر تغيّره') +
      fld('النوع', select('cat', C.ITEM_CATS, it ? it.cat : 'oil')) +
      '</div>' +
      fld('اسم الصنف', input('name', it ? it.name : '')) +
      '<div class="grid2">' +
      fld('وحدة القياس', select('unit', Object.keys(C.UNITS).map(function (k) { return [k, C.UNITS[k].label]; }), it ? C.unitCode(it.unit) : 'pc'), 'الزيت بالجرام، الكحول بالمل، الزجاجة بالقطعة. والتطبيق بيحوّل لوحده: كيلو = 1,000 جرام، لتر = 1,000 مل.') +
      fld('سعر البيع', input('salePrice', it ? it.salePrice : 0, { num: true })) +
      '</div>' +
      '<div class="grid2">' +
      fld('المخزن', select('wh', nameOpts(C.warehouses(db), '— اختر المخزن —'), it ? (it.wh || C.defaultWhId(db)) : C.defaultWhId(db))) +
      fld('الحد الأدنى للمخزون', input('minQty', it ? it.minQty : 0, { num: true })) +
      fld('تكلفة الوحدة', input('cost', it ? it.cost : 0, { num: true }), 'بتتحسب تلقائي من الشراء والتصنيع — تقدر تعدلها') +
      '</div>' +
      (it ? '<div class="hint">المخزون الحالي: ' + C.qtyLabel(it, C.stockOf(db, it.id)) + ' • متوسط التكلفة: ' + money(it.cost) + ' للـ' + C.unitLabel(it.unit) + '</div>' : '') +
      '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn sm" data-stock="in">إضافة مخزون</button>' +
      '<button class="btn sm" data-stock="out">صرف مخزون</button>' +
      '<button class="btn sm" data-stock="count">جرد</button>' +
      (it ? '<button class="btn sm" data-card-btn>🖨 كارت الصنف</button>' : '') +
      (it ? '<button class="btn sm danger" data-del>حذف الصنف</button>' : '') +
      '</div>' +
      (it ? itemMovesHTML(it) : '');
    openModal(it ? 'تعديل صنف' : 'صنف جديد', body, {
      onSave: function (root) {
        var f = readForm(root);
        if (!f.name) { toast('اكتب اسم الصنف', true); return false; }
        var dup = C.dupCode(db.items, f.code, it ? it.id : null);
        if (dup) { formErr(root, 'الكود ' + f.code + ' مستخدم بالفعل في الصنف «' + dup.name + '» — غيّر الكود عشان ميتعملش صنف مكرر.', 'كود الصنف مكرر'); return false; }
        var dupName = db.items.filter(function (x) {
          return x.id !== (it ? it.id : null) && C.normName(x.name) === C.normName(f.name);
        })[0];
        if (dupName) { formErr(root, 'فيه صنف بنفس الاسم موجود بالفعل: «' + dupName.name + '» (كود ' + (dupName.code || '—') + '). عدّل الاسم أو افتح الصنف الموجود وعدّله.', 'الاسم مكرر'); return false; }
        var obj = it || { id: C.uid('it'), cost: 0, updatedAt: 1 };
        obj.code = f.code; obj.name = f.name; obj.cat = f.cat; obj.unit = C.unitCode(f.unit);
        var whSel = f.wh;
        if (!whSel && f.wh_new) { var nw2 = ensureWarehouse(db, f.wh_new); if (nw2) whSel = nw2.id; }
        obj.wh = whSel || C.defaultWhId(db);
        obj.salePrice = C.num(f.salePrice); obj.minQty = C.num(f.minQty);
        if (f.cost !== '' && f.cost !== undefined) obj.cost = C.num(f.cost);
        obj.updatedAt = Date.now();
        if (!it) db.items.push(obj);
        save();
        toast('اتحفظ الصنف');
      },
      after: function (root) {
        var catSel = $('select.cat', root), codeInp = $('[name=code]', root);
        if (catSel && codeInp) catSel.addEventListener('change', function () {
          if (codeInp.getAttribute('data-auto')) codeInp.value = C.nextItemCode(db, catSel.value);
        });
        root.addEventListener('click', function (e) {
          var s = e.target.getAttribute && e.target.getAttribute('data-stock');
          if (s) openStockMove(it || { id: C.uid('it'), name: $('[name=name]', root).value || 'صنف جديد' }, s);
          if (e.target.hasAttribute && e.target.hasAttribute('data-card-btn') && it) openItemCard(it);
          if (e.target.hasAttribute && e.target.hasAttribute('data-del')) {
            var used = db.invoices.some(function (inv) { return inv.items.some(function (l) { return l.itemId === it.id; }); });
            confirmBox(used ? 'الصنف ده مستخدم في فواتير. حذفه هيشيل حركاته من المخزون. متأكد؟' : 'تأكيد حذف الصنف؟', function () {
              db.items = db.items.filter(function (x) { return x.id !== it.id; });
              C.tomb(db, 'items', it.id);
              db.moves = db.moves.filter(function (m) { return m.itemId !== it.id; });
              save(); toast('اتحذف');
            });
          }
        });
      }
    });
  }

  /* حركة الصنف: من فين الرصيد زاد أو قل — كل فاتورة شراء/بيع/تحويل/تصنيع/جرد بسطر */
  var MOVE_LABEL = {
    purchase: 'شراء', sale: 'بيع', purchase_return: 'مرتجع شراء', sale_return: 'مرتجع بيع',
    transfer: 'تحويل', transfer_in: 'تحويل داخل', transfer_out: 'تحويل خارج',
    production: 'تصنيع', production_in: 'تصنيع داخل', production_out: 'تصنيع خارج',
    count: 'جرد', in: 'إضافة', out: 'صرف'
  };
  function itemMovesHTML(it) {
    var db = App.db;
    var moves = (db.moves || []).filter(function (m) { return m.itemId === it.id; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || (b.updatedAt || 0) - (a.updatedAt || 0); });
    var shown = moves.slice(0, 25);
    var rows = shown.map(function (m) {
      var q = C.num(m.qty);
      return '<tr><td>' + C.fmtDate(m.date) + '</td><td>' + esc(MOVE_LABEL[m.type] || m.type || 'حركة') + '</td>' +
        '<td>' + esc(C.whName(db, m.wh) || '—') + '</td>' +
        '<td class="num" style="color:' + (q < 0 ? 'var(--red)' : 'var(--green)') + '">' + (q > 0 ? '+' : '') + C.qty(q) + '</td>' +
        '<td class="num hide-sm">' + money(m.cost) + '</td><td>' + esc(m.ref || '') + '</td></tr>';
    }).join('');
    return '<div class="sec" style="margin-top:14px">حركة الصنف في المخازن</div>' +
      (shown.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>التاريخ</th><th>النوع</th><th>المخزن</th><th class="num">الكمية</th><th class="num hide-sm">التكلفة</th><th>المرجع</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="hint">مفيش حركات لسه — أول فاتورة شراء أو تصنيع هتظهر هنا.</div>') +
      (moves.length > 25 ? '<div class="hint">بيظهر آخر 25 حركة من ' + moves.length + '</div>' : '');
  }

  function openStockMove(item, kind) {
    var db = App.db;
    var curQ = C.stockOf(db, item.id);
    var title = kind === 'count' ? 'جرد صنف — ' + item.name : (kind === 'in' ? 'إضافة مخزون' : 'صرف مخزون');
    var whOpts = nameOpts(C.warehouses(db), '— اختر المخزن —');
    var curWh = item.wh || C.defaultWhId(db);
    var body = fld('المخزن', select('wh', whOpts, curWh)) +
      (kind === 'count'
      ? fld('الكمية الفعلية بعد الجرد', input('qty', C.stockOf(db, item.id, curWh), { num: true }), 'المخزون في النظام في المخزن ده: ' + C.qty(C.stockOf(db, item.id, curWh)))
      : fld('الكمية', input('qty', 1, { num: true }))) +
      fld('التكلفة للوحدة', input('cost', item.cost || 0, { num: true }), kind === 'in' ? 'بتتحدث المتوسط المرجح' : 'بتتسجل بسعر التكلفة الحالي') +
      fld('التاريخ', dateInput('date', today())) +
      fld('ملاحظة', input('note', kind === 'count' ? 'جرد' : (kind === 'in' ? 'إضافة مخزون' : 'صرف مخزون')));
    openModal(title, body, {
      onSave: function (root) {
        var f = readForm(root);
        var q = C.num(f.qty), cost = C.num(f.cost);
        var wh = f.wh || curWh;
        var curQ2 = C.stockOf(db, item.id, wh);
        if (kind === 'count') {
          var diff = C.r2(q - curQ2);
          if (!diff) { toast('مفيش فرق'); return; }
          C.addMove(db, { date: f.date, itemId: item.id, qty: diff, cost: item.cost, wh: wh, type: 'count', ref: 'جرد', note: f.note });
          var it = C.itemById(db, item.id);
          if (diff > 0) it.cost = C.r2(((curQ2 > 0 ? curQ2 : 0) * C.num(it.cost) + diff * cost) / (curQ2 + diff));
          var val = Math.abs(diff) * C.num(it.cost);
          var stockAcc = C.STOCK_ACC[it.cat || 'other'];
          var lines = diff > 0
            ? [{ account: stockAcc, debit: val, credit: 0 }, { account: C.ACC.STOCK_DIFF, debit: 0, credit: val }]
            : [{ account: C.ACC.STOCK_DIFF, debit: val, credit: 0 }, { account: stockAcc, debit: 0, credit: val }];
          C.addEntry(db, { date: f.date, desc: 'فرق جرد — ' + item.name, ref: 'جرد', lines: lines, auto: true });
        } else {
          if (!q) { toast('اكتب كمية', true); return false; }
          var signed = kind === 'in' ? q : -q;
          var itm = C.itemById(db, item.id);
          if (kind === 'in' && itm) itm.cost = C.r2(((curQ2 > 0 ? curQ2 : 0) * C.num(itm.cost) + q * cost) / (curQ2 + q));
          C.addMove(db, { date: f.date, itemId: item.id, qty: signed, cost: cost || item.cost, wh: wh, type: kind, ref: f.note, note: f.note });
          if (cost) {
            var val2 = Math.abs(q) * cost;
            var acc = C.STOCK_ACC[(C.itemById(db, item.id) || {}).cat || 'other'];
            var lines2 = kind === 'in'
              ? [{ account: acc, debit: val2, credit: 0 }, { account: C.ACC.STOCK_DIFF, debit: 0, credit: val2 }]
              : [{ account: C.ACC.STOCK_DIFF, debit: val2, credit: 0 }, { account: acc, debit: 0, credit: val2 }];
            C.addEntry(db, { date: f.date, desc: f.note + ' — ' + item.name, ref: 'مخزون', lines: lines2, auto: true });
          }
        }
        save(); toast('اتسجلت الحركة');
      }
    });
  }

  /* ============================================================
     4) العملاء والموردون
     ============================================================ */
  var partyTab = 'customer';
  function renderParties(main) {
    var db = App.db;
    var list = partyList(partyTab);
    var html = pageTitle('العملاء والموردون', list.length + ' (' + (partyTab === 'customer' ? 'عملاء' : 'موردين') + ')',
      '<button class="btn gold" id="newParty">+ ' + (partyTab === 'customer' ? 'عميل' : 'مورد') + '</button>');
    html += Excel.bar('parties');
    html += '<div class="tabs">' +
      '<button data-ptab="customer"' + (partyTab === 'customer' ? ' class="active"' : '') + '>العملاء</button>' +
      '<button data-ptab="supplier"' + (partyTab === 'supplier' ? ' class="active"' : '') + '>الموردون</button></div>';
    html += '<div class="card"><div class="card-b tight">' + (list.length ?
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الكود</th><th>الاسم</th><th class="hide-sm">التليفون</th><th class="num">الرصيد</th></tr></thead><tbody>' +
      list.map(function (p) {
        var b = C.partyBalance(db, p.id);
        return '<tr data-party="' + p.id + '"><td>' + esc(p.code || '') + '</td><td>' + esc(p.name) + '</td><td class="hide-sm">' + esc(p.phone || '—') + '</td>' +
          '<td class="num" style="color:' + (b > 0 ? 'var(--red)' : b < 0 ? 'var(--green)' : 'inherit') + '">' + money(Math.abs(b)) + (b > 0 ? ' مدين' : b < 0 ? ' دائن' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش سجلات</div>') + '</div></div>';
    main.innerHTML = html;
    onMain(main, function (e) {
      var t = e.target.closest('[data-ptab]');
      if (t) { partyTab = t.getAttribute('data-ptab'); render(); return; }
      var r = e.target.closest('[data-party]');
      if (r) openPartySheet(r.getAttribute('data-party'));
    });
    $('#newParty').onclick = function () { openParty(null, partyTab); };
  }

  function openParty(id, type, cb) {
    var db = App.db, p = id ? db.parties.find(function (x) { return x.id === id; }) : null;
    var body = '<div class="grid2">' +
      fld('الكود', autoInput('code', p ? (p.code || '') : C.nextPartyCode(db, type || 'customer')), 'بيتولّد تلقائي') +
      fld('النوع', select('type', [['customer', 'عميل'], ['supplier', 'مورد']], p ? p.type : (type || 'customer'))) +
      '</div>' +
      fld('الاسم', input('name', p ? p.name : '')) +
      fld('التليفون', input('phone', p ? p.phone : '', { ph: '01xxxxxxxxx' })) +
      fld('العنوان', input('address', p ? p.address : '')) +
      (p ? '' : fld('رصيد افتتاحي', input('opening', 0, { num: true }), 'مدين للعميل / دائن للمورد — بيتسجل بقيد افتتاحي')) +
      fld('ملاحظات', input('notes', p ? p.notes : ''));
    openModal(p ? 'تعديل بيانات' : 'إضافة جديد', body, {
      onSave: function (root) {
        var f = readForm(root);
        if (!f.name) { toast('اكتب الاسم', true); return false; }
        var dupP = db.parties.filter(function (x) {
          return x.id !== (p ? p.id : null) && C.normName(x.name) === C.normName(f.name) && x.type === f.type;
        })[0];
        if (dupP) { formErr(root, '«' + f.name + '» موجود بالفعل كـ' + (f.type === 'customer' ? 'عميل' : 'مورد') + ' — غيّر الاسم أو النوع.', 'الاسم مكرر'); return false; }
        var obj = p || { id: C.uid('pt'), updatedAt: 1 };
        obj.code = (f.code || '').trim().toUpperCase() || obj.code || C.nextPartyCode(db, f.type);
        var dupPC = C.dupCode(db.parties, obj.code, p ? p.id : null);
        if (dupPC) { formErr(root, 'الكود ' + obj.code + ' مستخدم بالفعل في «' + dupPC.name + '» — غيّر الكود.', 'كود مكرر'); return false; }
        obj.name = f.name; obj.type = f.type; obj.phone = f.phone; obj.address = f.address; obj.notes = f.notes;
        obj.updatedAt = Date.now();
        if (!p) {
          db.parties.push(obj);
          var op = C.num(f.opening);
          if (op) {
            var isCust = obj.type === 'customer';
            C.addEntry(db, {
              date: today(), desc: 'رصيد افتتاحي — ' + obj.name, ref: 'افتتاحي',
              lines: isCust
                ? [{ account: C.ACC.AR, debit: op, credit: 0, party: obj.id }, { account: C.ACC.CAPITAL, debit: 0, credit: op }]
                : [{ account: C.ACC.AP, debit: 0, credit: op, party: obj.id }, { account: C.ACC.CAPITAL, debit: op, credit: 0 }]
            });
          }
        }
        save(); toast('اتحفظ');
        if (cb) cb(obj);
      },
      after: function (root) {
        var tSel = $('select.type', root), codeInp = $('[name=code]', root);
        if (tSel && codeInp) tSel.addEventListener('change', function () {
          if (codeInp.getAttribute('data-auto')) codeInp.value = C.nextPartyCode(db, tSel.value);
        });
        if (p) {
          var b = document.createElement('button');
          b.className = 'btn danger block';
          b.textContent = 'حذف';
          b.style.marginTop = '8px';
          b.onclick = function () {
            confirmBox('حذف ' + esc(p.name) + '؟ الحركات المرتبطة هتفضل في القيود.', function () {
              db.parties = db.parties.filter(function (x) { return x.id !== p.id; });
              C.tomb(db, 'parties', p.id);
              save(); toast('اتحذف');
            });
          };
          root.querySelector('.sheet-b').appendChild(b);
        }
      }
    });
  }

  function openPartySheet(id) {
    var db = App.db, p = db.parties.find(function (x) { return x.id === id; });
    if (!p) return;
    var rows = C.partyStatement(db, id, null, null);
    var bal = C.partyBalance(db, id);
    var body = '<div style="margin-bottom:8px"><b>' + esc(p.name) + '</b>' + (p.phone ? ' • ' + esc(p.phone) : '') +
      '<div style="font-size:13px;color:var(--muted)">الرصيد: ' + money(Math.abs(bal)) + ' ' + (bal > 0 ? 'مدين' : bal < 0 ? 'دائن' : 'صفر') + '</div></div>' +
      '<div class="tbl-wrap" style="max-height:50vh;overflow:auto"><table class="tbl"><thead><tr><th>التاريخ</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">الرصيد</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        return '<tr><td>' + C.fmtDate(r.date) + '</td><td class="wrap">' + esc(r.desc) + '</td><td class="num">' + (r.debit ? money(r.debit) : '') + '</td><td class="num">' + (r.credit ? money(r.credit) : '') + '</td><td class="num">' + money(r.balance) + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="empty">مفيش حركات</td></tr>') +
      '</tbody></table></div>' +
      '<div class="btn-row" style="margin-top:10px"><button class="btn sm" data-edit>تعديل البيانات</button>' +
      '<button class="btn sm" data-print>طباعة كشف الحساب</button>' +
      '<button class="btn sm" data-pay>' + (p.type === 'customer' ? 'تحصيل' : 'دفعة') + '</button></div>';
    openModal('كشف حساب', body, {
      actions: false,
      after: function (root) {
        root.addEventListener('click', function (e) {
          if (e.target.hasAttribute('data-edit')) openParty(p.id);
          if (e.target.hasAttribute('data-pay')) openPayment(null, p.type === 'customer' ? 'receipt' : 'payment', p.id);
          if (e.target.hasAttribute('data-print')) {
            var tbody = rows.map(function (r) {
              return '<tr><td>' + C.fmtDate(r.date) + '</td><td>' + esc(r.desc) + '</td><td class="num">' + (r.debit ? money(r.debit) : '') + '</td><td class="num">' + (r.credit ? money(r.credit) : '') + '</td><td class="num">' + money(r.balance) + '</td></tr>';
            }).join('');
            printHTML(docHead('كشف حساب — ' + p.name, 'التاريخ: ' + C.fmtDate(today())) +
              '<table><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>' + tbody + '</tbody></table>' +
              '<div style="margin-top:8px;font-weight:700">الرصيد: ' + money(Math.abs(bal)) + ' ' + (bal > 0 ? 'مدين' : bal < 0 ? 'دائن' : '') + '</div>');
          }
        });
      }
    });
  }

  /* ============================================================
     5) الخزينة والبنك
     ============================================================ */
  function renderCash(main) {
    var db = App.db;
    var cards = db.cash.map(function (c) {
      var bal = C.accountBalance(db, c.account);
      return '<div class="kpi" data-cash="' + c.id + '" style="cursor:pointer"><div class="k">' + esc(c.name) + ' ✎</div><div class="v">' + money(bal) + ' ' + cur() + '</div>' +
        '<small>' + (c.kind === 'cash' ? 'خزينة' : 'بنك') + '</small></div>';
    }).join('');
    var pays = db.payments.slice().sort(function (a, b) { return (b.date + b.no).localeCompare(a.date + a.no); });
    var html = pageTitle('الخزينة والبنك', 'الأرصدة الحالية', '<button class="btn gold" id="newCash">+ خزينة/بنك</button>');
    html += Excel.bar('cash');
    html += '<div class="kpis">' + cards + '</div>';
    html += '<div class="card"><div class="card-h"><h2>حركة جديدة</h2></div><div class="card-b"><div class="btn-row">' +
      '<button class="btn gold" data-pay="receipt">تحصيل من عميل</button>' +
      '<button class="btn" data-pay="payment">دفعة لمورد</button>' +
      '<button class="btn" data-pay="expense">مصروف</button>' +
      '<button class="btn" data-pay="transfer">تحويل</button>' +
      '<button class="btn" data-pay="capital">إيداع رأس مال</button>' +
      '<button class="btn" data-pay="draw">مسحوبات</button>' +
      '</div></div></div>';
    html += '<div class="card"><div class="card-h"><h2>الحركات</h2></div><div class="card-b tight">' +
      (pays.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>رقم</th><th>التاريخ</th><th>النوع</th><th>الطرف</th><th class="num">المبلغ</th></tr></thead><tbody>' +
        pays.map(function (p) {
          return '<tr data-pay-row="' + p.id + '"><td>' + esc(p.no) + '</td><td>' + C.fmtDate(p.date) + '</td><td>' + esc(C.PAY_LABEL[p.type] || p.type) +
            '</td><td>' + esc(p.partyName || partyName(p.partyId) || p.note || '—') + '</td><td class="num">' + money(p.amount) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش حركات</div>') + '</div></div>';
    main.innerHTML = html;
    onMain(main, function (e) {
      var b = e.target.closest('[data-pay]');
      if (b) { openPayment(null, b.getAttribute('data-pay')); return; }
      var r = e.target.closest('[data-pay-row]');
      if (r) openPayment(r.getAttribute('data-pay-row'));
      var c = e.target.closest('[data-cash]');
      if (c) openCashAccount(c.getAttribute('data-cash'));
    });
    if ($('#newCash')) $('#newCash').onclick = function () { openCashAccount(null); };
  }

  function openCashAccount(id) {
    var db = App.db;
    var c = id ? db.cash.find(function (x) { return x.id === id; }) : null;
    var body = fld('الاسم', input('name', c ? c.name : '', { ph: 'مثال: خزينة الفرع / بنك CIB' })) +
      fld('النوع', select('kind', [['cash', 'خزينة'], ['bank', 'بنك']], c ? c.kind : 'cash')) +
      (c ? '' : '<div class="hint">هيتعمل حساب جديد تحت «النقدية والبنوك» تلقائيًا.</div>');
    openModal(c ? 'تعديل' : 'خزينة / بنك جديد', body, {
      onSave: function (root) {
        var f = readForm(root);
        if (!f.name) { toast('اكتب الاسم', true); return false; }
        if (c) { c.name = f.name; c.kind = f.kind; c.updatedAt = Date.now(); }
        else {
          var parent = '1100';
          var maxc = 0;
          db.accounts.forEach(function (a) { if (a.parent === parent && /^11\d\d$/.test(a.code)) maxc = Math.max(maxc, +a.code); });
          var code = String(maxc ? maxc + 1 : 1111);
          db.accounts.push({ id: C.uid('acc'), code: code, name: f.name, type: 'asset', parent: parent, leaf: true, updatedAt: Date.now() });
          db.cash.push({ id: C.uid('c'), name: f.name, kind: f.kind, account: code, opening: 0, updatedAt: Date.now() });
        }
        save(); toast('اتحفظ');
      },
      after: function (root) {
        if (c && db.cash.length > 1) {
          var b = document.createElement('button');
          b.className = 'btn danger block'; b.textContent = 'حذف'; b.style.marginTop = '8px';
          b.onclick = function () {
            confirmBox('حذف ' + esc(c.name) + '؟', function () {
              db.cash = db.cash.filter(function (x) { return x.id !== c.id; });
              C.tomb(db, 'cash', c.id);
              save(); toast('اتحذف');
            });
          };
          root.querySelector('.sheet-b').appendChild(b);
        }
      }
    });
  }

  function openPayment(id, type, presetParty) {
    var db = App.db;
    var p = id ? db.payments.find(function (x) { return x.id === id; }) : null;
    var t = p ? p.type : (type || 'receipt');
    var cashOpts = db.cash.map(function (c) { return [c.account, c.name]; });
    var expOpts = db.accounts.filter(function (a) { return a.type === 'expense' && !db.accounts.some(function (x) { return x.parent === a.code; }); })
      .map(function (a) { return [a.code, a.name, a.code]; });
    var custOpts = nameOpts(partyList('customer'), '—');
    var supOpts = nameOpts(partyList('supplier'), '—');

    function fields(tt) {
      var head = fld('رقم الحركة', autoInput('no', p ? p.no : C.peekNo(db, 'pay', 'R')), 'بيتولّد تلقائي') +
        '<div class="grid2">' + fld('النوع', select('type', Object.keys(C.PAY_LABEL).map(function (k) { return [k, C.PAY_LABEL[k]]; }), tt)) +
        fld('التاريخ', dateInput('date', p ? p.date : today())) + '</div>';
      head += fld('المبلغ', input('amount', p ? p.amount : '', { num: true }));
      if (tt === 'receipt') head += fld('من عميل', select('partyId', custOpts, p ? p.partyId : (presetParty || ''))) + fld('إلى', select('cashAccount', cashOpts, p ? p.cashAccount : C.ACC.CASH));
      if (tt === 'payment') head += fld('لمورد', select('partyId', supOpts, p ? p.partyId : (presetParty || ''))) + fld('من', select('cashAccount', cashOpts, p ? p.cashAccount : C.ACC.CASH));
      if (tt === 'expense') head += fld('بند المصروف', select('expenseAccount', expOpts, p ? p.expenseAccount : '5209')) + fld('من', select('cashAccount', cashOpts, p ? p.cashAccount : C.ACC.CASH));
      if (tt === 'transfer') head += '<div class="grid2">' + fld('من', select('fromAccount', cashOpts, p ? p.fromAccount : C.ACC.CASH)) +
        fld('إلى', select('toAccount', cashOpts, p ? p.toAccount : C.ACC.BANK)) + '</div>';
      if (tt === 'capital' || tt === 'draw') head += fld('الخزينة/البنك', select('cashAccount', cashOpts, p ? p.cashAccount : C.ACC.CASH));
      head += fld('البيان', input('note', p ? p.note : '', { ph: 'وصف مختصر' }));
      return head;
    }
    var modal = openModal(p ? 'تعديل حركة' : 'حركة جديدة', fields(t), {
      onSave: function (root) {
        var f = readForm(root);
        var obj = p ? Object.assign({}, p) : { id: C.uid('pay') };
        obj.no = (f.no || '').trim() || (p ? p.no : '');
        obj.type = f.type; obj.date = f.date; obj.amount = C.num(f.amount);
        obj.cashAccount = f.cashAccount; obj.partyId = f.partyId || null;
        obj.partyName = f.partyId ? partyName(f.partyId) : '';
        obj.expenseAccount = f.expenseAccount; obj.fromAccount = f.fromAccount; obj.toAccount = f.toAccount;
        obj.note = f.note;
        if (!obj.amount) { toast('اكتب المبلغ', true); return false; }
        var res = C.savePayment(db, obj);
        if (res.error) { toast(res.error, true); return false; }
        save(); toast('اتحفظت الحركة');
      },
      after: function (root) {
        function wire() {
          var sel = $('[name=type]', root);
          if (!sel) return;
          sel.addEventListener('change', function () {
            var nt = sel.value;
            root.querySelector('.sheet-b').innerHTML = fields(nt);
            wire();
          });
        }
        wire();
        if (p) {
          var b = document.createElement('button');
          b.className = 'btn danger block'; b.textContent = 'حذف الحركة'; b.style.marginTop = '8px';
          b.onclick = function () {
            confirmBox('حذف الحركة ' + esc(p.no) + '؟', function () { C.deletePayment(db, p.id); save(); toast('اتحذفت'); });
          };
          root.querySelector('.sheet-b').appendChild(b);
        }
      }
    });
    return modal;
  }

  /* ============================================================
     6) القيود اليومية
     ============================================================ */
  function renderJournal(main) {
    var db = App.db;
    var list = db.entries.slice().sort(function (a, b) { return (b.date + (b.no || '')).localeCompare(a.date + (a.no || '')); });
    var html = pageTitle('القيود اليومية', list.length + ' قيد', '<button class="btn gold" id="newEntry">+ قيد يدوي</button>');
    html += Excel.bar('journal');
    html += '<div class="card"><div class="card-b tight">' + (list.length ?
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>رقم</th><th>التاريخ</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th></tr></thead><tbody>' +
      list.slice(0, 400).map(function (e) {
        var t = C.entryTotals(e);
        return '<tr data-entry="' + e.id + '"><td>' + esc(e.no || '—') + '</td><td>' + C.fmtDate(e.date) + '</td><td class="wrap">' + esc(e.desc) +
          (e.auto ? ' <span class="pill gray">آلي</span>' : '') + '</td><td class="num">' + money(t.debit) + '</td><td class="num">' + money(t.credit) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش قيود</div>') + '</div></div>';
    main.innerHTML = html;
    onMain(main, function (e) {
      var r = e.target.closest('[data-entry]');
      if (r) openEntry(r.getAttribute('data-entry'));
    });
    $('#newEntry').onclick = function () { openEntry(null); };
  }

  function openEntry(id) {
    var db = App.db;
    var e = id ? db.entries.find(function (x) { return x.id === id; }) : null;
    var accOpts = C.accSort(db).filter(function (a) { return a.leaf !== false; })
      .map(function (a) { return [a.code, a.name, a.code]; });
    var body = '<div class="grid2">' + fld('التاريخ', dateInput('date', e ? e.date : today())) +
      fld('رقم القيد', autoInput('no', e ? e.no : C.peekNo(db, 'entry', 'J')), 'بيتولّد تلقائي بالتسلسل') + '</div>' +
      fld('البيان', input('desc', e ? e.desc : '')) +
      '<div class="field"><label>السطور</label><div class="lines" id="jLines"></div>' +
      '<button class="btn sm" id="addJLine" style="margin-top:8px">+ سطر</button></div>' +
      '<div class="totbox"><div class="row"><span>إجمالي المدين</span><span id="jD">0.00</span></div>' +
      '<div class="row"><span>إجمالي الدائن</span><span id="jC">0.00</span></div>' +
      '<div class="row total"><span>الفرق</span><span id="jDiff">0.00</span></div></div>' +
      '<div class="err" id="jErr"></div>';
    openModal(e ? 'قيد ' + (e.no || '') : 'قيد جديد', body, {
      onSave: function (root) {
        var f = readForm(root);
        var typedAcc = null;
        $$('.jrow', root).forEach(function (row) {
          var el = $('.jAcc', row);
          if (!typedAcc && el && el.getAttribute('data-newtext')) typedAcc = el.getAttribute('data-newtext');
        });
        if (typedAcc) {
          $('#jErr', root).textContent = 'الحساب «' + typedAcc + '» مش موجود في دليل الحسابات — ضيفه من شاشة دليل الحسابات الأول.';
          return false;
        }
        var lines = $$('.jrow', root).map(function (row) {
          return {
            account: $('.jAcc', row).value,
            debit: C.num($('.jDebit', row).value),
            credit: C.num($('.jCredit', row).value),
            note: ''
          };
        }).filter(function (l) { return l.account && (l.debit || l.credit); });
        var obj = { id: e ? e.id : null, no: (f.no || '').trim() || (e ? e.no : C.nextNo(db, 'entry', 'J')), date: f.date, desc: f.desc, lines: lines };
        var err = C.validateEntry(obj);
        if (err) { $('#jErr', root).textContent = err; return false; }
        C.addEntry(db, obj);
        save(); toast('اتحفظ القيد');
      },
      after: function (root) {
        var box = $('#jLines', root);
        function add(line) {
          var row = document.createElement('div');
          row.className = 'line-row jrow';
          row.style.gridTemplateColumns = '1fr 90px 90px 30px';
          row.innerHTML = select('jAcc', [['', '— حساب —']].concat(accOpts), line ? line.account : '') +
            '<input class="jDebit num-in" placeholder="مدين" value="' + (line && line.debit ? money(line.debit) : '') + '">' +
            '<input class="jCredit num-in" placeholder="دائن" value="' + (line && line.credit ? money(line.credit) : '') + '">' +
            '<button class="del" type="button">×</button>';
          box.appendChild(row);
          row.addEventListener('input', recalc);
          $('.del', row).onclick = function () { row.remove(); recalc(); };
          recalc();
        }
        function recalc() {
          var d = 0, c = 0;
          $$('.jrow', box).forEach(function (r) { d += C.num($('.jDebit', r).value); c += C.num($('.jCredit', r).value); });
          $('#jD', root).textContent = money(d);
          $('#jC', root).textContent = money(c);
          $('#jDiff', root).textContent = money(d - c);
        }
        $('#addJLine', root).onclick = function () { add(null); };
        if (e && e.lines) e.lines.forEach(function (l) { add(l); }); else { add(null); add(null); }
        if (e) {
          var b = document.createElement('button');
          b.className = 'btn danger block'; b.textContent = 'حذف القيد'; b.style.marginTop = '8px';
          b.onclick = function () {
            confirmBox('حذف القيد ' + esc(e.desc) + '؟', function () {
              db.entries = db.entries.filter(function (x) { return x.id !== e.id; });
              C.tomb(db, 'entries', e.id);
              save(); toast('اتحذف');
            });
          };
          root.querySelector('.sheet-b').appendChild(b);
        }
      }
    });
  }

  /* ============================================================
     7) دليل الحسابات
     ============================================================ */
  function typeLabel(t) {
    return { asset: 'أصول', liability: 'التزامات', equity: 'حقوق ملكية', revenue: 'إيرادات', expense: 'مصروفات' }[t] || t;
  }
  function renderAccounts(main) {
    var db = App.db;
    var rows = C.accSort(db).map(function (a) {
      var bal = C.accountBalance(db, a.code);
      var hasKids = db.accounts.some(function (x) { return x.parent === a.code; });
      var depth = 0, p = a.parent;
      while (p) { depth++; var pa = C.acc(db, p); p = pa ? pa.parent : null; }
      return '<tr data-acc="' + a.code + '"' + (hasKids ? ' style="background:#fbf9f4;font-weight:700"' : '') + '>' +
        '<td style="padding-right:' + (10 + depth * 14) + 'px">' + esc(a.code) + '</td><td>' + esc(a.name) + '</td>' +
        '<td style="font-size:11.5px;color:var(--muted)">' + typeLabel(a.type) + '</td>' +
        '<td class="num">' + money(Math.abs(bal)) + '</td></tr>';
    }).join('');
    var html = pageTitle('دليل الحسابات', db.accounts.length + ' حساب', '<button class="btn gold" id="newAcc">+ حساب</button>');
    html += Excel.bar('accounts');
    html += '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الكود</th><th>الحساب</th><th>النوع</th><th class="num">الرصيد</th></tr></thead><tbody>' + rows + '</tbody></table></div></div></div>';
    main.innerHTML = html;
    onMain(main, function (e) {
      var r = e.target.closest('[data-acc]');
      if (r) openAccount(r.getAttribute('data-acc'));
    });
    $('#newAcc').onclick = function () { openAccount(null); };
  }
  function openAccount(code) {
    var db = App.db, a = code ? C.acc(db, code) : null;
    var parentOpts = [['', '— بدون —']].concat(C.accSort(db).filter(function (x) { return !a || x.code !== a.code; })
      .map(function (x) { return [x.code, x.name, x.code]; }));
    var body = '<div class="grid2">' + fld('الكود', autoInput('code', a ? a.code : C.nextAccountCode(db, null)), 'بيتولّد تلقائي') +
      fld('النوع', select('type', [['asset', 'أصول'], ['liability', 'التزامات'], ['equity', 'حقوق ملكية'], ['revenue', 'إيرادات'], ['expense', 'مصروفات']], a ? a.type : 'expense')) + '</div>' +
      fld('اسم الحساب', input('name', a ? a.name : '')) +
      fld('الحساب الأب', select('parent', parentOpts, a ? (a.parent || '') : ''));
    openModal(a ? 'تعديل حساب' : 'حساب جديد', body, {
      after: function (root) {
        var pSel = $('select.parent', root), codeInp = $('[name=code]', root);
        if (pSel && codeInp) pSel.addEventListener('change', function () {
          if (codeInp.getAttribute('data-auto')) codeInp.value = C.nextAccountCode(db, pSel.value || null);
        });
      },
      onSave: function (root) {
        var f = readForm(root);
        if (!f.code || !f.name) { toast('اكتب الكود والاسم', true); return false; }
        var dupAcc = C.dupCode(db.accounts, f.code, a ? a.id : null);
        if (dupAcc) { formErr(root, 'كود الحساب ' + f.code + ' مستخدم بالفعل في «' + dupAcc.name + '» — غيّر الكود.', 'كود الحساب مكرر'); return false; }
        var obj = a || { id: C.uid('acc'), updatedAt: 1 };
        obj.code = f.code; obj.name = f.name; obj.type = f.type; obj.parent = f.parent || null;
        obj.leaf = !db.accounts.some(function (x) { return x.parent === obj.code; });
        obj.updatedAt = Date.now();
        if (!a) db.accounts.push(obj);
        save(); toast('اتحفظ الحساب');
      }
    });
  }

  /* ============================================================
     8) فاتورة: عرض / طباعة / حذف
     ============================================================ */
  function viewInvoice(id) {
    var db = App.db;
    var inv = db.invoices.find(function (x) { return x.id === id; });
    if (!inv) return;
    var t = inv.totals || C.invoiceTotals(inv);
    var body = '<div class="card" style="margin:0 0 10px"><div class="card-b">' +
      '<div style="display:flex;justify-content:space-between;margin-bottom:6px"><b>' + esc(inv.no) + '</b><span>' + C.fmtDate(inv.date) + '</span></div>' +
      '<div>' + pill(inv.type) + ' • ' + esc(inv.partyName || partyName(inv.partyId) || '—') + '</div>' +
      '<div style="margin-top:8px;font-size:14px">الإجمالي: <b>' + money(t.total) + ' ' + cur() + '</b></div>' +
      '</div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الكود</th><th>الصنف</th><th class="num">كمية</th><th class="num">سعر</th><th class="num">إجمالي</th></tr></thead><tbody>' +
      inv.items.map(function (l) {
        return '<tr><td>' + esc(itemCode(l.itemId, l)) + '</td><td>' + esc(l.name || itemName(l.itemId)) + '</td><td class="num">' + C.qty(l.qty) + '</td><td class="num">' + money(l.price) + '</td><td class="num">' + money(l.qty * l.price) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn primary" data-print>طباعة / PDF</button>' +
      '<button class="btn" data-edit>تعديل</button>' +
      '<button class="btn danger" data-del>حذف</button></div>';
    openModal('فاتورة ' + inv.no, body, {
      actions: false,
      after: function (root) {
        root.addEventListener('click', function (e) {
          if (e.target.hasAttribute('data-print')) printHTML(invoicePrintHTML(inv));
          if (e.target.hasAttribute('data-edit')) { root.remove(); openInvoice(inv.id); }
          if (e.target.hasAttribute('data-del')) {
            confirmBox('حذف الفاتورة ' + esc(inv.no) + '؟ هيتشال قيدها وحركة المخزون.', function () {
              C.deleteInvoice(db, inv.id); save(); toast('اتحذفت الفاتورة');
            });
          }
        });
      }
    });
  }
  App.viewInvoice = viewInvoice;

  /* ============================================================
     9) التقارير
     ============================================================ */
  var reportType = 'trial';
  var repAcc = '';
  var repParty = '';
  var repWh = '';
  function renderReports(main) {
    var db = App.db;
    var types = [
      ['salesDay', 'المبيعات باليوم'], ['salesMonth', 'المبيعات بالشهر'],
      ['sales', 'المبيعات بالأصناف'], ['salesParty', 'المبيعات بالعميل'],
      ['purch', 'المشتريات (موردين وأصناف)'], ['profit', 'الأرباح والهامش'],
      ['stock', 'المخزون وقيمته'], ['moves', 'حركة الأصناف'], ['low', 'الأصناف تحت الحد الأدنى'],
      ['cash', 'الخزينة والبنك (وارد/صادر/رصيد)'], ['prod', 'تكاليف وأوامر التصنيع'],
      ['recipe', 'تكلفة المنتجات (التركيبات)'], ['vat', 'تقرير ضريبة القيمة المضافة'],
      ['aging', 'أعمار الديون (عملاء وموردين)'],
      ['trial', 'ميزان المراجعة'], ['pl', 'قائمة الدخل (أرباح وخسائر)'], ['bs', 'الميزانية العمومية'],
      ['ledger', 'دفتر الأستاذ'], ['statement', 'كشف حساب عميل/مورد']
    ];
    var partyTypes = ['statement', 'salesParty', 'sales', 'salesDay', 'salesMonth', 'purch', 'aging', 'profit'];
    var whTypes = ['stock', 'moves', 'prod', 'low'];
    var html = pageTitle('التقارير', 'اختر التقرير والفترة — كل تقرير بيتصدّر إكسيل ويتطبع', '');
    html += periodBar();
    html += '<div class="card"><div class="card-b">' +
      '<div class="field"><label>التقرير</label><select id="repType">' +
      types.map(function (t) { return '<option value="' + t[0] + '"' + (reportType === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') +
      '</select></div>' +
      '<div id="repFilters"></div>' +
      '<div class="btn-row"><button class="btn gold" id="repGo">عرض</button><button class="btn" id="repPrint">طباعة</button>' +
      '<button class="btn" data-xl-report="1">⤓ تصدير التقرير Excel</button></div>' +
      '</div></div>' +
      '<div id="repOut"></div>';
    main.innerHTML = html;
    wirePeriod(main, function () { render(); });
    $('#repType').onchange = function () { reportType = this.value; render(); };
    var f = '';
    if (whTypes.indexOf(reportType) >= 0) {
      f += fld('المخزن', select('repWh', nameOpts(C.warehouses(db), 'كل المخازن'), repWh));
    }
    if (partyTypes.indexOf(reportType) >= 0) {
      var plist = db.parties.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
      f += fld('العميل / المورد', select('repParty', [['', 'الكل']].concat(plist.map(function (x) { return [x.id, x.name + (x.type === 'customer' ? ' (عميل)' : ' (مورد)')]; })), repParty));
    }
    if (reportType === 'ledger') {
      f += fld('الحساب', select('repAcc', C.accSort(db).map(function (a) { return [a.code, a.code + ' — ' + a.name]; }), repAcc || C.ACC.CASH));
    }
    $('#repFilters').innerHTML = f;
    var whEl = $('[name=repWh]', main), pEl = $('[name=repParty]', main), acEl = $('[name=repAcc]', main);
    if (whEl) whEl.onchange = function () { repWh = this.value; drawReport(); };
    if (pEl) pEl.onchange = function () { repParty = this.value; drawReport(); };
    if (acEl) acEl.onchange = function () { repAcc = this.value; drawReport(); };
    $('#repGo').onclick = drawReport;
    $('#repPrint').onclick = function () { var r = buildReport(); printHTML(r.print); };
    drawReport();
  }

  function buildReport() {
    var db = App.db, p = period();
    var out = { title: '', html: '', print: '' };
    var s = db.settings;
    if (reportType === 'trial') {
      var tb = C.trialBalance(db, p.from, p.to);
      out.title = 'ميزان المراجعة';
      var body = tb.rows.map(function (r) {
        return '<tr><td>' + esc(r.code) + '</td><td class="wrap">' + esc(r.name) + '</td><td class="num">' + money(r.debit) + '</td><td class="num">' + money(r.credit) + '</td></tr>';
      }).join('');
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الكود</th><th>الحساب</th><th class="num">مدين</th><th class="num">دائن</th></tr></thead><tbody>' + body +
        '</tbody><tfoot><tr><td colspan="2">الإجمالي</td><td class="num">' + money(tb.debit) + '</td><td class="num">' + money(tb.credit) + '</td></tr></tfoot></table></div></div></div>';
      out.print = docHead('ميزان المراجعة', C.periodLabel(p.from, p.to)) +
        '<table><thead><tr><th>الكود</th><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>' + body + '</tbody>' +
        '<tfoot><tr><th colspan="2">الإجمالي</th><th class="num">' + money(tb.debit) + '</th><th class="num">' + money(tb.credit) + '</th></tr></tfoot></table>';
    }
    if (reportType === 'pl') {
      var pl = C.incomeStatement(db, p.from, p.to);
      out.title = 'قائمة الدخل';
      var r1 = pl.revenue.map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td class="num">' + money(x.amount) + '</td></tr>'; }).join('');
      var e1 = pl.expense.map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td class="num">' + money(x.amount) + '</td></tr>'; }).join('');
      var t1 = '<tr class="total-row"><td>إجمالي الإيرادات</td><td class="num">' + money(pl.totalRevenue) + '</td></tr>' +
        '<tr class="total-row"><td>إجمالي المصروفات</td><td class="num">' + money(pl.totalExpense) + '</td></tr>' +
        '<tr class="total-row"><td>' + (pl.profit >= 0 ? 'صافي الربح' : 'صافي الخسارة') + '</td><td class="num" style="color:' + (pl.profit >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(pl.profit) + '</td></tr>';
      out.html = '<div class="card"><div class="card-b"><div class="sec">الإيرادات</div><table class="tbl">' + r1 + '</table>' +
        '<div class="sec">المصروفات</div><table class="tbl">' + e1 + '</table>' +
        '<table class="tbl" style="margin-top:8px">' + t1 + '</table></div></div>';
      out.print = docHead('قائمة الدخل', C.periodLabel(p.from, p.to)) +
        '<h3>الإيرادات</h3><table><tbody>' + r1 + '</tbody></table><h3>المصروفات</h3><table><tbody>' + e1 + '</tbody></table>' +
        '<table style="margin-top:8px"><tbody>' + t1 + '</tbody></table>';
    }
    if (reportType === 'bs') {
      var bs = C.balanceSheet(db, p.to);
      out.title = 'الميزانية العمومية';
      function rowsOf(arr) { return arr.map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td class="num">' + money(x.amount) + '</td></tr>'; }).join(''); }
      var h = '<div class="sec">الأصول</div><table class="tbl">' + rowsOf(bs.assets) + '<tr class="total-row"><td>إجمالي الأصول</td><td class="num">' + money(bs.totalAssets) + '</td></tr></table>' +
        '<div class="sec">الالتزامات</div><table class="tbl">' + rowsOf(bs.liabilities) + '<tr class="total-row"><td>إجمالي الالتزامات</td><td class="num">' + money(bs.totalLiabilities) + '</td></tr></table>' +
        '<div class="sec">حقوق الملكية</div><table class="tbl">' + rowsOf(bs.equity) +
        '<tr><td>أرباح الفترة (حتى ' + C.fmtDate(p.to) + ')</td><td class="num">' + money(bs.profit) + '</td></tr>' +
        '<tr class="total-row"><td>إجمالي حقوق الملكية</td><td class="num">' + money(bs.totalEquity) + '</td></tr></table>' +
        (Math.abs(bs.diff) > 0.01 ? '<div class="err" style="margin-top:8px">فرق في الميزانية: ' + money(bs.diff) + '</div>' : '');
      out.html = '<div class="card"><div class="card-b">' + h + '</div></div>';
      out.print = docHead('الميزانية العمومية', 'كما في ' + C.fmtDate(p.to)) + h;
    }
    if (reportType === 'ledger') {
      var code = repAcc || C.ACC.CASH;
      var rows = C.ledgerRows(db, code, p.from, p.to);
      var open = C.accountBalance(db, code, C.addDays(p.from, -1));
      out.title = 'دفتر الأستاذ — ' + C.accName(db, code);
      var body2 = rows.map(function (r) {
        return '<tr><td>' + C.fmtDate(r.date) + '</td><td>' + esc(r.no || '') + '</td><td class="wrap">' + esc(r.desc) + '</td><td class="num">' + (r.debit ? money(r.debit) : '') + '</td><td class="num">' + (r.credit ? money(r.credit) : '') + '</td><td class="num">' + money(r.balance) + '</td></tr>';
      }).join('');
      var td = rows.reduce(function (a, r) { return a + r.debit; }, 0);
      var tc = rows.reduce(function (a, r) { return a + r.credit; }, 0);
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>التاريخ</th><th>رقم</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">الرصيد</th></tr></thead><tbody>' +
        '<tr><td colspan="5"><b>رصيد افتتاحي</b></td><td class="num"><b>' + money(open) + '</b></td></tr>' + body2 +
        '</tbody><tfoot><tr><td colspan="3">الإجمالي</td><td class="num">' + money(td) + '</td><td class="num">' + money(tc) + '</td><td class="num">' + money(open + td - tc) + '</td></tr></tfoot></table></div></div></div>';
      out.print = docHead('دفتر الأستاذ — ' + C.accName(db, code), C.periodLabel(p.from, p.to)) +
        '<table><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>' +
        '<tr><td colspan="4">رصيد افتتاحي</td><td class="num">' + money(open) + '</td></tr>' + body2 + '</tbody></table>';
    }
    if (reportType === 'statement') {
      if (!repParty) { out.html = '<div class="card"><div class="card-b empty">اختر العميل أو المورد</div></div>'; out.print = ''; return out; }
      var pn = partyName(repParty);
      var rows2 = C.partyStatement(db, repParty, p.from, p.to);
      out.title = 'كشف حساب — ' + pn;
      var b3 = rows2.map(function (r) {
        return '<tr><td>' + C.fmtDate(r.date) + '</td><td class="wrap">' + esc(r.desc) + '</td><td class="num">' + (r.debit ? money(r.debit) : '') + '</td><td class="num">' + (r.credit ? money(r.credit) : '') + '</td><td class="num">' + money(r.balance) + '</td></tr>';
      }).join('');
      var bal = C.partyBalance(db, repParty, p.to);
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>التاريخ</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">الرصيد</th></tr></thead><tbody>' + (b3 || '<tr><td colspan="5" class="empty">مفيش حركات</td></tr>') +
        '</tbody><tfoot><tr><td colspan="4">الرصيد</td><td class="num">' + money(bal) + '</td></tr></tfoot></table></div></div></div>';
      out.print = docHead('كشف حساب — ' + pn, C.periodLabel(p.from, p.to)) +
        '<table><thead><tr><th>التاريخ</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>' + b3 + '</tbody></table>' +
        '<div style="margin-top:8px;font-weight:700">الرصيد: ' + money(bal) + '</div>';
    }
    if (reportType === 'vat') {
      var v = C.vatReport(db, p.from, p.to);
      out.title = 'تقرير ض.ق.م';
      var h2 = '<table class="tbl"><tbody>' +
        '<tr><td>المبيعات (بدون ضريبة)</td><td class="num">' + money(v.salesNet) + '</td></tr>' +
        '<tr><td>ضريبة المبيعات (مستحقة)</td><td class="num">' + money(v.output) + '</td></tr>' +
        '<tr><td>المشتريات (بدون ضريبة)</td><td class="num">' + money(v.purchNet) + '</td></tr>' +
        '<tr><td>ضريبة المشتريات (مدخلات)</td><td class="num">' + money(v.input) + '</td></tr>' +
        '<tr class="total-row"><td>' + (v.due >= 0 ? 'الصافي المستحق للمصلحة' : 'رصيد دائن لصالحك') + '</td><td class="num">' + money(Math.abs(v.due)) + '</td></tr></tbody></table>';
      out.html = '<div class="card"><div class="card-b">' + h2 + '</div></div>';
      out.print = docHead('تقرير ضريبة القيمة المضافة', C.periodLabel(p.from, p.to)) + h2;
    }
    if (reportType === 'sales') {
      var arr = salesRows();
      var body4 = arr.map(function (x) {
        var prof = x.sales - x.cost;
        return '<tr><td class="wrap">' + esc(x.name) + '</td><td class="num">' + C.qty(x.qty) + '</td><td class="num">' + money(x.sales) + '</td><td class="num">' + money(x.cost) + '</td><td class="num">' + money(prof) + '</td><td class="num">' + (x.sales ? money(prof / x.sales * 100) + '%' : '—') + '</td></tr>';
      }).join('');
      var tot = arr.reduce(function (a, x) { return { s: a.s + x.sales, c: a.c + x.cost }; }, { s: 0, c: 0 });
      out.title = 'تحليل المبيعات';
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الصنف</th><th class="num">الكمية</th><th class="num">المبيعات</th><th class="num">التكلفة</th><th class="num">الربح</th><th class="num">هامش</th></tr></thead><tbody>' +
        (body4 || '<tr><td colspan="6" class="empty">مفيش مبيعات في الفترة</td></tr>') +
        '</tbody><tfoot><tr><td colspan="2">الإجمالي</td><td class="num">' + money(tot.s) + '</td><td class="num">' + money(tot.c) + '</td><td class="num">' + money(tot.s - tot.c) + '</td><td></td></tr></tfoot></table></div></div></div>';
      out.print = docHead('تحليل المبيعات', C.periodLabel(p.from, p.to)) +
        '<table><thead><tr><th>الصنف</th><th>الكمية</th><th>المبيعات</th><th>التكلفة</th><th>الربح</th></tr></thead><tbody>' + body4 + '</tbody></table>';
    }
    /* ---------- التقارير الجديدة ---------- */
    function invInRange(inv) {
      if (!C.inPeriod(inv.date, p.from, p.to)) return false;
      if (repParty && inv.partyId !== repParty) return false;
      return true;
    }
    function lineWhOk(l, inv) {
      if (!repWh) return true;
      return (l.wh || inv.wh || C.defaultWhId(db)) === repWh;
    }
    function salesRows() {
      var map = {};
      db.invoices.forEach(function (inv) {
        if (!invInRange(inv)) return;
        if (inv.type !== 'sale' && inv.type !== 'sale_return') return;
        var sign = inv.type === 'sale' ? 1 : -1;
        inv.items.forEach(function (l) {
          if (!lineWhOk(l, inv)) return;
          var k = l.itemId || l.name;
          var m = map[k] || (map[k] = { name: l.name || itemName(l.itemId), qty: 0, sales: 0, cost: 0 });
          m.qty += sign * C.num(l.qty);
          m.sales += sign * C.num(l.qty) * C.num(l.price);
          m.cost += sign * C.num(l.qty) * C.num(l.cost || 0);
        });
      });
      return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.sales - a.sales; });
    }
    if (reportType === 'salesDay' || reportType === 'salesMonth') {
      var byKey = {}, byMonth = reportType === 'salesMonth';
      db.invoices.forEach(function (inv) {
        if (!invInRange(inv)) return;
        if (inv.type !== 'sale' && inv.type !== 'sale_return') return;
        var sign = inv.type === 'sale' ? 1 : -1;
        var t = inv.totals || C.invoiceTotals(inv);
        var k = byMonth ? String(inv.date).slice(0, 7) : inv.date;
        var m = byKey[k] || (byKey[k] = { net: 0, vat: 0, total: 0, cost: 0, n: 0 });
        m.net += sign * t.subtotal; m.vat += sign * t.vat; m.total += sign * t.total; m.n += sign;
        inv.items.forEach(function (l) { m.cost += sign * C.num(l.qty) * C.num(l.cost || 0); });
      });
      var keys = Object.keys(byKey).sort();
      var rw = keys.map(function (k) {
        var m = byKey[k], prof = m.net - m.cost;
        var lbl = byMonth ? (function (mm) { var parts = mm.split('-'); return parts[1] + '/' + parts[0]; })(k) : C.fmtDate(k);
        return '<tr><td>' + lbl + '</td><td class="num">' + C.qty(m.n) + '</td><td class="num">' + money(m.net) + '</td><td class="num">' + money(m.vat) + '</td>' +
          '<td class="num"><b>' + money(m.total) + '</b></td><td class="num">' + money(m.cost) + '</td><td class="num" style="color:' + (prof >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(prof) + '</td>' +
          '<td class="num">' + (m.net ? money(prof / m.net * 100) + '%' : '—') + '</td></tr>';
      }).join('');
      var tt = keys.reduce(function (a, k) { var m = byKey[k]; return { net: a.net + m.net, vat: a.vat + m.vat, total: a.total + m.total, cost: a.cost + m.cost, n: a.n + m.n }; }, { net: 0, vat: 0, total: 0, cost: 0, n: 0 });
      out.title = 'المبيعات ' + (byMonth ? 'بالشهر' : 'باليوم');
      var head = '<tr><th>' + (byMonth ? 'الشهر' : 'اليوم') + '</th><th class="num">فواتير</th><th class="num">الصافي</th><th class="num">الضريبة</th><th class="num">الإجمالي</th><th class="num">التكلفة</th><th class="num">الربح</th><th class="num">الهامش</th></tr>';
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead>' + head + '</thead><tbody>' +
        (rw || '<tr><td colspan="8" class="empty">مفيش مبيعات في الفترة</td></tr>') +
        '</tbody><tfoot><tr><td>الإجمالي</td><td class="num">' + C.qty(tt.n) + '</td><td class="num">' + money(tt.net) + '</td><td class="num">' + money(tt.vat) + '</td><td class="num">' + money(tt.total) + '</td><td class="num">' + money(tt.cost) + '</td><td class="num">' + money(tt.net - tt.cost) + '</td><td></td></tr></tfoot></table></div></div></div>';
      out.print = docHead(out.title, C.periodLabel(p.from, p.to) + (repParty ? ' — ' + partyName(repParty) : '')) +
        '<table><thead>' + head + '</thead><tbody>' + rw + '</tbody><tfoot><tr><th>الإجمالي</th><th class="num">' + C.qty(tt.n) + '</th><th class="num">' + money(tt.net) + '</th><th class="num">' + money(tt.vat) + '</th><th class="num">' + money(tt.total) + '</th><th class="num">' + money(tt.cost) + '</th><th class="num">' + money(tt.net - tt.cost) + '</th><th></th></tr></tfoot></table>';
    }
    if (reportType === 'salesParty') {
      var mp = {};
      db.invoices.forEach(function (inv) {
        if (!invInRange(inv)) return;
        if (inv.type !== 'sale' && inv.type !== 'sale_return') return;
        var sign = inv.type === 'sale' ? 1 : -1;
        var t = inv.totals || C.invoiceTotals(inv);
        var k = inv.partyId || inv.partyName || '—';
        var m = mp[k] || (mp[k] = { name: inv.partyName || partyName(inv.partyId) || '—', net: 0, total: 0, cost: 0, n: 0 });
        m.net += sign * t.subtotal; m.total += sign * t.total; m.n += sign;
        inv.items.forEach(function (l) { m.cost += sign * C.num(l.qty) * C.num(l.cost || 0); });
      });
      var arrP = Object.keys(mp).map(function (k) { return mp[k]; }).sort(function (a, b) { return b.total - a.total; });
      var rwp = arrP.map(function (x) {
        var prof = x.net - x.cost;
        return '<tr><td class="wrap">' + esc(x.name) + '</td><td class="num">' + C.qty(x.n) + '</td><td class="num">' + money(x.net) + '</td>' +
          '<td class="num"><b>' + money(x.total) + '</b></td><td class="num">' + money(prof) + '</td><td class="num">' + (x.net ? money(prof / x.net * 100) + '%' : '—') + '</td></tr>';
      }).join('');
      var tp = arrP.reduce(function (a, x) { return { net: a.net + x.net, total: a.total + x.total, cost: a.cost + x.cost, n: a.n + x.n }; }, { net: 0, total: 0, cost: 0, n: 0 });
      out.title = 'المبيعات بالعميل';
      var headp = '<tr><th>العميل</th><th class="num">فواتير</th><th class="num">الصافي</th><th class="num">الإجمالي</th><th class="num">الربح</th><th class="num">الهامش</th></tr>';
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead>' + headp + '</thead><tbody>' +
        (rwp || '<tr><td colspan="6" class="empty">مفيش مبيعات في الفترة</td></tr>') +
        '</tbody><tfoot><tr><td>الإجمالي</td><td class="num">' + C.qty(tp.n) + '</td><td class="num">' + money(tp.net) + '</td><td class="num">' + money(tp.total) + '</td><td class="num">' + money(tp.net - tp.cost) + '</td><td></td></tr></tfoot></table></div></div></div>';
      out.print = docHead('المبيعات بالعميل', C.periodLabel(p.from, p.to)) +
        '<table><thead>' + headp + '</thead><tbody>' + rwp + '</tbody><tfoot><tr><th>الإجمالي</th><th class="num">' + C.qty(tp.n) + '</th><th class="num">' + money(tp.net) + '</th><th class="num">' + money(tp.total) + '</th><th class="num">' + money(tp.net - tp.cost) + '</th><th></th></tr></tfoot></table>';
    }
    if (reportType === 'purch') {
      var msup = {}, mitem = {};
      db.invoices.forEach(function (inv) {
        if (!invInRange(inv)) return;
        if (inv.type !== 'purchase' && inv.type !== 'purchase_return') return;
        var sign = inv.type === 'purchase' ? 1 : -1;
        var t = inv.totals || C.invoiceTotals(inv);
        var k = inv.partyId || inv.partyName || '—';
        var m = msup[k] || (msup[k] = { name: inv.partyName || partyName(inv.partyId) || '—', net: 0, vat: 0, total: 0, n: 0 });
        m.net += sign * t.subtotal; m.vat += sign * t.vat; m.total += sign * t.total; m.n += sign;
        inv.items.forEach(function (l) {
          if (!lineWhOk(l, inv)) return;
          var kk = l.itemId || l.name;
          var mi = mitem[kk] || (mitem[kk] = { name: l.name || itemName(l.itemId), qty: 0, total: 0 });
          mi.qty += sign * C.num(l.qty);
          mi.total += sign * C.num(l.qty) * C.num(l.price);
        });
      });
      var arrS = Object.keys(msup).map(function (k) { return msup[k]; }).sort(function (a, b) { return b.total - a.total; });
      var arrI = Object.keys(mitem).map(function (k) { return mitem[k]; }).sort(function (a, b) { return b.total - a.total; });
      var rws = arrS.map(function (x) {
        return '<tr><td class="wrap">' + esc(x.name) + '</td><td class="num">' + C.qty(x.n) + '</td><td class="num">' + money(x.net) + '</td><td class="num">' + money(x.vat) + '</td><td class="num"><b>' + money(x.total) + '</b></td></tr>';
      }).join('');
      var rwi = arrI.map(function (x) {
        return '<tr><td class="wrap">' + esc(x.name) + '</td><td class="num">' + C.qty(x.qty) + '</td><td class="num"><b>' + money(x.total) + '</b></td></tr>';
      }).join('');
      var ts = arrS.reduce(function (a, x) { return { net: a.net + x.net, vat: a.vat + x.vat, total: a.total + x.total }; }, { net: 0, vat: 0, total: 0 });
      out.title = 'المشتريات';
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>المورد</th><th class="num">فواتير</th><th class="num">الصافي</th><th class="num">الضريبة</th><th class="num">الإجمالي</th></tr></thead><tbody>' +
        (rws || '<tr><td colspan="5" class="empty">مفيش مشتريات في الفترة</td></tr>') +
        '</tbody><tfoot><tr><td>الإجمالي</td><td></td><td class="num">' + money(ts.net) + '</td><td class="num">' + money(ts.vat) + '</td><td class="num">' + money(ts.total) + '</td></tr></tfoot></table></div></div></div>' +
        '<div class="card"><div class="card-h"><h2>المشتريات بالأصناف</h2></div><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الصنف</th><th class="num">الكمية</th><th class="num">القيمة</th></tr></thead><tbody>' +
        (rwi || '<tr><td colspan="3" class="empty">—</td></tr>') + '</tbody></table></div></div></div>';
      out.print = docHead('المشتريات', C.periodLabel(p.from, p.to)) +
        '<table><thead><tr><th>المورد</th><th>فواتير</th><th>الصافي</th><th>الضريبة</th><th>الإجمالي</th></tr></thead><tbody>' + rws + '</tbody>' +
        '<tfoot><tr><th colspan="2">الإجمالي</th><th class="num">' + money(ts.net) + '</th><th class="num">' + money(ts.vat) + '</th><th class="num">' + money(ts.total) + '</th></tr></tfoot></table>' +
        '<h3 style="margin-top:12px">المشتريات بالأصناف</h3><table><thead><tr><th>الصنف</th><th>الكمية</th><th>القيمة</th></tr></thead><tbody>' + rwi + '</tbody></table>';
    }
    if (reportType === 'profit') {
      var rowsQ = salesRows();
      var tq = rowsQ.reduce(function (a, x) { return { sales: a.sales + x.sales, cost: a.cost + x.cost }; }, { sales: 0, cost: 0 });
      var pl2 = C.incomeStatement(db, p.from, p.to);
      var gross = tq.sales - tq.cost;
      var rwq = rowsQ.map(function (x) {
        var prof = x.sales - x.cost;
        return '<tr><td class="wrap">' + esc(x.name) + '</td><td class="num">' + C.qty(x.qty) + '</td><td class="num">' + money(x.sales) + '</td><td class="num">' + money(x.cost) + '</td>' +
          '<td class="num" style="color:' + (prof >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(prof) + '</td><td class="num">' + (x.sales ? money(prof / x.sales * 100) + '%' : '—') + '</td></tr>';
      }).join('');
      var summary = '<table class="tbl"><tbody>' +
        '<tr><td>إجمالي المبيعات (بدون ضريبة)</td><td class="num">' + money(tq.sales) + '</td></tr>' +
        '<tr><td>تكلفة البضاعة المباعة</td><td class="num">' + money(tq.cost) + '</td></tr>' +
        '<tr class="total-row"><td>الربح الإجمالي</td><td class="num" style="color:' + (gross >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(gross) + ' — ' + (tq.sales ? money(gross / tq.sales * 100) + '%' : '—') + '</td></tr>' +
        '<tr><td>إجمالي المصروفات (قائمة الدخل، شاملة تكلفة المبيعات)</td><td class="num">' + money(pl2.totalExpense) + '</td></tr>' +
        '<tr class="total-row"><td>' + (pl2.profit >= 0 ? 'صافي الربح بعد كل المصروفات' : 'صافي الخسارة') + '</td><td class="num" style="color:' + (pl2.profit >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(pl2.profit) + ' — ' + (pl2.totalRevenue ? money(pl2.profit / pl2.totalRevenue * 100) + '%' : '—') + '</td></tr>' +
        '</tbody></table>';
      out.title = 'الأرباح والهامش';
      out.html = '<div class="card"><div class="card-b">' + summary + '</div></div>' +
        '<div class="card"><div class="card-h"><h2>الربح لكل صنف</h2></div><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الصنف</th><th class="num">الكمية</th><th class="num">المبيعات</th><th class="num">التكلفة</th><th class="num">الربح</th><th class="num">الهامش</th></tr></thead><tbody>' +
        (rwq || '<tr><td colspan="6" class="empty">مفيش مبيعات في الفترة</td></tr>') + '</tbody></table></div></div></div>';
      out.print = docHead('الأرباح والهامش', C.periodLabel(p.from, p.to)) + summary +
        '<h3 style="margin-top:12px">الربح لكل صنف</h3><table><thead><tr><th>الصنف</th><th>الكمية</th><th>المبيعات</th><th>التكلفة</th><th>الربح</th><th>الهامش</th></tr></thead><tbody>' + rwq + '</tbody></table>';
    }
    if (reportType === 'moves') {
      var whIdM = repWh || null;
      var rowsM = [];
      db.items.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); }).forEach(function (i) {
        var open = 0, inQ = 0, outQ = 0, has = false;
        db.moves.forEach(function (m) {
          if (m.itemId !== i.id) return;
          var w = m.wh || C.defaultWhId(db);
          if (whIdM && w !== whIdM) return;
          var q = C.num(m.qty);
          if (m.date < p.from) open += q;
          else if (m.date <= p.to) { has = true; if (q > 0) inQ += q; else outQ += -q; }
        });
        if (!has && Math.abs(open) < 0.0001) return;
        rowsM.push({ code: i.code || '', name: i.name, unit: C.unitLabel(i.unit), open: open, inQ: inQ, outQ: outQ, close: open + inQ - outQ });
      });
      var rwm = rowsM.map(function (x) {
        return '<tr><td>' + esc(x.code) + '</td><td class="wrap">' + esc(x.name) + '</td><td class="num">' + C.qty(x.open) + '</td>' +
          '<td class="num" style="color:var(--green)">' + C.qty(x.inQ) + '</td><td class="num" style="color:var(--red)">' + C.qty(x.outQ) + '</td>' +
          '<td class="num"><b>' + C.qty(x.close) + '</b> ' + esc(x.unit) + '</td></tr>';
      }).join('');
      out.title = 'حركة الأصناف' + (whIdM ? ' — ' + C.whName(db, whIdM) : '');
      var headm = '<tr><th>الكود</th><th>الصنف</th><th class="num">رصيد أول</th><th class="num">وارد</th><th class="num">صادر</th><th class="num">رصيد آخر</th></tr>';
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead>' + headm + '</thead><tbody>' +
        (rwm || '<tr><td colspan="6" class="empty">مفيش حركة في الفترة</td></tr>') + '</tbody></table></div></div></div>';
      out.print = docHead(out.title, C.periodLabel(p.from, p.to)) + '<table><thead>' + headm + '</thead><tbody>' + rwm + '</tbody></table>';
    }
    if (reportType === 'low') {
      var lows = db.items.filter(function (i) {
        var q = C.stockOf(db, i.id, repWh || null);
        return C.num(i.minQty) > 0 && q <= C.num(i.minQty);
      }).sort(function (a, b) { return (C.stockOf(db, a.id, repWh || null) - C.num(a.minQty)) - (C.stockOf(db, b.id, repWh || null) - C.num(b.minQty)); });
      var rwl = lows.map(function (i) {
        var q = C.stockOf(db, i.id, repWh || null);
        return '<tr><td>' + esc(i.code || '') + '</td><td class="wrap">' + esc(i.name) + '</td><td class="num">' + C.qty(q) + ' ' + esc(C.unitLabel(i.unit)) + '</td>' +
          '<td class="num">' + C.qty(i.minQty) + '</td><td class="num" style="color:var(--red)">' + C.qty(Math.max(C.num(i.minQty) - q, 0)) + '</td></tr>';
      }).join('');
      out.title = 'أصناف تحت الحد الأدنى';
      var headl = '<tr><th>الكود</th><th>الصنف</th><th class="num">المخزون</th><th class="num">الحد الأدنى</th><th class="num">الناقص</th></tr>';
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead>' + headl + '</thead><tbody>' +
        (rwl || '<tr><td colspan="5" class="empty">كل الأصناف فوق الحد الأدنى</td></tr>') + '</tbody></table></div></div></div>';
      out.print = docHead('أصناف تحت الحد الأدنى', 'كما في ' + C.fmtDate(today())) + '<table><thead>' + headl + '</thead><tbody>' + rwl + '</tbody></table>';
    }
    if (reportType === 'cash') {
      var rowsC = (db.cash || []).map(function (c) {
        var op = C.accountBalance(db, c.account, C.addDays(p.from, -1));
        var lr = C.ledgerRows(db, c.account, p.from, p.to);
        var din = lr.reduce(function (a, r) { return a + C.num(r.debit); }, 0);
        var dout = lr.reduce(function (a, r) { return a + C.num(r.credit); }, 0);
        return { name: c.name, acc: c.account, open: op, inQ: din, outQ: dout, close: op + din - dout, rows: lr };
      });
      var rwc = rowsC.map(function (x) {
        return '<tr><td class="wrap">' + esc(x.name) + '</td><td class="num">' + money(x.open) + '</td><td class="num" style="color:var(--green)">' + money(x.inQ) + '</td>' +
          '<td class="num" style="color:var(--red)">' + money(x.outQ) + '</td><td class="num"><b>' + money(x.close) + '</b></td></tr>';
      }).join('');
      var allRows = [];
      rowsC.forEach(function (x) { x.rows.forEach(function (r) { allRows.push({ date: r.date, acc: x.name, desc: r.desc, debit: r.debit, credit: r.credit, bal: r.balance }); }); });
      allRows.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      var rwcm = allRows.map(function (r) {
        return '<tr><td>' + C.fmtDate(r.date) + '</td><td class="wrap">' + esc(r.acc) + '</td><td class="wrap">' + esc(r.desc) + '</td>' +
          '<td class="num">' + (r.debit ? money(r.debit) : '') + '</td><td class="num">' + (r.credit ? money(r.credit) : '') + '</td><td class="num">' + money(r.bal) + '</td></tr>';
      }).join('');
      out.title = 'الخزينة والبنك';
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الخزينة</th><th class="num">رصيد أول</th><th class="num">وارد</th><th class="num">صادر</th><th class="num">رصيد آخر</th></tr></thead><tbody>' +
        (rwc || '<tr><td colspan="5" class="empty">مفيش خزائن</td></tr>') + '</tbody></table></div></div></div>' +
        '<div class="card"><div class="card-h"><h2>حركة الفترة</h2></div><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>التاريخ</th><th>الخزينة</th><th>البيان</th><th class="num">وارد</th><th class="num">صادر</th><th class="num">الرصيد</th></tr></thead><tbody>' +
        (rwcm || '<tr><td colspan="6" class="empty">مفيش حركة في الفترة</td></tr>') + '</tbody></table></div></div></div>';
      out.print = docHead('الخزينة والبنك', C.periodLabel(p.from, p.to)) +
        '<table><thead><tr><th>الخزينة</th><th>رصيد أول</th><th>وارد</th><th>صادر</th><th>رصيد آخر</th></tr></thead><tbody>' + rwc + '</tbody></table>' +
        '<h3 style="margin-top:12px">حركة الفترة</h3><table><thead><tr><th>التاريخ</th><th>الخزينة</th><th>البيان</th><th>وارد</th><th>صادر</th><th>الرصيد</th></tr></thead><tbody>' + rwcm + '</tbody></table>';
    }
    if (reportType === 'prod') {
      var prs = (db.productions || []).filter(function (x) {
        if (!C.inPeriod(x.date, p.from, p.to)) return false;
        if (repWh && (x.wh || '') !== repWh) return false;
        return true;
      }).sort(function (a, b) { return (b.date + b.no).localeCompare(a.date + a.no); });
      var rwp2 = prs.map(function (x) {
        var r = C.recipeById(db, x.recipeId) || {};
        var prd = C.itemById(db, r.productId) || {};
        return '<tr><td>' + esc(x.no) + '</td><td>' + C.fmtDate(x.date) + '</td><td class="wrap">' + esc(r.name || '') + '</td>' +
          '<td class="num">' + C.qty(x.qty) + ' ' + esc(C.unitLabel(prd.unit)) + '</td><td class="num">' + money(x.unitCost) + '</td>' +
          '<td class="num"><b>' + money(x.totalCost) + '</b></td><td>' + (x.status === 'wip' ? 'تحت التشغيل' : 'تم') + '</td></tr>';
      }).join('');
      var tp2 = prs.reduce(function (a, x) { return { qty: a.qty + C.num(x.qty), cost: a.cost + C.num(x.totalCost) }; }, { qty: 0, cost: 0 });
      out.title = 'تكاليف وأوامر التصنيع';
      var headpr = '<tr><th>رقم</th><th>التاريخ</th><th>التركيبة</th><th class="num">الكمية</th><th class="num">تكلفة الوحدة</th><th class="num">إجمالي التكلفة</th><th>الحالة</th></tr>';
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead>' + headpr + '</thead><tbody>' +
        (rwp2 || '<tr><td colspan="7" class="empty">مفيش أوامر تصنيع في الفترة</td></tr>') +
        '</tbody><tfoot><tr><td colspan="3">الإجمالي</td><td class="num">' + C.qty(tp2.qty) + '</td><td></td><td class="num">' + money(tp2.cost) + '</td><td></td></tr></tfoot></table></div></div></div>';
      out.print = docHead('تكاليف وأوامر التصنيع', C.periodLabel(p.from, p.to)) +
        '<table><thead>' + headpr + '</thead><tbody>' + rwp2 + '</tbody><tfoot><tr><th colspan="3">الإجمالي</th><th class="num">' + C.qty(tp2.qty) + '</th><th></th><th class="num">' + money(tp2.cost) + '</th><th></th></tr></tfoot></table>';
    }
    if (reportType === 'aging') {
      var todayIso = C.todayISO();
      function ageOf(d) {
        var days = Math.round((new Date(todayIso) - new Date(d)) / 86400000);
        if (days <= 30) return 0; if (days <= 60) return 1; if (days <= 90) return 2; return 3;
      }
      var mAg = {};
      db.parties.forEach(function (pt) {
        if (repParty && pt.id !== repParty) return;
        var bal = C.partyBalance(db, pt.id, p.to);
        if (Math.abs(bal) < 0.01) return;
        mAg[pt.id] = { name: pt.name, type: pt.type, b: [0, 0, 0, 0], bal: bal };
      });
      db.invoices.forEach(function (inv) {
        if (inv.type !== 'sale' && inv.type !== 'purchase') return;
        if (inv.date > p.to) return;
        var rec = mAg[inv.partyId];
        if (!rec) return;
        var t = inv.totals || C.invoiceTotals(inv);
        rec.b[ageOf(inv.date)] += C.num(t.total);
      });
      var arrAg = Object.keys(mAg).map(function (k) { return mAg[k]; }).sort(function (a, b) { return Math.abs(b.bal) - Math.abs(a.bal); });
      var rwa = arrAg.map(function (x) {
        return '<tr><td class="wrap">' + esc(x.name) + '</td><td>' + (x.type === 'customer' ? 'عميل' : 'مورد') + '</td>' +
          '<td class="num">' + money(x.b[0]) + '</td><td class="num">' + money(x.b[1]) + '</td><td class="num">' + money(x.b[2]) + '</td><td class="num">' + money(x.b[3]) + '</td>' +
          '<td class="num"><b>' + money(Math.abs(x.bal)) + '</b> ' + (x.bal > 0 ? 'مدين' : 'دائن') + '</td></tr>';
      }).join('');
      out.title = 'أعمار الديون';
      var heada = '<tr><th>الطرف</th><th>النوع</th><th class="num">0–30 يوم</th><th class="num">31–60</th><th class="num">61–90</th><th class="num">أكثر من 90</th><th class="num">الرصيد</th></tr>';
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead>' + heada + '</thead><tbody>' +
        (rwa || '<tr><td colspan="7" class="empty">مفيش أرصدة مفتوحة</td></tr>') + '</tbody></table></div></div></div>' +
        '<div class="hint" style="margin:0 2px">الأعمدة الأولى توزيع إجمالي فواتير الطرف حسب عمر الفاتورة، والعمود الأخير هو رصيده الفعلي بعد الدفعات.</div>';
      out.print = docHead('أعمار الديون', 'كما في ' + C.fmtDate(p.to)) + '<table><thead>' + heada + '</thead><tbody>' + rwa + '</tbody></table>';
    }
    if (reportType === 'recipe') {
      var recs = (db.recipes || []);
      out.title = 'تكلفة المنتجات (التركيبات)';
      var rbd = recs.map(function (r) {
        var bd = C.recipeBreakdown(db, r);
        var mg = C.recipeMargin(db, r);
        var pname = (C.itemById(db, r.productId) || {}).name || r.name;
        var comps = bd.rows.map(function (x) { var it = C.itemById(db, x.itemId) || {}; return esc(x.name) + ' ' + C.qtyLabel(it, x.qty); }).join(' + ');
        return { pname: pname, conc: C.num(r.concPct), size: C.num(r.sizeMl), comps: comps, bd: bd, mg: mg };
      });
      var rowsM = rbd.map(function (x) {
        return '<tr><td class="wrap">' + esc(x.pname) + (x.conc ? ' <span class="pill gray">' + C.qty(x.conc) + '%</span>' : '') +
          '<div style="font-size:11px;color:var(--muted)">زيت ' + money(x.bd.oilCost) + ' • كحول ' + money(x.bd.alcoholCost) +
          ' • باقي ' + money(x.bd.otherCost) + (x.size ? ' • ' + C.qty(x.size) + ' مل' : '') + '</div></td>' +
          '<td class="num">' + money(x.bd.unitCost) + '</td><td class="num">' + money(x.mg.price) + '</td>' +
          '<td class="num" style="color:' + (x.mg.margin >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(x.mg.margin) + '%</td></tr>';
      }).join('');
      var rowsP = rbd.map(function (x) {
        return '<tr><td>' + esc(x.pname) + (x.conc ? ' — ' + C.qty(x.conc) + '%' : '') +
          '<div style="font-size:10px;color:#555">' + x.comps + '</div></td>' +
          '<td class="num">' + money(x.bd.oilCost) + '</td><td class="num">' + money(x.bd.alcoholCost) + '</td>' +
          '<td class="num">' + money(x.bd.unitCost) + '</td><td class="num">' + money(x.mg.price) + '</td>' +
          '<td class="num">' + money(x.mg.profit) + '</td><td class="num">' + money(x.mg.margin) + '%</td></tr>';
      }).join('');
      out.html = '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl">' +
        '<thead><tr><th>المنتج</th><th class="num">تكلفة الوحدة</th><th class="num">سعر البيع</th><th class="num">الهامش</th></tr></thead><tbody>' +
        (rowsM || '<tr><td colspan="4" class="empty">مفيش تركيبات — اعمل تركيبة من شاشة التصنيع</td></tr>') + '</tbody></table></div></div></div>' +
        '<div class="hint" style="margin:0 2px">التفصيل الكامل (تكلفة الزيت والكحول منفصلين) في الطباعة.</div>';
      out.print = docHead('تكلفة المنتجات (التركيبات)', 'كما في ' + C.fmtDate(today())) +
        '<table><thead><tr><th>المنتج والنسبة والمكونات</th><th>تكلفة الزيت</th><th>تكلفة الكحول</th><th>تكلفة الوحدة</th><th>سعر البيع</th><th>الربح</th><th>الهامش</th></tr></thead><tbody>' + rowsP + '</tbody></table>';
    }
    if (reportType === 'stock') {
      var whId = repWh || null;
      var items = db.items.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
      var b5 = items.map(function (i) {
        var q = C.stockOf(db, i.id, whId);
        if (whId && !q) return '';
        return '<tr><td>' + esc(i.code || '') + '</td><td class="wrap">' + esc(i.name) + '</td><td>' + esc(C.whName(db, i.wh)) + '</td><td class="num">' + C.qty(q) + ' ' + esc(C.unitLabel(i.unit)) + '</td><td class="num">' + money(i.cost) + '</td><td class="num">' + money(q * C.num(i.cost)) + '</td></tr>';
      }).join('');
      var totalV = whId ? C.stockValue(db, whId) : C.stockValue(db);
      out.title = 'جرد المخزون' + (whId ? ' — ' + C.whName(db, whId) : '');
      var sum = C.warehouses(db).map(function (w) {
        return '<tr><td class="wrap">' + esc(w.name) + '</td><td class="num">' + money(C.whValue(db, w.id)) + '</td></tr>';
      }).join('');
      out.html = '<div class="card"><div class="card-b"><div class="sec">قيمة المخزون لكل مخزن</div><table class="tbl"><tbody>' + sum +
        '<tr class="total-row"><td>الإجمالي</td><td class="num">' + money(C.stockValue(db)) + '</td></tr></tbody></table></div></div>' +
        '<div class="card"><div class="card-b tight"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الكود</th><th>الصنف</th><th>المخزن</th><th class="num">الكمية</th><th class="num">التكلفة</th><th class="num">القيمة</th></tr></thead><tbody>' + b5 +
        '</tbody><tfoot><tr><td colspan="5">إجمالي قيمة المخزون</td><td class="num">' + money(totalV) + '</td></tr></tfoot></table></div></div></div>';
      out.print = docHead('جرد المخزون' + (whId ? ' — ' + C.whName(db, whId) : ''), 'كما في ' + C.fmtDate(today())) +
        '<table><thead><tr><th>الكود</th><th>الصنف</th><th>المخزن</th><th>الكمية</th><th>التكلفة</th><th>القيمة</th></tr></thead><tbody>' + b5 +
        '</tbody><tfoot><tr><th colspan="5">الإجمالي</th><th class="num">' + money(totalV) + '</th></tr></tfoot></table>' +
        '<table style="margin-top:10px"><thead><tr><th>المخزن</th><th>القيمة</th></tr></thead><tbody>' + sum + '</tbody></table>';
    }
    return out;
  }
  function drawReport() {
    var r = buildReport();
    var out = $('#repOut');
    if (out) out.innerHTML = '<div class="page-title"><h1 style="font-size:16px">' + esc(r.title) + '</h1></div>' + r.html;
  }

  /* ============================================================
     10) الإعدادات
     ============================================================ */
  function renderSettings(main) {
    var db = App.db, s = db.settings, sy = s.sync || {};
    var html = pageTitle('الإعدادات', 'مزاج محاسبة — الإصدار ' + C.VERSION, '');
    html += '<div class="card"><div class="card-h"><h2>إصدار التطبيق</h2></div><div class="card-b">' +
      '<div class="hint" style="margin-bottom:6px">النسخة اللي شغالة دلوقتي: <b id="verNow">' + esc(C.VERSION) + '</b>' +
      (cacheName() ? ' • الكاش: <b>' + esc(cacheName()) + '</b>' : '') + '</div>' +
      '<div class="btn-row"><button class="btn gold" id="appUpdate">تحديث التطبيق</button>' +
      '<button class="btn" id="appCheck">اتأكد من وجود تحديث</button></div>' +
      '<div class="hint" style="margin-top:6px">لو الأرقام دي مختلفة عن آخر نسخة بعتهالك، اضغط «تحديث التطبيق» — بينزّل النسخة الجديدة من غير ما يمسح بياناتك.</div>' +
      '</div></div>';
    html += '<div class="card"><div class="card-h"><h2>بيانات الشركة</h2></div><div class="card-b">' +
      '<div class="grid2">' + fld('اسم الشركة', input('company', s.company)) + fld('التليفون', input('phone', s.phone)) + '</div>' +
      fld('العنوان', input('address', s.address)) +
      '<div class="grid3">' + fld('السجل الضريبي', input('taxNo', s.taxNo)) + fld('العملة', input('currency', s.currency)) +
      fld('نسبة ض.ق.م %', input('vatRate', s.vatRate, { num: true })) + '</div>' +
      fld('كثافة الزيت (جم/مل)', input('oilDensity', s.oilDensity || 1, { num: true }),
        'افتراضي 1 يعني 1 مل = 1 جم. لو الزيت أخف أو أتقل من الماء، حط الرقم الصح.') +
      '<button class="btn primary" id="saveCo">حفظ بيانات الشركة</button></div></div>';

    html += '<div class="card"><div class="card-h"><h2>المزامنة بين الموبايل واللاب</h2></div><div class="card-b">' +
      '<div class="hint" style="margin-bottom:8px">البيانات بتتخزن على الريبو الخاص <b>' + esc(sy.owner + '/' + sy.repo) + '</b> على GitHub — مجاني بالكامل. لازم توكن GitHub بصلاحية repo.</div>' +
      '<div class="grid2">' + fld('المستخدم', input('owner', sy.owner)) + fld('اسم الريبو', input('repo', sy.repo)) + '</div>' +
      '<div class="grid2">' + fld('الفرع', input('branch', sy.branch || 'main')) + fld('التوكن', '<input name="token" type="password" value="' + esc(sy.token || '') + '" placeholder="ghp_...">') + '</div>' +
      '<div class="btn-row"><button class="btn primary" id="saveSync">حفظ</button>' +
      '<button class="btn" id="testSync">اختبار الاتصال</button>' +
      '<button class="btn gold" id="nowSync">مزامنة الآن</button></div>' +
      '<div id="syncMsg" class="hint" style="margin-top:8px">' + esc(window.Sync ? window.Sync.state.msg : '') + '</div>' +
      '</div></div>';

    html += '<div class="card"><div class="card-h"><h2>نسخة احتياطية</h2></div><div class="card-b">' +
      '<div class="btn-row"><button class="btn" id="bkDown">تنزيل نسخة كاملة (JSON)</button>' +
      '<button class="btn" id="bkUp">استرجاع من نسخة</button></div>' +
      '<div class="hint" style="margin-top:6px">خد نسخة كل فترة — لو الموبايل ضاع، النسخة دي ترجعلك كل حاجة.</div></div></div>';

    var xlTables = [['items', 'الأصناف'], ['parties', 'العملاء والموردين'], ['accounts', 'دليل الحسابات'],
      ['inv_sale', 'فواتير البيع'], ['inv_purchase', 'فواتير الشراء'],
      ['inv_sale_return', 'مرتجع البيع'], ['inv_purchase_return', 'مرتجع الشراء'],
      ['invoices', 'كل الفواتير مع بعض'], ['journal', 'القيود'], ['payments', 'حركات الخزينة'],
      ['recipes', 'التركيبات'], ['productions', 'أوامر التصنيع'], ['warehouses', 'المخازن']];
    html += '<div class="card"><div class="card-h"><h2>Excel: تصدير / نموذج / استيراد</h2></div><div class="card-b">' +
      '<div class="hint" style="margin-bottom:8px">كل شاشة فيها نفس الأزرار فوق الجدول. النموذج ملف جاهز بأسماء الأعمدة وصف مثال — املا الأعمدة وارجع استورده.</div>' +
      xlTables.map(function (t) {
        return '<div class="set-row"><div class="grow"><div class="lbl">' + t[1] + '</div></div>' +
          '<button class="btn sm" data-xl="export:' + t[0] + '">تصدير</button>' +
          '<button class="btn sm" data-xl="template:' + t[0] + '">نموذج</button>' +
          '<button class="btn sm" data-xl="import:' + t[0] + '">استيراد</button></div>';
      }).join('') + '</div></div>';

    html += '<div class="card"><div class="card-h"><h2>بيانات تجريبية</h2></div><div class="card-b">' +
      '<div class="hint" style="margin-bottom:8px">بتضيف شوية أصناف وفواتير للتجربة عشان تشوف البرنامج شغال. الأفضل تجربها في الأول وبعدها امسحها.</div>' +
      '<div class="btn-row"><button class="btn" id="demo">إضافة بيانات تجريبية</button>' +
      '<button class="btn danger" id="wipe">مسح كل البيانات</button></div></div></div>';

    main.innerHTML = html;
    var upBtn = $('#appUpdate'); if (upBtn) upBtn.onclick = function () { if (!confirm('هيتم تنزيل آخر نسخة من التطبيق. بياناتك محفوظة على الجهاز. نكمل؟')) return; hardUpdate(); };
    var chkBtn = $('#appCheck'); if (chkBtn) chkBtn.onclick = function () { checkUpdate(true); };
    $('#saveCo').onclick = function () {
      var f = readForm(main);
      s.company = f.company; s.phone = f.phone; s.address = f.address;
      s.taxNo = f.taxNo; s.currency = f.currency || 'ج.م'; s.vatRate = C.num(f.vatRate);
      s.oilDensity = C.num(f.oilDensity) > 0 ? C.num(f.oilDensity) : 1;
      save(); toast('اتحفظت بيانات الشركة');
    };
    $('#saveSync').onclick = function () {
      var f = readForm(main);
      s.sync = { owner: f.owner, repo: f.repo, branch: f.branch || 'main', token: f.token };
      save(true); toast('اتحفظت إعدادات المزامنة');
    };
    $('#testSync').onclick = function () {
      var f = readForm(main);
      $('#syncMsg').textContent = 'جاري الاختبار…';
      window.Sync.test({ owner: f.owner, repo: f.repo, branch: f.branch, token: f.token }).then(function (r) {
        $('#syncMsg').textContent = (r.ok ? '✓ ' : '✗ ') + r.msg;
      });
    };
    $('#nowSync').onclick = function () {
      if (!window.Sync.enabled()) { toast('احفظ التوكن الأول', true); return; }
      $('#syncMsg').textContent = 'جاري المزامنة…';
      window.Sync.sync(db).then(function (r) {
        $('#syncMsg').textContent = r.error ? 'خطأ: ' + r.error
          : 'تمت المزامنة ✓ — نزل ' + (r.added || 0) + ' جديد و' + (r.updated || 0) + ' تحديث، وطلع ' + (r.records || 0) + ' سجل • آخر مزامنة ' + new Date().toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
        render();
      });
    };
    $('#bkDown').onclick = function () {
      download('mazag-accounting-backup-' + today() + '.json', JSON.stringify(db, null, 1), 'application/json');
    };
    $('#bkUp').onclick = function () {
      pickFile('.json', function (text) {
        try {
          var obj = JSON.parse(text);
          if (!obj || !Array.isArray(obj.accounts)) throw new Error('الملف مش نسخة صحيحة');
          confirmBox('الاسترجاع هيمسح البيانات الحالية ويحط بيانات النسخة. متأكد؟', function () {
            App.db = normalize(obj); save(); toast('اترجعت النسخة');
          });
        } catch (e) { toast('الملف مش صالح: ' + e.message, true); }
      });
    };
    $$('[data-exp]', main).forEach(function (b) {
      b.onclick = function () { exportCSV(b.getAttribute('data-exp')); };
    });
    $$('[data-imp]', main).forEach(function (b) {
      b.onclick = function () { importCSV(b.getAttribute('data-imp')); };
    });
    $('#demo').onclick = function () { confirmBox('إضافة بيانات تجريبية؟', function () { seedDemo(); }); };
    $('#wipe').onclick = function () {
      confirmBox('مسح كل البيانات نهائيًا (مش هينفع ترجع)؟ خد نسخة الأول.', function () {
        App.db = normalize(C.emptyDb()); save(); toast('اتمسح كله');
      });
    };
  }

  /* ---------- تصدير / استيراد CSV ---------- */
  function exportCSV(kind) {
    var db = App.db, rows = [];
    if (kind === 'items') {
      rows.push(['الكود', 'الاسم', 'النوع', 'الوحدة', 'المخزون', 'التكلفة', 'سعر البيع', 'الحد الأدنى']);
      db.items.forEach(function (i) { rows.push([i.code, i.name, i.cat, i.unit, C.stockOf(db, i.id), i.cost, i.salePrice, i.minQty]); });
    }
    if (kind === 'parties') {
      rows.push(['الاسم', 'النوع', 'التليفون', 'العنوان', 'الرصيد', 'ملاحظات']);
      db.parties.forEach(function (p) { rows.push([p.name, p.type, p.phone, p.address, C.partyBalance(db, p.id), p.notes]); });
    }
    if (kind === 'invoices') {
      rows.push(['الرقم', 'النوع', 'التاريخ', 'الطرف', 'الصافي', 'الضريبة', 'الإجمالي']);
      db.invoices.forEach(function (i) {
        var t = i.totals || C.invoiceTotals(i);
        rows.push([i.no, C.INV_TYPES[i.type].label, C.fmtDate(i.date), i.partyName || partyName(i.partyId), t.subtotal, t.vat, t.total]);
      });
    }
    if (kind === 'entries') {
      rows.push(['رقم', 'التاريخ', 'البيان', 'الحساب', 'مدين', 'دائن']);
      db.entries.forEach(function (e) {
        e.lines.forEach(function (l) { rows.push([e.no || '', C.fmtDate(e.date), e.desc, l.account + ' ' + C.accName(db, l.account), l.debit, l.credit]); });
      });
    }
    if (kind === 'payments') {
      rows.push(['الرقم', 'التاريخ', 'النوع', 'الطرف', 'المبلغ', 'البيان']);
      db.payments.forEach(function (p) { rows.push([p.no, C.fmtDate(p.date), C.PAY_LABEL[p.type], p.partyName || partyName(p.partyId), p.amount, p.note]); });
    }
    if (kind === 'accounts') {
      rows.push(['الكود', 'الاسم', 'النوع', 'الحساب الأب', 'الرصيد']);
      C.accSort(db).forEach(function (a) { rows.push([a.code, a.name, a.type, a.parent || '', C.accountBalance(db, a.code)]); });
    }
    csvDownload('mazag-' + kind + '-' + today() + '.csv', rows);
    toast('اتنزّل الملف');
  }
  function importCSV(kind) {
    pickFile('.csv,text/csv', function (text) {
      var rows = C.parseCSV(text);
      if (rows.length < 2) { toast('الملف فاضي', true); return; }
      var head = rows[0].map(function (h) { return String(h).trim(); });
      var db = App.db, added = 0;
      rows.slice(1).forEach(function (r) {
        var o = {};
        head.forEach(function (h, i) { o[h] = r[i] !== undefined ? String(r[i]).trim() : ''; });
        if (kind === 'items') {
          var name = o['الاسم'] || o['name'];
          if (!name) return;
          var ex = db.items.find(function (x) { return x.name === name; });
          var it = ex || { id: C.uid('it'), updatedAt: 1, cost: 0 };
          it.code = o['الكود'] || it.code || '';
          it.name = name;
          it.cat = (o['النوع'] || it.cat || 'other');
          it.unit = o['الوحدة'] || it.unit || 'قطعة';
          it.salePrice = C.num(o['سعر البيع'] || it.salePrice);
          it.minQty = C.num(o['الحد الأدنى'] || it.minQty);
          it.updatedAt = Date.now();
          if (!ex) { db.items.push(it); added++; }
        }
        if (kind === 'parties') {
          var nm = o['الاسم'];
          if (!nm) return;
          var pex = db.parties.find(function (x) { return x.name === nm; });
          if (pex) return;
          db.parties.push({
            id: C.uid('pt'), name: nm, type: (o['النوع'] === 'supplier' || o['النوع'] === 'مورد') ? 'supplier' : 'customer',
            phone: o['التليفون'] || '', address: o['العنوان'] || '', notes: o['ملاحظات'] || '', updatedAt: Date.now()
          });
          added++;
        }
      });
      save(); toast('اتضاف ' + added + ' سجل');
    });
  }

  /* ---------- بيانات تجريبية ---------- */
  function seedDemo() {
    var db = App.db;
    if (db.items.length || db.invoices.length) { toast('فيه بيانات بالفعل — امسحها الأول لو عايز تجربة نضيفة', true); return; }
    var s1 = { id: C.uid('pt'), name: 'مورد زيوت — جولدن مان', type: 'supplier', phone: '01000000001', updatedAt: Date.now() };
    var s2 = { id: C.uid('pt'), name: 'مورد زجاجات', type: 'supplier', phone: '01000000002', updatedAt: Date.now() };
    var c1 = { id: C.uid('pt'), name: 'عميل — محل عطور', type: 'customer', phone: '01100000001', updatedAt: Date.now() };
    var c2 = { id: C.uid('pt'), name: 'عميل — أونلاين', type: 'customer', phone: '01100000002', updatedAt: Date.now() };
    db.parties.push(s1, s2, c1, c2);
    var items = [
      { code: 'OIL-001', name: 'زيت عود كمبودي', cat: 'oil', unit: 'kg', salePrice: 0, minQty: 0.5 },
      { code: 'OIL-002', name: 'زيت مسك أبيض', cat: 'oil', unit: 'kg', salePrice: 0, minQty: 0.5 },
      { code: 'BTL-050', name: 'زجاجة 50 مل', cat: 'bottle', unit: 'pc', salePrice: 0, minQty: 50 },
      { code: 'BTL-100', name: 'زجاجة 100 مل', cat: 'bottle', unit: 'pc', salePrice: 0, minQty: 30 },
      { code: 'ALC-001', name: 'كحول إيثيلي 96%', cat: 'alcohol', unit: 'l', salePrice: 0, minQty: 5 },
      { code: 'FIN-001', name: 'برفان عود رويال 50 مل', cat: 'finished', unit: 'pc', salePrice: 850, minQty: 5 },
      { code: 'FIN-002', name: 'برفان مسك أبيض 100 مل', cat: 'finished', unit: 'pc', salePrice: 650, minQty: 5 }
    ].map(function (i) {
      var whByCat = { oil: 'wh_oil', bottle: 'wh_bottles', alcohol: 'wh_alcohol', finished: 'wh_finished' };
      return Object.assign({ id: C.uid('it'), cost: 0, updatedAt: Date.now(), wh: whByCat[i.cat] || C.defaultWhId(db) }, i);
    });
    db.items.push.apply(db.items, items);
    var byCode = {};
    items.forEach(function (i) { byCode[i.code] = i; });

    C.savePayment(db, { type: 'capital', date: C.addDays(today(), -40), amount: 60000, cashAccount: C.ACC.CASH, note: 'رأس مال افتتاحي' });
    C.saveInvoice(db, {
      type: 'purchase', date: C.addDays(today(), -35), partyId: s1.id, partyName: s1.name, wh: 'wh_oil',
      items: [
        { itemId: byCode['OIL-001'].id, name: byCode['OIL-001'].name, qty: 2, price: 12000, vat: 0 },
        { itemId: byCode['OIL-002'].id, name: byCode['OIL-002'].name, qty: 2, price: 7000, vat: 0 }
      ]
    });
    C.saveInvoice(db, {
      type: 'purchase', date: C.addDays(today(), -34), partyId: s1.id, partyName: s1.name, wh: 'wh_alcohol',
      items: [{ itemId: byCode['ALC-001'].id, name: byCode['ALC-001'].name, qty: 20, price: 180, vat: 14 }]
    });
    C.saveInvoice(db, {
      type: 'purchase', date: C.addDays(today(), -30), partyId: s2.id, partyName: s2.name, wh: 'wh_bottles',
      items: [
        { itemId: byCode['BTL-050'].id, name: byCode['BTL-050'].name, qty: 300, price: 12, vat: 14 },
        { itemId: byCode['BTL-100'].id, name: byCode['BTL-100'].name, qty: 150, price: 18, vat: 14 }
      ]
    });
    // إنتاج: تحويل زيوت لزجاجات (بسيط: إضافة منتج نهائي بالتكلفة)
    var fin1 = byCode['FIN-001'], fin2 = byCode['FIN-002'];
    var cost1 = C.r2(12000 * 0.03 + 12 + 180 * 0.08);
    var cost2 = C.r2(7000 * 0.04 + 18 + 180 * 0.1);
    C.addMove(db, { date: C.addDays(today(), -20), itemId: fin1.id, qty: 60, cost: cost1, wh: 'wh_finished', type: 'in', ref: 'إنتاج', note: 'إنتاج' });
    C.addMove(db, { date: C.addDays(today(), -20), itemId: fin2.id, qty: 40, cost: cost2, wh: 'wh_finished', type: 'in', ref: 'إنتاج', note: 'إنتاج' });
    C.addMove(db, { date: C.addDays(today(), -20), itemId: byCode['OIL-001'].id, qty: -1.8, cost: 12000, wh: 'wh_oil', type: 'out', ref: 'إنتاج', note: 'إنتاج' });
    C.addMove(db, { date: C.addDays(today(), -20), itemId: byCode['OIL-002'].id, qty: -1.6, cost: 7000, wh: 'wh_oil', type: 'out', ref: 'إنتاج', note: 'إنتاج' });
    C.addMove(db, { date: C.addDays(today(), -20), itemId: byCode['BTL-050'].id, qty: -60, cost: 12, wh: 'wh_bottles', type: 'out', ref: 'إنتاج', note: 'إنتاج' });
    C.addMove(db, { date: C.addDays(today(), -20), itemId: byCode['BTL-100'].id, qty: -40, cost: 18, wh: 'wh_bottles', type: 'out', ref: 'إنتاج', note: 'إنتاج' });
    C.addMove(db, { date: C.addDays(today(), -20), itemId: byCode['ALC-001'].id, qty: -8.8, cost: 180, wh: 'wh_alcohol', type: 'out', ref: 'إنتاج', note: 'إنتاج' });
    fin1.cost = cost1; fin2.cost = cost2;
    var lines = [
      { account: C.STOCK_ACC.finished, debit: C.r2(60 * cost1 + 40 * cost2), credit: 0 },
      { account: C.STOCK_ACC.oil, debit: 0, credit: C.r2(12000 * 1.8 + 7000 * 1.6) },
      { account: C.STOCK_ACC.bottle, debit: 0, credit: C.r2(60 * 12 + 40 * 18) },
      { account: C.STOCK_ACC.alcohol, debit: 0, credit: C.r2((60 * 0.08 + 40 * 0.1) * 180) }
    ];
    var tot = C.entryTotals({ lines: lines });
    if (Math.abs(tot.diff) > 0.01) lines.push({ account: C.STOCK_ACC.finished, debit: tot.diff, credit: 0 });
    C.addEntry(db, { date: C.addDays(today(), -20), desc: 'إنتاج برفانات — تحويل خامات لمنتج نهائي', ref: 'إنتاج', lines: lines });

    C.saveInvoice(db, {
      type: 'sale', date: C.addDays(today(), -10), partyId: c1.id, partyName: c1.name, wh: 'wh_finished',
      items: [
        { itemId: fin1.id, name: fin1.name, qty: 12, price: 850, vat: 14 },
        { itemId: fin2.id, name: fin2.name, qty: 8, price: 650, vat: 14 }
      ]
    });
    C.saveInvoice(db, {
      type: 'sale', date: C.addDays(today(), -4), partyId: c2.id, partyName: c2.name, wh: 'wh_finished',
      items: [
        { itemId: fin1.id, name: fin1.name, qty: 5, price: 900, vat: 14 },
        { itemId: byCode['BTL-050'].id, name: byCode['BTL-050'].name, qty: 20, price: 25, vat: 14 }
      ]
    });
    C.savePayment(db, { type: 'receipt', date: C.addDays(today(), -9), partyId: c1.id, partyName: c1.name, amount: 5000, cashAccount: C.ACC.CASH, note: 'دفعة من عميل' });
    C.savePayment(db, { type: 'expense', date: C.addDays(today(), -6), amount: 1200, cashAccount: C.ACC.CASH, expenseAccount: '5204', note: 'إعلان على فيسبوك' });
    C.savePayment(db, { type: 'expense', date: C.addDays(today(), -3), amount: 800, cashAccount: C.ACC.CASH, expenseAccount: '5205', note: 'شحن أوردرات' });
    backfillCodes(db);
    save(); toast('اتضافت بيانات تجريبية');
  }

  /* ============================================================
     11) التصنيع: التركيبات وأوامر التصنيع
     ============================================================ */
  var mfgTab = 'recipes';
  function renderManufacturing(main) {
    var db = App.db;
    var recs = db.recipes || [], prods = (db.productions || []).slice().sort(function (a, b) {
      return (b.date + b.no).localeCompare(a.date + a.no);
    });
    var html = pageTitle('التصنيع', 'من الخامات للمنتج النهائي', '<button class="btn gold" id="mfgNew">' + (mfgTab === 'recipes' ? '+ تركيبة' : '+ أمر تصنيع') + '</button>');
    html += Excel.bar(mfgTab === 'recipes' ? 'recipes' : 'productions');
    html += '<div class="tabs">' +
      '<button data-mtab="recipes"' + (mfgTab === 'recipes' ? ' class="active"' : '') + '>التركيبات</button>' +
      '<button data-mtab="orders"' + (mfgTab === 'orders' ? ' class="active"' : '') + '>أوامر التصنيع</button></div>';
    if (mfgTab === 'recipes') {
      html += '<div class="card"><div class="card-b tight">' + (recs.length ?
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المنتج</th><th class="num">تكلفة الوحدة</th><th class="num">البيع</th><th class="num hide-sm">الهامش</th></tr></thead><tbody>' +
        recs.map(function (r) {
          var rc = C.recipeCost(db, r), mg = C.recipeMargin(db, r);
          var p = C.itemById(db, r.productId) || {};
          return '<tr data-recipe="' + r.id + '"><td class="wrap"><b style="font-size:11px;color:var(--muted)">' + esc(r.code || '') + '</b> ' + esc(p.name || r.name) +
            (C.num(r.concPct) ? ' <span class="pill gray">' + C.qty(r.concPct) + '%</span>' : '') +
            '<div style="font-size:11px;color:var(--muted)">' + (C.num(r.sizeMl) ? C.qty(r.sizeMl) + ' مل • ' : '') + rc.rows.length + ' مكون' + (C.num(r.wastePct) ? ' • هالك ' + C.num(r.wastePct) + '%' : '') + '</div></td>' +
            '<td class="num">' + money(rc.unitCost) + '</td><td class="num">' + money(mg.price) + '</td>' +
            '<td class="num hide-sm" style="color:' + (mg.margin >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(mg.margin) + '%</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش تركيبات لسه — اضغط «+ تركيبة» وحدد مكونات المنتج</div>') + '</div></div>';
    } else {
      html += '<div class="card"><div class="card-b tight">' + (prods.length ?
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>رقم</th><th>التاريخ</th><th>التركيبة</th><th class="num">الكمية</th><th>الحالة</th><th class="num hide-sm">تكلفة الوحدة</th><th class="num hide-sm">الإجمالي</th></tr></thead><tbody>' +
        prods.map(function (pr) {
          var r = C.recipeById(db, pr.recipeId) || {};
          var p = C.itemById(db, r.productId) || {};
          var wip = pr.status === 'wip';
          return '<tr data-prod="' + pr.id + '"><td>' + esc(pr.no) + '</td><td>' + C.fmtDate(pr.date) + '</td>' +
            '<td class="wrap">' + (r.code ? '<b style="font-size:11px;color:var(--muted)">' + esc(r.code) + '</b> ' : '') + esc(r.name || '—') + '</td><td class="num">' + C.qty(pr.qty) + ' ' + esc(C.unitLabel(p.unit)) + '</td>' +
            '<td><span class="pill ' + (wip ? 'red' : 'gray') + '">' + (wip ? 'تحت التشغيل' : 'تم') + '</span>' +
            ((pr.history || []).some(function (h) { return h.action === 'edit'; }) ? ' <span class="pill ret">معدّل</span>' : '') + '</td>' +
            '<td class="num hide-sm">' + money(pr.unitCost) + '</td><td class="num hide-sm">' + money(pr.totalCost) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش أوامر تصنيع</div>') + '</div></div>';
    }
    main.innerHTML = html;
    onMain(main, function (e) {
      var t = e.target.closest('[data-mtab]');
      if (t) { mfgTab = t.getAttribute('data-mtab'); render(); return; }
      var r = e.target.closest('[data-recipe]');
      if (r) { openRecipe(r.getAttribute('data-recipe')); return; }
      var pr = e.target.closest('[data-prod]');
      if (pr) viewProduction(pr.getAttribute('data-prod'));
    });
    $('#mfgNew').onclick = function () { mfgTab === 'recipes' ? openRecipe(null) : openProduction(null); };
  }

  /* قوايم شاشة التركيبة: اسم الصنف بس (من غير كود)، والبحث بالكود شغال من ورا */
  function recipeOpts(cats, placeholder) {
    var db = App.db;
    var all = db.items.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
    var items = all.filter(function (i) { return !cats || cats.indexOf(i.cat) >= 0; });
    // لو مفيش أصناف من النوع ده، منسيبش القايمة فاضية: بنعرض كل الأصناف مع تنبيه
    if (!items.length) items = all;
    return [['', placeholder]].concat(items.map(function (i) { return [i.id, i.name, i.code || '']; }));
  }
  /* رسالة القايمة الفاضية حسب نوع الخانة */
  function emptyMsgFor(cats, label) {
    return 'مفيش ' + label + ' — اعمل صنف نوعه «' + label + '» الأول';
  }
  function productOptions() { return recipeOpts(['finished'], '— اختر المنتج —'); }
  function oilOptions() { return recipeOpts(['oil'], '— اختر الزيت —'); }
  function alcoholOptions() { return recipeOpts(['alcohol'], '— اختر الكحول —'); }
  function bottleOptions() { return recipeOpts(['bottle'], '— اختر الزجاجة —'); }
  /* حجم الزجاجة بالمل من اسم الزجاجة (مثال: «زجاجة 50 مل» → 50) */
  function mlOfItem(it) {
    if (!it) return 0;
    var m = String(it.name || '').match(/([0-9]+(?:[.,][0-9]+)?)\s*(مل|ml)/i);
    if (m) return C.num(String(m[1]).replace(',', '.'));
    if (C.num(it.sizeMl)) return C.num(it.sizeMl);
    return 0;
  }
  function compOptions() { return recipeOpts(null, '— مكوّن —'); }

  function openRecipe(id) {
    var db = App.db;
    var r = id ? C.recipeById(db, id) : null;
    function hasCat(c) { return db.items.some(function (i) { return i.cat === c; }); }
    function catHint(c, label) { return hasCat(c) ? '' : 'مفيش أصناف نوعها «' + label + '» عندك — القايمة بتعرض كل الأصناف دلوقتي، وعدّل نوع الصنف من شاشة المخزون عشان تظهر هنا.'; }
    function catEmpty(c, label, typeLabel) {
      if (hasCat(c)) return '';
      var t = typeLabel || label;
      var msg = c === 'finished' ? ('مفيش منتجات نهائية — اكتب اسم التركيبة وهيتعمل لوحده') : ('مفيش ' + label + ' — اعمل صنف نوعه «' + t + '» الأول');
      return ' data-empty="' + msg + '" data-empty-btn="افتح شاشة المخزون" data-empty-go="#/items"';
    }
    var body = '<div class="grid2">' +
      fld('الكود', autoInput('code', r ? (r.code || '') : C.nextRecipeCode(db)), 'بيتولّد تلقائي') +
      fld('المنتج النهائي', select('productId', productOptions(), r ? r.productId : '', catEmpty('finished', 'منتجات نهائية', 'منتج نهائي')),
        'سيبه فاضي واكتب اسم التركيبة تحت — البرنامج هيعمل المنتج التام لوحده ويربطه بالتركيبة' + (hasCat('finished') ? '' : ' • ' + catHint('finished', 'منتج نهائي'))) +
      '</div>' +
      fld('اسم التركيبة', input('name', r ? r.name : '', { ph: 'مثال: عود رويال 50 مل' })) +
      '<div class="grid2">' +
      fld('حجم الزجاجة', select('bottleItemId', bottleOptions(), r && r.bottleItemId ? r.bottleItemId : '', catEmpty('bottle', 'زجاجات', 'زجاجة')), 'اختار الزجاجة — الحجم بياخده منها لوحده' + (hasCat('bottle') ? '' : ' • ' + catHint('bottle', 'زجاجة'))) +
      fld('نسبة التركيز %', input('concPct', r && r.concPct ? r.concPct : '', { num: true }), '30 أو 28 أو أي نسبة') +
      '</div>' +
      '<input type="hidden" name="sizeMl" value="' + esc(r && r.sizeMl ? r.sizeMl : '') + '">' +
      '<div class="grid2">' +
      fld('الزيت', select('oilItemId', oilOptions(), r ? r.oilItemId : '', catEmpty('oil', 'زيوت', 'زيت')), catHint('oil', 'زيت')) +
      fld('الكحول', select('alcoholItemId', alcoholOptions(), r ? r.alcoholItemId : '', catEmpty('alcohol', 'كحول', 'كحول')), catHint('alcohol', 'كحول')) +
      '</div>' +
      '<div id="mixBox"></div>' +
      '<div class="grid2">' +
      fld('الناتج من التركيبة', input('outputQty', r ? r.outputQty : 1, { num: true }), 'عدد الوحدات') +
      fld('الهالك %', input('wastePct', r ? r.wastePct : 0, { num: true }), 'زيادة على المكونات') +
      '</div>' +
      fld('سعر البيع للوحدة', input('salePrice', r ? C.num((C.itemById(db, r.productId) || {}).salePrice) : '', { num: true }), 'سعر بيع المنتج النهائي — بيتحفظ على الصنف نفسه وبانعكس في الفواتير وكارت الصنف') +
      '<div class="field"><label>المكونات</label><div class="lines" id="rLines"></div>' +
      '<button class="btn sm" id="addComp" style="margin-top:8px">+ مكوّن (زجاجة، غطاء، بخاخ…)</button>' +
      '<button class="btn sm" id="remix" style="margin-top:8px;margin-right:6px">إعادة حساب النسبة</button></div>' +
      '<div class="totbox"><div class="row"><span>تكلفة الدفعة</span><span id="rTot">0.00</span></div>' +
      '<div class="row"><span>تكلفة الوحدة</span><span id="rUnit">0.00</span></div>' +
      '<div class="row"><span>سعر البيع للوحدة</span><span id="rPrice">0.00</span></div>' +
      '<div class="row total"><span>الربح / نسبة الربح</span><span id="rProfit">0.00</span></div></div>' +
      '<div class="err" id="rErr"></div>';
    openModal(r ? 'تعديل تركيبة' : 'تركيبة جديدة', body, {
      onSave: function (root) {
        var f = readForm(root);
        // منتج تام من الاسم: لو مختارش منتج، بنعمله من اسم التركيبة + الحجم أو نربطه لو موجود
        var madeProduct = null;
        if (!f.productId) {
          var nmR = String(f.name || '').trim();
          if (!nmR) { $('#rErr', root).textContent = 'اكتب اسم التركيبة (أو اختار منتج نهائي موجود)'; return false; }
          var sizeNow = C.num(f.sizeMl);
          var fullNm = (/[0-9]\s*(مل|ml)/i.test(nmR) || !sizeNow) ? nmR : (nmR + ' ' + sizeNow + ' مل');
          var same = db.items.filter(function (i) { return i.cat === 'finished' && C.normName(i.name) === C.normName(fullNm); })[0];
          if (same) {
            f.productId = same.id;
          } else {
            var np3 = {
              id: C.uid('it'), code: C.nextItemCode(db, 'finished'), name: fullNm, cat: 'finished', unit: 'pc',
              cost: 0, salePrice: 0, minQty: 0, wh: C.whOfKind(db, 'finished'), updatedAt: Date.now()
            };
            db.items.push(np3);
            f.productId = np3.id;
            madeProduct = np3;
          }
        }
        if (!f.oilItemId && f.oilItemId_new) { var no3 = ensureItem(db, f.oilItemId_new, 'g', 'oil'); if (no3) f.oilItemId = no3.id; }
        if (!f.alcoholItemId && f.alcoholItemId_new) { var na3 = ensureItem(db, f.alcoholItemId_new, 'ml', 'alcohol'); if (na3) f.alcoholItemId = na3.id; }
        var items = $$('.rrow', root).map(function (row) {
          var rsel = $('.rItem', row);
          var rtyped = rsel.getAttribute('data-newtext') || '';
          if (!rsel.value && rtyped) {
            var uS = $('.rUnit', row);
            var made = ensureItem(db, rtyped, uS ? uS.value : 'pc', 'other');
            if (made) rsel.value = made.id;
          }
          var it = C.itemById(db, $('.rItem', row).value);
          var uEl = $('.rUnit', row);
          var u = uEl ? uEl.value : (it ? it.unit : 'pc');
          var o = {
            itemId: it ? it.id : '',
            qty: C.toItemQty(it || {}, C.num($('.rQty', row).value), u)
          };
          if (row.getAttribute('data-role')) o.role = row.getAttribute('data-role');
          if (row.getAttribute('data-manual') === '1') o.manual = true;
          return o;
        }).filter(function (l) { return l.itemId && l.qty; });
        if (!items.length) { $('#rErr', root).textContent = 'ضيف مكون واحد على الأقل'; return false; }
        var obj = r || { id: C.uid('rec'), updatedAt: 1 };
        obj.code = (f.code || '').trim().toUpperCase() || obj.code || C.nextRecipeCode(db);
        var dupRC = C.dupCode(db.recipes, obj.code, r ? r.id : null);
        if (dupRC) { $('#rErr', root).textContent = 'كود التركيبة ' + obj.code + ' مستخدم بالفعل في «' + (dupRC.name || '') + '» — غيّر الكود'; return false; }
        obj.productId = f.productId;
        obj.name = f.name || (C.itemById(db, f.productId) || {}).name || 'تركيبة';
        obj.sizeMl = C.num(f.sizeMl);
        obj.bottleItemId = f.bottleItemId || null;
        obj.concPct = C.num(f.concPct);
        obj.oilItemId = f.oilItemId || null;
        obj.alcoholItemId = f.alcoholItemId || null;
        obj.outputQty = C.num(f.outputQty) || 1;
        obj.wastePct = C.num(f.wastePct);
        obj.items = items;
        if (obj.sizeMl && obj.concPct) C.applyRecipeMix(db, obj);
        obj.updatedAt = Date.now();
        if (!r) db.recipes.push(obj);
        // سعر البيع المكتوب في التركيبة بيتحفظ على المنتج النهائي نفسه
        var prodIt = C.itemById(db, obj.productId);
        if (prodIt && f.salePrice !== '' && f.salePrice !== undefined) {
          prodIt.salePrice = C.num(f.salePrice);
          prodIt.updatedAt = Date.now();
        }
        save();
        toast(madeProduct ? ('اتحفظت التركيبة وعملت المنتج التام ' + madeProduct.name + ' (' + madeProduct.code + ')') : 'اتحفظت التركيبة');
      },
      after: function (root) {
        var box = $('#rLines', root);
        function recalc() {
          var tot = 0;
          $$('.rrow', box).forEach(function (row) {
            var it = C.itemById(db, $('.rItem', row).value);
            var uEl = $('.rUnit', row);
            var u = uEl ? uEl.value : (it ? it.unit : 'pc');
            var q = C.toItemQty(it || {}, C.num($('.rQty', row).value), u);
            var line = q * (it ? C.num(it.cost) : 0);
            tot += line;
            var cell = $('.rLine', row); if (cell) cell.textContent = money(line);
          });
          var out = C.num($('[name=outputQty]', root).value) || 1;
          $('#rTot', root).textContent = money(tot);
          var unitCost = tot / out;
          $('#rUnit', root).textContent = money(unitCost) + ' ' + cur();
          var priceEl = $('[name=salePrice]', root);
          var price = priceEl ? C.num(priceEl.value) : 0;
          var profit = C.r2(price - unitCost);
          var pct = price ? Math.round((profit / price) * 10000) / 100 : 0;
          $('#rPrice', root).textContent = money(price) + ' ' + cur();
          var pr = $('#rProfit', root);
          pr.textContent = money(profit) + ' ' + cur() + ' • ' + C.qty(pct) + '%';
          pr.style.color = profit >= 0 ? 'var(--green)' : 'var(--red)';
        }
        function findRow(role) {
          return $$('.rrow', box).filter(function (x) { return x.getAttribute('data-role') === role; })[0];
        }
        function setRow(role, itemId, value, unit) {
          if (!itemId) return;
          var row = findRow(role);
          if (row && row.getAttribute('data-manual') === '1') return;
          if (!row) {
            var empties = $$('.rrow', box).filter(function (x) {
              return !x.getAttribute('data-role') && !$('.rItem', x).value;
            });
            row = empties.length ? empties[0] : add(null, role);
            row.setAttribute('data-role', role);
          }
          var sel = $('.rItem', row);
          sel.value = itemId;
          var us = $('.rUnit', row);
          us.innerHTML = C.unitsOf(C.itemById(db, itemId) || {}).map(function (k) {
            return '<option value="' + k + '">' + C.UNITS[k].label + '</option>';
          }).join('');
          us.value = unit;
          $('.rQty', row).value = C.money(value).replace(/\.00$/, '');
          recalc();
        }
        function mix() {
          var size = C.num($('[name=sizeMl]', root).value);
          var pct = C.num($('[name=concPct]', root).value);
          var oilId = $('[name=oilItemId]', root).value;
          var alcId = $('[name=alcoholItemId]', root).value;
          var mb = $('#mixBox', root);
          if (!size || !pct) { mb.innerHTML = ''; return null; }
          var m = C.mixQuantities(db, { sizeMl: size, concPct: pct, oilItemId: oilId, alcoholItemId: alcId });
          mb.innerHTML = '<div class="hint" style="background:#faf8f3;border:1px solid var(--line);border-radius:10px;padding:8px;font-size:12.5px">' +
            '<b>' + C.qty(size) + ' مل × ' + C.qty(pct) + '%</b> ← الزيت <b>' + C.qty(m.oilMl) + ' مل</b>' +
            (m.oilGrams !== null ? ' (' + C.qty(m.oilGrams) + ' جم بكثافة ' + C.qty(m.density) + ')' : '') +
            ' • الكحول <b>' + C.qty(m.alcMl) + ' مل</b></div>';
          return m;
        }
        function add(line, role) {
          var it0 = line ? C.itemById(db, line.itemId) : null;
          var row = document.createElement('div');
          row.className = 'line-row rrow';
          row.style.gridTemplateColumns = '1fr 56px 52px 60px 26px';
          if (role) row.setAttribute('data-role', role);
          if (line && line.manual) row.setAttribute('data-manual', '1');
          row.innerHTML = select('rItem', compOptions(), line ? line.itemId : '') +
            '<input class="rQty num-in" inputmode="decimal" value="' + (line ? C.qty(line.qty) : '1') + '">' +
            select('rUnit', (it0 ? C.unitsOf(it0) : ['pc']).map(function (k) { return [k, C.UNITS[k].label]; }), it0 ? C.unitCode(it0.unit) : 'pc') +
            '<span class="rLine" style="font-size:11.5px;text-align:left;direction:ltr">0.00</span>' +
            '<button class="del" type="button">×</button>';
          box.appendChild(row);
          $('.rItem', row).addEventListener('change', function () {
            var it = C.itemById(db, this.value);
            if (it) {
              var us = $('.rUnit', row);
              us.innerHTML = C.unitsOf(it).map(function (k) { return '<option value="' + k + '">' + C.UNITS[k].label + '</option>'; }).join('');
              us.value = C.unitCode(it.unit);
            }
            recalc();
          });
          row.addEventListener('input', function (e) {
            if (e.target.classList.contains('rQty') && row.getAttribute('data-role')) row.setAttribute('data-manual', '1');
            recalc();
          });
          row.addEventListener('change', recalc);
          $('.del', row).onclick = function () { row.remove(); recalc(); };
          recalc();
          return row;
        }
        function applyMix() {
          var m = mix();
          if (!m) return;
          if (m.oil) {
            if (C.unitFamily(m.oil.unit) === 'mass') setRow('oil', m.oil.id, m.oilGrams, 'g');
            else setRow('oil', m.oil.id, m.oilMl, 'ml');
          }
          if (m.alc) setRow('alcohol', m.alc.id, m.alcMl, 'ml');
        }
        $('#addComp', root).onclick = function () { add(null); };
        $('#remix', root).onclick = function () {
          $$('.rrow', root).forEach(function (row) { row.removeAttribute('data-manual'); });
          applyMix();
        };
        // اسم التركيبة الافتراضي = اسم الصنف، وقابل للتعديل من غير ما يغيّر اسم الصنف نفسه
        var nameEl = $('[name=name]', root);
        var prodEl = $('[name=productId]', root);
        function autoName(force) {
          if (!nameEl || !prodEl) return;
          var it = C.itemById(db, prodEl.value) || {};
          var auto = nameEl.getAttribute('data-auto') === '1';
          if (it.name && (force || !nameEl.value.trim() || auto)) {
            nameEl.value = it.name;
            nameEl.setAttribute('data-auto', '1');
          }
        }
        if (nameEl) {
          nameEl.addEventListener('input', function () { nameEl.removeAttribute('data-auto'); });
          nameEl.addEventListener('change', function () { nameEl.removeAttribute('data-auto'); });
        }
        if (prodEl) prodEl.addEventListener('change', function () {
          autoName(false);
          // سعر بيع المنتج المختار بينزل في خانة السعر لوحده
          var pe = $('[name=salePrice]', root), pi = C.itemById(db, prodEl.value) || {};
          if (pe && (pe.getAttribute('data-auto') !== '0' || !C.num(pe.value))) {
            pe.value = C.num(pi.salePrice) ? C.qty(C.num(pi.salePrice)) : '';
            pe.setAttribute('data-auto', '1');
          }
          recalc();
        });
        var priceInput = $('[name=salePrice]', root);
        if (priceInput) {
          priceInput.addEventListener('input', function () { priceInput.setAttribute('data-auto', '0'); recalc(); });
          priceInput.addEventListener('change', recalc);
        }
        if (!r && nameEl && !nameEl.value.trim()) autoName(true);
        var bottleEl = $('[name=bottleItemId]', root);
        if (bottleEl) bottleEl.addEventListener('change', function () {
          var ml = mlOfItem(C.itemById(db, bottleEl.value));
          if (ml) $('[name=sizeMl]', root).value = ml;
          applyMix();
        });
        ['concPct', 'oilItemId', 'alcoholItemId'].forEach(function (n) {
          var el = $('[name=' + n + ']', root);
          if (!el) return;
          el.addEventListener('change', function () { applyMix(); });
          if (el.tagName === 'INPUT') el.addEventListener('input', function () { mix(); });
        });
        $('[name=outputQty]', root).addEventListener('input', recalc);
        if (r && r.items && r.items.length) r.items.forEach(function (l) { add(l, l.role); });
        else add(null);
        if (r && r.sizeMl && r.concPct) mix();
        if (r) {
          var b = document.createElement('button');
          b.className = 'btn danger block'; b.textContent = 'حذف التركيبة'; b.style.marginTop = '8px';
          b.onclick = function () {
            confirmBox('حذف التركيبة؟', function () {
              db.recipes = db.recipes.filter(function (x) { return x.id !== r.id; });
              C.tomb(db, 'recipes', r.id);
              save(); toast('اتحذفت');
            });
          };
          root.querySelector('.sheet-b').appendChild(b);
        }
      }
    });
  }

  function openProduction(id) {
    var db = App.db;
    var pr = id ? (db.productions || []).find(function (x) { return x.id === id; }) : null;
    var recs = db.recipes || [];
    if (!recs.length) { toast('اعمل تركيبة الأول', true); return; }
    var recOpts = recs.map(function (r) {
      return [r.id, r.name + ' — ' + money(C.recipeCost(db, r).unitCost) + ' للوحدة', r.code || ''];
    });
    var body = (pr ? '<div class="hint" style="background:#faf8f3;border:1px solid var(--line);border-radius:10px;padding:8px;margin-bottom:10px">تعديل أمر منفّذ: التطبيق هيشيل حركاته القديمة (الخامات والمنتج النهائي والقيد) ويسجلها من جديد بالكمية والتاريخ الجديد — من غير أي تكرار.</div>' : '') +
      fld('رقم أمر التصنيع', autoInput('no', pr ? pr.no : C.peekNo(db, 'production', 'PRD')), 'بيتولّد تلقائي') +
      fld('التركيبة', select('recipeId', recOpts, pr ? pr.recipeId : '')) +
      '<div class="grid2">' +
      fld('الكمية المطلوبة', input('qty', pr ? pr.qty : 1, { num: true }), 'عدد الوحدات النهائية') +
      fld('التاريخ', dateInput('date', pr ? pr.date : today())) +
      '</div>' +
      fld('الهالك % (اختياري)', input('wastePct', pr ? pr.wastePct : '', { num: true }), 'لو سايبه فاضي بياخد نسبة التركيبة') +
      '<div class="grid2">' +
      fld('إنتاج في مخزن', select('wh', nameOpts(C.warehouses(db), '— اختر المخزن —'), pr ? (pr.wh || C.whOfKind(db, 'finished')) : C.whOfKind(db, 'finished')), 'المنتجات التامة أو تحت التشغيل') +
      fld('سحب الخامات من', select('sourceWh', nameOpts(C.warehouses(db), '— اختر المخزن —'), pr ? (pr.sourceWh || C.defaultWhId(db)) : C.defaultWhId(db)), 'لو الصنف ليه مخزن محدد بياخده منه') +
      '</div>' +
      '<div id="prodPreview"></div>' +
      fld('ملاحظات', input('note', pr ? pr.note : '')) +
      '<div class="err" id="prErr"></div>';
    openModal(pr ? 'أمر تصنيع ' + pr.no : 'أمر تصنيع جديد', body, {
      onSave: function (root) {
        var f = readForm(root);
        var obj = pr ? Object.assign({}, pr) : { id: C.uid('prd') };
        obj.no = (f.no || '').trim() || (pr ? pr.no : '');
        obj.recipeId = f.recipeId; obj.qty = C.num(f.qty); obj.date = f.date;
        obj.wastePct = f.wastePct === '' ? '' : C.num(f.wastePct);
        obj.wh = f.wh; obj.sourceWh = f.sourceWh;
        obj.note = f.note;
        var res = C.saveProduction(db, obj);
        if (res.error) { $('#prErr', root).textContent = res.error; return false; }
        save();
        toast((pr ? 'اتعدّل أمر التصنيع ' : 'اتعمل أمر التصنيع ') + res.production.no + ' — تكلفة الوحدة ' + money(res.production.unitCost));
      },
      after: function (root) {
        function preview() {
          var rid = $('[name=recipeId]', root).value;
          var rec = C.recipeById(db, rid);
          var qty = C.num($('[name=qty]', root).value);
          var wp = $('[name=wastePct]', root).value;
          var box = $('#prodPreview', root);
          if (!rec || !qty) { box.innerHTML = ''; return; }
          var chk = C.productionCheck(db, rec, qty, wp === '' ? rec.wastePct : C.num(wp));
          var rows = chk.needs.map(function (n) {
            var it = C.itemById(db, n.itemId) || {};
            var bad = n.short > 0;
            var uLbl = C.unitLabel(it.unit);
            var whNote = (n.byWh && n.byWh.length) ? ' <span style="font-size:10.5px;color:var(--muted)">(' + esc(n.byWh.map(function (b) { return b.name + ' ' + C.qty(b.qty); }).join(' • ')) + ')</span>' : '';
            return '<tr' + (bad ? ' style="background:#fdeceb"' : '') + '><td class="wrap">' + esc(n.name) + '</td>' +
              '<td class="num">' + C.qty(n.need) + ' ' + esc(uLbl) + '</td>' +
              '<td class="num">' + C.qty(n.have) + ' ' + esc(uLbl) + whNote + '</td>' +
              '<td class="num" style="color:' + (bad ? 'var(--red)' : 'var(--green)') + '">' + (bad ? 'ناقص ' + C.qty(n.short) + ' ' + esc(uLbl) : 'متاح') + '</td></tr>';
          }).join('');
          box.innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المكوّن</th><th class="num">المطلوب</th><th class="num">المتاح</th><th class="num">الحالة</th></tr></thead><tbody>' + rows + '</tbody>' +
            '<tfoot><tr><td colspan="2">إجمالي التكلفة</td><td class="num">' + money(chk.totalCost) + '</td><td class="num">' + money(chk.unitCost) + '/وحدة</td></tr></tfoot></table></div>' +
            (chk.ok ? '<div class="hint" style="color:var(--green)">المخزون كافي ✓ — تكلفة الوحدة ' + money(chk.unitCost) + ' ' + cur() + '</div>'
                    : '<div class="hint" style="color:var(--red)">فيه مكونات ناقصة — لازم توفّرها الأول</div>');
        }
        root.addEventListener('input', preview);
        root.addEventListener('change', preview);
        preview();
      }
    });
  }

  function viewProduction(id) {
    var db = App.db;
    var pr = (db.productions || []).find(function (x) { return x.id === id; });
    if (!pr) return;
    var rec = C.recipeById(db, pr.recipeId) || {};
    var p = C.itemById(db, rec.productId) || {};
    var chk = C.productionCheck(db, rec, pr.qty, pr.wastePct);
    var rows = chk.needs.map(function (n) {
      var it = C.itemById(db, n.itemId) || {};
      return '<tr><td class="wrap">' + esc(n.name) + '</td><td class="num">' + esc(C.qtyLabel(it, n.need)) + '</td><td class="num">' + money(n.line) + '</td></tr>';
    }).join('');
    var body = '<div style="margin-bottom:8px"><b>' + esc(rec.name || '') + '</b> • ' + C.fmtDate(pr.date) +
      '<div style="font-size:13px;color:var(--muted)">المنتج: ' + esc(p.name || '') + ' — ' + C.qty(pr.qty) + ' ' + esc(C.unitLabel(p.unit)) + '</div>' +
      '<div style="font-size:13px;color:var(--muted)">المخزن: ' + esc(C.whName(db, pr.wh)) +
      (pr.status === 'wip' ? ' • <b style="color:var(--red)">تحت التشغيل</b>' : ' • تم') + '</div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المكوّن</th><th class="num">المستهلك</th><th class="num">التكلفة</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr><td>الإجمالي</td><td class="num">' + money(pr.totalCost) + '</td><td class="num">' + money(pr.unitCost) + ' / وحدة</td></tr></tfoot></table></div>' +
      ((pr.history && pr.history.length) ? '<div class="sec">سجل الأمر</div><div class="hist">' + pr.history.map(function (h) {
        return '<div class="hist-row"><span class="hist-d">' + C.fmtDate(new Date(h.at).toISOString().slice(0, 10)) + '</span>' +
          '<span class="hist-t">' + esc(h.action === 'edit' ? 'تعديل' : h.action === 'finish' ? 'استلام' : 'إنشاء') + '</span>' +
          '<span class="hist-n">' + esc(h.note || '') + '</span></div>';
      }).join('') + '</div>' : '') +
      '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn gold" data-edit>تعديل الأمر</button>' +
      '<button class="btn" data-print>طباعة أمر التصنيع</button>' +
      (pr.status === 'wip' ? '<button class="btn gold" data-finish>استلام ونقل للمنتجات التامة</button>' : '') +
      '<button class="btn danger" data-del>حذف الأمر</button></div>';
    var prodModal = openModal('أمر تصنيع ' + pr.no, body, {
      actions: false,
      after: function (root) {
        root.addEventListener('click', function (e) {
          if (e.target.hasAttribute('data-print')) {
            printHTML(docHead('أمر تصنيع ' + pr.no, 'التاريخ: ' + C.fmtDate(pr.date)) +
              '<div style="margin-bottom:6px">المنتج: <b>' + esc(p.name || '') + '</b> — الكمية: <b>' + C.qty(pr.qty) + ' ' + esc(C.unitLabel(p.unit)) + '</b></div>' +
              '<table><thead><tr><th>المكوّن</th><th>المستهلك</th><th>تكلفة الوحدة</th><th>الإجمالي</th></tr></thead><tbody>' +
              chk.needs.map(function (n) {
                var it = C.itemById(db, n.itemId) || {};
                return '<tr><td>' + esc(n.name) + '</td><td class="num">' + C.qty(n.need) + ' ' + C.unitLabel(it.unit) + '</td><td class="num">' + money(n.cost) + '</td><td class="num">' + money(n.line) + '</td></tr>';
              }).join('') +
              '</tbody><tfoot><tr><th colspan="3">إجمالي تكلفة الدفعة</th><th class="num">' + money(pr.totalCost) + '</th></tr>' +
              '<tr><th colspan="3">تكلفة الوحدة</th><th class="num">' + money(pr.unitCost) + '</th></tr></tfoot></table>' +
              '<div class="sign"><span>أمين المخزن: ................</span><span>المسؤول: ................</span></div>');
          }
          if (e.target.hasAttribute('data-edit')) {
            prodModal.close();
            openProduction(pr.id);
          }
          if (e.target.hasAttribute('data-finish')) {
            confirmBox('استلام ' + C.qty(pr.qty) + ' من ' + esc(C.whName(db, pr.wh)) + ' ونقلهم لمخزن المنتجات التامة؟', function () {
              var res = C.finishProduction(db, pr.id);
              if (res.error) { toast(res.error, true); return; }
              save(); toast('اتنقلوا لمخزن المنتجات التامة');
              prodModal.close(); go('manufacturing'); App.render && App.render();
            });
          }
          if (e.target.hasAttribute('data-del')) {
            confirmBox('حذف أمر التصنيع ' + esc(pr.no) + '؟ هيرجع المكونات للمخزون ويشيل قيده.', function () {
              C.deleteProduction(db, pr.id); save(); toast('اتحذف الأمر');
            });
          }
        });
      }
    });
  }

  /* ============================================================
     12) المخازن والتحويل بينها
     ============================================================ */
  function renderWarehouses(main) {
    var db = App.db;
    var whs = C.warehouses(db);
    var transfers = (db.transfers || []).slice().sort(function (a, b) { return (b.date + b.no).localeCompare(a.date + a.no); });
    var total = C.stockValue(db);
    var html = pageTitle('المخازن', 'قيمة المخزون كلها ' + money(total) + ' ' + cur(),
      '<button class="btn gold" id="newWh">+ مخزن</button>');
    html += '<div class="kpis">' + whs.map(function (w) {
      var v = C.whValue(db, w.id);
      var items = db.items.filter(function (i) { return Math.abs(C.stockOf(db, i.id, w.id)) > 0.0001 && C.whAllowsItem(db, w.id, i); }).length;
      return '<div class="kpi" data-wh="' + w.id + '" style="cursor:pointer"><div class="k">' + esc(w.code || '') + ' • ' + esc(w.name) + (w.isDefault ? ' ★' : '') + '</div>' +
        '<div class="v">' + money(v) + ' ' + cur() + '</div><small>' + items + ' صنف</small></div>';
    }).join('') + '</div>';
    html += '<div class="card"><div class="card-h"><h2>إكسيل لكل مخزن</h2></div><div class="card-b">' +
      '<div class="hint" style="margin-bottom:6px">لكل مخزن: تصدير أرصدته، نموذج جاهز، أو استيراد أرصدة (الكمية في الملف بتبقى الرصيد النهائي، والفرق بيتسجل تسوية).</div>' +
      whs.map(function (w) {
        return '<div class="set-row"><div class="grow"><div class="lbl">' + esc(w.code || '') + ' • ' + esc(w.name) + '</div></div>' +
          '<button class="btn sm" data-xl-wh="' + w.id + '" data-xl-act="export">تصدير</button>' +
          '<button class="btn sm" data-xl-wh="' + w.id + '" data-xl-act="template">نموذج</button>' +
          '<button class="btn sm" data-xl-wh="' + w.id + '" data-xl-act="import">استيراد</button></div>';
      }).join('') + '</div></div>';
    html += '<div class="card"><div class="card-h"><h2>حركة جديدة</h2></div><div class="card-b"><div class="btn-row">' +
      '<button class="btn gold" id="newTransfer">تحويل بين المخازن</button>' +
      '<button class="btn" id="whRebalance">نقل الأرصدة لمخازن الأصناف</button>' +
      '<button class="btn" id="whGoItems">أرصدة الأصناف</button>' +
      '</div>' +
      '<div class="hint" style="margin-top:6px">لو رصيد صنف متسجل في مخزن مش مخزنه (مثلًا زيت في المخزن الرئيسي)، الزرار ده ينقله لمخزنه الصح مرة واحدة — بحركة تحويل مسجلة وتقدر ترجّعها.</div>' +
      '</div></div>';
    html += '<div class="card"><div class="card-h"><h2>التحويلات</h2></div><div class="card-b tight">' +
      (transfers.length ? '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>رقم</th><th>التاريخ</th><th>من</th><th>إلى</th><th class="num">أصناف</th></tr></thead><tbody>' +
        transfers.map(function (t) {
          return '<tr data-tr="' + t.id + '"><td>' + esc(t.no) + '</td><td>' + C.fmtDate(t.date) + '</td>' +
            '<td class="wrap">' + esc(C.whName(db, t.fromWh)) + '</td><td class="wrap">' + esc(C.whName(db, t.toWh)) + '</td>' +
            '<td class="num">' + (t.items || []).length + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="empty">مفيش تحويلات</div>') + '</div></div>';
    html += Excel.bar('warehouses');
    main.innerHTML = html;
    onMain(main, function (e) {
      var xw = e.target.closest('[data-xl-wh]');
      if (xw) {
        var wid = xw.getAttribute('data-xl-wh');
        Excel.setWh(wid);
        var act = xw.getAttribute('data-xl-act');
        if (act === 'export') Excel.export('wh_stock');
        if (act === 'template') Excel.template('wh_stock');
        if (act === 'import') Excel.import('wh_stock');
        return;
      }
      var w = e.target.closest('[data-wh]');
      if (w) { openWarehouse(w.getAttribute('data-wh')); return; }
      var t = e.target.closest('[data-tr]');
      if (t) viewTransfer(t.getAttribute('data-tr'));
    });
    $('#newWh').onclick = function () { openWarehouse(null); };
    $('#newTransfer').onclick = function () { openTransfer(null); };
    $('#whRebalance').onclick = function () { openRebalance(); };
    $('#whGoItems').onclick = function () { go('#/items'); };
  }

  function openWarehouse(id) {
    var db = App.db, w = id ? C.whById(db, id) : null;
    var nextCode = (function () {
      var n = 1, code;
      do { code = 'WH-' + String(n).padStart(2, '0'); n++; }
      while (C.warehouses(db).some(function (x) { return x.code === code; }));
      return code;
    })();
    var body = '<div class="grid2">' +
      fld('كود المخزن', input('code', w ? (w.code || '') : nextCode), 'المخازن بتترتب بالكود') +
      fld('النوع', select('kind', Object.keys(C.WH_KINDS).map(function (k) { return [k, C.WH_KINDS[k]]; }), w ? w.kind : 'main')) +
      '</div>' +
      fld('اسم المخزن', input('name', w ? w.name : '', { ph: 'مثال: مخزن الزيوت' })) +
      '<div class="hint">المخزن الرئيسي هو الافتراضي لأي حركة من غير مخزن محدد.</div>';
    openModal(w ? 'تعديل مخزن' : 'مخزن جديد', body, {
      onSave: function (root) {
        var f = readForm(root);
        if (!f.name) { formErr(root, 'اكتب اسم المخزن', 'اسم المخزن مطلوب'); return false; }
        var dupW = C.dupCode(C.warehouses(db), f.code, w ? w.id : null);
        if (dupW) { formErr(root, 'كود المخزن ' + f.code + ' مستخدم بالفعل في «' + dupW.name + '» — غيّر الكود.', 'كود المخزن مكرر'); return false; }
        var obj = w || { id: C.uid('wh'), updatedAt: 1 };
        obj.code = (f.code || '').trim().toUpperCase() || obj.code || nextCode;
        obj.name = f.name; obj.kind = f.kind; obj.updatedAt = Date.now();
        if (!w) db.warehouses.push(obj);
        save(); toast('اتحفظ المخزن');
      },
      after: function (root) {
        if (w && C.warehouses(db).length > 1) {
          var b = document.createElement('button');
          b.className = 'btn danger block'; b.textContent = 'حذف المخزن'; b.style.marginTop = '8px';
          b.onclick = function () {
            var has = db.moves.some(function (m) { return m.wh === w.id && Math.abs(C.num(m.qty)) > 0; });
            confirmBox(has ? 'المخزن فيه حركات — الحذف هيخلي الحركات دي من غير مخزن. متأكد؟' : 'حذف المخزن؟', function () {
              db.warehouses = db.warehouses.filter(function (x) { return x.id !== w.id; });
              if (w.isDefault && db.warehouses[0]) db.warehouses[0].isDefault = true;
              save(); toast('اتحذف');
            });
          };
          root.querySelector('.sheet-b').appendChild(b);
          var def = document.createElement('button');
          def.className = 'btn block'; def.textContent = 'خليه المخزن الافتراضي'; def.style.marginTop = '8px';
          def.onclick = function () {
            db.warehouses.forEach(function (x) { x.isDefault = (x.id === w.id); });
            save(); toast('بقى الافتراضي');
          };
          root.querySelector('.sheet-b').appendChild(def);
        }
      }
    });
  }

  function openTransfer(id) {
    var db = App.db;
    var tr = id ? (db.transfers || []).find(function (x) { return x.id === id; }) : null;
    var whs = C.warehouses(db);
    var whOpts = nameOpts(whs, '— اختر المخزن —');
    function itemOptsFor(whId) {
      var w = whId ? C.whById(db, whId) : null;
      var list = db.items.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); })
        .filter(function (i) { return !w || C.whAllowsItem(db, w.id, i); });
      return nameOpts(list, '— صنف —');
    }
    var body = fld('رقم التحويل', autoInput('no', tr ? tr.no : C.peekNo(db, 'transfer', 'TR')), 'بيتولّد تلقائي') +
      '<div class="grid2">' +
      fld('من مخزن', select('fromWh', whOpts, tr ? tr.fromWh : C.defaultWhId(db))) +
      fld('إلى مخزن', select('toWh', whOpts, tr ? tr.toWh : C.whOfKind(db, 'finished'))) +
      '</div>' +
      fld('التاريخ', dateInput('date', tr ? tr.date : today())) +
      '<div class="field"><label>الأصناف</label><div class="lines" id="tLines"></div>' +
      '<button class="btn sm" id="addTLine" style="margin-top:8px">+ صنف</button></div>' +
      fld('ملاحظات', input('note', tr ? tr.note : '')) +
      '<div class="err" id="tErr"></div>';
    openModal(tr ? 'تحويل ' + tr.no : 'تحويل بين المخازن', body, {
      onSave: function (root) {
        var f = readForm(root);
        var items = $$('.trow', root).map(function (row) {
          var it = C.itemById(db, $('.tItem', row).value);
          return { itemId: it ? it.id : '', qty: C.toItemQty(it || {}, C.num($('.tQty', row).value), it ? it.unit : 'pc') };
        }).filter(function (l) { return l.itemId && l.qty; });
        var obj = tr ? Object.assign({}, tr) : { id: C.uid('trn') };
        obj.no = (f.no || '').trim() || (tr ? tr.no : '');
        obj.fromWh = f.fromWh; obj.toWh = f.toWh; obj.date = f.date; obj.items = items; obj.note = f.note;
        var res = C.saveTransfer(db, obj);
        if (res.error) { $('#tErr', root).textContent = res.error; return false; }
        save(); toast('اتعمل التحويل ' + res.transfer.no);
      },
      after: function (root) {
        var box = $('#tLines', root);
        function add(line) {
          var row = document.createElement('div');
          row.className = 'line-row trow';
          row.style.gridTemplateColumns = '1fr 90px 26px';
          row.innerHTML = select('tItem', itemOptsFor($('[name=fromWh]', root).value), line ? line.itemId : '') +
            '<input class="tQty num-in" inputmode="decimal" value="' + (line ? C.qty(line.qty) : '1') + '">' +
            '<button class="del" type="button">×</button>';
          box.appendChild(row);
          $('.del', row).onclick = function () { row.remove(); };
        }
        $('#addTLine', root).onclick = function () { add(null); };
        var fromEl = $('[name=fromWh]', root);
        if (fromEl) fromEl.addEventListener('change', function () {
          var opts = itemOptsFor(fromEl.value);
          $$('.tItem', root).forEach(function (sel) {
            var cur = sel.value;
            sel.innerHTML = opts.map(function (o) {
              return '<option value="' + esc(o[0]) + '"' + (o[2] ? ' data-q="' + esc(o[2]) + '"' : '') + '>' + esc(o[1]) + '</option>';
            }).join('');
            sel.value = cur;
            var inp = comboInputFor(sel), op = sel.options[sel.selectedIndex];
            if (inp && op) inp.value = op.textContent;
          });
        });
        if (tr && tr.items) tr.items.forEach(add); else add(null);
      }
    });
  }

  function openRebalance() {
    var db = App.db;
    var plan = C.rebalancePlan(db);
    if (!plan.length) {
      alertPanel('مفيش حاجة تتنقل', 'كل الأرصدة في مخازن أصنافها الصح — مفيش صنف رصيده متسجل في مخزن مش مخزنه.');
      return;
    }
    var rows = plan.map(function (p) {
      return '<tr><td class="wrap">' + esc(p.name) + '</td><td class="num">' + C.qty(p.qty) + ' ' + esc(C.unitLabel(p.unit)) + '</td>' +
        '<td class="wrap">' + esc(p.fromNames.join(' + ')) + '</td><td class="wrap"><b>' + esc(p.homeName) + '</b></td></tr>';
    }).join('');
    var body = '<div class="hint" style="margin-bottom:8px">هينقل رصيد كل صنف من أي مخزن تاني لمخزن الصنف الصح، بحركة تحويل مسجلة برقم — وتقدر ترجّعها.</div>' +
      '<div class="tbl-wrap" style="max-height:46vh;overflow:auto"><table class="tbl"><thead><tr><th>الصنف</th><th class="num">الكمية</th><th>من</th><th>إلى</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    openModal('نقل الأرصدة لمخازن الأصناف', body, {
      okText: 'انقل ' + plan.length + ' صنف',
      onSave: function () {
        var res = C.rebalanceToItemWhs(db);
        save();
        var ids = (res.transfers || []).map(function (t) { return t.id; });
        var sum = '<div style="margin-bottom:8px">اتنقل <b>' + res.moved + '</b> صنف في <b>' + (res.transfers || []).length + '</b> تحويل.</div>' +
          '<div class="tbl-wrap" style="max-height:40vh;overflow:auto"><table class="tbl"><thead><tr><th>رقم التحويل</th><th>من</th><th>إلى</th><th class="num">أصناف</th></tr></thead><tbody>' +
          (res.transfers || []).map(function (t) {
            return '<tr><td>' + esc(t.no) + '</td><td>' + esc(C.whName(db, t.fromWh)) + '</td><td>' + esc(C.whName(db, t.toWh)) + '</td><td class="num">' + (t.items || []).length + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<div class="btn-row" style="margin-top:10px"><button class="btn danger" data-undo>تراجع</button>' +
          '<button class="btn" data-items>افتح المخزون</button></div>';
        openModal('تم نقل الأرصدة', sum, {
          actions: false,
          after: function (root) {
            root.addEventListener('click', function (e) {
              if (e.target.hasAttribute('data-undo')) {
                C.undoRebalance(db, ids); save(); toast('اترجع النقل — الأرصدة رجعت زي ما كانت');
              }
              if (e.target.hasAttribute('data-items')) { go('#/items'); }
            });
          }
        });
        toast('اتنقلت الأرصدة');
      }
    });
  }

  function viewTransfer(id) {
    var db = App.db;
    var t = (db.transfers || []).find(function (x) { return x.id === id; });
    if (!t) return;
    var rows = (t.items || []).map(function (l) {
      var it = C.itemById(db, l.itemId) || {};
      return '<tr><td class="wrap">' + esc(it.name || '') + '</td><td class="num">' + C.qtyLabel(it, l.qty) + '</td></tr>';
    }).join('');
    var body = '<div style="margin-bottom:8px">' + C.fmtDate(t.date) + ' • من <b>' + esc(C.whName(db, t.fromWh)) + '</b> إلى <b>' + esc(C.whName(db, t.toWh)) + '</b></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الصنف</th><th class="num">الكمية</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (t.note ? '<div class="hint">' + esc(t.note) + '</div>' : '') +
      '<div class="btn-row" style="margin-top:10px"><button class="btn danger" data-del>حذف التحويل</button></div>';
    openModal('تحويل ' + t.no, body, {
      actions: false,
      after: function (root) {
        root.addEventListener('click', function (e) {
          if (e.target.hasAttribute('data-del')) {
            confirmBox('حذف التحويل ' + esc(t.no) + '؟ الأصناف هترجع لمخزنها.', function () {
              C.deleteTransfer(db, t.id); save(); toast('اتحذف');
            });
          }
        });
      }
    });
  }

  /* ============================================================
     تشغيل
     ============================================================ */
  function boot() {
    App.db = load();
    try {
      App.whFilter = localStorage.getItem('mazag_wh_filter') || null;
    } catch (e) {}
    if (window.caches && caches.keys) {
      caches.keys().then(function (ks) {
        var c = ks.filter(function (k) { return k.indexOf('mazag-acc-') === 0; })[0];
        if (c) window.__cacheName = c;
      }).catch(function () {});
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(function (reg) {
        if (reg.waiting) toast('فيه نسخة جديدة — من الإعدادات اضغط «تحديث التطبيق»');
      }).catch(function () {});
    }
    if (!App.period) App.period = { from: C.monthStart(today()), to: today() };
    window.addEventListener('hashchange', route);
    function runSync() {
      if (!window.Sync.enabled()) { go('#/settings'); toast('ظبط المزامنة من الإعدادات'); return; }
      var el = $('#syncState'); if (el) el.textContent = 'بينزل…';
      window.Sync.sync(App.db).then(function (r) {
        if (!r.error) render();
      });
    }
    var bs = $('#btnSync');
    if (bs) bs.onclick = runSync;
    var badge = $('#syncState');
    if (badge) { badge.style.cursor = 'pointer'; badge.title = 'مزامنة الآن'; badge.onclick = runSync; }
    if (window.Sync) window.Sync.onState(function (st) { updateSyncBadge(); var m = $('#syncMsg'); if (m) m.textContent = st.msg; });
    App.onSynced = function (total, dups, info) {
      try { backfillCodes(App.db); } catch (e) {}
      if (info) toast('نزل ' + info.down + ' • طلع ' + info.up + ' • ' + new Date(info.at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
      render();
      if (dups && dups.length) {
        alertPanel('المزامنة تمت بس فيه تكرار محتاج مراجعة',
          dups.slice(0, 8).join('\n') + '\n\nده بيحصل لو جهازين أنشأوا نفس الرقم قبل ما يتزامنوا. غيّر رقم واحد منهم من شاشته.');
      }
    };
    var vc = $('#verChip');
    if (vc) { vc.textContent = 'v' + C.VERSION; vc.title = 'إصدار التطبيق'; }
    route();
    if (window.Sync && window.Sync.enabled()) window.Sync.sync(App.db);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
