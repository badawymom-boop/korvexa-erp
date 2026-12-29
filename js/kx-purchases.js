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
      lines.push({ productId: p.id, productName: p.name, unit: p.unit, qty: qty, price: price, disc: Number(l.disc) || 0, total: KX.round2(gross - disc) });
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
      id: KX.uid('pu'), kind: data.kind,
      no: (s.prefixes[prefix] || 'PUR-') + String((s.nextSeq[prefix] || 1001) + seq - 1),
      date: data.date || KX.today(),
      partnerId: supplier.id, partnerName: supplier.name,
      warehouseId: data.warehouseId || ((await KX.DB.all('warehouses'))[0] || {}).id,
      lines: lines, payType: data.payType || 'credit', paid: paid,
      treasuryId: data.treasuryId || null, applyTax: !!data.applyTax, taxRate: s.taxRate,
      totals: totals, status: 'معتمد', note: data.note || '',
      createdAt: KX.now(), createdBy: (KX.session && KX.session.username) || 'نظام'
    };

    let cogsValue = 0;
    if (!isReturn) {
      for (const l of lines) {
        await KX.Inventory.moveIn({ productId: l.productId, warehouseId: doc.warehouseId, qty: l.qty, unitCost: KX.round2(l.price * (1 - l.disc / 100)), kind: 'purchase', ref: doc.no, refId: doc.id, date: doc.date, note: 'توريد ' + doc.no });
        cogsValue += l.total;
      }
    } else {
      const s2 = await KX.DB.getSettings();
      for (const l of lines) {
        const avail = await KX.Inventory.levelOf(l.productId, doc.warehouseId);
        if (l.qty > avail && !s2.allowNegativeStock) throw new Error('الكمية غير كافية لمرتجع الشراء للصنف "' + l.productName + '"');
        const r = await KX.Inventory.moveOut({ productId: l.productId, warehouseId: doc.warehouseId, qty: l.qty, kind: 'pret', ref: doc.no, refId: doc.id, date: doc.date, note: 'مرتجع شراء ' + doc.no });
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
      date: doc.date, ref: doc.no, memo: (isReturn ? 'مرتجع شراء' : 'فاتورة شراء') + ' ' + doc.no + ' — ' + supplier.name,
      source: data.kind, sourceId: doc.id, lines: jrLines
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
        await KX.Inventory.moveOut({ productId: l.productId, warehouseId: doc.warehouseId,
qty: l.qty, kind: 'pret', ref: 'CANCEL-' + doc.no, refId: doc.id, note: 'إلغاء ' + doc.no });
}
} else {
const p = await KX.DB.get('products', doc.lines [0].productId);
for (const l of doc.lines) {
await KX.Inventory.moveIn({ productId: l.productId, warehouseId: doc.warehouseId, qty: l.qty, unitCost: p.cost, kind: 'purchase', ref: 'CANCEL-' + doc.no, refId: doc.id, note: 'إلغاء مرتجع ' + doc.no });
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
'+ جديد'));
root.appendChild(UI.el('' +
UI.stat('عدد المستندات', KX.num(ok.length)) +
UI.stat('إجمالي المشتريات', KX.money(KX.sum(ok.map(function (d) { return d.totals.total; }))), 'c-cyan') +
UI.stat('المدفوع للموردين', KX.money(KX.sum(ok.map(function (d) { return d.paid; }))), 'c-green') +
UI.stat('مستحق للموردين', KX.money(KX.sum(ok.map(function (d) { return d.totals.total - d.paid; }))), 'c-amber') +
''));
const card = UI.el('' +
'من تاريخ' +
'إلى تاريخ' +
'بحث' +
'');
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
document.getElementById('puNew').onclick = function () { KX.App.navigate(kind === 'purchase' ? 'new_purchase' : 'new_purchase_return'); };};
}
async function viewPurch(doc, settings) {
const isReturn = doc.kind === 'return';
let html = '' +
'المستند: ' + KX.esc(doc.no) + 'التاريخ: ' + KX.dateAr(doc.date) + '' +
'المورد: ' + KX.esc(doc.partnerName) + '' + UI.badge(doc.status, doc.status === 'معتمد' ? 'green' : 'red') + '' +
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
'الإجمالي: ' + KX.money(doc.totals.total) + (doc.applyTax ? ' (شامل ض.ق.م ' + doc.taxRate + '%)' : '') + ' — مدفوع: ' + KX.money(doc.paid) + '';
const m = UI.modal({ title: (isReturn ? '↩️ مرتجع شراء' : '🚚 فاتورة شراء') + ' ' + doc.no, wide: true, body: html, footer: true });
const print = UI.el('🖨️ طباعة');
print.onclick = function () {
const body = 'رقم المستند: ' + KX.esc(doc.no) + 'التاريخ: ' + doc.date + 'المورد: ' + KX.esc(doc.partnerName) + '' +
'#الصنفالكميةالسعرالإجمالي' +
doc.lines.map(function (l, i) { return '' + (i + 1) + '' + KX.esc(l.productName) + '' + KX.fmt(l.qty) + '' + KX.fmt(l.price) + '' + KX.fmt(l.total) + ''; }).join('') +
'الإجمالي النهائي' + KX.fmt(doc.totals.total) + '';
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
'' +
'' +
'المورد *— اختر المورد —' +
suppliers.map(function (c) { return '' + KX.esc(c.name) + ' (' + KX.fmt(c.balance || 0) + ')'; }).join('') + '' +
'التاريخ' +
'المخزن' +
whs.map(function (w) { return '' + KX.esc(w.name) + ''; }).join('') + '' +
'' +
'أصناف الفاتورة + إضافة سطر' +
'' +
'الصنفالكميةسعر التكلفةخصم %الإجمالي' +
'' +
'' +
'طريقة السدادآجل للموردنقدي (مدفوع بالكامل)دفعة مقدمة + آجل' +
'المدفوع الآن' +
'الخزينة / البنك' +
treasuries.map(function (t) { return '' + KX.esc(t.name) + ''; }).join('') + '' +
' <input type="checkbox" id="peTax"' + (s.taxRate > 0 ? ' checked' : '') + '> ض.ق.م مشتريات (' + s.taxRate + '%)' +
'' +
'ملاحظات' +
'💾 حفظ واعتمادرجوع' +
'');
root.appendChild(card);
const tbody = card.querySelector('#peLines');
function addLine() {
const tr = document.createElement('tr');
const opts = prods.map(function (p) { return '' + KX.esc(p.name) + ''; }).join('');
tr.innerHTML = '— اختر الصنف —' + opts + '' +
'' +
'' +
'' +
'0.00' +
'🗑️';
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
'الإجمالي: ' + KX.money(t.subtotal) + ' — الخصم: ' + KX.money(t.discount) + '' +
(card.querySelector('#peTax').checked ? ' — ض.ق.م: ' + KX.money(t.tax) : '') +
' — النهائي: ' + KX.money(t.total) + '' +
' — المستحق للمورد: ' + KX.money(KX.round2(t.total - (Number(document.getElementById('pePaid').value) || 0))) + '';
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
