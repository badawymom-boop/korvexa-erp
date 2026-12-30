/* Korvexa Cloud ERP v23.0 — Unified Application Shell & Complete Navigation (Part 1 of 2) */
(function () {
  'use strict';

  const KX = window.KX;
  const UI = KX.UI;
  const App = (KX.App = {});

  const NAV = [
    { id: 'dashboard', title: 'لوحة التحكم', titleEn: 'Dashboard', icon: '🏠', perm: null },
    { group: 'المبيعات', groupEn: 'Sales & POS', icon: '🧾', items: [
      { id: 'new_invoice', title: 'فاتورة مبيعات جديدة', titleEn: 'New Sales Invoice', icon: '➕' },
      { id: 'invoices', title: 'إدارة الفواتير', titleEn: 'Sales Invoices', icon: '🧾' },
      { id: 'pos', title: 'نقاط البيع POS', titleEn: 'Point of Sale (POS)', icon: '🛒' },
      { id: 'new_sales_order', title: 'أوامر البيع', titleEn: 'Sales Orders', icon: '📋' },
      { id: 'new_quote', title: 'عروض الأسعار', titleEn: 'Quotations', icon: '📄' },
      { id: 'sales_returns', title: 'مرتجعات المبيعات', titleEn: 'Sales Returns', icon: '↩️' }
    ] },
    { group: 'العملاء والموردون', groupEn: 'Partners', icon: '👥', items: [
      { id: 'customers', title: 'العملاء', titleEn: 'Customers', icon: '👥' },
      { id: 'customer_statement', title: 'كشف حساب عميل', titleEn: 'Customer Statement', icon: '📄' },
      { id: 'suppliers', title: 'الموردون', titleEn: 'Suppliers', icon: '🤝' },
      { id: 'supplier_statement', title: 'كشف حساب مورد', titleEn: 'Supplier Statement', icon: '📄' }
    ] },
    { group: 'المشتريات', groupEn: 'Purchases', icon: '🚚', items: [
      { id: 'new_purchase', title: 'فاتورة شراء جديدة', titleEn: 'New Purchase Bill', icon: '➕' },
      { id: 'purchases', title: 'سجل المشتريات', titleEn: 'Purchase Bills', icon: '🚚' },
      { id: 'purchase_returns', title: 'مرتجعات المشتريات', titleEn: 'Purchase Returns', icon: '↩️' }
    ] },
    { group: 'المخزون', groupEn: 'Inventory', icon: '📦', items: [
      { id: 'products', title: 'الأصناف والمنتجات', titleEn: 'Products & Items', icon: '📦' },
      { id: 'stock_levels', title: 'أرصدة المخزون', titleEn: 'Stock Levels', icon: '📊' },
      { id: 'warehouses', title: 'المخازن والمستودعات', titleEn: 'Warehouses', icon: '🏭' },
      { id: 'stock_card', title: 'كارت الصنف', titleEn: 'Stock Card', icon: '🧾' },
      { id: 'stock_transfers', title: 'تحويلات المخازن', titleEn: 'Stock Transfers', icon: '🔁' },
      { id: 'stock_adjustments', title: 'جرد وتسويات', titleEn: 'Stock Adjustments', icon: '🧮' },
      { id: 'stock_vouchers', title: 'الأذون المخزنية', titleEn: 'Stock Vouchers', icon: '📑' }
    ] },
    { group: 'المالية والخزينة', groupEn: 'Treasury & Cash', icon: '💰', items: [
      { id: 'treasuries', title: 'الخزائن والبنوك', titleEn: 'Treasuries & Banks', icon: '🏦' },
      { id: 'payment_methods', title: 'وسائل الدفع الديناميكية', titleEn: 'Payment Methods', icon: '💳' },
      { id: 'vouchers', title: 'سندات القبض والصرف', titleEn: 'Payment Vouchers', icon: '🧾' },
      { id: 'checks_in', title: 'الشيكات الواردة (أوراق القبض)', titleEn: 'Incoming Checks', icon: '📥' },
      { id: 'checks_out', title: 'الشيكات الصادرة (أوراق الدفع)', titleEn: 'Outgoing Checks', icon: '📤' },
      { id: 'checks_clearing', title: 'تقرير مقاصة الشيكات', titleEn: 'Checks Clearing Report', icon: '⚖️' },

      { id: 'expenses', title: 'المصروفات', titleEn: 'Expenses', icon: '💸' },
      { id: 'treasury_transfers', title: 'تحويلات السيولة', titleEn: 'Fund Transfers', icon: '💱' }
    ] },
    { group: 'الحسابات العامة', groupEn: 'Accounting', icon: '📒', items: [
      { id: 'coa', title: 'دليل الحسابات', titleEn: 'Chart of Accounts', icon: '🌳' },
      { id: 'acc_mapping', title: 'توجيه الحسابات الافتراضية', titleEn: 'Accounting Mapping', icon: '🧭' },
      { id: 'journal', title: 'دفتر اليومية', titleEn: 'Journal Entries', icon: '📒' },
      { id: 'new_journal', title: 'قيد يومية جديد', titleEn: 'New Journal Entry', icon: '✍️' },
      { id: 'assets', title: 'الأصول الثابتة', titleEn: 'Fixed Assets', icon: '🏗️' }
    ] },
    { group: 'الموظفون والمرتبات', groupEn: 'HR & Payroll', icon: '👔', items: [
      { id: 'employees', title: 'سجل الموظفين', titleEn: 'Employees', icon: '👔' },
      { id: 'hr_org_gps', title: 'الهيكل التنظيمي والحضور الجغرافي', titleEn: 'Org Tree & GPS Attendance', icon: '📍' },
      { id: 'bfp_devices', title: 'أجهزة البصمة', titleEn: 'Biometric Devices', icon: '📟' },
      { id: 'bfp_punch', title: 'كشك البصمة', titleEn: 'Attendance Kiosk', icon: '🖐️' },
      { id: 'bfp_sheet', title: 'كشف البصمة الشهري', titleEn: 'Monthly Attendance', icon: '📋' },
      { id: 'attendance', title: 'سجل الحضور', titleEn: 'Attendance Log', icon: '🕒' },
      { id: 'leaves', title: 'الإجازات', titleEn: 'Leaves', icon: '🌴' },
      { id: 'payroll', title: 'مسيرات الرواتب', titleEn: 'Payroll', icon: '💵' }
    ] },
    { group: 'الأسطول والمركبات', groupEn: 'Fleet', icon: '🚙', items: [
      { id: 'fleet_dash', title: 'لوحة الأسطول', titleEn: 'Fleet Dashboard', icon: '🛣️' },
      { id: 'fleet_vehicles', title: 'المركبات', titleEn: 'Vehicles', icon: '🚙' },
      { id: 'fleet_drivers', title: 'السائقون', titleEn: 'Drivers', icon: '🪪' },
      { id: 'fleet_trips', title: 'الرحلات والمشاوير', titleEn: 'Trips', icon: '🗺️' },
      { id: 'fleet_costs', title: 'الوقود والصيانة', titleEn: 'Fuel & Maintenance', icon: '⛽' }
    ] },
    { group: 'التسويق والموقع', groupEn: 'Marketing & Web', icon: '📣', items: [
      { id: 'mkt_dash', title: 'لوحة التسويق', titleEn: 'Marketing Dashboard', icon: '📣' },
      { id: 'mkt_campaigns', title: 'الحملات التسويقية', titleEn: 'Campaigns', icon: '📨' },
      { id: 'mkt_promo', title: 'أكواد الخصم', titleEn: 'Promo Codes', icon: '🎟️' },
      { id: 'mkt_loyalty', title: 'برنامج الولاء', titleEn: 'Loyalty Program', icon: '💎' },
      { id: 'site_builder', title: 'منشئ الموقع الإلكتروني', titleEn: 'Website Builder', icon: '🌐' }
    ] },
    { group: 'القطاعات المتخصصة', groupEn: 'Industry Verticals', icon: '🏥', items: [
      { id: 'med_patients', title: 'المستشفيات — المرضى', titleEn: 'Medical — Patients', icon: '🏥' },
      { id: 'med_visits', title: 'العيادات والروشتات', titleEn: 'Clinics & Rx', icon: '🩺' },
      { id: 'edu_students', title: 'المدارس والأقساط', titleEn: 'Schools & Tuition', icon: '🎓' },
      { id: 'con_projects', title: 'المقاولات والمستخلصات', titleEn: 'Contracting & Extracts', icon: '🏗️' },
      { id: 'mfg_orders', title: 'مصانع الملابس والإنتاج', titleEn: 'Apparel Manufacturing', icon: '🧵' }
    ] },
    { group: 'الضرائب والذكاء الاصطناعي', groupEn: 'Tax & AI', icon: '🏛️', items: [
      { id: 'tax_center', title: 'مركز الضرائب والفوترة', titleEn: 'E-Invoicing & Tax Center', icon: '🏛️' },
      { id: 'ai_assistant', title: 'المساعد الذكي Korvexa AI', titleEn: 'AI Business Assistant', icon: '🤖' }
    ] },
    { group: 'التقارير والقوائم الختامية', groupEn: 'Reports & Statements', icon: '📊', items: [
      { id: 'trial_balance', title: 'ميزان المراجعة', titleEn: 'Trial Balance', icon: '⚖️' },
      { id: 'income_statement', title: 'قائمة الدخل (الأرباح والخسائر)', titleEn: 'Income Statement', icon: '📈' },
      { id: 'balance_sheet', title: 'قائمة المركز المالي (الميزانية)', titleEn: 'Balance Sheet', icon: '🏦' },
      { id: 'custom_reports', title: 'مولد التقارير الذكي والمنشئ البصري', titleEn: 'Smart & Visual Report Builder', icon: '🤖' },
      { id: 'reports', title: 'مكتبة التقارير الشاملة', titleEn: 'All BI Reports', icon: '📚' },
      { id: 'sales_analysis', title: 'تقارير المبيعات', titleEn: 'Sales Reports', icon: '🧾' },
      { id: 'top_products', title: 'تقارير مبيعات الأصناف', titleEn: 'Product Sales', icon: '🏅' },
      { id: 'stock_valuation', title: 'تقارير تقييم المخزون', titleEn: 'Stock Valuation', icon: '📦' },
      { id: 'aging', title: 'تقارير أعمار الذمم', titleEn: 'Receivables Aging', icon: '⏳' },
      { id: 'cash_flow', title: 'تقارير التدفقات النقدية', titleEn: 'Cash Flow Reports', icon: '💵' },
      { id: 'payroll_report', title: 'تقارير المرتبات', titleEn: 'Payroll Reports', icon: '👔' }
    ] },
    { group: 'الإعدادات والحساب', groupEn: 'Settings & Account', icon: '⚙️', items: [
      { id: 'settings', title: 'إعدادات المنشأة والفريق', titleEn: 'Company & Team Settings', icon: '⚙️' },
            { id: 'master_taxonomies', title: 'إدارة التصنيفات والأقسام والوحدات', titleEn: 'Categories & Departments', icon: '🗂️' },
      { id: 'print_templates', title: 'استوديو قوالب الطباعة', titleEn: 'Print Templates Studio', icon: '🖨️' },
      { id: 'account_info', title: 'معلومات الحساب والباقة', titleEn: 'Account & Quota Info', icon: '🏢' }
    ] }
  ];

  function injectAccordionStyles() {
    if (document.getElementById('kxAccordionCss')) return;
    const st = document.createElement('style');
    st.id = 'kxAccordionCss';
    st.textContent = '#sidebar{display:flex!important;flex-direction:column!important;height:100vh!important;overflow:hidden!important}#sidebarNav{flex:1 1 auto!important;overflow-y:auto!important;overflow-x:hidden!important;padding-bottom:24px!important}.sb-acc-group{margin:3px 8px;border-radius:10px;overflow:hidden}.sb-acc-head{width:100%;display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:transparent;border:none;color:#cbd5e1;font-family:inherit;font-weight:800;font-size:.88rem;cursor:pointer;border-radius:10px}.sb-acc-head:hover{background:rgba(255,255,255,.06);color:#fff}.sb-acc-group.open>.sb-acc-head{background:rgba(16,185,129,.14);color:#34d399}.sb-acc-head .acc-left{display:flex;align-items:center;gap:9px}.sb-acc-head .acc-chev{font-size:.72rem;transition:transform .22s ease;opacity:.8}.sb-acc-group.open>.sb-acc-head .acc-chev{transform:rotate(180deg)}.sb-acc-body{display:none;padding:4px 0 6px 0;background:rgba(0,0,0,.18);border-inline-start:2px solid rgba(16,185,129,.35);margin-inline-start:14px}.sb-acc-group.open>.sb-acc-body{display:block}.sb-acc-body .sb-item{padding:8px 12px!important;font-size:.83rem!important;margin:2px 6px!important}';
    document.head.appendChild(st);
  }

  function getAppLang() { return localStorage.getItem('kx_app_lang') || 'ar'; }

  function formatDisplayDate(iso, lang) {
    if (!iso) return '-';
    const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso);
    if (isNaN(d)) return String(iso);
    return lang === 'en'
      ? d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
      : d.toLocaleDateString('ar-EG', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function applyAppLanguage(lang) {
    const isEn = lang === 'en';
    const root = document.getElementById('appHtmlRoot');
    if (root) { root.lang = lang; root.dir = isEn ? 'ltr' : 'rtl'; }

    const btn = document.getElementById('btnAppLang');
    if (btn) btn.textContent = isEn ? 'عربي 🌐' : 'EN 🌐';

    const sub = document.getElementById('sbTagline');
    if (sub) sub.textContent = isEn ? 'Your Digital Business Partner' : 'شريكك الرقمي لإدارة أعمالك';

    const syncSt = document.getElementById('sbSyncStatus');
    if (syncSt) syncSt.textContent = isEn ? 'Cloud Connected' : 'متصل سحابياً';

    const topSub = document.getElementById('topSub');
    if (topSub) topSub.textContent = isEn ? 'Your Digital Business Partner' : 'شريكك الرقمي لإدارة أعمالك';

    const lblAcc = document.getElementById('lblAccPrefix');
    if (lblAcc) lblAcc.textContent = isEn ? '🆔 Account:' : '🆔 حساب:';

    const lblPin = document.getElementById('lblPinPrefix');
    if (lblPin) lblPin.textContent = isEn ? '🛡️ Support:' : '🛡️ الدعم:';

    const roleEl = document.getElementById('userRole');
    if (roleEl && KX.session) {
      const enRoles = {
        owner: 'Owner',
        admin: 'System Admin',
        accountant: 'Accountant',
        cashier: 'Cashier',
        storekeeper: 'Storekeeper',
        hr: 'HR Manager',
        viewer: 'Viewer'
      };
      roleEl.textContent = isEn ? (enRoles[KX.session.role] || KX.session.role) : (KX.ROLES[KX.session.role] || KX.session.role);
    }

    const mProf = document.getElementById('mnuMyProfile');
    if (mProf) mProf.textContent = isEn ? '👤 Profile & Password' : '👤 الملف الشخصي وتغيير كلمة المرور';
    const mAccInfo = document.getElementById('mnuAccountInfo');
    if (mAccInfo) mAccInfo.textContent = isEn ? '🆔 Account & Quota Info' : '🆔 معلومات الحساب والباقة';
    const mSup = document.getElementById('mnuSupportInfo');
    if (mSup) mSup.textContent = isEn ? '🛡️ Support PIN & Account ID' : '🛡️ رقم الحساب ورمز الدعم الفني';
    const mUpg = document.getElementById('mnuUpgradePlan');
    if (mUpg) mUpg.textContent = isEn ? '💳 Upgrade or Renew Plan' : '💳 ترقية الباقة أو تجديد الاشتراك';
    const mSet = document.getElementById('mnuOrgSettings');
    if (mSet) mSet.textContent = isEn ? '⚙️ Organization & Team Settings' : '⚙️ إعدادات المنشأة والفريق';
    const mOut = document.getElementById('btnLogout');
    if (mOut) mOut.textContent = isEn ? '🚪 Sign Out' : '🚪 تسجيل الخروج';
  }
  /* ============================================================
     Part 2 of 2: Modals, User Menu, Unified Support PIN, Boot & Dashboard
     ============================================================ */
  App.openUpgradeModal = function () {
    const isEn = getAppLang() === 'en';
    const sbSess = KX.Cloud && KX.Cloud.getSession ? KX.Cloud.getSession() : null;
    const t = (sbSess && sbSess.tenant) || {};
    const curPlan = String(t.plan || 'trial').toUpperCase();
    const plans = (KX.SAAS && KX.SAAS.PLANS ? KX.SAAS.PLANS : []).filter(function (p) { return !p.trial; });

    const cardsHtml = plans.map(function (p) {
      const isCurrent = p.id.toUpperCase() === curPlan;
      return '<div style="border:1.5px solid ' + (isCurrent ? '#10b981' : 'var(--border)') + ';border-radius:12px;padding:14px;background:var(--card);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
          '<b style="font-size:1rem;">' + KX.esc(p.name) + '</b>' +
          (isCurrent ? '<span class="badge green">باقتك الحالية</span>' : '<span class="badge blue">1 مستخدم أساسي + إضافي</span>') +
        '</div>' +
        '<div style="font-size:1.35rem;font-weight:900;color:var(--primary);margin-bottom:8px;">$' + KX.fmt(p.monthlyUSD) + ' <small style="font-size:.75rem;color:var(--muted);">/ شهرياً</small></div>' +
        '<div class="form-hint" style="margin-bottom:10px;">فروع: ' + p.branches + ' • فواتير وخزائن: غير محدود</div>' +
        '<button type="button" class="btn ' + (isCurrent ? 'btn-green' : 'btn-primary') + ' btn-sm" style="width:100%;" data-req-plan="' + p.id + '" data-plan-name="' + KX.esc(p.name) + '">' +
          (isCurrent ? '🔄 طلب تجديد الباقة' : '🚀 طلب الترقية لهذه الباقة') +
        '</button>' +
      '</div>';
    }).join('');

    const m = UI.modal({
      title: isEn ? '💳 Upgrade or Renew Subscription' : '💳 ترقية الباقة أو تجديد الاشتراك السحابي',
      wide: true,
      body:
        '<div class="alert-box ok" style="display:block;margin-bottom:14px;">' +
          'باقتك الحالية: <b>' + KX.esc(curPlan) + '</b>' +
          (t.plan_expires_at ? ' • تنتهي في: <b>' + KX.dateAr(t.plan_expires_at) + '</b>' : '') +
        '</div>' +
        '<div class="form-grid" style="margin-bottom:14px;">' + cardsHtml + '</div>' +
        '<div class="form-group"><label>ملاحظات أو مدة الاشتراك المطلوبة (شهري / سنوي خصم 20%)</label><input class="form-control" id="upgNote" value="اشتراك سنوي (خصم 20%)"></div>',
      footer: false
    });

    m.body.querySelectorAll('[data-req-plan]').forEach(function (btn) {
      btn.onclick = async function () {
        const pName = btn.getAttribute('data-plan-name');
        const note = (document.getElementById('upgNote') || {}).value || '';
        await KX.DB.audit('subscription_request', 'طلب باقة: ' + pName + ' — ' + note);
        if (KX.PlatformPro && KX.PlatformPro.addPipelineLead) {
          await KX.PlatformPro.addPipelineLead({
            company: document.getElementById('topCompany').textContent || 'منشأة',
            phone: '',
            sector: 'ترقية / تجديد',
            plan: pName + ' (' + note + ')'
          });
        }
        UI.toast('✅ تم تسجيل طلبك (' + pName + ') بنجاح! سيتواصل معك فريق المبيعات لتفعيل الاشتراك وإصدار الفاتورة.', 'success');
        m.close();
      };
    });
  };

  function setupUserMenu() {
    const pill = document.getElementById('userPill');
    const menu = document.getElementById('userDropdown');
    if (!pill || !menu) return;

    pill.onclick = function (e) {
      e.stopPropagation();
      menu.classList.toggle('open');
    };

    document.addEventListener('click', function (e) {
      if (!menu.contains(e.target) && !pill.contains(e.target)) {
        menu.classList.remove('open');
      }
    });

    const mProf = document.getElementById('mnuMyProfile');
    if (mProf) {
      mProf.onclick = function () {
        menu.classList.remove('open');
        App.openMyProfileModal(false);
      };
    }

    const mAccInfo = document.getElementById('mnuAccountInfo');
    if (mAccInfo) {
      mAccInfo.onclick = function () {
        menu.classList.remove('open');
        App.navigate('account_info');
      };
    }

    const mSup = document.getElementById('mnuSupportInfo');
    if (mSup) {
      mSup.onclick = function () {
        menu.classList.remove('open');
        const supBtn = document.getElementById('btnSupportPill');
        if (supBtn) supBtn.click();
      };
    }

    const mUpg = document.getElementById('mnuUpgradePlan');
    if (mUpg) {
      mUpg.onclick = function () {
        menu.classList.remove('open');
        App.openUpgradeModal();
      };
    }

    const mSet = document.getElementById('mnuOrgSettings');
    if (mSet) {
      mSet.onclick = function () {
        menu.classList.remove('open');
        App.navigate('settings');
      };
    }

    const btnLogout = document.getElementById('btnLogout');
    if (btnLogout) {
      btnLogout.onclick = function (e) {
        e.stopPropagation();
        menu.classList.remove('open');
        if (KX.Cloud) KX.Cloud.logoutUser();
        KX.Auth.logout();
      };
    }
  }

  function setupAccountAndSupportTicker() {
    const sbSess = KX.Cloud && KX.Cloud.getSession ? KX.Cloud.getSession() : null;
    const rawSess = JSON.parse(localStorage.getItem(KX.SESSION_KEY) || 'null');
    const accNo = (sbSess && sbSess.tenant && sbSess.tenant.account_no) ||
      (rawSess && rawSess.tenantCode) ||
      (KX.session && KX.session.tenantCode) ||
      'KX-1001';

    const accEl = document.getElementById('topAccountNo');
    if (accEl) accEl.textContent = accNo;

    function getUnifiedPin() {
      if (KX.getSupportPinData) {
        const d = KX.getSupportPinData(accNo);
        return { code: d.pin, timer: d.remainingText };
      }
      const slot = Math.floor(Date.now() / 600000);
      const seedStr = accNo + '|KORVEXA_SUPPORT_V22|' + slot;
      let h = 2166136261;
      for (let i = 0; i < seedStr.length; i++) {
        h ^= seedStr.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      const code = String(1000 + (Math.abs(h) % 9000));
      const remMs = 600000 - (Date.now() % 600000);
      const mm = String(Math.floor(remMs / 60000)).padStart(2, '0');
      const ss = String(Math.floor((remMs % 60000) / 1000)).padStart(2, '0');
      return { code: code, timer: '(' + mm + ':' + ss + ')' };
    }

    function tick() {
      const info = getUnifiedPin();
      const pinEl = document.getElementById('topSupportPin');
      const timEl = document.getElementById('topPinTimer');
      if (pinEl) pinEl.textContent = info.code;
      if (timEl) timEl.textContent = info.timer;
    }

    tick();
    if (App._pinInterval) clearInterval(App._pinInterval);
    App._pinInterval = setInterval(tick, 1000);

    const supBtn = document.getElementById('btnSupportPill');
    if (supBtn) {
      supBtn.onclick = function () {
        const info = getUnifiedPin();
        const isEn = getAppLang() === 'en';
        UI.modal({
          title: isEn ? '🛡️ Support Access Credentials' : '🛡️ بيانات الدعم الفني المباشر',
          body:
            '<div style="background:var(--primary-50);border:1px solid var(--border);border-radius:12px;padding:16px;text-align:center;">' +
              '<div style="font-size:.85rem;color:var(--muted);margin-bottom:4px;">' + (isEn ? 'Account Number' : 'رقم حساب المنشأة') + '</div>' +
              '<div class="mono" style="font-size:1.4rem;font-weight:900;color:var(--primary);margin-bottom:14px;">' + KX.esc(accNo) + '</div>' +
              '<div style="font-size:.85rem;color:var(--muted);margin-bottom:4px;">' + (isEn ? 'Temporary Support PIN (Rotates every 10 min)' : 'رمز الدعم المؤقت (يتجدد كل 10 دقائق)') + '</div>' +
              '<div class="mono" style="font-size:1.8rem;font-weight:900;letter-spacing:5px;color:#059669;">' + info.code + '</div>' +
            '</div>',
          footer: false
        });
      };
    }
  }

  App.boot = async function () {
    try {
      injectAccordionStyles();
      const sess = await KX.Auth.loadSession();
      if (!sess) { window.location.href = 'login.html'; return; }
      await KX.DB.seed();
      if (sess.scope === 'platform') { window.location.href = 'platform.html'; return; }

      const lang = getAppLang();
      applyAppLanguage(lang);
      setupUserMenu();
      setupAccountAndSupportTicker();

      const tenant = await (KX.SAAS && KX.SAAS.loadTenantContext ? KX.SAAS.loadTenantContext(sess) : null);
      if (tenant && tenant.suspended) {
        document.body.innerHTML = '<div style="padding:40px;text-align:center;font-family:Cairo;">⚠️ اشتراك هذه المنشأة موقوف من مالك المنصة.</div>';
        return;
      }

      const s = await KX.DB.getSettings();
      const sbSess = KX.Cloud && KX.Cloud.getSession ? KX.Cloud.getSession() : null;
      const coName = (sbSess && sbSess.tenant && sbSess.tenant.name_ar) || s.companyName || sess.companyName || 'Korvexa Enterprise';
      const coCurrency = (sbSess && sbSess.tenant && sbSess.tenant.base_currency) || s.currency || 'EGP';

      if (s.companyName !== coName && sbSess && sbSess.tenant && sbSess.tenant.name_ar) {
        await KX.DB.saveSettings({ companyName: coName, currency: coCurrency });
      }

      const brandLogo = document.getElementById('brandLogoSm');
      if (brandLogo && s.logoData) brandLogo.src = s.logoData;

      KX.setCurrency(coCurrency);
      KX.currentBranch = localStorage.getItem('kx_branch') || 'br_main';

      const displayUser = String(sess.fullName || sess.username || 'مدير النظام').trim();
      document.getElementById('topCompany').textContent = coName;
      document.getElementById('userName').textContent = displayUser;
      document.getElementById('userAv').textContent = displayUser.charAt(0) || 'K';
      applyAppLanguage(lang);

      const navToggle = document.getElementById('navToggle');
      const navOverlay = document.getElementById('navOverlay');
      if (navToggle) {
        navToggle.onclick = function () {
          document.getElementById('sidebar').classList.toggle('open');
          if (navOverlay) navOverlay.classList.toggle('show');
        };
      }
      if (navOverlay) {
        navOverlay.onclick = function () {
          document.getElementById('sidebar').classList.remove('open');
          navOverlay.classList.remove('show');
        };
      }

      const btnAppLang = document.getElementById('btnAppLang');
      if (btnAppLang) {
        btnAppLang.onclick = function () {
          const next = getAppLang() === 'ar' ? 'en' : 'ar';
          localStorage.setItem('kx_app_lang', next);
          applyAppLanguage(next);
          buildSidebar();
          App.refresh();
        };
      }

      const btnSync = document.getElementById('btnCloudSync');
      if (btnSync) {
        btnSync.onclick = async function () {
          btnSync.textContent = '⏳';
          try {
            if (KX.OfflineQueue) await KX.OfflineQueue.flush();
            if (KX.Cloud && KX.Cloud.getSession()) {
              await KX.Cloud.syncWorkspaceDown();
              UI.toast('✅ تمت مزامنة البيانات مع السحابة بنجاح', 'success');
              App.refresh();
            } else {
              UI.toast('أنت تعمل في الوضع المحلي حالياً', 'info');
            }
          } catch (err) {
            UI.toast('تعذر المزامنة: ' + err.message, 'error');
          }
          btnSync.textContent = '☁️';
        };
      }

      setupTheme();
      setupPalette();
      setupBranches();
      await subscriptionBanner(tenant);
      buildSidebar();
      window.addEventListener('hashchange', routeFromHash);
      await routeFromHash();
    } catch (e) {
      document.body.innerHTML = '<div style="padding:40px;text-align:center;font-family:Cairo;">تعذر بدء النظام: ' + KX.esc(e.message) + '</div>';
      console.error(e);
    }
  };

  App.openMyProfileModal = function (forced) {
    const sbSess = KX.Cloud && KX.Cloud.getSession();
    const currentEmail = (sbSess && sbSess.user && sbSess.user.email) || '';
    const currentName = document.getElementById('userName').textContent || '';

    const m = UI.modal({
      title: forced ? '🔐 تفعيل الحساب وتعيين كلمة مرور خاصة' : '👤 الملف الشخصي وإعدادات الدخول',
      body:
        '<div class="form-group" style="margin-bottom:12px;"><label>الاسم الكامل</label><input class="form-control" id="profFullName" value="' + KX.esc(currentName) + '"></div>' +
        '<div class="form-group" style="margin-bottom:12px;"><label>البريد الإلكتروني للدخول</label><input class="form-control" id="profEmail" type="email" value="' + KX.esc(currentEmail) + '"></div>' +
        '<div class="form-group" style="margin-bottom:12px;"><label>كلمة مرور جديدة (اتركها فارغة لعدم التغيير)</label><input class="form-control" id="profNewPass" type="password" placeholder="••••••••"></div>' +
        '<div class="form-group" style="margin-bottom:16px;"><label>تأكيد كلمة المرور الجديدة</label><input class="form-control" id="profNewPass2" type="password" placeholder="••••••••"></div>' +
        '<button class="btn btn-green" id="btnSaveProfile" style="width:100%;padding:11px;">💾 حفظ التعديلات وتأمين الحساب</button>',
      footer: false
    });

    document.getElementById('btnSaveProfile').onclick = async function () {
      const fullName = document.getElementById('profFullName').value.trim();
      const newEmail = document.getElementById('profEmail').value.trim().toLowerCase();
      const p1 = document.getElementById('profNewPass').value;
      const p2 = document.getElementById('profNewPass2').value;
      if (p1 && p1.length < 6) return UI.toast('كلمة المرور يجب أن تكون 6 أحرف على الأقل', 'error');
      if (p1 && p1 !== p2) return UI.toast('كلمتا المرور غير متطابقتين', 'error');

      try {
        if (KX.Cloud && KX.Cloud.getSession()) {
          await KX.Cloud.updateMyCredentials({
            newPassword: p1 || undefined,
            newEmail: newEmail || undefined,
            fullName: fullName || undefined
          });
        }
        if (fullName) document.getElementById('userName').textContent = fullName;
        UI.toast('✅ تم تحديث بياناتك بنجاح', 'success');
        m.close();
      } catch (err) {
        UI.toast(err.message || 'تعذر تحديث البيانات', 'error');
      }
    };
  };

  function setupTheme() {
    if (localStorage.getItem('kx_theme') === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    const btn = document.getElementById('btnTheme');
    if (!btn) return;
    btn.onclick = function () {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      if (dark) { document.documentElement.removeAttribute('data-theme'); localStorage.setItem('kx_theme', 'light'); }
      else { document.documentElement.setAttribute('data-theme', 'dark'); localStorage.setItem('kx_theme', 'dark'); }
    };
  }

  function setupPalette() {
    const btn = document.getElementById('btnPalette');
    function open() {
      const lang = getAppLang();
      const items = [];
      NAV.forEach(function (node) {
        if (node.id) { if (KX.canFull(node.id)) items.push(node); return; }
        node.items.forEach(function (it) { if (KX.canFull(it.id)) items.push(it); });
      });
      const m = UI.modal({
        title: lang === 'en' ? '⌘ Command Palette' : '⌘ لوحة الأوامر — اكتب اسم الشاشة',
        body: '<input class="form-control" id="palQ" placeholder="..." style="margin-bottom:10px;"><div id="palList" style="max-height:280px;overflow:auto;"></div>',
        footer: false
      });
      function renderList() {
        const q = (document.getElementById('palQ').value || '').toLowerCase();
        const list = items.filter(function (it) {
          const label = lang === 'en' ? (it.titleEn || it.title) : it.title;
          return !q || label.toLowerCase().includes(q);
        });
        document.getElementById('palList').innerHTML = list.map(function (it) {
          const label = lang === 'en' ? (it.titleEn || it.title) : it.title;
          return '<div class="pal-item" data-r="' + it.id + '"><span>' + (it.icon || '•') + '</span><span>' + KX.esc(label) + '</span></div>';
        }).join('') || '<div class="table-empty">—</div>';
        document.querySelectorAll('.pal-item').forEach(function (x) {
          x.onclick = function () { m.close(); App.navigate(x.getAttribute('data-r')); };
        });
      }
      document.getElementById('palQ').oninput = renderList;
      renderList();
      setTimeout(function () { document.getElementById('palQ').focus(); }, 50);
    }
    if (btn) btn.onclick = open;
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); }
    });
  }

  async function setupBranches() {
    const sel = document.getElementById('selBranch');
    if (!sel) return;
    const branches = (await KX.DB.all('branches')).filter(function (b) { return b.active !== false; });
    sel.style.display = branches.length > 1 ? '' : 'none';
    sel.innerHTML = branches.map(function (b) { return '<option value="' + b.id + '"' + (b.id === KX.currentBranch ? ' selected' : '') + '>' + KX.esc(b.name) + '</option>'; }).join('');
    sel.onchange = function () {
      KX.currentBranch = sel.value;
      localStorage.setItem('kx_branch', sel.value);
      UI.toast('الفرع الحالي: ' + (branches.find(function (b) { return b.id === sel.value; }) || {}).name, 'info');
      App.refresh();
    };
  }

  async function subscriptionBanner(tenant) {
    if (!tenant || !KX.SAAS || !tenant.subscription) return;
    const st = KX.SAAS.status(tenant);
    const box = document.getElementById('subBanner');
    if (!box) return;
    if (st.st === 'نشط' && st.days > 10) { box.style.display = 'none'; return; }
    box.style.display = 'block';
    box.className = 'sub-banner ' + (st.st === 'نشط' ? 'warn-box' : st.st === 'فترة سماح' ? 'amber-box' : 'red-box');
    box.innerHTML = st.st === 'نشط'
      ? '⏳ اشتراكك ينتهي خلال <b>' + st.days + '</b> يوماً (' + KX.dateAr(tenant.subscription.endsAt) + ')'
      : '⚠️ يرجى تجديد اشتراك المنشأة لضمان استمرار كافة المزايا السحابية.';
  }

  function buildSidebar() {
    const lang = getAppLang();
    const nav = document.getElementById('sidebarNav');
    nav.innerHTML = '';

    NAV.forEach(function (node) {
      if (node.id) {
        if (!KX.canFull(node.id)) return;
        const singleBtn = createNavItem(node.id, lang === 'en' ? (node.titleEn || node.title) : node.title, node.icon);
        singleBtn.style.margin = '4px 8px';
        nav.appendChild(singleBtn);
        return;
      }

      const visible = node.items.filter(function (it) { return KX.canFull(it.id); });
      if (!visible.length) return;

      const grpLabel = lang === 'en' ? (node.groupEn || node.group) : node.group;
      const groupEl = UI.el('<div class="sb-acc-group"></div>');
      const headBtn = UI.el(
        '<button type="button" class="sb-acc-head">' +
          '<span class="acc-left"><span>' + (node.icon || '📁') + '</span><span>' + KX.esc(grpLabel) + '</span></span>' +
          '<span class="acc-chev">▾</span>' +
        '</button>'
      );
      const bodyEl = UI.el('<div class="sb-acc-body"></div>');

      visible.forEach(function (it) {
        bodyEl.appendChild(createNavItem(it.id, lang === 'en' ? (it.titleEn || it.title) : it.title, it.icon));
      });

      headBtn.onclick = function () {
        const wasOpen = groupEl.classList.contains('open');
        nav.querySelectorAll('.sb-acc-group.open').forEach(function (other) {
          other.classList.remove('open');
        });
        if (!wasOpen) {
          groupEl.classList.add('open');
        }
      };

      groupEl.appendChild(headBtn);
      groupEl.appendChild(bodyEl);
      nav.appendChild(groupEl);
    });

    function createNavItem(id, title, icon) {
      const b = UI.el('<button type="button" class="sb-item" data-route="' + id + '"><span class="sb-ico">' + (icon || '•') + '</span><span>' + KX.esc(title) + '</span></button>');
      b.onclick = function () {
        App.navigate(id);
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('navOverlay').classList.remove('show');
      };
      return b;
    }
  }

  App.navigate = function (route, param) {
    const target = '#/' + route + (param != null && param !== '' ? '/' + encodeURIComponent(param) : '');
    if (window.location.hash !== target) {
      window.location.hash = target;
      App._param = param || null;
    } else {
      renderRoute(route, param || null);
    }
  };
  App.refresh = function () { renderRoute(App._current || 'dashboard', App._param); };

  async function routeFromHash() {
    const h = (window.location.hash || '').replace(/^#\/?/, '') || 'dashboard';
    const parts = h.split('/');
    const route = parts[0];
    const param = parts.length > 1 ? decodeURIComponent(parts.slice(1).join('/')) : null;
    renderRoute(route, param || null);
  }

  async function renderRoute(route, param) {
    if (!KX.pages[route]) route = 'dashboard';
    if (!KX.canFull(route)) {
      UI.toast('هذه الشاشة غير متاحة لصلاحياتك الحالية', 'error');
      route = 'dashboard';
    }
    App._current = route;
    App._param = param;

    const nav = document.getElementById('sidebarNav');
    if (nav) {
      nav.querySelectorAll('.sb-item').forEach(function (b) {
        const isMatch = b.getAttribute('data-route') === route;
        b.classList.toggle('active', isMatch);
        if (isMatch) {
          const parentGroup = b.closest('.sb-acc-group');
          if (parentGroup) {
            nav.querySelectorAll('.sb-acc-group.open').forEach(function (g) {
              if (g !== parentGroup) g.classList.remove('open');
            });
            parentGroup.classList.add('open');
          }
        }
      });
    }

    const host = document.getElementById('pageHost');
    host.innerHTML = '<div style="text-align:center;padding:80px;color:var(--muted);font-weight:700;">⏳ …</div>';
    try {
      host.innerHTML = '';
      await KX.pages[route](host, param);
      host.classList.remove('fade-in');
      void host.offsetWidth;
      host.classList.add('fade-in');
      window.scrollTo({ top: 0 });
    } catch (e) {
      console.error('[route:' + route + ']', e);
      host.innerHTML = '<div class="card" style="border-color:#fecaca;background:#fef2f2;">' +
        '<h3 style="color:var(--red);font-weight:800;">تعذر عرض الشاشة</h3><p style="font-weight:600;">' + KX.esc(e.message) + '</p></div>';
    }
  }

  KX.pages.dashboard = async function (root) {
    const lang = getAppLang();
    const s = await KX.DB.getSettings();
    const [sales, purchases, journal, prods, partners, trs] = await Promise.all([
      KX.DB.all('salesDocs'), KX.DB.all('purchases'), KX.DB.all('journal'),
      KX.DB.all('products'), KX.DB.all('partners'), KX.DB.all('treasuries')
    ]);
    const okSales = sales.filter(function (d) { return (d.kind === 'invoice' || d.kind === 'pos') && d.status === 'معتمد'; });
    const today = KX.today(), month = KX.monthOf(today);
    const salesToday = KX.sum(okSales.filter(function (d) { return d.date === today; }).map(function (d) { return d.totals.total; }));
    const salesMonth = KX.sum(okSales.filter(function (d) { return KX.monthOf(d.date) === month; }).map(function (d) { return d.totals.total; }));
    const custs = partners.filter(function (p) { return p.kind === 'customer'; });
    const supps = partners.filter(function (p) { return p.kind === 'supplier'; });
    const ar = KX.sum(custs.map(function (p) { return Math.max(0, p.balance || 0); }));
    const ap = KX.sum(supps.map(function (p) { return Math.max(0, p.balance || 0); }));
    const cash = KX.sum(trs.map(function (t) { return Number(t.balance || 0) * (Number(t.rate) || 1); }));
    const stockVal = KX.sum(prods.map(function (p) { return (p.qtyAll || 0) * (p.cost || 0); }));
    const lowStock = prods.filter(function (p) { return p.minQty > 0 && (p.qtyAll || 0) <= p.minQty; });

    root.appendChild(UI.el(
      '<div class="page-header"><div><h2 class="page-title"><span class="t-ico">🏠</span>' + (lang === 'en' ? 'Dashboard — ' : 'لوحة التحكم — ') + KX.esc(s.companyName) + '</h2>' +
      '<div class="page-desc">' + formatDisplayDate(today, lang) + '</div></div>' +
      '<div class="page-actions"><button class="btn btn-primary" data-go="new_invoice">🧾 ' + (lang === 'en' ? 'New Invoice' : 'فاتورة جديدة') + '</button>' +
      '<button class="btn btn-cyan" data-go="pos">🛒 POS</button>' +
      '<button class="btn btn-outline" data-go="new_purchase">🚚 ' + (lang === 'en' ? 'New Purchase' : 'فاتورة شراء') + '</button></div></div>'));

    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat(lang === 'en' ? "Today's Sales" : 'مبيعات اليوم', KX.money(salesToday), 'c-green', (lang === 'en' ? 'Month: ' : 'مبيعات الشهر: ') + KX.fmt(salesMonth)) +
      UI.stat(lang === 'en' ? 'Cash & Banks' : 'النقدية والبنوك', KX.money(cash), 'c-cyan', trs.length + (lang === 'en' ? ' Accounts' : ' خزينة/حساب')) +
      UI.stat(lang === 'en' ? 'Receivables (AR)' : 'مستحق على العملاء', KX.money(ar), 'c-amber', custs.length + (lang === 'en' ? ' Customers' : ' عميل')) +
      UI.stat(lang === 'en' ? 'Payables (AP)' : 'مستحق للموردين', KX.money(ap), 'c-red', supps.length + (lang === 'en' ? ' Suppliers' : ' مورد')) +
      UI.stat(lang === 'en' ? 'Inventory Value' : 'قيمة المخزون', KX.money(stockVal), '', prods.length + (lang === 'en' ? ' Items' : ' صنف')) +
      '</div>'));

    const byMonth = {};
    okSales.forEach(function (d) {
      const m = KX.monthOf(d.date);
      byMonth[m] = KX.round2((byMonth[m] || 0) + d.totals.total);
    });
    const months = Object.keys(byMonth).sort().slice(-6);
    const grid = UI.el('<div class="grid-2"><div class="card"><div class="card-title">📈 ' + (lang === 'en' ? 'Sales Trend' : 'تحليل المبيعات الشهرية') + '</div>' +
      UI.chart.bar(months.length ? months : ['-'], [{ label: lang === 'en' ? 'Sales' : 'المبيعات', color: '#2563eb', data: months.map(function (m) { return byMonth[m]; }) }]) + '</div>' +
      '<div class="card"><div class="card-title">⚡ ' + (lang === 'en' ? 'Quick Actions' : 'إجراءات سريعة') + '</div><div class="app-tiles" id="quickTiles"></div></div></div>');
    root.appendChild(grid);

    const tiles = [
      ['new_invoice', '🧾', lang === 'en' ? 'New Invoice' : 'فاتورة مبيعات', '#2563eb'],
      ['pos', '🛒', 'POS', '#06b6d4'],
      ['new_purchase', '🚚', lang === 'en' ? 'New Purchase' : 'فاتورة شراء', '#4f46e5'],
      ['customers', '👥', lang === 'en' ? 'Customers' : 'العملاء', '#0891b2'],
      ['products', '📦', lang === 'en' ? 'Products' : 'الأصناف', '#0d9488'],
      ['vouchers', '🧾', lang === 'en' ? 'Vouchers' : 'سندات قبض/صرف', '#0ea5e9'],
      ['journal', '📒', lang === 'en' ? 'Journal' : 'دفتر اليومية', '#1e40af'],
      ['payroll', '💵', lang === 'en' ? 'Payroll' : 'المرتبات', '#7c3aed'],
      ['custom_reports', '🤖', lang === 'en' ? 'Smart Reports' : 'مولد التقارير الذكي', '#059669'],
      ['reports', '📊', lang === 'en' ? 'BI Reports' : 'مكتبة التقارير', '#d97706'],
      ['settings', '⚙️', lang === 'en' ? 'Settings' : 'الإعدادات', '#64748b']
    ];
    const qt = grid.querySelector('#quickTiles');
    tiles.forEach(function (t) {
      if (!KX.can(t[0])) return;
      const el = UI.el('<div class="app-tile" data-go="' + t[0] + '"><div class="a-ico" style="background:' + t[3] + ';">' + t[1] + '</div><div class="a-name">' + KX.esc(t[2]) + '</div></div>');
      qt.appendChild(el);
    });
    root.querySelectorAll('[data-go]').forEach(function (el) {
      el.onclick = function () { App.navigate(el.getAttribute('data-go')); };
    });

    const latest = sales.slice().sort(function (a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); }).slice(0, 6);
    root.appendChild(UI.el('<div class="grid-2">' +
      '<div class="card"><div class="card-title">🔔 ' + (lang === 'en' ? 'Smart Alerts' : 'تنبيهات ذكية') + '</div>' +
      (lowStock.length
        ? lowStock.slice(0, 5).map(function (p) { return '<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px dashed var(--border);font-weight:700;font-size:.85rem;"><span>📦 ' + KX.esc(p.name) + '</span><span class="badge amber">' + KX.fmt(p.qtyAll) + '</span></div>'; }).join('')
        : '<div class="table-empty">✅ ' + (lang === 'en' ? 'All stock levels healthy' : 'لا توجد تنبيهات — كل شيء تحت السيطرة') + '</div>') +
      '</div>' +
      '<div class="card"><div class="card-title">🕐 ' + (lang === 'en' ? 'Latest Sales' : 'آخر مستندات البيع') + '</div>' +
      (latest.length ? latest.map(function (d) {
        return '<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px dashed var(--border);font-weight:700;font-size:.85rem;cursor:pointer;" data-doc="' + d.id + '">' +
          '<span>' + KX.esc(d.no) + ' — ' + KX.esc(d.partnerName) + '</span><span><b>' + KX.money(d.totals.total) + '</b></span></div>';
      }).join('') : '<div class="table-empty">' + (lang === 'en' ? 'No documents yet' : 'لا توجد مستندات بعد') + '</div>') +
      '</div></div>'));

    root.querySelectorAll('[data-doc]').forEach(function (row) {
      row.onclick = function () { App.navigate('doc_detail', row.getAttribute('data-doc')); };
    });
  };

  document.addEventListener('DOMContentLoaded', function () { App.boot(); });
})();
