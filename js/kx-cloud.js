/* ============================================================================
   Korvexa Cloud ERP v12 — Production Hybrid Cloud & Relational Sync Engine
   Configured for: https://gbmblmkgbipyrbokdrdb.supabase.co
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const Cloud = (KX.Cloud = {});

  const DEFAULT_URL = 'https://gbmblmkgbipyrbokdrdb.supabase.co';
  const DEFAULT_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdibWJsbWtnYmlweXJib2tkcmRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0NTQyMDYsImV4cCI6MjExNDAzMDIwNn0.6tEgWaKgPJv4HBrC_cwy3IsgVAtxHyZ9VtaojV_y4e8';

  const CFG_KEY = 'kx_cloud_cfg';
  const SESSION_KEY = 'kx_sb_session';

  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch (e) { cfg = null; }
  if (!cfg || !cfg.url || !cfg.key) {
    cfg = { url: DEFAULT_URL, key: DEFAULT_ANON_KEY };
  }

  let sbSession = null;
  try { sbSession = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { sbSession = null; }

  /* ---------- Configuration ---------- */
  Cloud.getUrl = function () { return (cfg && cfg.url) || DEFAULT_URL; };
  Cloud.getKey = function () { return (cfg && cfg.key) || DEFAULT_ANON_KEY; };
  Cloud.configured = function () { return !!(Cloud.getUrl() && Cloud.getKey()); };
  Cloud.getCfg = function () { return cfg ? { url: cfg.url, email: cfg.email || '', hasPass: !!cfg.pass } : null; };

  Cloud.saveCfg = function (url, key, email, pass) {
    cfg = {
      url: String(url || DEFAULT_URL).trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, ''),
      key: String(key || DEFAULT_ANON_KEY).trim(),
      email: String(email || '').trim(),
      pass: String(pass || '')
    };
    localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    return true;
  };

  Cloud.clearCfg = function () {
    cfg = { url: DEFAULT_URL, key: DEFAULT_ANON_KEY };
    sbSession = null;
    localStorage.removeItem(CFG_KEY);
    localStorage.removeItem(SESSION_KEY);
    return true;
  };

  /* ---------- Error Handling ---------- */
  async function parseError(res) {
    let msg = 'HTTP ' + res.status;
    try {
      const j = await res.json();
      msg = (j && (j.message || j.error_description || j.error || j.msg)) || msg;
      if (/Invalid login credentials/i.test(msg)) msg = 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
      if (/User already registered/i.test(msg)) msg = 'هذا البريد الإلكتروني مسجل بالفعل';
      if (/Email not confirmed/i.test(msg)) msg = 'يرجى تأكيد البريد الإلكتروني أولاً';
    } catch (e) { /* ignore */ }
    return new Error(msg);
  }

  /* ---------- Self-Service Tenant Authentication (Production SaaS) ---------- */
  function saveSession(data, tenantInfo) {
    sbSession = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      user: data.user,
      tenant: tenantInfo || (sbSession && sbSession.tenant) || null,
      expires_at: Date.now() + ((data.expires_in || 3600) - 60) * 1000
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(sbSession));
    return sbSession;
  }

  Cloud.getSession = function () { return sbSession; };

  /** 1. تسجيل منشأة جديدة بالكامل في Supabase وتأسيس شجرة الحسابات والعملات */
  Cloud.signupTenant = async function ({ companyAr, companyEn, ownerName, email, password, country, currency, lang }) {
    const url = Cloud.getUrl(), key = Cloud.getKey();

    // أ) إنشاء مستخدم في Supabase Auth
    const res = await fetch(url + '/auth/v1/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': key },
      body: JSON.stringify({
        email: email.trim(),
        password: password,
        data: { full_name: ownerName, company_name: companyAr }
      })
    });
    if (!res.ok) throw await parseError(res);
    const authData = await res.json();
    if (!authData.access_token) {
      throw new Error('تم إنشاء الحساب، يرجى التحقق من إعدادات Auth في Supabase.');
    }

    // ب) استدعاء دالة RPC لتأسيس المنشأة وشجرة الحسابات والعملات تلقائياً
    const rpcRes = await fetch(url + '/rest/v1/rpc/register_new_tenant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': key,
        'Authorization': 'Bearer ' + authData.access_token
      },
      body: JSON.stringify({
        p_company_name_ar: companyAr,
        p_company_name_en: companyEn || companyAr,
        p_owner_name: ownerName,
        p_country_code: country || 'EG',
        p_base_currency: currency || 'EGP',
        p_default_lang: lang || 'ar'
      })
    });
    if (!rpcRes.ok) throw await parseError(rpcRes);
    const tenantId = await rpcRes.json();

    // ج) جلب بيانات المنشأة كاملة وحفظ الجلسة
    saveSession(authData, { id: tenantId });
    const tenant = await Cloud.fetchMyTenant();
    saveSession(authData, tenant);
    return sbSession;
  };

  /** 2. تسجيل دخول مستخدم إلى منشأته */
  Cloud.loginUser = async function (email, password) {
    const res = await fetch(Cloud.getUrl() + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': Cloud.getKey() },
      body: JSON.stringify({ email: email.trim(), password: password })
    });
    if (!res.ok) throw await parseError(res);
    const authData = await res.json();
    saveSession(authData, null);
    const tenant = await Cloud.fetchMyTenant();
    saveSession(authData, tenant);
    return sbSession;
  };

  Cloud.logoutUser = function () {
    sbSession = null;
    localStorage.removeItem(SESSION_KEY);
  };

  /** تجديد التوكن تلقائياً عند انتهاء صلاحيته */
  async function ensureToken() {
    if (sbSession && sbSession.access_token) {
      if (sbSession.expires_at > Date.now() + 30000) return sbSession.access_token;
      if (sbSession.refresh_token) {
        const res = await fetch(Cloud.getUrl() + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'apikey': Cloud.getKey() },
          body: JSON.stringify({ refresh_token: sbSession.refresh_token })
        });
        if (res.ok) {
          const refreshed = await res.json();
          saveSession(refreshed, sbSession.tenant);
          return sbSession.access_token;
        }
      }
    }
    throw new Error('انتهت الجلسة، يرجى تسجيل الدخول مرة أخرى');
  }

  /* ---------- Relational PostgreSQL API (Production Tables) ---------- */
  Cloud.table = function (tableName) {
    async function req(method, query, body, prefer) {
      const token = await ensureToken();
      const res = await fetch(Cloud.getUrl() + '/rest/v1/' + tableName + (query || ''), {
        method: method,
        headers: {
          'apikey': Cloud.getKey(),
          'Authorization': 'Bearer ' + token,
          'Content-Type': 'application/json',
          'Prefer': prefer || 'return=representation'
        },
        body: body ? JSON.stringify(body) : undefined
      });
      if (!res.ok) throw await parseError(res);
      if (res.status === 204) return null;
      return res.json();
    }

    return {
      select: (qs = '?select=*') => req('GET', qs),
      insert: (rows) => req('POST', '', rows),
      upsert: (rows, conflictCol) => req('POST', conflictCol ? `?on_conflict=${conflictCol}` : '', rows, 'resolution=merge-duplicates,return=representation'),
      update: (matchQs, patch) => req('PATCH', matchQs, patch),
      remove: (matchQs) => req('DELETE', matchQs, null, 'return=minimal')
    };
  };

  /** جلب بيانات المنشأة الحالية للمستخدم المسجل */
  Cloud.fetchMyTenant = async function () {
    const rows = await Cloud.table('tenants').select('?select=*&limit=1');
    return (rows && rows[0]) || null;
  };

  /** جلب العملات وأسعار الصرف الخاصة بالمنشأة */
  Cloud.fetchCurrencies = async function () {
    return Cloud.table('currencies').select('?select=*&order=is_base.desc,code.asc');
  };

  /** مزامنة البيانات الأساسية من السحابة إلى IndexedDB المحلي عند فتح التطبيق */
  Cloud.syncWorkspaceDown = async function () {
    if (!sbSession || !sbSession.tenant) return false;
    const tenant = sbSession.tenant;

    await KX.DB.saveSettings({
      companyName: tenant.name_ar || tenant.name_en,
      taxNo: tenant.tax_number || '',
      currency: tenant.base_currency || 'EGP',
      country: tenant.country_code || 'EG'
    });

    const [accounts, partners, products] = await Promise.all([
      Cloud.table('accounts').select('?select=*&order=code.asc'),
      Cloud.table('partners').select('?select=*'),
      Cloud.table('products').select('?select=*')
    ]);

    if (accounts && accounts.length) {
      await KX.DB.bulk('accounts', accounts.map(a => ({
        id: a.id, code: a.code, name: a.name_ar, nameEn: a.name_en,
        type: a.type, currency: a.currency_code, balance: Number(a.balance || 0),
        active: true, system: a.is_system
      })));
    }
    if (partners && partners.length) {
      await KX.DB.bulk('partners', partners.map(p => ({
        id: p.id, kind: p.type, code: p.code || '', name: p.name,
        phone: p.phone || '', email: p.email || '', taxNo: p.tax_number || '',
        address: p.address || '', currency: p.currency_code, balance: Number(p.balance || 0), active: true
      })));
    }
    if (products && products.length) {
      await KX.DB.bulk('products', products.map(pr => ({
        id: pr.id, code: pr.sku || pr.barcode || '', barcode: pr.barcode || '',
        name: pr.name_ar, nameEn: pr.name_en || '', unit: pr.unit,
        cost: Number(pr.cost_price || 0), price: Number(pr.sale_price || 0),
        taxRate: Number(pr.tax_rate || 0), qty: { wh_main: Number(pr.stock_qty || 0) },
        minQty: Number(pr.min_stock || 0), active: true
      })));
    }
    return true;
  };

  /* ---------- Diagnostics ---------- */
  Cloud.test = async function () {
    const res = await fetch(Cloud.getUrl() + '/rest/v1/', {
      headers: { 'apikey': Cloud.getKey() }
    });
    if (!res.ok) throw new Error('فشل الاتصال بخادم Supabase');
    return true;
  };
  Cloud.quietPull = async function () { return false; };
     /* ---------- Team Management & User Profile Updates ---------- */

  /** 1. جلب بيانات العضو الحالي (صلاحياته + هل يجب عليه تغيير كلمة المرور) */
  Cloud.fetchMyMemberProfile = async function () {
    if (!sbSession || !sbSession.user) return null;
    const rows = await Cloud.table('tenant_users').select(`?select=*&auth_user_id=eq.${sbSession.user.id}&limit=1`);
    return (rows && rows[0]) || null;
  };

  /** 2. إضافة مستخدم جديد للمنشأة وتوليد كلمة مرور افتراضية وإرسال دعوة لبريده */
  Cloud.inviteMember = async function ({ fullName, email, role, permissions }) {
    const url = Cloud.getUrl(), key = Cloud.getKey();
    const adminToken = await ensureToken(); // توكن المدير الحالي

    // توليد كلمة مرور افتراضية قوية وسهلة القراءة (مثل: Kx#849201)
    const tempPassword = 'Kx#' + Math.floor(100000 + Math.random() * 900000);

    // إنشاء حساب للمستخدم في Supabase Auth
    const res = await fetch(url + '/auth/v1/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': key },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password: tempPassword,
        data: { full_name: fullName, invited_by: sbSession.user.email }
      })
    });
    if (!res.ok) throw await parseError(res);
    const newAuth = await res.json();
    const newUserId = newAuth.user && newAuth.user.id;
    if (!newUserId) throw new Error('تعذر إنشاء حساب المستخدم السحابي');

    // ربط المستخدم بمنشأة المدير عبر دالة RPC
    const rpcRes = await fetch(url + '/rest/v1/rpc/add_tenant_member', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': key,
        'Authorization': 'Bearer ' + adminToken
      },
      body: JSON.stringify({
        p_auth_user_id: newUserId,
        p_full_name: fullName,
        p_email: email.trim().toLowerCase(),
        p_role: role || 'cashier',
        p_permissions: permissions || []
      })
    });
    if (!rpcRes.ok) throw await parseError(rpcRes);

    // إرسال بريد استعادة/تعيين كلمة المرور الرسمي من Supabase كإشعار إضافي لبريده
    fetch(url + '/auth/v1/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': key },
      body: JSON.stringify({ email: email.trim().toLowerCase() })
    }).catch(() => {});

    return {
      email: email.trim().toLowerCase(),
      tempPassword: tempPassword,
      loginUrl: window.location.origin + window.location.pathname.replace(/[^/]*$/, 'login.html')
    };
  };

  /** 3. تغيير المستخدم لكلمة مروره أو بريده الإلكتروني من داخل البرنامج */
  Cloud.updateMyCredentials = async function ({ newPassword, newEmail, fullName, phone }) {
    const url = Cloud.getUrl(), key = Cloud.getKey();
    const token = await ensureToken();

    // أ) تحديث البريد أو كلمة المرور في Supabase Auth
    const authPatch = {};
    if (newPassword) authPatch.password = newPassword;
    if (newEmail && newEmail !== sbSession.user.email) authPatch.email = newEmail.trim().toLowerCase();

    if (Object.keys(authPatch).length > 0) {
      const res = await fetch(url + '/auth/v1/user', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'apikey': key,
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify(authPatch)
      });
      if (!res.ok) throw await parseError(res);
      const updatedUser = await res.json();
      sbSession.user = updatedUser;
      localStorage.setItem(SESSION_KEY, JSON.stringify(sbSession));
    }

    // ب) تحديث الاسم والهاتف وإلغاء علامة إجبار تغيير الباسوورد في tenant_users
    const memberPatch = { must_change_password: false };
    if (fullName) memberPatch.full_name = fullName;
    if (phone !== undefined) memberPatch.phone = phone;
    if (newEmail) memberPatch.email = newEmail.trim().toLowerCase();

    await Cloud.table('tenant_users').update(`?auth_user_id=eq.${sbSession.user.id}`, memberPatch);
    return true;
  };
})();
