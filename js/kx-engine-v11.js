/* ============================================================================
   Korvexa Cloud ERP v11.0 — Next-Gen Contextual Policy & SaaS Core Engine
   Full Implementation (Part 1 of 2):
   - 4-Tier Policy Engine (Platform -> Tenant -> Branch -> Role)
   - Modern Slide-Over Policy Drawer with Live Search, Scope Switch & Reset
   - Dual-Currency SaaS Plan Engine (Local EGP / Global USD) & Offline Queue
   ============================================================================ */
(function () {
  'use strict';

  const KX = (window.KX = window.KX || {});
  const UI = KX.UI;
  const PAGES = (KX.pages = KX.pages || {});

  /* ============================================================
     1. DUAL-CURRENCY SAAS PLAN ENGINE & OFFLINE-FIRST QUEUE
     ============================================================ */
  const DEFAULT_PLANS_V11 = [
    {
      id: 'trial',
      nameAr: 'تجربة مجانية (7 أيام)',
      nameEn: 'Free Trial (7 Days)',
      days: 7,
      priceEGP: 0,
      priceUSD: 0,
      extraUserEGP: 0,
      extraUserUSD: 0,
      branches: 1,
      warehouses: 1,
      users: 2,
      supportSessions: 1,
      trainingSessions: 1,
      modules: ['sales', 'purchases', 'inventory', 'accounting', 'treasury', 'hr', 'fleet', 'marketing', 'site', 'tax', 'ai'],
      trial: true
    },
    {
      id: 'basic',
      nameAr: 'الباقة الأساسية',
      nameEn: 'Basic Plan',
      days: 30,
      priceEGP: 299,
      priceUSD: 15,
      extraUserEGP: 75,
      extraUserUSD: 4,
      branches: 1,
      warehouses: 5,
      users: 3,
      supportSessions: 2,
      trainingSessions: 1,
      modules: ['sales', 'purchases', 'inventory', 'accounting', 'treasury']
    },
    {
      id: 'pro',
      nameAr: 'الباقة الاحترافية',
      nameEn: 'Professional Plan',
      days: 30,
      priceEGP: 599,
      priceUSD: 29,
      extraUserEGP: 70,
      extraUserUSD: 3.5,
      branches: 3,
      warehouses: 10,
      users: 8,
      supportSessions: 5,
      trainingSessions: 3,
      modules: ['sales', 'purchases', 'inventory', 'accounting', 'treasury', 'hr', 'fleet', 'marketing']
    },
    {
      id: 'enterprise',
      nameAr: 'باقة المؤسسات',
      nameEn: 'Enterprise Plan',
      days: 30,
      priceEGP: 1299,
      priceUSD: 59,
      extraUserEGP: 60,
      extraUserUSD: 3,
      branches: 999,
      warehouses: 999,
      users: 20,
      supportSessions: 10,
      trainingSessions: 999,
      modules: ['sales', 'purchases', 'inventory', 'accounting', 'treasury', 'hr', 'fleet', 'marketing', 'site', 'tax', 'ai']
    }
  ];

  const PlansEngine = (KX.Plans = {
    getCatalog: function () {
      try {
        const custom = JSON.parse(localStorage.getItem('kx_v11_plans_catalog') || 'null');
        if (Array.isArray(custom) && custom.length) return custom;
      } catch (e) {}
      return DEFAULT_PLANS_V11;
    },

    saveCatalog: function (plans) {
      localStorage.setItem('kx_v11_plans_catalog', JSON.stringify(plans));
    },

    isLocalEgypt: function () {
      return ((KX.currency && KX.currency()) || 'EGP') === 'EGP';
    },

    formatPlanPrice: function (plan) {
      if (plan.trial || (plan.priceEGP === 0 && plan.priceUSD === 0)) return 'مجاناً';
      return PlansEngine.isLocalEgypt()
        ? KX.fmt(plan.priceEGP) + ' ج.م / شهرياً'
        : '$' + KX.fmt(plan.priceUSD) + ' USD / mo';
    },

    getSubscriptionMetrics: function (tenant) {
      const t = tenant || (KX.Cloud && KX.Cloud.getSession() && KX.Cloud.getSession().tenant) || {};
      const planId = String(t.plan || 'trial').toLowerCase();
      const planObj = PlansEngine.getCatalog().find(function (p) { return p.id === planId; }) || DEFAULT_PLANS_V11[0];

      const startIso = t.created_at || t.plan_started_at || KX.today();
      const totalDays = Number(t.plan_days) || planObj.days || 30;
      const endIso = t.plan_expires_at || new Date(new Date(startIso).getTime() + totalDays * 86400000).toISOString();

      const nowMs = Date.now();
      const startMs = new Date(startIso).getTime() || nowMs;
      const endMs = new Date(endIso).getTime() || (nowMs + totalDays * 86400000);

      const elapsedDays = Math.max(0, Math.floor((nowMs - startMs) / 86400000));
      const remainingDays = Math.max(0, Math.ceil((endMs - nowMs) / 86400000));
      const pctUsed = Math.min(100, Math.max(0, Math.round((elapsedDays / Math.max(1, totalDays)) * 100)));

      return {
        plan: planObj,
        startDate: startIso.slice(0, 10),
        endDate: endIso.slice(0, 10),
        totalDays: totalDays,
        elapsedDays: elapsedDays,
        remainingDays: remainingDays,
        pctUsed: pctUsed,
        expired: remainingDays === 0,
        nearExpiry: remainingDays > 0 && remainingDays <= 7,
        maxBranches: Number(t.max_branches) || planObj.branches,
        maxWarehouses: Number(t.max_warehouses) || planObj.warehouses,
        maxUsers: Number(t.max_users) || (planObj.users + (Number(t.extra_users) || 0)),
        supportRemaining: t.support_sessions_left != null ? Number(t.support_sessions_left) : planObj.supportSessions,
        trainingRemaining: t.training_sessions_left != null ? Number(t.training_sessions_left) : planObj.trainingSessions
      };
    },

    checkQuota: async function (resourceType) {
      const m = PlansEngine.getSubscriptionMetrics();
      if (m.expired) {
        return { allowed: false, reason: 'انتهت مدة اشتراكك الحالية. يمكنك استعراض وتصدير بياناتك، ويرجى تجديد الباقة لإضافة سجلات جديدة.' };
      }
      if (resourceType === 'warehouse') {
        const activeWh = (await KX.DB.all('warehouses')).filter(function (w) { return w.active !== false; });
        if (activeWh.length >= m.maxWarehouses) {
          return { allowed: false, reason: 'وصلت للحد الأقصى للمخازن النشطة في باقتك (' + activeWh.length + ' / ' + m.maxWarehouses + '). يمكنك تعطيل مخزن غير مستخدم أو ترقية الباقة.' };
        }
      }
      if (resourceType === 'branch') {
        const activeBr = (await KX.DB.all('branches')).filter(function (b) { return b.active !== false; });
        if (activeBr.length >= m.maxBranches) {
          return { allowed: false, reason: 'وصلت للحد الأقصى للفروع النشطة في باقتك (' + activeBr.length + ' / ' + m.maxBranches + '). يرجى ترقية الباقة لإضافة فروع إضافية.' };
        }
      }
      if (resourceType === 'user') {
        const users = (await KX.DB.all('users')).filter(function (u) { return u.active !== false; });
        if (users.length >= m.maxUsers) {
          const seatCost = PlansEngine.isLocalEgypt() ? (m.plan.extraUserEGP + ' ج.م/شهرياً') : ('$' + m.plan.extraUserUSD + '/mo');
          return { allowed: false, reason: 'استهلكت جميع مقاعد المستخدمين (' + users.length + ' / ' + m.maxUsers + '). تكلفة المقعد الإضافي: ' + seatCost + '.' };
        }
      }
      return { allowed: true };
    }
  });

  /* Offline-First Sync Queue for POS & Unstable Connections */
  const OfflineQueue = (KX.OfflineQueue = {
    KEY: 'kx_offline_sync_queue_v11',
    enqueue: function (action, payload) {
      const q = OfflineQueue.all();
      q.push({ id: KX.uid('oq'), action: action, payload: payload, ts: KX.now(), synced: false });
      localStorage.setItem(OfflineQueue.KEY, JSON.stringify(q));
    },
    all: function () {
      try { return JSON.parse(localStorage.getItem(OfflineQueue.KEY) || '[]'); } catch (e) { return []; }
    },
    flush: async function () {
      const pending = OfflineQueue.all().filter(function (x) { return !x.synced; });
      if (!pending.length || !navigator.onLine) return 0;
      if (KX.Cloud && KX.Cloud.getSession() && KX.Cloud.syncWorkspaceUp) {
        await KX.Cloud.syncWorkspaceUp();
        localStorage.setItem(OfflineQueue.KEY, '[]');
        return pending.length;
      }
      return 0;
    }
  });

  window.addEventListener('online', function () {
    OfflineQueue.flush().then(function (cnt) {
      if (cnt > 0 && UI && UI.toast) UI.toast('☁️ عاد الاتصال — تمت مزامنة ' + cnt + ' عملية معلقة تلقائياً', 'success');
    });
  });

  /* ============================================================
     2. 4-TIER CONTEXTUAL POLICY ENGINE (Slide-Over Drawer)
     (Platform -> Tenant -> Branch Override -> Role Override)
     ============================================================ */
  const POLICY_SCHEMAS = {
    sales: {
      title: 'سياسات المبيعات ونقاط البيع',
      fields: [
        { key: 'maxDiscountPct', label: 'أقصى نسبة خصم مسموحة (%)', type: 'number', def: 15, min: 0, max: 100 },
        { key: 'autoPostSales', label: 'ترحيل القيود والمخزون تلقائياً عند الاعتماد', type: 'checkbox', def: true },
        { key: 'defaultPrintTemplate', label: 'قالب الطباعة الافتراضي للفواتير', type: 'select', def: 'a4', options: [
          { value: 'a4', label: 'A4 رسمي بالشعار والختم' },
          { value: 'a5', label: 'A5 نصف ورقة' },
          { value: 'thermal80', label: 'حراري 80 مم (POS)' },
          { value: 'thermal58', label: 'حراري 58 مم (محمول)' },
          { value: 'dotmatrix', label: 'نقطي مسطرجة (بورق متصل)' }
        ] },
        { key: 'allowPriceEdit', label: 'السماح بتعديل سعر البيع داخل الفاتورة', type: 'checkbox', def: true }
      ]
    },
    inventory: {
      title: 'سياسات المخازن والجرد',
      fields: [
        { key: 'costingMethod', label: 'طريقة تسعير المخزون', type: 'select', def: 'wac', options: [
          { value: 'wac', label: 'المتوسط المرجح (WAC)' },
          { value: 'fifo', label: 'الوارد أولاً صادر أولاً (FIFO)' }
        ] },
        { key: 'allowNegativeStock', label: 'السماح بالبيع مع رصيد مخزني سالب', type: 'checkbox', def: false },
        { key: 'defaultMinQty', label: 'حد التنبيه الافتراضي للأصناف الجديدة', type: 'number', def: 5, min: 0 }
      ]
    },
    accounting: {
      title: 'سياسات المحاسبة وإغلاق الفترات',
      fields: [
        { key: 'periodLockDate', label: 'تاريخ إغلاق الفترة المحاسبية (يمنع الإضافة/العكس قبله)', type: 'date', def: '' },
        { key: 'strictBalancedEntries', label: 'منع ترحيل أي قيد غير متوازن', type: 'checkbox', def: true },
        { key: 'autoNumberJournal', label: 'ترقيم تلقائي متسلسل للقيود', type: 'checkbox', def: true }
      ]
    },
    hr: {
      title: 'سياسات الموارد البشرية والحضور الجغرافي',
      fields: [
        { key: 'weekStartDay', label: 'بداية أسبوع العمل', type: 'select', def: 'sun', options: [
          { value: 'sat', label: 'السبت' },
          { value: 'sun', label: 'الأحد' },
          { value: 'mon', label: 'الإثنين' }
        ] },
        { key: 'gpsRadiusMeters', label: 'نطاق الحضور الجغرافي المسموح حول الفرع (بالمتر)', type: 'number', def: 150, min: 10 },
        { key: 'socialInsurancePct', label: 'نسبة التأمينات الاجتماعية للموظف (%)', type: 'number', def: 11, min: 0, max: 50 },
        { key: 'enforceDeviceLock', label: 'ربط الحضور ببصمة جهاز الموظف لمنع التلاعب', type: 'checkbox', def: true }
      ]
    }
  };

  const ROUTE_TO_POLICY_KEY = {
    invoices: 'sales', new_invoice: 'sales', pos: 'sales', new_sales_order: 'sales', new_quote: 'sales', sales_returns: 'sales',
    products: 'inventory', stock_levels: 'inventory', warehouses: 'inventory', stock_card: 'inventory', stock_transfers: 'inventory', stock_adjustments: 'inventory',
    coa: 'accounting', journal: 'accounting', new_journal: 'accounting', trial_balance: 'accounting', income_statement: 'accounting', balance_sheet: 'accounting',
    employees: 'hr', attendance: 'hr', leaves: 'hr', payroll: 'hr', bfp_devices: 'hr', bfp_punch: 'hr', bfp_sheet: 'hr'
  };

  const SettingsEngine = (KX.SettingsEngine = {
    schemas: POLICY_SCHEMAS,

    resolvePolicy: async function (modKey) {
      const s = await KX.DB.getSettings();
      const branchId = KX.currentBranch || 'br_main';
      const role = (KX.session && KX.session.role) || 'owner';

      const tenantMod = (s.moduleSettings && s.moduleSettings[modKey]) || {};
      const branchMod = (s.branchPolicies && s.branchPolicies[branchId] && s.branchPolicies[branchId][modKey]) || {};
      const roleMod = (s.rolePolicies && s.rolePolicies[role] && s.rolePolicies[role][modKey]) || {};

      const schema = POLICY_SCHEMAS[modKey];
      const values = {};
      const sources = {};

      if (schema) {
        schema.fields.forEach(function (f) {
          if (roleMod[f.key] !== undefined) {
            values[f.key] = roleMod[f.key];
            sources[f.key] = 'role';
          } else if (branchMod[f.key] !== undefined) {
            values[f.key] = branchMod[f.key];
            sources[f.key] = 'branch';
          } else if (tenantMod[f.key] !== undefined) {
            values[f.key] = tenantMod[f.key];
            sources[f.key] = 'tenant';
          } else {
            values[f.key] = f.def;
            sources[f.key] = 'default';
          }
        });
      }
      return { values: values, sources: sources };
    },

    getModuleSettings: async function (modKey) {
      const res = await SettingsEngine.resolvePolicy(modKey);
      return res.values;
    },

    saveScopedPolicy: async function (modKey, scope, values) {
      const s = await KX.DB.getSettings();
      const branchId = KX.currentBranch || 'br_main';
      if (scope === 'branch') {
        const bp = Object.assign({}, s.branchPolicies || {});
        bp[branchId] = Object.assign({}, bp[branchId] || {});
        bp[branchId][modKey] = Object.assign({}, bp[branchId][modKey] || {}, values);
        await KX.DB.saveSettings({ branchPolicies: bp });
      } else {
        const allMod = Object.assign({}, s.moduleSettings || {});
        allMod[modKey] = Object.assign({}, allMod[modKey] || {}, values);
        await KX.DB.saveSettings({ moduleSettings: allMod });
      }
      await KX.DB.audit('policy_update', 'تحديث سياسات (' + modKey + ') بنطاق: ' + scope);
    },

    resetPolicy: async function (modKey, scope) {
      const s = await KX.DB.getSettings();
      const branchId = KX.currentBranch || 'br_main';
      if (scope === 'branch') {
        const bp = Object.assign({}, s.branchPolicies || {});
        if (bp[branchId]) delete bp[branchId][modKey];
        await KX.DB.saveSettings({ branchPolicies: bp });
      } else {
        const allMod = Object.assign({}, s.moduleSettings || {});
        delete allMod[modKey];
        await KX.DB.saveSettings({ moduleSettings: allMod });
      }
    },

    isDateLocked: async function (isoDate) {
      if (!isoDate) return false;
      const accCfg = await SettingsEngine.getModuleSettings('accounting');
      if (!accCfg.periodLockDate) return false;
      return String(isoDate).slice(0, 10) <= String(accCfg.periodLockDate).slice(0, 10);
    },

    openSlideOverDrawer: async function (modKey) {
      const schema = POLICY_SCHEMAS[modKey];
      if (!schema) return UI.toast('لا توجد سياسات مخصصة لهذا القسم', 'info');

      const old = document.getElementById('kxSlideOverOverlay');
      if (old) old.remove();

      let activeScope = 'tenant';
      const resolved = await SettingsEngine.resolvePolicy(modKey);

      const overlay = UI.el(
        '<div id="kxSlideOverOverlay" style="position:fixed;inset:0;background:rgba(15,23,42,.48);backdrop-filter:blur(2px);z-index:8500;display:flex;justify-content:flex-end;">' +
          '<div id="kxSlideOverPanel" style="width:440px;max-width:94vw;height:100vh;background:var(--card,#ffffff);color:var(--text,#0f172a);box-shadow:-12px 0 40px rgba(0,0,0,.22);display:flex;flex-direction:column;overflow:hidden;">' +
            '<div style="padding:16px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;background:var(--primary-50);">' +
              '<div><b style="font-size:1.05rem;">⚙️ ' + KX.esc(schema.title) + '</b><div class="form-hint">محرك السياسات الذكي رباعي المستويات</div></div>' +
              '<button type="button" id="soClose" class="btn btn-outline btn-sm">✕</button>' +
            '</div>' +
            '<div style="padding:12px 20px;border-bottom:1px solid var(--border);display:flex;flex-direction:column;gap:8px;">' +
              '<div style="display:flex;gap:6px;">' +
                '<button type="button" class="btn btn-primary btn-sm" id="soScopeTenant" style="flex:1;">🏢 على مستوى المنشأة</button>' +
                '<button type="button" class="btn btn-outline btn-sm" id="soScopeBranch" style="flex:1;">📍 تخصيص الفرع الحالي</button>' +
              '</div>' +
              '<input type="search" class="form-control" id="soSearch" placeholder="🔍 ابحث داخل سياسات القسم…">' +
            '</div>' +
            '<div id="soBody" style="flex:1;overflow-y:auto;padding:16px 20px;"></div>' +
            '<div style="padding:14px 20px;border-top:1px solid var(--border);display:flex;gap:8px;background:var(--card);">' +
              '<button type="button" class="btn btn-green" id="soSave" style="flex:1;">💾 حفظ وتطبيق السياسات</button>' +
              '<button type="button" class="btn btn-outline" id="soReset" title="استعادة الإعدادات الافتراضية">↺ استعادة</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
      document.body.appendChild(overlay);

      const srcBadges = {
        default: '<span class="badge gray" style="font-size:.68rem;">افتراضي</span>',
        tenant: '<span class="badge blue" style="font-size:.68rem;">سياسة المنشأة</span>',
        branch: '<span class="badge amber" style="font-size:.68rem;">مخصص للفرع</span>',
        role: '<span class="badge violet" style="font-size:.68rem;">صلاحية الدور</span>'
      };

      function renderFields(q) {
        const body = document.getElementById('soBody');
        const list = schema.fields.filter(function (f) { return !q || f.label.toLowerCase().includes(q.toLowerCase()); });
        body.innerHTML = list.map(function (f) {
          const val = resolved.values[f.key];
          const badge = srcBadges[resolved.sources[f.key] || 'default'];
          if (f.type === 'checkbox') {
            return '<div style="padding:12px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' + badge + '</div>' +
              '<label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:700;font-size:.88rem;">' +
                '<input type="checkbox" data-so-key="' + f.key + '"' + (val ? ' checked' : '') + ' style="width:18px;height:18px;">' +
                '<span>' + KX.esc(f.label) + '</span>' +
              '</label>' +
            '</div>';
          }
          if (f.type === 'select') {
            return '<div style="padding:12px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><label style="font-weight:700;font-size:.86rem;">' + KX.esc(f.label) + '</label>' + badge + '</div>' +
              '<select class="form-control" data-so-key="' + f.key + '">' +
                f.options.map(function (o) { return '<option value="' + o.value + '"' + (o.value === val ? ' selected' : '') + '>' + KX.esc(o.label) + '</option>'; }).join('') +
              '</select>' +
            '</div>';
          }
          return '<div style="padding:12px;border:1px solid var(--border);border-radius:12px;margin-bottom:10px;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><label style="font-weight:700;font-size:.86rem;">' + KX.esc(f.label) + '</label>' + badge + '</div>' +
            '<input class="form-control" type="' + f.type + '" data-so-key="' + f.key + '" value="' + KX.esc(val == null ? '' : val) + '"' +
            (f.min != null ? ' min="' + f.min + '"' : '') + (f.max != null ? ' max="' + f.max + '"' : '') + '>' +
          '</div>';
        }).join('') || '<div class="table-empty">لا توجد سياسات مطابقة للبحث</div>';
      }

      renderFields('');

      document.getElementById('soSearch').oninput = function () { renderFields(this.value); };
      document.getElementById('soClose').onclick = function () { overlay.remove(); };
      overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };

      document.getElementById('soScopeTenant').onclick = function () {
        activeScope = 'tenant';
        this.className = 'btn btn-primary btn-sm';
        document.getElementById('soScopeBranch').className = 'btn btn-outline btn-sm';
      };
      document.getElementById('soScopeBranch').onclick = function () {
        activeScope = 'branch';
        this.className = 'btn btn-primary btn-sm';
        document.getElementById('soScopeTenant').className = 'btn btn-outline btn-sm';
      };

      document.getElementById('soSave').onclick = async function () {
        const nextVals = {};
        schema.fields.forEach(function (f) {
          const el = overlay.querySelector('[data-so-key="' + f.key + '"]');
          if (!el) return;
          if (f.type === 'checkbox') nextVals[f.key] = el.checked;
          else if (f.type === 'number') nextVals[f.key] = Number(el.value || 0);
          else nextVals[f.key] = el.value;
        });
        await SettingsEngine.saveScopedPolicy(modKey, activeScope, nextVals);
        UI.toast('✅ تم حفظ وتفعيل سياسات القسم بنجاح', 'success');
        overlay.remove();
      };

      document.getElementById('soReset').onclick = async function () {
        await SettingsEngine.resetPolicy(modKey, activeScope);
        UI.toast('↺ تمت استعادة القيم الافتراضية لهذا النطاق', 'info');
        overlay.remove();
      };
    }
  });

  /* Auto-Inject ⚙️ Slide-Over Policy Trigger into Page Headers */
  const obs = new MutationObserver(function () {
    const route = KX.App && KX.App._current;
    const modKey = ROUTE_TO_POLICY_KEY[route];
    if (!modKey) return;
    const actionsBar = document.querySelector('#pageHost .page-header .page-actions');
    if (actionsBar && !document.getElementById('btnModuleGearV11')) {
      const gearBtn = UI.el('<button type="button" class="btn btn-outline btn-sm" id="btnModuleGearV11">⚙️ سياسات القسم</button>');
      gearBtn.onclick = function () { SettingsEngine.openSlideOverDrawer(modKey); };
      actionsBar.appendChild(gearBtn);
    }
  });
  document.addEventListener('DOMContentLoaded', function () {
    const host = document.getElementById('pageHost');
    if (host) obs.observe(host, { childList: true, subtree: true });
  });
  /* ============================================================
     Part 2 of 2: Accounting Mapping Engine (KX.Acc.map), Period Lock,
     Dynamic Payment Methods (payment_methods) & Split-Payment Modal
     ============================================================ */

  /* ============================================================
     3. ACCOUNTING MAPPING ENGINE & PERIOD LOCK
     ============================================================ */
  const DEFAULT_ACC_MAP = {
    sale_receivable:   { label: 'حساب الذمم المدينة (العملاء)',          debit: '1103', credit: '4101' },
    sale_cogs:         { label: 'تكلفة البضاعة المباعة والمخزون',       debit: '5101', credit: '1104' },
    sale_tax:          { label: 'ضريبة القيمة المضافة المحصلة',          debit: '1103', credit: '2102' },
    sale_return:       { label: 'مرتجع المبيعات',                        debit: '4102', credit: '1103' },
    purchase_stock:    { label: 'المشتريات / المخزون والموردون',         debit: '1104', credit: '2101' },
    purchase_tax:      { label: 'ضريبة القيمة المضافة (المدخلات)',       debit: '1105', credit: '2101' },
    receipt_customer:  { label: 'سند قبض من عميل',                       debit: '1101', credit: '1103' },
    payment_supplier:  { label: 'سند صرف لمورد',                         debit: '2101', credit: '1101' },
    payroll_expense:   { label: 'قيد الرواتب والأجور الشهري',            debit: '5102', credit: '2103' },
    inventory_deficit: { label: 'عجز وتلف المخزون (تسويات الجرد)',       debit: '5104', credit: '1104' },
    check_collection:  { label: 'شيكات برسم التحصيل',                    debit: '1106', credit: '1103' }
  };

  const AccMapping = (KX.AccMapping = {
    defaults: DEFAULT_ACC_MAP,

    getMap: async function () {
      const s = await KX.DB.getSettings();
      const saved = s.accMapping || {};
      const out = {};
      Object.keys(DEFAULT_ACC_MAP).forEach(function (k) {
        out[k] = Object.assign({}, DEFAULT_ACC_MAP[k], saved[k] || {});
      });
      return out;
    },

    resolve: async function (eventKey) {
      const map = await AccMapping.getMap();
      return map[eventKey] || DEFAULT_ACC_MAP[eventKey] || { debit: '1101', credit: '4101' };
    },

    saveMap: async function (newMap) {
      await KX.DB.saveSettings({ accMapping: newMap });
      await KX.DB.audit('acc_mapping_update', 'تحديث خريطة توجيه الحسابات الافتراضية');
    }
  });

  /* Hook KX.Acc.map & Period Lock Verification */
  function attachAccountingHooks() {
    if (!KX.Acc) return;
    KX.Acc.map = AccMapping.resolve;

    if (!KX.Acc._v11PostWrapped && typeof KX.Acc.post === 'function') {
      const origPost = KX.Acc.post.bind(KX.Acc);
      KX.Acc.post = async function (payload) {
        if (payload && payload.date && (await SettingsEngine.isDateLocked(payload.date))) {
          throw new Error('⛔ الفترة المحاسبية مغلقة حتى تاريخ الإقفال المحدد في سياسات المحاسبة. لا يمكن ترحيل قيود بتاريخ (' + payload.date + ').');
        }
        return origPost(payload);
      };
      KX.Acc._v11PostWrapped = true;
    }
  }
  attachAccountingHooks();
  document.addEventListener('DOMContentLoaded', attachAccountingHooks);

  /* Page: Accounting Mapping Configuration (#/acc_mapping) */
  PAGES.acc_mapping = async function (root) {
    const accounts = (await KX.DB.all('accounts')).sort(function (a, b) { return String(a.code).localeCompare(String(b.code)); });
    const map = await AccMapping.getMap();

    root.appendChild(UI.pageHeader(
      'خريطة توجيه الحسابات الافتراضية',
      '🧭',
      'تحديد الحساب المدين والدائن لكل حدث محاسبي آلي في النظام (المبيعات، المشتريات، المخازن، الرواتب، الشيكات)',
      '<button type="button" class="btn btn-green" id="btnSaveAccMap">💾 حفظ خريطة التوجيه</button>'
    ));

    function accSelect(id, selectedCode) {
      return '<select class="form-control" id="' + id + '">' +
        accounts.map(function (a) {
          return '<option value="' + KX.esc(a.code) + '"' + (a.code === selectedCode ? ' selected' : '') + '>' + KX.esc(a.code + ' — ' + a.name) + '</option>';
        }).join('') +
      '</select>';
    }

    const rowsHtml = Object.keys(map).map(function (k) {
      const row = map[k];
      return '<tr>' +
        '<td><b>' + KX.esc(row.label) + '</b><div class="form-hint mono">' + KX.esc(k) + '</div></td>' +
        '<td>' + accSelect('map_dr_' + k, row.debit) + '</td>' +
        '<td>' + accSelect('map_cr_' + k, row.credit) + '</td>' +
      '</tr>';
    }).join('');

    root.appendChild(UI.el(
      '<div class="card">' +
        '<div class="table-wrap"><table class="kx-table">' +
          '<thead><tr><th>الحدث المحاسبي</th><th>الطرف المدين الافتراضي (Debit)</th><th>الطرف الدائن الافتراضي (Credit)</th></tr></thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
        '</table></div>' +
      '</div>'
    ));

    document.getElementById('btnSaveAccMap').onclick = async function () {
      const next = {};
      Object.keys(map).forEach(function (k) {
        next[k] = {
          label: map[k].label,
          debit: document.getElementById('map_dr_' + k).value,
          credit: document.getElementById('map_cr_' + k).value
        };
      });
      await AccMapping.saveMap(next);
      UI.toast('✅ تم حفظ خريطة توجيه الحسابات وتطبيقها على كافة القيود الآلية', 'success');
    };
  };

  /* ============================================================
     4. DYNAMIC PAYMENT METHODS & SPLIT-PAYMENT ENGINE
     ============================================================ */
  const PayMethods = (KX.PayMethods = {
    KEY: 'kx_v11_payment_methods',

    seedDefaults: async function () {
      const existing = PayMethods.all();
      if (existing.length) return existing;
      const trs = await KX.DB.all('treasuries');
      const cashTr = trs.find(function (t) { return t.kind !== 'bank'; }) || trs[0];
      const bankTr = trs.find(function (t) { return t.kind === 'bank'; }) || cashTr;

      const defaults = [
        { id: 'pm_cash', name: 'نقدي (كاش)', type: 'cash', treasuryId: cashTr ? cashTr.id : '', feePct: 0, order: 1, active: true },
        { id: 'pm_card', name: 'بطاقة بنكية / فيزا (POS)', type: 'card', treasuryId: bankTr ? bankTr.id : '', feePct: 1.5, order: 2, active: true },
        { id: 'pm_wallet', name: 'محفظة إلكترونية (InstaPay / كاش)', type: 'wallet', treasuryId: cashTr ? cashTr.id : '', feePct: 0, order: 3, active: true },
        { id: 'pm_bank', name: 'تحويل بنكي', type: 'bank', treasuryId: bankTr ? bankTr.id : '', feePct: 0, order: 4, active: true },
        { id: 'pm_check', name: 'شيك بنكي', type: 'check', treasuryId: bankTr ? bankTr.id : '', feePct: 0, order: 5, active: true }
      ];
      PayMethods.saveAll(defaults);
      return defaults;
    },

    all: function () {
      try {
        const arr = JSON.parse(localStorage.getItem(PayMethods.KEY) || '[]');
        return Array.isArray(arr) ? arr.sort(function (a, b) { return (a.order || 0) - (b.order || 0); }) : [];
      } catch (e) { return []; }
    },

    active: async function () {
      await PayMethods.seedDefaults();
      return PayMethods.all().filter(function (m) { return m.active !== false; });
    },

    saveAll: function (list) {
      localStorage.setItem(PayMethods.KEY, JSON.stringify(list));
    },

    /* Split-Payment Modal for Invoices & POS */
    openSplitPaymentModal: async function (totalAmount, onConfirm) {
      const methods = await PayMethods.active();
      const trs = await KX.DB.all('treasuries');
      const trMap = {};
      trs.forEach(function (t) { trMap[t.id] = t; });

      const splitLines = [
        { methodId: methods[0] ? methods[0].id : '', amount: totalAmount }
      ];

      const m = UI.modal({
        title: '💳 الدفع المركب — توزيع مبلغ الفاتورة (' + KX.money(totalAmount) + ')',
        wide: true,
        body:
          '<div id="spRowsHost"></div>' +
          '<button type="button" class="btn btn-outline btn-sm" id="spAddRow" style="margin:10px 0;">➕ إضافة وسيلة دفع أخرى</button>' +
          '<div id="spSummary" style="padding:12px;border-radius:10px;background:var(--primary-50);font-weight:800;display:flex;justify-content:space-between;margin-top:8px;"></div>',
        footer: true
      });

      function renderRows() {
        const host = document.getElementById('spRowsHost');
        host.innerHTML = splitLines.map(function (ln, idx) {
          const opts = methods.map(function (pm) {
            const trName = trMap[pm.treasuryId] ? ' → ' + trMap[pm.treasuryId].name : '';
            return '<option value="' + pm.id + '"' + (pm.id === ln.methodId ? ' selected' : '') + '>' + KX.esc(pm.name + trName) + (pm.feePct ? ' (عمولة ' + pm.feePct + '%)' : '') + '</option>';
          }).join('');
          return '<div style="display:grid;grid-template-columns:2fr 1fr auto;gap:8px;align-items:center;margin-bottom:8px;">' +
            '<select class="form-control" data-sp-m="' + idx + '">' + opts + '</select>' +
            '<input type="number" class="form-control num" data-sp-a="' + idx + '" value="' + ln.amount + '" min="0" step="0.01">' +
            (splitLines.length > 1 ? '<button type="button" class="btn btn-danger-soft btn-sm" data-sp-del="' + idx + '">✕</button>' : '<span></span>') +
          '</div>';
        }).join('');

        host.querySelectorAll('[data-sp-m]').forEach(function (sel) {
          sel.onchange = function () { splitLines[Number(sel.getAttribute('data-sp-m'))].methodId = sel.value; updateSummary(); };
        });
        host.querySelectorAll('[data-sp-a]').forEach(function (inp) {
          inp.oninput = function () { splitLines[Number(inp.getAttribute('data-sp-a'))].amount = Number(inp.value || 0); updateSummary(); };
        });
        host.querySelectorAll('[data-sp-del]').forEach(function (btn) {
          btn.onclick = function () { splitLines.splice(Number(btn.getAttribute('data-sp-del')), 1); renderRows(); };
        });
        updateSummary();
      }

      function updateSummary() {
        const paid = KX.sum(splitLines.map(function (x) { return x.amount; }));
        const diff = KX.round2(totalAmount - paid);
        const sumEl = document.getElementById('spSummary');
        sumEl.innerHTML =
          '<span>إجمالي المدفوع: <b>' + KX.money(paid) + '</b></span>' +
          '<span style="color:' + (Math.abs(diff) < 0.01 ? 'var(--green)' : 'var(--amber)') + ';">' +
            (Math.abs(diff) < 0.01 ? '✅ المبلغ مكتمل ومطابق 100%' : (diff > 0 ? 'المتبقي (آجل): ' + KX.money(diff) : 'الزيادة: ' + KX.money(Math.abs(diff)))) +
          '</span>';
      }

      document.getElementById('spAddRow').onclick = function () {
        const paid = KX.sum(splitLines.map(function (x) { return x.amount; }));
        const rem = Math.max(0, KX.round2(totalAmount - paid));
        const nextMethod = methods[splitLines.length % methods.length];
        splitLines.push({ methodId: nextMethod ? nextMethod.id : '', amount: rem });
        renderRows();
      };

      const confirmBtn = UI.el('<button type="button" class="btn btn-green">✅ اعتماد وتوليد القيود</button>');
      confirmBtn.onclick = async function () {
        const validLines = splitLines.filter(function (x) { return x.amount > 0 && x.methodId; }).map(function (x) {
          const pm = methods.find(function (mObj) { return mObj.id === x.methodId; });
          const fee = pm && pm.feePct ? KX.round2((x.amount * pm.feePct) / 100) : 0;
          return {
            methodId: x.methodId,
            methodName: pm ? pm.name : '',
            treasuryId: pm ? pm.treasuryId : '',
            amount: x.amount,
            fee: fee
          };
        });
        m.close();
        if (typeof onConfirm === 'function') await onConfirm(validLines);
      };
      m.foot.appendChild(confirmBtn);
      renderRows();
    }
  });

  /* Page: Payment Methods Administration (#/payment_methods) */
  PAGES.payment_methods = async function (root) {
    await PayMethods.seedDefaults();
    const trs = await KX.DB.all('treasuries');
    const trMap = {};
    trs.forEach(function (t) { trMap[t.id] = t.name; });

    root.appendChild(UI.pageHeader(
      'وسائل الدفع الديناميكية',
      '💳',
      'إدارة وسائل الدفع (نقدي، بطاقات، محافظ إلكترونية، بنوك) وربط كل وسيلة بحساب التوريد ونسبة العمولة',
      '<button type="button" class="btn btn-primary" id="pmNewBtn">➕ إضافة وسيلة دفع</button>'
    ));

    const card = UI.el('<div class="card"><div id="pmTable"></div></div>');
    root.appendChild(card);

    function render() {
      const list = PayMethods.all();
      document.getElementById('pmTable').innerHTML = UI.table({
        columns: [
          { label: 'الترتيب', key: 'order', cls: 'num' },
          { label: 'اسم وسيلة الدفع', key: 'name', fmt: function (v) { return '<b>' + KX.esc(v) + '</b>'; } },
          { label: 'النوع', key: 'type', fmt: function (v) { return UI.badge(v, 'blue'); } },
          { label: 'الخزينة / البنك المربوط', fmt: function (r) { return KX.esc(trMap[r.treasuryId] || '—'); } },
          { label: 'نسبة العمولة %', key: 'feePct', fmt: function (v) { return v ? v + '%' : '0%'; }, cls: 'num' },
          { label: 'الحالة', fmt: function (r) { return r.active !== false ? UI.badge('مفعّل', 'green') : UI.badge('معطّل', 'gray'); } },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              return [
                { icon: '✏️', label: 'تعديل', onClick: function () { openModal(r); } },
                {
                  icon: r.active !== false ? '⛔' : '✅',
                  label: r.active !== false ? 'تعطيل' : 'تفعيل',
                  onClick: function () {
                    const all = PayMethods.all();
                    const item = all.find(function (x) { return x.id === r.id; });
                    if (item) { item.active = (item.active === false); PayMethods.saveAll(all); render(); }
                  }
                },
                {
                  icon: '🗑️',
                  label: 'حذف',
                  danger: true,
                  onClick: function () {
                    PayMethods.saveAll(PayMethods.all().filter(function (x) { return x.id !== r.id; }));
                    render();
                  }
                }
              ];
            }
          }
        ],
        rows: list,
        emptyMsg: 'لا توجد وسائل دفع'
      });
    }

    async function openModal(existing) {
      await UI.formModal({
        title: existing ? '✏️ تعديل وسيلة دفع' : '➕ إضافة وسيلة دفع جديدة',
        fields: [
          { name: 'name', label: 'اسم وسيلة الدفع *', type: 'text', required: true, value: existing ? existing.name : '' },
          { name: 'type', label: 'النوع', type: 'select', value: existing ? existing.type : 'cash', options: [
            { value: 'cash', label: 'نقدي (Cash)' },
            { value: 'card', label: 'بطاقة بنكية (Card / POS)' },
            { value: 'wallet', label: 'محفظة إلكترونية (Wallet)' },
            { value: 'bank', label: 'تحويل بنكي (Bank Transfer)' },
            { value: 'check', label: 'شيك (Check)' }
          ] },
          { name: 'treasuryId', label: 'الخزينة / البنك المربوط للتوريد', type: 'select', value: existing ? existing.treasuryId : '', options: trs.map(function (t) { return { value: t.id, label: t.name }; }) },
          { name: 'feePct', label: 'نسبة العمولة البنكية (%)', type: 'number', value: existing ? existing.feePct : 0, min: 0, max: 50, step: 0.1 },
          { name: 'order', label: 'ترتيب الظهور', type: 'number', value: existing ? existing.order : (PayMethods.all().length + 1), min: 1 }
        ],
        submitLabel: 'حفظ',
        onSubmit: function (v) {
          const all = PayMethods.all();
          if (existing) {
            const target = all.find(function (x) { return x.id === existing.id; });
            if (target) Object.assign(target, v);
          } else {
            all.push(Object.assign({ id: KX.uid('pm'), active: true }, v));
          }
          PayMethods.saveAll(all);
          UI.toast('تم حفظ وسيلة الدفع', 'success');
          render();
        }
      });
    }

    render();
    document.getElementById('pmNewBtn').onclick = function () { openModal(null); };
  };
})();
