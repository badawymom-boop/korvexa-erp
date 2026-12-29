/* =========================================================
   Korvexa Cloud ERP v10 — kx-fleet.js
   Fleet & vehicles: vehicles, drivers, trips, fuel and
   maintenance — with automatic journal posting for costs.
   Replaces external fleet / car-movement programs.
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const Fleet = (KX.Fleet = {});
  const PAGES = KX.pages;
  const UI = KX.UI;

  /** Post a fleet cost: journal (5104) + expenses record + treasury deduction. */
  Fleet.postCost = async function (data) {
    const tr = await KX.DB.get('treasuries', data.treasuryId);
    if (!tr) throw new Error('اختر الخزينة');
    const ref = 'FLEET-' + String(100 + (await KX.DB.nextNo('fleetCost')));
    const memo = data.note || ('تكلفة أسطول — ' + data.plate);
    const entry = await KX.Acc.post({
      date: data.date, ref: ref, memo: memo, source: 'fleet',
      lines: [{ code: '5104', debit: data.amount, credit: 0 }, { code: tr.accountCode, debit: 0, credit: data.amount }]
    });
    await KX.DB.put('expenses', {
      id: KX.uid('ex'), no: ref, date: data.date, accCode: '5104', accName: 'مصروفات تشغيل وصيانة (أسطول)',
      amount: data.amount, treasuryId: tr.id, treasuryName: tr.name,
      beneficiary: data.plate || '', note: memo, journalId: entry.id, createdAt: KX.now()
    });
    await KX.Acc.adjustTreasury(tr.id, -data.amount);
    await KX.DB.audit('fleet_cost', ref + ' — ' + memo + ' بقيمة ' + data.amount);
    return ref;
  };

  /* ============================================================
     PAGE: fleet dashboard + vehicles
     ============================================================ */
  PAGES.fleet_dash = async function (root) {
    const [vehicles, drivers, trips, fuel, maint] = await Promise.all([
      KX.DB.all('vehicles'), KX.DB.all('drivers'), KX.DB.all('trips'), KX.DB.all('fuel'), KX.DB.all('maint')
    ]);
    const month = KX.monthOf(KX.today());
    const fuelM = KX.sum(fuel.filter(function (f) { return KX.monthOf(f.date) === month; }).map(function (f) { return f.amount; }));
    const maintM = KX.sum(maint.filter(function (f) { return KX.monthOf(f.date) === month; }).map(function (f) { return f.cost; }));
    const tripsM = trips.filter(function (t) { return KX.monthOf(t.date) === month; });
    const revM = KX.sum(tripsM.map(function (t) { return t.revenue || 0; }));
    const costM = KX.sum(tripsM.map(function (t) { return t.cost || 0; }));
    const active = vehicles.filter(function (v) { return v.status === 'في مهمة'; }).length;

    root.appendChild(UI.pageHeader('لوحة الأسطول والمركبات', '🚚',
      'بديل كامل لبرامج حركة السيارات: مركبات، سائقون، رحلات، وقود وصيانة — مربوطة بالمحاسبة',
      '<div class="page-actions"><button class="btn btn-primary" data-go="fleet_vehicles">🚙 المركبات</button>' +
      '<button class="btn btn-cyan" data-go="fleet_trips">🗺️ تسجيل رحلة</button></div>'));

    root.appendChild(UI.el('<div class="kpi-row">' +
      UI.stat('حجم الأسطول', KX.num(vehicles.length), 'c-cyan', active + ' في مهمة الآن') +
      UI.stat('إيراد الرحلات هذا الشهر', KX.money(revM), 'c-green', tripsM.length + ' رحلة') +
      UI.stat('تكاليف التشغيل (وقود+صيانة)', KX.money(KX.round2(fuelM + maintM)), 'c-amber') +
      UI.stat('صافي تشغيل الأسطول', KX.money(KX.round2(revM - costM - fuelM - maintM)), revM - costM - fuelM - maintM >= 0 ? 'c-green' : 'c-red', 'شهر ' + month) +
      '</div>'));

    const byVehicle = {};
    fuel.forEach(function (f) { byVehicle[f.plate] = (byVehicle[f.plate] || 0) + f.amount; });
    const keys = Object.keys(byVehicle).slice(0, 8);
    if (keys.length) {
      root.appendChild(UI.el('<div class="card"><div class="card-title">⛽ تكلفة الوقود التراكمية لكل مركبة</div>' +
        UI.chart.bar(keys.map(function (k) { return k.length > 10 ? k.slice(0, 9) + '…' : k; }),
          [{ label: 'تكلفة الوقود', color: '#d97706', data: keys.map(function (k) { return KX.round2(byVehicle[k]); }) }]) + '</div>'));
    }

    const stColors = { 'متاحة': 'green', 'في مهمة': 'blue', 'صيانة': 'amber', 'خارج الخدمة': 'red' };
    root.appendChild(UI.el('<div class="card"><div class="card-title">🚙 حالة المركبات</div>' + UI.table({
      columns: [
        { label: 'الرقم', key: 'plate', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
        { label: 'النوع', key: 'type' },
        { label: 'الموديل', key: 'model' },
        { label: 'العداد', key: 'odometer', fmt: function (v) { return KX.num(v) + ' كم'; }, cls: 'num' },
        { label: 'السائق', key: 'driverName', fmt: function (v) { return KX.esc(v || '—'); } },
        { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, stColors[v] || 'gray'); } },
        { label: 'إجراء', fmt: function (v, r) { return '<button class="btn btn-outline btn-sm" data-go2="fleet_vehicles">إدارة</button>'; } }
      ],
      rows: vehicles, emptyMsg: 'لا توجد مركبات — أضف أول مركبة من شاشة المركبات'
    }) + '</div>'));
    root.querySelectorAll('[data-go]').forEach(function (el) { el.onclick = function () { KX.App.navigate(el.getAttribute('data-go')); }; });
    root.querySelectorAll('[data-go2]').forEach(function (el) { el.onclick = function () { KX.App.navigate('fleet_vehicles'); }; });
  };

  PAGES.fleet_vehicles = async function (root) {
    const [vehicles, drivers] = await Promise.all([KX.DB.all('vehicles'), KX.DB.all('drivers')]);
    root.appendChild(UI.pageHeader('المركبات', '🚙', 'سجل الأسطول الكامل — الرقم، النوع، العداد، السائق والحالة',
      '<button class="btn btn-primary" id="vAdd">+ مركبة جديدة</button>'));

    const stColors = { 'متاحة': 'green', 'في مهمة': 'blue', 'صيانة': 'amber', 'خارج الخدمة': 'red' };
    root.appendChild(UI.el('<div class="card">' + UI.table({
      columns: [
        { label: 'الرقم', key: 'plate', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
        { label: 'النوع', key: 'type' },
        { label: 'الموديل / اللون', fmt: function (v, r) { return KX.esc([r.model, r.color].filter(Boolean).join(' — ') || '—'); } },
        { label: 'العداد', key: 'odometer', fmt: function (v) { return KX.num(v || 0) + ' كم'; }, cls: 'num' },
        { label: 'السائق', key: 'driverName', fmt: function (v) { return KX.esc(v || '—'); } },
        { label: 'الحالة', key: 'status', fmt: function (v) { return UI.badge(v, stColors[v] || 'gray'); } },
        { label: 'إجراء', fmt: function (v, r) { return '<button class="btn btn-outline btn-sm" data-ed="' + r.id + '">تعديل</button> <button class="btn btn-danger-soft btn-sm" data-del="' + r.id + '">حذف</button>'; } }
      ],
      rows: vehicles, emptyMsg: 'لا توجد مركبات'
    }) + '</div>'));

    function form(existing) {
      return UI.formModal({
        title: existing ? 'تعديل مركبة: ' + existing.plate : 'إضافة مركبة جديدة',
        fields: [
          { name: 'plate', label: 'رقم اللوحة', required: true, value: existing ? existing.plate : '' },
          { name: 'type', label: 'النوع (تاكسي / نقل ثقيل / دباب...)', required: true, value: existing ? existing.type : '' },
          { name: 'model', label: 'الموديل', value: existing ? existing.model : '' },
          { name: 'color', label: 'اللون', value: existing ? existing.color : '' },
          { name: 'odometer', label: 'عداد الكيلومترات', type: 'number', min: 0, value: existing ? existing.odometer : 0 },
          { name: 'driverId', label: 'السائق', type: 'select', options: [{ value: '', label: '— بدون —' }].concat(drivers.map(function (d) { return { value: d.id, label: d.name }; })), value: existing ? existing.driverId : '' },
          { name: 'status', label: 'الحالة', type: 'select', options: ['متاحة', 'في مهمة', 'صيانة', 'خارج الخدمة'], value: existing ? existing.status : 'متاحة' }
        ],
        submitLabel: 'حفظ المركبة',
        onSubmit: async function (v) {
          const drv = v.driverId ? drivers.find(function (d) { return d.id === v.driverId; }) : null;
          await KX.DB.put('vehicles', {
            id: existing ? existing.id : KX.uid('vh'),
            plate: v.plate, type: v.type, model: v.model, color: v.color,
            odometer: v.odometer || 0, driverId: v.driverId || null, driverName: drv ? drv.name : '',
            status: v.status, createdAt: existing ? existing.createdAt : KX.now()
          });
          await KX.DB.audit('vehicle_save', 'حفظ مركبة ' + v.plate);
          UI.toast('تم حفظ المركبة', 'success');
          KX.App.refresh();
        }
      });
    }
    document.getElementById('vAdd').onclick = function () { form(null); };
    root.querySelectorAll('[data-ed]').forEach(function (b) {
      b.onclick = function () { form(vehicles.find(function (v) { return v.id === b.getAttribute('data-ed'); })); };
    });
    root.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = async function () {
        if (!(await UI.confirm('حذف المركبة؟', { danger: true }))) return;
        await KX.DB.del('vehicles', b.getAttribute('data-del'));
        UI.toast('تم الحذف', 'success');
        KX.App.refresh();
      };
    });
  };

  PAGES.fleet_drivers = async function (root) {
    const drivers = await KX.DB.all('drivers');
    root.appendChild(UI.pageHeader('السائقون', '🪪', 'قاعدة بيانات السائقين ورخصهم',
      '<button class="btn btn-primary" id="dAdd">+ سائق جديد</button>'));
    root.appendChild(UI.el('<div class="card">' + UI.table({
      columns: [
        { label: 'الاسم', key: 'name', fmt: function (v) { return '<b>' + KX.esc(v) + '</b>'; } },
        { label: 'الهاتف', key: 'phone', fmt: function (v) { return '<span dir="ltr">' + KX.esc(v || '—') + '</span>'; } },
        { label: 'نوع الرخصة', key: 'license', fmt: function (v) { return UI.badge(v || '—', 'blue'); } },
        { label: 'انتهاء الرخصة', key: 'licenseExp', fmt: function (v) { return v ? KX.dateAr(v) : '—'; } },
        { label: 'النقاط/السلوك', key: 'score', fmt: function (v) { return UI.badge((v || 100) + ' / 100', (v || 100) >= 80 ? 'green' : 'amber'); }, cls: 'num' },
        { label: 'إجراء', fmt: function (v, r) { return '<button class="btn btn-danger-soft btn-sm" data-del="' + r.id + '">حذف</button>'; } }
      ],
      rows: drivers, emptyMsg: 'لا يوجد سائقون'
    }) + '</div>'));

    document.getElementById('dAdd').onclick = async function () {
      await UI.formModal({
        title: 'إضافة سائق جديد',
        fields: [
          { name: 'name', label: 'الاسم الكامل', required: true },
          { name: 'phone', label: 'الهاتف' },
          { name: 'license', label: 'نوع الرخصة', type: 'select', options: ['درجة أولى', 'درجة ثانية', 'درجة ثالثة', 'درجة عامة', 'موتوسيكل'] },
          { name: 'licenseExp', label: 'انتهاء الرخصة', type: 'date' }
        ],
        submitLabel: 'حفظ',
        onSubmit: async function (v) {
          await KX.DB.put('drivers', { id: KX.uid('dr'), name: v.name, phone: v.phone, license: v.license, licenseExp: v.licenseExp, score: 100, createdAt: KX.now() });
          UI.toast('تم حفظ السائق', 'success');
          KX.App.refresh();
        }
      });
    };
    root.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = async function () {
        if (!(await UI.confirm('حذف السائق؟', { danger: true }))) return;
        await KX.DB.del('drivers', b.getAttribute('data-del'));
        KX.App.refresh();
      };
    });
  };

  PAGES.fleet_trips = async function (root) {
    const [trips, vehicles] = await Promise.all([KX.DB.all('trips'), KX.DB.all('vehicles')]);
    root.appendChild(UI.pageHeader('الرحلات والمشاوير', '🗺️', 'كل حركة المركبات: من — إلى — كيلومترات — إيراد — تكلفة',
      '<button class="btn btn-primary" id="tAdd">+ رحلة جديدة</button>'));
    root.appendChild(UI.el('<div class="card">' + UI.table({
      columns: [
        { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
        { label: 'المركبة', key: 'plate', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
        { label: 'السائق', key: 'driverName' },
        { label: 'من ← إلى', fmt: function (v, r) { return KX.esc(r.fromTo || '—'); } },
        { label: 'كم', key: 'km', fmt: function (v) { return KX.num(v); }, cls: 'num' },
        { label: 'الإيراد', key: 'revenue', fmt: function (v) { return KX.money(v); }, cls: 'num' },
        { label: 'التكلفة', key: 'cost', fmt: function (v) { return KX.money(v); }, cls: 'num' },
        { label: 'الربح', fmt: function (v, r) { const p = KX.round2((r.revenue || 0) - (r.cost || 0)); return '<b class="' + (p >= 0 ? 'text-green' : 'text-red') + '">' + KX.money(p) + '</b>'; }, cls: 'num' },
        { label: '', fmt: function (v, r) { return '<button class="btn btn-danger-soft btn-sm" data-del="' + r.id + '">حذف</button>'; } }
      ],
      rows: trips.sort(function (a, b) { return b.date.localeCompare(a.date); }), emptyMsg: 'لا توجد رحلات — سجل أول رحلة'
    }) + '</div>'));

    document.getElementById('tAdd').onclick = async function () {
      if (!vehicles.length) return UI.toast('أضف مركبات أولاً من شاشة المركبات', 'warn');
      await UI.formModal({
        title: 'تسجيل رحلة / مشوار',
        wide: true,
        fields: [
          { name: 'vehicleId', label: 'المركبة', type: 'select', required: true, options: vehicles.map(function (v) { return { value: v.id, label: v.plate + ' — ' + v.type }; }) },
          { name: 'date', label: 'التاريخ', type: 'date', required: true, value: KX.today() },
          { name: 'fromPlace', label: 'من (المكان)', required: true },
          { name: 'toPlace', label: 'إلى (المكان)', required: true },
          { name: 'km', label: 'الكيلومترات', type: 'number', min: 0, value: 0 },
          { name: 'revenue', label: 'إيراد الرحلة', type: 'number', min: 0, step: 0.01, value: 0 },
          { name: 'cost', label: 'تكلفة الرحلة (سائق/إتاوة)', type: 'number', min: 0, step: 0.01, value: 0 },
          { name: 'note', label: 'ملاحظات' }
        ],
        submitLabel: 'حفظ الرحلة',
        onSubmit: async function (v) {
          const veh = vehicles.find(function (x) { return x.id === v.vehicleId; });
          await KX.DB.put('trips', {
            id: KX.uid('tp'), vehicleId: veh.id, plate: veh.plate, driverName: veh.driverName || '',
            date: v.date, fromTo: v.fromPlace + ' ← ' + v.toPlace, km: v.km || 0,
            revenue: v.revenue || 0, cost: v.cost || 0, note: v.note || '', createdAt: KX.now()
          });
          if (v.km) {
            veh.odometer = KX.round2((veh.odometer || 0) + Number(v.km));
            veh.status = 'متاحة';
            await KX.DB.put('vehicles', veh);
          }
          await KX.DB.audit('fleet_trip', 'رحلة ' + veh.plate + ': ' + v.fromPlace + ' ← ' + v.toPlace);
          UI.toast('تم حفظ الرحلة وتحديث العداد', 'success');
          KX.App.refresh();
        }
      });
    };
    root.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = async function () {
        if (!(await UI.confirm('حذف الرحلة؟', { danger: true }))) return;
        await KX.DB.del('trips', b.getAttribute('data-del'));
        KX.App.refresh();
      };
    });
  };

  PAGES.fleet_costs = async function (root) {
    const [vehicles, fuel, maint] = await Promise.all([KX.DB.all('vehicles'), KX.DB.all('fuel'), KX.DB.all('maint')]);
    const treasuries = (await KX.DB.all('treasuries')).filter(function (t) { return t.active !== false; });
    root.appendChild(UI.pageHeader('الوقود والصيانة', '⛽', 'تكاليف التشغيل الفعلية للأسطول — كل مصروف يُرحَّل للمحاسبة تلقائياً'));

    const tabs = UI.el('<div class="tabs">' +
      '<button class="tab-btn active" data-t="fuel">⛽ الوقود</button>' +
      '<button class="tab-btn" data-t="maint">🔧 الصيانة والإصلاحات</button>' +
      '</div><div id="fcPane"></div>');
    root.appendChild(tabs);
    const pane = tabs.querySelector('#fcPane');
    tabs.querySelectorAll('.tab-btn').forEach(function (b) {
      b.onclick = function () {
        tabs.querySelectorAll('.tab-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        loadTab(b.getAttribute('data-t'));
      };
    });

    async function loadTab(t) {
      pane.innerHTML = '';
      const isFuel = t === 'fuel';
      const rows = (isFuel ? fuel : maint).sort(function (a, b) { return b.date.localeCompare(a.date); });
      const total = KX.sum(rows.map(function (r) { return isFuel ? r.amount : r.cost; }));
      pane.appendChild(UI.el('<div class="kpi-row">' + UI.stat(isFuel ? 'إجمالي الوقود' : 'إجمالي الصيانة', KX.money(total), 'c-amber', rows.length + ' حركة') + '</div>'));
      pane.appendChild(UI.el('<div class="card"><div class="card-title">' + (isFuel ? 'سجل الوقود' : 'سجل الصيانة') +
        ' <button class="btn btn-primary btn-sm" id="fcAdd">+ إضافة</button></div>' + UI.table({
          columns: [
            { label: 'التاريخ', key: 'date', fmt: function (v) { return KX.dateAr(v); } },
            { label: 'المركبة', key: 'plate', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } }
          ].concat(isFuel ? [
            { label: 'اللترات', key: 'liters', fmt: function (v) { return KX.fmt(v); }, cls: 'num' },
            { label: 'سعر اللتر', key: 'price', fmt: function (v) { return KX.money(v); }, cls: 'num' },
            { label: 'القيمة', key: 'amount', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' }
          ] : [
            { label: 'نوع الصيانة', key: 'kind' },
            { label: 'القيمة', key: 'cost', fmt: function (v) { return '<b>' + KX.money(v) + '</b>'; }, cls: 'num' },
            { label: 'المصنع/الورشة', key: 'vendor', fmt: function (v) { return KX.esc(v || '—'); } }
          ]).concat([{ label: 'المرجع المحاسبي', key: 'ref', fmt: function (v) { return '<span class="mono">' + KX.esc(v || '—') + '</span>'; } }]),
          rows: rows, emptyMsg: isFuel ? 'لا توجد حركات وقود' : 'لا توجد حركات صيانة'
        }) + '</div>'));

      document.getElementById('fcAdd').onclick = async function () {
        if (!vehicles.length) return UI.toast('أضف مركبات أولاً', 'warn');
        await UI.formModal({
          title: isFuel ? 'إضافة وقود' : 'إضافة صيانة',
          wide: true,
          fields: [
            { name: 'vehicleId', label: 'المركبة', type: 'select', required: true, options: vehicles.map(function (v) { return { value: v.id, label: v.plate + ' — ' + v.type }; }) },
            { name: 'date', label: 'التاريخ', type: 'date', required: true, value: KX.today() }
          ].concat(isFuel ? [
            { name: 'liters', label: 'اللترات', type: 'number', required: true, min: 0.01, step: 0.01 },
            { name: 'price', label: 'سعر اللتر', type: 'number', required: true, min: 0, step: 0.01 }
          ] : [
            { name: 'kind', label: 'نوع الصيانة', required: true, hint: 'زيت / فرامل / إطارات / كهرباء...' },
            { name: 'cost', label: 'القيمة', type: 'number', required: true, min: 0, step: 0.01 },
            { name: 'vendor', label: 'المصنع / الورشة' }
          ]).concat([
            { name: 'treasuryId', label: 'صُرف من', type: 'select', required: true, options: treasuries.map(function (tr) { return { value: tr.id, label: tr.name + ' (' + KX.fmt(tr.balance) + ')' }; }) },
            { name: 'note', label: 'ملاحظة' }
          ]),
          submitLabel: 'حفظ وترحيل للمحاسبة',
          onSubmit: async function (v) {
            const veh = vehicles.find(function (x) { return x.id === v.vehicleId; });
            const amount = isFuel ? KX.round2(v.liters * v.price) : v.cost;
            const ref = await Fleet.postCost({
              date: v.date, amount: amount, treasuryId: v.treasuryId,
              plate: veh.plate, note: (isFuel ? 'وقود ' + v.liters + ' لتر — ' : 'صيانة: ' + v.kind + ' — ') + veh.plate
            });
            if (isFuel) {
              await KX.DB.put('fuel', { id: KX.uid('fl'), vehicleId: veh.id, plate: veh.plate, date: v.date, liters: v.liters, price: v.price, amount: amount, ref: ref, createdAt: KX.now() });
            } else {
              await KX.DB.put('maint', { id: KX.uid('mt'), vehicleId: veh.id, plate: veh.plate, date: v.date, kind: v.kind, cost: v.cost, vendor: v.vendor || '', ref: ref, createdAt: KX.now() });
              veh.status = 'متاحة';
              await KX.DB.put('vehicles', veh);
            }
            UI.toast('تم الحفظ وترحيل المصروف (' + ref + ')', 'success');
            KX.App.refresh();
          }
        });
      };
    }
    loadTab('fuel');
  };
})();
