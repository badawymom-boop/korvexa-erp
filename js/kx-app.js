/* ============================================================================
   Korvexa Cloud ERP v12.4 — Production Application Shell
   Supports: Multilingual (AR/EN), Multi-Currency Switcher, Cloud Sync,
   and First-Time Forced Password Change & Profile Management
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const UI = KX.UI;
  const App = (KX.App = {});

  const NAV = [
    { id: 'dashboard', title: 'لوحة التحكم', titleEn: 'Dashboard', icon: '🏠', perm: null },
    { group: 'البيع', groupEn: 'Sales & POS', icon: '🧾', items: [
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
    { group: 'المخازن', groupEn: 'Inventory', icon: '📦', items: [
      { id: 'products', title: 'الأصناف', titleEn: 'Products & Items', icon: '📦' },
      { id: 'stock_levels', title: 'أرصدة المخزون', titleEn: 'Stock Levels', icon: '📊' },
      { id: 'warehouses', title: 'المخازن', titleEn: 'Warehouses', icon: '🏭' },
      { id: 'stock_card', title: 'كارت الصنف', titleEn: 'Stock Card', icon: '🧾' },
      { id: 'stock_transfers', title: 'تحويلات المخازن', titleEn: 'Stock Transfers', icon: '🔁' },
      { id: 'stock_adjustments', title: 'جرد وتسويات', titleEn: 'Stock Adjustments', icon: '🧮' },
      { id: 'stock_vouchers', title: 'الأذون المخزنية (تلقائية)', titleEn: 'Stock Vouchers', icon: '📑' }
    ] },
    { group: 'الخزينة', groupEn: 'Treasury & Cash', icon: '💰', items: [
      { id: 'treasuries', title: 'الخزائن والبنوك', titleEn: 'Treasuries & Banks', icon: '🏦' },
      { id: 'vouchers', title: 'سندات القبض والصرف', titleEn: 'Payment Vouchers', icon: '🧾' },
      { id: 'expenses', title: 'المصروفات', titleEn: 'Expenses', icon: '💸' },
      { id: 'treasury_transfers', title: 'تحويلات السيولة', titleEn: 'Fund Transfers', icon: '💱' }
    ] },
    { group: 'الحسابات', groupEn: 'Accounting', icon: '📒', items: [
      { id: 'coa', title: 'دليل الحسابات', titleEn: 'Chart of Accounts', icon: '🌳' },
      { id: 'journal', title: 'دفتر اليومية', titleEn: 'Journal Entries', icon: '📒' },
      { id: 'new_journal', title: 'قيد يومية جديد', titleEn: 'New Journal Entry', icon: '✍️' },
      { id: 'trial_balance', title: 'ميزان المراجعة', titleEn: 'Trial Balance', icon: '⚖️' },
      { id: 'income_statement', title: 'قائمة الدخل', titleEn: 'Income Statement', icon: '📈' },
      { id: 'balance_sheet', title: 'الميزانية العمومية', titleEn: 'Balance Sheet', icon: '🏦' },
      { id: 'assets', title: 'الأصول الثابتة', titleEn: 'Fixed Assets', icon: '🏗️' }
    ] },
    { group: 'الموارد البشرية', groupEn: 'HR & Payroll', icon: '👔', items: [
      { id: 'employees', title: 'الموظفون', titleEn: 'Employees', icon: '👔' },
      { id: 'bfp_devices', title: 'أجهزة البصمة', titleEn: 'Biometric Devices', icon: '📟' },
      { id: 'bfp_punch', title: 'كشك البصمة', titleEn: 'Attendance Kiosk', icon: '🖐️' },
      { id: 'bfp_sheet', title: 'كشف البصمة الشهري', titleEn: 'Monthly Attendance', icon: '📋' },
      { id: 'attendance', title: 'سجل الحضور', titleEn: 'Attendance Log', icon: '🕒' },
      { id: 'leaves', title: 'الإجازات', titleEn: 'Leaves', icon: '🌴' },
      { id: 'payroll', title: 'المرتبات والأجور', titleEn: 'Payroll', icon: '💵' }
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
    { group: 'الضرائب والامتثال', groupEn: 'Tax & Compliance', icon: '🏛️', items: [
      { id: 'tax_center', title: 'مركز الضرائب والفوترة الإلكترونية', titleEn: 'E-Invoicing & Tax Center', icon: '🏛️' }
    ] },
    { group: 'الذكاء الاصطناعي', groupEn: 'Korvexa AI', icon: '🤖', items: [
      { id: 'ai_assistant', title: 'المساعد الذكي Korvexa AI', titleEn: 'AI Business Assistant', icon: '🤖' }
    ] },
    { id: 'reports', title: 'التقارير الذكية', titleEn: 'Smart Reports', icon: '📊', perm: null },
    { id: 'settings', title: 'الإعدادات والفريق', titleEn: 'Settings & Team', icon: '⚙️', perm: null }
  ];

  function getAppLang() {
    return localStorage.getItem('kx_app_lang') || 'ar';
  }

  function applyAppLanguage(lang) {
    const root = document.getElementById('appHtmlRoot');
    if (root) {
      root.lang = lang;
      root.dir = lang === 'en' ? 'ltr' : 'rtl';
    }
    const btn = document.getElementById('btnAppLang');
    if (btn) btn.textContent = lang === 'en' ? 'عربي 🌐' : 'EN 🌐';
    const sub = document.getElementById('sbTagline');
    if (sub) sub.textContent = lang === 'en' ? 'Multi-Tenant Cloud ERP' : 'منصة سحابية متعددة المشتركين';
  }

  /* ============================================================
     Boot
     ============================================================ */
  App.boot = async function () {
    try {
      const sess = await KX.Auth.loadSession();
      if (!sess) { window.location.href = 'login.html'; return; }
      await KX.DB.seed();
      if (sess.scope === 'platform') { window.location.href = 'platform.html'; return; }

      const lang = getAppLang();
      applyAppLanguage(lang);

      const tenant = await (KX.SAAS && KX.SAAS.loadTenantContext(sess));
      if (tenant && tenant.suspended) {
        document.body.innerHTML = '<div style="padding:40px;text-align:center;font-family:Cairo;">⚠️ اشتراك هذه المنشأة موقوف من مالك المنصة.</div>';
        return;
      }

      const s = await KX.DB.getSettings();
      KX.setCurrency(s.currency);
      KX.currentBranch = localStorage.getItem('kx_branch') || 'br_main';

      document.getElementById('topCompany').textContent = s.companyName;
      document.getElementById('topSub').textContent = 'Korvexa v12 Cloud • ' + (s.currency || 'EGP');
      document.getElementById('userName').textContent = sess.fullName || sess.username;
      document.getElementById('userRole').textContent = KX.ROLES[sess.role] || sess.role;
      document.getElementById('userAv').textContent = (sess.fullName || sess.username).trim().charAt(0);
      const brandLogo = document.getElementById('brandLogoSm');
      if (s.logoData) brandLogo.src = s.logoData;

      document.getElementById('btnLogout').onclick = function (e) {
        e.stopPropagation();
        if (KX.Cloud) KX.Cloud.logoutUser();
        KX.Auth.logout();
      };

      document.getElementById('navToggle').onclick = function () {
        document.getElementById('sidebar').classList.toggle('open');
        document.getElementById('navOverlay').classList.toggle('show');
      };
      document.getElementById('navOverlay').onclick = function () {
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('navOverlay').classList.remove('show');
      };

      // Topbar Language Toggle
      document.getElementById('btnAppLang').onclick = function () {
        const next = getAppLang() === 'ar' ? 'en' : 'ar';
        localStorage.setItem('kx_app_lang', next);
        applyAppLanguage(next);
        buildSidebar();
        App.refresh();
      };

      // Topbar Currency Switcher
      const selCurr = document.getElementById('selTopCurrency');
      if (selCurr) {
        if (Array.from(selCurr.options).some(o => o.value === s.currency)) selCurr.value = s.currency;
        selCurr.onchange = async function () {
          await KX.DB.saveSettings({ currency: selCurr.value });
          document.getElementById('topSub').textContent = 'Korvexa v12 Cloud • ' + selCurr.value;
          UI.toast('تم تغيير العملة المعروضة إلى: ' + selCurr.value, 'info');
          App.refresh();
        };
      }

      // Topbar Cloud Sync Button
      const btnSync = document.getElementById('btnCloudSync');
      if (btnSync) {
        btnSync.onclick = async function () {
          btnSync.textContent = '⏳';
          try {
            if (KX.Cloud && KX.Cloud.getSession()) {
              await KX.Cloud.syncWorkspaceDown();
              UI.toast('✅ تمت مزامنة البيانات مع السحابة بنجاح', 'ok');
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

      // Open Profile & Password Modal when clicking User Chip
      document.getElementById('userProfileChip').onclick = function () {
        App.openMyProfileModal(false);
      };

      setupTheme();
      setupPalette();
      setupBranches();
      await subscriptionBanner(tenant);
      buildSidebar();
      window.addEventListener('hashchange', routeFromHash);
      await routeFromHash();

      // Check if invited user must change temporary password on first login
      const rawSess = JSON.parse(localStorage.getItem(KX.SESSION_KEY) || 'null');
      if ((rawSess && rawSess.mustChangePassword) || sess.mustChange) {
        App.openMyProfileModal(true);
      }
    } catch (e) {
      document.body.innerHTML = '<div style="padding:40px;text-align:center;font-family:Cairo;">تعذر بدء النظام: ' + KX.esc(e.message) + '</div>';
      console.error(e);
    }
  };

  /* ---------- Profile & Mandatory First-Login Password Change Modal ---------- */
  App.openMyProfileModal = function (forced) {
    const sbSess = KX.Cloud && KX.Cloud.getSession();
    const currentEmail = (sbSess && sbSess.user && sbSess.user.email) || '';
    const currentName = document.getElementById('userName').textContent || '';

    const m = UI.modal({
      title: forced ? '🔐 تفعيل الحساب وتعيين كلمة مرور خاصة' : '👤 الملف الشخصي وإعدادات الدخول',
      body: `
        ${forced ? '<div class="alert-box warn-box" style="display:block;margin-bottom:14px;">مرحباً بك في Korvexa! لأنك دخلت بكلمة مرور افتراضية، يرجى تعيين كلمة مرور خاصة بك وتأكيد بيانات الاتصال للمتابعة.</div>' : ''}
        <div class="form-group" style="margin-bottom:12px;">
          <label>الاسم الكامل</label>
          <input class="form-control" id="profFullName" value="${KX.esc(currentName)}">
        </div>
        <div class="form-group" style="margin-bottom:12px;">
          <label>البريد الإلكتروني للدخول</label>
          <input class="form-control" id="profEmail" type="email" value="${KX.esc(currentEmail)}">
        </div>
        <div class="form-group" style="margin-bottom:12px;">
          <label>رقم الهاتف / واتساب</label>
          <input class="form-control" id="profPhone" type="tel" placeholder="+201001234567">
        </div>
        <div class="form-group" style="margin-bottom:12px;">
          <label>${forced ? 'كلمة المرور الجديدة (مطلوبة — 6 أحرف على الأقل)' : 'كلمة مرور جديدة (اتركها فارغة إذا لم ترد تغييرها)'}</label>
          <div class="pass-wrap">
            <input class="form-control" id="profNewPass" type="password" placeholder="••••••••">
            <button type="button" class="pass-eye" id="profPassEye">👁️</button>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:16px;">
          <label>تأكيد كلمة المرور الجديدة</label>
          <input class="form-control" id="profNewPass2" type="password" placeholder="••••••••">
        </div>
        <button class="btn btn-green" id="btnSaveProfile" style="width:100%;padding:11px;">💾 حفظ التعديلات وتأمين الحساب</button>
      `,
      footer: false
    });

    const eye = document.getElementById('profPassEye');
    const inp = document.getElementById('profNewPass');
    if (eye && inp) {
      eye.onclick = function () {
        inp.type = inp.type === 'password' ? 'text' : 'password';
        eye.textContent = inp.type === 'password' ? '👁️' : '🙈';
      };
    }

    document.getElementById('btnSaveProfile').onclick = async function () {
      const fullName = document.getElementById('profFullName').value.trim();
      const newEmail = document.getElementById('profEmail').value.trim().toLowerCase();
      const phone = document.getElementById('profPhone').value.trim();
      const p1 = document.getElementById('profNewPass').value;
      const p2 = document.getElementById('profNewPass2').value;

      if (forced && p1.length < 6) return UI.toast('يجب تعيين كلمة مرور جديدة لا تقل عن 6 أحرف', 'error');
      if (p1 && p1.length < 6) return UI.toast('كلمة المرور يجب أن تكون 6 أحرف على الأقل', 'error');
      if (p1 && p1 !== p2) return UI.toast('كلمتا المرور غير متطابقتين', 'error');

      const btn = document.getElementById('btnSaveProfile');
      btn.disabled = true; btn.textContent = '⏳ جارٍ الحفظ…';
      try {
        if (KX.Cloud && KX.Cloud.getSession()) {
          await KX.Cloud.updateMyCredentials({
            newPassword: p1 || undefined,
            newEmail: newEmail || undefined,
            fullName: fullName || undefined,
            phone: phone
          });
        }
        // Update local session & user
        const rawSess = JSON.parse(localStorage.getItem(KX.SESSION_KEY) || 'null');
        if (rawSess) {
          rawSess.mustChangePassword = false;
          rawSess.fullName = fullName || rawSess.fullName;
          localStorage.setItem(KX.SESSION_KEY, JSON.stringify(rawSess));
        }
        if (fullName) document.getElementById('userName').textContent = fullName;
        UI.toast('✅ تم تحديث بياناتك وكلمة المرور بنجاح', 'ok');
        m.close();
      } catch (err) {
        UI.toast(err.message || 'تعذر تحديث البيانات', 'error');
        btn.disabled = false; btn.textContent = '💾 حفظ التعديلات وتأمين الحساب';
      }
    };
  };
  /* ---------- v12 Topbar Features ---------- */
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
    if (!tenant || !KX.SAAS) return;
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

  /* ============================================================
     Sidebar
     ============================================================ */
  function buildSidebar() {
    const lang = getAppLang();
    const nav = document.getElementById('sidebarNav');
    nav.innerHTML = '';
    NAV.forEach(function (node) {
      if (node.id) {
        if (!KX.canFull(node.id)) return;
        nav.appendChild(item(node.id, lang === 'en' ? (node.titleEn || node.title) : node.title, node.icon));
        return;
      }
      const visible = node.items.filter(function (it) { return KX.canFull(it.id); });
      if (!visible.length) return;
      const grpLabel = lang === 'en' ? (node.groupEn || node.group) : node.group;
      const wrap = UI.el('<div class="sb-group"><div class="sb-group-title">' + KX.esc(grpLabel) + '</div></div>');
      visible.forEach(function (it) {
        wrap.appendChild(item(it.id, lang === 'en' ? (it.titleEn || it.title) : it.title, it.icon));
      });
      nav.appendChild(wrap);
    });

    function item(id, title, icon) {
      const b = UI.el('<button type="button" class="sb-item" data-route="' + id + '"><span class="sb-ico">' + (icon || '•') + '</span><span>' + KX.esc(title) + '</span></button>');
      b.onclick = function () {
        App.navigate(id);
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('navOverlay').classList.remove('show');
      };
      return b;
    }
  }

  /* ============================================================
     Router
     ============================================================ */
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
    document.querySelectorAll('.sb-item').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-route') === route);
    });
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

  /* ============================================================
     Dashboard
     ============================================================ */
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
    const cash = KX.sum(trs.map(function (t) { return t.balance; }));
    const stockVal = KX.sum(prods.map(function (p) { return (p.qtyAll || 0) * (p.cost || 0); }));
    const lowStock = prods.filter(function (p) { return p.minQty > 0 && (p.qtyAll || 0) <= p.minQty; });

    root.appendChild(UI.el(
      '<div class="page-header"><div><h2 class="page-title"><span class="t-ico">🏠</span>' + (lang === 'en' ? 'Dashboard — ' : 'لوحة التحكم — ') + KX.esc(s.companyName) + '</h2>' +
      '<div class="page-desc">' + KX.dateAr(today) + '</div></div>' +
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
    const grid = UI.el('<div class="grid-2"><div class="card"><div class="card-title">📈 ' + (lang === 'en' ? 'Sales — Last 6 Months' : 'المبيعات — آخر 6 أشهر') + '</div>' +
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
      ['reports', '📊', lang === 'en' ? 'Reports' : 'التقارير', '#d97706'],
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
        return '<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px dashed var(--border);font-weight:700;font-size:.85rem;">' +
          '<span>' + KX.esc(d.no) + ' — ' + KX.esc(d.partnerName) + '</span><span><b>' + KX.money(d.totals.total) + '</b></span></div>';
      }).join('') : '<div class="table-empty">' + (lang === 'en' ? 'No documents yet' : 'لا توجد مستندات بعد') + '</div>') +
      '</div></div>'));
  };

  document.addEventListener('DOMContentLoaded', function () { App.boot(); });
})();
