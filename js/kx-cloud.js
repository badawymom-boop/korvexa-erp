/* =========================================================
   Korvexa Cloud ERP v11 — kx-cloud.js
   Cloud sync engine (Supabase via plain REST — no SDK):
   - Owner enters project URL + anon key + Supabase email/pass
     once per device (stored in localStorage).
   - Platform stores (pt_users/tenants/subInv/pset) sync to a
     single JSONB table `kx_cloud` protected by RLS (auth-only).
   - Tenant workspaces sync as full snapshots (document row).
   - Passwords are never sent: only PBKDF2 hashes travel.
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const Cloud = (KX.Cloud = {});
  const CFG_KEY = 'kx_cloud_cfg';
  const TABLE = 'kx_cloud';
  const MAX_BODY = 4 * 1024 * 1024; // 4MB safety limit per request

  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch (e) { cfg = null; }
  let token = null; // { access_token, expires_at }

  /* ---------- config ---------- */
  Cloud.configured = function () { return !!(cfg && cfg.url && cfg.key && cfg.email && cfg.pass); };
  Cloud.getCfg = function () { return cfg ? { url: cfg.url, email: cfg.email, hasPass: !!cfg.pass } : null; };

  Cloud.saveCfg = function (url, key, email, pass) {
    cfg = {
      url: String(url || '').trim().replace(/\/+$/, ''),
      key: String(key || '').trim(),
      email: String(email || '').trim(),
      pass: String(pass || '')
    };
    if (!/^https:\/\/.+/.test(cfg.url)) throw new Error('رابط المشروع يجب أن يبدأ بـ https://');
    if (!cfg.key || !cfg.email || !cfg.pass) throw new Error('أكمل كل الحقول: الرابط والمفتاح والبريد وكلمة مرور Supabase');
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    token = null;
    return true;
  };

  Cloud.clearCfg = function () {
    cfg = null; token = null;
    localStorage.removeItem(CFG_KEY);
    return true;
  };

  /* ---------- helpers ---------- */
  Cloud.withTimeout = function (promise, ms) {
    return Promise.race([
      promise,
      new Promise(function (_, rej) { setTimeout(function () { rej(new Error('انتهت مهلة الاتصال بالسحابة — تأكد من الإنترنت وبيانات المشروع')); }, ms || 10000); })
    ]);
  };

  async function readErr(res) {
    let msg = 'HTTP ' + res.status;
    try {
      const j = await res.json();
      msg = (j && (j.message || j.error_description || j.error || j.msg)) || msg;
      if (res.status === 404 || /relation .* does not exist|Could not find the table/i.test(msg)) {
        msg = 'جدول kx_cloud غير موجود في مشروعك — نفّذ سكربت SQL من ملف SUPABASE-SETUP.md أولاً';
      }
      if (res.status === 401 || /Invalid API key|invalid_credentials|Email not confirmed/i.test(msg)) {
        msg = 'رفض Supabase البيانات: تأكد من مفتاح anon والبريد وكلمة المرور (وعمل تأكيد البريد أو إيقاف Confirm email من إعدادات Auth)';
      }
    } catch (e) { /* keep default */ }
    return new Error(msg);
  }

  /* ---------- auth (GoTrue) ---------- */
  Cloud.auth = async function (force) {
    if (!Cloud.configured()) throw new Error('السحابة غير مهيأة — أدخل بيانات المشروع من تبويب السحابة');
    if (token && !force && token.expires_at > Date.now() + 60000) return token;
    const res = await fetch(cfg.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': cfg.key },
      body: JSON.stringify({ email: cfg.email, password: cfg.pass })
    });
    if (!res.ok) throw await readErr(res);
    const j = await res.json();
    if (!j.access_token) throw new Error('لم يصل رمز الدخول من Supabase');
    token = { access_token: j.access_token, expires_at: Date.now() + ((j.expires_in || 3600) - 60) * 1000 };
    return token;
  };

  /* ---------- REST core ---------- */
  async function rest(method, qs, body, prefer) {
    const t = await Cloud.auth();
    const res = await fetch(cfg.url + '/rest/v1/' + TABLE + (qs || ''), {
      method: method,
      headers: {
        'apikey': cfg.key,
        'Authorization': 'Bearer ' + t.access_token,
        'Content-Type': 'application/json',
        'Prefer': prefer || 'resolution=merge-duplicates,return=minimal'
      },
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) throw await readErr(res);
    if (method === 'GET') return res.json();
    return true;
  }

  function rowKey(r) {
    return String(r.id || r.key || r.token || r.code || ('x_' + Math.random().toString(36).slice(2, 10)));
  }

  /* ---------- platform stores sync ---------- */
  const PSTORES = ['pt_users', 'tenants', 'subInv', 'pset'];

  Cloud.pullStore = async function (store) {
    const rows = await rest('GET', '?store=eq.' + encodeURIComponent(store) + '&select=data,id');
    return (rows || []).map(function (r) { return r.data; }).filter(Boolean);
  };

  /** Replace cloud rows of the platform stores with local data. Returns row count. */
  Cloud.pushPlatform = async function () {
    const payload = [];
    for (const s of PSTORES) {
      const rows = await KX.SAAS.PDB.all(s);
      rows.forEach(function (r) { payload.push({ store: s, id: rowKey(r), data: r }); });
    }
    const json = JSON.stringify(payload);
    if (json.length > MAX_BODY) throw new Error('حجم البيانات كبير جداً لطل واحد — راجع دليل الإعداد');
    await rest('DELETE', '?store=in.(' + PSTORES.join(',') + ')');
    if (payload.length) await rest('POST', '?on_conflict=store,id', payload);
    return payload.length;
  };

  /** Pull platform stores from cloud into local IndexedDB (cloud wins, non-destructive if cloud empty). */
  Cloud.pullPlatform = async function () {
    const pulled = {};
    let any = false;
    for (const s of PSTORES) {
      pulled[s] = await Cloud.pullStore(s);
      if (pulled[s].length) any = true;
    }
    if (!any) return false; // cloud not seeded yet — keep local data
    const PDB = KX.SAAS.PDB;
    await PDB.open();
    for (const s of PSTORES) {
      if (!pulled[s].length) continue;
      await PDB.clear(s);
      await PDB.bulk(s, pulled[s]);
    }
    return true;
  };

  /* ---------- tenant workspace snapshots ---------- */
  Cloud.listSnapshots = async function () {
    const rows = await rest('GET', '?store=like.' + encodeURIComponent('tenant:*') + '&select=store,data');
    return (rows || []).map(function (r) {
      const code = String(r.store || '').slice('tenant:'.length);
      const d = r.data || {};
      return { code: code, exportedAt: d.exportedAt || '', version: d.version || '', size: JSON.stringify(d).length };
    }).sort(function (a, b) { return a.code.localeCompare(b.code); });
  };

  Cloud.pushTenantSnapshot = async function (tenant) {
    const prev = KX.DB.currentName();
    await KX.DB.use(tenant.dbName);
    const backup = await KX.DB.backup();
    if (prev && prev !== tenant.dbName) await KX.DB.use(prev);
    if (JSON.stringify(backup).length > MAX_BODY) throw new Error('بيانات المنشأة كبيرة جداً للنسخة السحابية الواحدة — استخدم النسخ الاحتياطي اليدوي (ملف JSON) من إعدادات النظام');
    await rest('POST', '?on_conflict=store,id', [{ store: 'tenant:' + tenant.code, id: 'snapshot', data: backup }]);
    return true;
  };

  Cloud.pullTenantSnapshot = async function (tenant) {
    const rows = await Cloud.pullStore('tenant:' + tenant.code);
    if (!rows.length) throw new Error('لا توجد نسخة سحابية للمنشأة ' + tenant.code);
    const prev = KX.DB.currentName();
    await KX.DB.use(tenant.dbName);
    try {
      await KX.DB.restore(rows[0]);
    } finally {
      if (prev && prev !== tenant.dbName) await KX.DB.use(prev);
    }
    return true;
  };

  Cloud.deleteSnapshot = async function (code) {
    await rest('DELETE', '?store=eq.' + encodeURIComponent('tenant:' + code));
    return true;
  };

  /* ---------- diagnostics ---------- */
  Cloud.test = async function () {
    await Cloud.auth(true);
    await rest('GET', '?select=store&limit=1', null, 'return=minimal');
    return true;
  };

  /** Silent best-effort sync used on page load (never blocks login UI for long). */
  Cloud.quietPull = async function () {
    if (!Cloud.configured()) return false;
    try {
      await Cloud.withTimeout(Cloud.pullPlatform(), 9000);
      return true;
    } catch (e) { console.warn('[cloud] quiet pull skipped:', e.message); return false; }
  };
})();
