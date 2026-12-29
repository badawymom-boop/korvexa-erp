/* ============================================================================
   Korvexa Cloud ERP v18.4 — Enterprise Treasury, Banks, Analytics, Vouchers, Checks & Assets
   Full Replacement (Clean Standardized Formatting):
   - Interactive Analytics Button (📊) in Treasuries, Vouchers, Checks, Expenses & Assets
   - Daftra-style "Treasuries & Bank Accounts" with separate Add Bank / Add Cash buttons
   - Smart Row Action Dropdown (•••) with Statement View, Edit, Default Toggle, Transfer & Safe Delete
   - Standard Collapsible Filter Bar (UI.filterBar) & Numeric-Only Pagination (UI.pagination)
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const PAGES = KX.pages;
  const UI = KX.UI;

  /* ============================================================
     HELPER: Detailed Statement View for a Treasury / Bank Account
     ============================================================ */
  async function openTreasuryStatement(tr) {
    const s = await KX.DB.getSettings();
    const journals = await KX.DB.all('journals');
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
      title: (tr.kind === 'bank' ? '🏦 كشف حركة حساب بنكي: ' : '💵 كشف حركة خزينة: ') + tr.name,
      wide: true,
      body:
        '<div class="kpi-row" style="margin-bottom:14px;">' +
          UI.stat('إجمالي الوارد (+)', KX.money(totIn), 'c-green') +
          UI.stat('إجمالي الصادر (-)', KX.money(totOut), 'c-red') +
          UI.stat('الرصيد الفعلي الحالي', KX.money(tr.balance), 'c-cyan', 'حساب: ' + tr.accountCode) +
        '</div>' +
        '<div style="max-height:420px;overflow-y:auto;">' + tableHtml + '</div>',
      footer: true
    });

    const printBtn = UI.el('<button type="button" class="btn btn-primary">🖨️ طباعة كشف الحساب</button>');
    const closeBtn = UI.el('<button type="button" class="btn btn-outline">إغلاق</button>');
    printBtn.onclick = function () {
      UI.printDoc('كشف حركة: ' + tr.name + ' (' + tr.accountCode + ')', tableHtml, { settings: s });
    };
    closeBtn.onclick = m.close;
    m.foot.appendChild(printBtn);
    m.foot.appendChild(closeBtn);
  }

  /* ============================================================
     PAGE: Treasuries & Bank Accounts (Daftra-Style Grid + 📊 + •••)
     ============================================================ */
  PAGES.treasuries = async function (root) {
    let trs = await KX.DB.all('treasuries');

    const actionsHtml =
      '<div class="flex-row" style="gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="btn btn-green" id="trAddBank">➕ أضف حساب بنكي</button>' +
        '<button type="button" class="btn btn-primary" id="trAddCash">➕ أضف خزينة / محفظة</button>' +
        UI.analyticsBtnHtml('trAnalyticsBtn') +
      '</div>';

    root.appendChild(UI.pageHeader('خزائن وحسابات بنكية', '🏦', 'إدارة الصناديق النقدية والحسابات البنكية والمحافظ الإلكترونية وأرصدتها لحظياً', actionsHtml));

    const cashList = trs.filter(function (t) { return t.kind !== 'bank'; });
    const bankList = trs.filter(function (t) { return t.kind === 'bank'; });
    const totAll = KX.sum(trs.map(function (t) { return t.balance; }));
    const totCash = KX.sum(cashList.map(function (t) { return t.balance; }));
    const totBank = KX.sum(bankList.map(function (t) { return t.balance; }));

    root.appendChild(UI.el(
      '<div class="kpi-row">' +
        UI.stat('إجمالي السيولة المتاحة', KX.money(totAll), 'c-cyan', trs.length + ' حساب وخزينة') +
        UI.stat('أرصدة الخزائن النقدية والمحافظ', KX.money(totCash), 'c-green', cashList.length + ' خزينة') +
        UI.stat('أرصدة الحسابات البنكية', KX.money(totBank), 'c-blue', bankList.length + ' حساب بنكي') +
      '</div>'
    ));

    // Bind BI Analytics Dashboard Button (📊)
    document.getElementById('trAnalyticsBtn').onclick = async function () {
      const journals = await KX.DB.all('journals');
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
          const byTrCur = {}, byTrPrev = {};
          const bySource = {};

          const srcLabels = {
            sale: 'مبيعات / فواتير',
            pos: 'نقاط البيع POS',
            receipt: 'سندات قبض',
            payment: 'سندات صرف',
            expense: 'مصروفات',
            purchase: 'مشتريات',
            transfer: 'تحويلات خزينة',
            opening: 'أرصدة افتتاحية',
            check: 'تحصيل/صرف شيكات'
          };

          journals.forEach(function (j) {
            (j.lines || []).forEach(function (ln) {
              const tr = accToTr[ln.code];
              if (!tr) return;
              const d = Number(ln.debit || 0);
              const c = Number(ln.credit || 0);

              if (j.source === 'opening' || j.date < curStart) {
                openBal += (d - c);
              }

              if (j.date >= curStart) {
                curIn += d;
                curOut += c;
                const dayKey = j.date.slice(5);
                if (!byDay[dayKey]) byDay[dayKey] = { inVal: 0, outVal: 0 };
                byDay[dayKey].inVal += d;
                byDay[dayKey].outVal += c;

                byTrCur[tr.name] = (byTrCur[tr.name] || 0) + (d - c);
                const sName = srcLabels[j.source] || j.source || 'قيود أخرى';
                bySource[sName] = (bySource[sName] || 0) + (d + c);
              } else if (j.date >= prevStart && j.date < curStart) {
                prevIn += d;
                prevOut += c;
                byTrPrev[tr.name] = (byTrPrev[tr.name] || 0) + (d - c);
              }
            });
          });

          const dayKeys = Object.keys(byDay).sort().slice(-12);
          const topTrs = trs.slice(0, 8).map(function (t) {
            return {
              label: t.name,
              val: Number(t.balance || 0),
              prev: Number(t.balance || 0) - (byTrCur[t.name] || 0)
            };
          });

          const srcItems = Object.keys(bySource).map(function (k) {
            return { label: k, val: bySource[k] };
          }).sort(function (a, b) { return b.val - a.val; }).slice(0, 7);

          return {
            kpis: [
              { label: 'الرصيد الفعلي الحالي', val: totAll, prev: openBal, color: 'c-cyan' },
              { label: 'الرصيد الافتتاحي / أول الفترة', val: openBal, prev: openBal - (prevIn - prevOut), color: 'c-blue' },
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
            breakdownItems: topTrs,
            sourceTitle: 'المقبوضات والمدفوعات حسب المصدر',
            sourceItems: srcItems.length ? srcItems : [{ label: 'لا توجد حركات', val: 0 }],
            donutTitle: 'توزيع السيولة (خزائن نقدية مقابل بنوك)',
            donutItems: [
              { label: 'الخزائن النقدية والمحافظ', value: Math.max(0, totCash), color: '#10b981' },
              { label: 'الحسابات البنكية', value: Math.max(0, totBank), color: '#2563eb' }
            ]
          };
        }
      });
    };

    let curPage = 1;
    const pageSize = 20;
    let filterState = { q: '', kind: '', status: '', sort: 'code_asc' };

    const fb = UI.filterBar({
      searchPlaceholder: 'بحث باسم الخزينة أو البنك أو رقم الحساب أو الكود…',
      expanded: false,
      sortOptions: [
        { value: 'code_asc', label: 'الترتيب بالكود' },
        { value: 'bal_desc', label: 'الأعلى رصيداً' },
        { value: 'bal_asc', label: 'الأقل رصيداً' },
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
          name: 'status', label: 'الحالة', type: 'select',
          options: [
            { value: '', label: 'جميع الحالات' },
            { value: 'active', label: 'نشط' },
            { value: 'inactive', label: 'معطّل' }
          ]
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
      await UI.formModal({
        title: isBank ? '🏦 إضافة حساب بنكي جديد' : '💵 إضافة خزينة / محفظة إلكترونية',
        fields: [
          { name: 'name', label: isBank ? 'اسم الحساب البنكي (مثال: البنك الأهلي المصري — جاري)' : 'اسم الخزينة / المحفظة (مثال: الخزينة الرئيسية / فودافون كاش)', type: 'text', required: true },
          { name: 'kind', label: 'النوع', type: 'select', value: defaultKind, options: [{ value: 'cash', label: 'خزينة نقدية / محفظة إلكترونية' }, { value: 'bank', label: 'حساب بنكي' }] },
          { name: 'bank', label: isBank ? 'اسم البنك وفرعه' : 'الفرع / الموظف المسؤول', type: 'text' },
          { name: 'iban', label: isBank ? 'رقم الحساب البنكي / IBAN' : 'رقم المحفظة / المرجع', type: 'text' },
          { name: 'openBal', label: 'الرصيد الافتتاحي', type: 'number', value: 0, min: 0, step: 0.01 },
          { name: 'isDefault', label: 'تعيين كخزينة افتراضية للمبيعات النقدية', type: 'checkbox', value: false }
        ],
        submitLabel: 'حفظ الحساب',
        onSubmit: async function (v) {
          const parentCode = v.kind === 'bank' ? '1102' : '1101';
          const accCode = await KX.Acc.ensureSubAccount(parentCode, v.name);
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
            await KX.Acc.post({
              date: KX.today(), ref: 'OPEN-' + rec.code, memo: 'رصيد افتتاحي — ' + v.name, source: 'opening',
              lines: [{ code: accCode, debit: v.openBal, credit: 0 }, { code: '3101', debit: 0, credit: v.openBal }]
            });
            rec.balance = v.openBal;
            await KX.DB.put('treasuries', rec);
          }
          UI.toast('تم إنشاء ' + (v.kind === 'bank' ? 'الحساب البنكي' : 'الخزينة') + ' بنجاح', 'success');
          KX.App.navigate('treasuries');
        }
      });
    }

    async function openEditModal(r) {
      await UI.formModal({
        title: '✏️ تعديل بيانات: ' + r.name,
        fields: [
          { name: 'name', label: 'الاسم', type: 'text', value: r.name, required: true },
          { name: 'bank', label: 'اسم البنك / الفرع', type: 'text', value: r.bank || '' },
          { name: 'iban', label: 'رقم الحساب / IBAN / المحفظة', type: 'text', value: r.iban || '' },
          { name: 'active', label: 'الحساب نشط ومتاح للعمليات', type: 'checkbox', value: r.active !== false }
        ],
        submitLabel: 'حفظ التعديلات',
        onSubmit: async function (v) {
          r.name = v.name;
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
        if (filterState.status === 'active' && r.active === false) return false;
        if (filterState.status === 'inactive' && r.active !== false) return false;
        if (filterState.q) {
          const hay = [r.code, r.name, r.bank, r.iban, r.accountCode].join(' ').toLowerCase();
          if (hay.indexOf(filterState.q) === -1) return false;
        }
        return true;
      });

      if (filterState.sort === 'bal_desc') filtered.sort(function (a, b) { return b.balance - a.balance; });
      else if (filterState.sort === 'bal_asc') filtered.sort(function (a, b) { return a.balance - b.balance; });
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
          { label: 'الحساب المحاسبي', key: 'accountCode', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          {
            label: 'الحالة',
            fmt: function (r) {
              return r.active !== false ? UI.badge('نشط', 'green') : UI.badge('معطّل', 'gray');
            }
          },
          {
            label: 'الرصيد الفعلي',
            fmt: function (r) {
              const color = r.balance < 0 ? 'var(--red)' : 'var(--text)';
              return '<b style="color:' + color + ';font-size:.95rem;">' + KX.money(r.balance) + '</b>';
            },
            cls: 'num'
          },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              return [
                { icon: '👁️', label: 'عرض كشف الحركة', onClick: function () { openTreasuryStatement(r); } },
                { icon: '✏️', label: 'تعديل البيانات', onClick: function () { openEditModal(r); } },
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
                  icon: r.active !== false ? '⛔' : '✅',
                  label: r.active !== false ? 'تعطيل الحساب' : 'تفعيل الحساب',
                  onClick: async function () {
                    r.active = (r.active === false);
                    await KX.DB.put('treasuries', r);
                    UI.toast(r.active ? 'تم تفعيل الحساب' : 'تم تعطيل الحساب', 'info');
                    trs = await KX.DB.all('treasuries');
                    render();
                  }
                },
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
     Vouchers (Receipt / Payment) with Analytics 📊 + Filter Bar + •••
     ============================================================ */
  async function voucherPage(root, kind) {
    const isRec = kind === 'receipt';
    const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    const accounts = await KX.DB.all('accounts');
    const vouchers = (await KX.DB.byIndex('vouchers', 'kind', kind)).sort(function (a, b) {
      return (b.date + b.createdAt).localeCompare(a.date + a.createdAt);
    });

    root.appendChild(UI.pageHeader(
      isRec ? 'سندات القبض' : 'سندات الصرف',
      isRec ? '📥' : '📤',
      isRec ? 'تحصيل نقدية أو شيكات من العملاء وأطراف أخرى' : 'صرف نقدية للعملاء والموردين والمصروفات',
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
              { label: 'متوسط قيمة السند', val: vouchers.length ? curSum / Math.max(1, vouchers.filter(function (x) { return x.date >= curStart; }).length) : 0, prev: 0, color: 'c-cyan' }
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
          { label: 'الحساب المقابل', key: 'accCode', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'المبلغ', key: 'amount', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
          { label: 'البيان', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, v === 'معتمد' ? 'green' : 'red'); } },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              return [
                { icon: '👁️', label: 'عرض وطباعة السند', onClick: function () { KX.App.navigate('voucher_detail', r.id); } }
              ];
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
     NEW PAGE: Checks Lifecycle (Receivable & Payable Checks)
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
            breakdownItems: [
              { label: 'تحت التحصيل', val: pendingIn + pendingOut },
              { label: 'محصّل / مسدد', val: clearedTot }
            ],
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
            id: KX.uid('chk'),
            kind: v.kind,
            checkNo: v.checkNo,
            partnerId: v.partnerId || null,
            partnerName: partner ? partner.name : '',
            bankName: v.bankName,
            treasuryId: v.treasuryId,
            dueDate: v.dueDate,
            amount: v.amount,
            status: 'pending',
            createdAt: KX.now()
          });
          UI.toast('تم تسجيل الشيك تحت التحصيل', 'success');
          KX.App.navigate('checks');
        }
      });
    };
  };

  /* ============================================================
     Expenses with Analytics 📊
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
          const prevStart = new Date(now - days * 2 * 86400000).toISOString().slice(0, 10);
          let curSum = 0, prevSum = 0;
          const byCat = {}, byDay = {};

          rows.forEach(function (r) {
            if (r.date >= curStart) {
              curSum += Number(r.amount || 0);
              byCat[r.accName || 'مصروفات عامة'] = (byCat[r.accName || 'مصروفات عامة'] || 0) + Number(r.amount || 0);
              const dk = r.date.slice(5);
              byDay[dk] = (byDay[dk] || 0) + Number(r.amount || 0);
            } else if (r.date >= prevStart) {
              prevSum += Number(r.amount || 0);
            }
          });

          const dKeys = Object.keys(byDay).sort().slice(-10);
          return {
            kpis: [
              { label: 'إجمالي المصروفات بالفترة', val: curSum, prev: prevSum, color: 'c-red' },
              { label: 'إجمالي المصروفات التراكمي', val: KX.sum(rows.map(function (x) { return x.amount; })), prev: 0, color: 'c-amber' }
            ],
            trendTitle: 'المصروفات اليومية',
            trendLabels: dKeys.length ? dKeys : [KX.today().slice(5)],
            trendSeries: [{ label: 'المصروف', color: '#ef4444', data: dKeys.length ? dKeys.map(function (k) { return byDay[k]; }) : [curSum] }],
            breakdownTitle: 'المصروفات حسب البند المحاسبي',
            breakdownItems: Object.keys(byCat).map(function (k) { return { label: k, val: byCat[k] }; }),
            sourceTitle: 'أعلى بنود الصرف',
            sourceItems: Object.keys(byCat).map(function (k) { return { label: k, val: byCat[k] }; }).slice(0, 6),
            donutTitle: 'توزيع المصروفات',
            donutItems: Object.keys(byCat).map(function (k, idx) { return { label: k, value: byCat[k], color: UI.chart.PALETTE[idx % UI.chart.PALETTE.length] }; })
          };
        }
      });
    };

    root.appendChild(UI.el('<div class="kpi-row">' + UI.stat('إجمالي المصروفات', KX.money(KX.sum(rows.map(function (r) { return r.amount; }))), 'c-red', rows.length + ' عملية') + '</div>'));

    let curPage = 1;
    const pageSize = 20;
    let fState = { q: '', accCode: '', treasuryId: '' };

    const fb = UI.filterBar({
      searchPlaceholder: 'بحث بالبيان أو المستفيد أو رقم المصروف…',
      expanded: false,
      filters: [
        { name: 'accCode', label: 'بند المصروف', type: 'select', options: [{ value: '', label: 'الكل' }].concat(accounts.map(function (a) { return { value: a.code, label: a.name }; })) },
        { name: 'treasuryId', label: 'الخزينة / البنك', type: 'select', options: [{ value: '', label: 'الكل' }].concat(trs.map(function (t) { return { value: t.id, label: t.name }; })) }
      ],
      onFilter: function (st) { fState = st; curPage = 1; render(); },
      onReset: function (st) { fState = st; curPage = 1; render(); }
    });
    root.appendChild(fb.el);

    const card = UI.el('<div class="card"><div id="exTable"></div><div id="exPager"></div></div>');
    root.appendChild(card);

    function render() {
      const filtered = rows.filter(function (r) {
        if (fState.accCode && r.accCode !== fState.accCode) return false;
        if (fState.treasuryId && r.treasuryId !== fState.treasuryId) return false;
        if (fState.q) {
          const hay = [r.no, r.accName, r.beneficiary, r.note, r.treasuryName].join(' ').toLowerCase();
          if (hay.indexOf(fState.q) === -1) return false;
        }
        return true;
      });

      const slice = filtered.slice((curPage - 1) * pageSize, curPage * pageSize);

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
        rows: slice,
        emptyMsg: 'لا توجد مصروفات مسجلة',
        onRow: function (r) { KX.App.navigate('expense_detail', r.id); }
      });

      const pagerHost = document.getElementById('exPager');
      pagerHost.innerHTML = '';
      pagerHost.appendChild(UI.pagination({
        total: filtered.length,
        pageSize: pageSize,
        page: curPage,
        onPage: function (p) { curPage = p; render(); }
      }));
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
     Treasury Transfers (Cash <-> Bank)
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
     Fixed Assets + Depreciation + Analytics 📊
     ============================================================ */
  PAGES.assets = async function (root) {
    const s = await KX.DB.getSettings();
    const rows = (await KX.DB.all('assets')).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
    const trs = (await KX.
DB.all('treasuries')).filter(function (t) { return t.active !== false; });
root.appendChild(UI.pageHeader(
'الأصول الثابتة والإهلاك',
'🏗️',
'سجل الأصول مع الإهلاك الشهري بالقسط الثابت وترحيله محاسبياً',
'' +
'➕ إضافة أصل' +
UI.analyticsBtnHtml('asAnalyticsBtn') +
''
));
const totCost = KX.sum(rows.map(function (r) { return r.cost; }));
const totDep = KX.sum(rows.map(function (r) { return r.accDep; }));
const netBook = KX.round2(totCost - totDep);
document.getElementById('asAnalyticsBtn').onclick = function () {
UI.openAnalytics({
title: 'الأصول الثابتة والإهلاك',
getDataset: function () {
return {
kpis: [
{ label: 'إجمالي تكلفة الأصول', val: totCost, prev: 0, color: 'c-cyan' },
{ label: 'مجمع الإهلاك', val: totDep, prev: 0, color: 'c-amber' },
{ label: 'صافي القيمة الدفترية', val: netBook, prev: totCost, color: 'c-green' }
],
trendTitle: 'قيمة الأصول حسب الأصل',
trendLabels: rows.slice(0, 8).map(function (r) { return r.name; }),
trendSeries: [
{ label: 'التكلفة', color: '#2563eb', data: rows.slice(0, 8).map(function (r) { return r.cost; }) },
{ label: 'مجمع الإهلاك', color: '#f59e0b', data: rows.slice(0, 8).map(function (r) { return r.accDep; }) }
],
breakdownTitle: 'مقارنة التكلفة والقيمة الدفترية',
breakdownItems: rows.slice(0, 8).map(function (r) { return { label: r.name, val: KX.round2(r.cost - r.accDep), prev: r.cost }; }),
sourceTitle: 'الإهلاك الشهري لكل أصل',
sourceItems: rows.slice(0, 8).map(function (r) { return { label: r.name, val: r.monthlyDep }; }),
donutTitle: 'نسبة القيمة الدفترية إلى الإهلاك',
donutItems: [
{ label: 'صافي القيمة الدفترية', value: Math.max(0, netBook), color: '#10b981' },
{ label: 'مجمع الإهلاك', value: Math.max(0, totDep), color: '#f59e0b' }
]
};
}
});
};
root.appendChild(UI.el('' +
UI.stat('عدد الأصول', KX.num(rows.length)) +
UI.stat('تكلفة الشراء', KX.money(totCost), 'c-cyan') +
UI.stat('مجمع الإهلاك', KX.money(totDep), 'c-amber') +
UI.stat('القيمة الدفترية', KX.money(netBook), 'c-green') +
''));
const card = UI.el('⚙️ ترحيل إهلاك الشهر الحالي');
root.appendChild(card);
function render() {
document.getElementById('asTable').innerHTML = UI.table({
columns: [
{ label: 'الكود', key: 'code', fmt: function (v) { return '' + KX.esc(v) + ''; } },
{ label: 'الأصل', key: 'name', fmt: function (v, r) { return '' + KX.esc(v) + '' + KX.dateAr(r.date) + ''; } },
{ label: 'التكلفة', key: 'cost', fmt: function (v) { return KX.money(v); }, cls: 'num' },
{ label: 'العمر (شهر)', key: 'lifeMonths', fmt: function (v) { return KX.num(v); }, cls: 'num' },
{ label: 'الإهلاك الشهري', key: 'monthlyDep', fmt: function (v) { return KX.money(v); }, cls: 'num' },
{ label: 'مجمع الإهلاك', key: 'accDep', fmt: function (v) { return KX.money(v); }, cls: 'num' },
{ label: 'القيمة الدفترية', fmt: function (v, r) { return '' + KX.money(KX.round2(r.cost - r.accDep)) + ''; }, cls: 'num' },
{ label: 'الحالة', fmt: function (v, r) { return r.accDep >= r.cost ? UI.badge('مستهلِك بالكامل', 'gray') : UI.badge('قيد الاستخدام', 'green'); } }
],
rows: rows,
emptyMsg: 'لا توجد أصول مسجلة'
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
};};
})();
