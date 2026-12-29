/* ============================================================================
   Korvexa Cloud ERP v14.0 — Production Double-Entry Accounting Engine
   Full Replacement: Syncs Chart of Accounts & Journal Entries to PostgreSQL
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const Acc = (KX.Acc = {});
  const PAGES = (KX.pages = KX.pages || {});

  /* ============================================================
     ENGINE
     ============================================================ */
  Acc.SOURCES = {
    manual: 'قيد يدوي', invoice: 'فاتورة مبيعات', pos: 'نقاط بيع', sret: 'مرتجع مبيعات',
    purchase: 'فاتورة شراء', pret: 'مرتجع شراء', receipt: 'سند قبض', payment: 'سند صرف',
    expense: 'مصروف', payroll: 'مرتبات', asset: 'أصل ثابت', depreciation: 'إهلاك',
    opening: 'قيد افتتاحي', transfer: 'تحويل خزينة', reverse: 'قيد عكسي'
  };

  /** Post a validated double-entry journal record and sync to PostgreSQL. */
  Acc.post = async function (data) {
    const s = await KX.DB.getSettings();
    const lines = (data.lines || []).map(function (l) {
      return {
        code: String(l.code),
        name: l.name || '',
        debit: KX.round2(l.debit || 0),
        credit: KX.round2(l.credit || 0)
      };
    }).filter(function (l) { return l.debit > 0 || l.credit > 0; });

    if (!lines.length) throw new Error('القيد لا يحتوي على سطور');
    const debits = KX.sum(lines.map(function (l) { return l.debit; }));
    const credits = KX.sum(lines.map(function (l) { return l.credit; }));
    if (Math.abs(debits - credits) > 0.009) throw new Error('القيد غير متوازن: مدين ' + KX.fmt(debits) + ' ≠ دائن ' + KX.fmt(credits));
    if (debits <= 0) throw new Error('قيمة القيد يجب أن تكون أكبر من صفر');

    const codes = {};
    lines.forEach(function (l) { codes[l.code] = true; });
    for (const c of Object.keys(codes)) {
      const acc = await KX.DB.get('accounts', c);
      if (!acc) throw new Error('حساب غير موجود في دليل الحسابات: ' + c);
      lines.forEach(function (l) { if (l.code === c) l.name = acc.name; });
    }

    const seq = await KX.DB.nextNo('journal');
    const entry = {
      id: KX.uid('jr'),
      no: (s.prefixes.journal || 'JR-') + String(s.nextSeq.journal + seq - 1),
      date: data.date || KX.today(),
      ref: data.ref || '',
      memo: data.memo || '',
      source: data.source || 'manual',
      sourceId: data.sourceId || null,
      lines: lines,
      createdAt: KX.now(),
      createdBy: (KX.session && KX.session.username) || 'نظام',
      reversed: false
    };
    await KX.DB.put('journal', entry);

    // Sync Journal Entry to PostgreSQL Cloud
    if (KX.Cloud && KX.Cloud.pushJournalEntry) {
      KX.Cloud.pushJournalEntry(entry).catch(function () {});
    }

    return entry;
  };

  /** Reverse a posted entry (books are append-only). */
  Acc.reverse = async function (entryId, reason) {
    const src = await KX.DB.get('journal', entryId);
    if (!src) throw new Error('القيد غير موجود');
    if (src.reversed) throw new Error('هذا القيد معكوس بالفعل');
    const rev = await Acc.post({
      date: KX.today(),
      ref: 'REV-' + src.no,
      memo: 'قيد عكسي للقيد ' + src.no + (reason ? ' — ' + reason : ''),
      source: 'reverse',
      sourceId: src.id,
      lines: src.lines.map(function (l) {
        return { code: l.code, debit: l.credit, credit: l.debit, name: l.name };
      })
    });
    src.reversed = true;
    src.reversedById = rev.id;
    await KX.DB.put('journal', src);
    await KX.DB.audit('journal_reverse', 'عكس القيد ' + src.no);

    if (KX.Cloud && KX.Cloud.getTenantId && KX.Cloud.getTenantId()) {
      KX.Cloud.table('journal_entries').update(
        '?tenant_id=eq.' + KX.Cloud.getTenantId() + '&entry_number=eq.' + encodeURIComponent(src.no),
        { status: 'void' }
      ).catch(function () {});
    }
    return rev;
  };

  Acc.accountBalance = async function (code, toDate) {
    const entries = await KX.DB.all('journal');
    let bal = 0;
    entries.forEach(function (e) {
      if (e.reversed) return;
      if (toDate && e.date > toDate) return;
      e.lines.forEach(function (l) { if (l.code === code) bal += (l.debit - l.credit); });
    });
    return KX.round2(bal);
  };

  Acc.ensureSubAccount = async function (parentCode, name) {
    const parent = await KX.DB.get('accounts', parentCode);
    if (!parent) throw new Error('الحساب الأب غير موجود');
    const existing = (await KX.DB.all('accounts')).filter(function (a) { return a.name === name && a.parent === parentCode; });
    if (existing.length) return existing[0].code;
    const subs = (await KX.DB.all('accounts')).filter(function (a) { return a.parent === parentCode; });
    const code = parentCode + '-' + String(subs.length + 1).padStart(2, '0');
    await KX.DB.put('accounts', { code: code, name: name, type: parent.type, parent: parentCode, active: true, system: false });

    const typeMap = { 'أصول': 'asset', 'خصوم': 'liability', 'حقوق ملكية': 'equity', 'إيرادات': 'revenue', 'مصروفات': 'expense' };
    if (KX.Cloud && KX.Cloud.pushRecord) {
      KX.Cloud.pushRecord('accounts', {
        code: code, name_ar: name, name_en: name,
        type: typeMap[parent.type] || 'asset', is_system: false
      }, 'tenant_id,code').catch(function () {});
    }
    return code;
  };

  Acc.adjustTreasury = async function (treasuryId, delta) {
    const t = await KX.DB.get('treasuries', treasuryId);
    if (!t) throw new Error('الخزينة غير موجودة');
    t.balance = KX.round2((Number(t.balance) || 0) + delta);
    await KX.DB.put('treasuries', t);
    return t;
  };

  Acc.adjustPartner = async function (partnerId, delta) {
    const p = await KX.DB.get('partners', partnerId);
    if (!p) return;
    p.balance = KX.round2((Number(p.balance) || 0) + delta);
    await KX.DB.put('partners', p);

    if (KX.Cloud && KX.Cloud.getTenantId && KX.Cloud.getTenantId() && p.id && p.id.length === 36) {
      KX.Cloud.table('partners').update('?id=eq.' + p.id, { balance: p.balance }).catch(function () {});
    }
    return p;
  };

  /* ============================================================
     PAGE: Chart of Accounts
     ============================================================ */
  const TYPE_COLORS = { 'أصول': 'blue', 'خصوم': 'amber', 'حقوق ملكية': 'violet', 'إيرادات': 'green', 'مصروفات': 'red' };

  PAGES.coa = async function (root) {
    const accounts = await KX.DB.all('accounts');
    accounts.sort(function (a, b) { return a.code.localeCompare(b.code); });
    const balances = {};
    const entries = await KX.DB.all('journal');
    entries.forEach(function (e) {
      if (e.reversed) return;
      e.lines.forEach(function (l) {
        balances[l.code] = KX.round2((balances[l.code] || 0) + (l.debit - l.credit));
      });
    });

    root.appendChild(KX.UI.pageHeader('دليل الحسابات (شجرة الحسابات)', '🌳', 'الهيكل المحاسبي الكامل للمنشأة مع الأرصدة الحية', '<button class="btn btn-primary" id="accAdd">+ إضافة حساب</button>'));

    const byType = KX.groupBy(accounts, function (a) { return a.type; });
    const order = ['أصول', 'خصوم', 'حقوق ملكية', 'إيرادات', 'مصروفات'];
    const card = KX.UI.el('<div class="card"></div>');
    order.forEach(function (type) {
      const list = byType[type] || [];
      if (!list.length) return;
      let html = '<div class="card-title">' + KX.UI.badge(type, TYPE_COLORS[type] || 'gray') + '</div>' +
        '<div class="table-wrap"><table class="kx-table"><thead><tr><th style="width:130px;">الكود</th><th>اسم الحساب</th><th style="width:120px;">الطبيعة</th><th style="width:150px;" class="num">الرصيد الحالي</th></tr></thead><tbody>';
      list.forEach(function (a) {
        const bal = balances[a.code] || 0;
        const normal = (type === 'أصول' || type === 'مصروفات') ? bal : -bal;
        html += '<tr><td><b class="mono">' + KX.esc(a.code) + '</b>' + (a.parent ? '<div class="form-hint">فرعي من ' + KX.esc(a.parent) + '</div>' : '') + '</td>' +
          '<td style="font-weight:700;">' + KX.esc(a.name) + '</td>' +
          '<td>' + (normal >= 0 ? KX.UI.badge('مدين', 'blue') : KX.UI.badge('دائن', 'amber')) + '</td>' +
          '<td class="num">' + KX.money(Math.abs(bal)) + '</td></tr>';
      });
      html += '</tbody></table></div>';
      card.appendChild(KX.UI.el(html));
    });
    root.appendChild(card);

    document.getElementById('accAdd').onclick = async function () {
      const typeOpts = order.map(function (t) { return { value: t, label: t }; });
      const typeMap = { 'أصول': 'asset', 'خصوم': 'liability', 'حقوق ملكية': 'equity', 'إيرادات': 'revenue', 'مصروفات': 'expense' };
      await KX.UI.formModal({
        title: 'إضافة حساب جديد',
        fields: [
          { name: 'code', label: 'كود الحساب', type: 'text', required: true, hint: 'مثال: 1103 أو 1103-02 للحسابات الفرعية' },
          { name: 'name', label: 'اسم الحساب', type: 'text', required: true },
          { name: 'type', label: 'التصنيف', type: 'select', required: true, options: typeOpts },
          { name: 'parent', label: 'الحساب الأب (اختياري)', type: 'text' }
        ],
        submitLabel: 'إضافة الحساب',
        onSubmit: async function (v) {
          const code = v.code.trim(), name = v.name.trim();
          const exists = await KX.DB.get('accounts', code);
          if (exists) throw new Error('كود الحساب موجود بالفعل');
          await KX.DB.put('accounts', { code: code, name: name, type: v.type, parent: v.parent ? v.parent.trim() : null, active: true, system: false });
          if (KX.Cloud && KX.Cloud.pushRecord) {
            await KX.Cloud.pushRecord('accounts', {
              code: code, name_ar: name, name_en: name,
              type: typeMap[v.type] || 'asset', is_system: false
            }, 'tenant_id,code');
          }
          await KX.DB.audit('account_create', 'إضافة حساب ' + code + ' — ' + name);
          KX.UI.toast('تم إضافة الحساب ومزامنته سحابياً', 'success');
          KX.App.navigate('coa');
        }
      });
    };
  };
  /* ============================================================
     PAGE: Journal list + entry viewer
     ============================================================ */
  Acc.viewEntry = function (entry, settings) {
    let html = '<div class="meta" style="margin-bottom:10px;">' +
      '<span>القيد: <b class="mono">' + KX.esc(entry.no) + '</b></span><span>التاريخ: <b>' + KX.dateAr(entry.date) + '</b></span>' +
      '<span>المصدر: <b>' + KX.esc(KX.Acc.SOURCES[entry.source] || entry.source) + '</b></span>' +
      (entry.ref ? '<span>المرجع: <b class="mono">' + KX.esc(entry.ref) + '</b></span>' : '') +
      (entry.reversed ? '<span>' + KX.UI.badge('معكوس', 'red') + '</span>' : '') + '</div>' +
      (entry.memo ? '<p style="font-weight:700;margin-bottom:10px;">📌 ' + KX.esc(entry.memo) + '</p>' : '') +
      '<table class="kx-table"><thead><tr><th>الحساب</th><th style="width:130px;" class="num">مدين</th><th style="width:130px;" class="num">دائن</th></tr></thead><tbody>';
    entry.lines.forEach(function (l) {
      html += '<tr><td><b class="mono">' + KX.esc(l.code) + '</b> ' + KX.esc(l.name) + '</td>' +
        '<td class="num">' + (l.debit ? KX.fmt(l.debit) : '—') + '</td><td class="num">' + (l.credit ? KX.fmt(l.credit) : '—') + '</td></tr>';
    });
    const totD = KX.sum(entry.lines.map(function (l) { return l.debit; }));
    const totC = KX.sum(entry.lines.map(function (l) { return l.credit; }));
    html += '</tbody><tfoot><tr><td>الإجمالي</td><td class="num">' + KX.fmt(totD) + '</td><td class="num">' + KX.fmt(totC) + '</td></tr></tfoot></table>' +
      '<div class="form-hint">أُنشئ بواسطة: ' + KX.esc(entry.createdBy || '-') + ' في ' + KX.dateTimeAr(entry.createdAt) + '</div>';
    const m = KX.UI.modal({ title: '📋 تفاصيل القيد اليومي', wide: true, body: html, footer: true });
    if (!entry.reversed && KX.can('journal')) {
      const btn = KX.UI.el('<button class="btn btn-danger-soft">↩️ إنشاء قيد عكسي</button>');
      btn.onclick = async function () {
        m.close();
        const ok = await KX.UI.confirm('سيتم إنشاء قيد عكسي لهذا القيد وإلغاء أثره. متابعة؟');
        if (!ok) return;
        await KX.Acc.reverse(entry.id);
        KX.UI.toast('تم إنشاء القيد العكسي', 'success');
        KX.App.navigate('journal');
      };
      m.foot.appendChild(btn);
    }
  };

  PAGES.journal = async function (root) {
    const entries = await KX.DB.all('journal');
    entries.sort(function (a, b) { return (b.date + b.no).localeCompare(a.date + a.no); });
    root.appendChild(KX.UI.pageHeader('دفتر اليومية العامة', '📒', 'جميع القيود المرحلة — لا يمكن تعديل قيد مرحل، فقط عكسه',
      '<button class="btn btn-primary" id="jrNew">+ قيد جديد</button>'));

    const card = KX.UI.el('<div class="card"><div class="filters">' +
      '<div class="form-group"><label>من تاريخ</label><input type="date" class="form-control" id="fFrom"></div>' +
      '<div class="form-group"><label>إلى تاريخ</label><input type="date" class="form-control" id="fTo"></div>' +
      '<div class="form-group"><label>المصدر</label><select class="form-control" id="fSrc"><option value="">الكل</option>' +
      Object.keys(Acc.SOURCES).map(function (k) { return '<option value="' + k + '">' + KX.esc(Acc.SOURCES[k]) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="form-group" style="min-width:180px;"><label>بحث</label><input class="form-control" id="fText" placeholder="رقم / مرجع / بيان"></div>' +
      '</div><div id="jrTable"></div></div>');
    root.appendChild(card);

    function render() {
      const from = document.getElementById('fFrom').value, to = document.getElementById('fTo').value;
      const src = document.getElementById('fSrc').value;
      const q = (document.getElementById('fText').value || '').trim().toLowerCase();
      const rows = entries.filter(function (e) {
        if (from && e.date < from) return false;
        if (to && e.date > to) return false;
        if (src && e.source !== src) return false;
        if (q && !(e.no + ' ' + (e.ref || '') + ' ' + e.memo).toLowerCase().includes(q)) return false;
        return true;
      }).slice(0, 300);
      document.getElementById('jrTable').innerHTML = KX.UI.table({
        columns: [
          { label: 'رقم القيد', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'البيان', key: 'memo', fmt: function (v, r) { return KX.esc(v || '-') + '<div class="form-hint">' + KX.esc(Acc.SOURCES[r.source] || r.source) + (r.ref ? ' — ' + KX.esc(r.ref) : '') + '</div>'; } },
          { label: 'الحسابات', fmt: function (v, r) { return r.lines.map(function (l) { return '<span class="badge gray mono" style="margin:1px;">' + KX.esc(l.code) + '</span>'; }).join(' '); } },
          { label: 'القيمة', fmt: function (v, r) { return '<b class="num">' + KX.money(KX.sum(r.lines.map(function (l) { return l.debit; }))) + '</b>'; }, cls: 'num' },
          { label: 'الحالة', fmt: function (v, r) { return r.reversed ? KX.UI.badge('معكوس', 'red') : KX.UI.badge('مرحّل', 'green'); } },
          { label: 'إجراء', fmt: function (v, r) { return '<button class="btn btn-outline btn-sm" data-view="' + r.id + '">👁️ عرض</button>'; } }
        ],
        rows: rows,
        emptyMsg: 'لا توجد قيود مطابقة',
        onRow: function (r) { KX.App.navigate('journal_detail', r.id); }
      });
      document.querySelectorAll('#jrTable [data-view]').forEach(function (b) {
        b.onclick = function () {
          const e = entries.find(function (x) { return x.id === b.getAttribute('data-view'); });
          if (e) Acc.viewEntry(e);
        };
      });
    }
    ['fFrom', 'fTo', 'fSrc', 'fText'].forEach(function (id) {
      const el = document.getElementById(id);
      el.oninput = render; el.onchange = render;
    });
    render();
    root.appendChild(KX.UI.reportBar(
      function () {
        KX.UI.csv('journal', ['رقم القيد', 'التاريخ', 'المصدر', 'المرجع', 'البيان', 'القيمة', 'الحالة'],
          entries.map(function (e) { return [e.no, e.date, Acc.SOURCES[e.source] || e.source, e.ref || '', e.memo || '', KX.sum(e.lines.map(function (l) { return l.debit; })), e.reversed ? 'معكوس' : 'مرحّل']; }));
      },
      null
    ));

    document.getElementById('jrNew').onclick = function () { KX.App.navigate('new_journal'); };
  };

  /* ============================================================
     PAGE: New manual journal (dynamic balanced lines)
     ============================================================ */
  PAGES.new_journal = async function (root) {
    const accounts = await KX.DB.all('accounts');
    accounts.sort(function (a, b) { return a.code.localeCompare(b.code); });
    root.appendChild(KX.UI.pageHeader('إنشاء قيد يومية يدوي', '✍️', 'أدخل سطور المدين والدائن — لا يُقبل الحفظ إلا إذا كان القيد متوازناً'));

    const card = KX.UI.el('<div class="card">' +
      '<div class="form-grid" style="margin-bottom:14px;">' +
      '<div class="form-group"><label>التاريخ *</label><input type="date" class="form-control" id="jrDate" value="' + KX.today() + '"></div>' +
      '<div class="form-group"><label>المرجع</label><input class="form-control" id="jrRef" placeholder="رقم مستند / إشارة"></div>' +
      '</div>' +
      '<div class="card-title">سطور القيد <button class="btn btn-outline btn-sm" id="jrAddLine">+ سطر</button></div>' +
      '<div class="table-wrap"><table class="kx-table" id="jrLines"><thead><tr>' +
      '<th style="width:34%;">الحساب</th><th>البيان</th><th style="width:140px;">مدين</th><th style="width:140px;">دائن</th><th style="width:40px;"></th></tr></thead><tbody></tbody>' +
      '<tfoot><tr><td colspan="2">الإجمالي</td><td class="num" id="jrTotD">0.00</td><td class="num" id="jrTotC">0.00</td><td></td></tr></tfoot></table></div>' +
      '<div id="jrBalanceMsg" style="margin-top:10px;"></div>' +
      '<div class="flex-row" style="margin-top:14px;"><button class="btn btn-primary" id="jrSave">💾 ترحيل القيد</button>' +
      '<button class="btn btn-outline" id="jrCancel">إلغاء</button></div></div>');
    root.appendChild(card);

    const tbody = card.querySelector('#jrLines tbody');
    function lineRow() {
      const tr = document.createElement('tr');
      const opts = accounts.map(function (a) { return '<option value="' + a.code + '">' + a.code + ' — ' + KX.esc(a.name) + '</option>'; }).join('');
      tr.innerHTML = '<td><select class="form-control lAcc"><option value="">— اختر الحساب —</option>' + opts + '</select></td>' +
        '<td><input class="form-control lNote" placeholder="بيان السطر"></td>' +
        '<td><input type="number" class="form-control num lD" step="0.01" min="0" value="0"></td>' +
        '<td><input type="number" class="form-control num lC" step="0.01" min="0" value="0"></td>' +
        '<td><button class="btn btn-danger-soft btn-icon lDel">🗑️</button></td>';
      tr.querySelector('.lDel').onclick = function () { tr.remove(); recalc(); };
      tr.querySelectorAll('input').forEach(function (inp) { inp.oninput = recalc; });
      tbody.appendChild(tr);
    }
    function recalc() {
      let d = 0, c = 0;
      tbody.querySelectorAll('tr').forEach(function (tr) {
        d += Number(tr.querySelector('.lD').value || 0);
        c += Number(tr.querySelector('.lC').value || 0);
      });
      d = KX.round2(d); c = KX.round2(c);
      document.getElementById('jrTotD').textContent = KX.fmt(d);
      document.getElementById('jrTotC').textContent = KX.fmt(c);
      const msg = document.getElementById('jrBalanceMsg');
      if (tbody.querySelectorAll('tr').length === 0) { msg.innerHTML = ''; return; }
      msg.innerHTML = Math.abs(d - c) < 0.01 && d > 0
        ? '<span class="badge green">✅ القيد متوازن</span>'
        : '<span class="badge amber">⚖️ فرق التوازن: ' + KX.fmt(Math.abs(d - c)) + ' ' + KX.currency() + ' (مدين ' + KX.fmt(d) + ' / دائن ' + KX.fmt(c) + ')</span>';
    }
    lineRow();
    document.getElementById('jrAddLine').onclick = lineRow;

    document.getElementById('jrCancel').onclick = function () { KX.App.navigate('journal'); };
    document.getElementById('jrSave').onclick = async function () {
      const lines = [];
      tbody.querySelectorAll('tr').forEach(function (tr) {
        const code = tr.querySelector('.lAcc').value;
        if (!code) return;
        lines.push({ code: code, debit: Number(tr.querySelector('.lD').value || 0), credit: Number(tr.querySelector('.lC').value || 0) });
      });
      if (!lines.length) { KX.UI.toast('أضف سطراً واحداً على الأقل بحساب صحيح', 'warn'); return; }
      try {
        const entry = await Acc.post({
          date: document.getElementById('jrDate').value || KX.today(),
          ref: document.getElementById('jrRef').value.trim(),
          memo: document.getElementById('jrRef').value.trim() || 'قيد يدوي',
          source: 'manual',
          lines: lines
        });
        await KX.DB.audit('journal_post', 'قيد يدوي ' + entry.no);
        KX.UI.toast('تم ترحيل القيد ' + entry.no, 'success');
        KX.App.navigate('journal');
      } catch (e) { KX.UI.toast(e.message, 'error'); }
    };
  };

  /* ============================================================
     Financial statements
     ============================================================ */
  async function netBalances(toDate) {
    const entries = await KX.DB.all('journal');
    const bal = {};
    entries.forEach(function (e) {
      if (e.reversed) return;
      if (toDate && e.date > toDate) return;
      e.lines.forEach(function (l) { bal[l.code] = KX.round2((bal[l.code] || 0) + (l.debit - l.credit)); });
    });
    return bal;
  }

  PAGES.trial_balance = async function (root) {
    const accounts = await KX.DB.all('accounts');
    const bal = await netBalances();
    root.appendChild(KX.UI.pageHeader('ميزان المراجعة', '⚖️', 'أرصدة جميع الحسابات مدين/دائن — يجب أن يتساوى الإجماليان'));

    let rowsHtml = '', totD = 0, totC = 0;
    accounts.sort(function (a, b) { return a.code.localeCompare(b.code); });
    accounts.forEach(function (a) {
      const b = bal[a.code] || 0;
      if (!b) return;
      const d = b > 0 ? b : 0, c = b < 0 ? -b : 0;
      totD += d; totC += c;
      rowsHtml += '<tr><td><b class="mono">' + KX.esc(a.code) + '</b></td><td style="font-weight:700;">' + KX.esc(a.name) + '</td><td>' + KX.UI.badge(a.type, TYPE_COLORS[a.type]) + '</td><td class="num">' + (d ? KX.fmt(d) : '—') + '</td><td class="num">' + (c ? KX.fmt(c) : '—') + '</td></tr>';
    });
    totD = KX.round2(totD); totC = KX.round2(totC);
    const okMsg = Math.abs(totD - totC) < 0.01
      ? '<span class="badge green">✅ الميزان متوازن</span>'
      : '<span class="badge red">⛔ اختلال في الميزان بمقدار ' + KX.fmt(Math.abs(totD - totC)) + '</span>';

    const card = KX.UI.el('<div class="card">' + okMsg + KX.UI.table({
      columns: [
        { label: 'الكود', key: 'code' }, { label: 'الحساب', key: 'name' }, { label: 'التصنيف' },
        { label: 'مدين', cls: 'num' }, { label: 'دائن', cls: 'num' }
      ],
      rows: [], emptyMsg: ''
    }) + '<div style="margin-top:12px;" id="tbActions"></div></div>');
    const wrap = card.querySelector('.table-wrap');
    wrap.innerHTML = '<table class="kx-table"><thead><tr><th style="width:110px;">الكود</th><th>اسم الحساب</th><th style="width:110px;">التصنيف</th><th style="width:140px;" class="num">مدين</th><th style="width:140px;" class="num">دائن</th></tr></thead><tbody>' +
      rowsHtml + '</tbody><tfoot><tr><td colspan="3">الإجمالي</td><td class="num">' + KX.fmt(totD) + '</td><td class="num">' + KX.fmt(totC) + '</td></tr></tfoot></table>';
    root.appendChild(card);

    const s = await KX.DB.getSettings();
    const act = KX.UI.reportBar(
      function () {
        KX.UI.csv('trial_balance', ['الكود', 'الحساب', 'التصنيف', 'مدين', 'دائن'], accounts.filter(function (a) { return bal[a.code]; }).map(function (a) {
          const b = bal[a.code];
          return [a.code, a.name, a.type, b > 0 ? b : 0, b < 0 ? -b : 0];
        }));
      },
      function () {
        KX.UI.printDoc('ميزان المراجعة', '<table><thead><tr><th>الكود</th><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>' +
          accounts.filter(function (a) { return bal[a.code]; }).map(function (a) {
            const b = bal[a.code];
            return '<tr><td>' + a.code + '</td><td>' + KX.esc(a.name) + '</td><td>' + (b > 0 ? KX.fmt(b) : '—') + '</td><td>' + (b < 0 ? KX.fmt(-b) : '—') + '</td></tr>';
          }).join('') + '</tbody><tfoot><tr><td colspan="2">الإجمالي</td><td>' + KX.fmt(totD) + '</td><td>' + KX.fmt(totC) + '</td></tr></tfoot></table>', { settings: s });
      }
    );
    card.querySelector('#tbActions').appendChild(act);
  };

  PAGES.income_statement = async function (root) {
    const accounts = await KX.DB.all('accounts');
    const bal = await netBalances();
    const get = function (code) { return bal[code] || 0; };
    const revenues = accounts.filter(function (a) { return a.type === 'إيرادات'; });
    const expenses = accounts.filter(function (a) { return a.type === 'مصروفات'; });
    const totRev = KX.round2(KX.sum(revenues.map(function (a) { return -get(a.code); })));
    const totExp = KX.round2(KX.sum(expenses.map(function (a) { return get(a.code); })));
    const profit = KX.round2(totRev - totExp);

    root.appendChild(KX.UI.pageHeader('قائمة الدخل (الأداء المالي)', '📈', 'الإيرادات ناقص المصروفات = صافي الربح أو الخسارة'));

    function section(title, list, fn) {
      let html = '<div class="card-title">' + title + '</div><div class="table-wrap"><table class="kx-table"><thead><tr><th>الحساب</th><th style="width:160px;" class="num">القيمة</th></tr></thead><tbody>';
      list.forEach(function (a) {
        const v = fn(a);
        if (!v) return;
        html += '<tr><td><b class="mono">' + a.code + '</b> ' + KX.esc(a.name) + '</td><td class="num">' + KX.money(v) + '</td></tr>';
      });
      html += '</tbody></table></div>';
      return html;
    }
    const card = KX.UI.el('<div class="card">' +
      section('الإيرادات', revenues, function (a) { return -get(a.code); }) +
      '<div style="text-align:start;font-weight:800;margin:8px 0;">إجمالي الإيرادات: <span class="text-green">' + KX.money(totRev) + '</span></div>' +
      section('المصروفات', expenses, function (a) { return get(a.code); }) +
      '<div style="font-weight:800;margin:8px 0;">إجمالي المصروفات: <span class="text-red">' + KX.money(totExp) + '</span></div>' +
      '<div class="stat-card ' + (profit >= 0 ? 'c-green' : 'c-red') + '" style="max-width:380px;"><div class="s-label">صافي ' + (profit >= 0 ? 'الربح' : 'الخسارة') + '</div><div class="s-value">' + KX.money(Math.abs(profit)) + '</div><div class="s-hint">' + (profit >= 0 ? 'أداء مربح' : 'أداء خاسر — راجع هيكل التكاليف') + '</div></div>' +
      '<div style="margin-top:12px;" id="isActions"></div></div>');
    root.appendChild(card);

    const s = await KX.DB.getSettings();
    card.querySelector('#isActions').appendChild(KX.UI.reportBar(null, function () {
      KX.UI.printDoc('قائمة الدخل', '<table><thead><tr><th>البند</th><th>القيمة</th></tr></thead><tbody>' +
        revenues.map(function (a) { return '<tr><td>' + KX.esc(a.name) + '</td><td>' + KX.fmt(-get(a.code)) + '</td></tr>'; }).join('') +
        '<tr><td><b>إجمالي الإيرادات</b></td><td><b>' + KX.fmt(totRev) + '</b></td></tr>' +
        expenses.map(function (a) { return '<tr><td>' + KX.esc(a.name) + '</td><td>' + KX.fmt(get(a.code)) + '</td></tr>'; }).join('') +
        '<tr><td><b>إجمالي المصروفات</b></td><td><b>' + KX.fmt(totExp) + '</b></td></tr>' +
        '<tr><td class="grand">' + (profit >= 0 ? 'صافي الربح' : 'صافي الخسارة') + '</td><td class="grand">' + KX.fmt(Math.abs(profit)) + '</td></tr>' +
        '</tbody></table>', { settings: s });
    }));
  };

  PAGES.balance_sheet = async function (root) {
    const accounts = await KX.DB.all('accounts');
    const bal = await netBalances();
    const get = function (code) { return bal[code] || 0; };
    const assets = accounts.filter(function (a) { return a.type === 'أصول'; });
    const liabs = accounts.filter(function (a) { return a.type === 'خصوم'; });
    const equity = accounts.filter(function (a) { return a.type === 'حقوق ملكية'; });
    const totAssets = KX.round2(KX.sum(assets.map(function (a) { return get(a.code); })));
    const totLiab = KX.round2(KX.sum(liabs.map(function (a) { return -get(a.code); })));
    const totEquity = KX.round2(KX.sum(equity.map(function (a) { return -get(a.code); })));
    let profit = 0;
    accounts.forEach(function (a) {
      if (a.type === 'إيرادات') profit += -get(a.code);
      if (a.type === 'مصروفات') profit -= get(a.code);
    });
    profit = KX.round2(profit);
    const right = KX.round2(totLiab + totEquity + profit);

    root.appendChild(KX.UI.pageHeader('الميزانية العمومية (المركز المالي)', '🏦', 'الأصول = الخصوم + حقوق الملكية + أرباح الفترة'));

    function side(title, list, fn) {
      let html = '<div class="card"><div class="card-title">' + title + '</div><div class="table-wrap"><table class="kx-table"><thead><tr><th>الحساب</th><th style="width:160px;" class="num">الرصيد</th></tr></thead><tbody>';
      list.forEach(function (a) {
        const v = fn(a);
        if (!v) return;
        html += '<tr><td><b class="mono">' + a.code + '</b> ' + KX.esc(a.name) + '</td><td class="num">' + KX.money(v) + '</td></tr>';
      });
      html += '</tbody></table></div>';
      return html;
    }
    const left = side('الأصول', assets, function (a) { return get(a.code); }) +
      '<div class="card"><div class="stat-card c-cyan"><div class="s-label">إجمالي الأصول</div><div class="s-value">' + KX.money(totAssets) + '</div></div></div>';
    const rightHtml = side('الخصوم', liabs, function (a) { return -get(a.code); }) +
      side('حقوق الملكية', equity, function (a) { return -get(a.code); }) +
      '<div class="card"><div class="card-title">أرباح الفترة المحتفظ بها</div><div class="stat-card ' + (profit >= 0 ? 'c-green' : 'c-red') + '"><div class="s-label">' + (profit >= 0 ? 'صافي الربح' : 'صافي الخسارة') + '</div><div class="s-value">' + KX.money(Math.abs(profit)) + '</div></div></div>' +
      '<div class="card"><div class="stat-card c-amber"><div class="s-label">إجمالي الخصوم وحقوق الملكية</div><div class="s-value">' + KX.money(right) + '</div></div></div>';

    const okMsg = Math.abs(totAssets - right) < 0.01
      ? '<span class="badge green">✅ الميزانية متوازنة</span>'
      : '<span class="badge amber">⚖️ فرق: ' + KX.fmt(Math.abs(totAssets - right)) + ' ' + KX.currency() + '</span>';
    root.appendChild(KX.UI.el('<div style="margin-bottom:12px;">' + okMsg + '</div>'));
    const grid = KX.UI.el('<div class="grid-2">' + left + rightHtml + '</div>');
    root.appendChild(grid);
  };

  Acc.TYPE_COLORS = TYPE_COLORS;
  Acc.netBalances = netBalances;
})();
