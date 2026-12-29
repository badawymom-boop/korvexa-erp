/* ============================================================================
   Korvexa Cloud ERP v14.0 — Production Purchases & Returns Engine
   Full Replacement: Auto-syncs Purchase Bills & Returns to PostgreSQL Cloud
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const Purch = (KX.Purchases = {});
  const PAGES = KX.pages;
  const UI = KX.UI;

  /* ============================================================
     ENGINE
     ============================================================ */
  Purch.create = async function (data) {
    const s = await KX.DB.getSettings();
    const isReturn = data.kind === 'return';
    const prefix = isReturn ? 'pret' : 'purchase';

    const lines = [];
    for (const l of (data.lines || [])) {
      const p = await KX.DB.get('products', l.productId);
      if (!p) throw new Error('صنف غير موجود في سطر الفاتورة');
      const qty = Number(l.qty), price = Number(l.price);
      if (!(qty > 0) || price < 0) throw new Error('كمية أو سعر غير صحيح للصنف: ' + p.name);
      const gross = qty * price;
      const disc = gross * (Number(l.disc) || 0) / 100;
      lines.push({
        productId: p.id,
        productName: p.name,
        unit: p.unit,
        qty: qty,
        price: price,
        disc: Number(l.disc) || 0,
        total: KX.round2(gross - disc)
      });
    }
    if (!lines.length) throw new Error('أضف صنفاً واحداً على الأقل');
    if (!data.partnerId) throw new Error('اختر المورد');

    const totals = KX.calcDoc(lines, s.taxRate, !!data.applyTax);
    const supplier = await KX.DB.get('partners', data.partnerId);
    if (!supplier) throw new Error('المورد غير موجود');
    const paid = data.payType === 'cash' ? totals.total : KX.round2(Number(data.paid) || 0);
    if (data.payType === 'partial' && paid <= 0) throw new Error('أدخل المبلغ المدفوع للسداد الجزئي');

    const seq = await KX.DB.nextNo(prefix);
    const doc = {
      id: KX.uid('pu'),
      kind: data.kind,
      no: (s.prefixes[prefix] || 'PUR-') + String((s.nextSeq[prefix] || 1001) + seq - 1),
      date: data.date || KX.today(),
      partnerId: supplier.id,
      partnerName: supplier.name,
      warehouseId: data.warehouseId || ((await KX.DB.all('warehouses'))[0] || {}).id,
      lines: lines,
      payType: data.payType || 'credit',
      paid: paid,
      treasuryId: data.treasuryId || null,
      applyTax: !!data.applyTax,
      taxRate: s.taxRate,
      totals: totals,
      status: 'معتمد',
      note: data.note || '',
      createdAt: KX.now(),
      createdBy: (KX.session && KX.session.username) || 'نظام'
    };

    let cogsValue = 0;
    if (!isReturn) {
      for (const l of lines) {
        await KX.Inventory.moveIn({
          productId: l.productId,
          warehouseId: doc.warehouseId,
          qty: l.qty,
          unitCost: KX.round2(l.price * (1 - l.disc / 100)),
          kind: 'purchase',
          ref: doc.no,
          refId: doc.id,
          date: doc.date,
          note: 'توريد ' + doc.no
        });
        cogsValue += l.total;
      }
    } else {
      const s2 = await KX.DB.getSettings();
      for (const l of lines) {
        const avail = await KX.Inventory.levelOf(l.productId, doc.warehouseId);
        if (l.qty > avail && !s2.allowNegativeStock) {
          throw new Error('الكمية غير كافية لمرتجع الشراء للصنف "' + l.productName + '"');
        }
        const r = await KX.Inventory.moveOut({
          productId: l.productId,
          warehouseId: doc.warehouseId,
          qty: l.qty,
          kind: 'pret',
          ref: doc.no,
          refId: doc.id,
          date: doc.date,
          note: 'مرتجع شراء ' + doc.no
        });
        cogsValue += r.cogs;
      }
    }

    const treasury = doc.treasuryId ? await KX.DB.get('treasuries', doc.treasuryId) : null;
    const cashAcc = treasury ? treasury.accountCode : '1101';
    const jrLines = [];
    if (!isReturn) {
      jrLines.push({ code: '1104', debit: totals.net, credit: 0 });
      if (totals.tax > 0) jrLines.push({ code: '2104', debit: totals.tax, credit: 0 });
      if (paid > 0) jrLines.push({ code: cashAcc, debit: 0, credit: paid });
      const apPart = KX.round2(totals.total - paid);
      if (apPart > 0) jrLines.push({ code: '2101', debit: 0, credit: apPart });
    } else {
      jrLines.push({ code: '2101', debit: totals.total, credit: 0 });
      jrLines.push({ code: '1104', debit: 0, credit: cogsValue });
      const vatPart = KX.round2(totals.total - cogsValue);
      if (vatPart > 0) jrLines.push({ code: '2104', debit: 0, credit: vatPart });
    }
    const entry = await KX.Acc.post({
      date: doc.date,
      ref: doc.no,
      memo: (isReturn ? 'مرتجع شراء' : 'فاتورة شراء') + ' ' + doc.no + ' — ' + supplier.name,
      source: data.kind,
      sourceId: doc.id,
      lines: jrLines
    });
    doc.journalId = entry.id;

    if (paid > 0 && treasury) await KX.Acc.adjustTreasury(treasury.id, isReturn ? paid : -paid);
    await KX.Acc.adjustPartner(supplier.id, isReturn ? -totals.total : (totals.total - paid));

    await KX.DB.put('purchases', doc);
    await KX.DB.audit('purchase_doc', (isReturn ? 'مرتجع شراء' : 'فاتورة شراء') + ' ' + doc.no + ' بقيمة ' + totals.total);

    // Sync Purchase Bill / Return to PostgreSQL Cloud
    if (KX.Cloud && KX.Cloud.pushInvoice) {
      KX.Cloud.pushInvoice(doc, isReturn ? 'purchase_return' : 'purchase').catch(function () {});
    }

    return doc;
  };

  Purch.cancel = async function (docId, reason) {
    const doc = await KX.DB.get('purchases', docId);
    if (!doc) throw new Error('المستند غير موجود');
    if (doc.status === 'ملغي') throw new Error('المستند ملغي بالفعل');
    const isReturn = doc.kind === 'return';
    if (!isReturn) {
      for (const l of doc.lines) {
        const avail = await KX.Inventory.levelOf(l.productId, doc.warehouseId);
        if (l.qty > avail) throw new Error('لا يمكن الإلغاء: الكمية مصروفة بالفعل للصنف "' + l.productName + '"');
        await KX.Inventory.moveOut({
          productId: l.productId,
          warehouseId: doc.warehouseId,
          qty: l.qty,
          kind: 'pret',
          ref: 'CANCEL-' + doc.no,
          refId: doc.id,
          note: 'إلغاء ' + doc.no
        });
      }
    } else {
      const p = await KX.DB.get('products', doc.lines[0].productId);
      for (const l of doc.lines) {
        await KX.Inventory.moveIn({
          productId: l.productId,
          warehouseId: doc.warehouseId,
          qty: l.qty,
          unitCost: p ? p.cost : 0,
          kind: 'purchase',
          ref: 'CANCEL-' + doc.no,
          refId: doc.id,
          note: 'إلغاء مرتجع ' + doc.no
        });
      }
    }
    if (doc.journalId) await KX.Acc.reverse(doc.journalId, 'إلغاء مستند شراء ' + doc.no);
    if (doc.paid > 0 && doc.treasuryId) await KX.Acc.adjustTreasury(doc.treasuryId, isReturn ? -doc.paid : doc.paid);
    await KX.Acc.adjustPartner(doc.partnerId, isReturn ? doc.totals.total : -(doc.totals.total - doc.paid));
    doc.status = 'ملغي';
    doc.cancelReason = reason || '';
    await KX.DB.put('purchases', doc);
    await KX.DB.audit('purchase_cancel', 'إلغاء مستند شراء ' + doc.no);

    if (KX.Cloud && KX.Cloud.getTenantId && KX.Cloud.getTenantId()) {
      KX.Cloud.table('invoices').update(
        '?tenant_id=eq.' + KX.Cloud.getTenantId() + '&invoice_number=eq.' + encodeURIComponent(doc.no),
        { status: 'cancelled' }
      ).catch(function () {});
    }
  };
  /* ============================================================
     PAGE: Purchases list
     ============================================================ */
  function purchListPage(kind) {
    return async function (root) {
      const s = await KX.DB.getSettings();
      const docs = (await KX.DB.all('purchases')).filter(function (d) { return d.kind === kind; });
      docs.sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
      const ok = docs.filter(function (d) { return d.status === 'معتمد'; });
      const title = kind === 'purchase' ? 'سجل فواتير الشراء' : 'مرتجعات المشتريات (إشعار مدين)';
      const icon = kind === 'purchase' ? '🚚' : '↩️';
      root.appendChild(UI.pageHeader(title, icon, kind === 'purchase' ? 'كل فواتير التوريد — المخزون والتكلفة تتحدث تلقائياً' : 'المرتجعات للموردين مع عكس الأثر محاسبياً ومخزنياً',
        '<button class="btn btn-primary" id="puNew">+ جديد</button>'));

      root.appendChild(UI.el('<div class="kpi-row">' +
        UI.stat('عدد المستندات', KX.num(ok.length)) +
        UI.stat('إجمالي المشتريات', KX.money(KX.sum(ok.map(function (d) { return d.totals.total; }))), 'c-cyan') +
        UI.stat('المدفوع للموردين', KX.money(KX.sum(ok.map(function (d) { return d.paid; }))), 'c-green') +
        UI.stat('مستحق للموردين', KX.money(KX.sum(ok.map(function (d) { return d.totals.total - d.paid; }))), 'c-amber') +
        '</div>'));

      const card = UI.el('<div class="card"><div class="filters">' +
        '<div class="form-group"><label>من تاريخ</label><input type="date" class="form-control" id="puFrom"></div>' +
        '<div class="form-group"><label>إلى تاريخ</label><input type="date" class="form-control" id="puTo"></div>' +
        '<div class="form-group" style="min-width:190px;"><label>بحث</label><input class="form-control" id="puQ" placeholder="رقم / مورد"></div>' +
        '</div><div id="puTable"></div></div>');
      root.appendChild(card);

      function render() {
        const from = document.getElementById('puFrom').value, to = document.getElementById('puTo').value;
        const q = (document.getElementById('puQ').value || '').trim().toLowerCase();
        const list = docs.filter(function (d) {
          if (from && d.date < from) return false;
          if (to && d.date > to) return false;
          if (q && !(d.no + ' ' + d.partnerName).toLowerCase().includes(q)) return false;
          return true;
        });
        document.getElementById('puTable').innerHTML = UI.table({
          columns: [
            { label: 'الرقم', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
            { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
            { label: 'المورد', key: 'partnerName' },
            { label: 'السداد', key: 'payType', fmt: function (v) { return UI.badge({ cash: 'نقدي', credit: 'آجل', partial: 'جزئي' }[v] || v, { cash: 'green', credit: 'amber', partial: 'blue' }[v] || 'gray'); } },
            { label: 'الإجمالي', key: 'totals', fmt: function (v) { return '<b>' + KX.money(v.total) + '</b>'; }, cls: 'num' },
            { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, v === 'معتمد' ? 'green' : 'red'); } },
            { label: 'إجراء', fmt: function (v, r) { return '<button class="btn btn-outline btn-sm" data-v="' + r.id + '">👁️</button>' + (r.status === 'معتمد' ? ' <button class="btn btn-danger-soft btn-sm" data-x="' + r.id + '">إلغاء</button>' : ''); } }
          ],
          rows: list.slice(0, 200), emptyMsg: 'لا توجد مستندات شراء بعد',
          onRow: function (r) { KX.App.navigate('doc_detail', r.id); }
        });
        root.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { viewPurch(docs.find(function (d) { return d.id === b.getAttribute('data-v'); }), s); }; });
        root.querySelectorAll('[data-x]').forEach(function (b) {
          b.onclick = async function () {
            const ok2 = await UI.confirm('الإلغاء سينشئ قيداً عكسياً ويعيد الكميات (إن أمكن). متابعة؟', { danger: true });
            if (!ok2) return;
            try { await Purch.cancel(b.getAttribute('data-x')); UI.toast('تم الإلغاء', 'success'); KX.App.refresh(); }
            catch (e) { UI.toast(e.message, 'error'); }
          };
        });
      }
      ['puFrom', 'puTo', 'puQ'].forEach(function (id) {
        const el = document.getElementById(id); el.oninput = render; el.onchange = render;
      });
      render();
      root.appendChild(UI.reportBar(
        function () {
          UI.csv('purchases', ['الرقم', 'التاريخ', 'المورد', 'السداد', 'الإجمالي', 'المدفوع', 'الحالة'],
            docs.map(function (d) { return [d.no, d.date, d.partnerName, d.payType, d.totals.total, d.paid || 0, d.status]; }));
        },
        null
      ));
      document.getElementById('puNew').onclick = function () { KX.App.navigate(kind === 'purchase' ? 'new_purchase' : 'new_purchase_return'); };
    };
  }

  async function viewPurch(doc, settings) {
    const isReturn = doc.kind === 'return';
    let html = '<div class="meta" style="margin-bottom:10px;">' +
      '<span>المستند: <b class="mono">' + KX.esc(doc.no) + '</b></span><span>التاريخ: <b>' + KX.dateAr(doc.date) + '</b></span>' +
      '<span>المورد: <b>' + KX.esc(doc.partnerName) + '</b></span><span>' + UI.badge(doc.status, doc.status === 'معتمد' ? 'green' : 'red') + '</span></div>' +
      UI.table({
        columns: [
          { label: 'الصنف', key: 'productName' },
          { label: 'الكمية', fmt: function (v, r) { return KX.fmt(r.qty) + ' ' + r.unit; }, cls: 'num' },
          { label: 'السعر', key: 'price', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'خصم %', key: 'disc', fmt: function (v) { return v || '—'; } },
          { label: 'الإجمالي', key: 'total', fmt: function (v) { return KX.money(v); }, cls: 'num' }
        ],
        rows: doc.lines
      }) +
      '<div style="margin-top:12px;font-weight:800;">الإجمالي: ' + KX.money(doc.totals.total) + (doc.applyTax ? ' (شامل ض.ق.م ' + doc.taxRate + '%)' : '') + ' — مدفوع: ' + KX.money(doc.paid) + '</div>';
    const m = UI.modal({ title: (isReturn ? '↩️ مرتجع شراء' : '🚚 فاتورة شراء') + ' ' + doc.no, wide: true, body: html, footer: true });
    const print = UI.el('<button class="btn btn-primary">🖨️ طباعة</button>');
    print.onclick = function () {
      const body = '<div class="meta"><span>رقم المستند: <b>' + KX.esc(doc.no) + '</b></span><span>التاريخ: <b>' + doc.date + '</b></span><span>المورد: <b>' + KX.esc(doc.partnerName) + '</b></span></div>' +
        '<table><thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>' +
        doc.lines.map(function (l, i) { return '<tr><td>' + (i + 1) + '</td><td>' + KX.esc(l.productName) + '</td><td>' + KX.fmt(l.qty) + '</td><td>' + KX.fmt(l.price) + '</td><td>' + KX.fmt(l.total) + '</td></tr>'; }).join('') +
        '</tbody><tfoot><tr><td colspan="4">الإجمالي النهائي</td><td>' + KX.fmt(doc.totals.total) + '</td></tr></tfoot></table>';
      UI.printDoc((isReturn ? 'مرتجع شراء' : 'فاتورة شراء') + ' ' + doc.no, body, { settings: settings });
    };
    m.foot.appendChild(print);
  }

  PAGES.purchases = purchListPage('purchase');
  PAGES.purchase_returns = purchListPage('return');

  /* ============================================================
     Shared purchase editor
     ============================================================ */
  Purch.editor = async function (root, kind) {
    const s = await KX.DB.getSettings();
    const isReturn = kind === 'return';
    const suppliers = (await KX.DB.byIndex('partners', 'kind', 'supplier')).filter(function (p) { return p.active !== false; });
    const whs = await KX.DB.all('warehouses');
    const treasuries = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const prods = (await KX.DB.all('products')).filter(function (p) { return p.active !== false; });

    root.appendChild(UI.pageHeader(isReturn ? 'إنشاء مرتجع مشتريات' : 'إنشاء فاتورة شراء (توريد متعدد الأصناف)', isReturn ? '↩️' : '🚚', 'إدخال الكميات وتكاليف الشراء — يحدث المخزون وWAC والقيود تلقائياً'));

    const card = UI.el(
      '<div class="card">' +
        '<div class="form-grid" style="margin-bottom:16px;">' +
          '<div class="form-group"><label>المورد *</label><select class="form-control" id="peSup"><option value="">— اختر المورد —</option>' +
          suppliers.map(function (c) { return '<option value="' + c.id + '">' + KX.esc(c.name) + ' (' + KX.fmt(c.balance || 0) + ')</option>'; }).join('') + '</select></div>' +
          '<div class="form-group"><label>التاريخ</label><input type="date" class="form-control" id="peDate" value="' + KX.today() + '"></div>' +
          '<div class="form-group"><label>المخزن</label><select class="form-control" id="peWh">' +
          whs.map(function (w) { return '<option value="' + w.id + '">' + KX.esc(w.name) + '</option>'; }).join('') + '</select></div>' +
        '</div>' +
        '<div class="card-title">أصناف الفاتورة <button class="btn btn-outline btn-sm" id="peAddLine">+ إضافة سطر</button></div>' +
        '<div class="table-wrap"><table class="kx-table"><thead><tr>' +
        '<th style="width:36%;">الصنف</th><th style="width:100px;">الكمية</th><th style="width:130px;">سعر التكلفة</th><th style="width:90px;">خصم %</th><th style="width:130px;">الإجمالي</th><th style="width:44px;"></th>' +
        '</tr></thead><tbody id="peLines"></tbody></table></div>' +
        '<div class="form-grid" style="margin-top:14px;">' +
        '<div class="form-group"><label>طريقة السداد</label><select class="form-control" id="pePay"><option value="credit">آجل للمورد</option><option value="cash">نقدي (مدفوع بالكامل)</option><option value="partial">دفعة مقدمة + آجل</option></select></div>' +
        '<div class="form-group"><label>المدفوع الآن</label><input type="number" class="form-control num" id="pePaid" value="0" min="0" step="0.01"></div>' +
        '<div class="form-group"><label>الخزينة / البنك</label><select class="form-control" id="peTr">' +
        treasuries.map(function (t) { return '<option value="' + t.id + '">' + KX.esc(t.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="form-group"><label>&nbsp;</label><label class="check-line"><input type="checkbox" id="peTax"' + (s.taxRate > 0 ? ' checked' : '') + '> ض.ق.م مشتريات (' + s.taxRate + '%)</label></div></div>' +
        '<div style="margin-top:14px;background:#f8fafc;border-radius:10px;padding:12px 16px;display:flex;gap:22px;flex-wrap:wrap;font-weight:700;" id="peTotals"></div>' +
        '<div class="form-group" style="margin-top:10px;"><label>ملاحظات</label><input class="form-control" id="peNote"></div>' +
        '<div class="flex-row" style="margin-top:14px;"><button class="btn btn-primary" id="peSave">💾 حفظ واعتماد</button><button class="btn btn-outline" id="peBack">رجوع</button></div>' +
      '</div>');
    root.appendChild(card);

    const tbody = card.querySelector('#peLines');
    function addLine() {
      const tr = document.createElement('tr');
      const opts = prods.map(function (p) { return '<option value="' + p.id + '" data-cost="' + p.cost + '">' + KX.esc(p.name) + '</option>'; }).join('');
      tr.innerHTML = '<td><select class="form-control lP"><option value="">— اختر الصنف —</option>' + opts + '</select></td>' +
        '<td><input type="number" class="form-control num lQ" min="0.01" step="0.01" value="1"></td>' +
        '<td><input type="number" class="form-control num lPr" min="0" step="0.01" value="0"></td>' +
        '<td><input type="number" class="form-control num lD" min="0" max="100" step="0.1" value="0"></td>' +
        '<td class="num lT" style="font-weight:800;">0.00</td>' +
        '<td><button class="btn btn-danger-soft btn-icon lDel">🗑️</button></td>';
      tr.querySelector('.lDel').onclick = function () { tr.remove(); recalc(); };
      tr.querySelector('.lP').onchange = function () {
        const op = tr.querySelector('.lP option:checked');
        if (op) tr.querySelector('.lPr').value = op.getAttribute('data-cost') || 0;
        recalc();
      };
      tr.querySelectorAll('input').forEach(function (inp) { inp.oninput = recalc; });
      tbody.appendChild(tr);
      recalc();
    }
    function collect() {
      const out = [];
      tbody.querySelectorAll('tr').forEach(function (tr) {
        const pid = tr.querySelector('.lP').value;
        if (!pid) return;
        out.push({ productId: pid, qty: Number(tr.querySelector('.lQ').value || 0), price: Number(tr.querySelector('.lPr').value || 0), disc: Number(tr.querySelector('.lD').value || 0) });
      });
      return out;
    }
    function recalc() {
      const t = KX.calcDoc(collect(), s.taxRate, card.querySelector('#peTax').checked);
      tbody.querySelectorAll('tr').forEach(function (tr) {
        const qty = Number(tr.querySelector('.lQ').value || 0), pr = Number(tr.querySelector('.lPr').value || 0), d = Number(tr.querySelector('.lD').value || 0);
        tr.querySelector('.lT').textContent = KX.fmt(qty * pr * (1 - d / 100));
      });
      const paySel = document.getElementById('pePay');
      if (paySel.value === 'cash') document.getElementById('pePaid').value = t.total;
      document.getElementById('peTotals').innerHTML =
        'الإجمالي: ' + KX.money(t.subtotal) + ' — الخصم: <span class="text-red">' + KX.money(t.discount) + '</span>' +
        (card.querySelector('#peTax').checked ? ' — ض.ق.م: ' + KX.money(t.tax) : '') +
        ' — <span style="font-size:1.05rem;">النهائي: <b style="color:var(--primary-600);">' + KX.money(t.total) + '</b></span>' +
        ' — المستحق للمورد: <b class="text-amber">' + KX.money(KX.round2(t.total - (Number(document.getElementById('pePaid').value) || 0))) + '</b>';
    }
    addLine();
    document.getElementById('peAddLine').onclick = addLine;
    card.addEventListener('input', function (e) { if (e.target.id === 'pePaid' || e.target.id === 'peTax') recalc(); });
    card.addEventListener('change', function (e) { if (e.target.id === 'pePay') recalc(); });
    recalc();

    document.getElementById('peBack').onclick = function () { KX.App.navigate(kind === 'return' ? 'purchase_returns' : 'purchases'); };
    document.getElementById('peSave').onclick = async function () {
      try {
        const doc = await Purch.create({
          kind: kind,
          partnerId: document.getElementById('peSup').value || null,
          date: document.getElementById('peDate').value || KX.today(),
          warehouseId: document.getElementById('peWh').value,
          payType: document.getElementById('pePay').value,
          paid: Number(document.getElementById('pePaid').value || 0),
          treasuryId: document.getElementById('peTr').value,
          applyTax: card.querySelector('#peTax').checked,
          note: document.getElementById('peNote').value,
          lines: collect()
        });
        UI.toast('تم اعتماد المستند ' + doc.no + ' وترحيله سحابياً', 'success');
        KX.App.navigate(kind === 'return' ? 'purchase_returns' : 'purchases');
      } catch (e) { UI.toast(e.message, 'error'); }
    };
  };

  PAGES.new_purchase = async function (root) { return Purch.editor(root, 'purchase'); };
  PAGES.new_purchase_return = async function (root) { return Purch.editor(root, 'return'); };
})();
