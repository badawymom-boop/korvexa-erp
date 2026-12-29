/* =========================================================
   Korvexa Cloud ERP v9 — kx-app.js
   Application shell: boot, auth guard, sidebar, topbar,
   hash router, dashboard. Loads last (depends on all modules).
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const UI = KX.UI;
  const App = (KX.App = {});

  const NAV = [
    { id: 'dashboard', title: 'لوحة التحكم', icon: '🏠', perm: null },
    { group: 'البيع', icon: '🧾', items: [
      { id: 'new_invoice', title: 'فاتورة مبيعات جديدة', icon: '➕' },
      { id: 'invoices', title: 'إدارة الفواتير', icon: '🧾' },
      { id: 'pos', title: 'نقاط البيع POS', icon: '🛒' },
      { id: 'new_sales_order', title: 'أوامر البيع', icon: '📋' },
      { id: 'new_quote', title: 'عروض الأسعار', icon: '📄' },
      { id: 'sales_returns', title: 'مرتجعات المبيعات', icon: '↩️' }
    ] },
    { group: 'العملاء والموردون', icon: '👥', items: [
      { id: 'customers', title: 'العملاء', icon: '👥' },
      { id: 'customer_statement', title: 'كشف حساب عميل', icon: '📄' },
      { id: 'suppliers', title: 'الموردون', icon: '🤝' },
      { id: 'supplier_statement', title: 'كشف حساب مورد', icon: '📄' }
    ] },
    { group: 'المشتريات', icon: '🚚', items: [
      { id: 'new_purchase', title: 'فاتورة شراء جديدة', icon: '➕' },
      { id: 'purchases', title: 'سجل المشتريات', icon: '🚚' },
      { id: 'purchase_returns', title: 'مرتجعات المشتريات', icon: '↩️' }
    ] },
    { group: 'المخازن', icon: '📦', items: [
      { id: 'products', title: 'الأصناف', icon: '📦' },
      { id: 'stock_levels', title: 'أرصدة المخزون', icon: '📊' },
      { id: 'warehouses', title: 'المخازن', icon: '🏭' },
      { id: 'stock_card', title: 'كارت الصنف', icon: '🧾' },
      { id: 'stock_transfers', title: 'تحويلات المخازن', icon: '🔁' },
      { id: 'stock_adjustments', title: 'جرد وتسويات', icon: '🧮' },
      { id: 'stock_vouchers', title: 'الأذون المخزنية (تلقائية)', icon: '📑' }
    ] },
    { group: 'الخزينة', icon: '💰', items: [
      { id: 'treasuries', title: 'الخزائن والبنوك', icon: '🏦' },
      { id: 'vouchers', title: 'سندات القبض والصرف', icon: '🧾' },
      { id: 'expenses', title: 'المصروفات', icon: '💸' },
      { id: 'treasury_transfers', title: 'تحويلات السيولة', icon: '💱' }
    ] },
    { group: 'الحسابات', icon: '📒', items: [
      { id: 'coa', title: 'دليل الحسابات', icon: '🌳' },
      { id: 'journal', title: 'دفتر اليومية', icon: '📒' },
      { id: 'new_journal', title: 'قيد يومية جديد', icon: '✍️' },
      { id: 'trial_balance', title: 'ميزان المراجعة', icon: '⚖️' },
      { id: 'income_statement', title: 'قائمة الدخل', icon: '📈' },
      { id: 'balance_sheet', title: 'الميزانية العمومية', icon: '🏦' },
      { id: 'assets', title: 'الأصول الثابتة', icon: '🏗️' }
    ] },
    { group: 'الموارد البشرية', icon: '👔', items: [
      { id: 'employees', title: 'الموظفون', icon: '👔' },
      { id: 'bfp_devices', title: 'أجهزة البصمة', icon: '📟' },
      { id: 'bfp_punch', title: 'كشك البصمة', icon: '🖐️' },
      { id: 'bfp_sheet', title: 'كشف البصمة الشهري', icon: '📋' },
      { id: 'attendance', title: 'سجل الحضور', icon: '🕒' },
      { id: 'leaves', title: 'الإجازات', icon: '🌴' },
      { id: 'payroll', title: 'المرتبات والأجور', icon: '💵' }
    ] },
    { group: 'الأسطول والمركبات', icon: '🚙', items: [
      { id: 'fleet_dash', title: 'لوحة الأسطول', icon: '🛣️' },
      { id: 'fleet_vehicles', title: 'المركبات', icon: '🚙' },
      { id: 'fleet_drivers', title: 'السائقون', icon: '🪪' },
      { id: 'fleet_trips', title: 'الرحلات والمشاوير', icon: '🗺️' },
      { id: 'fleet_costs', title: 'الوقود والصيانة', icon: '⛽' }
    ] },
    { group: 'التسويق والموقع', icon: '📣', items: [
      { id: 'mkt_dash', title: 'لوحة التسويق', icon: '📣' },
      { id: 'mkt_campaigns', title: 'الحملات التسويقية', icon: '📨' },
      { id: 'mkt_promo', title: 'أكواد الخصم', icon: '🎟️' },
      { id: 'mkt_loyalty', title: 'برنامج الولاء', icon: '💎' },
      { id: 'site_builder', title: 'منشئ الموقع الإلكتروني', icon: '🌐' }
    ] },
    { group: 'الضرائب والامتثال', icon: '🏛️', items: [
      { id: 'tax_center', title: 'مركز الضرائب والفوترة الإلكترونية', icon: '🏛️' }
    ] },
    { group: 'الذكاء الاصطناعي', icon: '🤖', items: [
      { id: 'ai_assistant', title: 'المساعد الذكي Korvexa AI', icon: '🤖' }
    ] },
    { id: 'reports', title: 'التقارير الذكية', icon: '📊', perm: null },
    { id: 'settings', title: 'الإعدادات', icon: '⚙️', perm: null }
  ];

  /* ============================================================
     Boot
     ============================================================ */
  App.boot = async function () {
    try {
      const sess = await KX.Auth.loadSession(); // opens the right tenant DB automatically
      if (!sess) { window.location.href = 'login.html'; return; }
      await KX.DB.seed(); // first run / v10 master rows
      if (sess.scope === 'platform') { window.location.href = 'platform.html'; return; }
      const tenant = await (KX.SAAS && KX.SAAS.loadTenantContext(sess));
      if (tenant && tenant.suspended) {
        document.body.innerHTML = '<div style="padding:40px;text-align:center;font-family:Cairo;">⚠️ اشتراك هذه المنشأة موقوف من مالك المنصة. تواصل معه لإعادة التفعيل.</div>';
        return;
      }
      const s = await KX.DB.getSettings();
      KX.setCurrency(s.currency);
      KX.currentBranch = localStorage.getItem('kx_branch') || 'br_main';

      document.getElementById('topCompany').textContent = s.companyName;
      document.getElementById('topSub').textContent = 'Korvexa v' + KX.VERSION + (tenant ? ' — ' + (KX.SAAS.plan(tenant.planId).name) + ' • ' + KX.SAAS.sector(tenant.sectorId).name : '');
      document.getElementById('userName').textContent = sess.fullName || sess.username;
      document.getElementById('userRole').textContent = sess.impersonated ? 'مالك المنصة (دخول مراقب)' : (KX.ROLES[sess.role] || sess.role);
      document.getElementById('userAv').textContent = (sess.fullName || sess.username).trim().charAt(0);
      const brandLogo = document.getElementById('brandLogoSm');
      if (s.logoData) brandLogo.src = s.logoData;

      document.getElementById('btnLogout').onclick = function () { KX.Auth.logout(); };
      document.getElementById('navToggle').onclick = function () {
        document.getElementById('sidebar').classList.toggle('open');
        document.getElementById('navOverlay').classList.toggle('show');
      };
      document.getElementById('navOverlay').onclick = function () {
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('navOverlay').classList.remove('show');
      };

      setupTheme();
      setupPalette();
      setupBranches();
      await subscriptionBanner(tenant);
      buildSidebar();
      window.addEventListener('hashchange', routeFromHash);
      await routeFromHash();

      if (sess.mustChange) {
        UI.toast('⚠️ كلمة المرور الافتراضية مفعّلة — غيّرها فوراً من الإعدادات → أمان حسابي', 'warn');
      }
    } catch (e) {
      document.body.innerHTML = '<div style="padding:40px;text-align:center;font-family:Cairo;">تعذر بدء النظام: ' + KX.esc(e.message) + '</div>';
      console.error(e);
    }
  };

  /* ---------- v10 topbar features ---------- */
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
      const items = [];
      NAV.forEach(function (node) {
        if (node.id) { if (KX.canFull(node.id)) items.push(node); return; }
        node.items.forEach(function (it) { if (KX.canFull(it.id)) items.push(it); });
      });
      const m = UI.modal({
        title: '⌘ لوحة الأوامر — اكتب اسم الشاشة',
        body: '<input class="form-control" id="palQ" placeholder="اكتب: فاتورة، رواتب، أسطول..." style="margin-bottom:10px;"><div id="palList" style="max-height:280px;overflow:auto;"></div>',
        footer: false
      });
      function renderList() {
        const q = (document.getElementById('palQ').value || '').toLowerCase();
        const list = items.filter(function (it) { return !q || it.title.toLowerCase().includes(q); });
        document.getElementById('palList').innerHTML = list.map(function (it) {
          return '<div class="pal-item" data-r="' + it.id + '"><span>' + (it.icon || '•') + '</span><span>' + KX.esc(it.title) + '</span></div>';
        }).join('') || '<div class="table-empty">لا نتائج</div>';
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
      ? '⏳ اشتراكك ينتهي خلال <b>' + st.days + '</b> يوماً (' + KX.dateAr(tenant.subscription.endsAt) + ') — أبلغ مالك المنصة للتجديد المبكر.'
      : st.st === 'فترة سماح'
        ? '⚠️ انتهت مدة الاشتراك وأنت في <b>فترة سماح (' + Math.abs(st.days) + ' يوماً)</b> — راجع مالك المنصة للتجديد.'
        : '⛔ <b>انتهى اشتراك المنشأة</b> — النظام للعرض فقط، اطلب التجديد من مالك المنصة (كود المنشأة: ' + tenant.code + ').';
  }

  /* ============================================================
     Sidebar
     ============================================================ */
  function buildSidebar() {
    const nav = document.getElementById('sidebarNav');
    nav.innerHTML = '';
    NAV.forEach(function (node) {
      if (node.id) {
        if (!KX.canFull(node.id)) return;
        nav.appendChild(item(node.id, node.title, node.icon));
        return;
      }
      const visible = node.items.filter(function (it) { return KX.canFull(it.id); });
      if (!visible.length) return;
      const wrap = UI.el('<div class="sb-group"><div class="sb-group-title">' + KX.esc(node.group) + '</div></div>');
      visible.forEach(function (it) { wrap.appendChild(item(it.id, it.title, it.icon)); });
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
      UI.toast('هذه الشاشة غير متاحة لصلاحياتك أو لخطة اشتراكك الحالية', 'error');
      route = 'dashboard';
    }
    App._current = route;
    App._param = param;
    // active states
    document.querySelectorAll('.sb-item').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-route') === route);
    });
    const host = document.getElementById('pageHost');
    host.innerHTML = '<div style="text-align:center;padding:80px;color:var(--muted);font-weight:700;">⏳ جارٍ التحميل…</div>';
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
    const s = await KX.DB.getSettings();
    const [sales, purchases, journal, prods, partners, trs, emps] = await Promise.all([
      KX.DB.all('salesDocs'), KX.DB.all('purchases'), KX.DB.all('journal'),
      KX.DB.all('products'), KX.DB.all('partners'), KX.DB.all('treasuries'), KX.DB.all('employees')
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
      '<div class="page-header"><div><h2 class="page-title"><span class="t-ico">🏠</span>لوحة التحكم — ' + KX.esc(s.companyName) + '</h2>' +
      '<div class="page-desc">' + KX.dateAr(today) + ' — نظرة شاملة على أداء المنشأة لحظياً</div></div>' +
      '<div class="page-actions"><button class="btn btn-primary" data-go="new_invoice">🧾 فاتورة جديدة</button>' +
      '<button class="btn btn-cyan" data-go="pos">🛒 نقاط البيع</button>' +
      '<button class="btn btn-outline" data-go="new_purchase">🚚 فاتورة شراء</button></div></div>'));

    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('مبيعات اليوم', KX.money(salesToday), 'c-green', 'مبيعات الشهر: ' + KX.fmt(salesMonth)) +
      UI.stat('النقدية والبنوك', KX.money(cash), 'c-cyan', trs.length + ' خزينة/حساب') +
      UI.stat('مستحق على العملاء', KX.money(ar), 'c-amber', custs.length + ' عميل') +
      UI.stat('مستحق للموردين', KX.money(ap), 'c-red', supps.length + ' مورد') +
      UI.stat('قيمة المخزون', KX.money(stockVal), '', prods.length + ' صنف') +
      '</div>'));

    // monthly sales chart (last 6 months)
    const byMonth = {};
    okSales.forEach(function (d) {
      const m = KX.monthOf(d.date);
      byMonth[m] = KX.round2((byMonth[m] || 0) + d.totals.total);
    });
    const months = Object.keys(byMonth).sort().slice(-6);
    const grid = UI.el('<div class="grid-2"><div class="card"><div class="card-title">📈 المبيعات — آخر 6 أشهر</div>' +
      UI.chart.bar(months.length ? months : ['-'], [{ label: 'المبيعات', color: '#2563eb', data: months.map(function (m) { return byMonth[m]; }) }]) + '</div>' +
      '<div class="card"><div class="card-title">⚡ إجراءات سريعة</div><div class="app-tiles" id="quickTiles"></div></div></div>');
    root.appendChild(grid);

    const tiles = [
      ['new_invoice', '🧾', 'فاتورة مبيعات', '#2563eb'],
      ['pos', '🛒', 'نقاط البيع', '#06b6d4'],
      ['new_purchase', '🚚', 'فاتورة شراء', '#4f46e5'],
      ['customers', '👥', 'العملاء', '#0891b2'],
      ['products', '📦', 'الأصناف', '#0d9488'],
      ['vouchers', '🧾', 'سندات قبض/صرف', '#0ea5e9'],
      ['journal', '📒', 'دفتر اليومية', '#1e40af'],
      ['payroll', '💵', 'المرتبات', '#7c3aed'],
      ['reports', '📊', 'التقارير', '#d97706'],
      ['settings', '⚙️', 'الإعدادات', '#64748b']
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

    // alerts + latest activity
    const latest = sales.slice().sort(function (a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); }).slice(0, 6);
    root.appendChild(UI.el('<div class="grid-2">' +
      '<div class="card"><div class="card-title">🔔 تنبيهات ذكية</div>' +
      (lowStock.length
        ? lowStock.slice(0, 5).map(function (p) { return '<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px dashed var(--border);font-weight:700;font-size:.85rem;"><span>📦 ' + KX.esc(p.name) + '</span><span class="badge amber">وصل للحد الأدنى (' + KX.fmt(p.qtyAll) + ')</span></div>'; }).join('') +
          '<div style="margin-top:10px;"><button class="btn btn-outline btn-sm" data-go="stock_levels">عرض كل الأرصدة</button></div>'
        : '<div class="table-empty">✅ لا توجد تنبيهات — كل شيء تحت السيطرة</div>') +
      '</div>' +
      '<div class="card"><div class="card-title">🕐 آخر مستندات البيع</div>' +
      (latest.length ? latest.map(function (d) {
        return '<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px dashed var(--border);font-weight:700;font-size:.85rem;">' +
          '<span>' + KX.esc(d.no) + ' — ' + KX.esc(d.partnerName) + '</span><span><b>' + KX.money(d.totals.total) + '</b> <span class="form-hint">' + KX.dateAr(d.date) + '</span></span></div>';
      }).join('') : '<div class="table-empty">لا توجد مستندات بعد — ابدأ بأول فاتورة</div>') +
      '</div></div>'));

    // v10: AI insights card (works offline, guards by plan)
    if (KX.AI && KX.planAllows('ai_assistant')) {
      const aiCard = UI.el('<div class="card"><div class="card-title">🤖 رؤى الذكاء الاصطناعي — Korvexa AI <button class="btn btn-cyan btn-sm" data-go="ai_assistant">افتح المساعد الذكي</button></div><div id="aiIns"><div class="form-hint">⏳ جارٍ تحليل بيانات المنشأة…</div></div></div>');
      root.appendChild(aiCard);
      aiCard.querySelector('[data-go]').onclick = function () { App.navigate('ai_assistant'); };
      KX.AI.insights().then(function (ins) {
        const box = document.getElementById('aiIns');
        if (!box) return;
        box.innerHTML = ins.length ? ins.slice(0, 4).map(function (i) {
          return '<div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px dashed var(--border);"><span style="font-size:1.25rem;">' + i.icon + '</span><div><b style="font-size:.86rem;">' + i.title + '</b><div class="form-hint">' + i.text + '</div></div></div>';
        }).join('') : '<div class="table-empty">أضف فواتير وأصنافاً وسيتولد التحليل تلقائياً</div>';
      }).catch(function (e) { console.warn('[ai]', e); });
    }
  };

  document.addEventListener('DOMContentLoaded', function () { App.boot(); });
})();
