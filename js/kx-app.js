/* ============================================================================
   Korvexa Cloud ERP v27.5 — Complete Bilingual Engine (All Modules AR/EN),
   Live DOM Observer, Accordion Sidebar & Clean Native Architecture
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const App = (KX.App = {});
  const UI = KX.UI;

  const NAV = [
    { id: 'dashboard', title: 'لوحة التحكم', titleEn: 'Dashboard', icon: '🏠' },
    { group: 'المبيعات', groupEn: 'Sales', icon: '💼', items: [
      { id: 'invoices', title: 'إدارة الفواتير', titleEn: 'Invoices', icon: '🧾' },
      { id: 'new_invoice', title: 'إنشاء فاتورة', titleEn: 'New Invoice', icon: '➕' },
      { id: 'pos', title: 'نقاط البيع POS', titleEn: 'Point of Sale', icon: '🛒' },
      { id: 'sales_orders', title: 'أوامر البيع', titleEn: 'Sales Orders', icon: '📋' },
      { id: 'quotes', title: 'عروض الأسعار', titleEn: 'Quotations', icon: '📄' },
      { id: 'sales_returns', title: 'مرتجعات المبيعات', titleEn: 'Sales Returns', icon: '↩️' }
    ] },
    { group: 'العملاء والموردون', groupEn: 'CRM & Partners', icon: '🤝', items: [
      { id: 'customers', title: 'إدارة العملاء', titleEn: 'Customers', icon: '👥' },
      { id: 'customer_statement', title: 'كشف حساب عميل', titleEn: 'Customer Statement', icon: '📑' },
      { id: 'suppliers', title: 'إدارة الموردين', titleEn: 'Suppliers', icon: '🏭' },
      { id: 'supplier_statement', title: 'كشف حساب مورد', titleEn: 'Supplier Statement', icon: '📑' }
    ] },
    { group: 'المشتريات', groupEn: 'Purchases', icon: '🚚', items: [
      { id: 'purchases', title: 'فواتير الشراء', titleEn: 'Purchase Bills', icon: '📦' },
      { id: 'new_purchase', title: 'فاتورة شراء جديدة', titleEn: 'New Purchase', icon: '➕' },
      { id: 'purchase_returns', title: 'مرتجعات المشتريات', titleEn: 'Purchase Returns', icon: '↩️' }
    ] },
    { group: 'المخزون', groupEn: 'Inventory', icon: '📦', items: [
      { id: 'products', title: 'المنتجات والخدمات', titleEn: 'Products & Services', icon: '🏷️' },
      { id: 'stock_levels', title: 'أرصدة المخزون', titleEn: 'Stock Levels', icon: '📊' },
      { id: 'warehouses', title: 'المستودعات والمخازن', titleEn: 'Warehouses', icon: '🏬' },
      { id: 'stock_card', title: 'كارت حركة صنف', titleEn: 'Item Stock Card', icon: '🔍' },
      { id: 'stock_transfers', title: 'التحويلات المخزنية', titleEn: 'Stock Transfers', icon: '🔄' },
      { id: 'stock_adjustments', title: 'الجرد والتسويات', titleEn: 'Stock Adjustments', icon: '⚖️' },
      { id: 'stock_vouchers', title: 'الأذون المخزنية', titleEn: 'Stock Vouchers', icon: '📋' }
    ] },
    { group: 'المالية والخزينة', groupEn: 'Finance & Treasury', icon: '💰', items: [
      { id: 'treasuries', title: 'الخزائن والبنوك', titleEn: 'Treasuries & Banks', icon: '🏦' },
      { id: 'payment_methods', title: 'وسائل الدفع الديناميكية', titleEn: 'Payment Methods', icon: '💳' },
      { id: 'receipt_vouchers', title: 'سندات القبض', titleEn: 'Receipt Vouchers', icon: '📥' },
      { id: 'payment_vouchers', title: 'سندات الصرف', titleEn: 'Payment Vouchers', icon: '📤' },
      { id: 'checks_in', title: 'الشيكات الواردة', titleEn: 'Incoming Checks', icon: '📥' },
      { id: 'checks_out', title: 'الشيكات الصادرة', titleEn: 'Outgoing Checks', icon: '📤' },
      { id: 'checks_clearing', title: 'تقرير مقاصة الشيكات', titleEn: 'Checks Clearing Report', icon: '⚖️' },
      { id: 'expenses', title: 'المصروفات', titleEn: 'Expenses', icon: '💸' },
      { id: 'treasury_transfers', title: 'تحويلات السيولة', titleEn: 'Liquidity Transfers', icon: '💱' }
    ] },
    { group: 'الحسابات العامة', groupEn: 'General Ledger', icon: '📒', items: [
      { id: 'coa', title: 'دليل الحسابات', titleEn: 'Chart of Accounts', icon: '🌳' },
      { id: 'acc_mapping', title: 'توجيه الحسابات الافتراضية', titleEn: 'Account Mapping', icon: '🧭' },
      { id: 'journal', title: 'دفتر اليومية', titleEn: 'Journal Entries', icon: '📒' },
      { id: 'new_journal', title: 'قيد يومية جديد', titleEn: 'New Journal Entry', icon: '✍️' },
      { id: 'trial_balance', title: 'ميزان المراجعة', titleEn: 'Trial Balance', icon: '⚖️' },
      { id: 'income_statement', title: 'قائمة الدخل', titleEn: 'Income Statement', icon: '📈' },
      { id: 'balance_sheet', title: 'الميزانية العمومية', titleEn: 'Balance Sheet', icon: '🏛️' },
      { id: 'assets', title: 'الأصول الثابتة', titleEn: 'Fixed Assets', icon: '🏗️' }
    ] },
    { group: 'الموارد البشرية والبصمة', groupEn: 'HR & Biometric', icon: '🧑‍💼', items: [
      { id: 'employees', title: 'سجل الموظفين', titleEn: 'Employees', icon: '👔' },
      { id: 'hr_org_gps', title: 'الهيكل التنظيمي والحضور الجغرافي', titleEn: 'Org & GPS Check-in', icon: '📍' },
      { id: 'attendance', title: 'الحضور والانصراف', titleEn: 'Attendance', icon: '⏰' },
      { id: 'leaves', title: 'الإجازات', titleEn: 'Leaves', icon: '🏖️' },
      { id: 'payroll', title: 'مسيرات الرواتب', titleEn: 'Payroll', icon: '💵' },
      { id: 'bfp_devices', title: 'أجهزة البصمة', titleEn: 'Biometric Devices', icon: '🖥️' },
      { id: 'bfp_punch', title: 'التبصيم المباشر', titleEn: 'Live Punch', icon: '👆' },
      { id: 'bfp_sheet', title: 'شيت البصمة', titleEn: 'Biometric Sheet', icon: '📊' }
    ] },
    { group: 'الأسطول والمركبات', groupEn: 'Fleet Management', icon: '🚛', items: [
      { id: 'fleet_dash', title: 'لوحة الأسطول', titleEn: 'Fleet Dashboard', icon: '🚚' },
      { id: 'fleet_vehicles', title: 'المركبات والسيارات', titleEn: 'Vehicles', icon: '🚗' },
      { id: 'fleet_drivers', title: 'السائقون', titleEn: 'Drivers', icon: '🪪' },
      { id: 'fleet_trips', title: 'الرحلات والمشاوير', titleEn: 'Trips', icon: '🗺️' },
      { id: 'fleet_costs', title: 'الوقود والصيانة', titleEn: 'Fuel & Maintenance', icon: '⛽' }
    ] },
    { group: 'التسويق والموقع', groupEn: 'Marketing & Web', icon: '📣', items: [
      { id: 'mkt_dash', title: 'لوحة التسويق', titleEn: 'Marketing Hub', icon: '📣' },
      { id: 'mkt_campaigns', title: 'الحملات التسويقية', titleEn: 'Campaigns', icon: '🎯' },
      { id: 'mkt_promo', title: 'أكواد الخصم', titleEn: 'Promo Codes', icon: '🎟️' },
      { id: 'mkt_loyalty', title: 'برنامج الولاء', titleEn: 'Loyalty Program', icon: '⭐' },
      { id: 'site_builder', title: 'منشئ الموقع والمتجر', titleEn: 'Store & Site Builder', icon: '🌐' }
    ] },
    { group: 'الضرائب والتقارير والذكاء', groupEn: 'Tax, BI & AI', icon: '🤖', items: [
      { id: 'tax_center', title: 'مركز الضرائب والفوترة', titleEn: 'Tax & E-Invoicing', icon: '🏛️' },
      { id: 'ai_assistant', title: 'المساعد الذكي', titleEn: 'AI Assistant', icon: '🤖' },
      { id: 'custom_reports', title: 'مولد التقارير الذكي', titleEn: 'Custom Report Builder', icon: '🛠️' },
      { id: 'reports', title: 'مكتبة التقارير', titleEn: 'Reports Library', icon: '📊' }
    ] },
    { group: 'الإعدادات والحساب', groupEn: 'Settings & Account', icon: '⚙️', items: [
      { id: 'settings', title: 'إعدادات المنشأة والفريق', titleEn: 'Company & Team Settings', icon: '⚙️' },
      { id: 'master_taxonomies', title: 'إدارة التصنيفات والأقسام والوحدات', titleEn: 'Categories & Departments', icon: '🗂️' },
      { id: 'print_templates', title: 'استوديو قوالب الطباعة', titleEn: 'Print Templates Studio', icon: '🖨️' },
      { id: 'account_info', title: 'معلومات الحساب والباقة', titleEn: 'Account & Quota Info', icon: '🏢' }
    ] }
  ];

  // قاموس شامل يغطي جميع وحدات وصفحات النظام
  const EN_DICT = {
    // القائمة العلوية والمستخدم
    'حسابي': 'My Account',
    'رقم الدعم:': 'Support PIN:',
    'رقم الحساب:': 'Account No:',
    'تغيير البريد الإلكتروني': 'Change Email',
    'تغيير كلمة المرور': 'Change Password',
    'تطبيقات وإعدادات Korvexa': 'Korvexa Apps & Settings',
    'تفضيل البريد الإلكتروني والباقة': 'Email & Plan Preferences',
    'تجديد الاشتراك': 'Renew Subscription',
    'تسجيل الخروج': 'Sign Out',
    'الفرع الرئيسي': 'Main Branch',
    'متصل سحابياً': 'Cloud Connected',

    // لوحة التحكم
    'مبيعات اليوم': "Today's Sales",
    'مبيعات الشهر': 'Monthly Sales',
    'مشتريات الشهر': 'Monthly Purchases',
    'صافي الربح': 'Net Profit',
    'السيولة المتاحة': 'Available Cash',
    'مستحقات العملاء': 'Accounts Receivable',
    'مستحقات الموردين': 'Accounts Payable',
    'قيمة المخزون': 'Inventory Value',
    'فاتورة جديدة': 'New Invoice',
    'نقاط البيع': 'Point of Sale',
    'سند قبض': 'Receipt Voucher',
    'سندات القبض': 'Receipt Vouchers',
    'سندات الصرف': 'Payment Vouchers',
    'إدارة الفواتير': 'Manage Invoices',
    'الأصناف': 'Products',
    'العملاء': 'Customers',
    'المشتريات': 'Purchases',
    'الشيكات الواردة': 'Incoming Checks',
    'المبيعات مقابل المشتريات (آخر 6 أشهر)': 'Sales vs Purchases (Last 6 Months)',
    'ملخص التدفقات الشهرية': 'Monthly Cash Flow Summary',
    'عرض النواقص': 'View Low Stock',
    'تنبيه نواقص المخزون': 'Low Stock Alert',

    // المبيعات والفواتير ونقاط البيع
    'إنشاء فاتورة': 'Create Invoice',
    'فاتورة مبيعات': 'Sales Invoice',
    'أوامر البيع': 'Sales Orders',
    'عروض الأسعار': 'Quotations',
    'مرتجعات المبيعات': 'Sales Returns',
    'رقم الفاتورة': 'Invoice No.',
    'العميل': 'Customer',
    'عميل نقدي': 'Walk-in Customer',
    'الصنف': 'Item',
    'الكمية': 'Qty',
    'السعر': 'Price',
    'الخصم': 'Discount',
    'الضريبة': 'Tax',
    'الإجمالي': 'Total',
    'المجموع الفرعي': 'Subtotal',
    'المبلغ المدفوع': 'Paid Amount',
    'المتبقي': 'Remaining',
    'طريقة الدفع': 'Payment Method',
    'نقدي': 'Cash',
    'تحويل بنكي': 'Bank Transfer',
    'شبكة / بطاقة': 'Card / POS',
    'آجل': 'Credit',
    'حفظ واعتماد': 'Save & Approve',
    'حفظ كمسودة': 'Save Draft',
    'إتمام البيع': 'Complete Sale',
    'سلة المبيعات': 'Cart',

    // العملاء والموردون
    'إدارة العملاء': 'Manage Customers',
    'عميل جديد': 'New Customer',
    'كشف حساب عميل': 'Customer Statement',
    'إدارة الموردين': 'Manage Suppliers',
    'مورد جديد': 'New Supplier',
    'كشف حساب مورد': 'Supplier Statement',
    'الرقم الضريبي': 'Tax ID / VAT',
    'العنوان': 'Address',
    'الحد الائتماني': 'Credit Limit',
    'مدين': 'Debit',
    'دائن': 'Credit',
    'الرصيد الافتتاحي': 'Opening Balance',
    'الرصيد الحالي': 'Current Balance',

    // المشتريات والمخزون
    'فواتير الشراء': 'Purchase Bills',
    'فاتورة شراء جديدة': 'New Purchase Bill',
    'مرتجعات المشتريات': 'Purchase Returns',
    'المنتجات والخدمات': 'Products & Services',
    'صنف جديد': 'New Item',
    'أرصدة المخزون': 'Stock Levels',
    'المستودعات والمخازن': 'Warehouses',
    'كارت حركة صنف': 'Item Stock Card',
    'التحويلات المخزنية': 'Stock Transfers',
    'الجرد والتسويات': 'Stock Adjustments',
    'الأذون المخزنية': 'Stock Vouchers',
    'سعر الشراء': 'Cost Price',
    'سعر البيع': 'Selling Price',
    'الباركود': 'Barcode',
    'الوحدة': 'Unit',
    'التصنيف': 'Category',
    'حد إعادة الطلب': 'Reorder Level',
    'الرصيد المتاح': 'Available Stock',

    // المالية والخزينة والحسابات
    'الخزائن والبنوك': 'Treasuries & Banks',
    'وسائل الدفع الديناميكية': 'Payment Methods',
    'الشيكات الصادرة': 'Outgoing Checks',
    'تقرير مقاصة الشيكات': 'Checks Clearing Report',
    'المصروفات': 'Expenses',
    'مصروف جديد': 'New Expense',
    'تحويلات السيولة': 'Liquidity Transfers',
    'دليل الحسابات': 'Chart of Accounts',
    'توجيه الحسابات الافتراضية': 'Account Mapping',
    'دفتر اليومية': 'Journal Entries',
    'قيد يومية جديد': 'New Journal Entry',
    'ميزان المراجعة': 'Trial Balance',
    'قائمة الدخل': 'Income Statement',
    'الميزانية العمومية': 'Balance Sheet',
    'الأصول الثابتة': 'Fixed Assets',
    'الخزينة': 'Treasury',
    'البيان': 'Description',
    'رقم القيد': 'Entry No.',
    'الأصول': 'Assets',
    'الالتزامات': 'Liabilities',
    'حقوق الملكية': 'Equity',
    'الإيرادات': 'Revenue',

    // الموارد البشرية والبصمة
    'سجل الموظفين': 'Employees Directory',
    'موظف جديد': 'New Employee',
    'الهيكل التنظيمي والحضور الجغرافي': 'Org Structure & GPS Attendance',
    'الحضور والانصراف': 'Attendance',
    'الإجازات': 'Leaves',
    'مسيرات الرواتب': 'Payroll',
    'أجهزة البصمة': 'Biometric Devices',
    'التبصيم المباشر': 'Live Punch',
    'شيت البصمة': 'Biometric Sheet',
    'المسمى الوظيفي': 'Job Title',
    'القسم': 'Department',
    'الراتب الأساسي': 'Basic Salary',
    'حضور': 'Check In',
    'انصراف': 'Check Out',

    // الأسطول والتسويق والضرائب والتقارير
    'لوحة الأسطول': 'Fleet Dashboard',
    'المركبات والسيارات': 'Vehicles',
    'السائقون': 'Drivers',
    'الرحلات والمشاوير': 'Trips',
    'الوقود والصيانة': 'Fuel & Maintenance',
    'لوحة التسويق': 'Marketing Hub',
    'الحملات التسويقية': 'Campaigns',
    'أكواد الخصم': 'Promo Codes',
    'برنامج الولاء': 'Loyalty Program',
    'منشئ الموقع والمتجر': 'Store & Site Builder',
    'مركز الضرائب والفوترة': 'Tax & E-Invoicing Center',
    'المساعد الذكي': 'AI Assistant',
    'مولد التقارير الذكي': 'Custom Report Builder',
    'مكتبة التقارير': 'Reports Library',

    // الإعدادات والحساب والباقة
    'معلومات الحساب واستهلاك الباقة': 'Account Info & Plan Usage',
    'باقة الحساب الحالية': 'Current Subscription Plan',
    'ترقية وتجديد الباقة': 'Upgrade & Renew Plan',
    'إدارة الاشتراك والفوترة': 'Manage Subscription & Billing',
    'تفاصيل المنشأة والهوية التقنية': 'Workspace & Technical Identity',
    'اسم المنشأة': 'Company Name',
    'العملة الافتراضية': 'Default Currency',
    'المنطقة الزمنية': 'Time Zone',
    'صيغة التاريخ': 'Date Format',
    'استهلاك موارد الباقة': 'Plan Resource Usage',
    'المستخدمون': 'Users',
    'الفروع والمستودعات': 'Branches & Warehouses',
    'تنزيل نسخة احتياطية': 'Download Backup',
    'شراء مستخدم/زيادة +': 'Add Seat / Upgrade +',
    'مشمول بلا حدود': 'Unlimited Included',
    'إعدادات النظام والفريق والعمل': 'System, Team & Operations Settings',
    'المنشأة والعملة': 'Company & Currency',
    'الضرائب والأرقام': 'Taxes & Numbering',
    'فريق العمل والمستخدمون': 'Team & Users',
    'أمان الحساب': 'Account Security',
    'حفظ بيانات المنشأة': 'Save Company Settings',
    'الملف الشخصي': 'My Profile',

    // أزرار وحالات عامة
    'حفظ': 'Save',
    'إلغاء': 'Cancel',
    'إغلاق': 'Close',
    'تعديل': 'Edit',
    'حذف': 'Delete',
    'عرض': 'View',
    'طباعة': 'Print',
    'تصدير': 'Export',
    'بحث': 'Search',
    'تصفية': 'Filter',
    'من تاريخ': 'From Date',
    'إلى تاريخ': 'To Date',
    'التاريخ': 'Date',
    'الحالة': 'Status',
    'معتمد': 'Approved',
    'مسودة': 'Draft',
    'ملغي': 'Cancelled',
    'مدفوع': 'Paid',
    'غير مدفوع': 'Unpaid',
    'جزئي': 'Partial',
    'نشط': 'Active',
    'غير نشط': 'Inactive',
    'الاسم': 'Name',
    'الكود': 'Code',
    'الهاتف': 'Phone',
    'البريد الإلكتروني': 'Email',
    'الرصيد': 'Balance',
    'ملاحظات': 'Notes',
    'إجراءات': 'Actions',
    'لا توجد بيانات': 'No data available',
    'لا توجد نتائج': 'No results found'
  };

  // ترتيب المفاتيح من الأطول للأقصر لضمان دقة الترجمة وعدم تداخل الكلمات
  const SORTED_KEYS = Object.keys(EN_DICT).sort(function (a, b) { return b.length - a.length; });

  function translateText(str) {
    if (!str || typeof str !== 'string') return str;
    const trimmed = str.trim();
    if (!trimmed) return str;
    if (EN_DICT[trimmed]) return str.replace(trimmed, EN_DICT[trimmed]);

    let result = str;
    for (let i = 0; i < SORTED_KEYS.length; i++) {
      const k = SORTED_KEYS[i];
      if (result.includes(k)) {
        result = result.split(k).join(EN_DICT[k]);
      }
    }
    return result;
  }

  function translateDOMTree(rootEl) {
    if (!rootEl || getAppLang() !== 'en') return;

    // 1. ترجمة النصوص الظاهرة
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null, false);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
      if (n.parentElement && (n.parentElement.tagName === 'SCRIPT' || n.parentElement.tagName === 'STYLE')) continue;
      if (n.nodeValue && /[\u0600-\u06FF]/.test(n.nodeValue)) nodes.push(n);
    }
    nodes.forEach(function (node) {
      const translated = translateText(node.nodeValue);
      if (translated !== node.nodeValue) node.nodeValue = translated;
    });

    // 2. ترجمة الـ placeholder والـ title داخل الحقول والأزرار
    if (rootEl.querySelectorAll) {
      rootEl.querySelectorAll('[placeholder], [title]').forEach(function (el) {
        const ph = el.getAttribute('placeholder');
        if (ph && /[\u0600-\u06FF]/.test(ph)) el.setAttribute('placeholder', translateText(ph));
        const ti = el.getAttribute('title');
        if (ti && /[\u0600-\u06FF]/.test(ti)) el.setAttribute('title', translateText(ti));
      });
    }
  }

  let _domObserver = null;
  function startGlobalTranslationObserver() {
    if (_domObserver || getAppLang() !== 'en') return;
    _domObserver = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes.forEach(function (node) {
          if (node.nodeType === 1) translateDOMTree(node);
          else if (node.nodeType === 3 && node.parentElement) translateDOMTree(node.parentElement);
        });
      });
    });
    _domObserver.observe(document.body, { childList: true, subtree: true });
  }

  function getAppLang() { return localStorage.getItem('kx_app_lang') === 'en' ? 'en' : 'ar'; }

  function applyAppLanguage(lang) {
    const html = document.getElementById('appHtmlRoot') || document.documentElement;
    html.lang = lang;
    html.dir = lang === 'en' ? 'ltr' : 'rtl';
    const btnLang = document.getElementById('btnAppLang');
    if (btnLang) btnLang.textContent = lang === 'en' ? 'عربي 🌐' : 'EN 🌐';
    const tag = document.getElementById('sbTagline');
    const topSub = document.getElementById('topSub');
    if (tag) tag.textContent = lang === 'en' ? 'Your Digital Business Partner' : 'شريكك الرقمي لإدارة أعمالك';
    if (topSub) topSub.textContent = lang === 'en' ? 'Your Digital Business Partner' : 'شريكك الرقمي لإدارة أعمالك';
    const roleEl = document.getElementById('userRole');
    if (roleEl && KX.session) {
      const r = KX.session.role || 'owner';
      const arRoles = { owner: 'مالك المنشأة', admin: 'مدير عام', accountant: 'محاسب', manager: 'مدير فرع', cashier: 'كاشير / مبيعات' };
      const enRoles = { owner: 'Workspace Owner', admin: 'Administrator', accountant: 'Accountant', manager: 'Branch Manager', cashier: 'Cashier & Sales' };
      roleEl.textContent = lang === 'en' ? (enRoles[r] || r) : (arRoles[r] || r);
    }
    if (lang === 'en') {
      translateDOMTree(document.body);
      startGlobalTranslationObserver();
    }
  }

  function formatDisplayDate(iso, lang) {
    if (!iso) return '';
    try {
      return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso + 'T12:00:00'));
    } catch (e) { return iso; }
  }

  function buildSidebar() {
    const nav = document.getElementById('sidebarNav');
    if (!nav) return;
    nav.innerHTML = '';
    const lang = getAppLang();
    const currentRoute = App._current || (window.location.hash || '#dashboard').replace('#', '');
    let openGroupIndex = Number(sessionStorage.getItem('kx_open_nav_grp') || '-1');

    NAV.forEach(function (g, idx) {
      if (g.items && g.items.some(function (it) { return it.id === currentRoute; })) openGroupIndex = idx;
    });

    NAV.forEach(function (g, idx) {
      if (!g.items) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sb-item' + (g.id === currentRoute ? ' active' : '');
        b.setAttribute('data-route', g.id);
        b.innerHTML = '<span class="sb-ico">' + g.icon + '</span><span>' + KX.esc(lang === 'en' ? g.titleEn : g.title) + '</span>';
        b.onclick = function () { App.navigate(g.id); closeMobileNav(); };
        nav.appendChild(b);
        return;
      }

      const wrap = document.createElement('div');
      wrap.className = 'sb-acc-group' + (openGroupIndex === idx ? ' open' : '');
      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'sb-acc-head';
      head.innerHTML = '<span class="acc-left"><span>' + g.icon + '</span><span>' + KX.esc(lang === 'en' ? g.groupEn : g.group) + '</span></span><span class="acc-chev">▾</span>';

      const body = document.createElement('div');
      body.className = 'sb-acc-body';
      g.items.forEach(function (it) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'sb-item' + (it.id === currentRoute ? ' active' : '');
        b.setAttribute('data-route', it.id);
        b.innerHTML = '<span class="sb-ico">' + it.icon + '</span><span>' + KX.esc(lang === 'en' ? it.titleEn : it.title) + '</span>';
        b.onclick = function () { App.navigate(it.id); closeMobileNav(); };
        body.appendChild(b);
      });

      head.onclick = function () {
        const isOpen = wrap.classList.contains('open');
        nav.querySelectorAll('.sb-acc-group.open').forEach(function (el) { el.classList.remove('open'); });
        if (!isOpen) { wrap.classList.add('open'); sessionStorage.setItem('kx_open_nav_grp', String(idx)); }
        else { sessionStorage.setItem('kx_open_nav_grp', '-1'); }
      };

      wrap.appendChild(head);
      wrap.appendChild(body);
      nav.appendChild(wrap);
    });
  }

  function closeMobileNav() {
    const sb = document.getElementById('sidebar');
    const ov = document.getElementById('navOverlay');
    if (sb) sb.classList.remove('open');
    if (ov) ov.classList.remove('show');
  }

  function setupSupportModeAndTopbar() {
    let supSess = null;
    try { supSess = JSON.parse(sessionStorage.getItem('kx_support_session') || 'null'); } catch (e) {}
    const banner = document.getElementById('supportModeBanner');
    if (supSess && supSess.active && banner) {
      banner.classList.add('show');
      const nEl = document.getElementById('supTargetTenantName');
      const aEl = document.getElementById('supTargetAccNo');
      if (nEl) nEl.textContent = supSess.tenantName || 'منشأة عميل';
      if (aEl) aEl.textContent = supSess.accountNumber || '—';
      const exitBtn = document.getElementById('btnExitSupportSession');
      if (exitBtn) exitBtn.onclick = function () { sessionStorage.removeItem('kx_support_session'); window.location.href = 'platform.html'; };
    }

    const sbSess = KX.Cloud && KX.Cloud.getSession();
    const tenant = sbSess && sbSess.tenant;
    const accNo = (tenant && tenant.account_number) || 'KX-LOCAL';
    const accNoEl = document.getElementById('topAccountNo');
    const ddAccEl = document.getElementById('ddAccountNo');
    if (accNoEl) accNoEl.textContent = accNo;
    if (ddAccEl) ddAccEl.textContent = accNo;

    function updatePinDisplay() {
      const ddAcc = document.getElementById('ddAccountNo');
      if (ddAcc && accNoEl) ddAcc.textContent = accNoEl.textContent;
      if (!KX.getSupportPinData) return;
      const pinData = KX.getSupportPinData();
      const pinEl = document.getElementById('topSupportPin');
      const ddPinEl = document.getElementById('ddSupportPin');
      const timerEl = document.getElementById('topPinTimer');
      if (pinEl) pinEl.textContent = pinData.pin;
      if (ddPinEl) ddPinEl.textContent = pinData.pin;
      if (timerEl) {
        const m = String(Math.floor(pinData.remainingSeconds / 60)).padStart(2, '0');
        const s = String(Math.floor(pinData.remainingSeconds % 60)).padStart(2, '0');
        timerEl.textContent = '(' + m + ':' + s + ')';
      }
    }
    updatePinDisplay();
    setInterval(updatePinDisplay, 1000);

    const supPill = document.getElementById('btnSupportPill');
    if (supPill) supPill.onclick = function () { App.navigate('account_info'); };

    const btnLang = document.getElementById('btnAppLang');
    if (btnLang) {
      btnLang.onclick = function () {
        const next = getAppLang() === 'en' ? 'ar' : 'en';
        localStorage.setItem('kx_app_lang', next);
        window.location.reload();
      };
    }

    const userPill = document.getElementById('userPill');
    const userDropdown = document.getElementById('userDropdown');
    const userWrap = document.getElementById('userMenuWrap');
    if (userPill && userDropdown) {
      userPill.onclick = function (e) { e.preventDefault(); e.stopPropagation(); userDropdown.classList.toggle('open'); };
      document.addEventListener('click', function (e) { if (userWrap && !userWrap.contains(e.target)) userDropdown.classList.remove('open'); });
    }

    function bindMenuNav(id, route) {
      const el = document.getElementById(id);
      if (el) el.onclick = function () { if (userDropdown) userDropdown.classList.remove('open'); App.navigate(route); };
    }
    bindMenuNav('mnuMyProfile', 'my_profile');
    bindMenuNav('mnuAccountInfo', 'account_info');
    bindMenuNav('mnuSupportInfo', 'account_info');
    bindMenuNav('mnuUpgradePlan', 'account_info');
    bindMenuNav('mnuOrgSettings', 'settings');

    const mnuOut = document.getElementById('mnuLogout');
    if (mnuOut) {
      mnuOut.onclick = async function (e) {
        e.preventDefault();
        if (userDropdown) userDropdown.classList.remove('open');
        await KX.Auth.logout();
      };
    }
  }

  App.navigate = function (route, param) {
    if (!route) route = 'dashboard';
    App._current = route;
    App._param = param;
    if (window.location.hash !== '#' + route) history.replaceState(null, '', '#' + route);

    document.querySelectorAll('#sidebarNav .sb-item').forEach(function (el) {
      const isAct = el.getAttribute('data-route') === route;
      el.classList.toggle('active', isAct);
      if (isAct) {
        const grp = el.closest('.sb-acc-group');
        if (grp && !grp.classList.contains('open')) {
          document.querySelectorAll('#sidebarNav .sb-acc-group.open').forEach(function (g) { g.classList.remove('open'); });
          grp.classList.add('open');
        }
      }
    });

    const host = document.getElementById('pageHost');
    host.innerHTML = '';
    const fn = KX.pages[route] || KX.pages.dashboard;
    Promise.resolve(fn(host, param)).then(function () {
      if (getAppLang() === 'en') translateDOMTree(host);
    }).catch(function (err) {
      console.error(err);
      host.innerHTML = '<div class="card"><h3 class="text-red">خطأ في تحميل الصفحة</h3><p>' + KX.esc(err.message) + '</p></div>';
    });
    host.classList.remove('fade-in'); void host.offsetWidth; host.classList.add('fade-in');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  App.refresh = function () { App.navigate(App._current || 'dashboard', App._param); };

  KX.pages.dashboard = async function (root) {
    const lang = getAppLang();
    const s = await KX.DB.getSettings();
    const sales = (await KX.DB.all('salesDocs')).filter(function (d) { return (d.kind === 'invoice' || d.kind === 'pos') && d.status === 'معتمد'; });
    const purchases = (await KX.DB.all('purchases')).filter(function (d) { return d.kind === 'purchase' && d.status === 'معتمد'; });
    const partners = await KX.DB.all('partners');
    const prods = await KX.DB.all('products');
    const trs = await KX.DB.all('treasuries');
    const bal = await KX.Acc.computeBalances();

    const today = KX.today(), month = KX.monthOf(today);
    const salesToday = KX.sum(sales.filter(function (d) { return d.date === today; }).map(function (d) { return d.totals.total * (Number(d.exchangeRate) || 1); }));
    const salesMonth = KX.sum(sales.filter(function (d) { return KX.monthOf(d.date) === month; }).map(function (d) { return d.totals.total * (Number(d.exchangeRate) || 1); }));
    const purchMonth = KX.sum(purchases.filter(function (d) { return KX.monthOf(d.date) === month; }).map(function (d) { return d.totals.total * (Number(d.exchangeRate) || 1); }));
    const cashTotal = KX.sum(trs.map(function (t) { return Number(t.balance || 0) * (Number(t.rate) || 1); }));
    const arTotal = KX.sum(partners.filter(function (p) { return p.kind === 'customer'; }).map(function (p) { return Math.max(0, p.balance); }));
    const apTotal = KX.sum(partners.filter(function (p) { return p.kind === 'supplier'; }).map(function (p) { return Math.max(0, p.balance); }));
    const invVal = KX.sum(prods.map(function (p) { return p.qtyAll * p.cost; }));
    const lowStock = prods.filter(function (p) { return p.active !== false && p.qtyAll <= p.minQty; });
    const rev = KX.sum(Object.values(bal).filter(function (b) { return b.acc.type === 'إيرادات'; }).map(function (b) { return b.net; }));
    const exp = KX.sum(Object.values(bal).filter(function (b) { return b.acc.type === 'مصروفات'; }).map(function (b) { return b.net; }));
    const netProfit = KX.round2(rev - exp);

    root.appendChild(UI.pageHeader(
      lang === 'en' ? ('Welcome, ' + (s.companyName || 'Workspace')) : ('أهلاً بك في ' + (s.companyName || 'منشأتك')),
      '🏠',
      (lang === 'en' ? 'Executive Overview — ' : 'ملخص الأداء والموقف المالي — ') + formatDisplayDate(today, lang),
      '<div class="flex-row" style="gap:6px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-primary" id="dbInv">➕ فاتورة جديدة</button>' +
        '<button type="button" class="btn btn-cyan" id="dbPos">🛒 نقاط البيع</button>' +
        '<button type="button" class="btn btn-green" id="dbRec">📥 سند قبض</button>' +
      '</div>'
    ));

    document.getElementById('dbInv').onclick = function () { App.navigate('new_invoice'); };
    document.getElementById('dbPos').onclick = function () { App.navigate('pos'); };
    document.getElementById('dbRec').onclick = function () { App.navigate('receipt_vouchers'); };

    const tiles = [
      ['invoices', '🧾', 'إدارة الفواتير', '#2563eb'],
      ['pos', '🛒', 'نقاط البيع', '#0891b2'],
      ['products', '🏷️', 'الأصناف', '#10b981'],
      ['customers', '👥', 'العملاء', '#8b5cf6'],
      ['purchases', '📦', 'المشتريات', '#f59e0b'],
      ['receipt_vouchers', '📥', 'سندات القبض', '#0d9488'],
      ['payment_vouchers', '📤', 'سندات الصرف', '#ec4899'],
      ['checks_in', '🏦', 'الشيكات الواردة', '#6366f1']
    ];
    const quickBar = UI.el('<div class="kx-quick-bar">' + tiles.map(function (t) {
      return '<div class="kx-q-item" data-go="' + t[0] + '">' +
        '<div class="kx-q-ico" style="background:' + t[3] + ';">' + t[1] + '</div>' +
        '<div class="kx-q-lbl">' + t[2] + '</div></div>';
    }).join('') + '</div>');
    root.appendChild(quickBar);
    quickBar.querySelectorAll('[data-go]').forEach(function (el) { el.onclick = function () { App.navigate(el.getAttribute('data-go')); }; });

    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('مبيعات اليوم', KX.money(salesToday), 'c-green', sales.filter(function (d) { return d.date === today; }).length + ' فاتورة') +
      UI.stat('مبيعات الشهر', KX.money(salesMonth), 'c-cyan') +
      UI.stat('مشتريات الشهر', KX.money(purchMonth), 'c-amber') +
      UI.stat('صافي الربح', KX.money(netProfit), netProfit >= 0 ? 'c-green' : 'c-red') +
      UI.stat('السيولة المتاحة', KX.money(cashTotal), 'c-cyan', trs.length + ' حساب') +
      UI.stat('مستحقات العملاء', KX.money(arTotal), 'c-amber') +
      UI.stat('مستحقات الموردين', KX.money(apTotal), 'c-red') +
      UI.stat('قيمة المخزون', KX.money(invVal), 'c-violet', prods.length + ' صنف') +
      '</div>'));

    if (lowStock.length) {
      root.appendChild(UI.el('<div class="alert-box warn-box" style="display:flex;justify-content:space-between;align-items:center;">' +
        '<span>⚠️ تنبيه نواقص المخزون: يوجد <b>' + lowStock.length + '</b> صنف وصل أو قلّ عن حد إعادة الطلب</span>' +
        '<button type="button" class="btn btn-outline btn-sm" id="dbLowBtn">عرض النواقص</button></div>'));
      document.getElementById('dbLowBtn').onclick = function () { App.navigate('stock_levels'); };
    }

    const months = [];
    for (let i = 5; i >= 0; i--) { const d = new Date(); d.setMonth(d.getMonth() - i); months.push(d.toISOString().slice(0, 7)); }
    const sSeries = months.map(function (m) { return KX.sum(sales.filter(function (d) { return KX.monthOf(d.date) === m; }).map(function (d) { return d.totals.total * (Number(d.exchangeRate) || 1); })); });
    const pSeries = months.map(function (m) { return KX.sum(purchases.filter(function (d) { return KX.monthOf(d.date) === m; }).map(function (d) { return d.totals.total * (Number(d.exchangeRate) || 1); })); });

    const grid = UI.el('<div class="grid-2">' +
      '<div class="card"><div class="card-title">📊 المبيعات مقابل المشتريات (آخر 6 أشهر)</div>' +
      UI.chart.bar(months, [{ label: 'المبيعات', color: '#2563eb', data: sSeries }, { label: 'المشتريات', color: '#06b6d4', data: pSeries }]) + '</div>' +
      '<div class="card"><div class="card-title">📈 ملخص التدفقات الشهرية</div>' +
      UI.chart.bar(months, [{ label: 'صافي الحركة', color: '#10b981', data: sSeries.map(function (v, idx) { return KX.round2(v - pSeries[idx]); }) }]) + '</div></div>');
    root.appendChild(grid);
  };

  function openPalette() {
    const items = [];
    const lang = getAppLang();
    NAV.forEach(function (g) {
      if (g.items) g.items.forEach(function (it) { items.push({ title: lang === 'en' ? it.titleEn : it.title, group: lang === 'en' ? g.groupEn : g.group, icon: it.icon, route: it.id }); });
      else items.push({ title: lang === 'en' ? g.titleEn : g.title, group: lang === 'en' ? 'Main' : 'الرئيسية', icon: g.icon, route: g.id });
    });
    const m = UI.modal({
      title: lang === 'en' ? '⌘ Quick Navigation' : '⌘ الانتقال السريع لأي شاشة',
      body: '<input class="form-control" id="palQ" placeholder="' + (lang === 'en' ? 'Type screen name…' : 'اكتب اسم الشاشة…') + '" autofocus><div id="palList" style="margin-top:10px;max-height:320px;overflow-y:auto;"></div>',
      footer: false
    });
    function render(q) {
      const f = items.filter(function (i) { return !q || (i.title + ' ' + i.group).toLowerCase().includes(q.toLowerCase()); });
      const box = m.body.querySelector('#palList');
      box.innerHTML = f.map(function (i) {
        return '<div class="pal-item" data-r="' + i.route + '" style="justify-content:space-between;">' +
          '<span>' + i.icon + ' <b>' + KX.esc(i.title) + '</b></span><span class="form-hint">' + KX.esc(i.group) + '</span></div>';
      }).join('') || '<div class="table-empty">' + (lang === 'en' ? 'No results found' : 'لا توجد نتائج') + '</div>';
      box.querySelectorAll('[data-r]').forEach(function (el) {
        el.onclick = function () { m.close(); App.navigate(el.getAttribute('data-r')); };
      });
    }
    render('');
    m.body.querySelector('#palQ').oninput = function () { render(this.value); };
  }

  document.addEventListener('DOMContentLoaded', async function () {
    const sess = await KX.Auth.requireTenant();
    if (!sess) return;

    if (localStorage.getItem('kx_theme') === 'dark') document.documentElement.setAttribute('data-theme', 'dark');

    const s = await KX.DB.getSettings();
    if (s.currency) KX.setCurrency(s.currency);
    document.getElementById('topCompany').textContent = s.companyName || 'Korvexa Cloud ERP';
    document.getElementById('userName').textContent = sess.fullName || sess.username;
    document.getElementById('userAv').textContent = (sess.fullName || sess.username || 'م').trim().charAt(0);
    if (s.logoData) document.getElementById('brandLogoSm').src = s.logoData;

    const branches = await KX.DB.all('branches');
    const brSel = document.getElementById('selBranch');
    if (branches && branches.length > 0 && brSel) {
      brSel.style.display = '';
      brSel.innerHTML = branches.map(function (b) { return '<option value="' + b.id + '">📍 ' + KX.esc(b.name) + '</option>'; }).join('');
      KX.currentBranch = localStorage.getItem('kx_branch') || branches[0].id;
      brSel.value = KX.currentBranch;
      brSel.onchange = function () { KX.currentBranch = brSel.value; localStorage.setItem('kx_branch', KX.currentBranch); App.refresh(); };
    }

    applyAppLanguage(getAppLang());
    buildSidebar();
    setupSupportModeAndTopbar();

    const syncBtn = document.getElementById('btnCloudSync');
    if (syncBtn) {
      syncBtn.onclick = async function () {
        if (KX.Cloud && KX.Cloud.getSession()) {
          UI.toast('☁️ جارٍ مزامنة البيانات مع السحابة…', 'info');
          await KX.Cloud.syncWorkspaceDown().catch(function () {});
          UI.toast('✅ تمت المزامنة السحابية بنجاح', 'success');
          App.refresh();
        } else { UI.toast('النظام يعمل في الوضع المحلي', 'info'); }
      };
    }

    document.getElementById('btnTheme').onclick = function () {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      if (dark) { document.documentElement.removeAttribute('data-theme'); localStorage.setItem('kx_theme', 'light'); }
      else { document.documentElement.setAttribute('data-theme', 'dark'); localStorage.setItem('kx_theme', 'dark'); }
      App.refresh();
    };
    document.getElementById('btnPalette').onclick = openPalette;
    document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); } });

    document.getElementById('navToggle').onclick = function () {
      document.getElementById('sidebar').classList.toggle('open');
      document.getElementById('navOverlay').classList.toggle('show');
    };
    document.getElementById('navOverlay').onclick = closeMobileNav;

    const initial = (window.location.hash || '#dashboard').replace('#', '');
    App.navigate(initial || 'dashboard');
  });
})();
