/* ============================================================================
   Korvexa Cloud ERP v35.0 — Enterprise Vertical Suites & Executive AI Copilot
   1. Construction, Projects & Cost Centers (projects_list, projects_boq)
   2. Schools & Academies Management (edu_students, edu_fees)
   3. Clinics & Medical Centers Management (med_patients, med_visits)
   4. Live Data-Connected AI Executive Copilot (ai_copilot)
   ============================================================================ */
(function () {
  'use strict';

  const KX = (window.KX = window.KX || {});
  const PAGES = (KX.pages = KX.pages || {});
  const UI = KX.UI;

  async function getVerticalState() {
    const s = await KX.DB.getSettings();
    const v = Object.assign({
      projects: [],
      certificates: [],
      students: [],
      tuitionFees: [],
      patients: [],
      visits: []
    }, s.enterpriseVerticals || {});
    return v;
  }

  async function saveVerticalState(v) {
    await KX.DB.saveSettings({ enterpriseVerticals: v });
  }

  /* ==========================================================================
     1. المقاولات والمشاريع ومراكز التكلفة والمستخلصات
     ========================================================================== */
  PAGES.projects_list = async function (root) {
    const v = await getVerticalState();
    const partners = await KX.DB.all('partners');
    const customers = partners.filter(function (p) { return p.kind === 'customer'; });

    root.appendChild(UI.pageHeader(
      'المشاريع ومراكز التكلفة والمقاولات',
      '🏗️',
      'إدارة المشاريع الهندسية، الميزانيات التقديرية، ومقارنة الإيرادات بالمصروفات لاستخراج صافي ربح كل مشروع',
      '<button type="button" class="btn btn-green" id="btnAddProj">+ مشروع / مركز تكلفة جديد</button>'
    ));

    const totBudget = KX.sum(v.projects.map(function (p) { return Number(p.budget || 0); }));
    const totRev = KX.sum(v.projects.map(function (p) { return Number(p.billed || 0); }));
    const totCost = KX.sum(v.projects.map(function (p) { return Number(p.actualCost || 0); }));

    root.appendChild(UI.el(
      '<div class="kpi-row" style="grid-template-columns:repeat(4,1fr);">' +
        UI.stat('إجمالي المشاريع', String(v.projects.length), 'c-cyan') +
        UI.stat('قيمة العقود والمقايسات', KX.money(totBudget), 'c-violet') +
        UI.stat('المستخلصات المعتمدة', KX.money(totRev), 'c-green') +
        UI.stat('صافي ربح المشاريع', KX.money(KX.round2(totRev - totCost)), 'c-amber') +
      '</div>'
    ));

    const host = UI.el('<div class="card" style="padding:0;overflow:hidden;"><div id="projTableWrap"></div></div>');
    root.appendChild(host);

    function render() {
      document.getElementById('projTableWrap').innerHTML = UI.table({
        columns: [
          { label: 'كود المشروع', key: 'code', fmt: function (val) { return '<b class="mono">' + KX.esc(val) + '</b>'; } },
          { label: 'اسم المشروع / مركز التكلفة', key: 'name', fmt: function (val, r) { return '<b>' + KX.esc(val) + '</b><div class="form-hint">' + KX.esc(r.clientName || '—') + '</div>'; } },
          { label: 'قيمة العقد', cls: 'num', key: 'budget', fmt: function (val) { return KX.money(val || 0); } },
          { label: 'المستخلصات (الإيراد)', cls: 'num', key: 'billed', fmt: function (val) { return '<b class="text-green">' + KX.money(val || 0) + '</b>'; } },
          { label: 'التكاليف الفعلية', cls: 'num', key: 'actualCost', fmt: function (val) { return '<span class="text-red">' + KX.money(val || 0) + '</span>'; } },
          { label: 'صافي الربح', cls: 'num', fmt: function (r) {
            const net = KX.round2((Number(r.billed) || 0) - (Number(r.actualCost) || 0));
            return '<b>' + KX.money(net) + '</b>';
          } },
          { label: 'الحالة', fmt: function (r) { return UI.badge(r.status || 'جارٍ التنفيذ', r.status === 'مكتمل' ? 'green' : 'blue'); } },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              return [
                {
                  icon: '💸',
                  label: 'تسجيل مصروف / تكلفة على المشروع',
                  onClick: async function () {
                    await UI.formModal({
                      title: '💸 إضافة تكلفة على مشروع: ' + r.name,
                      fields: [
                        { name: 'amount', label: 'قيمة المصروف / التكلفة', type: 'number', required: true, min: 1 },
                        { name: 'desc', label: 'بيان التكلفة (خامات / مقاول باطن / عمالة)', required: true }
                      ],
                      submitLabel: 'حفظ التكلفة',
                      onSubmit: async function (vals) {
                        r.actualCost = KX.round2((Number(r.actualCost) || 0) + (Number(vals.amount) || 0));
                        await saveVerticalState(v);
                        UI.toast('✅ تم تحميل التكلفة على المشروع', 'success');
                        KX.App.refresh();
                      }
                    });
                  }
                },
                {
                  icon: '📄',
                  label: 'إصدار مستخلص أعمال للمشروع',
                  onClick: function () { KX.App.navigate('projects_boq'); }
                },
                { divider: true },
                {
                  icon: '🗑️',
                  label: 'حذف',
                  danger: true,
                  onClick: async function () {
                    v.projects = v.projects.filter(function (x) { return x.id !== r.id; });
                    await saveVerticalState(v);
                    KX.App.refresh();
                  }
                }
              ];
            }
          }
        ],
        rows: v.projects,
        emptyMsg: 'لا توجد مشاريع مسجلة بعد — اضغط «+ مشروع / مركز تكلفة جديد»'
      });
    }

    document.getElementById('btnAddProj').onclick = async function () {
      await UI.formModal({
        title: '+ إضافة مشروع / مركز تكلفة',
        fields: [
          { name: 'name', label: 'اسم المشروع / مركز التكلفة', required: true, placeholder: 'مثال: إنشاء مبنى إداري التجمع الخامس' },
          { name: 'clientName', label: 'العميل / الجهة المالكة', type: 'select', options: [{ value: '', label: '— مشروع داخلي —' }].concat(customers.map(function (c) { return { value: c.name, label: c.name }; })) },
          { name: 'budget', label: 'قيمة العقد / الميزانية التقديرية', type: 'number', value: 100000, min: 0 },
          { name: 'startDate', label: 'تاريخ البدء', type: 'date', value: KX.today() }
        ],
        submitLabel: 'حفظ المشروع',
        onSubmit: async function (vals) {
          v.projects.unshift({
            id: KX.uid('prj'),
            code: 'PRJ-' + String(101 + v.projects.length),
            name: vals.name,
            clientName: vals.clientName || 'مشروع داخلي',
            budget: Number(vals.budget) || 0,
            billed: 0,
            actualCost: 0,
            startDate: vals.startDate,
            status: 'جارٍ التنفيذ'
          });
          await saveVerticalState(v);
          UI.toast('✅ تم إنشاء المشروع بنجاح', 'success');
          KX.App.refresh();
        }
      });
    };

    render();
  };

  PAGES.projects_boq = async function (root) {
    const v = await getVerticalState();
    root.appendChild(UI.pageHeader(
      'مستخلصات الأعمال والمقايسات (BOQ)',
      '📑',
      'إصدار المستخلصات الجارية والختامية للمشاريع واحتساب نسب الإنجاز والاستقطاعات',
      '<button type="button" class="btn btn-green" id="btnAddCert">+ إصدار مستخلص جديد</button>'
    ));

    const host = UI.el('<div class="card" style="padding:0;overflow:hidden;"><div id="certTableWrap"></div></div>');
    root.appendChild(host);

    function render() {
      document.getElementById('certTableWrap').innerHTML = UI.table({
        columns: [
          { label: 'رقم المستخلص', key: 'no', fmt: function (val) { return '<b class="mono">' + KX.esc(val) + '</b>'; } },
          { label: 'المشروع', key: 'projectName', fmt: function (val) { return '<b>' + KX.esc(val) + '</b>'; } },
          { label: 'النوع', key: 'kind', fmt: function (val) { return UI.badge(val, 'blue'); } },
          { label: 'نسبة الإنجاز %', cls: 'num', key: 'pct', fmt: function (val) { return val + '%'; } },
          { label: 'قيمة المستخلص', cls: 'num', key: 'amount', fmt: function (val) { return '<b>' + KX.money(val || 0) + '</b>'; } },
          { label: 'التاريخ', key: 'date', fmt: function (val) { return KX.dateAr(val); } },
          {
            label: 'طباعة',
            cls: 'num',
            actions: function (r) {
              return [{
                icon: '🖨️',
                label: 'طباعة المستخلص',
                onClick: function () {
                  UI.printDoc('مستخلص أعمال رقم ' + r.no,
                    '<div class="meta"><div>المشروع: <b>' + KX.esc(r.projectName) + '</b></div><div>نوع المستخلص: <b>' + KX.esc(r.kind) + '</b></div><div>نسبة الإنجاز: <b>' + r.pct + '%</b></div></div>' +
                    '<div style="font-size:15px;font-weight:900;margin-top:12px;">صافي قيمة المستخلص المستحقة: ' + KX.money(r.amount) + '</div>'
                  );
                }
              }];
            }
          }
        ],
        rows: v.certificates,
        emptyMsg: 'لا توجد مستخلصات صادرة بعد'
      });
    }

    document.getElementById('btnAddCert').onclick = async function () {
      if (!v.projects.length) return UI.toast('أضف مشروعاً أولاً من شاشة المشاريع', 'warn');
      await UI.formModal({
        title: '+ إصدار مستخلص أعمال جديد',
        fields: [
          { name: 'projectId', label: 'المشروع', type: 'select', options: v.projects.map(function (p) { return { value: p.id, label: p.code + ' — ' + p.name }; }) },
          { name: 'kind', label: 'نوع المستخلص', type: 'select', options: [{ value: 'مستخلص جاري', label: 'مستخلص جاري' }, { value: 'مستخلص ختامي', label: 'مستخلص ختامي' }] },
          { name: 'pct', label: 'نسبة الإنجاز %', type: 'number', value: 25, min: 1, max: 100 },
          { name: 'amount', label: 'صافي قيمة المستخلص', type: 'number', required: true, min: 1 }
        ],
        submitLabel: 'اعتماد المستخلص',
        onSubmit: async function (vals) {
          const prj = v.projects.find(function (p) { return p.id === vals.projectId; });
          const amt = Number(vals.amount) || 0;
          if (prj) {
            prj.billed = KX.round2((Number(prj.billed) || 0) + amt);
            if (vals.kind === 'مستخلص ختامي') prj.status = 'مكتمل';
          }
          v.certificates.unshift({
            id: KX.uid('crt'),
            no: 'CERT-' + String(1001 + v.certificates.length),
            projectId: vals.projectId,
            projectName: prj ? prj.name : 'مشروع',
            kind: vals.kind,
            pct: Number(vals.pct) || 0,
            amount: amt,
            date: KX.today()
          });
          await saveVerticalState(v);
          UI.toast('✅ تم إصدار المستخلص وإضافته لإيرادات المشروع', 'success');
          KX.App.refresh();
        }
      });
    };

    render();
  };

  /* ==========================================================================
     2. إدارة المدارس والأكاديميات (الطلاب + الرسوم الدراسية)
     ========================================================================== */
  PAGES.edu_students = async function (root) {
    const v = await getVerticalState();
    root.appendChild(UI.pageHeader(
      'إدارة المدارس والأكاديميات — سجل الطلاب',
      '🎓',
      'إدارة ملفات الطلاب، المراحل الدراسية، بيانات أولياء الأمور، ومتابعة الرسوم والأقساط',
      '<button type="button" class="btn btn-green" id="btnAddStu">+ تسجيل طالب جديد</button>'
    ));

    const host = UI.el('<div class="card" style="padding:0;overflow:hidden;"><div id="stuTableWrap"></div></div>');
    root.appendChild(host);

    function render() {
      document.getElementById('stuTableWrap').innerHTML = UI.table({
        columns: [
          { label: 'كود الطالب', key: 'code', fmt: function (val) { return '<b class="mono">' + KX.esc(val) + '</b>'; } },
          { label: 'اسم الطالب', key: 'name', fmt: function (val) { return '<b>' + KX.esc(val) + '</b>'; } },
          { label: 'المرحلة / الصف', key: 'grade' },
          { label: 'ولي الأمر والهاتف', fmt: function (r) { return KX.esc(r.guardian || '—') + '<div class="form-hint mono">' + KX.esc(r.phone || '') + '</div>'; } },
          { label: 'الرسوم المقررة', cls: 'num', key: 'totalFee', fmt: function (val) { return KX.money(val || 0); } },
          { label: 'المسدد', cls: 'num', key: 'paidFee', fmt: function (val) { return '<b class="text-green">' + KX.money(val || 0) + '</b>'; } },
          { label: 'المتبقي', cls: 'num', fmt: function (r) {
            const rem = KX.round2((Number(r.totalFee) || 0) - (Number(r.paidFee) || 0));
            return rem > 0 ? ('<b class="text-red">' + KX.money(rem) + '</b>') : UI.badge('مسدد بالكامل', 'green');
          } },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              return [
                {
                  icon: '💵',
                  label: 'تحصيل قسط / رسوم دراسية',
                  onClick: async function () {
                    await UI.formModal({
                      title: '💵 تحصيل رسوم للطالب: ' + r.name,
                      fields: [
                        { name: 'amount', label: 'المبلغ المحصل', type: 'number', required: true, min: 1 },
                        { name: 'term', label: 'البيان (القسط الأول / الثاني / باص / كتب)', value: 'قسط رسوم دراسية' }
                      ],
                      submitLabel: 'اعتماد التحصيل وإصدار إيصال',
                      onSubmit: async function (vals) {
                        const amt = Number(vals.amount) || 0;
                        r.paidFee = KX.round2((Number(r.paidFee) || 0) + amt);
                        v.tuitionFees.unshift({
                          id: KX.uid('fee'),
                          no: 'FEE-' + String(1001 + v.tuitionFees.length),
                          studentName: r.name,
                          grade: r.grade,
                          term: vals.term,
                          amount: amt,
                          date: KX.today()
                        });
                        await saveVerticalState(v);
                        UI.toast('✅ تم تحصيل الرسوم بنجاح', 'success');
                        KX.App.refresh();
                      }
                    });
                  }
                },
                { divider: true },
                {
                  icon: '🗑️',
                  label: 'حذف',
                  danger: true,
                  onClick: async function () {
                    v.students = v.students.filter(function (x) { return x.id !== r.id; });
                    await saveVerticalState(v);
                    KX.App.refresh();
                  }
                }
              ];
            }
          }
        ],
        rows: v.students,
        emptyMsg: 'لا يوجد طلاب مسجلون بعد — اضغط «+ تسجيل طالب جديد»'
      });
    }

    document.getElementById('btnAddStu').onclick = async function () {
      await UI.formModal({
        title: '+ تسجيل طالب جديد',
        fields: [
          { name: 'name', label: 'اسم الطالب رباعي', required: true },
          { name: 'grade', label: 'المرحلة / الصف الدراسي', required: true, placeholder: 'مثال: الصف الأول الابتدائي' },
          { name: 'guardian', label: 'اسم ولي الأمر', required: true },
          { name: 'phone', label: 'رقم هاتف ولي الأمر' },
          { name: 'totalFee', label: 'إجمالي المصروفات الدراسية السنوية', type: 'number', value: 15000, min: 0 }
        ],
        submitLabel: 'حفظ بيانات الطالب',
        onSubmit: async function (vals) {
          v.students.unshift({
            id: KX.uid('stu'),
            code: 'STD-' + String(1001 + v.students.length),
            name: vals.name,
            grade: vals.grade,
            guardian: vals.guardian,
            phone: vals.phone || '',
            totalFee: Number(vals.totalFee) || 0,
            paidFee: 0
          });
          await saveVerticalState(v);
          UI.toast('✅ تم تسجيل الطالب بنجاح', 'success');
          KX.App.refresh();
        }
      });
    };

    render();
  };

  PAGES.edu_fees = async function (root) {
    const v = await getVerticalState();
    const totalCollected = KX.sum(v.tuitionFees.map(function (f) { return Number(f.amount || 0); }));
    root.appendChild(UI.pageHeader('إيصالات تحصيل الرسوم الدراسية', '🧾', 'سجل جميع تحصيلات المصروفات والأقساط الدراسية'));
    root.appendChild(UI.el('<div class="kpi-row" style="grid-template-columns:repeat(2,1fr);">' +
      UI.stat('إجمالي الرسوم المحصلة', KX.money(totalCollected), 'c-green') +
      UI.stat('عدد الإيصالات الصادرة', String(v.tuitionFees.length), 'c-cyan') +
    '</div>'));
    root.appendChild(UI.el('<div class="card" style="padding:0;overflow:hidden;">' + UI.table({
      columns: [
        { label: 'رقم الإيصال', key: 'no', fmt: function (val) { return '<b class="mono">' + KX.esc(val) + '</b>'; } },
        { label: 'اسم الطالب', key: 'studentName', fmt: function (val) { return '<b>' + KX.esc(val) + '</b>'; } },
        { label: 'الصف', key: 'grade' },
        { label: 'البيان', key: 'term' },
        { label: 'المبلغ', cls: 'num', key: 'amount', fmt: function (val) { return '<b>' + KX.money(val || 0) + '</b>'; } },
        { label: 'التاريخ', key: 'date', fmt: function (val) { return KX.dateAr(val); } }
      ],
      rows: v.tuitionFees,
      emptyMsg: 'لا توجد إيصالات رسوم دراسية محصلة بعد'
    }) + '</div>'));
  };

  /* ==========================================================================
     3. إدارة العيادات والمراكز الطبية (المرضى + الكشوفات ونسب الأطباء)
     ========================================================================== */
  PAGES.med_patients = async function (root) {
    const v = await getVerticalState();
    root.appendChild(UI.pageHeader(
      'إدارة العيادات والمراكز الطبية — ملفات المرضى',
      '🏥',
      'إدارة السجل الطبي للمرضى، حجز الكشوفات والخدمات الطبية، واحتساب نسب الأطباء',
      '<button type="button" class="btn btn-green" id="btnAddPat">+ ملف مريض جديد</button>'
    ));

    const host = UI.el('<div class="card" style="padding:0;overflow:hidden;"><div id="patTableWrap"></div></div>');
    root.appendChild(host);

    function render() {
      document.getElementById('patTableWrap').innerHTML = UI.table({
        columns: [
          { label: 'رقم الملف', key: 'code', fmt: function (val) { return '<b class="mono">' + KX.esc(val) + '</b>'; } },
          { label: 'اسم المريض', key: 'name', fmt: function (val) { return '<b>' + KX.esc(val) + '</b>'; } },
          { label: 'رقم الهاتف', key: 'phone', fmt: function (val) { return '<span class="mono">' + KX.esc(val || '—') + '</span>'; } },
          { label: 'العمر / الجنس', fmt: function (r) { return (r.age || '—') + ' سنة • ' + (r.gender || '—'); } },
          { label: 'ملاحظات طبية', key: 'notes', fmt: function (val) { return KX.esc(val || '—'); } },
          {
            label: 'الإجراءات',
            cls: 'num',
            actions: function (r) {
              return [{
                icon: '🩺',
                label: 'تسجيل كشف / خدمة طبية',
                onClick: async function () {
                  await UI.formModal({
                    title: '🩺 تسجيل كشف طبي للمريض: ' + r.name,
                    fields: [
                      { name: 'doctorName', label: 'الطبيب المعالج', required: true, placeholder: 'د. أحمد محمود' },
                      { name: 'service', label: 'الخدمة الطبية (كشف / استشارة / سونار)', value: 'كشف طبي' },
                      { name: 'fee', label: 'قيمة الكشف / الخدمة', type: 'number', value: 300, min: 0 },
                      { name: 'doctorPct', label: 'نسبة الطبيب %', type: 'number', value: 50, min: 0, max: 100 },
                      { name: 'rx', label: 'التشخيص / الروشتة الطبية', type: 'text' }
                    ],
                    submitLabel: 'حفظ الكشف والفاتورة الطبية',
                    onSubmit: async function (vals) {
                      const fee = Number(vals.fee) || 0;
                      const docShare = KX.round2(fee * ((Number(vals.doctorPct) || 0) / 100));
                      v.visits.unshift({
                        id: KX.uid('vis'),
                        no: 'MED-' + String(1001 + v.visits.length),
                        patientName: r.name,
                        doctorName: vals.doctorName,
                        service: vals.service,
                        fee: fee,
                        doctorShare: docShare,
                        rx: vals.rx || '',
                        date: KX.today()
                      });
                      await saveVerticalState(v);
                      UI.toast('✅ تم تسجيل الكشف الطبي وحساب نسبة الطبيب', 'success');
                      KX.App.navigate('med_visits');
                    }
                  });
                }
              }];
            }
          }
        ],
        rows: v.patients,
        emptyMsg: 'لا توجد ملفات مرضى مسجلة بعد — اضغط «+ ملف مريض جديد»'
      });
    }

    document.getElementById('btnAddPat').onclick = async function () {
      await UI.formModal({
        title: '+ فتح ملف مريض جديد',
        fields: [
          { name: 'name', label: 'اسم المريض', required: true },
          { name: 'phone', label: 'رقم الهاتف', required: true },
          { name: 'age', label: 'العمر', type: 'number', value: 30 },
          { name: 'gender', label: 'الجنس', type: 'select', options: [{ value: 'ذكر', label: 'ذكر' }, { value: 'أنثى', label: 'أنثى' }] },
          { name: 'notes', label: 'التاريخ المرضي / الحساسية' }
        ],
        submitLabel: 'حفظ ملف المريض',
        onSubmit: async function (vals) {
          v.patients.unshift({
            id: KX.uid('pat'),
            code: 'PAT-' + String(1001 + v.patients.length),
            name: vals.name,
            phone: vals.phone,
            age: vals.age,
            gender: vals.gender,
            notes: vals.notes || ''
          });
          await saveVerticalState(v);
          UI.toast('✅ تم فتح ملف المريض بنجاح', 'success');
          KX.App.refresh();
        }
      });
    };

    render();
  };

  PAGES.med_visits = async function (root) {
    const v = await getVerticalState();
    const totFees = KX.sum(v.visits.map(function (x) { return Number(x.fee || 0); }));
    const totDoc = KX.sum(v.visits.map(function (x) { return Number(x.doctorShare || 0); }));
    root.appendChild(UI.pageHeader('فواتير الكشوفات ونسب الأطباء', '🩺', 'متابعة الكشوفات والخدمات الطبية ومستحقات الأطباء'));
    root.appendChild(UI.el('<div class="kpi-row" style="grid-template-columns:repeat(3,1fr);">' +
      UI.stat('إجمالي إيرادات العيادة', KX.money(totFees), 'c-green') +
      UI.stat('مستحقات ونسب الأطباء', KX.money(totDoc), 'c-amber') +
      UI.stat('صافي دخل المركز', KX.money(KX.round2(totFees - totDoc)), 'c-cyan') +
    '</div>'));
    root.appendChild(UI.el('<div class="card" style="padding:0;overflow:hidden;">' + UI.table({
      columns: [
        { label: 'رقم الكشف', key: 'no', fmt: function (val) { return '<b class="mono">' + KX.esc(val) + '</b>'; } },
        { label: 'المريض', key: 'patientName', fmt: function (val) { return '<b>' + KX.esc(val) + '</b>'; } },
        { label: 'الطبيب', key: 'doctorName' },
        { label: 'الخدمة', key: 'service' },
        { label: 'قيمة الكشف', cls: 'num', key: 'fee', fmt: function (val) { return '<b>' + KX.money(val || 0) + '</b>'; } },
        { label: 'نسبة الطبيب', cls: 'num', key: 'doctorShare', fmt: function (val) { return KX.money(val || 0); } },
        { label: 'التاريخ', key: 'date', fmt: function (val) { return KX.dateAr(val); } }
      ],
      rows: v.visits,
      emptyMsg: 'لا توجد كشوفات مسجلة بعد'
    }) + '</div>'));
  };

  /* ==========================================================================
     4. المساعد الذكي التنفيذي الفائق (Live Data-Connected AI Executive Copilot)
     ========================================================================== */
  PAGES.ai_copilot = async function (root) {
    root.appendChild(UI.pageHeader(
      'المساعد الذكي التنفيذي (Korvexa AI Copilot)',
      '🤖',
      'تحليل لحظي فائق لبيانات منشأتك الحية (المبيعات، الأرباح، السيولة، المخزون، المديونيات، المشاريع، والموظفين) وتنفيذ المهام الفورية'
    ));

    const quickPrompts = [
      '📊 ملخص الموقف المالي والأرباح اليوم',
      '⚠️ ما هي الأصناف التي وصلت لحد إعادة الطلب؟',
      '👥 من هم أكبر العملاء مديونية الآن؟',
      '🏭 ما هي مستحقات الموردين الحالية؟',
      '💰 ما هو رصيد الخزائن والبنوك المتاح؟',
      '🏗️ تحليل أرباح المشاريع والمقاولات'
    ];

    const chatCard = UI.el(
      '<div class="card" style="display:flex;flex-direction:column;gap:12px;">' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
          quickPrompts.map(function (q) {
            return '<button type="button" class="btn btn-outline btn-sm ai-qp" data-q="' + KX.esc(q) + '">' + KX.esc(q) + '</button>';
          }).join('') +
        '</div>' +
        '<div id="aiChatStream" style="min-height:280px;max-height:460px;overflow-y:auto;padding:14px;background:#f8fafc;border:1px solid var(--border);border-radius:10px;display:flex;flex-direction:column;gap:10px;">' +
          '<div style="align-self:flex-start;background:#ffffff;border:1px solid #bfdbfe;padding:12px 16px;border-radius:12px;max-width:85%;box-shadow:0 1px 2px rgba(0,0,0,.04);">' +
            '<b>🤖 مساعد Korvexa AI التنفيذي:</b><br>أهلاً بك! أنا متصل مباشرة بقاعدة بيانات منشأتك الحية. اسألني عن أي رقم مالي، أو حالة المخزون، أو مديونيات العملاء، أو اطلب مني فتح أي عملية فوراً.' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;">' +
          '<input class="form-control" id="aiPromptInput" placeholder="اكتب سؤالك هنا... مثال: كم مبيعات اليوم وصافي الربح؟" style="flex:1;font-weight:700;">' +
          '<button type="button" class="btn btn-primary" id="aiSendBtn" style="padding:0 22px;">إرسال 🚀</button>' +
        '</div>' +
      '</div>'
    );
    root.appendChild(chatCard);

    const stream = document.getElementById('aiChatStream');
    const inp = document.getElementById('aiPromptInput');

    async function generateLiveAnswer(question) {
      const q = question.toLowerCase();
      const sales = (await KX.DB.all('salesDocs')).filter(function (d) { return (d.kind === 'invoice' || d.kind === 'pos') && d.status === 'معتمد'; });
      const purchases = (await KX.DB.all('purchases')).filter(function (d) { return d.kind === 'purchase' && d.status === 'معتمد'; });
      const partners = await KX.DB.all('partners');
      const prods = await KX.DB.all('products');
      const trs = await KX.DB.all('treasuries');
      const bal = await KX.Acc.computeBalances();
      const v = await getVerticalState();

      const today = KX.today(), month = KX.monthOf(today);
      const salesToday = KX.sum(sales.filter(function (d) { return d.date === today; }).map(function (d) { return Number(d.totals && d.totals.total) || 0; }));
      const salesMonth = KX.sum(sales.filter(function (d) { return KX.monthOf(d.date) === month; }).map(function (d) { return Number(d.totals && d.totals.total) || 0; }));
      const purchMonth = KX.sum(purchases.filter(function (d) { return KX.monthOf(d.date) === month; }).map(function (d) { return Number(d.totals && d.totals.total) || 0; }));
      const rev = KX.sum(Object.values(bal).filter(function (b) { return b.acc.type === 'إيرادات'; }).map(function (b) { return b.net; }));
      const exp = KX.sum(Object.values(bal).filter(function (b) { return b.acc.type === 'مصروفات'; }).map(function (b) { return b.net; }));
      const netProfit = KX.round2(rev - exp);
      const cashTotal = KX.sum(trs.map(function (t) { return Number(t.balance || 0); }));

      if (q.includes('مخزون') || q.includes('نواقص') || q.includes('اصناف') || q.includes('أصناف')) {
        const low = prods.filter(function (p) { return p.active !== false && Number(p.qtyAll) <= Number(p.minQty); });
        if (!low.length) return '✅ <b>حالة المخزون ممتازة:</b> لا توجد أي أصناف تحت حد إعادة الطلب حالياً (إجمالي الأصناف النشطة: ' + prods.length + ' صنف).';
        return '⚠️ <b>تنبيه نواقص المخزون (' + low.length + ' صنف):</b><br>' +
          low.slice(0, 10).map(function (p) { return '• <b>' + KX.esc(p.name) + '</b>: الرصيد الحالي <b style="color:var(--red);">' + p.qtyAll + '</b> (حد الطلب: ' + p.minQty + ')'; }).join('<br>');
      }

      if (q.includes('عملاء') || q.includes('مديونية') || q.includes('مستحقات العملاء')) {
        const debtors = partners.filter(function (p) { return p.kind === 'customer' && Number(p.balance) > 0; })
          .sort(function (a, b) { return Number(b.balance) - Number(a.balance); });
        const totalAr = KX.sum(debtors.map(function (c) { return Number(c.balance); }));
        if (!debtors.length) return '✅ لا توجد مديونيات مستحقة على العملاء حالياً.';
        return '👥 <b>إجمالي مستحقات العملاء: ' + KX.money(totalAr) + '</b><br>أكبر العملاء مديونية:<br>' +
          debtors.slice(0, 8).map(function (c, i) { return (i + 1) + '. <b>' + KX.esc(c.name) + '</b>: ' + KX.money(c.balance); }).join('<br>');
      }

      if (q.includes('مورد') || q.includes('موردين')) {
        const creditors = partners.filter(function (p) { return p.kind === 'supplier' && Number(p.balance) > 0; })
          .sort(function (a, b) { return Number(b.balance) - Number(a.balance); });
        const totalAp = KX.sum(creditors.map(function (s) { return Number(s.balance); }));
        if (!creditors.length) return '✅ لا توجد مستحقات معلقة للموردين حالياً.';
        return '🏭 <b>إجمالي مستحقات الموردين: ' + KX.money(totalAp) + '</b><br>' +
          creditors.slice(0, 8).map(function (s, i) { return (i + 1) + '. <b>' + KX.esc(s.name) + '</b>: ' + KX.money(s.balance); }).join('<br>');
      }

      if (q.includes('خزائن') || q.includes('بنوك') || q.includes('سيولة') || q.includes('كاش')) {
        return '💰 <b>إجمالي السيولة النقدية والبنكية المتاحة: ' + KX.money(cashTotal) + '</b><br>' +
          trs.map(function (t) { return '• <b>' + KX.esc(t.name) + '</b>: ' + KX.money(t.balance || 0); }).join('<br>');
      }

      if (q.includes('مشاريع') || q.includes('مقاولات')) {
        if (!v.projects.length) return '🏗️ لا توجد مشاريع مسجلة بعد. يمكنك إضافة مشروع من موديول <b>المشاريع والمقاولات</b>.';
        return '🏗️ <b>ملخص المشاريع ومراكز التكلفة (' + v.projects.length + ' مشروع):</b><br>' +
          v.projects.map(function (p) {
            const net = KX.round2((Number(p.billed) || 0) - (Number(p.actualCost) || 0));
            return '• <b>' + KX.esc(p.name) + '</b> — إيرادات: ' + KX.money(p.billed) + ' | تكاليف: ' + KX.money(p.actualCost) + ' | <b>صافي الربح: ' + KX.money(net) + '</b>';
          }).join('<br>');
      }

      return '📊 <b>التقرير التنفيذي اللحظي للمنشأة (' + today + '):</b><br>' +
        '• <b>مبيعات اليوم:</b> ' + KX.money(salesToday) + '<br>' +
        '• <b>مبيعات الشهر الحالي:</b> ' + KX.money(salesMonth) + '<br>' +
        '• <b>مشتريات الشهر الحالي:</b> ' + KX.money(purchMonth) + '<br>' +
        '• <b>صافي الربح المحاسبي:</b> <b style="color:' + (netProfit >= 0 ? 'var(--green)' : 'var(--red)') + ';">' + KX.money(netProfit) + '</b><br>' +
        '• <b>السيولة المتاحة بالخزائن والبنوك:</b> ' + KX.money(cashTotal);
    }

    async function sendPrompt(text) {
      const q = (text || inp.value).trim();
      if (!q) return;
      inp.value = '';

      stream.insertAdjacentHTML('beforeend',
        '<div style="align-self:flex-end;background:var(--primary);color:#fff;padding:10px 15px;border-radius:12px;max-width:80%;font-weight:700;">' + KX.esc(q) + '</div>'
      );
      const ans = await generateLiveAnswer(q);
      stream.insertAdjacentHTML('beforeend',
        '<div style="align-self:flex-start;background:#ffffff;border:1px solid #bfdbfe;padding:12px 16px;border-radius:12px;max-width:85%;line-height:1.7;">' + ans + '</div>'
      );
      stream.scrollTop = stream.scrollHeight;
    }

    document.getElementById('aiSendBtn').onclick = function () { sendPrompt(); };
    inp.onkeydown = function (e) { if (e.key === 'Enter') sendPrompt(); };
    chatCard.querySelectorAll('.ai-qp').forEach(function (btn) {
      btn.onclick = function () { sendPrompt(btn.getAttribute('data-q')); };
    });
  };
     /* ==========================================================================
     5. إدارة التطبيقات والموديولات (App Modules) + صلاحيات الموديولات للمستخدمين + فرض الكوتا
     ========================================================================== */
  const CONFIGURABLE_MODULES = [
    { key: 'المبيعات', title: 'المبيعات والفواتير', icon: '💼' },
    { key: 'نقاط البيع', title: 'نقاط البيع (POS)', icon: '🛒' },
    { key: 'التصنيع', title: 'التصنيع وخطوط الإنتاج', icon: '🛠️' },
    { key: 'المقاولات والمشاريع', title: 'المقاولات والمشاريع ومراكز التكلفة', icon: '🏗️' },
    { key: 'المدارس والأكاديميات', title: 'إدارة المدارس والأكاديميات', icon: '🎓' },
    { key: 'العيادات والمراكز الطبية', title: 'إدارة العيادات والمراكز الطبية', icon: '🏥' },
    { key: 'العملاء', title: 'العملاء وبرامج الولاء', icon: '🤝' },
    { key: 'المخزون', title: 'المخزون والمستودعات', icon: '📦' },
    { key: 'المشتريات', title: 'المشتريات والموردون', icon: '🚚' },
    { key: 'المالية', title: 'المالية والخزائن', icon: '💰' },
    { key: 'الحسابات العامة', title: 'الحسابات العامة وقيود اليومية', icon: '📒' },
    { key: 'دورة الشيكات', title: 'دورة الشيكات', icon: '🧾' },
    { key: 'الموظفين', title: 'الموظفين والصلاحيات', icon: '👔' },
    { key: 'الحضور والانصراف', title: 'الحضور والانصراف والبصمة', icon: '⏰' },
    { key: 'الهيكل التنظيمي', title: 'الهيكل التنظيمي والفروع', icon: '🏛️' },
    { key: 'المرتبات', title: 'المرتبات والأجور', icon: '💵' },
    { key: 'الأسطول والمركبات', title: 'الأسطول والمركبات', icon: '🚛' },
    { key: 'التسويق والمتجر', title: 'التسويق والمتجر الإلكتروني', icon: '📣' },
    { key: 'التقارير', title: 'التقارير المحورية والضرائب', icon: '📊' },
    { key: 'القوالب', title: 'قوالب الطباعة', icon: '🖨️' }
  ];

  // شاشة إعدادات التطبيقات والموديولات + صلاحيات الموديولات لكل مستخدم + إدارة الكوتا
  PAGES.app_modules = async function (root) {
    const s = await KX.DB.getSettings();
    const disabledModules = s.disabledModules || {};
    const userModuleAccess = s.userModuleAccess || {};
    const userBranchAccess = s.userBranchAccess || {};
    const quota = Object.assign({
      planName: 'الباقة الأساسية (Starter)',
      maxUsers: 1,
      maxBranches: 1,
      maxWarehouses: 5
    }, s.planQuota || {});

    const branches = await KX.DB.all('branches');
    const warehouses = await KX.DB.all('warehouses');
    const usersCount = Object.keys(userBranchAccess).length || 1;

    root.appendChild(UI.pageHeader(
      'إدارة التطبيقات، الصلاحيات، وكوتا الباقة',
      '🧩',
      'تحكم في إظهار أو إخفاء أي موديول على مستوى المنشأة، وتحديد الموديولات المسموحة لكل مستخدم، ومراقبة حدود الباقة'
    ));

    // 1. بطاقة مراقبة الكوتا والحدود الفعلية للباقة
    root.appendChild(UI.el(
      '<div class="card" style="margin-bottom:14px;border-color:var(--primary);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px;">' +
          '<div class="card-title" style="margin:0;">📊 استهلاك وحدود الباقة الحالية: <span class="badge blue">' + KX.esc(quota.planName) + '</span></div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btnQuotaUpgrade">➕ ترقية الباقة أو شراء إضافات (مستخدم / فرع / مخزن)</button>' +
        '</div>' +
        '<div class="kpi-row" style="grid-template-columns:repeat(3,1fr);margin-bottom:0;">' +
          UI.stat('المستخدمون (الحد: ' + quota.maxUsers + ')', usersCount + ' / ' + quota.maxUsers, usersCount >= quota.maxUsers ? 'c-red' : 'c-green', 'مستخدم إضافي: 100 EGP/شهر') +
          UI.stat('الفروع (الحد: ' + quota.maxBranches + ')', branches.length + ' / ' + quota.maxBranches, branches.length > quota.maxBranches ? 'c-red' : 'c-cyan', 'فرع إضافي: 150 EGP/شهر') +
          UI.stat('المخازن (الحد: ' + quota.maxWarehouses + ')', warehouses.length + ' / ' + quota.maxWarehouses, warehouses.length >= quota.maxWarehouses ? 'c-amber' : 'c-violet', 'أول 5 مخازن مجاناً • الإضافي 50 EGP') +
        '</div>' +
      '</div>'
    ));
    document.getElementById('btnQuotaUpgrade').onclick = function () { KX.App.openUpgradeModal(); };

    // 2. بطاقة إظهار / إخفاء الموديولات على مستوى النظام
    const modCard = UI.el(
      '<div class="card" style="margin-bottom:14px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
          '<div class="card-title" style="margin:0;">🎛️ تفعيل أو إخفاء الموديولات (App Modules Visibility)</div>' +
          '<button type="button" class="btn btn-green btn-sm" id="btnSaveModVis">💾 حفظ وتطبيق على القائمة الجانبية</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;">' +
          CONFIGURABLE_MODULES.map(function (m) {
            const isEnabled = disabledModules[m.key] !== true;
            return '<label style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:' + (isEnabled ? '#f8fafc' : '#fef2f2') + ';cursor:pointer;">' +
              '<span>' + m.icon + ' <b>' + KX.esc(m.title) + '</b></span>' +
              '<input type="checkbox" class="mod-vis-chk" data-mod="' + KX.esc(m.key) + '"' + (isEnabled ? ' checked' : '') + '>' +
            '</label>';
          }).join('') +
        '</div>' +
      '</div>'
    );
    root.appendChild(modCard);

    document.getElementById('btnSaveModVis').onclick = async function () {
      const nextDisabled = {};
      modCard.querySelectorAll('.mod-vis-chk').forEach(function (chk) {
        if (!chk.checked) nextDisabled[chk.getAttribute('data-mod')] = true;
      });
      await KX.DB.saveSettings({ disabledModules: nextDisabled });
      UI.toast('✅ تم تحديث الموديولات المفعّلة — جارٍ تحديث القائمة...', 'success');
      setTimeout(function () { window.location.reload(); }, 600);
    };

    // 3. بطاقة تخصيص الموديولات لكل مستخدم محدد
    const userEmails = Object.keys(userBranchAccess);
    const usrCard = UI.el(
      '<div class="card">' +
        '<div class="card-title">🔐 تخصيص الموديولات المسموحة لمستخدم محدد</div>' +
        (userEmails.length === 0
          ? '<div class="table-empty">لا يوجد مستخدمون فرعيون مضافون بعد — أضف مستخدماً من شاشة «إدارة أدوار الموظفين والفروع» أولاً لتحديد موديولاته.</div>'
          : '<div class="form-grid" style="margin-bottom:12px;">' +
              '<div class="form-group"><label>اختر المستخدم</label><select class="form-control" id="selModUser">' +
                userEmails.map(function (em) { return '<option value="' + KX.esc(em) + '">' + KX.esc((userBranchAccess[em].fullName || em) + ' (' + em + ')') + '</option>'; }).join('') +
              '</select></div>' +
            '</div>' +
            '<div id="userModCheckboxes" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;margin-bottom:12px;"></div>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btnSaveUserMods">💾 حفظ صلاحيات موديولات هذا المستخدم</button>') +
      '</div>'
    );
    root.appendChild(usrCard);

    if (userEmails.length > 0) {
      const selUser = document.getElementById('selModUser');
      const box = document.getElementById('userModCheckboxes');

      function renderUserMods() {
        const em = selUser.value;
        const allowedList = userModuleAccess[em]; // undefined = all allowed
        box.innerHTML = CONFIGURABLE_MODULES.map(function (m) {
          const checked = !allowedList || allowedList.includes(m.key);
          return '<label class="check-line" style="padding:7px 10px;border:1px solid var(--border);border-radius:8px;">' +
            '<input type="checkbox" class="umod-chk" value="' + KX.esc(m.key) + '"' + (checked ? ' checked' : '') + '> ' +
            '<span>' + m.icon + ' ' + KX.esc(m.title) + '</span>' +
          '</label>';
        }).join('');
      }
      renderUserMods();
      selUser.onchange = renderUserMods;

      document.getElementById('btnSaveUserMods').onclick = async function () {
        const em = selUser.value;
        const chosen = Array.from(box.querySelectorAll('.umod-chk:checked')).map(function (c) { return c.value; });
        userModuleAccess[em] = chosen;
        await KX.DB.saveSettings({ userModuleAccess: userModuleAccess });
        UI.toast('✅ تم حفظ الموديولات المخصصة للمستخدم ' + em, 'success');
      };
    }
  };

  // تطبيق إخفاء الموديولات المعطّلة أو غير المصرح بها للمستخدم على القائمة الجانبية تلقائياً
  async function applySidebarModuleFilter() {
    const nav = document.getElementById('sidebarNav');
    if (!nav || !KX.DB) return;
    const s = await KX.DB.getSettings();
    const disabled = s.disabledModules || {};
    const userModsMap = s.userModuleAccess || {};
    const userKey = (KX.Cloud && KX.Cloud.getSession && KX.Cloud.getSession()?.user?.email) || (KX.session && KX.session.username);
    const isAdminOrOwner = KX.session && (KX.session.role === 'owner' || KX.session.role === 'admin');
    const userAllowed = (!isAdminOrOwner && userKey && userModsMap[userKey]) ? userModsMap[userKey] : null;

    nav.querySelectorAll('.sb-acc-group').forEach(function (grp) {
      const titleSpan = grp.querySelector('.acc-left span:last-child');
      if (!titleSpan) return;
      const grpName = titleSpan.textContent.trim();
      const hiddenByOrg = disabled[grpName] === true;
      const hiddenByUser = userAllowed && !userAllowed.includes(grpName);
      if (hiddenByOrg || hiddenByUser) {
        grp.style.display = 'none';
      }
    });
  }

  // اعتراض إضافة فرع أو مخزن أو مستخدم جديد لفرض كوتا الباقة (1 مستخدم، 1 فرع، 5 مخازن افتراضياً)
  const origPut = KX.DB && KX.DB.put;
  if (origPut) {
    KX.DB.put = async function (store, obj) {
      if (store === 'branches' || store === 'warehouses') {
        const s = await KX.DB.getSettings();
        const quota = Object.assign({ maxUsers: 1, maxBranches: 1, maxWarehouses: 5 }, s.planQuota || {});
        const existing = await KX.DB.all(store);
        const isNew = !existing.some(function (x) { return x.id === obj.id; });
        if (isNew) {
          if (store === 'branches' && existing.length >= quota.maxBranches) {
            UI.toast('⚠️ وصلت للحد الأقصى للفروع في باقتك (' + quota.maxBranches + ' فرع) — أضف فرعاً إضافياً (150 EGP/شهر)', 'error');
            KX.App.openUpgradeModal();
            throw new Error('تجاوز حد الفروع المسموح به في الباقة');
          }
          if (store === 'warehouses' && existing.length >= quota.maxWarehouses) {
            UI.toast('⚠️ وصلت للحد الأقصى للمخازن المجانية (' + quota.maxWarehouses + ' مخازن) — أضف مخزناً إضافياً (50 EGP/شهر)', 'error');
            KX.App.openUpgradeModal();
            throw new Error('تجاوز حد المخازن المسموح به في الباقة');
          }
        }
      }
      return origPut.apply(this, arguments);
    };
  }

  const sbObserver = new MutationObserver(function () { applySidebarModuleFilter(); });
  document.addEventListener('DOMContentLoaded', function () {
    const nav = document.getElementById('sidebarNav');
    if (nav) sbObserver.observe(nav, { childList: true });
    setTimeout(applySidebarModuleFilter, 400);
  });

})();
