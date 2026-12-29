/* ============================================================================
   Korvexa Cloud ERP v14.0 — Production Multi-Tenant SaaS & Platform Console
   Full Replacement: Includes Live Supabase Cloud Subscribers Console + Local SaaS
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const SAAS = (KX.SAAS = {});

  /* ============================================================
     PLATFORM DATABASE (Local IndexedDB Cache)
     ============================================================ */
  const PDB = (SAAS.PDB = {});
  const PSTORES = {
    pt_users: { keyPath: 'id', indexes: { username: { unique: true } } },
    tenants: { keyPath: 'id', indexes: { code: { unique: true }, status: {} } },
    subInv: { keyPath: 'id', indexes: { tenantId: {}, date: {} } },
    pset: { keyPath: 'key' }
  };
  let _pdb = null;
  PDB.open = function () {
    if (_pdb) return Promise.resolve(_pdb);
    return new Promise(function (resolve, reject) {
      const req = indexedDB.open(KX.PLATFORM_DB, 1);
      req.onupgradeneeded = function (e) {
        const db = e.target.result;
        Object.keys(PSTORES).forEach(function (name) {
          if (db.objectStoreNames.contains(name)) return;
          const def = PSTORES[name];
          const os = db.createObjectStore(name, { keyPath: def.keyPath });
          Object.keys(def.indexes || {}).forEach(function (ix) {
            os.createIndex(ix, ix, { unique: !!def.indexes[ix].unique });
          });
        });
      };
      req.onsuccess = function () { _pdb = req.result; resolve(_pdb); };
      req.onerror = function () { reject(req.error); };
    });
  };
  function ptx(stores, mode) { return _pdb.transaction(stores, mode); }
  function pp(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  PDB.get = async function (store, key) { await PDB.open(); return pp(ptx(store, 'readonly').objectStore(store).get(key)); };
  PDB.all = async function (store) { await PDB.open(); return (await pp(ptx(store, 'readonly').objectStore(store).getAll())) || []; };
  PDB.put = async function (store, val) { await PDB.open(); return pp(ptx(store, 'readwrite').objectStore(store).put(val)); };
  PDB.del = async function (store, key) { await PDB.open(); return pp(ptx(store, 'readwrite').objectStore(store).delete(key)); };
  PDB.byIndex = async function (store, ix, val) { await PDB.open(); return (await pp(ptx(store, 'readonly').objectStore(store).index(ix).getAll(val))) || []; };
  PDB.clear = async function (store) { await PDB.open(); return pp(ptx(store, 'readwrite').objectStore(store).clear()); };
  PDB.bulk = async function (store, rows) {
    await PDB.open();
    return new Promise(function (resolve, reject) {
      const t = ptx([store], 'readwrite');
      const os = t.objectStore(store);
      (rows || []).forEach(function (r) { os.put(r); });
      t.oncomplete = function () { resolve(true); };
      t.onerror = function () { reject(t.error); };
    });
  };

  SAAS.seedPlatform = async function () {
    await PDB.open();
    if (!(await PDB.get('pset', 'about'))) {
      await PDB.put('pset', { key: 'about', name: 'Korvexa Cloud Platform', country: 'EG', vatNo: '', phone: '', email: 'sales@korvexa.app' });
    }
    return false;
  };

  SAAS.ownerExists = async function () {
    await PDB.open();
    return (await PDB.all('pt_users')).length > 0;
  };

  SAAS.createOwner = async function (username, password) {
    await PDB.open();
    if ((await PDB.all('pt_users')).length) throw new Error('حساب المالك موجود بالفعل على هذا الجهاز');
    username = String(username || '').trim().toLowerCase() || 'owner';
    if (!/^[a-z0-9_.-]{3,30}$/.test(username)) throw new Error('اسم المستخدم: حروف إنجليزية وأرقام فقط (3–30)');
    if (!password || password.length < 8) throw new Error('كلمة المرور 8 أحرف على الأقل');
    const { salt, hash, algo } = await KX.Auth.hashPassword(password);
    await PDB.put('pt_users', {
      id: KX.uid('po'), username: username, fullName: 'مالك المنصة',
      salt: salt, hash: hash, algo: algo, active: true, mustChange: false, createdAt: KX.now()
    });
    await SAAS.seedPlatform();
    return username;
  };

  SAAS.resetOwnerPassword = async function (newPass, newPass2) {
    if (newPass !== newPass2) throw new Error('كلمتا المرور غير متطابقتين');
    if (!newPass || newPass.length < 8) throw new Error('كلمة المرور 8 أحرف على الأقل');
    await PDB.open();
    const rows = await PDB.byIndex('pt_users', 'username', 'owner');
    const rec = rows[0] || { id: KX.uid('po'), username: 'owner', fullName: 'مالك المنصة', active: true, createdAt: KX.now() };
    const { salt, hash, algo } = await KX.Auth.hashPassword(newPass);
    rec.salt = salt; rec.hash = hash; rec.algo = algo;
    rec.active = true; rec.mustChange = false;
    await PDB.put('pt_users', rec);
    return rec;
  };

  SAAS.platformLogin = async function (username, password) {
    username = String(username || '').trim().toLowerCase();
    const rows = await PDB.byIndex('pt_users', 'username', username);
    const user = rows[0] || null;
    if (!user) return { ok: false, msg: 'لا يوجد حساب مالك على هذا الجهاز' };
    if (!(await KX.Auth.verifyPassword(password, user))) return { ok: false, msg: 'بيانات مالك المنصة غير صحيحة' };
    if (user.active === false) return { ok: false, msg: 'الحساب موقوف' };
    return { ok: true, user: user };
  };

  /* ============================================================
     PLANS & SECTORS
     ============================================================ */
  SAAS.PLANS = [
    { id: 'trial', name: 'تجربة مجانية', monthlyUSD: 0, users: 3, branches: 1, color: '#06b6d4', modules: KX.MODULES, trial: true, desc: '14 يوماً بكل الوحدات' },
    { id: 'basic', name: 'أساسي', monthlyUSD: 12, users: 3, branches: 1, color: '#2563eb', modules: ['sales', 'purchases', 'inventory', 'accounting'], desc: 'مبيعات، مشتريات، مخازن ومحاسبة', features: ['فواتير ونقاط بيع POS', 'مخازن متعددة WAC', 'قيد مزدوج وقوائم مالية'] },
    { id: 'pro', name: 'احترافي', monthlyUSD: 25, users: 10, branches: 3, color: '#7c3aed', popular: true, modules: ['sales', 'purchases', 'inventory', 'accounting', 'treasury', 'hr', 'tax', 'ai'], desc: 'خزينة، موارد بشرية، ضرائب وذكاء اصطناعي', features: ['كل مزايا الأساسي', 'رواتب + بصمة وانصراف', 'مركز الضرائب العربي', 'مساعد ذكاء اصطناعي'] },
    { id: 'business', name: 'أعمال', monthlyUSD: 45, users: 25, branches: 10, color: '#0d9488', modules: KX.MODULES, desc: 'أسطول، تسويق، وموقع إلكتروني', features: ['كل مزايا الاحترافي', 'أسطول ومركبات ورحلات', 'حملات تسويقية وولاء'] },
    { id: 'enterprise', name: 'مؤسسي', monthlyUSD: 90, users: 100, branches: 50, color: '#b45309', modules: KX.MODULES, desc: 'المستوى الأعلى للشركات الكبرى', features: ['كل الوحدات بلا حدود', 'دعم فني مخصص'] }
  ];
  SAAS.plan = function (id) { return SAAS.PLANS.find(function (p) { return p.id === id; }) || SAAS.PLANS[1]; };

  SAAS.DURATIONS = [
    { id: 'm', label: 'شهري', months: 1, disc: 0 },
    { id: 'q', label: 'ربع سنوي', months: 3, disc: 0.05 },
    { id: 'h', label: 'نصف سنوي', months: 6, disc: 0.10 },
    { id: 'y', label: 'سنوي', months: 12, disc: 0.20 }
  ];
  SAAS.duration = function (id) { return SAAS.DURATIONS.find(function (d) { return d.id === id; }) || SAAS.DURATIONS[0]; };

  SAAS.SECTORS = [
    { id: 'retail', name: 'تجزئة وسوبر ماركت', icon: '🛒', mult: 1.0, color: '#2563eb', cats: ['مواد غذائية', 'مشروبات', 'مواد تنظيف'] },
    { id: 'trading', name: 'تجارة عامة وجملة', icon: '📦', mult: 1.0, color: '#0891b2', cats: ['بضاعة جملة', 'مستلزمات تغليف'] },
    { id: 'fnb', name: 'مطاعم وكافيهات', icon: '🍽️', mult: 1.15, color: '#dc2626', cats: ['مكونات مطبخ', 'مشروبات', 'وجبات جاهزة'] },
    { id: 'pharma', name: 'صيدليات', icon: '💊', mult: 1.25, color: '#10b981', cats: ['أدوية', 'مستحضرات تجميل', 'مستلزمات طبية'] },
    { id: 'clinic', name: 'عيادات ومراكز طبية', icon: '🩺', mult: 1.3, color: '#0ea5e9', cats: ['مستهلكات طبية', 'أدوية', 'أجهزة'] },
    { id: 'hospital', name: 'مستشفيات وخدمات طبية', icon: '🏥', mult: 1.35, color: '#0e7490', cats: ['مستهلكات طبية', 'أجهزة وقطع'] },
    { id: 'contracting', name: 'مقاولات وإنشاءات', icon: '🏗️', mult: 1.4, color: '#b45309', cats: ['خامات بناء', 'أسمنت وحديد', 'تشطيبات'] },
    { id: 'realestate', name: 'عقارات وتطوير', icon: '🏢', mult: 1.5, color: '#7c3aed', cats: ['وحدات سكنية', 'وحدات تجارية'] },
    { id: 'manufac', name: 'تصنيع وإنتاج', icon: '🏭', mult: 1.3, color: '#475569', cats: ['خامات إنتاج', 'منتج تام'] },
    { id: 'logistics', name: 'لوجستيات وشحن', icon: '🚛', mult: 1.3, color: '#d97706', cats: ['خدمات شحن', 'تخزين'] },
    { id: 'transport', name: 'نقل ومواصلات', icon: '🚌', mult: 1.2, color: '#06b6d4', cats: ['تذاكر رحلات', 'وقود', 'صيانة'] },
    { id: 'edu', name: 'تعليم ومدارس', icon: '🎓', mult: 1.2, color: '#4f46e5', cats: ['كتب وأدوات', 'رسوم دراسية'] },
    { id: 'legal', name: 'محاماة وخدمات قانونية', icon: '⚖️', mult: 1.3, color: '#334155', cats: ['خدمات قانونية', 'استشارات'] },
    { id: 'accounting', name: 'محاسبة ومراجعة', icon: '🧾', mult: 1.25, color: '#1d4ed8', cats: ['خدمات محاسبية', 'مراجعة ضريبية'] },
    { id: 'hotel', name: 'فنادق وسياحة', icon: '🏨', mult: 1.35, color: '#be185d', cats: ['إقامة', 'رحلات سياحية'] },
    { id: 'carrental', name: 'تأجير سيارات', icon: '🚗', mult: 1.35, color: '#0891b2', cats: ['تأجير يومي', 'تأجير شهري'] },
    { id: 'gold', name: 'ذهب ومجوهرات', icon: '💎', mult: 1.4, color: '#eab308', cats: ['ذهب مصنع', 'فضة ومجوهرات'] },
    { id: 'agri', name: 'زراعة وأغذية', icon: '🌾', mult: 1.05, color: '#65a30d', cats: ['بذور وسماد', 'محاصيل'] },
    { id: 'nonprofit', name: 'مؤسسات خيرية', icon: '🤲', mult: 0.75, color: '#059669', cats: ['تبرعات نقدية', 'مشاريع خيرية'] },
    { id: 'beauty', name: 'صالونات وتجميل', icon: '💅', mult: 1.15, color: '#ec4899', cats: ['خدمات تجميل', 'مستحضرات عناية'] },
    { id: 'auto', name: 'ورش وقطع غيار', icon: '🔧', mult: 1.1, color: '#78716c', cats: ['قطع غيار', 'زيوت وشموع'] },
    { id: 'import', name: 'استيراد وتصدير', icon: '🚢', mult: 1.2, color: '#0f766e', cats: ['بضائع مستوردة', 'شحن دولي'] }
  ];
  SAAS.sector = function (id) { return SAAS.SECTORS.find(function (s) { return s.id === id; }) || SAAS.SECTORS[0]; };

  SAAS.monthlyUSD = function (planId, sectorId) {
    const p = SAAS.plan(planId);
    const s = SAAS.sector(sectorId);
    return Math.round(p.monthlyUSD * (s.mult || 1) * 100) / 100;
  };

  SAAS.quote = function (planId, sectorId, durationId) {
    const d = SAAS.duration(durationId);
    const m = SAAS.monthlyUSD(planId, sectorId);
    const gross = KX.round2(m * d.months);
    const total = KX.round2(gross * (1 - d.disc));
    return { monthly: m, months: d.months, gross: gross, disc: d.disc, total: total };
  };

  /* ============================================================
     TENANT LIFECYCLE
     ============================================================ */
  SAAS.makeCode = function () {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let c = 'KX';
    for (let i = 0; i < 5; i++) c += chars.charAt(Math.floor(Math.random() * chars.length));
    return c;
  };

  SAAS.status = function (t) {
    const end = t && t.subscription ? new Date(t.subscription.endsAt).getTime() : 0;
    const days = Math.ceil((end - Date.now()) / 86400000);
    if (days > 0) return { st: 'نشط', days: days, cls: 'green' };
    if (days >= -7) return { st: 'فترة سماح', days: days, cls: 'amber' };
    return { st: 'منتهي', days: days, cls: 'red' };
  };

  SAAS.tenantByCode = async function (code) {
    const rows = await PDB.byIndex('tenants', 'code', String(code || '').trim().toUpperCase());
    return rows[0] || null;
  };

  SAAS.loadTenantContext = async function (sess) {
    if (!sess || sess.scope !== 'tenant' || !sess.tenantId) return null;
    await PDB.open();
    const t = await PDB.get('tenants', sess.tenantId);
    if (t) KX.tenant = t;
    return t || null;
  };
  /* ============================================================
     PLATFORM OWNER CONSOLE (platform.html) — Live Supabase Cloud Control
     ============================================================ */
  SAAS.renderConsole = async function (root) {
    const UI = KX.UI;
    root.appendChild(UI.el(
      '<div class="page-header"><div><h2 class="page-title"><span class="t-ico">🛰️</span>لوحة تحكم مالك المنصة</h2>' +
      '<div class="page-desc">إدارة المشتركين الفعليين على Supabase، تفعيل الاشتراكات وترقية الباقات — Korvexa Cloud Platform v14</div></div>' +
      '<div class="page-actions"><button class="btn btn-outline" id="ptLogout">خروج ⏻</button></div></div>'));

    const tabs = UI.el('<div><div class="tabs">' +
      '<button class="tab-btn active" data-t="cloud_tenants">☁️ المشتركون على السحابة (Supabase)</button>' +
      '<button class="tab-btn" data-t="plan">💳 الباقات والقطاعات</button>' +
      '<button class="tab-btn" data-t="set">⚙️ إعدادات مالك المنصة</button>' +
      '</div><div id="ptPane"></div></div>');
    root.appendChild(tabs);

    const pane = tabs.querySelector('#ptPane');
    tabs.querySelectorAll('.tab-btn').forEach(function (b) {
      b.onclick = function () {
        tabs.querySelectorAll('.tab-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        loadTab(b.getAttribute('data-t'));
      };
    });

    document.getElementById('ptLogout').onclick = function () {
      if (KX.Cloud) KX.Cloud.logoutUser();
      KX.Auth.logout();
    };

    async function loadTab(t) {
      pane.innerHTML = '';
      if (t === 'cloud_tenants') return tabCloudTenants(pane);
      if (t === 'plan') return tabPlans(pane);
      if (t === 'set') return tabSettings(pane);
    }

    /* ----- Live Supabase Cloud Tenants Management ----- */
    async function tabCloudTenants(pane) {
      const sbSess = KX.Cloud && KX.Cloud.getSession();
      if (!sbSess || !sbSess.access_token) {
        pane.appendChild(UI.el(
          '<div class="card" style="max-width:480px;margin:20px auto;">' +
            '<div class="card-title">🔐 ربط جلسة مالك المنصة مع Supabase</div>' +
            '<p class="form-hint" style="margin-bottom:14px;">أدخل بريدك الإلكتروني وكلمة المرور المسجلة في جدول <b>platform_admins</b> لعرض جميع المنشآت والتحكم في اشتراكاتها.</p>' +
            '<div class="form-group" style="margin-bottom:10px;"><label>البريد الإلكتروني لمالك المنصة</label><input class="form-control" id="saEmail" type="email" placeholder="owner@korvexa.com"></div>' +
            '<div class="form-group" style="margin-bottom:14px;"><label>كلمة المرور</label><input class="form-control" id="saPass" type="password" placeholder="••••••••"></div>' +
            '<button class="btn btn-primary" id="btnSaConnect" style="width:100%;">☁️ اتصال وجلب المنشآت</button>' +
          '</div>'
        ));
        document.getElementById('btnSaConnect').onclick = async function () {
          const email = document.getElementById('saEmail').value.trim();
          const pass = document.getElementById('saPass').value;
          if (!email || !pass) return UI.toast('أدخل البريد وكلمة المرور', 'warn');
          try {
            await KX.Cloud.loginUser(email, pass);
            UI.toast('✅ تم الاتصال بالسحابة بنجاح', 'success');
            tabCloudTenants(pane);
          } catch (e) {
            UI.toast(e.message || 'فشل الاتصال', 'error');
          }
        };
        return;
      }

      pane.innerHTML = '<div style="padding:40px;text-align:center;color:var(--muted);font-weight:700;">⏳ جارٍ جلب المنشآت المسجلة من Supabase…</div>';
      try {
        const res = await fetch(KX.Cloud.getUrl() + '/rest/v1/rpc/admin_list_tenants', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': KX.Cloud.getKey(),
            'Authorization': 'Bearer ' + sbSess.access_token
          },
          body: '{}'
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || 'تأكد من إضافة بريدك في جدول platform_admins في Supabase');
        }
        const tenants = await res.json();
        pane.innerHTML = '';

        const activeCount = tenants.filter(t => t.is_active).length;
        const paidCount = tenants.filter(t => t.plan !== 'trial' && t.is_active).length;
        const totalUsers = KX.sum(tenants.map(t => Number(t.users_count || 0)));

        pane.appendChild(UI.el('<div class="kpi-row">' +
          UI.stat('إجمالي المنشآت المسجلة', KX.num(tenants.length), 'c-cyan', 'على قاعدة بيانات Supabase') +
          UI.stat('منشآت نشطة', KX.num(activeCount), 'c-green', paidCount + ' باقة مدفوعة') +
          UI.stat('إجمالي المستخدمين', KX.num(totalUsers), 'c-amber', 'عبر جميع الشركات') +
          '</div>'));

        const card = UI.el('<div class="card"><div class="card-title">🏢 قائمة المنشآت المشتركة' +
          '<button class="btn btn-outline btn-sm" id="btnRefreshCloudTenants">🔄 تحديث</button></div>' +
          '<div id="cloudTenantsTable"></div></div>');
        pane.appendChild(card);

        document.getElementById('btnRefreshCloudTenants').onclick = () => tabCloudTenants(pane);

        document.getElementById('cloudTenantsTable').innerHTML = UI.table({
          columns: [
            { label: 'اسم المنشأة', key: 'name_ar', fmt: (v, r) => `<b>${KX.esc(v)}</b><div class="form-hint">${KX.esc(r.owner_email || '—')}</div>` },
            { label: 'الدولة والعملة', fmt: (v, r) => `${KX.esc(r.country_code)} • <b>${KX.esc(r.base_currency)}</b>` },
            { label: 'الباقة', key: 'plan', fmt: (v) => UI.badge(v.toUpperCase(), v === 'trial' ? 'cyan' : 'violet') },
            { label: 'المستخدمون', key: 'users_count', cls: 'num' },
            { label: 'انتهاء الاشتراك', key: 'plan_expires_at', fmt: (v) => v ? KX.dateAr(v) : '—' },
            { label: 'الحالة', key: 'is_active', fmt: (v) => v ? UI.badge('نشط', 'green') : UI.badge('موقوف', 'red') },
            { label: 'التحكم السحابي', fmt: (v, r) => `
              <div class="flex-row" style="gap:6px;">
                <button class="btn btn-primary btn-sm" data-upg="${r.id}">⬆️ ترقية وتمديد</button>
                <button class="btn btn-outline btn-sm" data-tog="${r.id}" data-act="${r.is_active ? '0' : '1'}">${r.is_active ? '⏸️ إيقاف' : '▶️ تفعيل'}</button>
              </div>
            ` }
          ],
          rows: tenants,
          emptyMsg: 'لا توجد منشآت مسجلة على السحابة بعد'
        });

        // Upgrade / Extend Subscription Modal
        pane.querySelectorAll('[data-upg]').forEach(btn => {
          btn.onclick = () => {
            const t = tenants.find(x => x.id === btn.getAttribute('data-upg'));
            const m = UI.modal({
              title: '⬆️ ترقية وتمديد اشتراك: ' + t.name_ar,
              body: `
                <div class="form-group" style="margin-bottom:12px;">
                  <label>اختر الباقة الجديدة</label>
                  <select class="form-control" id="upgPlan">
                    <option value="trial" ${t.plan === 'trial' ? 'selected' : ''}>تجربة مجانية (Trial)</option>
                    <option value="basic" ${t.plan === 'basic' ? 'selected' : ''}>الباقة الأساسية (Basic)</option>
                    <option value="pro" ${t.plan === 'pro' ? 'selected' : ''}>الباقة المتقدمة (Pro)</option>
                    <option value="business" ${t.plan === 'business' ? 'selected' : ''}>باقة الأعمال (Business)</option>
                    <option value="enterprise" ${t.plan === 'enterprise' ? 'selected' : ''}>الباقة المؤسسية (Enterprise)</option>
                  </select>
                </div>
                <div class="form-group" style="margin-bottom:16px;">
                  <label>إضافة مدة اشتراك (بالأيام)</label>
                  <select class="form-control" id="upgDays">
                    <option value="0">بدون إضافة أيام (تغيير الباقة فقط)</option>
                    <option value="30" selected>+30 يوم (شهر واحد)</option>
                    <option value="90">+90 يوم (3 أشهر)</option>
                    <option value="180">+180 يوم (6 أشهر)</option>
                    <option value="365">+365 يوم (سنة كاملة)</option>
                  </select>
                </div>
                <button class="btn btn-green" id="btnConfirmUpg" style="width:100%;padding:11px;">✅ اعتماد التحديث السحابي</button>
              `,
              footer: false
            });

            document.getElementById('btnConfirmUpg').onclick = async () => {
              const newPlan = document.getElementById('upgPlan').value;
              const addDays = parseInt(document.getElementById('upgDays').value) || 0;
              try {
                const upRes = await fetch(KX.Cloud.getUrl() + '/rest/v1/rpc/admin_update_tenant', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'apikey': KX.Cloud.getKey(),
                    'Authorization': 'Bearer ' + sbSess.access_token
                  },
                  body: JSON.stringify({
                    p_tenant_id: t.id,
                    p_plan: newPlan,
                    p_add_days: addDays,
                    p_is_active: true
                  })
                });
                if (!upRes.ok) throw new Error('تعذر تحديث بيانات المنشأة');
                UI.toast('✅ تم تحديث الباقة وتمديد الاشتراك بنجاح', 'success');
                m.close();
                tabCloudTenants(pane);
              } catch (e) {
                UI.toast(e.message, 'error');
              }
            };
          };
        });

        // Suspend / Activate Tenant
        pane.querySelectorAll('[data-tog]').forEach(btn => {
          btn.onclick = async () => {
            const id = btn.getAttribute('data-tog');
            const nextActive = btn.getAttribute('data-act') === '1';
            try {
              const upRes = await fetch(KX.Cloud.getUrl() + '/rest/v1/rpc/admin_update_tenant', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'apikey': KX.Cloud.getKey(),
                  'Authorization': 'Bearer ' + sbSess.access_token
                },
                body: JSON.stringify({
                  p_tenant_id: id,
                  p_plan: null,
                  p_add_days: 0,
                  p_is_active: nextActive
                })
              });
              if (!upRes.ok) throw new Error('تعذر تغيير الحالة');
              UI.toast(nextActive ? '✅ تم تفعيل المنشأة' : '⏸️ تم إيقاف المنشأة', 'success');
              tabCloudTenants(pane);
            } catch (e) {
              UI.toast(e.message, 'error');
            }
          };
        });

      } catch (e) {
        pane.innerHTML = `<div class="card" style="border-color:#fecaca;"><h3 style="color:var(--red);">تنبيه الصلاحيات</h3><p>${KX.esc(e.message)}</p><button class="btn btn-outline btn-sm" id="btnResetSaSess">تغيير حساب مالك المنصة</button></div>`;
        document.getElementById('btnResetSaSess').onclick = () => {
          KX.Cloud.logoutUser();
          tabCloudTenants(pane);
        };
      }
    }

    /* ----- Plans & Sectors Reference ----- */
    function tabPlans(pane) {
      pane.appendChild(UI.el('<div class="card"><div class="card-title">الباقات والقطاعات المعتمدة</div>' +
        UI.table({
          columns: [
            { label: 'القطاع', fmt: (v, r) => `${r.icon} <b>${r.name}</b>` },
            { label: 'المضاعف', key: 'mult', fmt: (v) => `<b>×${v.toFixed(2)}</b>`, cls: 'num' },
            { label: 'الأساسية', fmt: (r) => '$' + KX.fmt(SAAS.monthlyUSD('basic', r.id)), cls: 'num' },
            { label: 'المتقدمة', fmt: (r) => '$' + KX.fmt(SAAS.monthlyUSD('pro', r.id)), cls: 'num' },
            { label: 'الأعمال', fmt: (r) => '$' + KX.fmt(SAAS.monthlyUSD('business', r.id)), cls: 'num' }
          ],
          rows: SAAS.SECTORS, emptyMsg: ''
        }) + '</div>'));
    }

    /* ----- Settings ----- */
    async function tabSettings(pane) {
      const me = await PDB.byIndex('pt_users', 'username', KX.session.username);
      const card = UI.el('<div class="card"><div class="card-title">تحديث كلمة مرور الدخول المحلي للمنصة</div><div class="form-grid">' +
        '<div class="form-group"><label>اسم المستخدم</label><input class="form-control" value="' + KX.esc(KX.session.username) + '" readonly></div>' +
        '<div class="form-group"><label>كلمة المرور الجديدة (8 أحرف على الأقل)</label><input type="password" class="form-control" id="poPass"></div>' +
        '</div><div class="flex-row" style="margin-top:14px;"><button class="btn btn-primary" id="poSave">💾 تحديث كلمة المرور</button></div></div>');
      pane.appendChild(card);
      document.getElementById('poSave').onclick = async function () {
        const pass = document.getElementById('poPass').value;
        if (!pass || pass.length < 8) return UI.toast('كلمة المرور 8 أحرف على الأقل', 'warn');
        const u = me[0];
        const { salt, hash, algo } = await KX.Auth.hashPassword(pass);
        u.salt = salt; u.hash = hash; u.algo = algo; u.mustChange = false;
        await PDB.put('pt_users', u);
        UI.toast('تم تحديث كلمة المرور بنجاح', 'success');
      };
    }

    await loadTab('cloud_tenants');
  };
})();
