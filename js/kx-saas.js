/* =========================================================
   Korvexa Cloud ERP v10 — kx-saas.js
   Multi-tenant SaaS engine:
   - Platform database (Korvexa Platform) on IndexedDB
   - Subscription plans (duration x users x modules)
   - Arab-world sector packs (22 sectors) with pricing multipliers
   - Tenant lifecycle: signup / trial / renew / suspend / delete
   - Platform owner console (rendered by platform.html)
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const SAAS = (KX.SAAS = {});

  /* ============================================================
     PLATFORM DATABASE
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

  /** First-run preparation: platform settings only. The owner account is NOT
      created with any published default password — the real owner creates it
      once via the first-run setup on login.html (credentials stay private). */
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

  /** First-run setup: the owner chooses a PRIVATE username + password (min 8). */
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
    // cloud enabled? publish the new owner record so other devices accept the same credentials
    if (KX.Cloud && KX.Cloud.configured()) { try { await KX.Cloud.pushPlatform(); } catch (e) { /* silent */ } }
    return username;
  };

  /** Recovery: set a NEW private password for the local owner account (keeps tenants/settings). */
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
    // cloud configured? refresh local platform data first so multi-device logins stay in sync
    if (KX.Cloud && KX.Cloud.configured()) { try { await KX.Cloud.withTimeout(KX.Cloud.pullPlatform(), 9000); } catch (e) { /* offline: verify locally */ } }
    const rows = await PDB.byIndex('pt_users', 'username', username);
    const user = rows[0] || null;
    if (!user) return { ok: false, msg: 'لا يوجد حساب مالك على هذا الجهاز — أنشئه من «الإعداد الأول» أسفل النموذج' };
    if (!(await KX.Auth.verifyPassword(password, user))) return { ok: false, msg: 'بيانات مالك المنصة غير صحيحة — نسيتها؟ استخدم «استعادة حساب المالك» أسفل النموذج' };
    if (user.active === false) return { ok: false, msg: 'الحساب موقوف' };
    return { ok: true, user: user };
  };

  /* ============================================================
     PLANS (duration x users x modules)
     ============================================================ */
  SAAS.PLANS = [
    {
      id: 'trial', name: 'تجربة مجانية', monthlyUSD: 0, users: 3, branches: 1, color: '#06b6d4',
      modules: KX.MODULES, trial: true,
      desc: '14 يوماً بكل الوحدات — بدون بطاقة'
    },
    {
      id: 'basic', name: 'أساسي', monthlyUSD: 49, users: 3, branches: 1, color: '#2563eb',
      modules: ['sales', 'purchases', 'inventory', 'accounting'],
      desc: 'للمنشآت الصغيرة: مبيعات، مشتريات، مخازن ومحاسبة كاملة',
      features: ['فواتير ونقاط بيع POS', 'مخازن متعددة WAC', 'قيد مزدوج وقوائم مالية', 'تقارير أساسية', 'نسخ احتياطي كامل']
    },
    {
      id: 'pro', name: 'احترافي', monthlyUSD: 99, users: 10, branches: 3, color: '#7c3aed', popular: true,
      modules: ['sales', 'purchases', 'inventory', 'accounting', 'treasury', 'hr', 'tax', 'ai'],
      desc: 'الأنسب للنمو: خزينة، موارد بشرية، ضرائب وذكاء اصطناعي',
      features: ['كل مزايا الأساسي', 'خزائن وبنوك وتحويلات', 'رواتب + بصمة وانصراف', 'مركز الضرائب العربي', 'مساعد ذكاء اصطناعي', '3 فروع و10 مستخدمين']
    },
    {
      id: 'business', name: 'أعمال', monthlyUSD: 199, users: 25, branches: 10, color: '#0d9488',
      modules: KX.MODULES,
      desc: 'منشآت متعددة الفروع: أسطول، تسويق، وموقع إلكتروني',
      features: ['كل مزايا الاحترافي', 'أسطول ومركبات ورحلات', 'حملات تسويقية وترويج وولاء', 'موقع إلكتروني لكل مشترك', '10 فروع و25 مستخدماً']
    },
    {
      id: 'enterprise', name: 'مؤسسي', monthlyUSD: 399, users: 100, branches: 50, color: '#b45309',
      modules: KX.MODULES,
      desc: 'المستوى الأعلى: كل الوحدات، موصلات ضرائب، وأولوية دعم',
      features: ['كل مزايا الأعمال', '50 فرعاً و100 مستخدم', 'موصلات الفوترة الإلكترونية', 'أولوية دعم وتدريب', 'تخصيص قطاعي متقدم']
    }
  ];
  SAAS.plan = function (id) { return SAAS.PLANS.find(function (p) { return p.id === id; }) || SAAS.PLANS[1]; };

  SAAS.DURATIONS = [
    { id: 'm', label: 'شهري', months: 1, disc: 0 },
    { id: 'q', label: 'ربع سنوي', months: 3, disc: 0.05 },
    { id: 'h', label: 'نصف سنوي', months: 6, disc: 0.10 },
    { id: 'y', label: 'سنوي', months: 12, disc: 0.20 }
  ];
  SAAS.duration = function (id) { return SAAS.DURATIONS.find(function (d) { return d.id === id; }) || SAAS.DURATIONS[0]; };

  /* ============================================================
     SECTOR PACKS — Arab world (pricing multiplier per sector)
     Higher-profit sectors pay higher subscription.
     ============================================================ */
  SAAS.SECTORS = [
    { id: 'retail', name: 'تجزئة وسوبر ماركت', icon: '🛒', mult: 1.0, color: '#2563eb', cats: ['مواد غذائية', 'مشروبات', 'مواد تنظيف', 'أدوات منزلية'], kpis: ['مبيعات اليوم', 'حركة الكاشير'] },
    { id: 'trading', name: 'تجارة عامة وجملة', icon: '📦', mult: 1.0, color: '#0891b2', cats: ['بضاعة جملة', 'مستلزمات تغليف', 'مستلزمات مكتبية'], kpis: ['أهم العملاء', 'تقادم المخزون'] },
    { id: 'fnb', name: 'مطاعم وكافيهات', icon: '🍽️', mult: 1.15, color: '#dc2626', cats: ['مكونات مطبخ', 'مشروبات', 'وجبات جاهزة', 'مستلزمات تقديم'], kpis: ['أكثر الوجبات مبيعاً', 'متوسط الفاتورة'] },
    { id: 'pharma', name: 'صيدليات', icon: '💊', mult: 1.25, color: '#10b981', cats: ['أدوية', 'مستحضرات تجميل', 'مستلزمات طبية', 'مكملات غذائية'], kpis: ['أدوية قاربت الانتهاء', 'الأكثر صرفاً'] },
    { id: 'clinic', name: 'عيادات ومراكز طبية', icon: '🩺', mult: 1.3, color: '#0ea5e9', cats: ['مستهلكات طبية', 'أدوية', 'مستلزمات معامل', 'أجهزة'], kpis: ['عدد الزيارات', 'إيراد العيادة'] },
    { id: 'hospital', name: 'مستشفيات وخدمات طبية', icon: '🏥', mult: 1.35, color: '#0e7490', cats: ['مستهلكات طبية', 'أدوية', 'أجهزة وقطع', 'خدمات تمريض'], kpis: ['إشغال الأقسام', 'إيراد الأقسام'] },
    { id: 'contracting', name: 'مقاولات وإنشاءات', icon: '🏗️', mult: 1.4, color: '#b45309', cats: ['خامات بناء', 'أسمنت وحديد', 'تشطيبات', 'إيجار معدات'], kpis: ['مصاريف المشاريع', 'فواتير المقاولين'] },
    { id: 'realestate', name: 'عقارات وتطوير', icon: '🏢', mult: 1.5, color: '#7c3aed', cats: ['وحدات سكنية', 'وحدات تجارية', 'خدمات صيانة', 'عمولات'], kpis: ['المبيعات بالوحدات', 'تحصيلات الأقساط'] },
    { id: 'manufac', name: 'تصنيع وإنتاج', icon: '🏭', mult: 1.3, color: '#475569', cats: ['خامات إنتاج', 'منتج تام', 'تحت التصنيع', 'عبوات وتغليف'], kpis: ['تكلفة الإنتاج', 'هوامش المنتجات'] },
    { id: 'logistics', name: 'لوجستيات وشحن', icon: '🚛', mult: 1.3, color: '#d97706', cats: ['خدمات شحن', 'تغليف', 'رسوم جمركية', 'تخزين'], kpis: ['شحنات اليوم', 'تكلفة الشحنة'] },
    { id: 'transport', name: 'نقل ومواصلات', icon: '🚌', mult: 1.2, color: '#06b6d4', cats: ['تذاكر رحلات', 'وقود', 'صيانة وقطع', 'إطارات'], kpis: ['إشغال الرحلات', 'تكلفة الكيلومتر'] },
    { id: 'edu', name: 'تعليم ومدارس', icon: '🎓', mult: 1.2, color: '#4f46e5', cats: ['كتب وأدوات', 'رسوم دراسية', 'أنشطة', 'مواصلات مدرسية'], kpis: ['تحصيل الرسوم', 'المتأخرات'] },
    { id: 'legal', name: 'محاماة وخدمات قانونية', icon: '⚖️', mult: 1.3, color: '#334155', cats: ['خدمات قانونية', 'رسوم قضائية', 'استشارات', 'ترجمة معتمدة'], kpis: ['القضايا الجارية', 'الفوترة بالساعة'] },
    { id: 'accounting', name: 'محاسبة ومراجعة', icon: '🧾', mult: 1.25, color: '#1d4ed8', cats: ['خدمات محاسبية', 'مراجعة ضريبية', 'استشارات', 'خدمات تأشيرات'], kpis: ['عملاء الخدمة', 'إيراد الشهر'] },
    { id: 'hotel', name: 'فنادق وسياحة', icon: '🏨', mult: 1.35, color: '#be185d', cats: ['إقامة', 'وجبات', 'رحلات سياحية', 'نقل سياحي'], kpis: ['نسبة الإشغال', 'إيراد الغرف'] },
    { id: 'carrental', name: 'تأجير سيارات', icon: '🚗', mult: 1.35, color: '#0891b2', cats: ['تأجير يومي', 'تأجير شهري', 'سائق خاص', 'وقود ومخالفات'], kpis: ['السيارات المؤجرة', 'عوائد التأجير'] },
    { id: 'gold', name: 'ذهب ومجوهرات', icon: '💎', mult: 1.4, color: '#eab308', cats: ['ذهب مصنع', 'ذهب خام', 'فضة ومجوهرات', 'أجور صناعة'], kpis: ['رصيد الذهب بالجرام', 'هامش الصناعة'] },
    { id: 'agri', name: 'زراعة وأغذية', icon: '🌾', mult: 1.05, color: '#65a30d', cats: ['بذور وسماد', 'مبيدات', 'محاصيل', 'معدات زراعية'], kpis: ['محاصيل الموسم', 'تكلفة الفدان'] },
    { id: 'nonprofit', name: 'مؤسسات خيرية', icon: '🤲', mult: 0.75, color: '#059669', cats: ['تبرعات نقدية', 'تبرعات عينية', 'كفالات', 'مشاريع خيرية'], kpis: ['التبرعات الشهرية', 'المستفيدون'] },
    { id: 'beauty', name: 'صالونات وتجميل', icon: '💅', mult: 1.15, color: '#ec4899', cats: ['خدمات تجميل', 'مستحضرات عناية', 'مستلزمات صالون'], kpis: ['الخدمات الأعلى', 'ولاء العميلات'] },
    { id: 'auto', name: 'ورش وقطع غيار', icon: '🔧', mult: 1.1, color: '#78716c', cats: ['قطع غيار', 'زيوت وشموع', 'خدمات فحص', 'إطارات'], kpis: ['أوامر الصيانة', 'أكثر قطع الغيار'] },
    { id: 'import', name: 'استيراد وتصدير', icon: '🚢', mult: 1.2, color: '#0f766e', cats: ['بضائع مستوردة', 'رسوم تخليك', 'شحن دولي', 'معروضات'], kpis: ['شحنات قادمة', 'تكلفة التخليك'] }
  ];
  SAAS.sector = function (id) { return SAAS.SECTORS.find(function (s) { return s.id === id; }) || SAAS.SECTORS[0]; };

  /** Monthly price in USD for a plan inside a sector (multiplier applied). */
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
    const now = Date.now();
    const days = Math.ceil((end - now) / 86400000);
    if (days > 0) return { st: 'نشط', days: days, cls: 'green' };
    if (days >= -7) return { st: 'فترة سماح', days: days, cls: 'amber' };
    return { st: 'منتهي', days: days, cls: 'red' };
  };

  SAAS.tenantByCode = async function (code) {
    const rows = await PDB.byIndex('tenants', 'code', String(code || '').trim().toUpperCase());
    return rows[0] || null;
  };

  /** Create a new tenant end-to-end: record + isolated database + seed + admin user. */
  SAAS.createTenant = async function (opts) {
    const code = SAAS.makeCode();
    let attempts = 0;
    while (attempts < 5) {
      const exists = await SAAS.tenantByCode(code);
      if (!exists) break;
      attempts++;
    }
    const plan = SAAS.plan(opts.planId || 'trial');
    const sector = SAAS.sector(opts.sectorId);
    const months = (SAAS.duration(opts.durationId || 'm').months) || 1;
    const endsAt = new Date();
    endsAt.setDate(endsAt.getDate() + (plan.trial ? 14 : months * 30));

    const t = {
      id: KX.uid('tnt'), code: code,
      name: opts.name, sectorId: opts.sectorId, country: opts.country || 'EG',
      phone: opts.phone || '', ownerName: opts.ownerName || '',
      dbName: 'korvexa_t_' + code.toLowerCase(),
      planId: plan.id, usersPaid: opts.users || plan.users,
      subscription: {
        planId: plan.id, sectorId: opts.sectorId, durationId: opts.durationId || 'm',
        startedAt: KX.now(), endsAt: endsAt.toISOString(),
        monthlyUSD: SAAS.monthlyUSD(plan.id, opts.sectorId),
        siteAddon: false, autoRenew: !!opts.autoRenew
      },
      limits: { users: plan.users, branches: plan.branches, modules: plan.modules, trial: !!plan.trial },
      suspended: false, createdAt: KX.now()
    };
    await PDB.put('tenants', t);

    // prepare the isolated tenant database
    await KX.DB.use(t.dbName);
    await KX.DB.seed();
    await KX.DB.saveSettings({
      companyName: opts.name,
      phone: opts.phone || '',
      country: t.country
    });
    const tax = KX.Tax;
    if (tax && tax.country) {
      const c = tax.country(t.country);
      if (c) await KX.DB.saveSettings({ currency: c.currency, taxRate: c.vat });
    }
    // sector categories
    const cats = sector.cats.map(function (c, i) { return { id: 'sc_' + sector.id + '_' + i, name: c }; });
    await KX.DB.bulk('categories', cats);

    // tenant admin user (DB.seed() already created 'admin' — set its password,
    // or create a distinct account when a custom username was requested)
    if (!opts.adminPass || String(opts.adminPass).length < 6) {
      throw new Error('كلمة مرور مدير المنشأة مطلوبة (6 أحرف على الأقل)');
    }
    const wantedUser = String(opts.adminUser || 'admin').trim().toLowerCase();
    const seeded = (await KX.DB.all('users')).filter(function (u) { return u.role === 'admin'; })[0];
    if (seeded && seeded.username === wantedUser) {
      const { salt, hash, algo } = await KX.Auth.hashPassword(opts.adminPass);
      seeded.salt = salt; seeded.hash = hash; seeded.algo = algo;
      seeded.fullName = opts.ownerName || 'مدير المنشأة';
      seeded.mustChange = false;
      await KX.DB.put('users', seeded);
    } else {
      await KX.Auth.createUser({
        username: wantedUser,
        fullName: opts.ownerName || 'مدير المنشأة',
        role: 'admin',
        password: opts.adminPass
      });
    }

    if (opts.demo) await KX.DB.seedDemo();
    await KX.DB.audit('tenant_created', 'إنشاء المنشأة ' + opts.name + ' — كود ' + code);

    // subscription invoice (paid at signup; trial = 0)
    if (!plan.trial) {
      const q = SAAS.quote(plan.id, opts.sectorId, opts.durationId || 'm');
      await SAAS.issueInvoice(t, q.total, months, 'فاتورة اشتراك أول فترة');
    }
    return t;
  };

  SAAS.issueInvoice = async function (t, amountUSD, months, note) {
    const inv = {
      id: KX.uid('inv'), tenantId: t.id, tenantCode: t.code, tenantName: t.name,
      date: KX.today(), months: months || 1, amountUSD: amountUSD,
      status: 'مدفوع', method: opts_method(), note: note || '', createdAt: KX.now()
    };
    await PDB.put('subInv', inv);
    return inv;
  };
  function opts_method() { return 'تحويل بنكي / محفظة إلكترونية'; }

  SAAS.renew = async function (tenantId, durationId, planId) {
    const t = await PDB.get('tenants', tenantId);
    if (!t) throw new Error('المشترك غير موجود');
    const d = SAAS.duration(durationId);
    if (planId && planId !== t.planId) {
      const plan = SAAS.plan(planId);
      t.planId = planId;
      t.limits = { users: plan.users, branches: plan.branches, modules: plan.modules, trial: false };
      t.subscription.planId = planId;
    }
    const end = new Date(t.subscription.endsAt);
    const base = end.getTime() > Date.now() ? end : new Date();
    end.setTime(base.getTime() + d.months * 30 * 86400000);
    t.subscription.endsAt = end.toISOString();
    t.subscription.durationId = durationId;
    t.subscription.monthlyUSD = SAAS.monthlyUSD(t.planId, t.sectorId);
    t.suspended = false;
    await PDB.put('tenants', t);
    const q = SAAS.quote(t.planId, t.sectorId, durationId);
    await SAAS.issueInvoice(t, q.total, d.months, 'تجديد اشتراك (' + d.label + ')');
    return t;
  };

  SAAS.setSuspended = async function (tenantId, suspended) {
    const t = await PDB.get('tenants', tenantId);
    t.suspended = !!suspended;
    await PDB.put('tenants', t);
    return t;
  };

  SAAS.setSiteAddon = async function (tenantId, on) {
    const t = await PDB.get('tenants', tenantId);
    t.subscription.siteAddon = !!on;
    await PDB.put('tenants', t);
    return t;
  };

  SAAS.deleteTenant = async function (tenantId) {
    const t = await PDB.get('tenants', tenantId);
    if (!t) return;
    try { indexedDB.deleteDatabase(t.dbName); } catch (e) { /* noop */ }
    await PDB.del('tenants', tenantId);
  };

  /** Platform owner enters a tenant workspace (impersonation). */
  SAAS.impersonate = async function (tenantId) {
    const t = await PDB.get('tenants', tenantId);
    if (!t) throw new Error('المشترك غير موجود');
    await KX.DB.use(t.dbName);
    await KX.DB.seed();
    const admins = (await KX.DB.all('users')).filter(function (u) { return u.role === 'admin' && u.active !== false; });
    if (!admins.length) throw new Error('لا يوجد مستخدم مدير في هذه المنشأة');
    await KX.Auth.createSession(admins[0], {
      scope: 'tenant', tenantId: t.id, tenantCode: t.code, dbName: t.dbName, impersonated: true
    });
    window.location.href = 'app.html';
  };

  SAAS.loadTenantContext = async function (sess) {
    if (!sess || sess.scope !== 'tenant' || !sess.tenantId) return null;
    await PDB.open();
    const t = await PDB.get('tenants', sess.tenantId);
    if (!t) return null;
    KX.tenant = t;
    return t;
  };

  SAAS.mrr = async function () {
    const tenants = await PDB.all('tenants');
    let mrr = 0;
    tenants.forEach(function (t) {
      if (t.suspended) return;
      const st = SAAS.status(t);
      if (st.st === 'منتهي') return;
      mrr += t.subscription.monthlyUSD || 0;
      if (t.subscription.siteAddon) mrr += 5;
    });
    return KX.round2(mrr);
  };

  /* ============================================================
     PLATFORM OWNER CONSOLE (platform.html)
     ============================================================ */
  SAAS.renderConsole = async function (root) {
    const UI = KX.UI;
    root.appendChild(UI.el(
      '<div class="page-header"><div><h2 class="page-title"><span class="t-ico">🛰️</span>لوحة مالك المنصة</h2>' +
      '<div class="page-desc">إدارة المشتركين، الاشتراكات، القطاعات والفوترة — Korvexa Cloud Platform v' + KX.VERSION + '</div></div>' +
      '<div class="page-actions"><button class="btn btn-primary" id="ptNew">➕ مشترك جديد</button>' +
      '<button class="btn btn-outline" id="ptLogout">خروج ⏻</button></div></div>'));

    const tabs = UI.el('<div><div class="tabs">' +
      '<button class="tab-btn active" data-t="ov">📊 نظرة عامة</button>' +
      '<button class="tab-btn" data-t="ten">🏢 المشتركون</button>' +
      '<button class="tab-btn" data-t="plan">💳 الخطط والأسعار</button>' +
      '<button class="tab-btn" data-t="inv">🧾 فواتير الاشتراكات</button>' +
      '<button class="tab-btn" data-t="cloud">☁️ السحابة والمزامنة</button>' +
      '<button class="tab-btn" data-t="set">⚙️ إعدادات المنصة</button>' +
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

    document.getElementById('ptLogout').onclick = function () { KX.Auth.logout(); };
    document.getElementById('ptNew').onclick = function () { tenantWizard(); };

    async function loadTab(t) {
      pane.innerHTML = '';
      if (t === 'ov') return tabOverview(pane);
      if (t === 'ten') return tabTenants(pane);
      if (t === 'plan') return tabPlans(pane);
      if (t === 'inv') return tabInvoices(pane);
      if (t === 'cloud') return tabCloud(pane);
      if (t === 'set') return tabSettings(pane);
    }

    /* ----- overview ----- */
    async function tabOverview(pane) {
      const tenants = await PDB.all('tenants');
      const invs = (await PDB.all('subInv')).sort(function (a, b) { return b.date.localeCompare(a.date); });
      const mrr = await SAAS.mrr();
      const revenue = KX.sum(invs.map(function (i) { return i.amountUSD; }));
      const bySt = { نشط: 0, 'فترة سماح': 0, منتهي: 0 };
      tenants.forEach(function (t) { if (!t.suspended) bySt[SAAS.status(t).st]++; else bySt['منتهي']++; });
      const trial = tenants.filter(function (t) { return t.planId === 'trial'; }).length;
      const bySector = {};
      tenants.forEach(function (t) { const s = SAAS.sector(t.sectorId).name; bySector[s] = (bySector[s] || 0) + 1; });

      pane.appendChild(UI.el('<div class="kpi-row">' +
        UI.stat('إجمالي المشتركين', KX.num(tenants.length), 'c-cyan', trial + ' في فترة التجربة') +
        UI.stat('اشتراكات نشطة', KX.num(bySt['نشط']), 'c-green', bySt['فترة سماح'] + ' في فترة سماح') +
        UI.stat('الإيراد الشهري المتكرر MRR', '$' + KX.fmt(mrr), 'c-amber', 'شامل إضافات المواقع') +
        UI.stat('إجمالي المحصلات', '$' + KX.fmt(revenue), '', invs.length + ' فاتورة اشتراك') +
        '</div>'));

      const sectors = Object.keys(bySector).map(function (k, i) {
        return { label: k, value: bySector[k], color: UI.chart.PALETTE[i % UI.chart.PALETTE.length] };
      }).sort(function (a, b) { return b.value - a.value; });
      pane.appendChild(UI.el('<div class="grid-2">' +
        '<div class="card"><div class="card-title">توزيع المشتركين على القطاعات</div>' + UI.chart.donut(sectors) + '</div>' +
        '<div class="card"><div class="card-title">آخر فواتير الاشتراك</div>' + UI.table({
          columns: [
            { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
            { label: 'المشترك', key: 'tenantName' },
            { label: 'القيمة', key: 'amountUSD', fmt: function (v) { return '$' + KX.fmt(v); }, cls: 'num' }
          ],
          rows: invs.slice(0, 8), emptyMsg: 'لا توجد فواتير بعد'
        }) + '</div></div>'));

      // expiring soon
      const soon = tenants.filter(function (t) { return !t.suspended && SAAS.status(t).st !== 'منتهي' && SAAS.status(t).days <= 10; });
      if (soon.length) {
        pane.appendChild(UI.el('<div class="card"><div class="card-title">⏰ اشتراكات تنتهي خلال 10 أيام</div>' + UI.table({
          columns: [
            { label: 'الكود', key: 'code', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
            { label: 'المنشأة', key: 'name' },
            { label: 'ينتهي', fmt: function (v, r) { return KX.dateAr(r.subscription.endsAt) + ' <span class="badge amber">متبقي ' + SAAS.status(r).days + ' يوم</span>'; } },
            { label: 'إجراء', fmt: function (v, r) { return '<button class="btn btn-primary btn-sm" data-rn="' + r.id + '">تجديد</button>'; } }
          ],
          rows: soon, emptyMsg: ''
        }) + '</div>'));
        pane.querySelectorAll('[data-rn]').forEach(function (b) {
          b.onclick = function () { renewDialog(soon.find(function (x) { return x.id === b.getAttribute('data-rn'); })); };
        });
      }
    }

    /* ----- tenants ----- */
    async function tabTenants(pane) {
      const tenants = (await PDB.all('tenants')).sort(function (a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); });
      const card = UI.el('<div class="card"><div class="filters">' +
        '<div class="form-group" style="min-width:200px;"><label>بحث</label><input class="form-control" id="tQ" placeholder="الاسم / الكود"></div>' +
        '<div class="form-group"><label>الحالة</label><select class="form-control" id="tSt"><option value="">الكل</option><option>نشط</option><option>فترة سماح</option><option>منتهي</option><option>موقوف</option></select></div>' +
        '</div><div id="tTable"></div></div>');
      pane.appendChild(card);

      function render() {
        const q = (document.getElementById('tQ').value || '').toLowerCase();
        const st = document.getElementById('tSt').value;
        const list = tenants.filter(function (t) {
          const s = SAAS.status(t).st;
          const stNow = t.suspended ? 'موقوف' : s;
          if (q && !(t.name + ' ' + t.code).toLowerCase().includes(q)) return false;
          if (st && stNow !== st) return false;
          return true;
        });
        document.getElementById('tTable').innerHTML = UI.table({
          columns: [
            { label: 'الكود', key: 'code', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
            { label: 'المنشأة', key: 'name', fmt: function (v, r) { return '<b>' + KX.esc(v) + '</b><div class="form-hint">' + SAAS.sector(r.sectorId).icon + ' ' + SAAS.sector(r.sectorId).name + ' — خطة ' + SAAS.plan(r.planId).name + '</div>'; } },
            { label: 'الدولة', key: 'country', fmt: function (v) { const c = KX.Tax && KX.Tax.country(v); return c ? c.flag + ' ' + c.name : KX.esc(v); } },
            { label: 'السعر الشهري', fmt: function (v, r) { return '$' + KX.fmt(r.subscription.monthlyUSD) + (r.subscription.siteAddon ? '<div class="form-hint">+ $5 موقع</div>' : ''); }, cls: 'num' },
            { label: 'ينتهي', fmt: function (v, r) { return KX.dateAr(r.subscription.endsAt); } },
            { label: 'الحالة', fmt: function (v, r) {
                if (r.suspended) return UI.badge('موقوف', 'red');
                const s = SAAS.status(r);
                return UI.badge(s.st + (s.days > 0 ? ' (' + s.days + ' يوم)' : ''), s.cls);
              } },
            { label: 'إجراءات', fmt: function (v, r) {
                return '<div class="flex-row" style="gap:4px;">' +
                  '<button class="btn btn-primary btn-sm" data-rn="' + r.id + '" title="تجديد">🔄</button>' +
                  '<button class="btn btn-outline btn-sm" data-im="' + r.id + '" title="دخول للنظام">🚪</button>' +
                  '<button class="btn btn-outline btn-sm" data-site="' + r.id + '" title="إضافة الموقع (+$5)">' + (r.subscription.siteAddon ? '🌐✓' : '🌐') + '</button>' +
                  '<button class="btn btn-outline btn-sm" data-sp="' + r.id + '" title="' + (r.suspended ? 'تنشيط' : 'تعليق') + '">' + (r.suspended ? '▶️' : '⏸️') + '</button>' +
                  '<button class="btn btn-danger-soft btn-sm" data-del="' + r.id + '" title="حذف">🗑️</button>' +
                  '</div>';
              } }
          ],
          rows: list, emptyMsg: 'لا يوجد مشتركون — اضغط "مشترك جديد"'
        });

        pane.querySelectorAll('[data-rn]').forEach(function (b) { b.onclick = function () { renewDialog(tenants.find(function (x) { return x.id === b.getAttribute('data-rn'); })); }; });
        pane.querySelectorAll('[data-im]').forEach(function (b) {
          b.onclick = async function () {
            const t = tenants.find(function (x) { return x.id === b.getAttribute('data-im'); });
            const ok = await UI.confirm('الدخول لنظام "' + t.name + '" بصلاحيات مدير المنشأة؟');
            if (ok) SAAS.impersonate(t.id);
          };
        });
        pane.querySelectorAll('[data-site]').forEach(function (b) {
          b.onclick = async function () {
            const t = tenants.find(function (x) { return x.id === b.getAttribute('data-site'); });
            const on = !t.subscription.siteAddon;
            await SAAS.setSiteAddon(t.id, on);
            UI.toast(on ? 'تم تفعيل إضافة الموقع الإلكتروني (+$5/شهر)' : 'تم إلغاء إضافة الموقع', 'success');
            render();
          };
        });
        pane.querySelectorAll('[data-sp]').forEach(function (b) {
          b.onclick = async function () {
            const t = tenants.find(function (x) { return x.id === b.getAttribute('data-sp'); });
            await SAAS.setSuspended(t.id, !t.suspended);
            UI.toast(t.suspended ? 'تم تعليق المشترك' : 'تم تنشيط المشترك', 'success');
            render();
          };
        });
        pane.querySelectorAll('[data-del]').forEach(function (b) {
          b.onclick = async function () {
            const t = tenants.find(function (x) { return x.id === b.getAttribute('data-del'); });
            const ok = await UI.confirm('حذف "' + t.name + '" نهائياً مع كل قاعدة بياناته؟ لا يمكن التراجع!', { danger: true });
            if (!ok) return;
            await SAAS.deleteTenant(t.id);
            UI.toast('تم الحذف', 'success');
            tabTenants(pane);
          };
        });
      }
      document.getElementById('tQ').oninput = render;
      document.getElementById('tSt').onchange = render;
      render();
    }

    /* ----- plans ----- */
    function tabPlans(pane) {
      pane.appendChild(UI.el('<div class="card"><div class="card-title">الخطط والأسعار (USD شهرياً قبل مضاعف القطاع)</div><div class="plan-grid">' +
        SAAS.PLANS.filter(function (p) { return p.id !== 'trial'; }).map(function (p) {
          return '<div class="plan-card' + (p.popular ? ' popular' : '') + '" style="border-top-color:' + p.color + ';">' +
            (p.popular ? '<div class="pc-badge">الأكثر اختياراً</div>' : '') +
            '<h3>' + p.name + '</h3><div class="pc-price">$' + p.monthlyUSD + '<span>/شهر</span></div>' +
            '<div class="pc-desc">' + KX.esc(p.desc) + '</div>' +
            '<ul>' + p.features.map(function (f) { return '<li>✔ ' + KX.esc(f) + '</li>'; }).join('') + '</ul>' +
            '<div class="pc-limits">👤 ' + p.users + ' مستخدم • 🏬 ' + p.branches + ' فرع</div></div>';
        }).join('') + '</div></div>'));
      pane.appendChild(UI.el('<div class="card"><div class="card-title">مضاعف القطاعات — اشتراكات أعلى للقطاعات الأعلى ربحية في السوق العربي</div>' +
        UI.table({
          columns: [
            { label: 'القطاع', fmt: function (v, r) { return r.icon + ' <b>' + r.name + '</b>'; } },
            { label: 'المضاعف', key: 'mult', fmt: function (v) { return '<b>×' + v.toFixed(2) + '</b>'; }, cls: 'num' },
            { label: 'أساسي', fmt: function (r) { return '$' + KX.fmt(SAAS.monthlyUSD('basic', r.id)); }, cls: 'num' },
            { label: 'احترافي', fmt: function (r) { return '$' + KX.fmt(SAAS.monthlyUSD('pro', r.id)); }, cls: 'num' },
            { label: 'أعمال', fmt: function (r) { return '$' + KX.fmt(SAAS.monthlyUSD('business', r.id)); }, cls: 'num' },
            { label: 'مؤسسي', fmt: function (r) { return '$' + KX.fmt(SAAS.monthlyUSD('enterprise', r.id)); }, cls: 'num' }
          ],
          rows: SAAS.SECTORS.slice().sort(function (a, b) { return b.mult - a.mult; }), emptyMsg: ''
        }) +
        '<div class="form-hint" style="margin-top:10px;">خصومات المدة: شهري بدون خصم • ربع سنوي 5% • نصف سنوي 10% • سنوي 20%. إضافة الموقع الإلكتروني +$5 شهرياً لأي خطة.</div></div>'));
    }

    /* ----- invoices ----- */
    async function tabInvoices(pane) {
      const invs = (await PDB.all('subInv')).sort(function (a, b) { return b.date.localeCompare(a.date); });
      const total = KX.sum(invs.map(function (i) { return i.amountUSD; }));
      pane.appendChild(UI.el('<div class="kpi-row">' +
        UI.stat('عدد الفواتير', KX.num(invs.length), 'c-cyan') +
        UI.stat('إجمالي المحصلات', '$' + KX.fmt(total), 'c-green') +
        '</div>'));
      pane.appendChild(UI.el('<div class="card"><div id="invT"></div><div id="invAct" style="margin-top:10px;"></div></div>'));
      document.getElementById('invT').innerHTML = UI.table({
        columns: [
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'المشترك', key: 'tenantName', fmt: function (v, r) { return '<b>' + KX.esc(v) + '</b><div class="form-hint">' + KX.esc(r.tenantCode) + '</div>'; } },
          { label: 'الشهور', key: 'months', cls: 'num' },
          { label: 'المبلغ', key: 'amountUSD', fmt: function (v) { return '$' + KX.fmt(v); }, cls: 'num' },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, 'green'); } },
          { label: 'ملاحظة', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } }
        ],
        rows: invs.slice(0, 200), emptyMsg: 'لا توجد فواتير'
      });
      document.getElementById('invAct').appendChild(UI.reportBar(function () {
        UI.csv('subscription_invoices', ['التاريخ', 'المشترك', 'الكود', 'الشهور', 'USD', 'الحالة'],
          invs.map(function (i) { return [i.date, i.tenantName, i.tenantCode, i.months, i.amountUSD, i.status]; }));
      }, null));
    }

    /* ----- cloud sync ----- */
    async function tabCloud(pane) {
      const Cloud = KX.Cloud;
      const c = Cloud.getCfg();

      pane.appendChild(UI.el('<div class="card"><div class="card-title">☁️ المزامنة السحابية (Supabase)</div>' +
        '<div class="alert-box ' + (c ? 'ok' : 'warn-box') + '">' + (c
          ? 'متصل بمشروع Supabase: <b>' + KX.esc(c.url) + '</b> — بحساب <b>' + KX.esc(c.email) + '</b>. الداتا اللي ترفعها تظهر من أي جهاز تسجل منه بنفس الإعدادات.'
          : 'غير متصل — بيانات لوحة المنصة حالياً محفوظة في متصفح هذا الجهاز فقط. اربط المنصة بمشروع Supabase خاص بك لتظهر ومتزامنة من أي جهاز/متصفح.') + '</div>' +
        '<div class="form-grid">' +
        '<div class="form-group"><label>رابط المشروع (Project URL)</label><input class="form-control mono" id="clUrl" dir="ltr" placeholder="https://xxxx.supabase.co" value="' + KX.esc(c ? c.url : '') + '"></div>' +
        '<div class="form-group"><label>المفتاح العام (anon public key)</label><input class="form-control mono" id="clKey" dir="ltr" placeholder="eyJhbGciOi..." value=""></div>' +
        '<div class="form-group"><label>بريد Supabase (حساب Auth)</label><input class="form-control mono" id="clEmail" dir="ltr" placeholder="owner@example.com" value="' + KX.esc(c ? c.email : '') + '"></div>' +
        '<div class="form-group"><label>كلمة مرور Supabase ' + (c ? '(اتركها فارغة للإبقاء على المحفوظة)' : '') + '</label><input class="form-control" id="clPass" type="password" placeholder="' + (c ? '••••••••' : 'كلمة مرور حساب Auth في Supabase') + '"></div>' +
        '</div><div class="flex-row" style="margin-top:14px;gap:10px;flex-wrap:wrap;">' +
        '<button class="btn btn-primary" id="clSave">💾 حفظ واختبار الاتصال</button>' +
        (c ? '<button class="btn btn-outline" id="clPush">⬆️ رفع بيانات المنصة للسحابة</button>' +
        '<button class="btn btn-outline" id="clPull">⬇️ استعادة بيانات المنصة من السحابة</button>' +
        '<button class="btn btn-outline" id="clOff" style="border-color:#fecaca;color:var(--red);">🔌 قطع الاتصال</button>' : '') +
        '</div>' +
        '<div class="form-hint" style="margin-top:10px;">خطوات الإعداد الكاملة + سكربت SQL في ملف <b>SUPABASE-SETUP.md</b> داخل الحزمة. المفتاح anon عام بطبيعته والحماية الفعلية بـ RLS + حساب Auth الخاص بك.</div></div>'));

      document.getElementById('clSave').onclick = async function () {
        const pass = document.getElementById('clPass').value;
        try {
          Cloud.saveCfg(
            document.getElementById('clUrl').value,
            document.getElementById('clKey').value || (c && c.key) || '',
            document.getElementById('clEmail').value,
            pass || (c && c.pass)
          );
          UI.toast('جارٍ اختبار الاتصال…', 'info');
          await Cloud.withTimeout(Cloud.test(), 15000);
          UI.toast('تم الاتصال بنجاح — اضغط «رفع بيانات المنصة» لمزامنة أول نسخة', 'success');
          loadTab('cloud');
        } catch (e) { UI.toast(e.message || e, 'error'); }
      };

      if (c) {
        document.getElementById('clPush').onclick = async function () {
          try {
            const n = await Cloud.withTimeout(Cloud.pushPlatform(), 30000);
            UI.toast('تم رفع ' + n + ' سجل من بيانات المنصة للسحابة', 'success');
          } catch (e) { UI.toast(e.message || e, 'error'); }
        };
        document.getElementById('clPull').onclick = async function () {
          if (!(await UI.confirm('سيتم استبدال بيانات لوحة المنصة على هذا الجهاز بنسخة السحابة (المشتركون، الاشتراكات، الإعدادات). متابعة؟', { danger: true }))) return;
          try {
            const ok = await Cloud.withTimeout(Cloud.pullPlatform(), 30000);
            UI.toast(ok ? 'تمت الاستعادة من السحابة' : 'السحابة فاضية — لم يتغير شيء', ok ? 'success' : 'warn');
            loadTab('cloud');
          } catch (e) { UI.toast(e.message || e, 'error'); }
        };
        document.getElementById('clOff').onclick = async function () {
          if (!(await UI.confirm('قطع الاتصال بالسحابة؟ البيانات المحلية على هذا الجهاز لن تتأثر.', { danger: true }))) return;
          Cloud.clearCfg();
          UI.toast('تم قطع الاتصال', 'success');
          loadTab('cloud');
        };
      }

      /* ----- tenant snapshots ----- */
      if (!c) return;
      const sec = UI.el('<div class="card" style="margin-top:18px;"><div class="card-title">🏢 نسخ المنشآت في السحابة</div>' +
        '<div class="form-hint" style="margin-bottom:10px;">ارفع نسخة كاملة من قاعدة أي منشأة لتستعيدها على أي جهاز آخر (نقل الجهاز، النسخ الاحتياطي، التشغيل من مكان آخر).</div>' +
        '<div id="clSnapHost"><div class="skeleton-line" style="width:70%;"></div></div></div>');
      pane.appendChild(sec);
      const host = sec.querySelector('#clSnapHost');
      const tenants = await PDB.all('tenants');
      let snaps = [];
      try { snaps = await Cloud.withTimeout(Cloud.listSnapshots(), 15000); } catch (e) {
        host.innerHTML = '<div class="alert-box error">تعذر جلب قائمة النسخ: ' + KX.esc(e.message || e) + '</div>';
        return;
      }
      host.innerHTML = UI.table({
        columns: [
          { label: 'المنشأة', key: 'name' },
          { label: 'الكود', key: 'code', cls: 'mono' },
          { label: 'نسخة سحابية', fmt: function (v, r) { const s = snaps.find(function (x) { return x.code === r.code; }); return s ? 'موجودة (' + KX.dateTimeAr(s.exportedAt) + ')' : '—'; } },
          { label: 'إجراءات', html: function (r) {
            return '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
              '<button class="btn btn-outline btn-sm" data-act="up" data-code="' + KX.esc(r.code) + '">⬆️ رفع</button>' +
              '<button class="btn btn-outline btn-sm" data-act="down" data-code="' + KX.esc(r.code) + '">⬇️ استعادة</button>' +
              '<button class="btn btn-outline btn-sm" data-act="del" data-code="' + KX.esc(r.code) + '" style="color:var(--red);">🗑️</button>' +
              '</div>';
          } }
        ],
        rows: tenants,
        emptyMsg: 'لا يوجد مشتركون بعد'
      });

      function byCode(code) { return tenants.find(function (t) { return t.code === code; }); }
      host.querySelectorAll('button[data-act]').forEach(function (btn) {
        const r = byCode(btn.getAttribute('data-code'));
        if (!r) return;
        const act = btn.getAttribute('data-act');
        if (act === 'up') {
          btn.onclick = async function () {
            btn.disabled = true; btn.textContent = '⏳ جارٍ الرفع…';
            try { await Cloud.withTimeout(Cloud.pushTenantSnapshot(r), 60000); UI.toast('تم رفع نسخة ' + r.code + ' للسحابة', 'success'); }
            catch (e) { UI.toast(e.message || e, 'error'); }
            btn.disabled = false; btn.textContent = '⬆️ رفع';
          };
        } else if (act === 'down') {
          btn.onclick = async function () {
            if (!(await UI.confirm('سيتم استبدال قاعدة بيانات المنشأة ' + r.code + ' على هذا الجهاز بنسخة السحابة. متابعة؟', { danger: true }))) return;
            btn.disabled = true; btn.textContent = '⏳ جارٍ الاستعادة…';
            try { await Cloud.withTimeout(Cloud.pullTenantSnapshot(r), 60000); UI.toast('تمت استعادة نسخة ' + r.code + ' من السحابة', 'success'); }
            catch (e) { UI.toast(e.message || e, 'error'); }
            btn.disabled = false; btn.textContent = '⬇️ استعادة';
          };
        } else if (act === 'del') {
          btn.onclick = async function () {
            if (!(await UI.confirm('حذف النسخة السحابية للمنشأة ' + r.code + '؟ (النسخة المحلية لن تتأثر)', { danger: true }))) return;
            try { await Cloud.deleteSnapshot(r.code); UI.toast('حُذفت النسخة السحابية', 'success'); loadTab('cloud'); }
            catch (e) { UI.toast(e.message || e, 'error'); }
          };
        }
      });
    }

    /* ----- settings ----- */
    async function tabSettings(pane) {
      const me = await PDB.byIndex('pt_users', 'username', KX.session.username);
      const card = UI.el('<div class="card"><div class="card-title">حساب مالك المنصة</div><div class="form-grid">' +
        '<div class="form-group"><label>اسم المستخدم</label><input class="form-control" value="' + KX.esc(KX.session.username) + '" readonly></div>' +
        '<div class="form-group"><label>كلمة المرور الجديدة</label><input type="password" class="form-control" id="poPass" placeholder="6 أحرف على الأقل"></div>' +
        '</div><div class="flex-row" style="margin-top:14px;"><button class="btn btn-primary" id="poSave">💾 تحديث كلمة المرور</button></div>' +
        '<div class="alert-box ok" style="margin-top:14px;">ملاحظة تشغيلية: لوحة المالك منفصلة تماماً عن أنظمة المشتركين — كل مشترك له قاعدة بيانات مستقلة (IndexedDB منفصلة) ولا يمكن لأي مشترك رؤية بيانات مشترك آخر.</div></div>');
      pane.appendChild(card);
      document.getElementById('poSave').onclick = async function () {
        const pass = document.getElementById('poPass').value;
        if (!pass || pass.length < 8) return UI.toast('كلمة المرور 8 أحرف على الأقل', 'warn');
        const u = me[0];
        const { salt, hash, algo } = await KX.Auth.hashPassword(pass);
        u.salt = salt; u.hash = hash; u.algo = algo; u.mustChange = false;
        await PDB.put('pt_users', u);
        const sess = JSON.parse(localStorage.getItem(KX.SESSION_KEY) || 'null');
        if (sess) { sess.mustChange = false; localStorage.setItem(KX.SESSION_KEY, JSON.stringify(sess)); }
        if (KX.Cloud && KX.Cloud.configured()) {
          try { await KX.Cloud.withTimeout(KX.Cloud.pushPlatform(), 30000); UI.toast('تم تحديث كلمة المرور ومزامنتها مع السحابة', 'success'); }
          catch (e) { UI.toast('تم التحديث محلياً — تعذر الرفع للسحابة: ' + (e.message || e), 'warn'); }
        } else {
          UI.toast('تم تحديث كلمة المرور', 'success');
        }
      };
    }

    /* ----- tenant wizard ----- */
    async function tenantWizard() {
      const v = await UI.formModal({
        title: 'إضافة مشترك جديد (منشأة)',
        wide: true,
        fields: [
          { name: 'name', label: 'اسم المنشأة', required: true, hint: 'يظهر في الفواتير والشاشات' },
          { name: 'sectorId', label: 'القطاع', type: 'select', required: true, options: SAAS.SECTORS.map(function (s) { return { value: s.id, label: s.icon + ' ' + s.name + ' (×' + s.mult.toFixed(2) + ')' }; }) },
          { name: 'planId', label: 'الخطة', type: 'select', required: true, options: SAAS.PLANS.filter(function (p) { return p.id !== 'trial'; }).map(function (p) { return { value: p.id, label: p.name + ' — $' + p.monthlyUSD + '/شهر' }; }) },
          { name: 'durationId', label: 'مدة الاشتراك', type: 'select', options: SAAS.DURATIONS.map(function (d) { return { value: d.id, label: d.label + (d.disc ? ' (خصم ' + Math.round(d.disc * 100) + '%)' : '') }; }) },
          { name: 'country', label: 'دولة الامتثال الضريبي', type: 'select', options: (KX.Tax ? KX.Tax.COUNTRIES.map(function (c) { return { value: c.code, label: c.flag + ' ' + c.name }; }) : [{ value: 'EG', label: '🇪🇬 مصر' }]) },
          { name: 'phone', label: 'هاتف المنشأة' },
          { name: 'ownerName', label: 'اسم مالك المنشأة' },
          { name: 'adminUser', label: 'اسم مستخدم المدير (إنجليزي)', value: 'admin', required: true },
          { name: 'adminPass', label: 'كلمة مرور المدير', type: 'password', required: true, hint: '6 أحرف على الأقل' },
          { name: 'demo', label: 'تعبئة بيانات تجريبية واقعية', type: 'checkbox', value: true }
        ],
        submitLabel: 'إنشاء المنشأة وفتح قاعدة بياناتها',
        onSubmit: async function (vv) {
          if (vv.adminPass.length < 6) throw new Error('كلمة المرور 6 أحرف على الأقل');
          const t = await SAAS.createTenant(vv);
          UI.toast('تم إنشاء المنشأة — كود الدخول: ' + t.code, 'success');
        }
      });
      if (v) {
        const t = await PDB.all('tenants');
        const newest = t.sort(function (a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); })[0];
        const m = UI.modal({
          title: '✅ تم إنشاء المنشأة',
          body: '<div style="text-align:center;padding:8px;"><div style="font-size:2.2rem;">🏢</div>' +
            '<h3 style="font-weight:900;margin:6px 0;">' + KX.esc(v.name) + '</h3>' +
            '<div class="form-hint">كود الدخول الذي يستخدمه المدير في صفحة تسجيل الدخول:</div>' +
            '<div class="mono" style="font-size:1.6rem;font-weight:900;color:var(--primary);letter-spacing:2px;margin:8px 0;">' + newest.code + '</div>' +
            '<div class="form-hint">اسم المستخدم: <b>' + KX.esc(v.adminUser) + '</b> — انسخ الكود وسلمه للعميل.</div></div>',
          footer: true
        });
        const go = UI.el('<button class="btn btn-primary">🚪 دخول لنظام المنشأة الآن</button>');
        go.onclick = function () { m.close(); SAAS.impersonate(newest.id); };
        m.foot.appendChild(go);
        loadTab('ten');
      }
    }

    /* ----- renew dialog ----- */
    function renewDialog(t) {
      UI.formModal({
        title: 'تجديد اشتراك: ' + t.name + ' (' + t.code + ')',
        fields: [
          { name: 'durationId', label: 'مدة التجديد', type: 'select', options: SAAS.DURATIONS.map(function (d) { return { value: d.id, label: d.label + (d.disc ? ' (خصم ' + Math.round(d.disc * 100) + '%)' : '') }; }) },
          { name: 'planId', label: 'تغيير الخطة (اختياري)', type: 'select', options: SAAS.PLANS.filter(function (p) { return p.id !== 'trial'; }).map(function (p) { return { value: p.id, label: p.name + (p.id === t.planId ? ' — الحالية' : '') }; }), value: t.planId }
        ],
        submitLabel: 'تأكيد التجديد وإصدار الفاتورة',
        onSubmit: async function (vv) {
          const q = SAAS.quote(vv.planId, t.sectorId, vv.durationId);
          const ok = await UI.confirm('قيمة التجديد: $' + KX.fmt(q.total) + ' (' + q.months + ' شهر). تأكيد؟');
          if (!ok) throw new Error('ملغي');
          await SAAS.renew(t.id, vv.durationId, vv.planId);
          UI.toast('تم التجديد وإصدار الفاتورة', 'success');
          loadTab('ten');
        }
      });
    }

    await loadTab('ov');
  };
})();
