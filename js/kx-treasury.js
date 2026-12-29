/* =========================================================
   Korvexa Cloud ERP v9 — kx-treasury.js
   Cash/bank treasuries, receipt & payment vouchers, expenses,
   inter-treasury transfers, fixed assets with depreciation.
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const PAGES = KX.pages;
  const UI = KX.UI;

  /* ============================================================
     PAGE: Treasuries
     ============================================================ */
  PAGES.treasuries = async function (root) {
    const trs = await KX.DB.all('treasuries');
    root.appendChild(UI.pageHeader('الخزائن والبنوك', '🏦', 'أرصدة النقدية والبنوك لحظياً', '<button class="btn btn-primary" id="trAdd">+ إضافة خزينة / بنك</button>'));

    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('إجمالي النقدية والبنوك', KX.money(KX.sum(trs.map(function (t) { return t.balance; }))), 'c-cyan', trs.length + ' خزينة/حساب') +
      '</div>'));

    const card = UI.el('<div class="card"><div id="trTable"></div></div>');
    root.appendChild(card);
    function render() {
      document.getElementById('trTable').innerHTML = UI.table({
        columns: [
          { label: 'الكود', fmt: function (r) { return '<b class="mono">' + KX.esc(r.code || '') + '</b>'; } },
          { label: 'الاسم', fmt: function (r) { return '<b>' + KX.esc(r.name) + '</b>'; } },
          { label: 'النوع', fmt: function (r) { return UI.badge(r.kind === 'bank' ? 'بنك' : 'نقدية', r.kind === 'bank' ? 'blue' : 'green'); } },
          { label: 'الحساب المحاسبي', key: 'accountCode', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'الرصيد', fmt: function (r) { return '<b>' + KX.money(r.balance) + '</b>'; }, cls: 'num' }
        ],
        rows: trs, emptyMsg: 'لا توجد خزائن'
      });
    }
    render();

    document.getElementById('trAdd').onclick = async function () {
      await UI.formModal({
        title: 'إضافة خزينة / حساب بنك',
        fields: [
          { name: 'name', label: 'الاسم (مثال: بنك مصر — حساب جاري)', type: 'text', required: true },
          { name: 'kind', label: 'النوع', type: 'select', options: [{ value: 'cash', label: 'نقدية (خزينة)' }, { value: 'bank', label: 'بنك' }] },
          { name: 'bank', label: 'اسم البنك (للبنوك)', type: 'text' },
          { name: 'openBal', label: 'الرصيد الافتتاحي', type: 'number', value: 0, min: 0, step: 0.01 }
        ],
        submitLabel: 'حفظ',
        onSubmit: async function (v) {
          const parentCode = v.kind === 'bank' ? '1102' : '1101';
          const accCode = await KX.Acc.ensureSubAccount(parentCode, v.name);
          const seq = await KX.DB.nextNo('treasury');
          const rec = { id: KX.uid('tr'), code: 'TR-' + String(seq).padStart(2, '0'), name: v.name, kind: v.kind, bank: v.bank || '', accountCode: accCode, balance: 0, active: true };
          await KX.DB.put('treasuries', rec);
          if (v.openBal > 0) {
            await KX.Acc.post({
              date: KX.today(), ref: 'OPEN-' + rec.code, memo: 'رصيد افتتاحي — ' + v.name, source: 'opening',
              lines: [{ code: accCode, debit: v.openBal, credit: 0 }, { code: '3101', debit: 0, credit: v.openBal }]
            });
            rec.balance = v.openBal;
            await KX.DB.put('treasuries', rec);
          }
          UI.toast('تم إنشاء الحساب', 'success');
          KX.App.navigate('treasuries');
        }
      });
    };
  };

  /* ============================================================
     Vouchers (receipt / payment)
     ============================================================ */
  async function voucherPage(root, kind) {
    const s = await KX.DB.getSettings();
    const isRec = kind === 'receipt';
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const accounts = await KX.DB.all('accounts');
    const vouchers = (await KX.DB.byIndex('vouchers', 'kind', kind)).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });

    root.appendChild(UI.pageHeader(isRec ? 'سندات القبض' : 'سندات الصرف', isRec ? '📥' : '📤', isRec ? 'تحصيل نقدية أو شيكات من العملاء وأطراف أخرى' : 'صرف نقدية للعملاء والموردين والمصروفات', '<button class="btn btn-primary" id="vNew">+ سند جديد</button>'));

    const card = UI.el('<div class="card"><div id="vTable"></div></div>');
    root.appendChild(card);
    function render() {
      document.getElementById('vTable').innerHTML = UI.table({
        columns: [
          { label: 'رقم السند', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'الطرف', key: 'partnerName', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'الخزينة', fmt: function (v, r) { return KX.esc(r.treasuryName || '—'); } },
          { label: 'الحساب المقابل', key: 'accCode', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'المبلغ', key: 'amount', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
          { label: 'البيان', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, v === 'معتمد' ? 'green' : 'red'); } }
        ],
        rows: vouchers.slice(0, 150), emptyMsg: 'لا توجد سندات بعد',
        onRow: function (r) { KX.App.navigate('voucher_detail', r.id); }
      });
    }
    render();

    document.getElementById('vNew').onclick = async function () {
      const partnerOpts = '<option value="">— بدون (طرف عام) —</option>' + (await KX.DB.all('partners')).map(function (p) { return '<option value="' + p.id + '">' + KX.esc(p.name) + ' (' + (p.kind === 'customer' ? 'عميل' : 'مورد') + ')</option>'; }).join('');
      const accOpts = accounts.filter(function (a) { return isRec ? true : a.type === 'مصروفات' || a.code === '2101'; })
        .map(function (a) { return '<option value="' + a.code + '">' + a.code + ' — ' + KX.esc(a.name) + '</option>'; }).join('');
      const body = UI.el('<div><div class="form-grid">' +
        '<div class="form-group"><label>الخزينة / البنك *</label><select class="form-control" id="vcTr">' + trs.map(function (t) { return '<option value="' + t.id + '">' + KX.esc(t.name) + ' (' + KX.fmt(t.balance) + ')</option>'; }).join('') + '</select></div>' +
        '<div class="form-group"><label>التاريخ</label><input type="date" class="form-control" id="vcDate" value="' + KX.today() + '"></div>' +
        '<div class="form-group"><label>الطرف</label><select class="form-control" id="vcP">' + partnerOpts + '</select></div>' +
        '<div class="form-group"><label>' + (isRec ? 'الحساب الدائن (مصدر النقدية)' : 'الحساب المدين (وجه الصرف)') + '</label><select class="form-control" id="vcAcc">' + accOpts + '</select></div>' +
        '<div class="form-group"><label>المبلغ *</label><input type="number" class="form-control num" id="vcAmt" min="0.01" step="0.01"></div>' +
        '<div class="form-group"><label>البيان</label><input class="form-control" id="vcNote"></div>' +
        '</div><div class="form-hint" style="margin-top:8px;">عند اختيار طرف (عميل/مورد) سيُسمّى الحساب المقابل تلقائياً بحساب العميل/المورد ويُحدّث رصيده.</div></div>');

      const m = UI.modal({ title: isRec ? '📥 سند قبض جديد' : '📤 سند صرف جديد', body: body, footer: true });
      const save = UI.el('<button class="btn btn-primary">💾 حفظ وترحيل</button>');
      m.foot.appendChild(save);
      save.onclick = async function () {
        const trId = body.querySelector('#vcTr').value;
        const amount = Number(body.querySelector('#vcAmt').value || 0);
        if (!(amount > 0)) return UI.toast('أدخل مبلغاً صحيحاً', 'warn');
        const tr = await KX.DB.get('treasuries', trId);
        const partnerId = body.querySelector('#vcP').value || null;
        const partner = partnerId ? await KX.DB.get('partners', partnerId) : null;
        const accCode = partner ? (partner.kind === 'customer' ? '1103' : '2101') : body.querySelector('#vcAcc').value;
        if (!accCode) return UI.toast('اختر الحساب المقابل', 'warn');

        const seq = await KX.DB.nextNo('voucher');
        const s2 = await KX.DB.getSettings();
        const no = (s2.prefixes.voucher || 'VCH-') + String((s2.nextSeq.voucher || 101) + seq - 1);
        const date = body.querySelector('#vcDate').value || KX.today();
        const note = body.querySelector('#vcNote').value || (isRec ? 'سند قبض' : 'سند صرف');

        const jrLines = isRec
          ? [{ code: tr.accountCode, debit: amount, credit: 0 }, { code: accCode, debit: 0, credit: amount }]
          : [{ code: accCode, debit: amount, credit: 0 }, { code: tr.accountCode, debit: 0, credit: amount }];
        try {
          const entry = await KX.Acc.post({ date: date, ref: no, memo: note + ' — ' + (partner ? partner.name : ''), source: kind, lines: jrLines });
          const rec = {
            id: KX.uid('vc'), kind: kind, no: no, date: date,
            partnerId: partnerId, partnerName: partner ? partner.name : '',
            treasuryId: tr.id, treasuryName: tr.name, accCode: accCode,
            amount: amount, note: note, journalId: entry.id, status: 'معتمد',
            createdAt: KX.now(), createdBy: (KX.session && KX.session.username) || 'نظام'
          };
          await KX.DB.put('vouchers', rec);
          await KX.Acc.adjustTreasury(tr.id, isRec ? amount : -amount);
          if (partner) await KX.Acc.adjustPartner(partner.id, isRec ? -amount : amount);
          await KX.DB.audit('voucher_' + kind, no + ' بمبلغ ' + amount);
          UI.toast('تم ترحيل السند ' + no, 'success');
          m.close();
          KX.App.refresh();
        } catch (e) { UI.toast(e.message, 'error'); }
      };
    };
  }
  PAGES.vouchers = async function (root) {
    // combined vouchers page with tabs
    root.appendChild(UI.pageHeader('سندات القبض والصرف', '🧾', 'حركة النقدية عبر السندات — كل سند يولد قيداً محاسبياً متوازناً'));
    const tabs = UI.el('<div class="tabs"><button class="tab-btn active" data-t="receipt">📥 القبض</button><button class="tab-btn" data-t="payment">📤 الصرف</button></div>');
    const pane = UI.el('<div id="vPane"></div>');
    root.appendChild(tabs); root.appendChild(pane);
    tabs.querySelectorAll('.tab-btn').forEach(function (b) {
      b.onclick = function () {
        tabs.querySelectorAll('.tab-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        loadV(b.getAttribute('data-t'));
      };
    });
    async function loadV(k) {
      pane.innerHTML = '';
      await voucherPage(pane, k);
    }
    loadV('receipt');
  };

  /* ============================================================
     Expenses
     ============================================================ */
  PAGES.expenses = async function (root) {
    const s = await KX.DB.getSettings();
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const accounts = (await KX.DB.all('accounts')).filter(function (a) { return a.type === 'مصروفات'; });
    const rows = (await KX.DB.all('expenses')).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });

    root.appendChild(UI.pageHeader('المصروفات', '💸', 'تسجيل المصروفات التشغيلية مع قيد صرف تلقائي', '<button class="btn btn-primary" id="exNew">+ مصروف جديد</button>'));
    root.appendChild(UI.el('<div class="kpi-row">' + UI.stat('إجمالي المصروفات', KX.money(KX.sum(rows.map(function (r) { return r.amount; }))), 'c-red', rows.length + ' عملية') + '</div>'));

    const card = UI.el('<div class="card"><div id="exTable"></div></div>');
    root.appendChild(card);
    function render() {
      document.getElementById('exTable').innerHTML = UI.table({
        columns: [
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'الصنف المحاسبي', key: 'accCode', fmt: function (v, r) { return '<b class="mono">' + KX.esc(v) + '</b> ' + KX.esc(r.accName || ''); } },
          { label: 'المستفيد', key: 'beneficiary', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'الخزينة', key: 'treasuryName' },
          { label: 'المبلغ', key: 'amount', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
          { label: 'البيان', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } }
        ],
        rows: rows.slice(0, 150), emptyMsg: 'لا توجد مصروفات مسجلة',
        onRow: function (r) { KX.App.navigate('expense_detail', r.id); }
      });
    }
    render();

    document.getElementById('exNew').onclick = async function () {
      await UI.formModal({
        title: 'تسجيل مصروف جديد',
        fields: [
          { name: 'date', label: 'التاريخ', type: 'date', value: KX.today(), required: true },
          { name: 'accCode', label: 'حساب المصروف', type: 'select', required: true, options: accounts.map(function (a) { return { value: a.code, label: a.code + ' — ' + a.name }; }) },
          { name: 'amount', label: 'المبلغ', type: 'number', required: true, min: 0.01, step: 0.01 },
          { name: 'treasuryId', label: 'ادفع من', type: 'select', required: true, options: trs.map(function (t) { return { value: t.id, label: t.name + ' (' + KX.fmt(t.balance) + ')' }; }) },
          { name: 'beneficiary', label: 'المستفيد', type: 'text' },
          { name: 'note', label: 'البيان', type: 'text' }
        ],
        submitLabel: 'حفظ وصرف',
        onSubmit: async function (v) {
          const tr = await KX.DB.get('treasuries', v.treasuryId);
          const acc = await KX.DB.get('accounts', v.accCode);
          if (v.amount > tr.balance) UI.toast('تنبيه: رصيد الخزينة لا يكفي (سيُسجل بالسالب)', 'warn');
          const seq = await KX.DB.nextNo('expense');
          const ref = 'EXP-' + String(100 + seq);
          const entry = await KX.Acc.post({
            date: v.date, ref: ref, memo: 'مصروف: ' + (v.note || acc.name), source: 'expense',
            lines: [{ code: v.accCode, debit: v.amount, credit: 0 }, { code: tr.accountCode, debit: 0, credit: v.amount }]
          });
          await KX.DB.put('expenses', {
            id: KX.uid('ex'), no: ref, date: v.date, accCode: v.accCode, accName: acc.name,
            amount: v.amount, treasuryId: tr.id, treasuryName: tr.name,
            beneficiary: v.beneficiary || '', note: v.note || '', journalId: entry.id, createdAt: KX.now()
          });
          await KX.Acc.adjustTreasury(tr.id, -v.amount);
          await KX.DB.audit('expense', ref + ' بمبلغ ' + v.amount);
          UI.toast('تم تسجيل المصروف وصرف القيمة', 'success');
          KX.App.refresh();
        }
      });
    };
  };

  /* ============================================================
     Treasury transfers (cash <-> bank)
     ============================================================ */
  PAGES.treasury_transfers = async function (root) {
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    root.appendChild(UI.pageHeader('تحويلات بين الخزائن والبنوك', '💱', 'نقل سيولة من خزينة إلى أخرى (نقد ↔ بنك) بقيد مزدوج'));

    const card = UI.el('<div class="card"><div class="form-grid">' +
      '<div class="form-group"><label>من *</label><select class="form-control" id="ttFrom">' + trs.map(function (t) { return '<option value="' + t.id + '">' + KX.esc(t.name) + ' (' + KX.fmt(t.balance) + ')</option>'; }).join('') + '</select></div>' +
      '<div class="form-group"><label>إلى *</label><select class="form-control" id="ttTo">' + trs.map(function (t) { return '<option value="' + t.id + '">' + KX.esc(t.name) + ' (' + KX.fmt(t.balance) + ')</option>'; }).join('') + '</select></div>' +
      '<div class="form-group"><label>المبلغ *</label><input type="number" class="form-control num" id="ttAmt" min="0.01" step="0.01"></div>' +
      '<div class="form-group"><label>&nbsp;</label><button class="btn btn-primary" id="ttGo">💱 تنفيذ التحويل</button></div></div></div>');
    root.appendChild(card);

    document.getElementById('ttGo').onclick = async function () {
      const fromId = document.getElementById('ttFrom').value, toId = document.getElementById('ttTo').value;
      const amount = Number(document.getElementById('ttAmt').value || 0);
      if (fromId === toId) return UI.toast('اختر خزينتين مختلفتين', 'warn');
      if (!(amount > 0)) return UI.toast('أدخل مبلغاً صحيحاً', 'warn');
      const from = await KX.DB.get('treasuries', fromId), to = await KX.DB.get('treasuries', toId);
      try {
        await KX.Acc.post({
          date: KX.today(), ref: 'TRF-' + String(Date.now()).slice(-6), memo: 'تحويل سيولة: ' + from.name + ' → ' + to.name, source: 'transfer',
          lines: [{ code: to.accountCode, debit: amount, credit: 0 }, { code: from.accountCode, debit: 0, credit: amount }]
        });
        await KX.Acc.adjustTreasury(from.id, -amount);
        await KX.Acc.adjustTreasury(to.id, amount);
        UI.toast('تم التحويل بنجاح', 'success');
        KX.App.refresh();
      } catch (e) { UI.toast(e.message, 'error'); }
    };
  };

  /* ============================================================
     Fixed assets + depreciation
     ============================================================ */
  PAGES.assets = async function (root) {
    const s = await KX.DB.getSettings();
    const rows = (await KX.DB.all('assets')).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });

    root.appendChild(UI.pageHeader('الأصول الثابتة والإهلاك', '🏗️', 'سجل الأصول مع الإهلاك الشهري بالقسط الثابت وترحيله محاسبياً', '<button class="btn btn-primary" id="asNew">+ إضافة أصل</button>'));

    const totCost = KX.sum(rows.map(function (r) { return r.cost; }));
    const totDep = KX.sum(rows.map(function (r) { return r.accDep; }));
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('عدد الأصول', KX.num(rows.length)) +
      UI.stat('تكلفة الشراء', KX.money(totCost), 'c-cyan') +
      UI.stat('مجمع الإهلاك', KX.money(totDep), 'c-amber') +
      UI.stat('القيمة الدفترية', KX.money(KX.round2(totCost - totDep)), 'c-green') +
      '</div>'));

    const card = UI.el('<div class="card"><div id="asTable"></div><div class="flex-row" style="margin-top:12px;"><button class="btn btn-primary" id="asDep">⚙️ ترحيل إهلاك الشهر الحالي</button></div></div>');
    root.appendChild(card);
    function render() {
      document.getElementById('asTable').innerHTML = UI.table({
        columns: [
          { label: 'الكود', key: 'code', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'الأصل', key: 'name', fmt: function (v, r) { return '<b>' + KX.esc(v) + '</b><div class="form-hint">' + KX.dateAr(r.date) + '</div>'; } },
          { label: 'التكلفة', key: 'cost', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'العمر (شهر)', key: 'lifeMonths', fmt: function (v) { return KX.num(v); }, cls: 'num' },
          { label: 'الإهلاك الشهري', key: 'monthlyDep', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'مجمع الإهلاك', key: 'accDep', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'القيمة الدفترية', fmt: function (v, r) { return '<b>' + KX.money(KX.round2(r.cost - r.accDep)) + '</b>'; }, cls: 'num' },
          { label: 'الحالة', fmt: function (v, r) { return r.accDep >= r.cost ? UI.badge('مستهلِك بالكامل', 'gray') : UI.badge('قيد الاستخدام', 'green'); } }
        ],
        rows: rows, emptyMsg: 'لا توجد أصول مسجلة'
      });
    }
    render();

    document.getElementById('asNew').onclick = async function () {
      await UI.formModal({
        title: 'إضافة أصل ثابت',
        fields: [
          { name: 'name', label: 'اسم الأصل', type: 'text', required: true },
          { name: 'cost', label: 'تكلفة الشراء', type: 'number', required: true, min: 0.01, step: 0.01 },
          { name: 'lifeMonths', label: 'العمر الإنتاجي (بالأشهر)', type: 'number', required: true, min: 1 },
          { name: 'date', label: 'تاريخ الشراء', type: 'date', value: KX.today(), required: true },
          { name: 'pay', label: 'طريقة الشراء', type: 'select', options: [{ value: 'bank', label: 'من البنك (قيد آلي)' }, { value: 'cash', label: 'نقدية (قيد آلي)' }, { value: 'credit', label: 'آجل على المورد (بدون قيد نقدية)' }] },
          { name: 'treasuryId', label: 'الخزينة (للنقدي/البنك)', type: 'select', options: trs.map(function (t) { return { value: t.id, label: t.name }; }) }
        ],
        submitLabel: 'حفظ الأصل',
        onSubmit: async function (v) {
          const seq = await KX.DB.nextNo('asset');
          const code = (s.prefixes.asset || 'AST-') + String((s.nextSeq.asset || 1) + seq - 1);
          const rec = {
            id: KX.uid('as'), code: code, name: v.name, cost: v.cost, lifeMonths: v.lifeMonths,
            monthlyDep: KX.round2(v.cost / v.lifeMonths), accDep: 0, date: v.date,
            createdAt: KX.now(), createdBy: (KX.session && KX.session.username) || 'نظام'
          };
          // acquisition journal
          let payLines;
          if (v.pay === 'credit') {
            payLines = [{ code: '1201', debit: v.cost, credit: 0 }, { code: '2101', debit: 0, credit: v.cost }];
          } else {
            const tr = await KX.DB.get('treasuries', v.treasuryId);
            if (!tr) throw new Error('اختر الخزينة');
            payLines = [{ code: '1201', debit: v.cost, credit: 0 }, { code: tr.accountCode, debit: 0, credit: v.cost }];
            await KX.Acc.adjustTreasury(tr.id, -v.cost);
          }
          const entry = await KX.Acc.post({ date: v.date, ref: code, memo: 'شراء أصل ثابت: ' + v.name, source: 'asset', lines: payLines });
          rec.journalId = entry.id;
          await KX.DB.put('assets', rec);
          await KX.DB.audit('asset_create', code + ' — ' + v.name);
          UI.toast('تم تسجيل الأصل وترحيل قيد الشراء', 'success');
          KX.App.refresh();
        }
      });
    };

    document.getElementById('asDep').onclick = async function () {
      const month = KX.monthOf(KX.today());
      const active = rows.filter(function (r) { return r.accDep < r.cost - 0.01 && (!r.lastDepMonth || r.lastDepMonth < month); });
      if (!active.length) return UI.toast('لا توجد أصول مستحقة للإهلاك هذا الشهر', 'info');
      const total = KX.sum(active.map(function (r) { return Math.min(r.monthlyDep, r.cost - r.accDep); }));
      const ok = await UI.confirm('سيتم ترحيل إهلاك ' + active.length + ' أصل بإجمالي ' + KX.money(total) + ' (قيد: 5105 مدين / 1202 دائن). متابعة؟');
      if (!ok) return;
      await KX.Acc.post({
        date: KX.today(), ref: 'DEP-' + month, memo: 'إهلاك شهري لعدد ' + active.length + ' أصل — شهر ' + month, source: 'depreciation',
        lines: [{ code: '5105', debit: total, credit: 0 }, { code: '1202', debit: 0, credit: total }]
      });
      for (const r of active) {
        r.accDep = KX.round2(r.accDep + Math.min(r.monthlyDep, r.cost - r.accDep));
        r.lastDepMonth = month;
        await KX.DB.put('assets', r);
      }
      await KX.DB.audit('depreciation', 'إهلاك شهر ' + month + ' بمبلغ ' + total);
      UI.toast('تم ترحيل الإهلاك الشهري', 'success');
      KX.App.refresh();
    };
  };
})();
