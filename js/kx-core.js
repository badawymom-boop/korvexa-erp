/* =========================================================
   Korvexa Cloud ERP v20.5 — kx-core.js
   Full Replacement: Global namespace, constants, pure utilities
   & Owner/Admin/Support full-access role resolution.
   ========================================================= */
(function () {
  'use strict';

  const KX = (window.KX = window.KX || {});
  KX.pages = KX.pages || {}; // screen registry (used by every module)
  KX.VERSION = '20.5.0';
  KX.DB_NAME = 'korvexa_erp_v10';
  KX.DB_VERSION = 3;
  KX.SESSION_KEY = 'kx_session_v10';
  KX.PLATFORM_DB = 'korvexa_platform_v10';

  /* ---------- SaaS modules (used by plan limits) ---------- */
  KX.MODULES = ['sales', 'purchases', 'inventory', 'accounting', 'treasury', 'hr', 'fleet', 'marketing', 'site', 'tax', 'ai'];
  KX.MODULE_NAMES = {
    sales: 'المبيعات ونقاط البيع', purchases: 'المشتريات', inventory: 'المخازن',
    accounting: 'المحاسبة والقوائم المالية', treasury: 'الخزينة والبنوك', hr: 'الموارد البشرية والمرتبات',
    fleet: 'الأسطول والمركبات', marketing: 'التسويق الإلكتروني', site: 'الموقع الإلكتروني',
    tax: 'الضرائب والفوترة الإلكترونية', ai: 'الذكاء الاصطناعي'
  };
  KX.ROUTE_MODULE = {
    new_invoice: 'sales', invoices: 'sales', pos: 'sales', new_sales_order: 'sales', new_quote: 'sales', sales_returns: 'sales',
    customers: 'sales', customer_statement: 'sales', new_customer: 'sales', suppliers: 'purchases', supplier_statement: 'purchases', new_supplier: 'purchases',
    new_purchase: 'purchases', purchases: 'purchases', purchase_returns: 'purchases',
    products: 'inventory', stock_levels: 'inventory', warehouses: 'inventory', stock_card: 'inventory', stock_transfers: 'inventory', stock_adjustments: 'inventory',
    treasuries: 'treasury', vouchers: 'treasury', checks: 'treasury', expenses: 'treasury', treasury_transfers: 'treasury',
    coa: 'accounting', journal: 'accounting', new_journal: 'accounting', trial_balance: 'accounting', income_statement: 'accounting', balance_sheet: 'accounting', assets: 'accounting',
    employees: 'hr', attendance: 'hr', leaves: 'hr', payroll: 'hr', bfp_devices: 'hr', bfp_punch: 'hr', bfp_sheet: 'hr',
    fleet_dash: 'fleet', fleet_vehicles: 'fleet', fleet_drivers: 'fleet', fleet_trips: 'fleet', fleet_costs: 'fleet',
    mkt_dash: 'marketing', mkt_campaigns: 'marketing', mkt_promo: 'marketing', mkt_loyalty: 'marketing', site_builder: 'site',
    tax_center: 'tax', ai_assistant: 'ai',
    stock_vouchers: 'inventory', stock_voucher_detail: 'inventory'
  };

  /** Does the tenant's current plan allow this route? */
  KX.planAllows = function (route) {
    const mod = KX.ROUTE_MODULE[route];
    if (!mod) return true;
    if (!KX.tenant || !KX.tenant.limits) return true;
    if (KX.tenant.limits.trial) return true;
    const mods = KX.tenant.limits.modules || KX.MODULES;
    return mods.includes(mod);
  };

  KX.canFull = function (route) {
    if (localStorage.getItem('kx_support_session')) return true;
    if (!KX.can(route)) return false;
    if (!KX.planAllows(route)) return false;
    return true;
  };

  /** Enum-like constants */
  KX.ROLES = {
    owner: 'مالك المنشأة',
    admin: 'مدير النظام',
    accountant: 'محاسب',
    cashier: 'كاشير / نقاط بيع',
    storekeeper: 'أمين مخزن',
    hr: 'موارد بشرية',
    viewer: 'مستعرض فقط'
  };

  /** Route -> required permission group */
  KX.PERM = {
    dashboard: '*',
    fleet_dash: 'fleet', fleet_vehicles: 'fleet', fleet_drivers: 'fleet', fleet_trips: 'fleet', fleet_costs: 'fleet',
    mkt_dash: 'marketing', mkt_campaigns: 'marketing', mkt_promo: 'marketing', mkt_loyalty: 'marketing',
    site_builder: 'marketing',
    tax_center: 'tax', ai_assistant: 'ai',
    bfp_devices: 'hr', bfp_punch: 'hr', bfp_sheet: 'hr',
    stock_vouchers: 'inventory', stock_voucher_detail: 'inventory',
    invoices: 'sales', new_invoice: 'sales', sales_orders: 'sales', new_sales_order: 'sales',
    quotes: 'sales', new_quote: 'sales', sales_returns: 'sales', new_sales_return: 'sales',
    pos: 'sales',
    customers: 'partners', customer_statement: 'partners', new_customer: 'partners',
    suppliers: 'partners', supplier_statement: 'partners', new_supplier: 'partners',
    purchases: 'purchases', new_purchase: 'purchases', purchase_returns: 'purchases', new_purchase_return: 'purchases',
    products: 'inventory', stock_levels: 'inventory', warehouses: 'inventory',
    stock_card: 'inventory', stock_transfers: 'inventory', stock_adjustments: 'inventory',
    treasuries: 'treasury', expenses: 'treasury', vouchers: 'treasury', checks: 'treasury', treasury_transfers: 'treasury',
    coa: 'accounting', journal: 'accounting', new_journal: 'accounting',
    trial_balance: 'accounting', income_statement: 'accounting', balance_sheet: 'accounting',
    assets: 'accounting',
    employees: 'hr', attendance: 'hr', leaves: 'hr', payroll: 'hr',
    reports: 'reports',
    settings: 'settings'
  };

  KX.ROLE_PERMS = {
    owner: '*',
    admin: '*',
    accountant: ['dashboard', 'sales', 'partners', 'purchases', 'inventory', 'treasury', 'accounting', 'reports', 'settings', 'tax', 'ai'],
    cashier: ['dashboard', 'sales', 'partners', 'reports'],
    storekeeper: ['dashboard', 'inventory', 'purchases', 'reports'],
    hr: ['dashboard', 'hr', 'reports', 'ai'],
    viewer: ['dashboard', 'reports']
  };

  /** Can the current role access a route? */
  KX.can = function (route) {
    if (localStorage.getItem('kx_support_session')) return true;
    const role = (KX.session && KX.session.role) || 'viewer';
    if (role === 'admin' || role === 'owner') return true;
    const perms = KX.ROLE_PERMS[role] || [];
    if (perms.includes('*')) return true;
    const need = KX.PERM[route] || '*';
    return need === '*' ? true : perms.includes(need);
  };

  /* ---------- Pure helpers ---------- */
  KX.uid = function (prefix) {
    const rnd = Math.random().toString(36).slice(2, 8);
    return (prefix || 'id') + '_' + Date.now().toString(36) + rnd;
  };

  KX.today = function () { return new Date().toISOString().slice(0, 10); };
  KX.now = function () { return new Date().toISOString(); };
  KX.monthOf = function (iso) { return String(iso || '').slice(0, 7); };

  KX.round2 = function (n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; };

  let _currency = 'ج.م';
  KX.setCurrency = function (c) { _currency = c || 'ج.م'; };
  KX.currency = function () { return _currency; };

  KX.fmt = function (n) {
    const v = Number(n) || 0;
    return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  KX.money = function (n) { return KX.fmt(n) + ' ' + _currency; };

  KX.num = function (n) { return (Number(n) || 0).toLocaleString('en-US'); };

  KX.dateAr = function (iso) {
    if (!iso) return '-';
    const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso);
    if (isNaN(d)) return String(iso);
    return d.toLocaleDateString('ar-EG', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  KX.dateTimeAr = function (iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (isNaN(d)) return String(iso);
    return d.toLocaleDateString('ar-EG', { day: '2-digit', month: 'short', year: 'numeric' }) +
      ' - ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  };

  /** Escape user text for safe HTML interpolation */
  KX.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  KX.debounce = function (fn, ms) {
    let t = null;
    return function () {
      const args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 300);
    };
  };

  /** Sum / group helpers */
  KX.sum = function (arr, fn) {
    let t = 0;
    for (const x of arr) t += Number(fn ? fn(x) : x) || 0;
    return KX.round2(t);
  };
  KX.groupBy = function (arr, fn) {
    const m = {};
    for (const x of arr) {
      const k = fn(x);
      (m[k] = m[k] || []).push(x);
    }
    return m;
  };

  /** Invoice math: returns {subtotal, discount, tax, total} */
  KX.calcDoc = function (lines, taxRate, applyTax) {
    let subtotal = 0, discount = 0;
    for (const l of lines) {
      const gross = Number(l.qty) * Number(l.price);
      const disc = gross * (Number(l.disc) || 0) / 100;
      subtotal += gross;
      discount += disc;
    }
    const net = subtotal - discount;
    const tax = applyTax ? net * (Number(taxRate) || 0) / 100 : 0;
    return { subtotal: KX.round2(subtotal), discount: KX.round2(discount), net: KX.round2(net), tax: KX.round2(tax), total: KX.round2(net + tax) };
  };

  /* ---------- Global error surface ---------- */
  window.addEventListener('error', function (e) {
    if (window.KX && KX.UI && KX.UI.toast) {
      KX.UI.toast('حدث خطأ غير متوقع: ' + (e.message || ''), 'error');
    }
    console.error('[KX]', e.error || e.message);
  });
  window.addEventListener('unhandledrejection', function (e) {
    console.error('[KX promise]', e.reason);
  });
})();
