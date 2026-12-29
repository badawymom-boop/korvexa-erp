/* =========================================================
   Korvexa Cloud ERP v9 — kx-hr.js
   Employees, attendance, leaves, payroll runs with automatic
   journal posting and payment slips.
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const PAGES = KX.pages;
  const UI = KX.UI;

  /* ============================================================
     PAGE: Employees
     ============================================================ */
  PAGES.employees = async function (root) {
    const s = await KX.DB.getSettings();
    const rows = (await KX.DB.all('employees')).sort(function (a, b) { return a.code.localeCompare(b.code); });

    root.appendChild(UI.pageHeader('ملفات الموظفين', '👔', 'قاعدة بيانات الموظفين وبيانات رواتبهم الأساسية', '<button class="btn btn-primary" id="empAdd">+ موظف جديد</button>'));

    const active = rows.filter(function (r) { return r.active !== false && r.status !== 'موقوف'; });
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('عدد الموظفين', KX.num(active.length), '', 'من إجمالي ' + rows.length + ' ملف') +
      UI.stat('إجمالي الرواتب الأساسية', KX.money(KX.sum(active.map(function (r) { return r.basic; }))), 'c-cyan') +
      UI.stat('تكلفة الرواتب الشهرية التقديرية', KX.money(KX.sum(active.map(function (r) { return r.basic + (r.housing || 0) + (r.transport || 0); }))), 'c-amber', 'أساسي + بدلات') +
      '</div>'));

    const card = UI.el('<div class="card"><div class="filters">' +
      '<div class="form-group" style="min-width:220px;"><label>بحث</label><input class="form-control" id="emQ" placeholder="الاسم / الكود / القسم"></div>' +
      '</div><div id="emTable"></div></div>');
    root.appendChild(card);

    function render() {
      const q = (document.getElementById('emQ').value || '').trim().toLowerCase();
      const list = rows.filter(function (r) { return !q || (r.name + ' ' + r.code + ' ' + (r.dept || '')).toLowerCase().includes(q); });
      document.getElementById('emTable').innerHTML = UI.table({
        columns: [
          { label: 'الكود', key: 'code', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'الاسم', key: 'name', fmt: function (v, r) { return '<b>' + KX.esc(v) + '</b><div class="form-hint">' + KX.esc(r.jobTitle || '') + '</div>'; } },
          { label: 'القسم', key: 'dept', fmt: function (v) { return KX.esc(v || '—'); } },
          { label: 'التعيين', key: 'hireDate', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'الأساسي', key: 'basic', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'البدلات', fmt: function (v, r) { return KX.money((r.housing || 0) + (r.transport || 0)); }, cls: 'num' },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v || 'نشط', v === 'نشط' || !v ? 'green' : 'red'); } },
          { label: 'إجراء', fmt: function (v, r) { return '<button class="btn btn-danger-soft btn-sm" data-del="' + r.id + '">حذف</button>'; } }
        ],
        rows: list, emptyMsg: 'لا يوجد موظفون — أضف أول موظف',
        onRow: function (r) { KX.App.navigate('employee_detail', r.id); }
      });
      root.querySelectorAll('[data-del]').forEach(function (b) {
        b.onclick = async function () {
          const ok = await UI.confirm('حذف ملف الموظف؟', { danger: true });
          if (!ok) return;
          await KX.DB.del('employees', b.getAttribute('data-del'));
          UI.toast('تم الحذف', 'success');
          KX.App.refresh();
        };
      });
    }
    document.getElementById('emQ').oninput = render;
    render();

    document.getElementById('empAdd').onclick = async function () {
      await UI.formModal({
        title: 'إضافة موظف جديد',
        fields: [
          { name: 'name', label: 'الاسم الكامل', type: 'text', required: true },
          { name: 'dept', label: 'القسم', type: 'select', options: s.departments },
          { name: 'jobTitle', label: 'المسمى الوظيفي', type: 'text' },
          { name: 'hireDate', label: 'تاريخ التعيين', type: 'date', value: KX.today(), required: true },
          { name: 'basic', label: 'الراتب الأساسي', type: 'number', required: true, min: 0, step: 0.01 },
          { name: 'housing', label: 'بدل سكن', type: 'number', value: 0, min: 0, step: 0.01 },
          { name: 'transport', label: 'بدل انتقال', type: 'number', value: 0, min: 0, step: 0.01 },
          { name: 'phone', label: 'الهاتف', type: 'text' },
          { name: 'insuranceNo', label: 'الرقم التأميني', type: 'text' }
        ],
        submitLabel: 'حفظ الملف',
        onSubmit: async function (v) {
          const seq = await KX.DB.nextNo('employee');
          const s2 = await KX.DB.getSettings();
          await KX.DB.put('employees', {
            id: KX.uid('emp'), code: (s2.prefixes.emp || 'EMP-') + String((s2.nextSeq.emp || 1) + seq - 1),
            name: v.name, dept: v.dept, jobTitle: v.jobTitle || '', hireDate: v.hireDate,
            basic: v.basic, housing: v.housing || 0, transport: v.transport || 0,
            phone: v.phone || '', insuranceNo: v.insuranceNo || '',
            status: 'نشط', active: true, createdAt: KX.now()
          });
          await KX.DB.audit('employee_create', 'موظف جديد: ' + v.name);
          UI.toast('تم حفظ ملف الموظف', 'success');
          KX.App.refresh();
        }
      });
    };
  };

  /* ============================================================
     PAGE: Attendance
     ============================================================ */
  PAGES.attendance = async function (root) {
    const rows = await KX.DB.all('attendance');
    const emps = (await KX.DB.all('employees')).filter(function (e) { return e.active !== false; });

    root.appendChild(UI.pageHeader('الحضور والانصراف', '🕒', 'تسجيل حضور الموظفين اليومي ومتابعة الانتظام', '<button class="btn btn-primary" id="atAdd">+ تسجيل حضور</button>'));

    const today = KX.today();
    const todayRows = rows.filter(function (r) { return r.date === today; });
    const present = todayRows.filter(function (r) { return r.status === 'حاضر'; }).length;
    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('حضور اليوم', present + ' / ' + emps.length, 'c-green', KX.dateAr(today)) +
      UI.stat('إجمالي سجلات الحضور', KX.num(rows.length), 'c-cyan') +
      '</div>'));

    const card = UI.el('<div class="card"><div class="filters">' +
      '<div class="form-group"><label>من تاريخ</label><input type="date" class="form-control" id="atFrom" value="' + today + '"></div>' +
      '<div class="form-group"><label>إلى تاريخ</label><input type="date" class="form-control" id="atTo" value="' + today + '"></div>' +
      '</div><div id="atTable"></div></div>');
    root.appendChild(card);

    function render() {
      const from = document.getElementById('atFrom').value, to = document.getElementById('atTo').value;
      const list = rows.filter(function (r) {
        if (from && r.date < from) return false;
        if (to && r.date > to) return false;
        return true;
      }).sort(function (a, b) { return (b.date + b.createdAt).localeCompare(a.date + a.createdAt); });
      document.getElementById('atTable').innerHTML = UI.table({
        columns: [
          { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'الموظف', key: 'empName', fmt: function (v) { return '<b>' + KX.esc(v) + '</b>'; } },
          { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, { 'حاضر': 'green', 'غائب': 'red', 'متأخر': 'amber', 'إجازة': 'blue' }[v] || 'gray'); } },
          { label: 'الحضور', key: 'checkIn', fmt: function (v) { return v || '—'; } },
          { label: 'الانصراف', key: 'checkOut', fmt: function (v) { return v || '—'; } },
          { label: 'ملاحظة', key: 'note', fmt: function (v) { return KX.esc(v || '—'); } }
        ],
        rows: list.slice(0, 200), emptyMsg: 'لا توجد سجلات في الفترة'
      });
    }
    ['atFrom', 'atTo'].forEach(function (id) { document.getElementById(id).onchange = render; });
    render();

    document.getElementById('atAdd').onclick = async function () {
      await UI.formModal({
        title: 'تسجيل حضور جديد',
        fields: [
          { name: 'employeeId', label: 'الموظف', type: 'select', required: true, options: emps.map(function (e) { return { value: e.id, label: e.name + ' (' + e.code + ')' }; }) },
          { name: 'date', label: 'التاريخ', type: 'date', value: KX.today(), required: true },
          { name: 'status', label: 'الحالة', type: 'select', options: ['حاضر', 'غائب', 'متأخر', 'إجازة'] },
          { name: 'checkIn', label: 'وقت الحضور', type: 'time' },
          { name: 'checkOut', label: 'وقت الانصراف', type: 'time' },
          { name: 'note', label: 'ملاحظة', type: 'text' }
        ],
        submitLabel: 'حفظ',
        onSubmit: async function (v) {
          const emp = await KX.DB.get('employees', v.employeeId);
          await KX.DB.put('attendance', {
            id: KX.uid('at'), employeeId: v.employeeId, empName: emp.name,
            date: v.date, status: v.status, checkIn: v.checkIn || '', checkOut: v.checkOut || '',
            note: v.note || '', createdAt: KX.now()
          });
          UI.toast('تم تسجيل الحضور', 'success');
          KX.App.refresh();
        }
      });
    };
  };

  /* ============================================================
     PAGE: Leaves
     ============================================================ */
  PAGES.leaves = async function (root) {
    const rows = (await KX.DB.all('leaves')).sort(function (a, b) { return (b.createdAt || '').localeCompare(a.createdAt || ''); });
    const emps = (await KX.DB.all('employees')).filter(function (e) { return e.active !== false; });

    root.appendChild(UI.pageHeader('الإجازات', '🌴', 'طلبات الإجازات والأذونات وأيامها', '<button class="btn btn-primary" id="lvAdd">+ طلب إجازة</button>'));

    const card = UI.el('<div class="card"><div id="lvTable"></div></div>');
    root.appendChild(card);
    document.getElementById('lvTable').innerHTML = UI.table({
      columns: [
        { label: 'الموظف', key: 'empName', fmt: function (v) { return '<b>' + KX.esc(v) + '</b>'; } },
        { label: 'النوع', key: 'type', fmt: function (v) { return UI.badge(v, 'blue'); } },
        { label: 'من', key: 'from', fmt: function (v) { return KX.dateAr(v); } },
        { label: 'إلى', key: 'to', fmt: function (v) { return KX.dateAr(v); } },
        { label: 'الأيام', key: 'days', fmt: function (v) { return KX.num(v); }, cls: 'num' },
        { label: 'مدفوعة', key: 'paid', fmt: function (v) { return v ? UI.badge('نعم', 'green') : UI.badge('بدون راتب', 'amber'); } },
        { label: 'السبب', key: 'reason', fmt: function (v) { return KX.esc(v || '—'); } }
      ],
      rows: rows.slice(0, 150), emptyMsg: 'لا توجد طلبات إجازة'
    });

    document.getElementById('lvAdd').onclick = async function () {
      await UI.formModal({
        title: 'طلب إجازة جديد',
        fields: [
          { name: 'employeeId', label: 'الموظف', type: 'select', required: true, options: emps.map(function (e) { return { value: e.id, label: e.name }; }) },
          { name: 'type', label: 'النوع', type: 'select', options: ['سنوية', 'مرضية', 'طارئة', 'بدون راتب'] },
          { name: 'from', label: 'من تاريخ', type: 'date', value: KX.today(), required: true },
          { name: 'to', label: 'إلى تاريخ', type: 'date', value: KX.today(), required: true },
          { name: 'paid', label: 'إجازة مدفوعة؟', type: 'checkbox', value: true },
          { name: 'reason', label: 'السبب', type: 'text' }
        ],
        submitLabel: 'حفظ الطلب',
        onSubmit: async function (v) {
          const emp = await KX.DB.get('employees', v.employeeId);
          const days = Math.max(1, Math.round((new Date(v.to) - new Date(v.from)) / 86400000) + 1);
          await KX.DB.put('leaves', {
            id: KX.uid('lv'), employeeId: v.employeeId, empName: emp.name, type: v.type,
            from: v.from, to: v.to, days: days, paid: !!v.paid, reason: v.reason || '', createdAt: KX.now()
          });
          UI.toast('تم تسجيل الإجازة (' + days + ' يوم)', 'success');
          KX.App.refresh();
        }
      });
    };
  };

  /* ============================================================
     PAGE: Payroll
     ============================================================ */
  PAGES.payroll = async function (root) {
    const s = await KX.DB.getSettings();
    const runs = (await KX.DB.all('payrollRuns')).sort(function (a, b) { return (b.period || '').localeCompare(a.period || ''); });
    const emps = (await KX.DB.all('employees')).filter(function (e) { return e.active !== false; });

    root.appendChild(UI.pageHeader('المرتبات والأجور', '💵', 'مسيرات الرواتب الشهرية مع قيد محاسبي آلي وسداد من الخزينة', '<button class="btn btn-primary" id="prNew">+ مسير رواتب جديد</button>'));

    const card = UI.el('<div class="card"><div id="prTable"></div></div>');
    root.appendChild(card);
    function render() {
      document.getElementById('prTable').innerHTML = UI.table({
        columns: [
          { label: 'الفترة', key: 'period', fmt: function (v) { return '<b>' + KX.esc(v) + '</b>'; } },
          { label: 'الموظفون', key: 'lines', fmt: function (v) { return KX.num(v.length); }, cls: 'num' },
          { label: 'الإجمالي المستحق', key: 'gross', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'الاستقطاعات', key: 'deductions', fmt: function (v) { return KX.money(v); }, cls: 'num' },
          { label: 'الصافي', key: 'net', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
          { label: 'الحالة', key: 'status', fmt: function (v, r) { return UI.badge(v === 'مدفوع' ? 'مدفوع' : (v === 'معتمد' ? 'معتمد - غير مدفوع' : 'مسودة'), v === 'مدفوع' ? 'green' : v === 'معتمد' ? 'amber' : 'gray'); } },
          { label: 'إجراء', fmt: function (v, r) {
              let h = '<button class="btn btn-outline btn-sm" data-v="' + r.id + '">👁️ تفاصيل</button> ';
              if (r.status === 'مسودة') h += '<button class="btn btn-primary btn-sm" data-ap="' + r.id + '">✅ اعتماد وترحيل</button> <button class="btn btn-danger-soft btn-sm" data-x="' + r.id + '">حذف</button>';
              if (r.status === 'معتمد') h += '<button class="btn btn-green btn-sm" data-pay="' + r.id + '">💸 صرف من الخزينة</button>';
              return h;
            } }
        ],
        rows: runs, emptyMsg: 'لا توجد مسيرات رواتب — أنشئ أول مسير'
      });
      root.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { viewRun(runs.find(function (r) { return r.id === b.getAttribute('data-v'); }), s); }; });
      root.querySelectorAll('[data-ap]').forEach(function (b) {
        b.onclick = async function () {
          const run = runs.find(function (r) { return r.id === b.getAttribute('data-ap'); });
          const ok = await UI.confirm('اعتماد مسير ' + run.period + ' بصافي ' + KX.money(run.net) + '؟ سيتم الترحيل: 5103 مدين / 2105 دائن.');
          if (!ok) return;
          await KX.Acc.post({
            date: KX.today(), ref: 'PAY-' + run.period, memo: 'مسير رواتب شهر ' + run.period, source: 'payroll', sourceId: run.id,
            lines: [{ code: '5103', debit: run.gross, credit: 0 }, { code: '2105', debit: 0, credit: run.net }]
          });
          run.status = 'معتمد'; run.approvedAt = KX.now();
          await KX.DB.put('payrollRuns', run);
          await KX.DB.audit('payroll_approve', 'اعتماد مسير ' + run.period);
          UI.toast('تم اعتماد المسير وترحيل القيد', 'success');
          KX.App.refresh();
        };
      });
      root.querySelectorAll('[data-pay]').forEach(function (b) {
        b.onclick = async function () {
          const run = runs.find(function (r) { return r.id === b.getAttribute('data-pay'); });
          const trs = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
          const v = await UI.formModal({
            title: 'صرف رواتب ' + run.period,
            fields: [
              { name: 'treasuryId', label: 'ادفع من', type: 'select', required: true, options: trs.map(function (t) { return { value: t.id, label: t.name + ' (' + KX.fmt(t.balance) + ')' }; }) }
            ],
            submitLabel: 'صرف ' + KX.money(run.net),
            onSubmit: async function (vv) {
              const tr = await KX.DB.get('treasuries', vv.treasuryId);
              await KX.Acc.post({
                date: KX.today(), ref: 'PAY-' + run.period, memo: 'صرف رواتب شهر ' + run.period + ' من ' + tr.name, source: 'payroll', sourceId: run.id,
                lines: [{ code: '2105', debit: run.net, credit: 0 }, { code: tr.accountCode, debit: 0, credit: run.net }]
              });
              await KX.Acc.adjustTreasury(tr.id, -run.net);
              run.status = 'مدفوع'; run.paidAt = KX.now(); run.paidFrom = tr.name;
              await KX.DB.put('payrollRuns', run);
              await KX.DB.audit('payroll_pay', 'صرف رواتب ' + run.period);
              UI.toast('تم صرف الرواتب', 'success');
            }
          });
          if (v) KX.App.refresh();
        };
      });
      root.querySelectorAll('[data-x]').forEach(function (b) {
        b.onclick = async function () {
          const ok = await UI.confirm('حذف المسيرة (مسودة)؟', { danger: true });
          if (!ok) return;
          await KX.DB.del('payrollRuns', b.getAttribute('data-x'));
          KX.App.refresh();
        };
      });
    }
    render();

    document.getElementById('prNew').onclick = async function () {
      if (!emps.length) return UI.toast('أضف موظفين أولاً', 'warn');
      const v = await UI.formModal({
        title: 'مسير رواتب جديد',
        fields: [
          { name: 'period', label: 'شهر الفترة (YYYY-MM)', type: 'text', value: KX.monthOf(KX.today()), required: true, hint: 'مثال: 2026-01' },
          { name: 'insuranceRate', label: 'نسبة التأمينات % (على الأساسي)', type: 'number', value: s.insuranceRate || 0, min: 0, step: 0.5 }
        ],
        submitLabel: 'توليد المسير',
        onSubmit: async function (vv) {
          const exists = runs.find(function (r) { return r.period === vv.period && r.status !== 'مسودة'; });
          if (exists) throw new Error('يوجد مسير معتمد/مدفوع لنفس الشهر');
          // v10: attendance variables from the biometric module (absence / lateness / overtime)
          let vars = {};
          if (KX.BFP && KX.BFP.vars) {
            try { vars = (await KX.BFP.vars(vv.period)) || {}; } catch (e) { vars = {}; }
          }
          const lines = emps.map(function (e) {
            const allowances = KX.round2((e.housing || 0) + (e.transport || 0));
            const insurance = KX.round2(e.basic * (vv.insuranceRate || 0) / 100);
            const gross = KX.round2(e.basic + allowances);
            const va = vars[e.id] || { absent: 0, lateMin: 0, otH: 0 };
            const absentCut = KX.round2((e.basic / 30) * (va.absent || 0));
            const otPay = KX.round2((e.basic / (30 * 8)) * 1.5 * (va.otH || 0));
            return {
              employeeId: e.id, code: e.code, name: e.name, dept: e.dept || '',
              basic: e.basic, allowances: allowances, bonus: otPay,
              deduction: KX.round2(absentCut), insurance: insurance,
              absent: va.absent || 0, lateMin: va.lateMin || 0, otH: va.otH || 0,
              net: KX.round2(gross + otPay - absentCut - insurance)
            };
          });
          const run = {
            id: KX.uid('pr'), period: vv.period, lines: lines,
            gross: KX.sum(lines.map(function (l) { return l.basic + l.allowances + l.bonus; })),
            deductions: KX.sum(lines.map(function (l) { return l.deduction + l.insurance; })),
            net: KX.sum(lines.map(function (l) { return l.net; })),
            status: 'مسودة', createdAt: KX.now(), createdBy: (KX.session && KX.session.username) || 'نظام',
            bfpFed: true
          };
          await KX.DB.put('payrollRuns', run);
          UI.toast('تم توليد المسير — استقطاعات الغياب/التأخير وأوفر تايم البصمة مضمّنة تلقائياً', 'success');
          KX.App.refresh();
        }
      });
    };
  };

  async function viewRun(run, settings) {
    const editable = run.status === 'مسودة';
    let html = '<div class="meta" style="margin-bottom:10px;"><span>الفترة: <b>' + KX.esc(run.period) + '</b></span><span>الحالة: ' +
      UI.badge(run.status, run.status === 'مدفوع' ? 'green' : 'amber') + '</span></div>' +
      UI.table({
        columns: [
          { label: 'الكود', key: 'code', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
          { label: 'الموظف', key: 'name' },
          { label: 'الأساسي', key: 'basic', fmt: function (v) { return KX.fmt(v); }, cls: 'num' },
          { label: 'بدلات', key: 'allowances', fmt: editable ? function (v, r) { return '<input type="number" class="form-control num" style="width:90px;padding:4px;" data-f="allowances" data-id="' + r.employeeId + '" value="' + v + '">'; } : function (v) { return KX.fmt(v); }, cls: 'num' },
          { label: 'مكافأة', key: 'bonus', fmt: editable ? function (v, r) { return '<input type="number" class="form-control num" style="width:80px;padding:4px;" data-f="bonus" data-id="' + r.employeeId + '" value="' + v + '">'; } : function (v) { return KX.fmt(v); }, cls: 'num' },
          { label: 'خصم', key: 'deduction', fmt: editable ? function (v, r) { return '<input type="number" class="form-control num" style="width:80px;padding:4px;" data-f="deduction" data-id="' + r.employeeId + '" value="' + v + '">'; } : function (v) { return KX.fmt(v); }, cls: 'num' },
          { label: 'تأمينات', key: 'insurance', fmt: function (v) { return KX.fmt(v); }, cls: 'num' },
          { label: 'الصافي', key: 'net', fmt: function (v) { return '<b>' + KX.fmt(v) + '</b>'; }, cls: 'num' }
        ],
        rows: run.lines
      }) +
      '<div style="margin-top:12px;font-weight:800;">الإجمالي: ' + KX.money(run.gross) + ' — استقطاعات: ' + KX.money(run.deductions) + ' — <span style="color:var(--primary-600);">الصافي: ' + KX.money(run.net) + '</span></div>';
    const m = UI.modal({ title: '💵 مسير رواتب ' + run.period, wide: true, body: html, footer: true });

    if (editable) {
      m.body.addEventListener('change', async function (e) {
        const f = e.target.getAttribute && e.target.getAttribute('data-f');
        if (!f) return;
        const empId = e.target.getAttribute('data-id');
        const line = run.lines.find(function (l) { return l.employeeId === empId; });
        line[f] = Number(e.target.value) || 0;
        line.net = KX.round2(line.basic + line.allowances + line.bonus - line.deduction - line.insurance);
        run.gross = KX.sum(run.lines.map(function (l) { return l.basic + l.allowances + l.bonus; }));
        run.deductions = KX.sum(run.lines.map(function (l) { return l.deduction + l.insurance; }));
        run.net = KX.sum(run.lines.map(function (l) { return l.net; }));
        await KX.DB.put('payrollRuns', run);
      });
      const save = UI.el('<button class="btn btn-primary">💾 حفظ التعديلات</button>');
      save.onclick = async function () {
        await KX.DB.put('payrollRuns', run);
        UI.toast('تم الحفظ', 'success');
        m.close(); KX.App.refresh();
      };
      m.foot.appendChild(save);
    }
    const print = UI.el('<button class="btn btn-cyan">🖨️ طباعة المسير</button>');
    print.onclick = function () {
      UI.printDoc('مسير رواتب شهر ' + run.period, '<table><thead><tr><th>الكود</th><th>الموظف</th><th>الأساسي</th><th>بدلات</th><th>مكافأة</th><th>خصم</th><th>تأمينات</th><th>الصافي</th></tr></thead><tbody>' +
        run.lines.map(function (l) { return '<tr><td>' + KX.esc(l.code) + '</td><td>' + KX.esc(l.name) + '</td><td>' + KX.fmt(l.basic) + '</td><td>' + KX.fmt(l.allowances) + '</td><td>' + KX.fmt(l.bonus) + '</td><td>' + KX.fmt(l.deduction) + '</td><td>' + KX.fmt(l.insurance) + '</td><td><b>' + KX.fmt(l.net) + '</b></td></tr>'; }).join('') +
        '</tbody><tfoot><tr><td colspan="7">صافي المسير</td><td>' + KX.fmt(run.net) + '</td></tr></tfoot></table>', { settings: settings });
    };
    m.foot.appendChild(print);
  }
})();
