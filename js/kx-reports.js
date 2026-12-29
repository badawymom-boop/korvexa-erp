/* =========================================================
   Korvexa Cloud ERP v9 — kx-reports.js
   Reports hub: sales analytics, top products, stock valuation,
   receivables aging, cash flow, payroll summary.
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const PAGES = KX.pages;
  const UI = KX.UI;

  const REPORTS = [
    { id: 'sales_analysis', icon: '📈', title: 'تحليل المبيعات الشهري', desc: 'مبيعات كل شهر: الفاتورات والأرباح التقديرية', color: '#2563eb', perm: 'sales' },
    { id: 'top_products', icon: '🏅', title: 'أفضل المنتجات مبيعاً', desc: 'حسب الكمية وقيمة البيع', color: '#d97706', perm: 'sales' },
    { id: 'stock_valuation', icon: '📦', title: 'تقييم المخزون الحالي', desc: 'قيمة كل صنف بالتكلفة WAC', color: '#06b6d4', perm: 'inventory' },
    { id: 'aging', icon: '⏳', title: 'أعمار الذمم المدينة', desc: 'فواتير الآجل موزعة على فترات الاستحقاق', color: '#dc2626', perm: 'partners' },
    { id: 'cash_flow', icon: '💵', title: 'التدفقات النقدية الشهرية', desc: 'قبوضات وصرفوصات الخزائن لكل شهر', color: '#10b981', perm: 'accounting' },
    { id: 'payroll_report', icon: '🧾', title: 'كشف المرتبات', desc: 'ملخص مسيرات الرواتب المعتمدة', color: '#7c3aed', perm: 'hr' },
    { id: 'trial_balance', icon: '⚖️', title: 'ميزان المراجعة', desc: 'انتقل لشاشة الميزان الكاملة', color: '#1d4ed8', route: 'trial_balance', perm: 'accounting' },
    { id: 'income_statement', icon: '📊', title: 'قائمة الدخل', desc: 'الإيرادات والمصروفات وصافي الربح', color: '#0e7490', route: 'income_statement', perm: 'accounting' },
    { id: 'balance_sheet', icon: '🏦', title: 'الميزانية العمومية', desc: 'المركز المالي الكامل', color: '#4f46e5', route: 'balance_sheet', perm: 'accounting' }
  ];

  PAGES.reports = async function (root) {
    root.appendChild(UI.pageHeader('مركز التقارير الذكية', '📊', 'تقارير جاهزة بضغطة واحدة — مع تصدير CSV وطباعة رسمية'));
    const grid = UI.el('<div class="app-tiles" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr));"></div>');
    REPORTS.forEach(function (r) {
      if (!KX.can(r.route || r.id)) return;
      const tile = UI.el('<div class="app-tile" style="text-align:start;padding:14px;"><div style="display:flex;gap:10px;align-items:center;margin-bottom:8px;">' +
        '<div class="a-ico" style="background:' + r.color + ';width:38px;height:38px;font-size:1.1rem;">' + r.icon + '</div>' +
        '<div><div style="font-weight:800;font-size:.86rem;">' + KX.esc(r.title) + '</div></div></div>' +
        '<div class="form-hint">' + KX.esc(r.desc) + '</div></div>');
      tile.onclick = function () { KX.App.navigate(r.route || r.id); };
      grid.appendChild(tile);
    });
    root.appendChild(grid);
  };

  /* ---------- Individual reports ---------- */
  PAGES.sales_analysis = async function (root) {
    const s = await KX.DB.getSettings();
    const docs = (await KX.DB.all('salesDocs')).filter(function (d) { return (d.kind === 'invoice' || d.kind === 'pos') && d.status === 'معتمد'; });
    const byMonth = {};
    docs.forEach(function (d) {
      const m = KX.monthOf(d.date);
      byMonth[m] = byMonth[m] || { sales: 0, count: 0 };
      byMonth[m].sales += d.totals.total;
      byMonth[m].count++;
    });
    const months = Object.keys(byMonth).sort().slice(-12);
    root.appendChild(UI.pageHeader('تحليل المبيعات الشهري', '📈', 'آخر 12 شهر نشاط مبيعات'));
    root.appendChild(UI.el('<div class="card"><div class="card-title">قيمة المبيعات الشهرية</div>' +
      UI.chart.line(months.length ? months : ['-'], [{ label: 'المبيعات', color: '#2563eb', data: months.map(function (m) { return byMonth[m].sales; }) }],
        { colors: ['#2563eb'] }) + '</div>'));
    root.appendChild(UI.el('<div class="card">' + UI.table({
      columns: [
        { label: 'الشهر', key: 'm', fmt: function (v) { return '<b>' + v + '</b>'; } },
        { label: 'عدد الفواتير', key: 'count', fmt: function (v) { return KX.num(v); }, cls: 'num' },
        { label: 'قيمة المبيعات', key: 'sales', fmt: function (v) { return KX.money(v); }, cls: 'num' },
        { label: 'متوسط الفاتورة', fmt: function (v, r) { return KX.money(r.count ? v.sales / r.count : 0); }, cls: 'num' }
      ],
      rows: months.slice().reverse().map(function (m) { return { m: m, count: byMonth[m].count, sales: KX.round2(byMonth[m].sales) }; }),
      emptyMsg: 'لا توجد مبيعات بعد'
    }) + '<div id="saAct" style="margin-top:10px;"></div></div>'));

    document.getElementById('saAct').appendChild(UI.reportBar(function () {
      UI.csv('sales_analysis', ['الشهر', 'عدد الفواتير', 'المبيعات'], months.map(function (m) { return [m, byMonth[m].count, byMonth[m].sales]; }));
    }, null));
  };

  PAGES.top_products = async function (root) {
    const s = await KX.DB.getSettings();
    const docs = (await KX.DB.all('salesDocs')).filter(function (d) { return (d.kind === 'invoice' || d.kind === 'pos') && d.status === 'معتمد'; });
    const agg = {};
    docs.forEach(function (d) {
      d.lines.forEach(function (l) {
        agg[l.productId] = agg[l.productId] || { name: l.productName, qty: 0, value: 0 };
        agg[l.productId].qty += l.qty;
        agg[l.productId].value += l.total;
      });
    });
    const rows = Object.values(agg).sort(function (a, b) { return b.value - a.value; });
    root.appendChild(UI.pageHeader('أفضل المنتجات مبيعاً', '🏅', 'ترتيب الأصناف حسب قيمة المبيعات'));
    const top = rows.slice(0, 10);
    root.appendChild(UI.el('<div class="card"><div class="card-title">أعلى 10 أصناف</div>' +
      UI.chart.bar(top.map(function (r) { return r.name.length > 14 ? r.name.slice(0, 13) + '…' : r.name; }),
        [{ label: 'قيمة المبيعات', color: '#d97706', data: top.map(function (r) { return r.value; }) }]) + '</div>'));
    root.appendChild(UI.el('<div class="card">' + UI.table({
      columns: [
        { label: '#', fmt: function (v, r, i) { return String(i + 1); } },
        { label: 'الصنف', key: 'name' },
        { label: 'الكمية المباعة', key: 'qty', fmt: function (v) { return KX.fmt(v); }, cls: 'num' },
        { label: 'قيمة المبيعات', key: 'value', fmt: function (v) { return KX.money(v); }, cls: 'num' }
      ],
      rows: rows, emptyMsg: 'لا توجد مبيعات بعد'
    }) + '</div>'));
  };

  PAGES.stock_valuation = async function (root) {
    const s = await KX.DB.getSettings();
    const prods = await KX.DB.all('products');
    const rows = prods.map(function (p) {
      return { code: p.code, name: p.name, unit: p.unit, qty: p.qtyAll || 0, cost: p.cost || 0, value: KX.round2((p.qtyAll || 0) * (p.cost || 0)), price: p.price || 0 };
    }).sort(function (a, b) { return b.value - a.value; });
    const tot = KX.sum(rows.map(function (r) { return r.value; }));
    const retail = KX.sum(rows.map(function (r) { return KX.round2(r.qty * r.price); }));
    root.appendChild(UI.pageHeader('تقييم المخزون الحالي', '📦', 'قيمة المخزون بأسعار التكلفة WAC وبأسعار البيع'));
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('قيمة المخزون (تكلفة)', KX.money(tot), 'c-cyan') +
      UI.stat('القيمة البيعية المتوقعة', KX.money(retail), 'c-green') +
      UI.stat('الربح المتوقع من المخزون', KX.money(KX.round2(retail - tot)), 'c-amber') +
      '</div>'));
    const card = UI.el('<div class="card">' + UI.table({
      columns: [
        { label: 'الكود', key: 'code', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
        { label: 'الصنف', key: 'name' },
        { label: 'الرصيد', key: 'qty', fmt: function (v, r) { return KX.fmt(v) + ' ' + r.unit; }, cls: 'num' },
        { label: 'تكلفة الوحدة', key: 'cost', fmt: function (v) { return KX.money(v); }, cls: 'num' },
        { label: 'القيمة', key: 'value', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' }
      ],
      rows: rows, emptyMsg: 'لا توجد أصناف'
    }) + '<div id="svAct" style="margin-top:10px;"></div></div>');
    root.appendChild(card);
    document.getElementById('svAct').appendChild(UI.reportBar(function () {
      UI.csv('stock_valuation', ['الكود', 'الصنف', 'الرصيد', 'التكلفة', 'القيمة'], rows.map(function (r) { return [r.code, r.name, r.qty, r.cost, r.value]; }));
    }, function () {
      UI.printDoc('تقييم المخزون', '<table><thead><tr><th>الكود</th><th>الصنف</th><th>الرصيد</th><th>التكلفة</th><th>القيمة</th></tr></thead><tbody>' +
        rows.map(function (r) { return '<tr><td>' + KX.esc(r.code) + '</td><td>' + KX.esc(r.name) + '</td><td>' + KX.fmt(r.qty) + '</td><td>' + KX.fmt(r.cost) + '</td><td>' + KX.fmt(r.value) + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><td colspan="4">إجمالي قيمة المخزون</td><td>' + KX.fmt(tot) + '</td></tr></tfoot></table>', { settings: s });
    }));
  };

  PAGES.aging = async function (root) {
    const s = await KX.DB.getSettings();
    const docs = (await KX.DB.all('salesDocs')).filter(function (d) { return d.status === 'معتمد' && d.kind === 'invoice' && (d.totals.total - d.paid) > 0.01; });
    const today = new Date();
    const buckets = { '0-30 يوم': 0, '31-60 يوم': 0, '61-90 يوم': 0, 'أكثر من 90': 0 };
    const rows = docs.map(function (d) {
      const days = Math.floor((today - new Date(d.date)) / 86400000);
      const rem = KX.round2(d.totals.total - d.paid);
      let b = 'أكثر من 90';
      if (days <= 30) b = '0-30 يوم'; else if (days <= 60) b = '31-60 يوم'; else if (days <= 90) b = '61-90 يوم';
      buckets[b] = KX.round2(buckets[b] + rem);
      return { no: d.no, partner: d.partnerName, date: d.date, days: days, rem: rem, bucket: b };
    });
    root.appendChild(UI.pageHeader('أعمار الذمم المدينة', '⏳', 'فواتير الآجل غير المحصلة موزعة على فترات زمنية'));
    root.appendChild(UI.el('<div class="card"><div class="card-title">توزيع المديونية على الفترات</div>' +
      UI.chart.donut([
        { label: '0-30 يوم', value: buckets['0-30 يوم'], color: '#10b981' },
        { label: '31-60 يوم', value: buckets['31-60 يوم'], color: '#d97706' },
        { label: '61-90 يوم', value: buckets['61-90 يوم'], color: '#f59e0b' },
        { label: 'أكثر من 90', value: buckets['أكثر من 90'], color: '#dc2626' }
      ]) + '</div>'));
    root.appendChild(UI.el('<div class="card">' + UI.table({
      columns: [
        { label: 'الفاتورة', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
        { label: 'العميل', key: 'partner' },
        { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
        { label: 'عمرها (يوم)', key: 'days', fmt: function (v) { return KX.num(v); }, cls: 'num' },
        { label: 'المتبقي', key: 'rem', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
        { label: 'الفترة', key: 'bucket', fmt: function (v) { return UI.badge(v, v === '0-30 يوم' ? 'green' : v === 'أكثر من 90' ? 'red' : 'amber'); } }
      ],
      rows: rows.sort(function (a, b) { return b.days - a.days; }), emptyMsg: 'لا توجد فواتير آجلة متأخرة 🎉'
    }) + '</div>'));
  };

  PAGES.cash_flow = async function (root) {
    const s = await KX.DB.getSettings();
    const trs = await KX.DB.all('treasuries');
    const accCodes = {}; trs.forEach(function (t) { accCodes[t.accountCode] = t.name; });
    const entries = (await KX.DB.all('journal')).filter(function (e) { return !e.reversed; });
    const byMonth = {};
    entries.forEach(function (e) {
      e.lines.forEach(function (l) {
        if (!accCodes[l.code]) return;
        const m = KX.monthOf(e.date);
        byMonth[m] = byMonth[m] || { in: 0, out: 0 };
        byMonth[m].in += l.debit;
        byMonth[m].out += l.credit;
      });
    });
    const months = Object.keys(byMonth).sort().slice(-12);
    root.appendChild(UI.pageHeader('التدفقات النقدية الشهرية', '💵', 'حركة النقدية الداخلة والخارجة عبر كل الخزائن والبنوك'));
    root.appendChild(UI.el('<div class="card"><div class="card-title">الداخل مقابل الخارج</div>' +
      UI.chart.bar(months.length ? months : ['-'], [
        { label: 'مقبوضات (داخل)', color: '#10b981', data: months.map(function (m) { return byMonth[m].in; }) },
        { label: 'مدفوعات (خارج)', color: '#dc2626', data: months.map(function (m) { return byMonth[m].out; }) }
      ]) + '</div>'));
    root.appendChild(UI.el('<div class="card">' + UI.table({
      columns: [
        { label: 'الشهر', key: 'm', fmt: function (v) { return '<b>' + v + '</b>'; } },
        { label: 'المقبوضات', key: 'in', fmt: function (v) { return '<span class="text-green">' + KX.money(v) + '</span>'; }, cls: 'num' },
        { label: 'المدفوعات', key: 'out', fmt: function (v) { return '<span class="text-red">' + KX.money(v) + '</span>'; }, cls: 'num' },
        { label: 'الصافي', fmt: function (v, r) { const n = KX.round2(r.in - r.out); return '<b class="' + (n >= 0 ? 'text-green' : 'text-red') + '">' + KX.money(n) + '</b>'; }, cls: 'num' }
      ],
      rows: months.slice().reverse().map(function (m) { return { m: m, in: byMonth[m].in, out: byMonth[m].out }; }),
      emptyMsg: 'لا توجد حركات نقدية بعد'
    }) + '</div>'));
  };

  PAGES.payroll_report = async function (root) {
    const s = await KX.DB.getSettings();
    const runs = (await KX.DB.all('payrollRuns')).filter(function (r) { return r.status !== 'مسودة'; });
    root.appendChild(UI.pageHeader('كشف المرتبات المعتمدة', '🧾', 'ملخص مسيرات الرواتب: الإجمالي والاستقطاعات والصافي'));
    const totNet = KX.sum(runs.map(function (r) { return r.net; }));
    root.appendChild(UI.el('<div class="kpi-row">' + UI.stat('إجمالي الرواتب المصروفة/المستحقة', KX.money(totNet), 'c-amber', runs.length + ' مسير') + '</div>'));
    root.appendChild(UI.el('<div class="card">' + UI.table({
      columns: [
        { label: 'الفترة', key: 'period', fmt: function (v) { return '<b>' + KX.esc(v) + '</b>'; } },
        { label: 'الموظفون', key: 'lines', fmt: function (v) { return KX.num(v.length); }, cls: 'num' },
        { label: 'الإجمالي', key: 'gross', fmt: function (v) { return KX.money(v); }, cls: 'num' },
        { label: 'الاستقطاعات', key: 'deductions', fmt: function (v) { return KX.money(v); }, cls: 'num' },
        { label: 'الصافي', key: 'net', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
        { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, v === 'مدفوع' ? 'green' : 'amber'); } }
      ],
      rows: runs, emptyMsg: 'لا توجد مسيرات معتمدة'
    }) + '<div id="prAct" style="margin-top:10px;"></div></div>'));
    document.getElementById('prAct').appendChild(UI.reportBar(function () {
      UI.csv('payroll_report', ['الفترة', 'الموظفون', 'الإجمالي', 'الاستقطاعات', 'الصافي', 'الحالة'],
        runs.map(function (r) { return [r.period, r.lines.length, r.gross, r.deductions, r.net, r.status]; }));
    }, null));
  };
})();
