/* ============================================================================
   Korvexa Cloud ERP v22.0 — Multi-Currency Treasuries, Banks, Vouchers, Checks & Assets
   Full Replacement (Part 1 of 2):
   - Full 27 Arab & Global Currencies Support per Treasury/Bank Account
   - Multi-Currency Receipt & Payment Vouchers with Auto Exchange Rate Conversion
   - Unlimited Treasuries & Bank Accounts + BI Analytics (📊) + Smart Row Menu (•••)
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const PAGES = KX.pages;
  const UI = KX.UI;

  function currencyOptionsHtml(selectedCode) {
    const base = KX.currency ? KX.currency() : 'EGP';
    const sel = selectedCode || base;
    const list = KX.CURRENCIES || [{ code: 'EGP', symbol: 'ج.م', nameAr: 'الجنيه المصري' }, { code: 'SAR', symbol: 'ر.س', nameAr: 'الريال السعودي' }, { code: 'USD', symbol: '$', nameAr: 'الدولار الأمريكي' }];
    return list.map(function (c) {
      return '<option value="' + c.code + '"' + (c.code === sel ? ' selected' : '') + '>' + c.code + ' — ' + c.nameAr + ' (' + c.symbol + ')</option>';
    }).join('');
  }

  function fmtTrMoney(tr, amount) {
    const base = KX.currency ? KX.currency() : 'EGP';
    const cur = tr.currency || base;
    return KX.fmt(amount) + ' ' + cur;
  }

  /* ============================================================
     HELPER: Detailed Statement View for a Treasury / Bank Account
     ============================================================ */
  async function openTreasuryStatement(tr) {
    const s = await KX.DB.getSettings();
    const journals = await KX.DB.all('journal');
    const moves = [];

    journals.forEach(function (j) {
      (j.lines || []).forEach(function (ln) {
        if (ln.code === tr.accountCode) {
          moves.push({
            date: j.date,
            ref: j.ref || j.no || '—',
            memo: j.memo || '—',
            debit: Number(ln.debit || 0),
            credit: Number(ln.credit || 0),
            createdAt: j.createdAt || j.date
          });
        }
      });
    });

    moves.sort(function (a, b) {
      return (a.date + a.createdAt).localeCompare(b.date + b.createdAt);
    });

    let running = 0;
    const rowsWithBal = moves.map(function (m) {
      running = KX.round2(running + m.debit - m.credit);
      return Object.assign({}, m, { running: running });
    });

    const totIn = KX.sum(moves.map(function (m) { return m.debit; }));
    const totOut = KX.sum(moves.map(function (m) { return m.credit; }));

    const tableHtml = UI.table({
      columns: [
        { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
        { label: 'المرجع', key: 'ref', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
        { label: 'البيان', key: 'memo', fmt: function (v) { return KX.esc(v); } },
        { label: 'وارد (+)', key: 'debit', fmt: function (v) { return v > 0 ? '<b style="color:var(--green);">' + KX.money(v) + '</b>' : '—'; }, cls: 'num' },
        { label: 'صادر (-)', key: 'credit', fmt: function (v) { return v > 0 ? '<b style="color:var(--red);">' + KX.money(v) + '</b>' : '—'; }, cls: 'num' },
        { label: 'الرصيد التراكمي', key: 'running', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' }
      ],
      rows: rowsWithBal.slice().reverse(),
      emptyMsg: 'لا توجد حركات مسجلة على هذا الحساب حتى الآن'
    });

    const m = UI.modal({
      title: (tr.kind === 'bank' ? '🏦 كشف حركة حساب بنكي: ' : '💵 كشف حركة خزينة: ') + tr.name + ' (' + (tr.currency || KX.currency()) + ')',
      wide: true,
      body:
        '<div class="kpi-row" style="margin-bottom:14px;">' +
          UI.stat('إجمالي الوارد (+)', KX.money(totIn), 'c-green') +
          UI.stat('إجمالي الصادر (-)', KX.money(totOut), 'c-red') +
          UI.stat('الرصيد الفعلي الحالي', fmtTrMoney(tr, tr.balance), 'c-cyan', 'حساب: ' + tr.accountCode) +
        '</div>' +
        '<div style="max-height:420px;overflow-y:auto;">' + tableHtml + '</div>',
      footer: true
    });

    const doPrint = function () {
      UI.printDoc('كشف حركة: ' + tr.name + ' (' + tr.accountCode + ')', tableHtml, { settings: s });
    };
    m.foot.appendChild(UI.createPrintMenuBtn(doPrint, doPrint));
    const closeBtn = UI.el('<button type="button" class="btn btn-outline btn-sm">إغلاق</button>');
    closeBtn.onclick = m.close;
    m.foot.appendChild(closeBtn);
  }

  /* ============================================================
     PAGE: Treasuries & Bank Accounts (Multi-Currency + Unlimited)
     ============================================================ */
  PAGES.treasuries = async function (root) {
    let trs = await KX.DB.all('treasuries');
    const baseCur = KX.currency();

    const actionsHtml =
      '<div class="flex-row" style="gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-green" id="trAddBank">➕ أضف حساب بنكي</button>' +
        '<button type="button" class="btn btn-primary" id="trAddCash">➕ أضف خزينة / محفظة</button>' +
        UI.analyticsBtnHtml('trAnalyticsBtn') +
      '</div>';

    root.appendChild(UI.pageHeader('خزائن وحسابات بنكية', '🏦', 'إدارة الصناديق النقدية والحسابات البنكية والمحافظ متعددة العملات بلا حدود', actionsHtml));

    const cashList = trs.filter(function (t) { return t.kind !== 'bank'; });
    const bankList = trs.filter(function (t) { return t.kind === 'bank'; });
    const totAllBase = KX.sum(trs.map(function (t) { return Number(t.balance || 0) * (Number(t.rate) || 1); }));
    const totCashBase = KX.sum(cashList.map(function (t) { return Number(t.balance || 0) * (Number(t.rate) || 1); }));
    const totBankBase = KX.sum(bankList.map(function (t) { return Number(t.balance || 0) * (Number(t.rate) || 1); }));

    root.appendChild(UI.el(
      '<div class="kpi-row">' +
        UI.stat('إجمالي السيولة (مُقيّمة بـ ' + baseCur + ')', KX.money(totAllBase), 'c-cyan', trs.length + ' حساب وخزينة (غير محدود)') +
        UI.stat('أرصدة الخزائن النقدية والمحافظ', KX.money(totCashBase), 'c-green', cashList.length + ' خزينة') +
        UI.stat('أرصدة الحسابات البنكية', KX.money(totBankBase), 'c-blue', bankList.length + ' حساب بنكي') +
      '</div>'
    ));

    document.getElementById('trAnalyticsBtn').onclick = async function () {
      const journals = await KX.DB.all('journal');
      const accToTr = {};
      trs.forEach(function (t) { accToTr[t.accountCode] = t; });

      UI.openAnalytics({
        title: 'الخزائن والحسابات البنكية',
        getDataset: function (days) {
          const now = Date.now();
          const curStart = new Date(now - days * 86400000).toISOString().slice(0, 10);
          const prevStart = new Date(now - days * 2 * 86400000).toISOString().slice(0, 10);

          let curIn = 0, curOut = 0, prevIn = 0, prevOut = 0, openBal = 0;
          const byDay = {};
          const bySource = {};

          journals.forEach(function (j) {
            (j.lines || []).forEach(function (ln) {
              const tr = accToTr[ln.code];
              if (!tr) return;
              const d = Number(ln.debit || 0);
              const c = Number(ln.credit || 0);
              if (j.source === 'opening' || j.date < curStart) openBal += (d - c);
              if (j.date >= curStart) {
                curIn += d; curOut += c;
                const dayKey = j.date.slice(5);
                if (!byDay[dayKey]) byDay[dayKey] = { inVal: 0, outVal: 0 };
                byDay[dayKey].inVal += d; byDay[dayKey].outVal += c;
                bySource[j.source || 'أخرى'] = (bySource[j.source || 'أخرى'] || 0) + (d + c);
              } else if (j.date >= prevStart) {
                prevIn += d; prevOut += c;
              }
            });
          });

          const dayKeys = Object.keys(byDay).sort().slice(-12);
          return {
            kpis: [
              { label: 'إجمالي السيولة الحالية', val: totAllBase, prev: openBal, color: 'c-cyan' },
              { label: 'المقبوضات (الوارد)', val: curIn, prev: prevIn, color: 'c-green' },
              { label: 'المدفوعات (الصادر)', val: curOut, prev: prevOut, color: 'c-red' }
            ],
            trendTitle: 'المقبوضات مقابل المدفوعات (يومي)',
            trendLabels: dayKeys.length ? dayKeys : [KX.today().slice(5)],
            trendSeries: [
              { label: 'المقبوضات (+)', color: '#10b981', data: dayKeys.length ? dayKeys.map(function (k) { return byDay[k].inVal; }) : [curIn] },
              { label: 'المدفوعات (-)', color: '#ef4444', data: dayKeys.length ? dayKeys.map(function (k) { return byDay[k].outVal; }) : [curOut] }
            ],
            breakdownTitle: 'الرصيد حسب الخزينة والحساب البنكي',
            breakdownItems: trs.slice(0, 8).map(function (t) { return { label: t.name + ' (' + (t.currency || baseCur) + ')', val: Number(t.balance || 0) * (Number(t.rate) || 1) }; }),
            sourceTitle: 'المقبوضات والمدفوعات حسب المصدر',
            sourceItems: Object.keys(bySource).map(function (k) { return { label: k, val: bySource[k] }; }),
            donutTitle: 'توزيع السيولة (خزائن نقدية مقابل بنوك)',
            donutItems: [
              { label: 'الخزائن النقدية والمحافظ', value: Math.max(0, totCashBase), color: '#10b981' },
              { label: 'الحسابات البنكية', value: Math.max(0, totBankBase), color: '#2563eb' }
            ]
          };
        }
      });
    };

    let curPage = 1;
    const pageSize = 20;
    let filterState = { q: '', kind: '', currency: '', sort: 'code_asc' };

    const fb = UI.filterBar({
      searchPlaceholder: 'بحث باسم الخزينة أو البنك أو العملة أو الكود…',
      expanded: false,
      sortOptions: [
        { value: 'code_asc', label: 'الترتيب بالكود' },
        { value: 'bal_desc', label: 'الأعلى رصيداً' },
        { value: 'name_asc', label: 'الاسم (أ - ي)' }
      ],
      filters: [
        {
          name: 'kind', label: 'النوع', type: 'select',
          options: [
            { value: '', label: 'الكل (خزائن وبنوك)' },
            { value: 'cash', label: '💵 خزينة نقدية / محفظة' },
            { value: 'bank', label: '🏦 حساب بنكي' }
          ]
        },
        {
          name: 'currency', label: 'العملة', type: 'select',
          options: [{ value: '', label: 'جميع العملات' }].concat((KX.CURRENCIES || []).map(function (c) { return { value: c.code, label: c.code + ' — ' + c.nameAr }; }))
        }
      ],
      onFilter: function (st) { filterState = st; curPage = 1; render(); },
      onReset: function (st) { filterState = st; curPage = 1; render(); }
    });
    root.appendChild(fb.el);

    const card = UI.el('<div class="card"><div id="trTable"></div><div id="trPager"></div></div>');
    root.appendChild(card);

    async function openCreateModal(defaultKind) {
      const isBank = defaultKind === 'bank';
      const curList = (KX.CURRENCIES || []).map(function (c) { return { value: c.code, label: c.code + ' — ' + c.nameAr + ' (' + c.symbol + ')' }; });

      await UI.formModal({
        title: isBank ? '🏦 إضافة حساب بنكي جديد (متعدد العملات)' : '💵 إضافة خزينة / محفظة (متعددة العملات)',
        wide: true,
        fields: [
          { name: 'name', label: isBank ? 'اسم الحساب البنكي (مثال: حساب دولاري — البنك الأهلي)' : 'اسم الخزينة / المحفظة (مثال: خزينة الريال السعودي)', type: 'text', required: true },
          { name: 'kind', label: 'النوع', type: 'select', value: defaultKind, options: [{ value: 'cash', label: 'خزينة نقدية / محفظة إلكترونية' }, { value: 'bank', label: 'حساب بنكي' }] },
          { name: 'currency', label: 'عملة الخزينة / الحساب', type: 'select', value: baseCur, options: curList },
          { name: 'rate', label: 'سعر الصرف مقابل العملة الأساسية (' + baseCur + ')', type: 'number', value: 1, min: 0.0001, step: 0.0001, hint: 'اتركه 1 إذا كانت نفس العملة الأساسية للشركة' },
          { name: 'bank', label: isBank ? 'اسم البنك وفرعه' : 'الفرع / الموظف المسؤول', type: 'text' },
          { name: 'iban', label: isBank ? 'رقم الحساب البنكي / IBAN' : 'رقم المحفظة / المرجع', type: 'text' },
          { name: 'openBal', label: 'الرصيد الافتتاحي (بعملة الحساب)', type: 'number', value: 0, min: 0, step: 0.01 },
          { name: 'isDefault', label: 'تعيين كخزينة افتراضية للمبيعات النقدية', type: 'checkbox', value: false }
        ],
        submitLabel: 'حفظ الحساب',
        onSubmit: async function (v) {
          const parentCode = v.kind === 'bank' ? '1102' : '1101';
          const cur = v.currency || baseCur;
          const rate = cur === baseCur ? 1 : (Number(v.rate) || 1);
          const accCode = await KX.Acc.ensureSubAccount(parentCode, v.name + ' (' + cur + ')');
          const seq = await KX.DB.nextNo('treasury');
          if (v.isDefault) {
            for (const item of trs) {
              if (item.isDefault) { item.isDefault = false; await KX.DB.put('treasuries', item); }
            }
          }
          const rec = {
            id: KX.uid('tr'),
            code: (v.kind === 'bank' ? 'BNK-' : 'CSH-') + String(seq).padStart(2, '0'),
            name: v.name,
            kind: v.kind,
            currency: cur,
            rate: rate,
            bank: v.bank || '',
            iban: v.iban || '',
            accountCode: accCode,
            balance: 0,
            active: true,
            isDefault: !!v.isDefault,
            createdAt: KX.now()
          };
          await KX.DB.put('treasuries', rec);
          if (v.openBal > 0) {
            const baseVal = KX.round2(v.openBal * rate);
            await KX.Acc.post({
              date: KX.today(), ref: 'OPEN-' + rec.code, memo: 'رصيد افتتاحي — ' + v.name + ' (' + v.openBal + ' ' + cur + ')', source: 'opening',
              lines: [{ code: accCode, debit: baseVal, credit: 0 }, { code: '3101', debit: 0, credit: baseVal }]
            });
            rec.balance = v.openBal;
            await KX.DB.put('treasuries', rec);
          }
          UI.toast('تم إنشاء ' + (v.kind === 'bank' ? 'الحساب البنكي' : 'الخزينة') + ' بعملة ' + cur, 'success');
          KX.App.navigate('treasuries');
        }
      });
    }

    async function openEditModal(r) {
      const curList = (KX.CURRENCIES || []).map(function (c) { return { value: c.code, label: c.code + ' — ' + c.nameAr }; });
      await UI.formModal({
        title: '✏️ تعديل بيانات: ' + r.name,
        fields: [
          { name: 'name', label: 'الاسم', type: 'text', value: r.name, required: true },
          { name: 'currency', label: 'العملة', type: 'select', value: r.currency || baseCur, options: curList },
          { name: 'rate', label: 'سعر الصرف مقابل ' + baseCur, type: 'number', value: r.rate || 1, min: 0.0001, step: 0.0001 },
          { name: 'bank', label: 'اسم البنك / الفرع', type: 'text', value: r.bank || '' },
          { name: 'iban', label: 'رقم الحساب / IBAN / المحفظة', type: 'text', value: r.iban || '' },
          { name: 'active', label: 'الحساب نشط ومتاح للعمليات', type: 'checkbox', value: r.active !== false }
        ],
        submitLabel: 'حفظ التعديلات',
        onSubmit: async function (v) {
          r.name = v.name;
          r.currency = v.currency || baseCur;
          r.rate = r.currency === baseCur ? 1 : (Number(v.rate) || 1);
          r.bank = v.bank || '';
          r.iban = v.iban || '';
          r.active = !!v.active;
          await KX.DB.put('treasuries', r);
          UI.toast('تم تحديث البيانات بنجاح', 'success');
          trs = await KX.DB.all('treasuries');
          render();
        }
      });
    }

    function render() {
      let filtered = trs.filter(function (r) {
        if (filterState.kind && r.kind !== filterState.kind) return false;
        if (filterState.currency && (r.currency || baseCur) !== filterState.currency) return false;
        if (filterState.q) {
          const hay = [r.code, r.name, r.bank, r.iban, r.accountCode, r.currency].join(' ').toLowerCase();
          if (hay.indexOf(filterState.q) === -1) return false;
        }
        return true;
      });

      if (filterState.sort === 'bal_desc') filtered.sort(function (a, b) { return (b.balance * (b.rate || 1)) - (a.balance * (a.rate || 1)); });
      else if (filterState.sort === 'name_asc') filtered.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
      else filtered.sort(function (a, b) { return String(a.code || '').localeCompare(String(b.code || '')); });

      const slice = filtered.slice((curPage - 1) * pageSize, curPage * pageSize);

      document.getElementById('trTable').innerHTML = UI.table({
        columns: [
          { label: 'الكود', fmt: function (r) { return '<b class="mono">' + KX.esc(r.code || '') + '</b>'; } },
          {
            label: 'الاسم / التفاصيل',
            fmt: function (r) {
              const star = r.isDefault ? ' <span class="badge amber" style="font-size:.7rem;">⭐ رئيسية</span>' : '';
              const sub = [r.bank, r.iban].filter(Boolean).join(' • ');
              return '<div><b>' + KX.esc(r.name) + '</b>' + star + '</div>' +
                (sub ? '<div class="form-hint">' + KX.esc(sub) + '</div>' : '');
            }
          },
          {
            label: 'النوع',
            fmt: function (r) {
              return r.kind === 'bank'
                ? UI.badge('🏦 حساب بنكي', 'blue')
                : UI.badge('💵 خزينة / محفظة', 'green');
            }
          },
          {
            label: 'العملة',
            fmt: function (r) {
              const cur = r.currency || baseCur;
              return UI.badge(cur, cur === baseCur ? 'gray' : 'violet');
            }
          },
          { label: 'الحساب المحاسبي', key: 'accountCode', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          {
            label: 'الرصيد الفعلي',
            fmt: function (r) {
              const cur = r.currency || baseCur;
              const rate = Number(r.rate) || 1;
              const color = r.balance < 0 ? 'var(--red)' : 'var(--text)';
              const subEq = cur !== baseCur ? '<div class="form-hint">≈ ' + KX.money(KX.round2(r.balance * rate)) + '</div>' : '';
              return '<b style="color:' + color + ';font-size:.95rem;">' + KX.fmt(r.balance) + ' ' + KX.esc(cur) + '</b>' + subEq;
            },
            cls: 'num'
          },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              return [
                { icon: '👁️', label: 'عرض كشف الحركة', onClick: function () { openTreasuryStatement(r); } },
                { icon: '✏️', label: 'تعديل البيانات والعملة', onClick: function () { openEditModal(r); } },
                {
                  icon: '⭐',
                  label: r.isDefault ? 'خزينة رئيسية حالياً' : 'تعيين كخزينة رئيسية',
                  onClick: async function () {
                    for (const item of trs) {
                      item.isDefault = (item.id === r.id);
                      await KX.DB.put('treasuries', item);
                    }
                    UI.toast('تم تعيين (' + r.name + ') كخزينة رئيسية افتراضية', 'success');
                    trs = await KX.DB.all('treasuries');
                    render();
                  }
                },
                { icon: '💱', label: 'تحويل سيولة من هنا', onClick: function () { KX.App.navigate('treasury_transfers'); } },
                { divider: true },
                {
                  icon: '🗑️',
                  label: 'حذف الحساب',
                  danger: true,
                  onClick: async function () {
                    if (Math.abs(Number(r.balance || 0)) > 0.001) {
                      return UI.toast('لا يمكن حذف خزينة أو حساب بنكي رصيده لا يساوي صفر', 'error');
                    }
                    const ok = await UI.confirm('هل أنت متأكد من حذف "' + r.name + '" نهائياً؟', { danger: true, okLabel: 'حذف' });
                    if (!ok) return;
                    await KX.DB.del('treasuries', r.id);
                    UI.toast('تم الحذف بنجاح', 'success');
                    KX.App.navigate('treasuries');
                  }
                }
              ];
            }
          }
        ],
        rows: slice,
        emptyMsg: 'لا توجد خزائن أو حسابات بنكية مطابقة',
        onRow: function (r) { openTreasuryStatement(r); }
      });

      const pagerHost = document.getElementById('trPager');
      pagerHost.innerHTML = '';
      pagerHost.appendChild(UI.pagination({
        total: filtered.length,
        pageSize: pageSize,
        page: curPage,
        onPage: function (p) { curPage = p; render(); }
      }));
    }

    render();

    document.getElementById('trAddBank').onclick = function () { openCreateModal('bank'); };
    document.getElementById('trAddCash').onclick = function () { openCreateModal('cash'); };
  };
  /* ============================================================
     Part 2 of 2: Multi-Currency Vouchers, Checks, Expenses,
     Cross-Currency Treasury Transfers & Fixed Assets
     ============================================================ */
  async function voucherPage(root, kind) {
    const isRec = kind === 'receipt';
    const baseCur = KX.currency();
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const accounts = await KX.DB.all('accounts');
    const vouchers = (await KX.DB.byIndex('vouchers', 'kind', kind)).sort(function (a, b) {
      return (b.date + b.createdAt).localeCompare(a.date + a.createdAt);
    });

    root.appendChild(UI.pageHeader(
      isRec ? 'سندات القبض' : 'سندات الصرف',
      isRec ? '📥' : '📤',
      isRec ? 'تحصيل نقدية أو شيكات بأي عملة مع التحويل الآلي' : 'صرف نقدية للعملاء والموردين والمصروفات بأي عملة',
      '<div class="flex-row" style="gap:8px;">' +
        '<button class="btn ' + (isRec ? 'btn-green' : 'btn-primary') + '" id="vNew">➕ سند ' + (isRec ? 'قبض' : 'صرف') + ' جديد</button>' +
        UI.analyticsBtnHtml('vAnalyticsBtn') +
      '</div>'
    ));

    document.getElementById('vAnalyticsBtn').onclick = function () {
      UI.openAnalytics({
        title: isRec ? 'سندات القبض' : 'سندات الصرف',
        getDataset: function (days) {
          const now = Date.now();
          const curStart = new Date(now - days * 86400000).toISOString().slice(0, 10);
          const prevStart = new Date(now - days * 2 * 86400000).toISOString().slice(0, 10);
          let curSum = 0, prevSum = 0;
          const byTr = {}, byPartner = {}, byDay = {};

          vouchers.forEach(function (v) {
            if (v.date >= curStart) {
              curSum += Number(v.amount || 0);
              byTr[v.treasuryName || 'أخرى'] = (byTr[v.treasuryName || 'أخرى'] || 0) + Number(v.amount || 0);
              byPartner[v.partnerName || 'طرف عام'] = (byPartner[v.partnerName || 'طرف عام'] || 0) + Number(v.amount || 0);
              const dk = v.date.slice(5);
              byDay[dk] = (byDay[dk] || 0) + Number(v.amount || 0);
            } else if (v.date >= prevStart) {
              prevSum += Number(v.amount || 0);
            }
          });

          const dKeys = Object.keys(byDay).sort().slice(-10);
          return {
            kpis: [
              { label: isRec ? 'إجمالي المقبوضات بالفترة' : 'إجمالي المدفوعات بالفترة', val: curSum, prev: prevSum, color: isRec ? 'c-green' : 'c-red' },
              { label: 'عدد السندات بالفترة', val: vouchers.filter(function (x) { return x.date >= curStart; }).length, prev: 0, color: 'c-cyan' }
            ],
            trendTitle: 'حركة السندات اليومية',
            trendLabels: dKeys.length ? dKeys : [KX.today().slice(5)],
            trendSeries: [{ label: 'المبلغ', color: isRec ? '#10b981' : '#ef4444', data: dKeys.length ? dKeys.map(function (k) { return byDay[k]; }) : [curSum] }],
            breakdownTitle: 'التوزيع حسب الخزينة / البنك',
            breakdownItems: Object.keys(byTr).map(function (k) { return { label: k, val: byTr[k] }; }),
            sourceTitle: 'أعلى الأطراف (عملاء / موردون)',
            sourceItems: Object.keys(byPartner).map(function (k) { return { label: k, val: byPartner[k] }; }).slice(0, 6),
            donutTitle: 'نسبة الخزائن المستلمة/الدافعة',
            donutItems: Object.keys(byTr).map(function (k, idx) { return { label: k, value: byTr[k], color: UI.chart.PALETTE[idx % UI.chart.PALETTE.length] }; })
          };
        }
      });
    };

    let curPage = 1;
    const pageSize = 20;
    let fState = { q: '', treasuryId: '', fromDate: '', toDate: '', sort: 'date_desc' };

    const fb = UI.filterBar({
      searchPlaceholder: 'بحث برقم السند أو اسم العميل/المورد أو البيان…',
      expanded: false,
      sortOptions: [
        { value: 'date_desc', label: 'الأحدث تاريخاً' },
        { value: 'amt_desc', label: 'الأكبر مبلغاً' },
        { value: 'amt_asc', label: 'الأصغر مبلغاً' }
      ],
      filters: [
        {
          name: 'treasuryId', label: 'الخزينة / البنك', type: 'select',
          options: [{ value: '', label: 'الكل' }].concat(trs.map(function (t) { return { value: t.id, label: t.name }; }))
        },
        { name: 'fromDate', label: 'من تاريخ', type: 'date' },
        { name: 'toDate', label: 'إلى تاريخ', type: 'date' }
      ],
      onFilter: function (st) { fState = st; curPage = 1; render(); },
      onReset: function (st) { fState = st; curPage = 1; render(); }
    });
    root.appendChild(fb.el);

    const card = UI.el('<div class="card"><div id="vTable"></div><div id="vPager"></div></div>');
    root.appendChild(card);

    function render() {
      let filtered = vouchers.filter(function (v) {
        if (fState.treasuryId && v.treasuryId !== fState.treasuryId) return false;
        if (fState.fromDate && v.date < fState.fromDate) return false;
        if (fState.toDate && v.date > fState.toDate) return false;
        if (fState.q) {
          const hay = [v.no, v.partnerName, v.treasuryName, v.note, v.accCode].join(' ').toLowerCase();
          if (hay.indexOf(fState.q) === -1) return false;
        }
        return true;
      });

      if (fState.sort === 'amt_desc') filtered.sort(function (a, b) { return b.amount - a.amount; });
      else if (fState.sort === 'amt_asc') filtered.sort(function (a, b) { return a.amount - b.amount; });

      const slice = filtered.slice((curPage - 1) * pageSize, curPage * pageSize);

      document.getElementById('vTable').innerHTML = UI.table({
        columns: [
          { label: 'رقم السند', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'الطرف', key: 'partnerName', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'الخزينة / البنك', fmt: function (v, r) { return KX.esc(r.treasuryName || '—'); } },
          { label: 'المبلغ', fmt: function (v, r) {
            const orig = r.origCurrency && r.origCurrency !== baseCur ? '<div class="form-hint">' + KX.fmt(r.origAmount) + ' ' + r.origCurrency + '</div>' : '';
            return '<b>' + KX.money(r.amount) + '</b>' + orig;
          }, cls: 'num' },
          { label: 'البيان', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, v === 'معتمد' ? 'green' : 'red'); } },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              return [{ icon: '👁️', label: 'عرض وطباعة السند', onClick: function () { KX.App.navigate('voucher_detail', r.id); } }];
            }
          }
        ],
        rows: slice,
        emptyMsg: 'لا توجد سندات مطابقة',
        onRow: function (r) { KX.App.navigate('voucher_detail', r.id); }
      });

      const pagerHost = document.getElementById('vPager');
      pagerHost.innerHTML = '';
      pagerHost.appendChild(UI.pagination({
        total: filtered.length,
        pageSize: pageSize,
        page: curPage,
        onPage: function (p) { curPage = p; render(); }
      }));
    }
    render();

    document.getElementById('vNew').onclick = async function () {
      const partnerOpts = '<option value="">— بدون (طرف عام) —</option>' + (await KX.DB.all('partners')).map(function (p) {
        return '<option value="' + p.id + '">' + KX.esc(p.name) + ' (' + (p.kind === 'customer' ? 'عميل' : 'مورد') + ')</option>';
      }).join('');
      const accOpts = accounts.filter(function (a) { return isRec ? true : a.type === 'مصروفات' || a.code === '2101'; })
        .map(function (a) { return '<option value="' + a.code + '">' + a.code + ' — ' + KX.esc(a.name) + '</option>'; }).join('');
      const curOpts = (KX.CURRENCIES || []).map(function (c) {
        return '<option value="' + c.code + '"' + (c.code === baseCur ? ' selected' : '') + '>' + c.code + ' — ' + c.nameAr + '</option>';
      }).join('');

      const body = UI.el('<div><div class="form-grid">' +
        '<div class="form-group"><label>الخزينة / البنك *</label><select class="form-control" id="vcTr">' + trs.map(function (t) {
          const cur = t.currency || baseCur;
          return '<option value="' + t.id + '" data-cur="' + cur + '" data-rate="' + (t.rate || 1) + '">' + KX.esc(t.name) + ' (' + KX.fmt(t.balance) + ' ' + cur + ')</option>';
        }).join('') + '</select></div>' +
        '<div class="form-group"><label>التاريخ</label><input type="date" class="form-control" id="vcDate" value="' + KX.today() + '"></div>' +
        '<div class="form-group"><label>عملة السند</label><select class="form-control" id="vcCur">' + curOpts + '</select></div>' +
        '<div class="form-group"><label>سعر الصرف مقابل ' + baseCur + '</label><input type="number" class="form-control num" id="vcRate" value="1" min="0.0001" step="0.0001"></div>' +
        '<div class="form-group"><label>الطرف</label><select class="form-control" id="vcP">' + partnerOpts + '</select></div>' +
        '<div class="form-group"><label>' + (isRec ? 'الحساب الدائن (مصدر النقدية)' : 'الحساب المدين (وجه الصرف)') + '</label><select class="form-control" id="vcAcc">' + accOpts + '</select></div>' +
        '<div class="form-group"><label>المبلغ (بعملة السند) *</label><input type="number" class="form-control num" id="vcAmt" min="0.01" step="0.01"></div>' +
        '<div class="form-group"><label>البيان</label><input class="form-control" id="vcNote"></div>' +
        '</div><div id="vcBaseHint" class="form-hint" style="margin-top:8px;font-weight:800;color:var(--primary);"></div></div>');

      const selTr = body.querySelector('#vcTr');
      const selCur = body.querySelector('#vcCur');
      const inpRate = body.querySelector('#vcRate');
      const inpAmt = body.querySelector('#vcAmt');
      const hintEl = body.querySelector('#vcBaseHint');

      function updateConvHint() {
        const cur = selCur.value;
        const rate = cur === baseCur ? 1 : (Number(inpRate.value) || 1);
        const amt = Number(inpAmt.value || 0);
        if (cur !== baseCur && amt > 0) {
          hintEl.textContent = '💱 المعادل بالعملة الأساسية: ' + KX.money(KX.round2(amt * rate));
        } else {
          hintEl.textContent = '';
        }
      }

      selTr.onchange = function () {
        const opt = selTr.options[selTr.selectedIndex];
        if (opt) {
          selCur.value = opt.getAttribute('data-cur') || baseCur;
          inpRate.value = opt.getAttribute('data-rate') || '1';
          updateConvHint();
        }
      };
      selCur.onchange = function () {
        if (selCur.value === baseCur) inpRate.value = '1';
        updateConvHint();
      };
      inpRate.oninput = updateConvHint;
      inpAmt.oninput = updateConvHint;

      const m = UI.modal({ title: isRec ? '📥 سند قبض جديد (متعدد العملات)' : '📤 سند صرف جديد (متعدد العملات)', wide: true, body: body, footer: true });
      const save = UI.el('<button class="btn btn-primary">💾 حفظ وترحيل</button>');
      m.foot.appendChild(save);
      save.onclick = async function () {
        const trId = selTr.value;
        const origAmount = Number(inpAmt.value || 0);
        if (!(origAmount > 0)) return UI.toast('أدخل مبلغاً صحيحاً', 'warn');
        const tr = await KX.DB.get('treasuries', trId);
        const cur = selCur.value || baseCur;
        const rate = cur === baseCur ? 1 : (Number(inpRate.value) || 1);
        const baseAmount = KX.round2(origAmount * rate);

        const partnerId = body.querySelector('#vcP').value || null;
        const partner = partnerId ? await KX.DB.get('partners', partnerId) : null;
        const accCode = partner ? (partner.kind === 'customer' ? '1103' : '2101') : body.querySelector('#vcAcc').value;
        if (!accCode) return UI.toast('اختر الحساب المقابل', 'warn');

        const seq = await KX.DB.nextNo('voucher');
        const s2 = await KX.DB.getSettings();
        const no = (s2.prefixes.voucher || 'VCH-') + String((s2.nextSeq.voucher || 101) + seq - 1);
        const date = body.querySelector('#vcDate').value || KX.today();
        const curNote = cur !== baseCur ? ' (' + origAmount + ' ' + cur + ' × ' + rate + ')' : '';
        const note = (body.querySelector('#vcNote').value || (isRec ? 'سند قبض' : 'سند صرف')) + curNote;

        const jrLines = isRec
          ? [{ code: tr.accountCode, debit: baseAmount, credit: 0 }, { code: accCode, debit: 0, credit: baseAmount }]
          : [{ code: accCode, debit: baseAmount, credit: 0 }, { code: tr.accountCode, debit: 0, credit: baseAmount }];
        try {
          const entry = await KX.Acc.post({ date: date, ref: no, memo: note + ' — ' + (partner ? partner.name : ''), source: kind, lines: jrLines });
          const rec = {
            id: KX.uid('vc'), kind: kind, no: no, date: date,
            partnerId: partnerId, partnerName: partner ? partner.name : '',
            treasuryId: tr.id, treasuryName: tr.name, accCode: accCode,
            amount: baseAmount, origAmount: origAmount, origCurrency: cur, rate: rate,
            note: note, journalId: entry.id, status: 'معتمد',
            createdAt: KX.now(), createdBy: (KX.session && KX.session.username) || 'نظام'
          };
          await KX.DB.put('vouchers', rec);
          const trDelta = (tr.currency || baseCur) === cur ? origAmount : KX.round2(baseAmount / (Number(tr.rate) || 1));
          await KX.Acc.adjustTreasury(tr.id, isRec ? trDelta : -trDelta);
          if (partner) await KX.Acc.adjustPartner(partner.id, isRec ? -baseAmount : baseAmount);
          await KX.DB.audit('voucher_' + kind, no + ' بمبلغ ' + origAmount + ' ' + cur);
          UI.toast('تم ترحيل السند ' + no, 'success');
          m.close();
          KX.App.refresh();
        } catch (e) { UI.toast(e.message, 'error'); }
      };
    };
  }

  PAGES.vouchers = async function (root) {
    root.appendChild(UI.pageHeader('سندات القبض والصرف', '🧾', 'حركة النقدية عبر السندات متعددة العملات — كل سند يولد قيداً محاسبياً متوازناً'));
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
     Checks Lifecycle
     ============================================================ */
  PAGES.checks = async function (root) {
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const partners = await KX.DB.all('partners');
    let checks = (await KX.DB.all('checks').catch(function () { return []; })).sort(function (a, b) {
      return String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
    });

    root.appendChild(UI.pageHeader(
      'دورة الشيكات',
      '📑',
      'إدارة ومتابعة الشيكات الواردة من العملاء والصادرة للموردين وتحصيلها محاسبياً',
      '<div class="flex-row" style="gap:8px;">' +
        '<button class="btn btn-primary" id="chkNew">➕ تسجيل شيك جديد</button>' +
        UI.analyticsBtnHtml('chkAnalyticsBtn') +
      '</div>'
    ));

    const pendingIn = KX.sum(checks.filter(function (c) { return c.kind === 'in' && c.status === 'pending'; }).map(function (c) { return c.amount; }));
    const pendingOut = KX.sum(checks.filter(function (c) { return c.kind === 'out' && c.status === 'pending'; }).map(function (c) { return c.amount; }));
    const clearedTot = KX.sum(checks.filter(function (c) { return c.status === 'cleared'; }).map(function (c) { return c.amount; }));

    document.getElementById('chkAnalyticsBtn').onclick = function () {
      UI.openAnalytics({
        title: 'دورة الشيكات',
        getDataset: function () {
          return {
            kpis: [
              { label: 'شيكات واردة تحت التحصيل', val: pendingIn, prev: 0, color: 'c-amber' },
              { label: 'شيكات صادرة مستحقة', val: pendingOut, prev: 0, color: 'c-red' },
              { label: 'شيكات محصّلة / مسددة', val: clearedTot, prev: 0, color: 'c-green' }
            ],
            trendTitle: 'توزيع الشيكات حسب النوع',
            trendLabels: ['شيكات واردة', 'شيكات صادرة'],
            trendSeries: [{ label: 'المبلغ', color: '#2563eb', data: [pendingIn, pendingOut] }],
            breakdownTitle: 'حالات الشيكات',
            breakdownItems: [{ label: 'تحت التحصيل', val: pendingIn + pendingOut }, { label: 'محصّل / مسدد', val: clearedTot }],
            sourceTitle: 'الشيكات حسب البنك',
            sourceItems: [{ label: 'إجمالي المحفظة', val: pendingIn + pendingOut + clearedTot }],
            donutTitle: 'توزيع حالات الشيكات',
            donutItems: [
              { label: 'وارد تحت التحصيل', value: pendingIn, color: '#f59e0b' },
              { label: 'صادر تحت الصرف', value: pendingOut, color: '#ef4444' },
              { label: 'محصّل / مسدد', value: clearedTot, color: '#10b981' }
            ]
          };
        }
      });
    };

    root.appendChild(UI.el(
      '<div class="kpi-row">' +
        UI.stat('شيكات واردة تحت التحصيل', KX.money(pendingIn), 'c-amber') +
        UI.stat('شيكات صادرة مستحقة الدفع', KX.money(pendingOut), 'c-red') +
        UI.stat('إجمالي الشيكات المحصّلة / المسددة', KX.money(clearedTot), 'c-green') +
      '</div>'
    ));

    const card = UI.el('<div class="card"><div id="chkTable"></div></div>');
    root.appendChild(card);

    function render() {
      document.getElementById('chkTable').innerHTML = UI.table({
        columns: [
          { label: 'رقم الشيك', key: 'checkNo', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'النوع', fmt: function (r) { return r.kind === 'in' ? UI.badge('وارد (قبض)', 'green') : UI.badge('صادر (دفع)', 'blue'); } },
          { label: 'الطرف', key: 'partnerName', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'البنك المسحوب عليه', key: 'bankName', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'تاريخ الاستحقاق', key: 'dueDate', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'المبلغ', key: 'amount', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
          {
            label: 'الحالة',
            fmt: function (r) {
              if (r.status === 'cleared') return UI.badge('محصّل / مسدد', 'green');
              if (r.status === 'bounced') return UI.badge('مرتد / مرفوض', 'red');
              return UI.badge('تحت التحصيل', 'amber');
            }
          },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              if (r.status !== 'pending') return [];
              return [
                {
                  icon: '✅',
                  label: r.kind === 'in' ? 'تحصيل الشيك وإيداعه بالبنك' : 'صرف الشيك وخصمه من البنك',
                  onClick: async function () {
                    const tr = trs.find(function (t) { return t.id === r.treasuryId; }) || trs[0];
                    if (!tr) return UI.toast('أضف حساباً بنكياً أولاً', 'warn');
                    const lines = r.kind === 'in'
                      ? [{ code: tr.accountCode, debit: r.amount, credit: 0 }, { code: '1103', debit: 0, credit: r.amount }]
                      : [{ code: '2101', debit: r.amount, credit: 0 }, { code: tr.accountCode, debit: 0, credit: r.amount }];
                    await KX.Acc.post({ date: KX.today(), ref: 'CHK-' + r.checkNo, memo: 'تحصيل/صرف شيك رقم ' + r.checkNo, source: 'check', lines: lines });
                    await KX.Acc.adjustTreasury(tr.id, r.kind === 'in' ? r.amount : -r.amount);
                    if (r.partnerId) await KX.Acc.adjustPartner(r.partnerId, r.kind === 'in' ? -r.amount : r.amount);
                    r.status = 'cleared';
                    await KX.DB.put('checks', r);
                    UI.toast('تم ترحيل الشيك وتحديث رصيد البنك والطرف بنجاح', 'success');
                    KX.App.navigate('checks');
                  }
                },
                {
                  icon: '⛔',
                  label: 'تسجيل الشيك كمرتد / مرفوض',
                  danger: true,
                  onClick: async function () {
                    r.status = 'bounced';
                    await KX.DB.put('checks', r);
                    UI.toast('تم تحديث حالة الشيك إلى مرتد', 'warn');
                    KX.App.navigate('checks');
                  }
                }
              ];
            }
          }
        ],
        rows: checks,
        emptyMsg: 'لا توجد شيكات مسجلة حتى الآن'
      });
    }
    render();

    document.getElementById('chkNew').onclick = async function () {
      await UI.formModal({
        title: '📑 تسجيل شيك جديد',
        fields: [
          { name: 'kind', label: 'نوع الشيك', type: 'select', options: [{ value: 'in', label: 'شيك وارد من عميل' }, { value: 'out', label: 'شيك صادر لمورد' }] },
          { name: 'checkNo', label: 'رقم الشيك *', type: 'text', required: true },
          { name: 'partnerId', label: 'العميل / المورد', type: 'select', options: [{ value: '', label: '— اختر الطرف —' }].concat(partners.map(function (p) { return { value: p.id, label: p.name }; })) },
          { name: 'bankName', label: 'البنك المسحوب عليه', type: 'text', required: true },
          { name: 'treasuryId', label: 'حساب البنك للتحصيل/الخصم', type: 'select', options: trs.map(function (t) { return { value: t.id, label: t.name }; }) },
          { name: 'dueDate', label: 'تاريخ الاستحقاق', type: 'date', value: KX.today(), required: true },
          { name: 'amount', label: 'مبلغ الشيك *', type: 'number', required: true, min: 0.01, step: 0.01 }
        ],
        submitLabel: 'حفظ الشيك',
        onSubmit: async function (v) {
          const partner = v.partnerId ? partners.find(function (p) { return p.id === v.partnerId; }) : null;
          await KX.DB.put('checks', {
            id: KX.uid('chk'), kind: v.kind, checkNo: v.checkNo,
            partnerId: v.partnerId || null, partnerName: partner ? partner.name : '',
            bankName: v.bankName, treasuryId: v.treasuryId, dueDate: v.dueDate,
            amount: v.amount, status: 'pending', createdAt: KX.now()
          });
          UI.toast('تم تسجيل الشيك تحت التحصيل', 'success');
          KX.App.navigate('checks');
        }
      });
    };
  };

  /* ============================================================
     Expenses
     ============================================================ */
  PAGES.expenses = async function (root) {
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const accounts = (await KX.DB.all('accounts')).filter(function (a) { return a.type === 'مصروفات'; });
    const rows = (await KX.DB.all('expenses')).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });

    root.appendChild(UI.pageHeader(
      'المصروفات',
      '💸',
      'تسجيل المصروفات التشغيلية مع قيد صرف تلقائي',
      '<div class="flex-row" style="gap:8px;">' +
        '<button class="btn btn-primary" id="exNew">➕ مصروف جديد</button>' +
        UI.analyticsBtnHtml('exAnalyticsBtn') +
      '</div>'
    ));

    document.getElementById('exAnalyticsBtn').onclick = function () {
      UI.openAnalytics({
        title: 'المصروفات التشغيلية',
        getDataset: function (days) {
          const now = Date.now();
          const curStart = new Date(now - days * 86400000).toISOString().slice(0, 10);
          let curSum = 0;
          const byCat = {};
          rows.forEach(function (r) {
            if (r.date >= curStart) {
              curSum += Number(r.amount || 0);
              byCat[r.accName || 'مصروفات عامة'] = (byCat[r.accName || 'مصروفات عامة'] || 0) + Number(r.amount || 0);
            }
          });
          return {
            kpis: [{ label: 'إجمالي المصروفات بالفترة', val: curSum, prev: 0, color: 'c-red' }],
            trendTitle: 'المصروفات حسب البند',
            trendLabels: Object.keys(byCat).length ? Object.keys(byCat) : ['مصروفات'],
            trendSeries: [{ label: 'المصروف', color: '#ef4444', data: Object.keys(byCat).length ? Object.values(byCat) : [curSum] }],
            breakdownTitle: 'المصروفات حسب البند المحاسبي',
            breakdownItems: Object.keys(byCat).map(function (k) { return { label: k, val: byCat[k] }; }),
            sourceTitle: 'أعلى بنود الصرف',
            sourceItems: Object.keys(byCat).map(function (k) { return { label: k, val: byCat[k] }; }),
            donutTitle: 'توزيع المصروفات',
            donutItems: Object.keys(byCat).map(function (k, idx) { return { label: k, value: byCat[k], color: UI.chart.PALETTE[idx % UI.chart.PALETTE.length] }; })
          };
        }
      });
    };

    root.appendChild(UI.el('<div class="kpi-row">' + UI.stat('إجمالي المصروفات', KX.money(KX.sum(rows.map(function (r) { return r.amount; }))), 'c-red', rows.length + ' عملية') + '</div>'));

    const card = UI.el('<div class="card"><div id="exTable"></div></div>');
    root.appendChild(card);

    document.getElementById('exTable').innerHTML = UI.table({
      columns: [
        { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
        { label: 'الصنف المحاسبي', key: 'accCode', fmt: function (v, r) { return '<b class="mono">' + KX.esc(v) + '</b> ' + KX.esc(r.accName || ''); } },
        { label: 'المستفيد', key: 'beneficiary', fmt: function (v) { return KX.esc(v || '—'); } },
        { label: 'الخزينة / البنك', key: 'treasuryName' },
        { label: 'المبلغ', key: 'amount', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
        { label: 'البيان', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } },
        {
          label: 'الإجراءات',
          cls: 'num',
          actions: function (r) {
            return [{ icon: '👁️', label: 'عرض التفاصيل', onClick: function () { KX.App.navigate('expense_detail', r.id); } }];
          }
        }
      ],
      rows: rows,
      emptyMsg: 'لا توجد مصروفات مسجلة',
      onRow: function (r) { KX.App.navigate('expense_detail', r.id); }
    });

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
     Cross-Currency Treasury Transfers
     ============================================================ */
  PAGES.treasury_transfers = async function (root) {
    const baseCur = KX.currency();
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    root.appendChild(UI.pageHeader('تحويلات بين الخزائن والبنوك', '💱', 'نقل سيولة بين الخزائن والبنوك (نفس العملة أو بين عملات مختلفة) بقيد مزدوج'));

    const card = UI.el('<div class="card"><div class="form-grid">' +
      '<div class="form-group"><label>من خزينة / حساب *</label><select class="form-control" id="ttFrom">' + trs.map(function (t) {
        const cur = t.currency || baseCur;
        return '<option value="' + t.id + '" data-cur="' + cur + '" data-rate="' + (t.rate || 1) + '">' + KX.esc(t.name) + ' (' + KX.fmt(t.balance) + ' ' + cur + ')</option>';
      }).join('') + '</select></div>' +
      '<div class="form-group"><label>إلى خزينة / حساب *</label><select class="form-control" id="ttTo">' + trs.map(function (t) {
        const cur = t.currency || baseCur;
        return '<option value="' + t.id + '" data-cur="' + cur + '" data-rate="' + (t.rate || 1) + '">' + KX.esc(t.name) + ' (' + KX.fmt(t.balance) + ' ' + cur + ')</option>';
      }).join('') + '</select></div>' +
      '<div class="form-group"><label>المبلغ المُحوَّل (بعملة المصدر) *</label><input type="number" class="form-control num" id="ttAmt" min="0.01" step="0.01"></div>' +
      '<div class="form-group"><label>سعر الصرف للتحويل (مقابل ' + baseCur + ')</label><input type="number" class="form-control num" id="ttRate" value="1" min="0.0001" step="0.0001"></div>' +
      '<div class="form-group"><label>&nbsp;</label><button class="btn btn-primary" id="ttGo">💱 تنفيذ التحويل</button></div></div></div>');
    root.appendChild(card);

    document.getElementById('ttFrom').onchange = function () {
      const opt = this.options[this.selectedIndex];
      if (opt) document.getElementById('ttRate').value = opt.getAttribute('data-rate') || '1';
    };

    document.getElementById('ttGo').onclick = async function () {
      const fromId = document.getElementById('ttFrom').value, toId = document.getElementById('ttTo').value;
      const srcAmt = Number(document.getElementById('ttAmt').value || 0);
      const srcRate = Number(document.getElementById('ttRate').value || 1);
      if (fromId === toId) return UI.toast('اختر خزينتين مختلفتين', 'warn');
      if (!(srcAmt > 0)) return UI.toast('أدخل مبلغاً صحيحاً', 'warn');
      const from = await KX.DB.get('treasuries', fromId), to = await KX.DB.get('treasuries', toId);
      const baseVal = KX.round2(srcAmt * srcRate);
      const dstRate = Number(to.rate) || 1;
      const dstAmt = (from.currency || baseCur) === (to.currency || baseCur) ? srcAmt : KX.round2(baseVal / dstRate);

      try {
        await KX.Acc.post({
          date: KX.today(), ref: 'TRF-' + String(Date.now()).slice(-6),
          memo: 'تحويل سيولة: ' + from.name + ' (' + srcAmt + ' ' + (from.currency || baseCur) + ') → ' + to.name + ' (' + dstAmt + ' ' + (to.currency || baseCur) + ')',
          source: 'transfer',
          lines: [{ code: to.accountCode, debit: baseVal, credit: 0 }, { code: from.accountCode, debit: 0, credit: baseVal }]
        });
        await KX.Acc.adjustTreasury(from.id, -srcAmt);
        await KX.Acc.adjustTreasury(to.id, dstAmt);
        UI.toast('تم تنفيذ التحويل بنجاح', 'success');
        KX.App.refresh();
      } catch (e) { UI.toast(e.message, 'error'); }
    };
  };

  /* ============================================================
     Fixed Assets + Depreciation
     ============================================================ */
  PAGES.assets = async function (root) {
    const s = await KX.DB.getSettings();
    const rows = (await KX.DB.all('assets')).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });

    root.appendChild(UI.pageHeader(
      'الأصول الثابتة والإهلاك',
      '🏗️',
      'سجل الأصول مع الإهلاك الشهري بالقسط الثابت وترحيله محاسبياً',
      '<div class="flex-row" style="gap:8px;">' +
        '<button class="btn btn-primary" id="asNew">➕ إضافة أصل</button>' +
        '<button class="btn btn-outline" id="asDep">⚙️ ترحيل إهلاك الشهر الحالي</button>' +
      '</div>'
    ));

    const totCost = KX.sum(rows.map(function (r) { return r.cost; }));
    const totDep = KX.sum(rows.map(function (r) { return r.accDep; }));
    const netBook = KX.round2(totCost - totDep);

    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('عدد الأصول', KX.num(rows.length)) +
      UI.stat('تكلفة الشراء', KX.money(totCost), 'c-cyan') +
      UI.stat('مجمع الإهلاك', KX.money(totDep), 'c-amber') +
      UI.stat('القيمة الدفترية', KX.money(netBook), 'c-green') +
      '</div>'));

    const card = UI.el('<div class="card"><div id="asTable"></div></div>');
    root.appendChild(card);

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
      rows: rows,
      emptyMsg: 'لا توجد أصول مسجلة'
    });

    document.getElementById('asNew').onclick = async function () {
      await UI.formModal({
        title: 'إضافة أصل ثابت',
        fields: [
          { name: 'name', label: 'اسم الأصل', type: 'text', required: true },
          { name: 'cost', label: 'تكلفة الشراء', type: 'number', required: true, min: 0.01, step: 0.01 },
          { name: 'lifeMonths', label: 'العمر الإنتاجي (بالأشهر)', type: 'number', required: true, min: 1 },
          { name: 'date', label: 'تاريخ الشراء', type: 'date', value: KX.today(), required: true },
          { name: 'pay', label: 'طريقة الشراء', type: 'select', options: [{ value: 'bank', label: 'من البنك (قيد آلي)' }, { value: 'cash', label: 'نقدية (قيد آلي)' }, { value: 'credit', label: 'آجل على المورد' }] },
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
      const ok = await UI.confirm('سيتم ترحيل إهلاك ' + active.length + ' أصل بإجمالي ' + KX.money(total) + '. متابعة؟');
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
      UI.toast('تم ترحيل الإهلاك الشهري', 'success');
      KX.App.refresh();
    };
  };
})();
