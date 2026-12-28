/* ============================================================
   مزاج — المزامنة بين الموبايل واللاب عبر ريبو GitHub خاص
   (نفس أسلوب برنامج التخليص: مجاني بالكامل، أوفلاين أول)
   ============================================================ */
(function (root) {
  'use strict';

  var COLLS = ['accounts', 'entries', 'invoices', 'items', 'moves', 'parties', 'payments', 'cash', 'recipes', 'productions', 'warehouses', 'transfers', 'tombstones', 'settings'];
  var state = { busy: false, msg: 'محلي', last: 0, error: '' };
  var listeners = [];

  function cfg() {
    var db = root.App && root.App.db;
    var s = (db && db.settings && db.settings.sync) || {};
    return {
      owner: s.owner || 'mazagperfume-collab',
      repo: s.repo || 'mazag-accounting-data',
      branch: s.branch || 'main',
      token: s.token || ''
    };
  }
  function enabled() { return !!cfg().token; }
  function setMsg(m, err) { state.msg = m; state.error = err ? m : ''; listeners.forEach(function (f) { f(state); }); }
  function onState(f) { listeners.push(f); f(state); }

  function b64encode(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64decode(b64) {
    var bin = atob(String(b64).replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function api(path, opts) {
    var c = cfg();
    opts = opts || {};
    var headers = {
      'Authorization': 'Bearer ' + c.token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (opts.body) headers['Content-Type'] = 'application/json';
    return fetch('https://api.github.com' + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      if (res.status === 404) return { notFound: true };
      return res.text().then(function (t) {
        var data = {};
        try { data = t ? JSON.parse(t) : {}; } catch (e) { data = { raw: t }; }
        if (!res.ok) {
          var msg = data.message || ('HTTP ' + res.status);
          if (res.status === 401) msg = 'التوكن مرفوض (401) — راجع التوكن في الإعدادات';
          if (res.status === 403) msg = 'صلاحيات ناقصة أو تعدّيت الحد (403): ' + msg;
          if (res.status === 409) msg = 'تعارض في النسخة (409) — جرّب تاني';
          throw new Error(msg);
        }
        return data;
      });
    });
  }

  function filePath(coll) { return 'db/' + coll + '.json'; }

  /* ---------- دمج السجلات ---------- */
  function mergeList(local, remote, coll) {
    var byId = {};
    (local || []).forEach(function (r) { if (r && r.id) byId[r.id] = r; });
    var added = 0, updated = 0;
    (remote || []).forEach(function (r) {
      if (!r || !r.id) return;
      var cur = byId[r.id];
      if (!cur) { byId[r.id] = r; added++; }
      else if ((r.updatedAt || 0) > (cur.updatedAt || 0)) { byId[r.id] = r; updated++; }
    });
    var out = Object.keys(byId).map(function (k) { return byId[k]; });
    if (coll !== 'settings') out = out.filter(function (r) { return !r.deleted; });
    return { list: out, added: added, updated: updated };
  }

  /* ---------- الحذف والمجاميع والترقيم بعد الدمج ---------- */
  function applyTombstones(db) {
    var tombs = db.tombstones || [];
    var removed = 0;
    tombs.forEach(function (t) {
      if (!t || !t.coll || !t.recId) return;
      var list = db[t.coll];
      if (!Array.isArray(list)) return;
      var before = list.length;
      db[t.coll] = list.filter(function (r) { return !(r && r.id === t.recId); });
      removed += before - db[t.coll].length;
    });
    return removed;
  }

  // بعد الدمج: نرفّع عدّادات الترقيم لفوق آخر رقم موجود في أي جهاز
  function recount(db) {
    function maxNum(arr) {
      var m = 0;
      (arr || []).forEach(function (r) {
        var no = String((r && r.no) || '');
        var tail = no.split('-').pop();
        var n = parseInt(String(tail).replace(/\D/g, ''), 10);
        if (n > m) m = n;
      });
      return m;
    }
    db.counters = db.counters || {};
    function bump(kind, arr) {
      var m = maxNum(arr);
      if (m > (db.counters[kind] || 0)) db.counters[kind] = m;
    }
    var byType = {};
    (db.invoices || []).forEach(function (i) { (byType[i.type] = byType[i.type] || []).push(i); });
    Object.keys(byType).forEach(function (t) { bump(t, byType[t]); });
    bump('entry', db.entries);
    bump('pay', db.payments);
    bump('transfer', db.transfers);
    bump('production', db.productions);
  }

  // تكرارات بعد الدمج (جهازين أنشأوا نفس الرقم) — بننبّه بدل ما نغيّر رقم مستند مطبوع
  function findDups(db) {
    var out = [];
    function scan(arr, key, label) {
      var seen = {};
      (arr || []).forEach(function (r) {
        var v = String((r && r[key]) || '').trim().toUpperCase();
        if (!v) return;
        (seen[v] = seen[v] || []).push(r);
      });
      Object.keys(seen).forEach(function (v) {
        if (seen[v].length > 1) {
          out.push(label + ' ' + v + ' متكرر ' + seen[v].length + ' مرات');
        }
      });
    }
    scan(db.invoices, 'no', 'رقم فاتورة');
    scan(db.items, 'code', 'كود صنف');
    scan(db.accounts, 'code', 'كود حساب');
    return out;
  }

  /* ---------- سحب ---------- */
  function pull(db) {
    var c = cfg();
    var results = { added: 0, updated: 0 };
    return Promise.all(COLLS.map(function (coll) {
      return api('/repos/' + c.owner + '/' + c.repo + '/contents/' + filePath(coll) + '?ref=' + c.branch)
        .then(function (res) {
          if (res.notFound) return null;
          var text = b64decode(res.content || '');
          var remote = JSON.parse(text);
          if (coll === 'settings') {
            var local = db.settings || {};
            var rem = Array.isArray(remote) ? remote[0] : remote;
            if (rem && (rem.updatedAt || 0) > (local.updatedAt || 0)) {
              var keepSync = local.sync;
              db.settings = Object.assign({}, local, rem);
              db.settings.sync = keepSync; // توكن كل جهاز بيفضل محلي
              results.updated++;
            }
            return null;
          }
          var m = mergeList(db[coll] || [], remote, coll);
          db[coll] = m.list;
          results.added += m.added; results.updated += m.updated;
          return null;
        })
        .catch(function (e) { results.error = e.message; });
    })).then(function () {
      results.removed = applyTombstones(db);
      recount(db);
      results.dups = findDups(db);
      return results;
    });
  }

  /* ---------- دفع ---------- */
  function push(db) {
    var c = cfg();
    var results = { pushed: 0 };
    var chain = Promise.resolve();
    COLLS.forEach(function (coll) {
      chain = chain.then(function () {
        var payload;
        if (coll === 'settings') {
          var s = Object.assign({}, db.settings || {});
          delete s.sync; // التوكن لا يطلع على GitHub
          payload = JSON.stringify(s, null, 1);
        } else {
          payload = JSON.stringify(db[coll] || [], null, 1);
        }
        var path = '/repos/' + c.owner + '/' + c.repo + '/contents/' + filePath(coll);
        return api(path + '?ref=' + c.branch).then(function (cur) {
          var sha = cur && cur.sha ? cur.sha : null;
          if (sha && cur.content) {
            var remoteText = b64decode(cur.content);
            if (remoteText === payload) return null; // مفيش تغيير
          }
          var body = {
            message: 'مزامنة ' + coll + ' — ' + new Date().toLocaleString('ar-EG'),
            content: b64encode(payload),
            branch: c.branch
          };
          if (sha) body.sha = sha;
          return api(path, { method: 'PUT', body: body }).then(function () { results.pushed++; });
        });
      }).catch(function (e) { results.error = e.message; });
    });
    return chain.then(function () { return results; });
  }

  function sync(db) {
    if (!enabled()) { setMsg('المزامنة مش متظبطة'); return Promise.resolve({ skipped: true }); }
    if (state.busy) return Promise.resolve({ busy: true });
    state.busy = true;
    setMsg('جاري المزامنة…');
    return pull(db)
      .then(function (r1) {
        return push(db).then(function (r2) {
          var total = (r1.added || 0) + (r1.updated || 0);
          state.last = Date.now();
          var msg = 'متزامن ' + new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
          if (total) msg += ' • ' + total + ' تحديث';
          if (r1.error || r2.error) setMsg('خطأ: ' + (r1.error || r2.error), true);
          else setMsg(msg);
          state.busy = false;
          var dups = r1.dups || [];
          if (root.App && root.App.onSynced) root.App.onSynced(total, dups);
          return { added: r1.added, updated: r1.updated, pushed: r2.pushed, removed: r1.removed, dups: dups };
        });
      })
      .catch(function (e) {
        state.busy = false;
        setMsg('خطأ: ' + e.message, true);
        return { error: e.message };
      });
  }

  /* ---------- اختبار الاتصال ---------- */
  function test(c) {
    var old = cfg();
    var probe = {
      owner: c.owner, repo: c.repo, branch: c.branch, token: c.token
    };
    var saved = root.App.db.settings.sync;
    root.App.db.settings.sync = probe;
    return api('/repos/' + c.owner + '/' + c.repo).then(function (r) {
      root.App.db.settings.sync = saved;
      if (r.notFound) return { ok: false, msg: 'الريبو مش موجود: ' + c.owner + '/' + c.repo };
      return { ok: true, msg: 'اتصال تمام — ' + (r.full_name || c.repo), private: r.private };
    }).catch(function (e) {
      root.App.db.settings.sync = saved;
      return { ok: false, msg: e.message };
    });
  }

  root.Sync = { sync: sync, pull: pull, push: push, enabled: enabled, onState: onState, state: state, test: test, cfg: cfg };
})(typeof window !== 'undefined' ? window : globalThis);
