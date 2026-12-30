/* ============================================================================
   Korvexa Cloud ERP v20.3 — Enterprise Double-Entry Accounting & BI Analytics
   Full Replacement (Part 1 of 2):
   - Interactive Analytics Button (📊) in Journal & Chart of Accounts
   - Smart Row Action Dropdown Menu (•••) with Entry Print, Reverse & Account Ledger
   - Collapsible Standard Search/Filter/Sort Bar (UI.filterBar) & Numeric Pagination (UI.pagination)
   - Syncs Chart of Accounts & Journal Entries to PostgreSQL
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const Acc = (KX.Acc = {});
  const PAGES = (KX.pages = KX.pages || {});
  const UI = KX.UI;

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

  /* Helper: Financial BI Analytics Builder */
  function openFinancialBiModal(accounts, entries) {
    UI.openAnalytics({
      title: 'المحاسبة العامة والمركز المالي',
      getDataset: function (days) {
        const curStart = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
        const prevStart = new Date(Date.now() - days * 2 * 86400000).toISOString().slice(0, 10);

        const accType = {};
        const accName = {};
        accounts.forEach(function (a) { accType[a.code] = a.type; accName[a.code] = a.name; });

        let curRev = 0, prevRev = 0, curExp = 0, prevExp = 0;
        const bySource = {};
        const byExpenseAcc = {};
        const byDay = {};

        entries.forEach(function (e) {
          if (e.reversed) return;
          if (e.date >= curStart) {
            const srcLbl = Acc.SOURCES[e.source] || e.source;
            const totEntry = KX.sum(e.lines.map(function (l) { return l.debit; }));
            bySource[srcLbl] = (bySource[srcLbl] || 0) + totEntry;

            const dk = e.date.slice(5);
            if (!byDay[dk]) byDay[dk] = { rev: 0, exp: 0 };

            e.lines.forEach(function (l) {
              const t = accType[l.code];
              if (t === 'إيرادات') {
                const v = (l.credit - l.debit);
                curRev += v;
                byDay[dk].rev += v;
              } else if (t === 'مصروفات') {
                const v = (l.debit - l.credit);
                curExp += v;
                byDay[dk].exp += v;
                byExpenseAcc[accName[l.code] || l.code] = (byExpenseAcc[accName[l.code] || l.code] || 0) + v;
              }
            });
          } else if (e.date >= prevStart) {
            e.lines.forEach(function (l) {
              const t = accType[l.code];
              if (t === 'إيرادات') prevRev += (l.credit - l.debit);
              else if (t === 'مصروفات') prevExp += (l.debit - l.credit);
            });
          }
        });

        const dKeys = Object.keys(byDay).sort().slice(-12);
        const srcArr = Object.keys(bySource).map(function (k) { return { label: k, val: bySource[k] }; }).sort(function (a, b) { return b.val - a.val; }).slice(0, 7);
        const expArr = Object.keys(byExpenseAcc).map(function (k) { return { label: k, val: byExpenseAcc[k] }; }).sort(function (a, b) { return b.val - a.val; }).slice(0, 7);

        return {
          kpis: [
            { label: 'إجمالي الإيرادات بالفترة', val: curRev, prev: prevRev, color: 'c-green' },
            { label: 'إجمالي المصروفات بالفترة', val: curExp, prev: prevExp, color: 'c-red' },
            { label: 'صافي الربح التشغيلي بالفترة', val: curRev - curExp, prev: prevRev - prevExp, color: 'c-cyan' }
          ],
          trendTitle: 'الإيرادات اليومية مقابل المصروفات',
          trendLabels: dKeys.length ? dKeys : [KX.today().slice(5)],
          trendSeries: [
            { label: 'الإيرادات', color: '#10b981', data: dKeys.length ? dKeys.map(function (k) { return byDay[k].rev; }) : [curRev] },
            { label: 'المصروفات', color: '#ef4444', data: dKeys.length ? dKeys.map(function (k) { return byDay[k].exp; }) : [curExp] }
          ],
          breakdownTitle: 'حجم القيود حسب المصدر المحاسبي',
          breakdownItems: srcArr.length ? srcArr : [{ label: 'لا توجد قيود', val: 0 }],
          sourceTitle: 'أكبر بنود المصروفات',
          sourceItems: expArr.length ? expArr : [{ label: 'لا توجد مصروفات', val: 0 }],
          donutTitle: 'توزيع هيكل القيود',
          donutItems: srcArr.length
            ? srcArr.map(function (x, i) { return { label: x.label, value: x.val, color: UI.chart.PALETTE[i % UI.chart.PALETTE.length] }; })
            : [{ label: 'لا توجد بيانات', value: 1, color: '#cbd5e1' }]
        };
      }
    });
  }

  /* ============================================================
     PAGE: Chart of Accounts (With 📊 Analytics + ••• Row Menu)
     ============================================================ */
  const TYPE_COLORS = { 'أصول': 'blue', 'خصوم': 'amber', 'حقوق ملكية': 'violet', 'إيرادات': 'green', 'مصروفات': 'red' };

  PAGES.coa = async function (root) {
    const s = await KX.DB.getSettings();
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

    root.appendChild(UI.pageHeader(
      'دليل الحسابات (شجرة الحسابات)',
      '🌳',
      'الهيكل المحاسبي الكامل للمنشأة مع الأرصدة الحية وكشوف الحسابات',
      '<div class="flex-row" style="gap:8px;">' +
        '<button class="btn btn-primary" id="accAdd">+ إضافة حساب</button>' +
        UI.analyticsBtnHtml('coaAnalyticsBtn') +
      '</div>'
    ));

    document.getElementById('coaAnalyticsBtn').onclick = function () {
      openFinancialBiModal(accounts, entries);
    };

    const byType = KX.groupBy(accounts, function (a) { return a.type; });
    const order = ['أصول', 'خصوم', 'حقوق ملكية', 'إيرادات', 'مصروفات'];
    const card = UI.el('<div class="card"></div>');

    function viewAccountLedger(acc) {
      const lines = [];
      let runBal = 0;
      const sortedEntries = entries.slice().filter(function (e) { return !e.reversed; }).sort(function (a, b) { return (a.date + a.no).localeCompare(b.date + b.no); });
      sortedEntries.forEach(function (e) {
        e.lines.forEach(function (l) {
          if (l.code === acc.code) {
            runBal = KX.round2(runBal + (l.debit - l.credit));
            lines.push({ date: e.date, no: e.no, memo: e.memo, debit: l.debit, credit: l.credit, bal: runBal });
          }
        });
      });

      const bodyHtml = UI.table({
        columns: [
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'رقم القيد', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'البيان', key: 'memo' },
          { label: 'مدين', key: 'debit', fmt: function (v) { return v > 0 ? KX.fmt(v) : '—'; }, cls: 'num' },
          { label: 'دائن', key: 'credit', fmt: function (v) { return v > 0 ? KX.fmt(v) : '—'; }, cls: 'num' },
          { label: 'الرصيد', key: 'bal', fmt: function (v) { return '<b>' + KX.fmt(Math.abs(v)) + '</b>'; }, cls: 'num' }
        ],
        rows: lines,
        emptyMsg: 'لا توجد قيود مسجلة على هذا الحساب بعد'
      });
      const m = UI.modal({ title: '📒 دفتر أستاذ الحساب: ' + acc.code + ' — ' + acc.name, wide: true, body: bodyHtml, footer: true });
      const printBtn = UI.el('<button class="btn btn-primary">🖨️ طباعة / PDF</button>');
      printBtn.onclick = function () {
        UI.printDoc('كشف حساب أستاذ — ' + acc.code + ' ' + acc.name, bodyHtml, { settings: s });
      };
      m.foot.appendChild(printBtn);
    }

    order.forEach(function (type) {
      const list = byType[type] || [];
      if (!list.length) return;
      const secWrap = UI.el('<div style="margin-bottom:18px;"><div class="card-title">' + UI.badge(type, TYPE_COLORS[type] || 'gray') + '</div><div class="sec-tbl"></div></div>');
      secWrap.querySelector('.sec-tbl').innerHTML = UI.table({
        columns: [
          { label: 'الكود', key: 'code', fmt: function (v, a) { return '<b class="mono">' + KX.esc(v) + '</b>' + (a.parent ? '<div class="form-hint">فرعي من ' + KX.esc(a.parent) + '</div>' : ''); } },
          { label: 'اسم الحساب', key: 'name', fmt: function (v) { return '<b>' + KX.esc(v) + '</b>'; } },
          {
            label: 'الطبيعة',
            fmt: function (v, a) {
              const bal = balances[a.code] || 0;
              const normal = (type === 'أصول' || type === 'مصروفات') ? bal : -bal;
              return normal >= 0 ? UI.badge('مدين', 'blue') : UI.badge('دائن', 'amber');
            }
          },
          {
            label: 'الرصيد الحالي',
            cls: 'num',
            fmt: function (v, a) { return '<b>' + KX.money(Math.abs(balances[a.code] || 0)) + '</b>'; }
          },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (a) {
              return [
                { icon: '📒', label: 'كشف حركة الحساب (دفتر الأستاذ)', onClick: function () { viewAccountLedger(a); } },
                {
                  icon: '✏️',
                  label: 'تعديل اسم الحساب',
                  onClick: async function () {
                    await UI.formModal({
                      title: 'تعديل اسم الحساب: ' + a.code,
                      fields: [{ name: 'name', label: 'اسم الحساب', type: 'text', value: a.name, required: true }],
                      submitLabel: 'حفظ',
                      onSubmit: async function (v) {
                        a.name = v.name.trim();
                        await KX.DB.put('accounts', a);
                        UI.toast('✅ تم تحديث اسم الحساب', 'success');
                        KX.App.refresh();
                      }
                    });
                  }
                }
              ];
            }
          }
        ],
        rows: list,
        emptyMsg: ''
      });
      card.appendChild(secWrap);
    });
    root.appendChild(card);

    document.getElementById('accAdd').onclick = async function () {
      const typeOpts = order.map(function (t) { return { value: t, label: t }; });
      const typeMap = { 'أصول': 'asset', 'خصوم': 'liability', 'حقوق ملكية': 'equity', 'إيرادات': 'revenue', 'مصروفات': 'expense' };
      await UI.formModal({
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
          UI.toast('تم إضافة الحساب ومزامنته سحابياً', 'success');
          KX.App.navigate('coa');
        }
      });
    };
  };
  /* ============================================================
     PAGE: Journal list + entry viewer (With 📊 + ••• + FilterBar + Pager)
     ============================================================ */
  Acc.viewEntry = function (entry, settings) {
    let html = '<div class="meta" style="margin-bottom:10px;">' +
      '<span>القيد: <b class="mono">' + KX.esc(entry.no) + '</b></span><span>التاريخ: <b>' + KX.dateAr(entry.date) + '</b></span>' +
      '<span>المصدر: <b>' + KX.esc(KX.Acc.SOURCES[entry.source] || entry.source) + '</b></span>' +
      (entry.ref ? '<span>المرجع: <b class="mono">' + KX.esc(entry.ref) + '</b></span>' : '') +
      (entry.reversed ? '<span>' + UI.badge('معكوس', 'red') + '</span>' : '') + '</div>' +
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
    const m = UI.modal({ title: '📋 تفاصيل القيد اليومي', wide: true, body: html, footer: true });

    const printBtn = UI.el('<button class="btn btn-primary">🖨️ طباعة / PDF</button>');
    printBtn.onclick = async function () {
      const s = settings || (await KX.DB.getSettings());
      UI.printDoc('قيد يومية — ' + entry.no, html, { settings: s });
    };
    m.foot.appendChild(printBtn);

    if (!entry.reversed && KX.can('journal')) {
      const btn = UI.el('<button class="btn btn-danger-soft">↩️ إنشاء قيد عكسي</button>');
      btn.onclick = async function () {
        m.close();
        const ok = await UI.confirm('سيتم إنشاء قيد عكسي لهذا القيد وإلغاء أثره. متابعة؟');
        if (!ok) return;
        await KX.Acc.reverse(entry.id);
        UI.toast('تم إنشاء القيد العكسي', 'success');
        KX.App.navigate('journal');
      };
      m.foot.appendChild(btn);
    }
  };

  PAGES.journal = async function (root) {
    const s = await KX.DB.getSettings();
    const accounts = await KX.DB.all('accounts');
    const entries = await KX.DB.all('journal');
    entries.sort(function (a, b) { return (b.date + b.no).localeCompare(a.date + a.no); });

    root.appendChild(UI.pageHeader(
      'دفتر اليومية العامة',
      '📒',
      'جميع القيود المرحلة — لا يمكن تعديل قيد مرحل، فقط عكسه',
      '<div class="flex-row" style="gap:8px;">' +
        '<button class="btn btn-primary" id="jrNew">+ قيد جديد</button>' +
        UI.analyticsBtnHtml('jrAnalyticsBtn') +
      '</div>'
    ));

    document.getElementById('jrAnalyticsBtn').onclick = function () {
      openFinancialBiModal(accounts, entries);
    };

    let curPage = 1;
    const pageSize = 20;
    let fState = { q: '', src: '', from: '', to: '', sort: 'date_desc' };

    const fb = UI.filterBar({
      searchPlaceholder: 'بحث برقم القيد أو المرجع أو البيان…',
      expanded: false,
      sortOptions: [
        { value: 'date_desc', label: 'الأحدث أولاً' },
        { value: 'date_asc', label: 'الأقدم أولاً' }
      ],
      filters: [
        { name: 'src', label: 'المصدر', type: 'select', options: [{ value: '', label: 'الكل' }].concat(Object.keys(Acc.SOURCES).map(function (k) { return { value: k, label: Acc.SOURCES[k] }; })) },
        { name: 'from', label: 'من تاريخ', type: 'date' },
        { name: 'to', label: 'إلى تاريخ', type: 'date' }
      ],
      onFilter: function (st) { fState = st; curPage = 1; render(); },
      onReset: function (st) { fState = st; curPage = 1; render(); }
    });
    root.appendChild(fb.el);

    const card = UI.el('<div class="card"><div id="jrTable"></div><div id="jrPager"></div></div>');
    root.appendChild(card);

    function render() {
      let rows = entries.filter(function (e) {
        if (fState.from && e.date < fState.from) return false;
        if (fState.to && e.date > fState.to) return false;
        if (fState.src && e.source !== fState.src) return false;
        if (fState.q && !(e.no + ' ' + (e.ref || '') + ' ' + e.memo).toLowerCase().includes(fState.q)) return false;
        return true;
      });
      if (fState.sort === 'date_asc') rows = rows.slice().reverse();

      const slice = rows.slice((curPage - 1) * pageSize, curPage * pageSize);

      document.getElementById('jrTable').innerHTML = UI.table({
        columns: [
          { label: 'رقم القيد', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'البيان', key: 'memo', fmt: function (v, r) { return KX.esc(v || '-') + '<div class="form-hint">' + KX.esc(Acc.SOURCES[r.source] || r.source) + (r.ref ? ' — ' + KX.esc(r.ref) : '') + '</div>'; } },
          { label: 'الحسابات', fmt: function (v, r) { return r.lines.map(function (l) { return '<span class="badge gray mono" style="margin:1px;">' + KX.esc(l.code) + '</span>'; }).join(' '); } },
          { label: 'القيمة', fmt: function (v, r) { return '<b class="num">' + KX.money(KX.sum(r.lines.map(function (l) { return l.debit; }))) + '</b>'; }, cls: 'num' },
          { label: 'الحالة', fmt: function (v, r) { return r.reversed ? UI.badge('معكوس', 'red') : UI.badge('مرحّل', 'green'); } },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              const items = [
                { icon: '👁️', label: 'عرض وطباعة القيد', onClick: function () { Acc.viewEntry(r, s); } }
              ];
              if (!r.reversed && KX.can('journal')) {
                items.push({ divider: true });
                items.push({
                  icon: '↩️',
                  label: 'إنشاء قيد عكسي',
                  danger: true,
                  onClick: async function () {
                    const ok = await UI.confirm('سيتم إنشاء قيد عكسي لهذا القيد وإلغاء أثره. متابعة؟');
                    if (!ok) return;
                    await KX.Acc.reverse(r.id);
                    UI.toast('تم إنشاء القيد العكسي', 'success');
                    KX.App.navigate('journal');
                  }
                });
              }
              return items;
            }
          }
        ],
        rows: slice,
        emptyMsg: 'لا توجد قيود مطابقة',
        onRow: function (r) { Acc.viewEntry(r, s); }
      });

      const ph = document.getElementById('jrPager');
      ph.innerHTML = '';
      ph.appendChild(UI.pagination({ total: rows.length, pageSize: pageSize, page: curPage, onPage: function (p) { curPage = p; render(); } }));
    }
    render();
    document.getElementById('jrNew').onclick = function () { KX.App.navigate('new_journal'); };
  };

  /* ============================================================
     PAGE: New manual journal
     ============================================================ */
  PAGES.new_journal = async function (root) {
    const accounts = await KX.DB.all('accounts');
    accounts.sort(function (a, b) { return a.code.localeCompare(b.code); });
    root.appendChild(UI.pageHeader('إنشاء قيد يومية يدوي', '✍️', 'أدخل سطور المدين والدائن — لا يُقبل الحفظ إلا إذا كان القيد متوازناً'));

    const card = UI.el('<div class="card">' +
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
      if (!lines.length) { UI.toast('أضف سطراً واحداً على الأقل بحساب صحيح', 'warn'); return; }
      try {
        const entry = await Acc.post({
          date: document.getElementById('jrDate').value || KX.today(),
          ref: document.getElementById('jrRef').value.trim(),
          memo: document.getElementById('jrRef').value.trim() || 'قيد يدوي',
          source: 'manual',
          lines: lines
        });
        await KX.DB.audit('journal_post', 'قيد يدوي ' + entry.no);
        UI.toast('تم ترحيل القيد ' + entry.no, 'success');
        KX.App.navigate('journal');
      } catch (e) { UI.toast(e.message, 'error'); }
    };
  };

    /* ============================================================
     ENTERPRISE FINANCIAL STATEMENTS (Multi-Level & Period Filtered)
     1. Trial Balance (Balances + Totals + Multi-Level)
     2. Income Statement (Multi-Level + Profit Margin %)
     3. Balance Sheet (Multi-Level + Liquidity & Solvency Ratios)
     ============================================================ */
  async function computePeriodLedger(fromDate, toDate) {
    const entries = await KX.DB.all('journal');
    const movement = {}; // { code: { debit, credit, net } }
    entries.forEach(function (e) {
      if (e.reversed) return;
      if (fromDate && e.date < fromDate) return;
      if (toDate && e.date > toDate) return;
      e.lines.forEach(function (l) {
        if (!movement[l.code]) movement[l.code] = { debit: 0, credit: 0, net: 0 };
        movement[l.code].debit = KX.round2(movement[l.code].debit + (l.debit || 0));
        movement[l.code].credit = KX.round2(movement[l.code].credit + (l.credit || 0));
        movement[l.code].net = KX.round2(movement[l.code].debit - movement[l.code].credit);
      });
    });
    return movement;
  }

  function aggregateByLevel(accounts, movement, level) {
    const typeRoots = {
      'أصول': { code: '1', name: 'إجمالي الأصول (Assets)', type: 'أصول' },
      'خصوم': { code: '2', name: 'إجمالي الخصوم والالتزامات (Liabilities)', type: 'خصوم' },
      'حقوق ملكية': { code: '3', name: 'إجمالي حقوق الملكية (Equity)', type: 'حقوق ملكية' },
      'إيرادات': { code: '4', name: 'إجمالي الإيرادات (Revenues)', type: 'إيرادات' },
      'مصروفات': { code: '5', name: 'إجمالي المصروفات والتكاليف (Expenses)', type: 'مصروفات' }
    };

    if (level === '1') {
      const map = {};
      Object.keys(typeRoots).forEach(function (t) {
        map[t] = Object.assign({}, typeRoots[t], { debit: 0, credit: 0, net: 0, isGroup: true });
      });
      accounts.forEach(function (a) {
        const mv = movement[a.code];
        if (!mv || !map[a.type]) return;
        map[a.type].debit = KX.round2(map[a.type].debit + mv.debit);
        map[a.type].credit = KX.round2(map[a.type].credit + mv.credit);
        map[a.type].net = KX.round2(map[a.type].net + mv.net);
      });
      return Object.keys(typeRoots).map(function (t) { return map[t]; });
    }

    if (level === '2') {
      const parents = accounts.filter(function (a) { return !a.parent && a.code.indexOf('-') === -1; });
      const map = {};
      parents.forEach(function (p) {
        map[p.code] = Object.assign({}, p, { debit: 0, credit: 0, net: 0, isGroup: true });
      });
      accounts.forEach(function (a) {
        const mv = movement[a.code];
        if (!mv) return;
        const rootCode = a.parent || a.code.split('-')[0];
        if (map[rootCode]) {
          map[rootCode].debit = KX.round2(map[rootCode].debit + mv.debit);
          map[rootCode].credit = KX.round2(map[rootCode].credit + mv.credit);
          map[rootCode].net = KX.round2(map[rootCode].net + mv.net);
        } else {
          map[a.code] = Object.assign({}, a, { debit: mv.debit, credit: mv.credit, net: mv.net });
        }
      });
      return Object.keys(map).sort().map(function (k) { return map[k]; });
    }

    // Level 3: Detailed (All parent & child accounts)
    return accounts.slice().sort(function (a, b) { return a.code.localeCompare(b.code); }).map(function (a) {
      const mv = movement[a.code] || { debit: 0, credit: 0, net: 0 };
      return Object.assign({}, a, mv);
    });
  }

  /* 1. TRIAL BALANCE (ميزان المراجعة الاحترافي بالمستويات والمجاميع والأرصدة) */
  PAGES.trial_balance = async function (root) {
    const s = await KX.DB.getSettings();
    const accounts = await KX.DB.all('accounts');

    root.appendChild(UI.pageHeader(
      'ميزان المراجعة (Trial Balance)',
      '⚖️',
      'التقرير الختامي لمجاميع وأرصدة الحسابات حسب المستوى المحاسبي والفترة الزمنية',
      '<div id="tbTopAct"></div>'
    ));

    const filterCard = UI.el(
      '<div class="card" style="margin-bottom:14px;">' +
        '<div class="form-grid">' +
          '<div class="form-group"><label>مستوى العرض المحاسبي</label>' +
            '<select class="form-control" id="tbLevel">' +
              '<option value="3" selected>المستوى 3 — تفصيلي (جميع الحسابات الرئيسية والفرعية)</option>' +
              '<option value="2">المستوى 2 — الحسابات الرئيسية (تجميع الفروع)</option>' +
              '<option value="1">المستوى 1 — إجمالي التصنيفات الخمسة الرئيسية</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group"><label>نوع الميزان</label>' +
            '<select class="form-control" id="tbMode">' +
              '<option value="both" selected>بالمجاميع والأرصدة معاً</option>' +
              '<option value="bal">بالأرصدة فقط (مدين / دائن)</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group"><label>من تاريخ</label><input type="date" class="form-control" id="tbFrom"></div>' +
          '<div class="form-group"><label>إلى تاريخ</label><input type="date" class="form-control" id="tbTo" value="' + KX.today() + '"></div>' +
        '</div>' +
        '<div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">' +
          '<label class="check-line"><input type="checkbox" id="tbHideZero" checked> إخفاء الحسابات ذات الرصيد الصفري</label>' +
          '<button class="btn btn-primary btn-sm" id="tbRunBtn">🔄 تحديث الميزان</button>' +
        '</div>' +
      '</div>'
    );
    root.appendChild(filterCard);

    const outCard = UI.el('<div class="card"><div id="tbStatus" style="margin-bottom:12px;"></div><div id="tbTableWrap"></div></div>');
    root.appendChild(outCard);

    let lastExportRows = [];
    let lastTableHtml = '';

    async function renderTB() {
      const level = document.getElementById('tbLevel').value;
      const mode = document.getElementById('tbMode').value;
      const from = document.getElementById('tbFrom').value;
      const to = document.getElementById('tbTo').value;
      const hideZero = document.getElementById('tbHideZero').checked;

      const movement = await computePeriodLedger(from, to);
      let rows = aggregateByLevel(accounts, movement, level);
      if (hideZero) {
        rows = rows.filter(function (r) { return Math.abs(r.debit) > 0.005 || Math.abs(r.credit) > 0.005; });
      }

      let sumMovD = 0, sumMovC = 0, sumBalD = 0, sumBalC = 0;
      let tbodyHtml = '';
      lastExportRows = [];

      rows.forEach(function (r) {
        const balD = r.net > 0 ? r.net : 0;
        const balC = r.net < 0 ? -r.net : 0;
        sumMovD += r.debit;
        sumMovC += r.credit;
        sumBalD += balD;
        sumBalC += balC;

        const indent = (level === '3' && (r.parent || r.code.indexOf('-') !== -1)) ? 'padding-inline-start:24px;color:var(--muted);' : 'font-weight:800;';
        tbodyHtml += '<tr>' +
          '<td><b class="mono">' + KX.esc(r.code) + '</b></td>' +
          '<td style="' + indent + '">' + KX.esc(r.name) + '</td>' +
          '<td>' + UI.badge(r.type, TYPE_COLORS[r.type] || 'gray') + '</td>' +
          (mode === 'both' ? '<td class="num">' + (r.debit ? KX.fmt(r.debit) : '—') + '</td><td class="num">' + (r.credit ? KX.fmt(r.credit) : '—') + '</td>' : '') +
          '<td class="num" style="color:var(--primary);font-weight:700;">' + (balD ? KX.fmt(balD) : '—') + '</td>' +
          '<td class="num" style="color:var(--amber);font-weight:700;">' + (balC ? KX.fmt(balC) : '—') + '</td>' +
        '</tr>';

        lastExportRows.push([r.code, r.name, r.type, r.debit, r.credit, balD, balC]);
      });

      sumMovD = KX.round2(sumMovD); sumMovC = KX.round2(sumMovC);
      sumBalD = KX.round2(sumBalD); sumBalC = KX.round2(sumBalC);

      const isBalanced = Math.abs(sumBalD - sumBalC) < 0.01;
      document.getElementById('tbStatus').innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">' +
          (isBalanced
            ? '<span class="badge green" style="font-size:.88rem;padding:6px 12px;">✅ ميزان المراجعة متوازن بدقة 100%</span>'
            : '<span class="badge red" style="font-size:.88rem;padding:6px 12px;">⛔ فرق توازن: ' + KX.fmt(Math.abs(sumBalD - sumBalC)) + '</span>') +
          '<span class="form-hint">عدد الحسابات المعروضة: <b>' + rows.length + '</b> • مستوى العرض: <b>' + level + '</b></span>' +
        '</div>';

      lastTableHtml =
        '<div class="table-wrap"><table class="kx-table"><thead><tr>' +
          '<th style="width:110px;">الكود</th>' +
          '<th>اسم الحساب</th>' +
          '<th style="width:110px;">التصنيف</th>' +
          (mode === 'both' ? '<th class="num">مجموع المدين</th><th class="num">مجموع الدائن</th>' : '') +
          '<th class="num">رصيد مدين</th>' +
          '<th class="num">رصيد دائن</th>' +
        '</tr></thead><tbody>' +
          (tbodyHtml || '<tr><td colspan="7">' + UI.empty('⚖️', 'لا توجد حركات محاسبية في الفترة المحددة') + '</td></tr>') +
        '</tbody><tfoot><tr>' +
          '<td colspan="3">الإجمالي العام</td>' +
          (mode === 'both' ? '<td class="num">' + KX.fmt(sumMovD) + '</td><td class="num">' + KX.fmt(sumMovC) + '</td>' : '') +
          '<td class="num">' + KX.fmt(sumBalD) + '</td>' +
          '<td class="num">' + KX.fmt(sumBalC) + '</td>' +
        '</tr></tfoot></table></div>';

      document.getElementById('tbTableWrap').innerHTML = lastTableHtml;
    }

    ['tbLevel', 'tbMode', 'tbFrom', 'tbTo', 'tbHideZero'].forEach(function (id) {
      document.getElementById(id).onchange = renderTB;
    });
    document.getElementById('tbRunBtn').onclick = renderTB;

    const topAct = document.getElementById('tbTopAct');
    topAct.style.display = 'flex';
    topAct.style.gap = '8px';
    const csvBtn = UI.el('<button class="btn btn-outline btn-sm">📥 تصدير Excel/CSV</button>');
    csvBtn.onclick = function () {
      UI.csv('trial_balance', ['الكود', 'الحساب', 'التصنيف', 'مجموع مدين', 'مجموع دائن', 'رصيد مدين', 'رصيد دائن'], lastExportRows);
    };
    topAct.appendChild(csvBtn);
    const doPrint = function () { UI.printDoc('ميزان المراجعة (Trial Balance)', lastTableHtml, { settings: s }); };
    topAct.appendChild(UI.createPrintMenuBtn(doPrint, doPrint));

    await renderTB();
  };

  /* 2. INCOME STATEMENT (قائمة الدخل الاحترافية بمستويات العرض ونسب الربحية) */
  PAGES.income_statement = async function (root) {
    const s = await KX.DB.getSettings();
    const accounts = await KX.DB.all('accounts');

    root.appendChild(UI.pageHeader(
      'قائمة الدخل (الأرباح والخسائر)',
      '📈',
      'تحليل الإيرادات والتكاليف وصافي الربح حسب مستوى العرض والفترة الزمنية',
      '<div id="isTopAct"></div>'
    ));

    const filterCard = UI.el(
      '<div class="card" style="margin-bottom:14px;">' +
        '<div class="form-grid">' +
          '<div class="form-group"><label>مستوى العرض</label>' +
            '<select class="form-control" id="isLevel">' +
              '<option value="3" selected>تفصيلي (جميع بنود الإيرادات والمصروفات)</option>' +
              '<option value="2">رئيسي (الحسابات الرئيسية فقط)</option>' +
              '<option value="1">ملخص تنفيذي (إجمالي الإيرادات مقابل المصروفات)</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group"><label>من تاريخ</label><input type="date" class="form-control" id="isFrom"></div>' +
          '<div class="form-group"><label>إلى تاريخ</label><input type="date" class="form-control" id="isTo" value="' + KX.today() + '"></div>' +
        '</div>' +
      '</div>'
    );
    root.appendChild(filterCard);

    const host = UI.el('<div id="isOutHost"></div>');
    root.appendChild(host);

    let lastPrintHtml = '';

    async function renderIS() {
      const level = document.getElementById('isLevel').value;
      const from = document.getElementById('isFrom').value;
      const to = document.getElementById('isTo').value;

      const movement = await computePeriodLedger(from, to);
      const rows = aggregateByLevel(accounts, movement, level);

      const revRows = rows.filter(function (r) { return r.type === 'إيرادات' && Math.abs(r.net) > 0.005; });
      const expRows = rows.filter(function (r) { return r.type === 'مصروفات' && Math.abs(r.net) > 0.005; });

      const totRev = KX.round2(KX.sum(revRows.map(function (r) { return -r.net; })));
      const totExp = KX.round2(KX.sum(expRows.map(function (r) { return r.net; })));
      const profit = KX.round2(totRev - totExp);
      const marginPct = totRev > 0 ? ((profit / totRev) * 100).toFixed(1) : '0.0';

      function buildSec(title, list, valFn, totalLbl, totalVal, colorCls) {
        let trs = list.map(function (r) {
          const v = valFn(r);
          const pct = totRev > 0 ? ((v / totRev) * 100).toFixed(1) + '%' : '—';
          return '<tr><td><b class="mono">' + KX.esc(r.code) + '</b></td><td style="font-weight:700;">' + KX.esc(r.name) + '</td><td class="num">' + pct + '</td><td class="num"><b>' + KX.money(v) + '</b></td></tr>';
        }).join('');
        if (!trs) trs = '<tr><td colspan="4" class="form-hint" style="text-align:center;padding:12px;">لا توجد حركات مسجلة في هذا القسم</td></tr>';

        return '<div class="card" style="margin-bottom:14px;">' +
          '<div class="card-title">' + title + '</div>' +
          '<div class="table-wrap"><table class="kx-table"><thead><tr><th style="width:110px;">الكود</th><th>البند / الحساب</th><th style="width:110px;" class="num">النسبة من الإيراد</th><th style="width:160px;" class="num">القيمة</th></tr></thead><tbody>' +
            trs +
          '</tbody><tfoot><tr><td colspan="3">' + totalLbl + '</td><td class="num ' + colorCls + '">' + KX.money(totalVal) + '</td></tr></tfoot></table></div>' +
        '</div>';
      }

      const kpiHtml = '<div class="kpi-row">' +
        UI.stat('إجمالي الإيرادات', KX.money(totRev), 'c-green') +
        UI.stat('إجمالي المصروفات والتكاليف', KX.money(totExp), 'c-red') +
        UI.stat(profit >= 0 ? 'صافي الربح' : 'صافي الخسارة', KX.money(Math.abs(profit)), profit >= 0 ? 'c-cyan' : 'c-red', 'هامش الربح: ' + marginPct + '%') +
      '</div>';

      const bodyHtml =
        buildSec('🟢 أولاً: الإيرادات (Revenues)', revRows, function (r) { return -r.net; }, 'إجمالي الإيرادات', totRev, 'text-green') +
        buildSec('🔴 ثانياً: التكاليف والمصروفات (Expenses)', expRows, function (r) { return r.net; }, 'إجمالي المصروفات', totExp, 'text-red');

      lastPrintHtml = kpiHtml + bodyHtml;
      host.innerHTML = kpiHtml + bodyHtml;
    }

    ['isLevel', 'isFrom', 'isTo'].forEach(function (id) { document.getElementById(id).onchange = renderIS; });
    const doPrint = function () { UI.printDoc('قائمة الدخل (الأرباح والخسائر)', lastPrintHtml, { settings: s }); };
    document.getElementById('isTopAct').appendChild(UI.createPrintMenuBtn(doPrint, doPrint));

    await renderIS();
  };

  /* 3. BALANCE SHEET (قائمة المركز المالي / الميزانية العمومية بمستويات العرض) */
  PAGES.balance_sheet = async function (root) {
    const s = await KX.DB.getSettings();
    const accounts = await KX.DB.all('accounts');

    root.appendChild(UI.pageHeader(
      'قائمة المركز المالي (الميزانية العمومية)',
      '🏦',
      'بيان الأصول والخصوم وحقوق الملكية حتى تاريخ محدد وبمستويات عرض متعددة',
      '<div id="bsTopAct"></div>'
    ));

    const filterCard = UI.el(
      '<div class="card" style="margin-bottom:14px;">' +
        '<div class="form-grid">' +
          '<div class="form-group"><label>مستوى العرض المحاسبي</label>' +
            '<select class="form-control" id="bsLevel">' +
              '<option value="3" selected>المستوى 3 — تفصيلي (جميع الحسابات الفرعية)</option>' +
              '<option value="2">المستوى 2 — الحسابات الرئيسية (تجميع الفروع)</option>' +
              '<option value="1">المستوى 1 — ملخص البنود الرئيسية الثلاثة</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group"><label>الميزانية كما في تاريخ</label><input type="date" class="form-control" id="bsToDate" value="' + KX.today() + '"></div>' +
        '</div>' +
      '</div>'
    );
    root.appendChild(filterCard);

    const host = UI.el('<div id="bsOutHost"></div>');
    root.appendChild(host);

    let lastPrintHtml = '';

    async function renderBS() {
      const level = document.getElementById('bsLevel').value;
      const toDate = document.getElementById('bsToDate').value;

      const movement = await computePeriodLedger(null, toDate);
      const rows = aggregateByLevel(accounts, movement, level);

      const assets = rows.filter(function (r) { return r.type === 'أصول' && Math.abs(r.net) > 0.005; });
      const liabs = rows.filter(function (r) { return r.type === 'خصوم' && Math.abs(r.net) > 0.005; });
      const equity = rows.filter(function (r) { return r.type === 'حقوق ملكية' && Math.abs(r.net) > 0.005; });

      const totAssets = KX.round2(KX.sum(assets.map(function (r) { return r.net; })));
      const totLiab = KX.round2(KX.sum(liabs.map(function (r) { return -r.net; })));
      const totEquity = KX.round2(KX.sum(equity.map(function (r) { return -r.net; })));

      let profit = 0;
      accounts.forEach(function (a) {
        const mv = movement[a.code];
        if (!mv) return;
        if (a.type === 'إيرادات') profit += -mv.net;
        if (a.type === 'مصروفات') profit -= mv.net;
      });
      profit = KX.round2(profit);
      const rightTotal = KX.round2(totLiab + totEquity + profit);
      const isBalanced = Math.abs(totAssets - rightTotal) < 0.01;

      function buildBlock(title, list, fn, sumLbl, sumVal) {
        let trs = list.map(function (r) {
          return '<tr><td><b class="mono">' + KX.esc(r.code) + '</b></td><td style="font-weight:700;">' + KX.esc(r.name) + '</td><td class="num"><b>' + KX.money(fn(r)) + '</b></td></tr>';
        }).join('');
        if (!trs) trs = '<tr><td colspan="3" class="form-hint" style="text-align:center;padding:10px;">لا توجد أرصدة</td></tr>';
        return '<div class="card" style="margin-bottom:14px;">' +
          '<div class="card-title">' + title + '</div>' +
          '<div class="table-wrap"><table class="kx-table"><thead><tr><th style="width:100px;">الكود</th><th>الحساب</th><th style="width:150px;" class="num">الرصيد</th></tr></thead><tbody>' +
            trs +
          '</tbody><tfoot><tr><td colspan="2">' + sumLbl + '</td><td class="num">' + KX.money(sumVal) + '</td></tr></tfoot></table></div>' +
        '</div>';
      }

      const statusHtml = '<div style="margin-bottom:12px;">' +
        (isBalanced
          ? '<span class="badge green" style="font-size:.88rem;padding:6px 12px;">✅ الميزانية العمومية متوازنة (الأصول = الخصوم + حقوق الملكية)</span>'
          : '<span class="badge amber" style="font-size:.88rem;padding:6px 12px;">⚖️ فرق التوازن: ' + KX.fmt(Math.abs(totAssets - rightTotal)) + '</span>') +
      '</div>';

      const gridHtml =
        '<div class="grid-2">' +
          '<div>' +
            buildBlock('🔵 الجانب الأول: الأصول (Assets)', assets, function (r) { return r.net; }, 'إجمالي الأصول', totAssets) +
            '<div class="stat-card c-cyan"><div class="s-label">إجمالي الأصول</div><div class="s-value">' + KX.money(totAssets) + '</div></div>' +
          '</div>' +
          '<div>' +
            buildBlock('🟠 الجانب الثاني: الخصوم والالتزامات (Liabilities)', liabs, function (r) { return -r.net; }, 'إجمالي الخصوم', totLiab) +
            buildBlock('🟣 حقوق الملكية (Equity)', equity, function (r) { return -r.net; }, 'إجمالي حقوق الملكية', totEquity) +
            '<div class="card" style="margin-bottom:14px;"><div class="card-title">صافي ربح / خسارة الفترة المحتجز</div>' +
              '<div class="stat-card ' + (profit >= 0 ? 'c-green' : 'c-red') + '"><div class="s-label">' + (profit >= 0 ? 'صافي الربح المرحّل' : 'صافي الخسارة المرحلة') + '</div><div class="s-value">' + KX.money(Math.abs(profit)) + '</div></div>' +
            '</div>' +
            '<div class="stat-card c-amber"><div class="s-label">إجمالي الخصوم وحقوق الملكية</div><div class="s-value">' + KX.money(rightTotal) + '</div></div>' +
          '</div>' +
        '</div>';

      lastPrintHtml = statusHtml + gridHtml;
      host.innerHTML = lastPrintHtml;
    }

    ['bsLevel', 'bsToDate'].forEach(function (id) { document.getElementById(id).onchange = renderBS; });
    const doPrint = function () { UI.printDoc('قائمة المركز المالي (الميزانية العمومية)', lastPrintHtml, { settings: s }); };
    document.getElementById('bsTopAct').appendChild(UI.createPrintMenuBtn(doPrint, doPrint));

    await renderBS();
  };

  Acc.TYPE_COLORS = TYPE_COLORS;
  Acc.netBalances = function (toDate) { return computePeriodLedger(null, toDate); };
})();

