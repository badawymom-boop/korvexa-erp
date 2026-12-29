/* =========================================================
   Korvexa Cloud ERP v11.1 — kx-detail.js
   طبقة التفاصيل الكاملة (Drill-down):
   - الأذون المخزنية التلقائية: كل حركة مخزون تولّد إذناً
     مرقماً مرتبطاً بمستنده وقيده المحاسبي.
   - صفحة تفاصيل لكل مسمى: مستند، قيد، سند، مصروف، عميل/مورد،
     صنف، موظف — عرض + حركات + طباعة + تصدير + إلغاء آمن.
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const UI = KX.UI;
  const PAGES = KX.pages;
  const D = (KX.Detail = {});

  /* ============================================================
     أدوات مشتركة
     ============================================================ */
  function backBtn(route, label) {
    return '<button class="btn btn-outline btn-sm" data-back="' + route + '">↩ ' + KX.esc(label || 'رجوع') + '</button>';
  }
  D.bindBack = function (root) {
    root.querySelectorAll('[data-back]').forEach(function (b) {
      b.onclick = function () { KX.App.navigate(b.getAttribute('data-back')); };
    });
  };
  function infoTable(pairs) {
    let html = '<div class="table-wrap"><table class="kx-table"><tbody>';
    pairs.forEach(function (p) {
      if (!p) return;
      html += '<tr><td style="width:200px;color:var(--muted);font-weight:700;">' + p[0] + '</td><td style="font-weight:700;">' + p[1] + '</td></tr>';
    });
    return html + '</tbody></table></div>';
  }
  function go(route, param) { return function () { KX.App.navigate(route, param || null); }; }

  /* ============================================================
     الأذون المخزنية التلقائية — بناء من حركات المخزون
     ============================================================ */
  const SV_META = {
    sale:     { label: 'إذن صرف مخزني (بيع)',      icon: '📤', color: 'amber' },
    purchase: { label: 'إذن استلام مخزني (توريد)', icon: '📥', color: 'green' },
    sret:     { label: 'إذن استلام (مرتجع بيع)',   icon: '📥', color: 'cyan' },
    pret:     { label: 'إذن صرف (مرتجع شراء)',     icon: '📤', color: 'amber' },
    transfer: { label: 'إذن تحويل مخزني',          icon: '🔁', color: 'blue' },
    adjust:   { label: 'إذن تسوية جرد',            icon: '🧮', color: 'violet' },
    open:     { label: 'إذن رصيد افتتاحي',         icon: '🏁', color: 'gray' }
  };
  const MOVE_LABEL = {
    open: 'رصيد افتتاحي', purchase: 'شراء', sale: 'صرف بيع', sret: 'مرتجع بيع',
    pret: 'مرتجع شراء', transfer_out: 'تحويل صادر', transfer_in: 'تحويل وارد',
    adjust_in: 'جرد زيادة', adjust_out: 'جرد عجز'
  };
  function svKind(k) {
    if (k === 'transfer_out' || k === 'transfer_in') return 'transfer';
    if (k === 'adjust_in' || k === 'adjust_out') return 'adjust';
    return k;
  }

  /** يبني الأذون تلقائياً — إذن واحد لكل مستند مصدر (فاتورة/مرتجع/تحويل/جرد) */
  D.buildStockVouchers = async function () {
    const moves = await KX.DB.all('stockMoves');
    const whs = await KX.DB.all('warehouses');
    const whName = {};
    whs.forEach(function (w) { whName[w.id] = w.name; });
    const groups = {};
    moves.forEach(function (m) {
      const key = m.refId || ('ref~' + (m.ref || m.id));
      let g = groups[key];
      if (!g) {
        g = groups[key] = { id: key, refId: m.refId || null, ref: m.ref || '', date: m.date || KX.today(), kindSet: {}, moves: [], inVal: 0, outVal: 0, warehouses: {} };
      }
      g.kindSet[svKind(m.kind)] = true;
      if (m.dir === 'in') g.inVal = KX.round2(g.inVal + (Number(m.value) || 0));
      else g.outVal = KX.round2(g.outVal + (Number(m.value) || 0));
      if (m.date && m.date < g.date) g.date = m.date;
      g.warehouses[whName[m.warehouseId] || ('مخزن ' + m.warehouseId)] = true;
      g.moves.push(m);
    });
    return Object.keys(groups).map(function (k) {
      const g = groups[k];
      const kinds = Object.keys(g.kindSet);
      const kind = kinds.length === 1 ? kinds[0] : 'transfer';
      const meta = SV_META[kind] || SV_META.open;
      g.kind = kind;
      g.label = meta.label;
      g.icon = meta.icon;
      g.color = meta.color;
      g.warehouseNames = Object.keys(g.warehouses).join('، ');
      g.moves.sort(function (a, b) { return (a.date + a.id).localeCompare(b.date + b.id); });
      return g;
    }).sort(function (a, b) { return (b.date + (b.ref || '')).localeCompare(a.date + (a.ref || '')); });
  };

  D.stockVoucherById = async function (gid) {
    const list = await D.buildStockVouchers();
    return list.find(function (g) { return g.id === gid; }) || null;
  };

  /** يجد القيد المرتبط برقم مرجع مستند */
  D.journalByRef = async function (ref) {
    if (!ref) return null;
    const all = await KX.DB.all('journal');
    return all.find(function (e) { return e.ref === ref && !e.reversed; }) ||
           all.find(function (e) { return e.ref === ref; }) || null;
  };

  /* ============================================================
     PAGE: قائمة الأذون المخزنية
     ============================================================ */
  PAGES.stock_vouchers = async function (root) {
    const vouchers = await D.buildStockVouchers();
    root.appendChild(UI.pageHeader('الأذون المخزنية التلقائية', '📑',
      'كل حركة في النظام (بيع، شراء، مرتجع، تحويل، جرد، افتتاحي) تولّد إذناً مخزنياً تلقائياً مرتبطاً بمستنده وقيده المحاسبي'));

    const ym = KX.today().slice(0, 7);
    const month = vouchers.filter(function (v) { return (v.date || '').slice(0, 7) === ym; });
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('أذون هذا الشهر', KX.num(month.length), 'c-cyan') +
      UI.stat('قيمة الوارد (شهر)', KX.money(KX.sum(month.map(function (v) { return v.inVal; }))), 'c-green') +
      UI.stat('قيمة المنصرف (شهر)', KX.money(KX.sum(month.map(function (v) { return v.outVal; }))), 'c-amber') +
      UI.stat('إجمالي الأذون', KX.num(vouchers.length)) +
      '</div>'));

    const card = UI.el('<div class="card"><div class="filters">' +
      '<div class="form-group"><label>النوع</label><select class="form-control" id="svKind"><option value="">الكل</option>' +
      Object.keys(SV_META).map(function (k) { return '<option value="' + k + '">' + SV_META[k].icon + ' ' + SV_META[k].label + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="form-group"><label>من تاريخ</label><input type="date" class="form-control" id="svFrom"></div>' +
      '<div class="form-group"><label>إلى تاريخ</label><input type="date" class="form-control" id="svTo"></div>' +
      '<div class="form-group" style="min-width:190px;"><label>بحث</label><input class="form-control" id="svQ" placeholder="مرجع / اسم صنف"></div>' +
      '</div><div id="svTable"></div></div>');
    root.appendChild(card);

    function current() {
      const kind = document.getElementById('svKind').value;
      const from = document.getElementById('svFrom').value, to = document.getElementById('svTo').value;
      const q = (document.getElementById('svQ').value || '').trim().toLowerCase();
      return vouchers.filter(function (v) {
        if (kind && v.kind !== kind) return false;
        if (from && v.date < from) return false;
        if (to && v.date > to) return false;
        if (q) {
          const hay = (v.ref + ' ' + v.moves.map(function (m) { return m.productName; }).join(' ')).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function render() {
      const list = current().slice(0, 300);
      document.getElementById('svTable').innerHTML = UI.table({
        columns: [
          { label: 'نوع الإذن', fmt: function (v, r) { return UI.badge(r.icon + ' ' + r.label, r.color); } },
          { label: 'المرجع', fmt: function (v, r) { return '<b class="mono">' + KX.esc(r.ref || '—') + '</b>'; } },
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'المخازن', key: 'warehouseNames' },
          { label: 'أصناف', fmt: function (v, r) { return String(r.moves.length); }, cls: 'num' },
          { label: 'الوارد', fmt: function (v, r) { return r.inVal > 0 ? '<b class="num" style="color:var(--green);">' + KX.fmt(r.inVal) + '</b>' : '—'; }, cls: 'num' },
          { label: 'المنصرف', fmt: function (v, r) { return r.outVal > 0 ? '<b class="num" style="color:var(--amber);">' + KX.fmt(r.outVal) + '</b>' : '—'; }, cls: 'num' },
          { label: 'إجراء', fmt: function (v, r) { return '<button class="btn btn-outline btn-sm" data-sv="' + r.id + '">👁️ عرض الإذن</button>'; } }
        ],
        rows: list, emptyMsg: 'لا توجد أذون مطابقة — الأذون تتولد تلقائياً مع أول حركة مخزنية',
        onRow: function (r) { KX.App.navigate('stock_voucher_detail', r.id); }
      });
      root.querySelectorAll('[data-sv]').forEach(function (b) {
        b.onclick = function () { KX.App.navigate('stock_voucher_detail', b.getAttribute('data-sv')); };
      });
    }
    ['svKind', 'svFrom', 'svTo', 'svQ'].forEach(function (id) {
      const el = document.getElementById(id); el.oninput = render; el.onchange = render;
    });
    render();

    root.appendChild(UI.reportBar(
      function () {
        UI.csv('stock_vouchers', ['النوع', 'المرجع', 'التاريخ', 'المخازن', 'عدد الأصناف', 'قيمة الوارد', 'قيمة المنصرف'],
          current().map(function (v) { return [v.label, v.ref || '', v.date, v.warehouseNames, v.moves.length, v.inVal, v.outVal]; }));
      },
      function () {
        const list = current();
        UI.printDoc('تقرير الأذون المخزنية', '<table><thead><tr><th>النوع</th><th>المرجع</th><th>التاريخ</th><th>المخازن</th><th>أصناف</th><th>الوارد</th><th>المنصرف</th></tr></thead><tbody>' +
          list.map(function (v) {
            return '<tr><td>' + KX.esc(v.label) + '</td><td>' + KX.esc(v.ref || '—') + '</td><td>' + v.date + '</td><td>' + KX.esc(v.warehouseNames) + '</td><td>' + v.moves.length + '</td><td>' + KX.fmt(v.inVal) + '</td><td>' + KX.fmt(v.outVal) + '</td></tr>';
          }).join('') + '</tbody><tfoot><tr><td colspan="5">الإجمالي</td><td>' + KX.fmt(KX.sum(list.map(function (v) { return v.inVal; }))) + '</td><td>' + KX.fmt(KX.sum(list.map(function (v) { return v.outVal; }))) + '</td></tr></tfoot></table>', { settings: null, logoSrc: 'assets/logo-full.png' });
      }
    ));
  };

  /* ============================================================
     PAGE: تفاصيل إذن مخزني
     ============================================================ */
  PAGES.stock_voucher_detail = async function (root, gid) {
    const s = await KX.DB.getSettings();
    const g = await D.stockVoucherById(gid);
    if (!g) {
      root.appendChild(UI.el('<div class="card">' + UI.empty('🤷', 'الإذن غير موجود') + '<div style="margin-top:10px;">' + backBtn('stock_vouchers', 'رجوع للأذون') + '</div></div>'));
      D.bindBack(root); return;
    }
    root.appendChild(UI.pageHeader(g.label, g.icon, 'إذن مخزني تولّد تلقائياً من حركة النظام — ' + (g.ref || 'بدون مرجع'), backBtn('stock_vouchers', 'رجوع للأذون')));
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('قيمة الوارد', KX.money(g.inVal), 'c-green') +
      UI.stat('قيمة المنصرف', KX.money(g.outVal), 'c-amber') +
      UI.stat('عدد الحركات', KX.num(g.moves.length), 'c-cyan') +
      UI.stat('تاريخ الإذن', KX.dateAr(g.date)) +
      '</div>'));

    // مصدر الإذن والقيد المرتبط
    let srcDoc = null;
    if (g.refId) srcDoc = (await KX.DB.get('salesDocs', g.refId)) || (await KX.DB.get('purchases', g.refId));
    const jr = await D.journalByRef(g.ref);

    root.appendChild(UI.el('<div class="card">' + infoTable([
      ['المرجع / الرقم', '<b class="mono">' + KX.esc(g.ref || '—') + '</b>'],
      ['المستند المصدر', srcDoc ? '<button class="btn btn-outline btn-sm" data-src="' + srcDoc.id + '">📄 فتح المستند المصدر (' + KX.esc(srcDoc.no) + ')</button>' : 'حركة مخزنية مباشرة (تحويل / جرد / افتتاحي)'],
      ['القيد المحاسبي', jr ? '<button class="btn btn-outline btn-sm" data-jr="' + jr.id + '">📋 عرض القيد ' + KX.esc(jr.no) + '</button>' : 'لا يوجد (حركة مخزنية بلا أثر محاسبي)'],
      ['المخازن', KX.esc(g.warehouseNames || '—')]
    ]) + '<div class="flex-row" style="margin-top:12px;" id="svActions"></div></div>'));

    root.appendChild(UI.el('<div class="card"><div class="card-title">حركات الإذن — اضغط أي صنف لفتح تفاصيله الكاملة</div>' +
      UI.table({
        columns: [
          { label: '#', fmt: function (v, r, i) { return String(i + 1); } },
          { label: 'الصنف', key: 'productName', fmt: function (v, r) { return '<b>' + KX.esc(v) + '</b>'; } },
          { label: 'الاتجاه', fmt: function (v, r) { return r.dir === 'in' ? UI.badge('⬆️ وارد', 'green') : UI.badge('⬇️ منصرف', 'amber'); } },
          { label: 'الكمية', fmt: function (v, r) { return KX.fmt(r.qty); }, cls: 'num' },
          { label: 'تكلفة الوحدة', key: 'unitCost', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'القيمة', key: 'value', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
          { label: 'الرصيد بعد الحركة', key: 'balanceAfter', fmt: function (v) { return KX.fmt(v); }, cls: 'num' },
          { label: 'نوع الحركة', fmt: function (v, r) { return KX.esc(MOVE_LABEL[r.kind] || r.kind); } },
          { label: 'البيان', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } }
        ],
        rows: g.moves, emptyMsg: 'لا توجد حركات',
        onRow: function (m) { KX.App.navigate('product_detail', m.productId); }
      }) + '</div>'));

    const srcBtn = root.querySelector('[data-src]');
    if (srcBtn && srcDoc) srcBtn.onclick = go('doc_detail', srcDoc.id);
    const jrBtn = root.querySelector('[data-jr]');
    if (jrBtn) jrBtn.onclick = go('journal_detail', jr.id);

    const acts = document.getElementById('svActions');
    const printBtn = UI.el('<button class="btn btn-primary">🖨️ طباعة الإذن</button>');
    printBtn.onclick = function () {
      const rows = g.moves.map(function (m, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + KX.esc(m.productName) + '</td><td>' + (m.dir === 'in' ? 'وارد' : 'منصرف') + '</td><td>' + KX.fmt(m.qty) + '</td><td>' + KX.fmt(m.unitCost) + '</td><td>' + KX.fmt(m.value) + '</td><td>' + KX.fmt(m.balanceAfter) + '</td><td>' + KX.esc(MOVE_LABEL[m.kind] || m.kind) + '</td></tr>';
      }).join('');
      UI.printDoc(g.label + ' — ' + (g.ref || ''),
        '<div class="meta"><span>المرجع: <b>' + KX.esc(g.ref || '—') + '</b></span><span>التاريخ: <b>' + g.date + '</b></span><span>المخازن: <b>' + KX.esc(g.warehouseNames) + '</b></span></div>' +
        '<table><thead><tr><th>#</th><th>الصنف</th><th>الاتجاه</th><th>الكمية</th><th>تكلفة الوحدة</th><th>القيمة</th><th>الرصيد بعد</th><th>نوع الحركة</th></tr></thead><tbody>' + rows + '</tbody>' +
        '<tfoot><tr><td colspan="5">الإجمالي</td><td>وارد: ' + KX.fmt(g.inVal) + '</td><td colspan="2">منصرف: ' + KX.fmt(g.outVal) + '</td></tr></tfoot></table>',
        { settings: s });
    };
    acts.appendChild(printBtn);
    acts.appendChild(UI.el('<button class="btn btn-outline" id="svCsv">⬇️ تصدير CSV</button>'));
    document.getElementById('svCsv').onclick = function () {
      UI.csv('stock_voucher_' + (g.ref || g.id), ['الصنف', 'الاتجاه', 'الكمية', 'تكلفة الوحدة', 'القيمة', 'الرصيد بعد', 'نوع الحركة', 'المخزن', 'البيان'],
        g.moves.map(function (m) { return [m.productName, m.dir === 'in' ? 'وارد' : 'منصرف', m.qty, m.unitCost, m.value, m.balanceAfter, MOVE_LABEL[m.kind] || m.kind, m.warehouseId, m.note || '']; }));
    };
  };

  /* ============================================================
     PAGE: تفاصيل مستند (مبيعات / مشتريات)
     ============================================================ */
  PAGES.doc_detail = async function (root, id) {
    const s = await KX.DB.getSettings();
    let doc = await KX.DB.get('salesDocs', id);
    let store = 'salesDocs';
    if (!doc) { doc = await KX.DB.get('purchases', id); store = 'purchases'; }
    if (!doc) {
      root.appendChild(UI.el('<div class="card">' + UI.empty('🤷', 'المستند غير موجود') + '<div style="margin-top:10px;">' + backBtn('invoices') + '</div></div>'));
      D.bindBack(root); return;
    }

    const S_LABEL = { invoice: 'فاتورة مبيعات', pos: 'فاتورة نقاط بيع', order: 'أمر بيع', quote: 'عرض سعر', return: 'مرتجع مبيعات' };
    const S_LIST = { invoice: 'invoices', pos: 'invoices', order: 'sales_orders', quote: 'quotes', return: 'sales_returns' };
    const isPurch = store === 'purchases';
    const title = isPurch ? (doc.kind === 'return' ? 'مرتجع شراء' : 'فاتورة شراء') : (S_LABEL[doc.kind] || 'مستند');
    const listRoute = isPurch ? (doc.kind === 'return' ? 'purchase_returns' : 'purchases') : (S_LIST[doc.kind] || 'invoices');
    const noPost = !isPurch && (doc.kind === 'order' || doc.kind === 'quote');
    const partnerLabel = isPurch ? 'المورد' : 'العميل';

    root.appendChild(UI.pageHeader(title + ' ' + doc.no, isPurch ? '🚚' : '🧾',
      noPost ? 'مستند تجاري (غير مرحّل للمخزون والمحاسبة)' : 'مستند مرحّل — المخزون والقيود والأرصدة تتبع آلياً', backBtn(listRoute, 'رجوع للقائمة')));

    const total = doc.totals ? doc.totals.total : 0;
    const paid = Number(doc.paid) || 0;
    const rem = KX.round2(total - paid);
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('إجمالي المستند', KX.money(total), 'c-cyan') +
      UI.stat('المدفوع', KX.money(paid), 'c-green') +
      UI.stat('المتبقي', KX.money(rem), rem > 0 ? 'c-amber' : '') +
      UI.stat('عدد الأصناف', KX.num((doc.lines || []).length)) +
      '</div>'));

    const wh = doc.warehouseId ? await KX.DB.get('warehouses', doc.warehouseId) : null;
    const partner = doc.partnerId ? await KX.DB.get('partners', doc.partnerId) : null;
    const payLabel = { cash: 'نقدي مدفوع', credit: 'آجل على الحساب', partial: 'دفعة + آجل' }[doc.payType] || doc.payType || '—';

    root.appendChild(UI.el('<div class="card">' +
      '<div class="card-title">بيانات المستند</div>' + infoTable([
        ['رقم المستند', '<b class="mono">' + KX.esc(doc.no) + '</b> &nbsp; ' + UI.badge(doc.status || 'معتمد', doc.status === 'معتمد' ? 'green' : 'red')],
        ['التاريخ', KX.dateAr(doc.date)],
        [partnerLabel, partner ? '<button class="btn btn-outline btn-sm" data-pt="' + partner.id + '">👤 ' + KX.esc(partner.name) + ' (' + KX.esc(partner.code) + ') — فتح تفاصيل الحساب</button>' : KX.esc(doc.partnerName || '—')],
        ['المخزن', wh ? KX.esc(wh.name) : '—'],
        ['طريقة السداد', KX.esc(payLabel)],
        ['ض.ق.م', doc.applyTax ? KX.esc(String(doc.taxRate || s.taxRate)) + '%' + ' (' + KX.money(doc.totals ? doc.totals.tax : 0) + ')' : 'غير مطبق'],
        ['أنشأه', KX.esc(doc.createdBy || '—') + ' في ' + KX.dateTimeAr(doc.createdAt)],
        ['ملاحظات', KX.esc(doc.note || '—')]
      ]) + '<div class="flex-row" style="margin-top:12px;" id="ddActions"></div></div>'));

    root.appendChild(UI.el('<div class="card"><div class="card-title">أصناف المستند — اضغط أي صنف لفتح تفاصيله الكاملة</div>' +
      UI.table({
        columns: [
          { label: '#', fmt: function (v, r, i) { return String(i + 1); } },
          { label: 'الصنف', key: 'productName', fmt: function (v) { return '<b>' + KX.esc(v) + '</b>'; } },
          { label: 'الكمية', key: 'qty', fmt: function (v, r) { return KX.fmt(v) + ' ' + KX.esc(r.unit || ''); }, cls: 'num' },
          { label: 'السعر', key: 'price', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'خصم %', key: 'disc', fmt: function (v) { return v ? v + '%' : '—'; } },
          { label: 'الإجمالي', key: 'total', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' }
        ],
        rows: doc.lines || [], emptyMsg: 'لا توجد أصناف',
        onRow: function (l) { if (l.productId) KX.App.navigate('product_detail', l.productId); }
      }) +
      (doc.totals ? '<div style="margin-top:12px;font-weight:800;">الإجمالي: <span style="color:var(--primary-600);">' + KX.money(doc.totals.subtotal) + '</span> — خصم: ' + KX.money(doc.totals.discount) +
        (doc.applyTax ? ' — ض.ق.م: ' + KX.money(doc.totals.tax) : '') + ' — <b>النهائي: ' + KX.money(doc.totals.total) + '</b> — مدفوع: ' + KX.money(paid) + ' — متبقي: ' + KX.money(rem) + '</div>' : '') +
      '</div>'));

    // المستند المصدر والإذن والقيد
    let sv = null, jr = null;
    if (!noPost) {
      const vouchers = await D.buildStockVouchers();
      sv = vouchers.find(function (v) { return v.refId === doc.id || v.ref === doc.no; }) || null;
      jr = doc.journalId ? await KX.DB.get('journal', doc.journalId) : await D.journalByRef(doc.no);
    }
    if (sv) {
      root.appendChild(UI.el('<div class="card"><div class="card-title">الإذن المخزني التلقائي المرتبط</div>' + infoTable([
        ['نوع الإذن', UI.badge(sv.icon + ' ' + sv.label, sv.color)],
        ['الإجراء', '<button class="btn btn-outline btn-sm" id="ddSv">📑 فتح الإذن المخزني كاملاً</button>']
      ]) + '</div>'));
      document.getElementById('ddSv').onclick = go('stock_voucher_detail', sv.id);
    }
    if (jr) {
      root.appendChild(UI.el('<div class="card"><div class="card-title">القيد المحاسبي المرحّل</div>' +
        infoTable([
          ['رقم القيد', '<b class="mono">' + KX.esc(jr.no) + '</b> ' + (jr.reversed ? UI.badge('معكوس', 'red') : UI.badge('مرحّل', 'green'))],
          ['الإجراء', '<button class="btn btn-outline btn-sm" id="ddJr">📋 عرض القيد بكل سطوره</button>']
        ]) + '</div>'));
      document.getElementById('ddJr').onclick = go('journal_detail', jr.id);
    }

    // شريط التحكم الكامل
    const acts = document.getElementById('ddActions');
    acts.appendChild(UI.el('<button class="btn btn-primary" id="ddPrint">🖨️ طباعة</button>'));
    acts.appendChild(UI.el('<button class="btn btn-outline" id="ddCsv">⬇️ تصدير CSV</button>'));
    if (partner) acts.appendChild(UI.el('<button class="btn btn-outline" id="ddPartner">👤 كشف حساب ' + (isPurch ? 'المورد' : 'العميل') + '</button>'));
    if (!noPost && doc.status === 'معتمد' && ((isPurch && KX.Purchases && KX.Purchases.cancel) || (!isPurch && KX.Sales && KX.Sales.cancel)) && KX.can(isPurch ? 'purchases' : 'sales')) {
      acts.appendChild(UI.el('<button class="btn btn-danger-soft" id="ddCancel">⛔ إلغاء المستند (عكس الآثار)</button>'));
    }
    document.getElementById('ddPrint').onclick = function () {
      const rows = (doc.lines || []).map(function (l, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + KX.esc(l.productName) + '</td><td>' + KX.fmt(l.qty) + ' ' + KX.esc(l.unit || '') + '</td><td>' + KX.fmt(l.price) + '</td><td>' + (l.disc ? l.disc + '%' : '—') + '</td><td>' + KX.fmt(l.total) + '</td></tr>';
      }).join('');
      UI.printDoc(title + ' ' + doc.no,
        '<div class="meta"><span>رقم المستند: <b>' + KX.esc(doc.no) + '</b></span><span>التاريخ: <b>' + doc.date + '</b></span><span>' + partnerLabel + ': <b>' + KX.esc(doc.partnerName || '—') + '</b></span><span>السداد: <b>' + KX.esc(payLabel) + '</b></span></div>' +
        '<table><thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>السعر</th><th>خصم</th><th>الإجمالي</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        (doc.totals ? '<table class="totals" style="width:60%;margin-inline-start:auto;"><tbody>' +
          '<tr><td class="lbl">الإجمالي قبل الخصم</td><td>' + KX.fmt(doc.totals.subtotal) + '</td></tr>' +
          '<tr><td class="lbl">الخصم</td><td>' + KX.fmt(doc.totals.discount) + '</td></tr>' +
          (doc.applyTax ? '<tr><td class="lbl">ض.ق.م (' + (doc.taxRate || s.taxRate) + '%)</td><td>' + KX.fmt(doc.totals.tax) + '</td></tr>' : '') +
          '<tr><td class="lbl grand">الإجمالي النهائي</td><td class="grand">' + KX.fmt(doc.totals.total) + ' ' + KX.esc(s.currency) + '</td></tr>' +
          '<tr><td class="lbl">المدفوع</td><td>' + KX.fmt(paid) + '</td></tr>' +
          '<tr><td class="lbl">المتبقي</td><td><b>' + KX.fmt(rem) + '</b></td></tr></tbody></table>' : '') +
        (doc.note ? '<p style="font-size:12px;">ملاحظات: ' + KX.esc(doc.note) + '</p>' : ''),
        { settings: s, thermal: doc.kind === 'pos' });
    };
    document.getElementById('ddCsv').onclick = function () {
      UI.csv((isPurch ? 'purchase_' : 'sales_') + doc.no, ['الصنف', 'الكمية', 'الوحدة', 'السعر', 'خصم %', 'الإجمالي'],
        (doc.lines || []).map(function (l) { return [l.productName, l.qty, l.unit || '', l.price, l.disc || 0, l.total]; }));
    };
    const ptBtn = document.getElementById('ddPartner');
    if (ptBtn) ptBtn.onclick = go('partner_detail', partner.id);
    const cancelBtn = document.getElementById('ddCancel');
    if (cancelBtn) {
      cancelBtn.onclick = async function () {
        const ok = await UI.confirm('إلغاء المستند سينشئ قيداً عكسياً ويعيد الكميات للمخزن ويعكس أثر الأرصدة. متابعة؟', { danger: true });
        if (!ok) return;
        try {
          if (isPurch) await KX.Purchases.cancel(doc.id);
          else await KX.Sales.cancel(doc.id);
          UI.toast('تم إلغاء المستند وعكس أثره بالكامل', 'success');
          KX.App.navigate('doc_detail', doc.id);
        } catch (e) { UI.toast(e.message, 'error'); }
      };
    }
    const pt2 = root.querySelector('[data-pt]');
    if (pt2) pt2.onclick = go('partner_detail', partner.id);
  };

  /* ============================================================
     PAGE: تفاصيل قيد يومية
     ============================================================ */
  PAGES.journal_detail = async function (root, id) {
    const s = await KX.DB.getSettings();
    const e = await KX.DB.get('journal', id);
    if (!e) {
      root.appendChild(UI.el('<div class="card">' + UI.empty('🤷', 'القيد غير موجود') + '<div style="margin-top:10px;">' + backBtn('journal') + '</div></div>'));
      D.bindBack(root); return;
    }
    root.appendChild(UI.pageHeader('قيد يومية ' + e.no, '📋', 'قيد مزدوج متوازن — لا يُعدل بعد الترحيل، يُعكس فقط', backBtn('journal', 'رجوع لدفتر اليومية')));
    const totD = KX.sum(e.lines.map(function (l) { return l.debit; }));
    const totC = KX.sum(e.lines.map(function (l) { return l.credit; }));
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('إجمالي المدين', KX.money(totD), 'c-green') +
      UI.stat('إجمالي الدائن', KX.money(totC), 'c-amber') +
      UI.stat('الحالة', e.reversed ? 'معكوس' : 'مرحّل') +
      UI.stat('التاريخ', KX.dateAr(e.date)) +
      '</div>'));

    root.appendChild(UI.el('<div class="card">' +
      '<div class="card-title">بيانات القيد</div>' + infoTable([
        ['رقم القيد', '<b class="mono">' + KX.esc(e.no) + '</b> &nbsp; ' + (e.reversed ? UI.badge('معكوس', 'red') : UI.badge('مرحّل', 'green'))],
        ['المصدر', KX.esc((KX.Acc.SOURCES || {})[e.source] || e.source || 'يدوي')],
        ['المرجع', '<b class="mono">' + KX.esc(e.ref || '—') + '</b>'],
        ['البيان', KX.esc(e.memo || '—')],
        ['أنشأه', KX.esc(e.createdBy || '—') + ' في ' + KX.dateTimeAr(e.createdAt)]
      ]) + '<div class="flex-row" style="margin-top:12px;" id="jdActions"></div></div>'));

    root.appendChild(UI.el('<div class="card"><div class="card-title">سطور القيد</div>' +
      UI.table({
        columns: [
          { label: 'الحساب', fmt: function (v, r) { return '<b class="mono">' + KX.esc(r.code) + '</b> ' + KX.esc(r.name || ''); } },
          { label: 'مدين', fmt: function (v, r) { return r.debit ? '<b class="num">' + KX.fmt(r.debit) + '</b>' : '—'; }, cls: 'num' },
          { label: 'دائن', fmt: function (v, r) { return r.credit ? '<b class="num">' + KX.fmt(r.credit) + '</b>' : '—'; }, cls: 'num' }
        ],
        rows: e.lines,
        foot: ['الإجمالي', '<b class="num">' + KX.fmt(totD) + '</b>', '<b class="num">' + KX.fmt(totC) + '</b>'],
        emptyMsg: 'لا توجد سطور'
      }) + '</div>'));

    const acts = document.getElementById('jdActions');
    acts.appendChild(UI.el('<button class="btn btn-primary" id="jdPrint">🖨️ طباعة القيد</button>'));
    acts.appendChild(UI.el('<button class="btn btn-outline" id="jdCsv">⬇️ تصدير CSV</button>'));

    // فتح المستند المصدر
    const SRC_ROUTE = [
      { sources: ['invoice', 'pos', 'order', 'quote', 'sret'], store: 'salesDocs', route: 'doc_detail' },
      { sources: ['purchase', 'pret'], store: 'purchases', route: 'doc_detail' },
      { sources: ['receipt', 'payment'], store: 'vouchers', route: 'voucher_detail' },
      { sources: ['expense'], store: 'expenses', route: 'expense_detail' }
    ];
    if (e.sourceId) {
      for (const map of SRC_ROUTE) {
        if (!map.sources.includes(e.source)) continue;
        const rec = await KX.DB.get(map.store, e.sourceId);
        if (rec) {
          acts.appendChild(UI.el('<button class="btn btn-cyan" id="jdSrc">📄 فتح المستند المصدر (' + KX.esc(rec.no || '') + ')</button>'));
          document.getElementById('jdSrc').onclick = go(map.route, rec.id);
          break;
        }
      }
    }
    if (e.reversed && e.reversedById) {
      acts.appendChild(UI.el('<button class="btn btn-outline" id="jdRev">↩️ عرض القيد العكسي</button>'));
      document.getElementById('jdRev').onclick = go('journal_detail', e.reversedById);
    } else if (KX.can('journal')) {
      acts.appendChild(UI.el('<button class="btn btn-danger-soft" id="jdReverse">↩️ إنشاء قيد عكسي</button>'));
      document.getElementById('jdReverse').onclick = async function () {
        const ok = await UI.confirm('سيتم إنشاء قيد عكسي لهذا القيد وإلغاء أثره. متابعة؟', { danger: true });
        if (!ok) return;
        try { await KX.Acc.reverse(e.id); UI.toast('تم إنشاء القيد العكسي', 'success'); KX.App.navigate('journal_detail', e.id); }
        catch (err) { UI.toast(err.message, 'error'); }
      };
    }
    document.getElementById('jdPrint').onclick = function () {
      UI.printDoc('قيد يومية ' + e.no,
        '<div class="meta"><span>رقم القيد: <b>' + KX.esc(e.no) + '</b></span><span>التاريخ: <b>' + e.date + '</b></span><span>المصدر: <b>' + KX.esc((KX.Acc.SOURCES || {})[e.source] || e.source) + '</b></span><span>المرجع: <b>' + KX.esc(e.ref || '—') + '</b></span></div>' +
        (e.memo ? '<p style="font-weight:700;">📌 ' + KX.esc(e.memo) + '</p>' : '') +
        '<table><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>' +
        e.lines.map(function (l) { return '<tr><td>' + KX.esc(l.code) + ' ' + KX.esc(l.name || '') + '</td><td>' + (l.debit ? KX.fmt(l.debit) : '—') + '</td><td>' + (l.credit ? KX.fmt(l.credit) : '—') + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><td>الإجمالي</td><td>' + KX.fmt(totD) + '</td><td>' + KX.fmt(totC) + '</td></tr></tfoot></table>', { settings: s });
    };
    document.getElementById('jdCsv').onclick = function () {
      UI.csv('journal_' + e.no, ['الحساب', 'كود الحساب', 'مدين', 'دائن'],
        e.lines.map(function (l) { return [l.name || '', l.code, l.debit, l.credit]; }));
    };
  };

  /* ============================================================
     PAGE: تفاصيل سند قبض / صرف
     ============================================================ */
  PAGES.voucher_detail = async function (root, id) {
    const s = await KX.DB.getSettings();
    const v = await KX.DB.get('vouchers', id);
    if (!v) {
      root.appendChild(UI.el('<div class="card">' + UI.empty('🤷', 'السند غير موجود') + '<div style="margin-top:10px;">' + backBtn('vouchers') + '</div></div>'));
      D.bindBack(root); return;
    }
    const isRec = v.kind === 'receipt';
    root.appendChild(UI.pageHeader((isRec ? 'سند قبض ' : 'سند صرف ') + v.no, isRec ? '📥' : '📤',
      isRec ? 'سند تحصيل نقدية مرتبط بقيد محاسبي متوازن' : 'سند صرف نقدية مرتبط بقيد محاسبي متوازن', backBtn('vouchers', 'رجوع للسندات')));
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('مبلغ السند', KX.money(v.amount), isRec ? 'c-green' : 'c-amber') +
      UI.stat('الحالة', v.status || 'معتمد') +
      UI.stat('التاريخ', KX.dateAr(v.date)) +
      '</div>'));

    root.appendChild(UI.el('<div class="card">' +
      '<div class="card-title">بيانات السند</div>' + infoTable([
        ['رقم السند', '<b class="mono">' + KX.esc(v.no) + '</b> &nbsp; ' + UI.badge(v.status || 'معتمد', v.status === 'معتمد' ? 'green' : 'red')],
        ['التاريخ', KX.dateAr(v.date)],
        ['الطرف', v.partnerId ? '<button class="btn btn-outline btn-sm" id="vdPt">👤 ' + KX.esc(v.partnerName || '') + ' — فتح تفاصيل الحساب</button>' : KX.esc(v.partnerName || 'طرف عام')],
        ['الخزينة / البنك', KX.esc(v.treasuryName || '—')],
        ['الحساب المقابل', '<b class="mono">' + KX.esc(v.accCode || '—') + '</b>'],
        ['البيان', KX.esc(v.note || '—')],
        ['أنشأه', KX.esc(v.createdBy || '—') + ' في ' + KX.dateTimeAr(v.createdAt)]
      ]) + '<div class="flex-row" style="margin-top:12px;" id="vdActions"></div></div>'));

    if (v.journalId) {
      const jr = await KX.DB.get('journal', v.journalId);
      if (jr) {
        root.appendChild(UI.el('<div class="card"><div class="card-title">القيد المحاسبي للسند</div>' + infoTable([
          ['رقم القيد', '<b class="mono">' + KX.esc(jr.no) + '</b>'],
          ['الإجراء', '<button class="btn btn-outline btn-sm" id="vdJr">📋 عرض القيد بكل سطوره</button>']
        ]) + '</div>'));
        document.getElementById('vdJr').onclick = go('journal_detail', jr.id);
      }
    }

    const acts = document.getElementById('vdActions');
    acts.appendChild(UI.el('<button class="btn btn-primary" id="vdPrint">🖨️ طباعة السند</button>'));
    acts.appendChild(UI.el('<button class="btn btn-outline" id="vdCsv">⬇️ تصدير CSV</button>'));
    if (v.status !== 'ملغي' && KX.can('vouchers')) {
      acts.appendChild(UI.el('<button class="btn btn-danger-soft" id="vdCancel">⛔ إلغاء السند (عكس القيد والأرصدة)</button>'));
    }
    const ptBtn = document.getElementById('vdPt');
    if (ptBtn && v.partnerId) ptBtn.onclick = go('partner_detail', v.partnerId);

    document.getElementById('vdPrint').onclick = function () {
      UI.printDoc((isRec ? 'سند قبض' : 'سند صرف') + ' ' + v.no,
        '<div class="meta"><span>رقم السند: <b>' + KX.esc(v.no) + '</b></span><span>التاريخ: <b>' + v.date + '</b></span><span>الطرف: <b>' + KX.esc(v.partnerName || 'طرف عام') + '</b></span><span>الخزينة: <b>' + KX.esc(v.treasuryName || '—') + '</b></span></div>' +
        '<table class="totals" style="width:70%;margin:14px auto;"><tbody>' +
        '<tr><td class="lbl grand">المبلغ</td><td class="grand">' + KX.fmt(v.amount) + ' ' + KX.esc(s.currency) + '</td></tr>' +
        '<tr><td class="lbl">واقع من / إليه</td><td>' + KX.esc(v.partnerName || '—') + '</td></tr>' +
        '<tr><td class="lbl">وذلك عن</td><td>' + KX.esc(v.note || '—') + '</td></tr>' +
        '</tbody></table>' +
        (s.printCfg && s.printCfg.showSign ? '<div class="sign"><span>المستلم: ..................</span><span>أمين الخزينة: ..................</span><span>المدير المالي: ..................</span></div>' : ''),
        { settings: s });
    };
    document.getElementById('vdCsv').onclick = function () {
      UI.csv('voucher_' + v.no, ['رقم السند', 'التاريخ', 'النوع', 'الطرف', 'الخزينة', 'الحساب', 'المبلغ', 'البيان', 'الحالة'],
        [[v.no, v.date, isRec ? 'قبض' : 'صرف', v.partnerName || '', v.treasuryName || '', v.accCode || '', v.amount, v.note || '', v.status || 'معتمد']]);
    };
    const cancelBtn = document.getElementById('vdCancel');
    if (cancelBtn) {
      cancelBtn.onclick = async function () {
        const ok = await UI.confirm('إلغاء السند سينشئ قيداً عكسياً ويعيد المبلغ لأثر الخزينة ورصيد الطرف. متابعة؟', { danger: true });
        if (!ok) return;
        try {
          if (v.journalId) await KX.Acc.reverse(v.journalId, 'إلغاء سند ' + v.no);
          if (v.treasuryId) await KX.Acc.adjustTreasury(v.treasuryId, isRec ? -v.amount : v.amount);
          if (v.partnerId) await KX.Acc.adjustPartner(v.partnerId, isRec ? v.amount : -v.amount);
          v.status = 'ملغي'; v.cancelledAt = KX.now();
          await KX.DB.put('vouchers', v);
          await KX.DB.audit('voucher_cancel', 'إلغاء سند ' + v.no + ' بمبلغ ' + v.amount);
          UI.toast('تم إلغاء السند وعكس أثره', 'success');
          KX.App.navigate('voucher_detail', v.id);
        } catch (e) { UI.toast(e.message, 'error'); }
      };
    }
  };

  /* ============================================================
     PAGE: تفاصيل عميل / مورد — كل مستنداته وسنداته وحركاته
     ============================================================ */
  PAGES.partner_detail = async function (root, id) {
    const s = await KX.DB.getSettings();
    const p = await KX.DB.get('partners', id);
    if (!p) {
      root.appendChild(UI.el('<div class="card">' + UI.empty('🤷', 'الحساب غير موجود') + '<div style="margin-top:10px;">' + backBtn('customers') + '</div></div>'));
      D.bindBack(root); return;
    }
    const isCust = p.kind === 'customer';
    const backRoute = isCust ? 'customers' : 'suppliers';
    root.appendChild(UI.pageHeader(p.name, isCust ? '👥' : '🤝',
      (isCust ? 'ملف عميل كامل: كل الفواتير والمرتجعات والسندات والرصيد' : 'ملف مورد كامل: كل فواتير التوريد والمرتجعات والسندات والرصيد'), backBtn(backRoute, 'رجوع للقائمة')));

    const sales = (await KX.DB.byIndex('salesDocs', 'partnerId', p.id)).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
    const purchs = (await KX.DB.byIndex('purchases', 'partnerId', p.id)).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
    // vouchers read via full scan — works on any schema without relying on an index
    const vchs = (await KX.DB.all('vouchers')).filter(function (v) { return v.partnerId === p.id; }).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
    const docs = isCust ? sales : purchs;
    const docsTotal = KX.sum(docs.filter(function (d) { return d.status !== 'ملغي'; }).map(function (d) { return d.totals.total; }));
    const settled = KX.sum(vchs.filter(function (v) { return v.status !== 'ملغي'; }).map(function (v) { return v.amount; }));

    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('الرصيد الحالي', KX.money(Math.abs(p.balance || 0)), (p.balance || 0) > 0 ? 'c-amber' : 'c-green', (p.balance || 0) > 0 ? (isCust ? 'مستحق على العميل' : 'مستحق للمورد') : 'لا مديونية') +
      UI.stat(isCust ? 'عدد فواتير البيع' : 'عدد فواتير التوريد', KX.num(docs.filter(function (d) { return d.kind !== 'return' && d.status !== 'ملغي'; }).length), 'c-cyan') +
      UI.stat('إجمالي قيمة المستندات', KX.money(docsTotal), 'c-green') +
      UI.stat(isCust ? 'المحصل بسندات القبض' : 'المسدد بسندات الصرف', KX.money(settled), 'c-cyan') +
      '</div>'));

    root.appendChild(UI.el('<div class="card">' +
      '<div class="card-title">بيانات الحساب</div>' + infoTable([
        ['الكود', '<b class="mono">' + KX.esc(p.code) + '</b> &nbsp; ' + (p.active === false ? UI.badge('موقوف', 'red') : UI.badge('نشط', 'green'))],
        ['الهاتف', KX.esc(p.phone || '—')],
        ['العنوان', KX.esc(p.address || '—')],
        ['الرقم الضريبي', KX.esc(p.taxNo || '—')],
        ['حد الائتمان', p.creditLimit > 0 ? KX.money(p.creditLimit) : 'غير محدد'],
        ['أُضيف في', KX.dateTimeAr(p.createdAt)]
      ]) + '<div class="flex-row" style="margin-top:12px;" id="pdActions"></div></div>'));

    root.appendChild(UI.el('<div class="card"><div class="card-title">' + (isCust ? 'فواتير ومرتجعات العميل' : 'فواتير ومرتجعات المورد') + ' — اضغط أي مستند لفتح تفاصيله الكاملة</div>' +
      UI.table({
        columns: [
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'النوع', fmt: function (v, r) { return KX.esc(r.kind === 'return' ? (isCust ? 'مرتجع بيع' : 'مرتجع شراء') : (r.kind === 'pos' ? 'نقاط بيع' : (isCust ? 'فاتورة بيع' : 'فاتورة توريد'))); } },
          { label: 'الرقم', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'الإجمالي', fmt: function (v, r) { return '<b class="num">' + KX.money(r.totals.total) + '</b>'; }, cls: 'num' },
          { label: 'المدفوع', fmt: function (v, r) { return KX.money(r.paid || 0); }, cls: 'num' },
          { label: 'المتبقي', fmt: function (v, r) { const rm = KX.round2(r.totals.total - (r.paid || 0)); return rm > 0 ? '<b class="num" style="color:var(--amber);">' + KX.fmt(rm) + '</b>' : '—'; }, cls: 'num' },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v || 'معتمد', v === 'معتمد' || !v ? 'green' : 'red'); } }
        ],
        rows: docs.slice(0, 150), emptyMsg: 'لا توجد مستندات على هذا الحساب بعد',
        onRow: function (d) { KX.App.navigate('doc_detail', d.id); }
      }) + '</div>'));

    root.appendChild(UI.el('<div class="card"><div class="card-title">سندات ' + (isCust ? 'القبض' : 'الصرف') + ' — اضغط أي سند لفتح تفاصيله</div>' +
      UI.table({
        columns: [
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'رقم السند', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'الخزينة', key: 'treasuryName' },
          { label: 'المبلغ', key: 'amount', fmt: function (v) { return '<b class="num">' + KX.money(v) + '</b>'; }, cls: 'num' },
          { label: 'البيان', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v || 'معتمد', v === 'معتمد' || !v ? 'green' : 'red'); } }
        ],
        rows: vchs.slice(0, 150), emptyMsg: 'لا توجد سندات على هذا الحساب بعد',
        onRow: function (v) { KX.App.navigate('voucher_detail', v.id); }
      }) + '</div>'));

    // شريط التحكم الكامل
    const acts = document.getElementById('pdActions');
    acts.appendChild(UI.el('<button class="btn btn-primary" id="pdStmt">📄 كشف حساب كامل</button>'));
    acts.appendChild(UI.el('<button class="btn btn-outline" id="pdCsv">⬇️ تصدير الحركات CSV</button>'));
    acts.appendChild(UI.el('<button class="btn btn-outline" id="pdEdit">✏️ تعديل البيانات</button>'));
    acts.appendChild(UI.el('<button class="btn btn-danger-soft" id="pdDel">🗑️ حذف الحساب</button>'));

    document.getElementById('pdStmt').onclick = go(isCust ? 'customer_statement' : 'supplier_statement', p.id);
    document.getElementById('pdCsv').onclick = function () {
      const KX_P = KX.Partners;
      KX_P.buildStatement(p.id).then(function (rows) {
        UI.csv('statement_' + p.code, ['التاريخ', 'المستند', 'الرقم', 'مدين', 'دائن', 'الرصيد'],
          rows.map(function (r) { return [r.date, r.label, r.no || '', r.debit || 0, r.credit || 0, r.balance]; }));
      });
    };
    document.getElementById('pdEdit').onclick = async function () {
      const v = await UI.formModal({
        title: 'تعديل بيانات: ' + p.name,
        fields: [
          { name: 'name', label: 'الاسم / اسم الشركة', type: 'text', required: true, value: p.name },
          { name: 'phone', label: 'الهاتف', type: 'text', value: p.phone || '' },
          { name: 'address', label: 'العنوان', type: 'text', value: p.address || '' },
          { name: 'taxNo', label: 'الرقم الضريبي', type: 'text', value: p.taxNo || '' },
          { name: 'creditLimit', label: 'حد الائتمان', type: 'number', value: p.creditLimit || 0, min: 0 },
          { name: 'active', label: 'الحساب نشط', type: 'checkbox', value: p.active !== false }
        ],
        submitLabel: 'حفظ التعديلات',
        onSubmit: async function (vv) {
          p.name = vv.name; p.phone = vv.phone || ''; p.address = vv.address || '';
          p.taxNo = vv.taxNo || ''; p.creditLimit = Number(vv.creditLimit) || 0; p.active = !!vv.active;
          await KX.DB.put('partners', p);
          await KX.DB.audit('partner_update', 'تعديل بيانات: ' + p.name);
          UI.toast('تم حفظ التعديلات', 'success');
          KX.App.navigate('partner_detail', p.id);
        }
      });
    };
    document.getElementById('pdDel').onclick = async function () {
      if (docs.length || vchs.length) { UI.toast('لا يمكن حذف حساب عليه حركات — احذف أو ألغِ مستنداته أولاً', 'error'); return; }
      const ok = await UI.confirm('حذف الحساب نهائياً؟', { danger: true });
      if (!ok) return;
      await KX.DB.del('partners', p.id);
      await KX.DB.audit('partner_delete', 'حذف حساب: ' + p.name);
      UI.toast('تم حذف الحساب', 'success');
      KX.App.navigate(backRoute);
    };
  };

  /* ============================================================
     PAGE: تفاصيل صنف — أرصدة، كارت صنف، مبيعاته ومشترياته
     ============================================================ */
  PAGES.product_detail = async function (root, id) {
    const s = await KX.DB.getSettings();
    const pr = await KX.DB.get('products', id);
    if (!pr) {
      root.appendChild(UI.el('<div class="card">' + UI.empty('🤷', 'الصنف غير موجود') + '<div style="margin-top:10px;">' + backBtn('products') + '</div></div>'));
      D.bindBack(root); return;
    }
    root.appendChild(UI.pageHeader(pr.name, '📦', 'ملف الصنف الكامل: الأرصدة، كارت الصنف، مبيعاته ومشترياته', backBtn('products', 'رجوع للأصناف')));

    const moves = (await KX.DB.byIndex('stockMoves', 'productId', pr.id)).sort(function (a, b) { return (a.date + a.id).localeCompare(b.date + b.id); });
    const whs = await KX.DB.all('warehouses');
    const whName = {}; whs.forEach(function (w) { whName[w.id] = w.name; });
    const cats = await KX.DB.all('categories');
    const cat = cats.find(function (c) { return c.id === pr.categoryId; });

    // مبيعات ومشتريات الصنف
    const salesAll = await KX.DB.all('salesDocs');
    const purchAll = await KX.DB.all('purchases');
    const itsSales = [];
    salesAll.forEach(function (d) {
      (d.lines || []).forEach(function (l) { if (l.productId === pr.id) itsSales.push({ doc: d, line: l }); });
    });
    const itsPurch = [];
    purchAll.forEach(function (d) {
      (d.lines || []).forEach(function (l) { if (l.productId === pr.id) itsPurch.push({ doc: d, line: l }); });
    });
    const soldQty = KX.sum(itsSales.filter(function (x) { return x.doc.kind !== 'order' && x.doc.kind !== 'quote' && x.doc.status !== 'ملغي'; }).map(function (x) { return x.line.qty; }));

    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('الرصيد الحالي', KX.fmt(pr.qtyAll || 0) + ' ' + KX.esc(pr.unit || ''), (pr.qtyAll || 0) <= (pr.minQty || 0) ? 'c-amber' : 'c-green', (pr.qtyAll || 0) <= (pr.minQty || 0) ? '⚠️ وصل لحد الطلب' : '') +
      UI.stat('متوسط التكلفة (WAC)', KX.money(pr.cost)) +
      UI.stat('سعر البيع', KX.money(pr.price), 'c-cyan', 'هامش: ' + KX.money(KX.round2((pr.price || 0) - (pr.cost || 0)))) +
      UI.stat('قيمة المخزون', KX.money(KX.round2((pr.qtyAll || 0) * (pr.cost || 0))), 'c-green') +
      UI.stat('إجمالي المباع', KX.fmt(soldQty) + ' ' + KX.esc(pr.unit || '')) +
      '</div>'));

    root.appendChild(UI.el('<div class="card">' +
      '<div class="card-title">بيانات الصنف</div>' + infoTable([
        ['الكود', '<b class="mono">' + KX.esc(pr.code) + '</b> &nbsp; ' + (pr.active === false ? UI.badge('موقوف', 'red') : UI.badge('نشط', 'green'))],
        ['الفئة', KX.esc(cat ? cat.name : '—')],
        ['الوحدة', KX.esc(pr.unit || 'قطعة')],
        ['حد الطلب', KX.fmt(pr.minQty || 0)],
        ['الباركود', KX.esc(pr.barcode || '—')],
        ['أُضيف في', KX.dateTimeAr(pr.createdAt)]
      ]) + '<div class="flex-row" style="margin-top:12px;" id="prActions"></div></div>'));

    // أرصدة المخازن
    const levels = whs.map(function (w) {
      const q = Number((pr.qty || {})[w.id]) || 0;
      return { name: w.name, qty: q };
    });
    root.appendChild(UI.el('<div class="card"><div class="card-title">أرصدة الصنف في المخازن</div>' +
      UI.table({
        columns: [
          { label: 'المخزن', key: 'name' },
          { label: 'الكمية', fmt: function (v, r) { return '<b class="num">' + KX.fmt(r.qty) + '</b> ' + KX.esc(pr.unit || ''); }, cls: 'num' },
          { label: 'القيمة', fmt: function (v, r) { return KX.money(KX.round2(r.qty * (pr.cost || 0))); }, cls: 'num' }
        ],
        rows: levels, emptyMsg: 'لا توجد مخازن'
      }) + '</div>'));

    // كارت الصنف
    root.appendChild(UI.el('<div class="card"><div class="card-title">كارت الصنف — كل الحركات (اضغط أي حركة لفتح إذنها المخزني)</div>' +
      UI.table({
        columns: [
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'النوع', fmt: function (v, r) { return KX.esc(MOVE_LABEL[r.kind] || r.kind); } },
          { label: 'الاتجاه', fmt: function (v, r) { return r.dir === 'in' ? UI.badge('وارد ⬆️', 'green') : UI.badge('منصرف ⬇️', 'amber'); } },
          { label: 'الكمية', key: 'qty', fmt: function (v) { return KX.fmt(v); }, cls: 'num' },
          { label: 'التكلفة', key: 'unitCost', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'القيمة', key: 'value', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
          { label: 'الرصيد بعد', key: 'balanceAfter', fmt: function (v) { return KX.fmt(v); }, cls: 'num' },
          { label: 'المرجع', key: 'ref', fmt: function (v) { return '<b class="mono">' + KX.esc(v || '—') + '</b>'; } },
          { label: 'المخزن', fmt: function (v, r) { return KX.esc(whName[r.warehouseId] || r.warehouseId); } }
        ],
        rows: moves.slice().reverse().slice(0, 200), emptyMsg: 'لا توجد حركات على هذا الصنف بعد',
        onRow: function (m) { KX.App.navigate('stock_voucher_detail', m.refId || ('ref~' + (m.ref || m.id))); }
      }) + '</div>'));

    // مبيعات الصنف
    root.appendChild(UI.el('<div class="card"><div class="card-title">مبيعات الصنف — اضغط أي فاتورة لفتح تفاصيلها</div>' +
      UI.table({
        columns: [
          { label: 'التاريخ', fmt: function (v, r) { return KX.dateAr(r.doc.date); } },
          { label: 'رقم الفاتورة', fmt: function (v, r) { return '<b class="mono">' + KX.esc(r.doc.no) + '</b>'; } },
          { label: 'العميل', fmt: function (v, r) { return KX.esc(r.doc.partnerName || '—'); } },
          { label: 'الكمية', fmt: function (v, r) { return KX.fmt(r.line.qty); }, cls: 'num' },
          { label: 'السعر', fmt: function (v, r) { return KX.money(r.line.price); }, cls: 'num' },
          { label: 'الإجمالي', fmt: function (v, r) { return '<b>' + KX.money(r.line.total) + '</b>'; }, cls: 'num' }
        ],
        rows: itsSales.slice(0, 100), emptyMsg: 'لم يُبع هذا الصنف بعد',
        onRow: function (x) { KX.App.navigate('doc_detail', x.doc.id); }
      }) + '</div>'));

    // مشتريات الصنف
    root.appendChild(UI.el('<div class="card"><div class="card-title">مشتريات الصنف — اضغط أي فاتورة لفتح تفاصيلها</div>' +
      UI.table({
        columns: [
          { label: 'التاريخ', fmt: function (v, r) { return KX.dateAr(r.doc.date); } },
          { label: 'رقم الفاتورة', fmt: function (v, r) { return '<b class="mono">' + KX.esc(r.doc.no) + '</b>'; } },
          { label: 'المورد', fmt: function (v, r) { return KX.esc(r.doc.partnerName || '—'); } },
          { label: 'الكمية', fmt: function (v, r) { return KX.fmt(r.line.qty); }, cls: 'num' },
          { label: 'سعر التوريد', fmt: function (v, r) { return KX.money(r.line.price); }, cls: 'num' },
          { label: 'الإجمالي', fmt: function (v, r) { return '<b>' + KX.money(r.line.total) + '</b>'; }, cls: 'num' }
        ],
        rows: itsPurch.slice(0, 100), emptyMsg: 'لم يُشترَ هذا الصنف بعد',
        onRow: function (x) { KX.App.navigate('doc_detail', x.doc.id); }
      }) + '</div>'));

    // شريط التحكم الكامل
    const acts = document.getElementById('prActions');
    acts.appendChild(UI.el('<button class="btn btn-outline" id="prCardCsv">⬇️ تصدير كارت الصنف CSV</button>'));
    acts.appendChild(UI.el('<button class="btn btn-outline" id="prCardPrint">🖨️ طباعة كارت الصنف</button>'));
    acts.appendChild(UI.el('<button class="btn btn-primary" id="prEdit">✏️ تعديل بيانات الصنف</button>'));
    acts.appendChild(UI.el('<button class="btn btn-danger-soft" id="prDel">🗑️ حذف الصنف</button>'));

    document.getElementById('prCardCsv').onclick = function () {
      UI.csv('stock_card_' + pr.code, ['التاريخ', 'النوع', 'الاتجاه', 'الكمية', 'التكلفة', 'القيمة', 'الرصيد بعد', 'المرجع', 'المخزن', 'البيان'],
        moves.map(function (m) { return [m.date, MOVE_LABEL[m.kind] || m.kind, m.dir === 'in' ? 'وارد' : 'منصرف', m.qty, m.unitCost, m.value, m.balanceAfter, m.ref || '', whName[m.warehouseId] || m.warehouseId, m.note || '']; }));
    };
    document.getElementById('prCardPrint').onclick = function () {
      UI.printDoc('كارت صنف — ' + pr.name,
        '<div class="meta"><span>الكود: <b>' + KX.esc(pr.code) + '</b></span><span>الوحدة: <b>' + KX.esc(pr.unit || '') + '</b></span><span>الرصيد: <b>' + KX.fmt(pr.qtyAll || 0) + '</b></span><span>التكلفة: <b>' + KX.fmt(pr.cost) + '</b></span></div>' +
        '<table><thead><tr><th>التاريخ</th><th>النوع</th><th>وارد</th><th>منصرف</th><th>الرصيد بعد</th><th>المرجع</th></tr></thead><tbody>' +
        moves.map(function (m) { return '<tr><td>' + m.date + '</td><td>' + KX.esc(MOVE_LABEL[m.kind] || m.kind) + '</td><td>' + (m.dir === 'in' ? KX.fmt(m.qty) : '—') + '</td><td>' + (m.dir === 'out' ? KX.fmt(m.qty) : '—') + '</td><td>' + KX.fmt(m.balanceAfter) + '</td><td>' + KX.esc(m.ref || '') + '</td></tr>'; }).join('') +
        '</tbody></table>', { settings: s });
    };
    document.getElementById('prEdit').onclick = async function () {
      await UI.formModal({
        title: 'تعديل الصنف: ' + pr.name,
        fields: [
          { name: 'name', label: 'اسم الصنف', type: 'text', required: true, value: pr.name },
          { name: 'code', label: 'الكود', type: 'text', value: pr.code },
          { name: 'price', label: 'سعر البيع', type: 'number', value: pr.price, min: 0, step: 0.01 },
          { name: 'minQty', label: 'حد الطلب', type: 'number', value: pr.minQty || 0, min: 0 },
          { name: 'unit', label: 'الوحدة', type: 'text', value: pr.unit || 'قطعة' },
          { name: 'barcode', label: 'الباركود', type: 'text', value: pr.barcode || '' },
          { name: 'active', label: 'الصنف نشط', type: 'checkbox', value: pr.active !== false }
        ],
        submitLabel: 'حفظ التعديلات',
        onSubmit: async function (vv) {
          pr.name = vv.name; pr.code = vv.code || pr.code; pr.price = Number(vv.price) || 0;
          pr.minQty = Number(vv.minQty) || 0; pr.unit = vv.unit || pr.unit; pr.barcode = vv.barcode || '';
          pr.active = !!vv.active;
          await KX.DB.put('products', pr);
          await KX.DB.audit('product_update', 'تعديل صنف: ' + pr.name);
          UI.toast('تم حفظ التعديلات (التكلفة تُدار تلقائياً بنظام WAC من حركات الشراء)', 'success');
          KX.App.navigate('product_detail', pr.id);
        }
      });
    };
    document.getElementById('prDel').onclick = async function () {
      if (moves.length) { UI.toast('لا يمكن حذف صنف عليه حركات مخزنية — استخدم إيقافه من التعديل بدلاً من ذلك', 'error'); return; }
      const ok = await UI.confirm('حذف الصنف نهائياً؟', { danger: true });
      if (!ok) return;
      await KX.DB.del('products', pr.id);
      await KX.DB.audit('product_delete', 'حذف صنف: ' + pr.name);
      UI.toast('تم حذف الصنف', 'success');
      KX.App.navigate('products');
    };
  };

  /* ============================================================
     PAGE: تفاصيل موظف — بياناته وحضوره وإجازاته
     ============================================================ */
  PAGES.employee_detail = async function (root, id) {
    const s = await KX.DB.getSettings();
    const em = await KX.DB.get('employees', id);
    if (!em) {
      root.appendChild(UI.el('<div class="card">' + UI.empty('🤷', 'ملف الموظف غير موجود') + '<div style="margin-top:10px;">' + backBtn('employees') + '</div></div>'));
      D.bindBack(root); return;
    }
    root.appendChild(UI.pageHeader(em.name, '👔', 'ملف الموظف الكامل: البيانات، الحضور، والإجازات', backBtn('employees', 'رجوع للموظفين')));

    const att = (await KX.DB.byIndex('attendance', 'employeeId', em.id)).sort(function (a, b) { return b.date.localeCompare(a.date); });
    const lvs = (await KX.DB.byIndex('leaves', 'employeeId', em.id)).sort(function (a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); });
    const presentDays = att.filter(function (r) { return r.status === 'حاضر' || r.status === 'متأخر'; }).length;
    const absentDays = att.filter(function (r) { return r.status === 'غائب'; }).length;
    const gross = (em.basic || 0) + (em.housing || 0) + (em.transport || 0);

    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('الراتب الأساسي', KX.money(em.basic), 'c-cyan') +
      UI.stat('البدلات', KX.money((em.housing || 0) + (em.transport || 0))) +
      UI.stat('الإجمالي الشهري', KX.money(gross), 'c-green') +
      UI.stat('أيام الحضور المسجلة', KX.num(presentDays), 'c-green', 'غائب: ' + absentDays + ' يوم') +
      '</div>'));

    root.appendChild(UI.el('<div class="card">' +
      '<div class="card-title">بيانات الموظف</div>' + infoTable([
        ['الكود', '<b class="mono">' + KX.esc(em.code) + '</b> &nbsp; ' + UI.badge(em.status || 'نشط', em.status === 'نشط' || !em.status ? 'green' : 'red')],
        ['القسم', KX.esc(em.dept || '—')],
        ['المسمى الوظيفي', KX.esc(em.jobTitle || '—')],
        ['تاريخ التعيين', KX.dateAr(em.hireDate)],
        ['الهاتف', KX.esc(em.phone || '—')],
        ['الرقم التأميني', KX.esc(em.insuranceNo || '—')],
        ['بدل السكن', KX.money(em.housing || 0)],
        ['بدل الانتقال', KX.money(em.transport || 0)]
      ]) + '<div class="flex-row" style="margin-top:12px;" id="ed2Actions"></div></div>'));

    root.appendChild(UI.el('<div class="card"><div class="card-title">سجل حضور وانصراف الموظف (آخر 60 سجل)</div>' +
      UI.table({
        columns: [
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, { 'حاضر': 'green', 'غائب': 'red', 'متأخر': 'amber', 'إجازة': 'blue' }[v] || 'gray'); } },
          { label: 'الحضور', key: 'checkIn', fmt: function (v) { return v || '—'; } },
          { label: 'الانصراف', key: 'checkOut', fmt: function (v) { return v || '—'; } },
          { label: 'ملاحظة', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } }
        ],
        rows: att.slice(0, 60), emptyMsg: 'لا توجد سجلات حضور لهذا الموظف'
      }) + '</div>'));

    root.appendChild(UI.el('<div class="card"><div class="card-title">إجازات الموظف</div>' +
      UI.table({
        columns: [
          { label: 'النوع', key: 'type', fmt: function (v) { return UI.badge(v, 'blue'); } },
          { label: 'من', key: 'from', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'إلى', key: 'to', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'الأيام', key: 'days', fmt: function (v) { return KX.num(v); }, cls: 'num' },
          { label: 'مدفوعة', key: 'paid', fmt: function (v) { return v ? UI.badge('نعم', 'green') : UI.badge('بدون راتب', 'amber'); } },
          { label: 'السبب', key: 'reason', fmt: function (v) { return KX.esc(v || '—'); } }
        ],
        rows: lvs.slice(0, 50), emptyMsg: 'لا توجد إجازات مسجلة'
      }) + '</div>'));

    const acts = document.getElementById('ed2Actions');
    acts.appendChild(UI.el('<button class="btn btn-outline" id="empCsv">⬇️ تصدير سجل الحضور CSV</button>'));
    acts.appendChild(UI.el('<button class="btn btn-primary" id="empPrint">🖨️ طباعة ملف الموظف</button>'));
    document.getElementById('empCsv').onclick = function () {
      UI.csv('attendance_' + em.code, ['التاريخ', 'الحالة', 'الحضور', 'الانصراف', 'ملاحظة'],
        att.map(function (r) { return [r.date, r.status, r.checkIn || '', r.checkOut || '', r.note || '']; }));
    };
    document.getElementById('empPrint').onclick = function () {
      UI.printDoc('ملف موظف — ' + em.name,
        '<table class="totals" style="width:85%;margin:10px auto;"><tbody>' +
        '<tr><td class="lbl">الكود</td><td>' + KX.esc(em.code) + '</td></tr>' +
        '<tr><td class="lbl">القسم</td><td>' + KX.esc(em.dept || '—') + '</td></tr>' +
        '<tr><td class="lbl">المسمى الوظيفي</td><td>' + KX.esc(em.jobTitle || '—') + '</td></tr>' +
        '<tr><td class="lbl">تاريخ التعيين</td><td>' + em.hireDate + '</td></tr>' +
        '<tr><td class="lbl">الراتب الأساسي</td><td>' + KX.fmt(em.basic) + '</td></tr>' +
        '<tr><td class="lbl grand">الإجمالي الشهري</td><td class="grand">' + KX.fmt(gross) + ' ' + KX.esc(s.currency) + '</td></tr>' +
        '</tbody></table>', { settings: s });
    };
  };

  /* ============================================================
     PAGE: تفاصيل مصروف
     ============================================================ */
  PAGES.expense_detail = async function (root, id) {
    const s = await KX.DB.getSettings();
    const ex = await KX.DB.get('expenses', id);
    if (!ex) {
      root.appendChild(UI.el('<div class="card">' + UI.empty('🤷', 'المصروف غير موجود') + '<div style="margin-top:10px;">' + backBtn('expenses') + '</div></div>'));
      D.bindBack(root); return;
    }
    root.appendChild(UI.pageHeader('مصروف ' + ex.no, '💸', 'مصروف تشغيلي مرتبط بقيد صرف تلقائي', backBtn('expenses', 'رجوع للمصروفات')));
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('المبلغ', KX.money(ex.amount), 'c-red') +
      UI.stat('التاريخ', KX.dateAr(ex.date)) +
      '</div>'));
    root.appendChild(UI.el('<div class="card">' +
      '<div class="card-title">بيانات المصروف</div>' + infoTable([
        ['الرقم', '<b class="mono">' + KX.esc(ex.no) + '</b>'],
        ['التاريخ', KX.dateAr(ex.date)],
        ['الحساب المحاسبي', '<b class="mono">' + KX.esc(ex.accCode) + '</b> ' + KX.esc(ex.accName || '')],
        ['المستفيد', KX.esc(ex.beneficiary || '—')],
        ['الخزينة / البنك', KX.esc(ex.treasuryName || '—')],
        ['البيان', KX.esc(ex.note || '—')],
        ['سُجل في', KX.dateTimeAr(ex.createdAt)]
      ]) + '<div class="flex-row" style="margin-top:12px;" id="edActions"></div></div>'));
    if (ex.journalId) {
      const jr = await KX.DB.get('journal', ex.journalId);
      if (jr) {
        root.appendChild(UI.el('<div class="card"><div class="card-title">القيد المحاسبي</div>' + infoTable([
          ['رقم القيد', '<b class="mono">' + KX.esc(jr.no) + '</b>'],
          ['الإجراء', '<button class="btn btn-outline btn-sm" id="edJr">📋 عرض القيد</button>']
        ]) + '</div>'));
        document.getElementById('edJr').onclick = go('journal_detail', jr.id);
      }
    }
    const acts = document.getElementById('edActions');
    acts.appendChild(UI.el('<button class="btn btn-primary" id="edPrint">🖨️ طباعة إيصال المصروف</button>'));
    acts.appendChild(UI.el('<button class="btn btn-outline" id="edCsv">⬇️ تصدير CSV</button>'));
    if (KX.can('expenses')) acts.appendChild(UI.el('<button class="btn btn-danger-soft" id="edDel">🗑️ حذف المصروف (عكس القيد وإعادة المبلغ)</button>'));
    document.getElementById('edPrint').onclick = function () {
      UI.printDoc('إيصال مصروف ' + ex.no,
        '<div class="meta"><span>الرقم: <b>' + KX.esc(ex.no) + '</b></span><span>التاريخ: <b>' + ex.date + '</b></span></div>' +
        '<table class="totals" style="width:70%;margin:14px auto;"><tbody>' +
        '<tr><td class="lbl grand">المبلغ المصروف</td><td class="grand">' + KX.fmt(ex.amount) + ' ' + KX.esc(s.currency) + '</td></tr>' +
        '<tr><td class="lbl">بند المصروف</td><td>' + KX.esc(ex.accName || '') + ' (' + KX.esc(ex.accCode) + ')</td></tr>' +
        '<tr><td class="lbl">المستفيد</td><td>' + KX.esc(ex.beneficiary || '—') + '</td></tr>' +
        '<tr><td class="lbl">دُفع من</td><td>' + KX.esc(ex.treasuryName || '—') + '</td></tr>' +
        '<tr><td class="lbl">البيان</td><td>' + KX.esc(ex.note || '—') + '</td></tr></tbody></table>' +
        (s.printCfg && s.printCfg.showSign ? '<div class="sign"><span>المستلم: ..................</span><span>الصرف: ..................</span></div>' : ''),
        { settings: s });
    };
    document.getElementById('edCsv').onclick = function () {
      UI.csv('expense_' + ex.no, ['الرقم', 'التاريخ', 'الحساب', 'المستفيد', 'الخزينة', 'المبلغ', 'البيان'],
        [[ex.no, ex.date, (ex.accCode + ' ' + (ex.accName || '')), ex.beneficiary || '', ex.treasuryName || '', ex.amount, ex.note || '']]);
    };
    const delBtn = document.getElementById('edDel');
    if (delBtn) {
      delBtn.onclick = async function () {
        const ok = await UI.confirm('حذف المصروف سينشئ قيداً عكسياً ويعيد المبلغ للخزينة ثم يحذف السجل. متابعة؟', { danger: true });
        if (!ok) return;
        try {
          if (ex.journalId) await KX.Acc.reverse(ex.journalId, 'حذف مصروف ' + ex.no);
          if (ex.treasuryId) await KX.Acc.adjustTreasury(ex.treasuryId, ex.amount);
          await KX.DB.del('expenses', ex.id);
          await KX.DB.audit('expense_delete', 'حذف مصروف ' + ex.no + ' بمبلغ ' + ex.amount);
          UI.toast('تم حذف المصروف وعكس أثره', 'success');
          KX.App.navigate('expenses');
        } catch (e) { UI.toast(e.message, 'error'); }
      };
    }
  };
})();
