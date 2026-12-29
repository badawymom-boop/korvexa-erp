/* =========================================================
   Korvexa Cloud ERP v9 — kx-sales.js
   Invoices / POS / orders / quotes / returns with automatic
   stock movements (WAC), journal posting and partner balances.
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const Sales = (KX.Sales = {});
  const PAGES = KX.pages;
  const UI = KX.UI;

  const KIND_META = {
    invoice: { title: 'فاتورة مبيعات', prefix: 'invoice', icon: '🧾' },
    pos: { title: 'فاتورة نقاط بيع', prefix: 'invoice', icon: '🛒' },
    order: { title: 'أمر بيع', prefix: 'order', icon: '📋', noPost: true },
    quote: { title: 'عرض سعر', prefix: 'quote', icon: '📄', noPost: true },
    return: { title: 'مرتجع مبيعات', prefix: 'sret', icon: '↩️', isReturn: true }
  };

  /* ============================================================
     ENGINE
     ============================================================ */
  Sales.create = async function (data) {
    const s = await KX.DB.getSettings();
    const meta = KIND_META[data.kind];
    if (!meta) throw new Error('نوع مستند غير معروف');

    const lines = [];
    for (const l of (data.lines || [])) {
      const p = await KX.DB.get('products', l.productId);
      if (!p) throw new Error('صنف غير موجود في سطر الفاتورة');
      const qty = Number(l.qty), price = Number(l.price);
      if (!(qty > 0)) throw new Error('كمية غير صحيحة للصنف: ' + p.name);
      if (price < 0) throw new Error('سعر غير صحيح للصنف: ' + p.name);
      const gross = qty * price;
      const disc = gross * (Number(l.disc) || 0) / 100;
      lines.push({ productId: p.id, productName: p.name, unit: p.unit, qty: qty, price: price, disc: Number(l.disc) || 0, total: KX.round2(gross - disc) });
    }
    if (!lines.length) throw new Error('أضف صنفاً واحداً على الأقل');

    const totals = KX.calcDoc(lines, s.taxRate, !!data.applyTax);
    const partner = data.partnerId ? await KX.DB.get('partners', data.partnerId) : null;
    const paid = data.payType === 'cash' ? totals.total : KX.round2(Number(data.paid) || 0);
    if (data.payType === 'partial' && paid <= 0) throw new Error('أدخل المبلغ المدفوع للسداد الجزئي');
    if (paid > totals.total + 0.01) throw new Error('المبلغ المدفوع أكبر من إجمالي الفاتورة');
    if (partner && partner.creditLimit > 0 && data.kind !== 'return' && (totals.total - paid) > partner.creditLimit) {
      throw new Error('تجاوز حد الائتمان للعميل (' + KX.money(partner.creditLimit) + ') — الرصيد بعد الفاتورة: ' + KX.money((partner.balance || 0) + totals.total - paid));
    }

    // pre-check stock for outgoing docs (invoice / pos)
    if (!meta.noPost && !meta.isReturn) {
      for (const l of lines) {
        if (data.warehouseId) {
          const avail = await KX.Inventory.levelOf(l.productId, data.warehouseId);
          if (l.qty > avail && !s.allowNegativeStock) {
            throw new Error('الكمية غير كافية للصنف "' + l.productName + '" — المتاح: ' + avail);
          }
        }
      }
    }

    const seq = await KX.DB.nextNo(meta.prefix);
    const doc = {
      id: KX.uid('sd'), kind: data.kind,
      no: (s.prefixes[meta.prefix] || 'INV-') + String((s.nextSeq[meta.prefix] || 1001) + seq - 1),
      date: data.date || KX.today(),
      partnerId: partner ? partner.id : null, partnerName: partner ? partner.name : 'عميل نقدي مباشر',
      warehouseId: data.warehouseId || ((await KX.DB.all('warehouses'))[0] || {}).id,
      branchId: data.branchId || KX.currentBranch || 'br_main',
      lines: lines, payType: data.payType || 'credit', paid: paid,
      treasuryId: data.treasuryId || null,
      applyTax: !!data.applyTax, taxRate: s.taxRate,
      totals: totals, status: 'معتمد', note: data.note || '',
      createdAt: KX.now(), createdBy: (KX.session && KX.session.username) || 'نظام'
    };

    if (!meta.noPost) {
      const wh = doc.warehouseId;
      let cogs = 0;
      if (!meta.isReturn) {
        for (const l of lines) {
          const r = await KX.Inventory.moveOut({ productId: l.productId, warehouseId: wh, qty: l.qty, kind: 'sale', ref: doc.no, refId: doc.id, date: doc.date, note: 'صرف فاتورة ' + doc.no });
          cogs += r.cogs;
        }
      } else {
        for (const l of lines) {
          const p = await KX.DB.get('products', l.productId);
          await KX.Inventory.moveIn({ productId: l.productId, warehouseId: wh, qty: l.qty, unitCost: p.cost, kind: 'sret', ref: doc.no, refId: doc.id, date: doc.date, note: 'مرتجع بيع ' + doc.no });
          cogs += KX.round2(l.qty * p.cost);
        }
      }

      // journal
      const jrLines = [];
      const treasury = doc.treasuryId ? await KX.DB.get('treasuries', doc.treasuryId) : null;
      const cashAcc = treasury ? treasury.accountCode : '1101';
      if (meta.isReturn) {
        jrLines.push({ code: '4101', debit: totals.net, credit: 0 });
        if (totals.tax > 0) jrLines.push({ code: '2104', debit: totals.tax, credit: 0 });
        if (paid > 0) jrLines.push({ code: cashAcc, debit: 0, credit: paid });
        const creditPart = KX.round2(totals.total - paid);
        if (creditPart > 0 && partner) jrLines.push({ code: '1103', debit: 0, credit: creditPart });
        jrLines.push({ code: '1104', debit: cogs, credit: 0 });
        jrLines.push({ code: '5101', debit: 0, credit: cogs });
      } else {
        if (paid > 0) jrLines.push({ code: cashAcc, debit: paid, credit: 0 });
        const arPart = KX.round2(totals.total - paid);
        if (arPart > 0) jrLines.push({ code: '1103', debit: arPart, credit: 0 });
        jrLines.push({ code: '4101', debit: 0, credit: totals.net });
        if (totals.tax > 0) jrLines.push({ code: '2104', debit: 0, credit: totals.tax });
        if (cogs > 0) {
          jrLines.push({ code: '5101', debit: cogs, credit: 0 });
          jrLines.push({ code: '1104', debit: 0, credit: cogs });
        }
      }
      const entry = await KX.Acc.post({
        date: doc.date, ref: doc.no, memo: meta.title + ' ' + doc.no + ' — ' + doc.partnerName, source: data.kind, sourceId: doc.id, lines: jrLines
      });
      doc.journalId = entry.id;

      if (paid > 0 && treasury) await KX.Acc.adjustTreasury(treasury.id, meta.isReturn ? -paid : paid);
      if (partner) {
        const delta = meta.isReturn ? -(totals.total - paid) : (totals.total - paid);
        await KX.Acc.adjustPartner(partner.id, delta);
      }
    }

    await KX.DB.put('salesDocs', doc);
    await KX.DB.audit('sales_doc', meta.title + ' ' + doc.no + ' بقيمة ' + totals.total);
    // v10 hooks: e-invoicing compliance draft + loyalty points
    if (KX.Tax && KX.Tax.onSalesDoc) await KX.Tax.onSalesDoc(doc);
    if (KX.Mkt && KX.Mkt.onSale) await KX.Mkt.onSale(doc);
    return doc;
  };

  /** Cancel a posted sales document (reverses stock, journal, balances). */
  Sales.cancel = async function (docId, reason) {
    const doc = await KX.DB.get('salesDocs', docId);
    if (!doc) throw new Error('المستند غير موجود');
    if (doc.status === 'ملغي') throw new Error('المستند ملغي بالفعل');
    const meta = KIND_META[doc.kind];
    if (meta.noPost) { doc.status = 'ملغي'; await KX.DB.put('salesDocs', doc); return; }

    // stock restore (opposite moves)
    if (!meta.isReturn) {
      for (const l of doc.lines) {
        const p = await KX.DB.get('products', l.productId);
        if (p) await KX.Inventory.moveIn({ productId: l.productId, warehouseId: doc.warehouseId, qty: l.qty, unitCost: p.cost, kind: 'sret', ref: 'CANCEL-' + doc.no, refId: doc.id, note: 'إلغاء ' + doc.no });
      }
    } else {
      for (const l of doc.lines) {
        await KX.Inventory.moveOut({ productId: l.productId, warehouseId: doc.warehouseId, qty: l.qty, kind: 'sale', ref: 'CANCEL-' + doc.no, refId: doc.id, note: 'إلغاء مرتجع ' + doc.no });
      }
    }
    if (doc.journalId) await KX.Acc.reverse(doc.journalId, 'إلغاء ' + meta.title + ' ' + doc.no + (reason ? ' — ' + reason : ''));
    if (doc.paid > 0 && doc.treasuryId) await KX.Acc.adjustTreasury(doc.treasuryId, meta.isReturn ? doc.paid : -doc.paid);
    if (doc.partnerId) {
      const delta = meta.isReturn ? (doc.totals.total - doc.paid) : -(doc.totals.total - doc.paid);
      await KX.Acc.adjustPartner(doc.partnerId, delta);
    }
    doc.status = 'ملغي';
    doc.cancelReason = reason || '';
    await KX.DB.put('salesDocs', doc);
    await KX.DB.audit('sales_cancel', 'إلغاء ' + meta.title + ' ' + doc.no);
  };

  /* ============================================================
     Print engine for sales docs
     ============================================================ */
  Sales.printDoc = function (doc, settings) {
    const meta = KIND_META[doc.kind];
    const thermal = doc.kind === 'pos';
    let rows = doc.lines.map(function (l, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + KX.esc(l.productName) + '</td><td>' + KX.fmt(l.qty) + ' ' + KX.esc(l.unit) + '</td><td>' + KX.fmt(l.price) + '</td><td>' + (l.disc ? l.disc + '%' : '—') + '</td><td>' + KX.fmt(l.total) + '</td></tr>';
    }).join('');
    const payLabel = { cash: 'نقدي مدفوع', credit: 'آجل على الحساب', partial: 'دفعة + آجل' }[doc.payType] || doc.payType;
    const body =
      '<div class="meta"><span>رقم المستند: <b>' + KX.esc(doc.no) + '</b></span><span>التاريخ: <b>' + doc.date + '</b></span>' +
      '<span>العميل: <b>' + KX.esc(doc.partnerName) + '</b></span><span>السداد: <b>' + payLabel + '</b></span></div>' +
      '<table><thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>السعر</th><th>خصم</th><th>الإجمالي</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<table class="totals" style="width:60%;margin-inline-start:auto;"><tbody>' +
      '<tr><td class="lbl">الإجمالي قبل الخصم</td><td>' + KX.fmt(doc.totals.subtotal) + '</td></tr>' +
      '<tr><td class="lbl">الخصم</td><td>' + KX.fmt(doc.totals.discount) + '</td></tr>' +
      (doc.applyTax ? '<tr><td class="lbl">ض.ق.م (' + doc.taxRate + '%)</td><td>' + KX.fmt(doc.totals.tax) + '</td></tr>' : '') +
      '<tr><td class="lbl grand">الإجمالي النهائي</td><td class="grand">' + KX.fmt(doc.totals.total) + ' ' + KX.esc(settings.currency) + '</td></tr>' +
      '<tr><td class="lbl">المدفوع</td><td>' + KX.fmt(doc.paid) + '</td></tr>' +
      '<tr><td class="lbl">المتبقي</td><td><b>' + KX.fmt(KX.round2(doc.totals.total - doc.paid)) + '</b></td></tr>' +
      '</tbody></table>' +
      (settings.printCfg && settings.printCfg.showSign ? '<div class="sign"><span>توقيع المستلم: ..................</span><span>توقيع البائع: ..................</span></div>' : '') +
      (doc.note ? '<p style="font-size:12px;">ملاحظات: ' + KX.esc(doc.note) + '</p>' : '');
    UI.printDoc(meta.title + ' ' + doc.no, body, { settings: settings, thermal: thermal });
  };

  Sales.viewDoc = function (doc, settings) {
    const meta = KIND_META[doc.kind];
    let html = '<div class="meta" style="margin-bottom:10px;">' +
      '<span>' + meta.title + ': <b class="mono">' + KX.esc(doc.no) + '</b></span><span>التاريخ: <b>' + KX.dateAr(doc.date) + '</b></span>' +
      '<span>العميل: <b>' + KX.esc(doc.partnerName) + '</b></span><span>' + UI.badge(doc.status, doc.status === 'معتمد' ? 'green' : 'red') + '</span></div>' +
      UI.table({
        columns: [
          { label: '#', fmt: function (v, r, i) { return String(i + 1); } },
          { label: 'الصنف', key: 'productName' },
          { label: 'الكمية', key: 'qty', fmt: function (v, r) { return KX.fmt(v) + ' ' + r.unit; }, cls: 'num' },
          { label: 'السعر', key: 'price', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'خصم %', key: 'disc', fmt: function (v) { return v || '—'; } },
          { label: 'الإجمالي', key: 'total', fmt: function (v) { return KX.money(v); }, cls: 'num' }
        ],
        rows: doc.lines
      }) +
      '<div style="margin-top:12px;font-weight:800;">الإجمالي النهائي: <span style="color:var(--primary-600);">' + KX.money(doc.totals.total) + '</span> — مدفوع: ' + KX.money(doc.paid) + ' — متبقي: ' + KX.money(KX.round2(doc.totals.total - doc.paid)) + '</div>';
    const m = UI.modal({ title: meta.icon + ' ' + meta.title + ' ' + doc.no, wide: true, body: html, footer: true });
    const print = UI.el('<button class="btn btn-primary">🖨️ طباعة</button>');
    print.onclick = function () { Sales.printDoc(doc, settings); };
    m.foot.appendChild(print);
    if (doc.status === 'معتمد' && KX.can(doc.kind === 'pos' ? 'pos' : 'sales')) {
      const cancel = UI.el('<button class="btn btn-danger-soft">⛔ إلغاء المستند</button>');
      cancel.onclick = async function () {
        m.close();
        const ok = await UI.confirm('إلغاء المستند سينشئ قيداً عكسياً ويعيد الكميات للمخزن. متابعة؟', { danger: true });
        if (!ok) return;
        try { await Sales.cancel(doc.id); UI.toast('تم إلغاء المستند وعكس أثره', 'success'); KX.App.refresh(); }
        catch (e) { UI.toast(e.message, 'error'); }
      };
      m.foot.appendChild(cancel);
    }
  };

  /* ============================================================
     PAGE: Invoices list
     ============================================================ */
  PAGES.invoices = async function (root) {
    const s = await KX.DB.getSettings();
    const docs = (await KX.DB.all('salesDocs')).filter(function (d) { return d.kind === 'invoice' || d.kind === 'pos'; });
    docs.sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
    const ok = docs.filter(function (d) { return d.status === 'معتمد'; });

    root.appendChild(UI.pageHeader('إدارة فواتير المبيعات', '🧾', 'كل فواتير البيع ونقاط البيع مع طباعة وإلغاء آمن', '<button class="btn btn-primary" id="invNew">+ فاتورة جديدة</button>'));
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('عدد الفواتير', KX.num(ok.length)) +
      UI.stat('إجمالي المبيعات', KX.money(KX.sum(ok.map(function (d) { return d.totals.total; }))), 'c-green') +
      UI.stat('المحصل نقداً', KX.money(KX.sum(ok.map(function (d) { return d.paid; }))), 'c-cyan') +
      UI.stat('مبيعات آجلة (متبقية)', KX.money(KX.sum(ok.map(function (d) { return d.totals.total - d.paid; }))), 'c-amber') +
      '</div>'));

    const card = UI.el('<div class="card"><div class="filters">' +
      '<div class="form-group"><label>من تاريخ</label><input type="date" class="form-control" id="ivFrom"></div>' +
      '<div class="form-group"><label>إلى تاريخ</label><input type="date" class="form-control" id="ivTo"></div>' +
      '<div class="form-group"><label>الحالة</label><select class="form-control" id="ivSt"><option value="">الكل</option><option>معتمد</option><option>ملغي</option></select></div>' +
      '<div class="form-group" style="min-width:190px;"><label>بحث</label><input class="form-control" id="ivQ" placeholder="رقم / عميل"></div>' +
      '</div><div id="ivTable"></div></div>');
    root.appendChild(card);

    function render() {
      const from = document.getElementById('ivFrom').value, to = document.getElementById('ivTo').value;
      const st = document.getElementById('ivSt').value;
      const q = (document.getElementById('ivQ').value || '').trim().toLowerCase();
      const list = docs.filter(function (d) {
        if (from && d.date < from) return false;
        if (to && d.date > to) return false;
        if (st && d.status !== st) return false;
        if (q && !(d.no + ' ' + d.partnerName).toLowerCase().includes(q)) return false;
        return true;
      });
      document.getElementById('ivTable').innerHTML = UI.table({
        columns: [
          { label: 'الرقم', key: 'no', fmt: function (v, r) { return '<b class="mono">' + KX.esc(v) + '</b>' + (r.kind === 'pos' ? ' ' + UI.badge('POS', 'cyan') : ''); } },
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'العميل', key: 'partnerName' },
          { label: 'السداد', key: 'payType', fmt: function (v) { return UI.badge({ cash: 'نقدي', credit: 'آجل', partial: 'جزئي' }[v] || v, { cash: 'green', credit: 'amber', partial: 'blue' }[v] || 'gray'); } },
          { label: 'الإجمالي', key: 'totals', fmt: function (v) { return '<b>' + KX.money(v.total) + '</b>'; }, cls: 'num' },
          { label: 'المتبقي', fmt: function (v, r) { const rem = KX.round2(r.totals.total - r.paid); return rem > 0 ? '<b class="text-amber num">' + KX.fmt(rem) + '</b>' : '—'; }, cls: 'num' },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, v === 'معتمد' ? 'green' : 'red'); } },
          { label: 'إجراء', fmt: function (v, r) { return '<button class="btn btn-outline btn-sm" data-v="' + r.id + '">👁️</button> <button class="btn btn-outline btn-sm" data-p="' + r.id + '">🖨️</button>'; } }
        ],
        rows: list.slice(0, 200), emptyMsg: 'لا توجد فواتير — أنشئ أول فاتورة',
        onRow: function (r) { KX.App.navigate('doc_detail', r.id); }
      });
      root.querySelectorAll('[data-v]').forEach(function (b) {
        b.onclick = function () { Sales.viewDoc(docs.find(function (d) { return d.id === b.getAttribute('data-v'); }), s); };
      });
      root.querySelectorAll('[data-p]').forEach(function (b) {
        b.onclick = function () { Sales.printDoc(docs.find(function (d) { return d.id === b.getAttribute('data-p'); }), s); };
      });
    }
    ['ivFrom', 'ivTo', 'ivSt', 'ivQ'].forEach(function (id) {
      const el = document.getElementById(id); el.oninput = render; el.onchange = render;
    });
    render();
    root.appendChild(UI.reportBar(
      function () {
        UI.csv('sales_invoices', ['الرقم', 'التاريخ', 'العميل', 'السداد', 'الإجمالي', 'المدفوع', 'المتبقي', 'الحالة'],
          docs.map(function (d) { return [d.no, d.date, d.partnerName, d.payType, d.totals.total, d.paid, KX.round2(d.totals.total - d.paid), d.status]; }));
      },
      null
    ));
    document.getElementById('invNew').onclick = function () { KX.App.navigate('new_invoice'); };
  };

  /* ============================================================
     Shared doc editor (invoice / order / quote / return)
     ============================================================ */
  Sales.editor = async function (root, kind) {
    const meta = KIND_META[kind];
    const s = await KX.DB.getSettings();
    const customers = (await KX.DB.byIndex('partners', 'kind', 'customer')).filter(function (p) { return p.active !== false; });
    const whs = await KX.DB.all('warehouses');
    const treasuries = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const prods = (await KX.DB.all('products')).filter(function (p) { return p.active !== false; });

    root.appendChild(UI.pageHeader('إنشاء ' + meta.title, meta.icon, 'عدم الحفظ إلا بعد إكمال السطور — الترحيل للمخزون والقيود تلقائي'));

    const lines = Sales.presetLines && kind === 'invoice' ? Sales.presetLines : [];
    Sales.presetLines = null;

    const card = UI.el(
      '<div class="card">' +
        '<div class="form-grid" style="margin-bottom:16px;">' +
          '<div class="form-group"><label>العميل</label><select class="form-control" id="deCust"><option value="">— عميل نقدي مباشر —</option>' +
            customers.map(function (c) { return '<option value="' + c.id + '">' + KX.esc(c.name) + ' (' + KX.fmt(c.balance || 0) + ')</option>'; }).join('') + '</select></div>' +
          '<div class="form-group"><label>رقم المستند</label><input class="form-control mono" id="deNo" readonly value="…"></div>' +
          '<div class="form-group"><label>التاريخ</label><input type="date" class="form-control" id="deDate" value="' + KX.today() + '"></div>' +
          '<div class="form-group"><label>المخزن</label><select class="form-control" id="deWh">' +
            whs.map(function (w) { return '<option value="' + w.id + '">' + KX.esc(w.name) + '</option>'; }).join('') + '</select></div>' +
          (meta.noPost || kind === 'invoice' || kind === 'return' ? '' :
            '<div class="form-group"><label>طريقة السداد</label><select class="form-control" id="dePay"><option value="cash">نقدي (مدفوع بالكامل)</option><option value="credit">آجل على الحساب</option><option value="partial">دفعة مقدمة + آجل</option></select></div>') +
          (meta.noPost ? '' :
            '<div class="form-group"><label>الخزينة / البنك (للنقدي)</label><select class="form-control" id="deTr">' +
            treasuries.map(function (t) { return '<option value="' + t.id + '">' + KX.esc(t.name) + '</option>'; }).join('') + '</select></div>') +
        '</div>' +
        '<div class="card-title">أصناف الفاتورة <button class="btn btn-outline btn-sm" id="deAddLine">+ إضافة سطر</button></div>' +
        '<div class="table-wrap"><table class="kx-table" id="deLines"><thead><tr>' +
        '<th style="width:34%;">الصنف</th><th style="width:100px;">الكمية</th><th style="width:130px;">السعر</th><th style="width:90px;">خصم %</th><th style="width:130px;">الإجمالي</th><th style="width:44px;"></th>' +
        '</tr></thead><tbody></tbody></table></div>' +
        (kind === 'invoice' || kind === 'return' ? '<div class="form-grid" style="margin-top:14px;">' +
          '<div class="form-group"><label>طريقة السداد</label><select class="form-control" id="dePay">' +
          '<option value="cash">نقدي (مدفوع بالكامل)</option><option value="credit">آجل على الحساب</option><option value="partial">دفعة مقدمة + آجل</option></select></div>' +
          '<div class="form-group"><label>المدفوع الآن</label><input type="number" class="form-control num" id="dePaid" value="0" min="0" step="0.01"></div>' +
          '<div class="form-group"><label>الخزينة / البنك</label><select class="form-control" id="deTr">' +
          treasuries.map(function (t) { return '<option value="' + t.id + '">' + KX.esc(t.name) + '</option>'; }).join('') + '</select></div>' +
          '<div class="form-group"><label>&nbsp;</label><label class="check-line"><input type="checkbox" id="deTax"' + (s.taxRate > 0 ? ' checked' : '') + '> تطبيق ض.ق.م (' + s.taxRate + '%)</label></div></div>' : '') +
        '<div style="margin-top:14px;background:#f8fafc;border-radius:10px;padding:12px 16px;display:flex;gap:22px;flex-wrap:wrap;font-weight:700;" id="deTotals"></div>' +
        '<div class="form-group" style="margin-top:10px;"><label>ملاحظات</label><input class="form-control" id="deNote"></div>' +
        '<div class="flex-row" style="margin-top:14px;"><button class="btn btn-primary" id="deSave">💾 حفظ واعتماد</button>' +
        '<button class="btn btn-cyan" id="deSavePrint">🖨️ حفظ + طباعة</button>' +
        '<button class="btn btn-outline" id="deBack">رجوع</button></div>' +
      '</div>');
    root.appendChild(card);

    // doc number preview
    const seq = await KX.DB.nextNo('preview_' + meta.prefix);
    card.querySelector('#deNo').value = (s.prefixes[meta.prefix] || '') + String((s.nextSeq[meta.prefix] || 1001) + seq - 1);

    const tbody = card.querySelector('#deLines tbody');
    function addLine(preset) {
      const tr = document.createElement('tr');
      const opts = prods.map(function (p) { return '<option value="' + p.id + '" data-price="' + p.price + '">' + KX.esc(p.name) + ' — متاح: ' + KX.fmt(p.qtyAll) + '</option>'; }).join('');
      tr.innerHTML = '<td><select class="form-control lP"><option value="">— اختر الصنف —</option>' + opts + '</select></td>' +
        '<td><input type="number" class="form-control num lQ" min="0.01" step="0.01" value="' + (preset ? preset.qty : 1) + '"></td>' +
        '<td><input type="number" class="form-control num lPr" min="0" step="0.01" value="' + (preset ? preset.price : 0) + '"></td>' +
        '<td><input type="number" class="form-control num lD" min="0" max="100" step="0.1" value="' + (preset ? (preset.disc || 0) : 0) + '"></td>' +
        '<td class="num lT" style="font-weight:800;">0.00</td>' +
        '<td><button class="btn btn-danger-soft btn-icon lDel">🗑️</button></td>';
      tr.querySelector('.lDel').onclick = function () { tr.remove(); recalc(); };
      tr.querySelector('.lP').onchange = function () {
        const op = tr.querySelector('.lP option:checked');
        if (op) tr.querySelector('.lPr').value = op.getAttribute('data-price') || 0;
        recalc();
      };
      tr.querySelectorAll('input').forEach(function (inp) { inp.oninput = recalc; });
      tbody.appendChild(tr);
      if (preset) tr.querySelector('.lP').value = preset.productId;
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
      const s2 = collect();
      const t = KX.calcDoc(s2, s.taxRate, card.querySelector('#deTax') ? card.querySelector('#deTax').checked : false);
      tbody.querySelectorAll('tr').forEach(function (tr) {
        const qty = Number(tr.querySelector('.lQ').value || 0), pr = Number(tr.querySelector('.lPr').value || 0), d = Number(tr.querySelector('.lD').value || 0);
        tr.querySelector('.lT').textContent = KX.fmt(qty * pr * (1 - d / 100));
      });
      const paidBox = card.querySelector('#dePaid');
      if (paidBox && document.getElementById('dePay') && document.getElementById('dePay').value === 'cash') paidBox.value = t.total;
      const rem = paidBox ? KX.round2(t.total - (Number(paidBox.value) || 0)) : t.total;
      document.getElementById('deTotals').innerHTML =
        '<span>الإجمالي: ' + KX.money(t.subtotal) + '</span>' +
        '<span>الخصم: <span class="text-red">' + KX.money(t.discount) + '</span></span>' +
        (card.querySelector('#deTax') && card.querySelector('#deTax').checked ? '<span>ض.ق.م: ' + KX.money(t.tax) + '</span>' : '') +
        '<span style="font-size:1.05rem;">النهائي: <b style="color:var(--primary-600);">' + KX.money(t.total) + '</b></span>' +
        (paidBox ? '<span>المتبقي على العميل: <b class="text-amber">' + KX.money(rem) + '</b></span>' : '');
    }
    addLine(lines[0] || null);
    while (lines.length > 1) { addLine(lines.shift()); }
    if (lines.length === 1) { /* first preset consumed */ }
    document.getElementById('deAddLine').onclick = function () { addLine(null); };
    card.addEventListener('input', function (e) {
      if (e.target.id === 'dePaid' || e.target.id === 'deTax') recalc();
    });
    card.addEventListener('change', function (e) {
      if (e.target.id === 'dePay') recalc();
    });
    recalc();

    async function save(thenPrint) {
      try {
        const doc = await Sales.create({
          kind: kind,
          partnerId: document.getElementById('deCust').value || null,
          date: document.getElementById('deDate').value || KX.today(),
          warehouseId: document.getElementById('deWh').value,
          payType: document.getElementById('dePay') ? document.getElementById('dePay').value : 'credit',
          paid: document.getElementById('dePaid') ? Number(document.getElementById('dePaid').value || 0) : 0,
          treasuryId: document.getElementById('deTr') ? document.getElementById('deTr').value : null,
          applyTax: card.querySelector('#deTax') ? card.querySelector('#deTax').checked : false,
          note: document.getElementById('deNote').value,
          lines: collect()
        });
        UI.toast('تم اعتماد ' + meta.title + ' ' + doc.no + ' وترحيلها', 'success');
        if (thenPrint) Sales.printDoc(doc, s);
        KX.App.navigate(kind === 'invoice' ? 'invoices' : (meta.noPost ? (kind === 'order' ? 'sales_orders' : 'quotes') : 'sales_returns'));
      } catch (e) { UI.toast(e.message, 'error'); }
    }
    document.getElementById('deSave').onclick = function () { save(false); };
    document.getElementById('deSavePrint').onclick = function () { save(true); };
    document.getElementById('deBack').onclick = function () { KX.App.navigate('dashboard'); };
  };

  PAGES.new_invoice = async function (root) { return Sales.editor(root, 'invoice'); };
  PAGES.new_sales_order = async function (root) { return Sales.editor(root, 'order'); };
  PAGES.new_quote = async function (root) { return Sales.editor(root, 'quote'); };
  PAGES.new_sales_return = async function (root) { return Sales.editor(root, 'return'); };

  /* ============================================================
     PAGE: Orders / Quotes / Returns lists
     ============================================================ */
  function salesListPage(kind) {
    const meta = KIND_META[kind];
    return async function (root) {
      const s = await KX.DB.getSettings();
      const docs = (await KX.DB.all('salesDocs')).filter(function (d) { return d.kind === kind; });
      docs.sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
      const routeKey = { order: 'new_sales_order', quote: 'new_quote', return: 'new_sales_return' }[kind];
      root.appendChild(UI.pageHeader(meta.title + ' — السجل', meta.icon, 'سجل ' + meta.title + ' مع التحويل والطباعة', '<button class="btn btn-primary" id="slNew">+ جديد</button>'));

      const card = UI.el('<div class="card"><div id="slTable"></div></div>');
      root.appendChild(card);
      function render() {
        document.getElementById('slTable').innerHTML = UI.table({
          columns: [
            { label: 'الرقم', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
            { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
            { label: 'العميل', key: 'partnerName' },
            { label: 'الأصناف', fmt: function (v, r) { return r.lines.length + ' صنف'; }, cls: 'num' },
            { label: 'الإجمالي', key: 'totals', fmt: function (v) { return '<b>' + KX.money(v.total) + '</b>'; }, cls: 'num' },
            { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, v === 'معتمد' ? 'green' : 'red'); } },
            { label: 'إجراء', fmt: function (v, r) {
                let h = '<button class="btn btn-outline btn-sm" data-v="' + r.id + '">👁️</button> <button class="btn btn-outline btn-sm" data-p="' + r.id + '">🖨️</button> ';
                if (kind !== 'invoice' && kind !== 'return') h += '<button class="btn btn-cyan btn-sm" data-cv="' + r.id + '">⏭️ تحويل لفاتورة</button>';
                if (kind !== 'invoice' && kind !== 'return') h += '<button class="btn btn-danger-soft btn-sm" data-x="' + r.id + '">حذف</button>';
                return h;
              } }
          ],
          rows: docs.slice(0, 200), emptyMsg: 'لا توجد مستندات بعد',
          onRow: function (r) { KX.App.navigate('doc_detail', r.id); }
        });
        root.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { Sales.viewDoc(docs.find(function (d) { return d.id === b.getAttribute('data-v'); }), s); }; });
        root.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { Sales.printDoc(docs.find(function (d) { return d.id === b.getAttribute('data-p'); }), s); }; });
        root.querySelectorAll('[data-cv]').forEach(function (b) {
          b.onclick = function () {
            const d = docs.find(function (x) { return x.id === b.getAttribute('data-cv'); });
            Sales.presetLines = d.lines.map(function (l) { return { productId: l.productId, qty: l.qty, price: l.price, disc: l.disc }; });
            KX.App.navigate('new_invoice');
          };
        });
        root.querySelectorAll('[data-x]').forEach(function (b) {
          b.onclick = async function () {
            const ok = await UI.confirm('حذف هذا المسودة؟', { danger: true });
            if (!ok) return;
            await KX.DB.del('salesDocs', b.getAttribute('data-x'));
            KX.App.refresh();
          };
        });
      }
      render();
      document.getElementById('slNew').onclick = function () { KX.App.navigate(routeKey); };
    };
  }
  PAGES.sales_orders = salesListPage('order');
  PAGES.quotes = salesListPage('quote');
  PAGES.sales_returns = salesListPage('return');

  /* ============================================================
     PAGE: POS (points of sale)
     ============================================================ */
  PAGES.pos = async function (root) {
    const s = await KX.DB.getSettings();
    const prods = (await KX.DB.all('products')).filter(function (p) { return p.active !== false; });
    const treasuries = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const customers = (await KX.DB.byIndex('partners', 'kind', 'customer')).filter(function (p) { return p.active !== false; });

    root.appendChild(UI.pageHeader('نقاط البيع POS', '🛒', 'واجهة بيع سريعة — سلة، سداد نقدي، وطباعة إيصال حراري 80مم'));

    let cart = [];
    let search = '';

    const wrap = UI.el(
      '<div class="grid-2" style="grid-template-columns:1.4fr 1fr;align-items:start;">' +
        '<div class="card"><div class="search-input" style="margin-bottom:12px;"><input class="form-control" id="posQ" placeholder="🔍 ابحث بالاسم أو الكود أو الباركود ثم Enter"></div>' +
        '<div class="app-tiles" id="posGrid"></div></div>' +
        '<div class="card"><div class="card-title">🛒 السلة <button class="btn btn-danger-soft btn-sm" id="posClear">تفريغ</button></div>' +
        '<div id="posCart"></div>' +
        '<div class="form-grid" style="margin-top:12px;">' +
        '<div class="form-group"><label>العميل</label><select class="form-control" id="posCust"><option value="">— عميل نقدي —</option>' +
        customers.map(function (c) { return '<option value="' + c.id + '">' + KX.esc(c.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="form-group"><label>الخزينة</label><select class="form-control" id="posTr">' +
        treasuries.map(function (t) { return '<option value="' + t.id + '">' + KX.esc(t.name) + '</option>'; }).join('') + '</select></div>' +
        '<div class="form-group"><label>المدفوع</label><input type="number" class="form-control num" id="posPaid" value="0" step="0.01"></div>' +
        '<div class="form-group"><label>&nbsp;</label><label class="check-line"><input type="checkbox" id="posTax"> ض.ق.م ' + s.taxRate + '%</label></div>' +
        '</div>' +
        '<div class="form-grid" style="margin-top:8px;">' +
        '<div class="form-group"><label>كود الخصم الترويجي</label><div class="flex-row" style="gap:6px;"><input class="form-control" id="posPromo" placeholder="SALE20" style="text-transform:uppercase;"><button type="button" class="btn btn-cyan btn-sm" id="posPromoBtn">تطبيق</button></div></div>' +
        '<div class="form-group"><label>نقاط الولاء</label><button type="button" class="btn btn-outline btn-sm" id="posLoyaltyBtn" style="width:100%;">💎 استبدال نقاط العميل بخصم</button></div>' +
        '</div>' +
        '<div id="posTotals" style="margin-top:10px;background:#f8fafc;border-radius:10px;padding:10px 14px;font-weight:800;"></div>' +
        '<div class="flex-row" style="margin-top:12px;"><button class="btn btn-green" id="posPay" style="flex:1;">✅ إتمام البيع وطباعة الإيصال</button></div></div>' +
      '</div>');
    root.appendChild(wrap);
    wrap.style.marginTop = '-4px';

    function renderGrid() {
      const q = search.trim().toLowerCase();
      const list = prods.filter(function (p) { return !q || (p.name + ' ' + p.code + ' ' + (p.barcode || '')).toLowerCase().includes(q); }).slice(0, 24);
      document.getElementById('posGrid').innerHTML = list.length ? list.map(function (p, i) {
        return '<div class="app-tile" data-add="' + p.id + '"><div class="a-ico" style="background:' + UI.chart.PALETTE[i % UI.chart.PALETTE.length] + ';">📦</div>' +
          '<div class="a-name">' + KX.esc(p.name) + '</div><div style="font-size:.72rem;color:var(--primary);font-weight:800;margin-top:3px;">' + KX.money(p.price) + ' · متاح ' + KX.fmt(p.qtyAll) + '</div></div>';
      }).join('') : UI.empty('🔍', 'لا توجد أصناف مطابقة');
      wrap.querySelectorAll('[data-add]').forEach(function (b) {
        b.onclick = function () { addToCart(b.getAttribute('data-add')); };
      });
    }
    function addToCart(pid) {
      const p = prods.find(function (x) { return x.id === pid; });
      const found = cart.find(function (c) { return c.productId === pid; });
      if (found) found.qty = KX.round2(found.qty + 1);
      else cart.push({ productId: pid, productName: p.name, unit: p.unit, qty: 1, price: p.price, disc: 0 });
      renderCart();
    }
    function renderCart() {
      const box = document.getElementById('posCart');
      if (!cart.length) { box.innerHTML = UI.empty('🛒', 'السلة فارغة — اضغط على صنف لإضافته'); recalcPos(); return; }
      box.innerHTML = UI.table({
        columns: [
          { label: 'الصنف', key: 'productName' },
          { label: 'كمية', fmt: function (v, r) { return '<input type="number" class="form-control num" style="width:80px;padding:4px 8px;" data-q="' + r.productId + '" value="' + r.qty + '" min="0.01" step="0.01">'; }, cls: 'num' },
          { label: 'السعر', key: 'price', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'إجمالي', fmt: function (v, r) { return '<b>' + KX.fmt(KX.round2(r.qty * r.price)) + '</b>'; }, cls: 'num' },
          { label: '', fmt: function (v, r) { return '<button class="btn btn-danger-soft btn-icon" data-rm="' + r.productId + '">🗑️</button>'; } }
        ],
        rows: cart
      });
      box.querySelectorAll('[data-q]').forEach(function (inp) {
        inp.onchange = function () {
          const c = cart.find(function (x) { return x.productId === inp.getAttribute('data-q'); });
          c.qty = Number(inp.value) || 0;
          if (c.qty <= 0) cart = cart.filter(function (x) { return x !== c; });
          renderCart();
        };
      });
      box.querySelectorAll('[data-rm]').forEach(function (b) {
        b.onclick = function () { cart = cart.filter(function (x) { return x.productId !== b.getAttribute('data-rm'); }); renderCart(); };
      });
      recalcPos();
    }
    function recalcPos() {
      const t = KX.calcDoc(cart, s.taxRate, document.getElementById('posTax').checked);
      const paid = Number(document.getElementById('posPaid').value || 0);
      document.getElementById('posTotals').innerHTML =
        'الإجمالي: ' + KX.money(t.subtotal) +
        (document.getElementById('posTax').checked ? ' — ض.ق.م: ' + KX.money(t.tax) : '') +
        ' — <span style="color:var(--primary-600);font-size:1.1rem;">النهائي: ' + KX.money(t.total) + '</span>' +
        (paid > 0 ? ' — الباقي للعميل: ' + KX.money(Math.max(0, paid - t.total)) : '');
      if (document.getElementById('posPayType') && document.getElementById('posPayType').value === 'cash') document.getElementById('posPaid').value = t.total;
      return t;
    }
    document.getElementById('posQ').oninput = function () { search = this.value; renderGrid(); };
    document.getElementById('posQ').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        const exact = prods.find(function (p) { return (p.barcode || '') && p.barcode === this.value.trim(); }, e.target);
        const first = prods.filter(function (p) { return (p.name + ' ' + p.code).toLowerCase().includes(search.toLowerCase()); })[0];
        const pick = exact || first;
        if (pick) { addToCart(pick.id); e.target.value = ''; search = ''; renderGrid(); }
      }
    });
    document.getElementById('posTax').onchange = recalcPos;
    document.getElementById('posPaid').oninput = recalcPos;
    document.getElementById('posClear').onclick = function () { cart = []; renderCart(); };

    /* ---- v10: promo code + loyalty redeem ---- */
    let promoPending = null;
    function applyPct(pct, label) {
      const p = Math.min(100, Math.max(0, KX.round2(pct)));
      cart.forEach(function (c) { c.disc = Math.max(c.disc || 0, p); });
      renderCart();
      UI.toast('تم تطبيق خصم ' + label + ' (' + KX.fmt(p) + '%) على السلة', 'success');
    }
    const promoBtn = document.getElementById('posPromoBtn');
    if (promoBtn) promoBtn.onclick = async function () {
      try {
        const code = document.getElementById('posPromo').value.trim();
        if (!code) return UI.toast('أدخل كود الخصم', 'warn');
        const sub = KX.calcDoc(cart, s.taxRate, false).subtotal;
        const pc = await KX.Mkt.checkPromo(code, sub);
        const pct = pc.type === 'percent' ? Number(pc.value) : (sub > 0 ? (pc.value / sub) * 100 : 0);
        promoPending = pc;
        applyPct(pct, 'الكود ' + pc.code);
      } catch (e) { UI.toast(e.message, 'error'); }
    };
    const loyBtn = document.getElementById('posLoyaltyBtn');
    if (loyBtn) loyBtn.onclick = async function () {
      const s2 = await KX.DB.getSettings();
      if (!s2.loyalty.enabled) return UI.toast('برنامج الولاء غير مفعّل من الإعدادات', 'warn');
      const custId = document.getElementById('posCust').value;
      if (!custId) return UI.toast('اختر عميلاً مسجلاً أولاً', 'warn');
      const cust = await KX.DB.get('partners', custId);
      if (!cust || !(cust.loyaltyPts > 0)) return UI.toast('العميل بلا نقاط ولاء', 'warn');
      const v = await UI.formModal({
        title: 'استبدال نقاط ولاء: ' + cust.name + ' (الرصيد ' + cust.loyaltyPts + ' نقطة)',
        fields: [{ name: 'points', label: 'عدد النقاط المستبدلة (' + (s2.loyalty.redeemRate || 100) + ' نقطة = 1 ' + s2.currency + ')', type: 'number', required: true, min: 1 }],
        submitLabel: 'تطبيق الخصم على السلة',
        onSubmit: async function (vv) {
          if (vv.points > cust.loyaltyPts) throw new Error('النقاط أكبر من رصيد العميل');
          const sub = KX.calcDoc(cart, s.taxRate, false).subtotal;
          const amount = KX.round2(vv.points / (s2.loyalty.redeemRate || 100));
          const pct = sub > 0 ? (amount / sub) * 100 : 0;
          cust.loyaltyPts = KX.round2(cust.loyaltyPts - vv.points);
          await KX.DB.put('partners', cust);
          await KX.DB.put('loyaltyLog', { id: KX.uid('ll'), partnerId: cust.id, partnerName: cust.name, date: KX.today(), type: 'redeem', points: vv.points, ref: 'POS', note: 'استبدال فوري في نقاط البيع', createdAt: KX.now() });
          applyPct(pct, 'نقاط الولاء');
        }
      });
      if (v) recalcPos();
    };

    document.getElementById('posPay').onclick = async function () {
      if (!cart.length) return UI.toast('السلة فارغة', 'warn');
      const t = KX.calcDoc(cart, s.taxRate, document.getElementById('posTax').checked);
      const paidInput = Number(document.getElementById('posPaid').value || 0);
      try {
        const doc = await Sales.create({
          kind: 'pos',
          partnerId: document.getElementById('posCust').value || null,
          date: KX.today(),
          payType: paidInput >= t.total ? 'cash' : 'partial',
          paid: Math.min(paidInput, t.total) || t.total,
          treasuryId: document.getElementById('posTr').value,
          applyTax: document.getElementById('posTax').checked,
          lines: cart.map(function (c) { return { productId: c.productId, qty: c.qty, price: c.price, disc: c.disc }; })
        });
        if (promoPending) { await KX.Mkt.consumePromo(promoPending); promoPending = null; document.getElementById('posPromo').value = ''; }
        UI.toast('تم إتمام البيع ' + doc.no, 'success');
        Sales.printDoc(doc, s);
        cart = [];
        renderCart();
        KX.App.refresh();
      } catch (e) { UI.toast(e.message, 'error'); }
    };

    renderGrid();
    renderCart();
  };
})();
