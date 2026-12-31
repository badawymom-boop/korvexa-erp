/* ============================================================================
   Korvexa Cloud ERP v27.0 — Multi-Currency Treasuries & Banks,
   Separated Receipt & Payment Vouchers, Separated Incoming & Outgoing Checks,
   Advanced Check Clearing Report, Expenses, Transfers & Fixed Assets
   Full Replacement (Part 1 of 2):
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const PAGES = KX.pages;
  const UI = KX.UI;

  /* ============================================================
     1. TREASURIES & BANK ACCOUNTS (Multi-Currency, Same-Tab Detail)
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
        UI.stat('إجمالي السيولة (مُقيّمة بـ ' + baseCur + ')', KX.money(totAllBase), 'c-cyan', trs.length + ' حساب وخزينة') +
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
          const byDay = {}, bySource = {};

          journals.forEach(function (j) {
            (j.lines || []).forEach(function (ln) {
              const tr = accToTr[ln.code];
              if (!tr) return;
              const d = Number(ln.debit || 0), c = Number(ln.credit || 0);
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
          { name: 'name', label: isBank ? 'اسم الحساب البنكي' : 'اسم الخزينة / المحفظة', type: 'text', required: true },
          { name: 'kind', label: 'النوع', type: 'select', value: defaultKind, options: [{ value: 'cash', label: 'خزينة نقدية / محفظة إلكترونية' }, { value: 'bank', label: 'حساب بنكي' }] },
          { name: 'currency', label: 'عملة الخزينة / الحساب', type: 'select', value: baseCur, options: curList },
          { name: 'rate', label: 'سعر الصرف مقابل العملة الأساسية (' + baseCur + ')', type: 'number', value: 1, min: 0.0001, step: 0.0001 },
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
            name: v.name, kind: v.kind, currency: cur, rate: rate,
            bank: v.bank || '', iban: v.iban || '', accountCode: accCode,
            balance: 0, active: true, isDefault: !!v.isDefault, createdAt: KX.now()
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
          r.name = v.name; r.currency = v.currency || baseCur;
          r.rate = r.currency === baseCur ? 1 : (Number(v.rate) || 1);
          r.bank = v.bank || ''; r.iban = v.iban || ''; r.active = !!v.active;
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
              return '<div><b>' + KX.esc(r.name) + '</b>' + star + '</div>' + (sub ? '<div class="form-hint">' + KX.esc(sub) + '</div>' : '');
            }
          },
          {
            label: 'النوع',
            fmt: function (r) {
              return r.kind === 'bank' ? UI.badge('🏦 حساب بنكي', 'blue') : UI.badge('💵 خزينة / محفظة', 'green');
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
                { icon: '👁️', label: 'فتح صفحة وكشف حركة الحساب', onClick: function () { KX.App.navigate('treasury_detail', r.id); } },
                { icon: '✏️', label: 'تعديل البيانات والعملة', onClick: function () { openEditModal(r); } },
                {
                  icon: '⭐',
                  label: r.isDefault ? 'خزينة رئيسية حالياً' : 'تعيين كخزينة رئيسية',
                  onClick: async function () {
                    for (const item of trs) { item.isDefault = (item.id === r.id); await KX.DB.put('treasuries', item); }
                    UI.toast('تم تعيين (' + r.name + ') كخزينة رئيسية', 'success');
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
                    if (Math.abs(Number(r.balance || 0)) > 0.001) return UI.toast('لا يمكن حذف حساب رصيده لا يساوي صفر', 'error');
                    if (!(await UI.confirm('حذف "' + r.name + '" نهائياً؟', { danger: true }))) return;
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
        onRow: function (r) { KX.App.navigate('treasury_detail', r.id); }
      });

      const pagerHost = document.getElementById('trPager');
      pagerHost.innerHTML = '';
      pagerHost.appendChild(UI.pagination({ total: filtered.length, pageSize: pageSize, page: curPage, onPage: function (p) { curPage = p; render(); } }));
    }

    render();
    document.getElementById('trAddBank').onclick = function () { openCreateModal('bank'); };
    document.getElementById('trAddCash').onclick = function () { openCreateModal('cash'); };
  };

  /* ============================================================
     2. SEPARATED RECEIPT VOUCHERS & PAYMENT VOUCHERS
     ============================================================ */
  async function renderSeparatedVouchersPage(root, kind) {
    const isRec = kind === 'receipt';
    const s = await KX.DB.getSettings();
    const baseCur = KX.currency();
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const accounts = await KX.DB.all('accounts');
    const allVouchers = await KX.DB.all('vouchers').catch(function () { return []; });
    const vouchers = allVouchers.filter(function (v) { return v.kind === kind; }).sort(function (a, b) {
      return (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''));
    });

    const pageTitle = isRec ? 'سندات القبض (المقبوضات)' : 'سندات الصرف (المدفوعات)';
    const pageIcon = isRec ? '📥' : '📤';
    const pageDesc = isRec
      ? 'إدارة مستقلة لسندات القبض وتحصيل النقدية والشيكات بأي عملة مع الترحيل المحاسبي الآلي'
      : 'إدارة مستقلة لسندات الصرف وسداد الموردين والالتزامات بأي عملة مع الترحيل المحاسبي الآلي';

    const totAmount = KX.sum(vouchers.map(function (v) { return Number(v.amount || 0); }));
    const todaySum = KX.sum(vouchers.filter(function (v) { return v.date === KX.today(); }).map(function (v) { return Number(v.amount || 0); }));

    root.appendChild(UI.pageHeader(
      pageTitle,
      pageIcon,
      pageDesc,
      '<div class="flex-row" style="gap:8px;flex-wrap:wrap;" id="vcTopActions">' +
        '<button type="button" class="btn ' + (isRec ? 'btn-green' : 'btn-primary') + '" id="vNew">➕ سند ' + (isRec ? 'قبض' : 'صرف') + ' جديد</button>' +
        UI.analyticsBtnHtml('vcSepAnalyticsBtn') +
      '</div>'
    ));

    root.appendChild(UI.el(
      '<div class="kpi-row">' +
        UI.stat(isRec ? 'إجمالي المقبوضات' : 'إجمالي المدفوعات', KX.money(totAmount), isRec ? 'c-green' : 'c-red', vouchers.length + ' سند') +
        UI.stat(isRec ? 'مقبوضات اليوم' : 'مدفوعات اليوم', KX.money(todaySum), 'c-cyan', KX.dateAr(KX.today())) +
        UI.stat('متوسط قيمة السند', KX.money(vouchers.length ? KX.round2(totAmount / vouchers.length) : 0), 'c-violet') +
      '</div>'
    ));

    document.getElementById('vcSepAnalyticsBtn').onclick = function () {
      UI.openAnalytics({
        title: pageTitle,
        getDataset: function (days) {
          const curStart = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
          let curSum = 0;
          const byTr = {}, byPartner = {};
          vouchers.forEach(function (v) {
            if (v.date >= curStart) {
              const amt = Number(v.amount || 0);
              curSum += amt;
              byTr[v.treasuryName || 'خزينة'] = (byTr[v.treasuryName || 'خزينة'] || 0) + amt;
              byPartner[v.partnerName || 'طرف عام'] = (byPartner[v.partnerName || 'طرف عام'] || 0) + amt;
            }
          });
          return {
            kpis: [
              { label: isRec ? 'مقبوضات الفترة' : 'مدفوعات الفترة', val: curSum, prev: 0, color: isRec ? 'c-green' : 'c-red' },
              { label: 'عدد السندات', val: vouchers.length, prev: 0, color: 'c-cyan' }
            ],
            trendTitle: 'التوزيع حسب الخزينة والبنك',
            trendLabels: Object.keys(byTr).length ? Object.keys(byTr) : ['لا توجد بيانات'],
            trendSeries: [{ label: 'المبلغ', color: isRec ? '#10b981' : '#2563eb', data: Object.keys(byTr).length ? Object.values(byTr) : [0] }],
            breakdownTitle: 'الأعلى حسب الخزينة / البنك',
            breakdownItems: Object.keys(byTr).map(function (k) { return { label: k, val: byTr[k] }; }),
            sourceTitle: isRec ? 'أعلى العملاء سداداً' : 'أعلى الجهات صرفاً',
            sourceItems: Object.keys(byPartner).map(function (k) { return { label: k, val: byPartner[k] }; }).slice(0, 7),
            donutTitle: 'توزيع السندات حسب الخزائن',
            donutItems: Object.keys(byTr).map(function (k, idx) {
              return { label: k, value: byTr[k], color: UI.chart.PALETTE[idx % UI.chart.PALETTE.length] };
            })
          };
        }
      });
    };

    let curPage = 1;
    const pageSize = 20;
    let fState = { q: '', treasuryId: '', fromDate: '', toDate: '' };

    const fb = UI.filterBar({
      searchPlaceholder: 'بحث برقم السند أو اسم الطرف أو البيان…',
      expanded: false,
      filters: [
        {
          name: 'treasuryId', label: 'الخزينة / البنك', type: 'select',
          options: [{ value: '', label: 'جميع الخزائن والبنوك' }].concat(trs.map(function (t) { return { value: t.id, label: t.name }; }))
        },
        { name: 'fromDate', label: 'من تاريخ', type: 'date' },
        { name: 'toDate', label: 'إلى تاريخ', type: 'date' }
      ],
      onFilter: function (st) { fState = st; curPage = 1; render(); },
      onReset: function (st) { fState = st; curPage = 1; render(); }
    });
    root.appendChild(fb.el);

    const card = UI.el(
      '<div class="card">' +
        '<div class="card-title">' +
          '<span>' + pageIcon + ' سجل ' + pageTitle + '</span>' +
          '<div id="vcExportHost" style="display:flex;gap:8px;"></div>' +
        '</div>' +
        '<div id="vTable"></div>' +
        '<div id="vPager"></div>' +
      '</div>'
    );
    root.appendChild(card);

    function getFilteredVouchers() {
      return vouchers.filter(function (v) {
        if (fState.treasuryId && v.treasuryId !== fState.treasuryId) return false;
        if (fState.fromDate && v.date < fState.fromDate) return false;
        if (fState.toDate && v.date > fState.toDate) return false;
        if (fState.q && ![v.no, v.partnerName, v.treasuryName, v.note].join(' ').toLowerCase().includes(fState.q)) return false;
        return true;
      });
    }

    function render() {
      const list = getFilteredVouchers();
      const slice = list.slice((curPage - 1) * pageSize, curPage * pageSize);

      document.getElementById('vTable').innerHTML = UI.table({
        columns: [
          { label: 'رقم السند', key: 'no', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'الطرف', key: 'partnerName', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'الخزينة / البنك', key: 'treasuryName', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'المبلغ', fmt: function (v, r) { return '<b>' + KX.money(r.amount) + '</b>'; }, cls: 'num' },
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
        emptyMsg: isRec ? 'لا توجد سندات قبض مسجلة' : 'لا توجد سندات صرف مسجلة',
        onRow: function (r) { KX.App.navigate('voucher_detail', r.id); }
      });

      const ph = document.getElementById('vPager');
      ph.innerHTML = '';
      ph.appendChild(UI.pagination({ total: list.length, pageSize: pageSize, page: curPage, onPage: function (p) { curPage = p; render(); } }));
    }

    function buildVoucherExportData() {
      const list = getFilteredVouchers();
      const sumVal = KX.sum(list.map(function (v) { return Number(v.amount || 0); }));
      return {
        kpis: [
          { label: isRec ? 'إجمالي المقبوضات' : 'إجمالي المدفوعات', value: KX.money(sumVal) },
          { label: 'عدد السندات', value: String(list.length) }
        ],
        headers: ['رقم السند', 'التاريخ', 'الطرف', 'الخزينة / البنك', 'المبلغ', 'البيان', 'الحالة'],
        rows: list.map(function (v) {
          return [v.no, v.date, v.partnerName || '—', v.treasuryName || '—', KX.fmt(v.amount), v.note || '', v.status];
        })
      };
    }

    function printVouchersList() {
      const d = buildVoucherExportData();
      const rowsHtml = d.rows.map(function (r, i) {
        return '<tr><td>' + (i + 1) + '</td>' + r.map(function (c) { return '<td>' + KX.esc(c) + '</td>'; }).join('') + '</tr>';
      }).join('');
      UI.printDoc(pageTitle,
        '<table><thead><tr><th>#</th>' + d.headers.map(function (h) { return '<th>' + KX.esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rowsHtml + '</tbody></table>',
        { settings: s });
    }

    const expHost = document.getElementById('vcExportHost');
    const prBtn = UI.el('<button type="button" class="btn btn-outline btn-sm">🖨️ طباعة</button>');
    prBtn.onclick = printVouchersList;
    expHost.appendChild(prBtn);
    if (UI.createExportDropdown) {
      expHost.appendChild(UI.createExportDropdown({
        title: pageTitle,
        filename: (isRec ? 'receipt_vouchers_' : 'payment_vouchers_') + KX.today(),
        settings: s,
        getData: buildVoucherExportData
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
        '<div class="form-group"><label>' + (isRec ? 'الحساب الدائن' : 'الحساب المدين') + '</label><select class="form-control" id="vcAcc">' + accOpts + '</select></div>' +
        '<div class="form-group"><label>المبلغ (بعملة السند) *</label><input type="number" class="form-control num" id="vcAmt" min="0.01" step="0.01"></div>' +
        '<div class="form-group"><label>البيان</label><input class="form-control" id="vcNote"></div>' +
        '</div></div>');

      const selTr = body.querySelector('#vcTr'), selCur = body.querySelector('#vcCur'), inpRate = body.querySelector('#vcRate'), inpAmt = body.querySelector('#vcAmt');
      selTr.onchange = function () {
        const opt = selTr.options[selTr.selectedIndex];
        if (opt) { selCur.value = opt.getAttribute('data-cur') || baseCur; inpRate.value = opt.getAttribute('data-rate') || '1'; }
      };

      const m = UI.modal({ title: isRec ? '📥 سند قبض جديد' : '📤 سند صرف جديد', wide: true, body: body, footer: true });
      const save = UI.el('<button class="btn btn-primary">💾 حفظ وترحيل</button>');
      m.foot.appendChild(save);
      save.onclick = async function () {
        const origAmount = Number(inpAmt.value || 0);
        if (!(origAmount > 0)) return UI.toast('أدخل مبلغاً صحيحاً', 'warn');
        const tr = await KX.DB.get('treasuries', selTr.value);
        const cur = selCur.value || baseCur;
        const rate = cur === baseCur ? 1 : (Number(inpRate.value) || 1);
        const baseAmount = KX.round2(origAmount * rate);
        const partnerId = body.querySelector('#vcP').value || null;
        const partner = partnerId ? await KX.DB.get('partners', partnerId) : null;
        const accCode = partner ? (partner.kind === 'customer' ? '1103' : '2101') : body.querySelector('#vcAcc').value;

        const seq = await KX.DB.nextNo('voucher');
        const s2 = await KX.DB.getSettings();
        const no = (s2.prefixes.voucher || 'VCH-') + String((s2.nextSeq.voucher || 101) + seq - 1);
        const date = body.querySelector('#vcDate').value || KX.today();
        const note = body.querySelector('#vcNote').value || (isRec ? 'سند قبض' : 'سند صرف');

        const jrLines = isRec
          ? [{ code: tr.accountCode, debit: baseAmount, credit: 0 }, { code: accCode, debit: 0, credit: baseAmount }]
          : [{ code: accCode, debit: baseAmount, credit: 0 }, { code: tr.accountCode, debit: 0, credit: baseAmount }];

        const entry = await KX.Acc.post({ date: date, ref: no, memo: note + ' — ' + (partner ? partner.name : ''), source: kind, lines: jrLines });
        await KX.DB.put('vouchers', {
          id: KX.uid('vc'), kind: kind, no: no, date: date, partnerId: partnerId, partnerName: partner ? partner.name : '',
          treasuryId: tr.id, treasuryName: tr.name, accCode: accCode, amount: baseAmount, origAmount: origAmount, origCurrency: cur,
          note: note, journalId: entry.id, status: 'معتمد', createdAt: KX.now()
        });
        const trDelta = (tr.currency || baseCur) === cur ? origAmount : KX.round2(baseAmount / (Number(tr.rate) || 1));
        await KX.Acc.adjustTreasury(tr.id, isRec ? trDelta : -trDelta);
        if (partner) await KX.Acc.adjustPartner(partner.id, isRec ? -baseAmount : baseAmount);
        UI.toast('تم ترحيل السند ' + no, 'success');
        m.close();
        KX.App.refresh();
      };
    };
  }

  PAGES.receipt_vouchers = function (root) { return renderSeparatedVouchersPage(root, 'receipt'); };
  PAGES.payment_vouchers = function (root) { return renderSeparatedVouchersPage(root, 'payment'); };
  PAGES.vouchers = function (root) { return renderSeparatedVouchersPage(root, 'receipt'); };
/* ============================================================================
   Korvexa Cloud ERP v27.0 — Main Application Shell, Accordion Sidebar,
   Unified Support PIN, Separated Vouchers & Checks Navigation & Dashboard
   Full Replacement (Part 1 of 2):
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
      { id: 'receipt_vouchers', title: 'سندات القبض ', titleEn: 'Receipt Vouchers', icon: '📥' },
      { id: 'payment_vouchers', title: 'سندات الصرف ', titleEn: 'Payment Vouchers', icon: '📤' },
      { id: 'checks_in', title: 'الشيكات الواردة ', titleEn: 'Incoming Checks', icon: '📥' },
      { id: 'checks_out', title: 'الشيكات الصادرة ', titleEn: 'Outgoing Checks', icon: '📤' },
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

  function getAppLang() {
    return localStorage.getItem('kx_app_lang') === 'en' ? 'en' : 'ar';
  }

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

    const accPref = document.getElementById('lblAccPrefix');
    const pinPref = document.getElementById('lblPinPrefix');
    if (accPref) accPref.textContent = lang === 'en' ? '🆔 Acc:' : '🆔 حساب:';
    if (pinPref) pinPref.textContent = lang === 'en' ? '🛡️ PIN:' : '🛡️ الدعم:';

    const mProf = document.getElementById('mnuMyProfile');
    const mAcc = document.getElementById('mnuAccountInfo');
    const mSup = document.getElementById('mnuSupportInfo');
    const mUpg = document.getElementById('mnuUpgradePlan');
    const mSet = document.getElementById('mnuOrgSettings');
    const mOut = document.getElementById('btnLogout');
    if (mProf) mProf.textContent = lang === 'en' ? '👤 My Profile & Password' : '👤 الملف الشخصي وتغيير كلمة المرور';
    if (mAcc) mAcc.textContent = lang === 'en' ? '🆔 Account & Plan Info' : '🆔 معلومات الحساب والباقة';
    if (mSup) mSup.textContent = lang === 'en' ? '🛡️ Account ID & Support PIN' : '🛡️ رقم الحساب ورمز الدعم الفني';
    if (mUpg) mUpg.textContent = lang === 'en' ? '💳 Upgrade or Renew Plan' : '💳 ترقية الباقة أو تجديد الاشتراك';
    if (mSet) mSet.textContent = lang === 'en' ? '⚙️ Organization & Team Settings' : '⚙️ إعدادات المنشأة والفريق';
    if (mOut) mOut.textContent = lang === 'en' ? '🚪 Sign Out' : '🚪 تسجيل الخروج';

    const roleEl = document.getElementById('userRole');
    if (roleEl && KX.session) {
      const r = KX.session.role || 'owner';
      const arRoles = { owner: 'مالك المنشأة', admin: 'مدير عام', accountant: 'محاسب', manager: 'مدير فرع', cashier: 'كاشير / مبيعات' };
      const enRoles = { owner: 'Workspace Owner', admin: 'Administrator', accountant: 'Accountant', manager: 'Branch Manager', cashier: 'Cashier & Sales' };
      roleEl.textContent = lang === 'en' ? (enRoles[r] || r) : (arRoles[r] || r);
    }
  }

  function formatDisplayDate(iso, lang) {
    if (!iso) return '';
    try {
      const d = new Date(iso + 'T12:00:00');
      return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'ar-EG', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
      }).format(d);
    } catch (e) { return iso; }
  }

  function injectAccordionStyles() {
    if (document.getElementById('kxAccordionCss')) return;
    const st = document.createElement('style');
    st.id = 'kxAccordionCss';
    st.textContent =
      '.sb-acc-group { margin: 4px 8px; border-radius: 10px; overflow: hidden; }' +
      '.sb-acc-head {' +
        'width: 100%; display: flex; align-items: center; justify-content: space-between;' +
        'padding: 10px 12px; border: none; border-radius: 10px;' +
        'background: rgba(255,255,255,0.04); color: inherit;' +
        'font-family: inherit; font-weight: 800; font-size: 0.85rem; cursor: pointer;' +
        'transition: background 0.18s ease;' +
      '}' +
      '.sb-acc-head:hover { background: rgba(255,255,255,0.09); }' +
      '.sb-acc-head .acc-left { display: flex; align-items: center; gap: 9px; }' +
      '.sb-acc-head .acc-chev { font-size: 0.72rem; opacity: 0.75; transition: transform 0.22s ease; }' +
      '.sb-acc-group.open .sb-acc-head { background: rgba(37, 99, 235, 0.22); color: #ffffff; }' +
      '.sb-acc-group.open .acc-chev { transform: rotate(180deg); }' +
      '.sb-acc-body { display: none; padding: 4px 0 4px 0; }' +
      '.sb-acc-group.open .sb-acc-body { display: block; }' +
      '.sb-acc-body .sb-item { padding-inline-start: 28px !important; font-size: 0.82rem !important; }';
    document.head.appendChild(st);
  }
