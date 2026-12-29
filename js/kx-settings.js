/* =========================================================
   Korvexa Cloud ERP v9 — kx-settings.js
   Company info, taxes & numbering, payment methods,
   users & roles management, security, backup/restore,
   audit log, demo data tools.
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const PAGES = KX.pages;
  const UI = KX.UI;

  PAGES.settings = async function (root) {
    const s = await KX.DB.getSettings();
    root.appendChild(UI.pageHeader('إعدادات النظام', '⚙️', 'بيانات الشركة، الضرائب والترقيم، المستخدمون، النسخ الاحتياطي وسجل التدقيق'));

    const tabs = UI.el('<div><div class="tabs">' +
      '<button class="tab-btn active" data-t="company">🏢 الشركة</button>' +
      '<button class="tab-btn" data-t="tax">🧾 الضرائب والترقيم</button>' +
      '<button class="tab-btn" data-t="branches">🏬 الفروع</button>' +
      '<button class="tab-btn" data-t="subs">💳 الاشتراك والخطة</button>' +
      '<button class="tab-btn" data-t="users">👤 المستخدمون والأدوار</button>' +
      '<button class="tab-btn" data-t="security">🔐 أمان حسابي</button>' +
      '<button class="tab-btn" data-t="backup">💾 النسخ الاحتياطي</button>' +
      '<button class="tab-btn" data-t="audit">📋 سجل التدقيق</button>' +
      '<button class="tab-btn" data-t="about">ℹ️ حول النظام</button>' +
      '</div><div id="setPane"></div></div>');
    root.appendChild(tabs);

    const pane = tabs.querySelector('#setPane');
    tabs.querySelectorAll('.tab-btn').forEach(function (b) {
      b.onclick = function () {
        tabs.querySelectorAll('.tab-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        loadTab(b.getAttribute('data-t'));
      };
    });

    async function loadTab(t) {
      pane.innerHTML = '';
      if (t === 'company') return tabCompany(pane);
      if (t === 'tax') return tabTax(pane);
      if (t === 'branches') return tabBranches(pane);
      if (t === 'subs') return tabSubs(pane);
      if (t === 'users') return tabUsers(pane);
      if (t === 'security') return tabSecurity(pane);
      if (t === 'backup') return tabBackup(pane);
      if (t === 'audit') return tabAudit(pane);
      if (t === 'about') return tabAbout(pane);
    }

    /* ---------- v10: Branches tab ---------- */
    async function tabBranches(pane) {
      const rows = await KX.DB.all('branches');
      const limits = KX.tenant && KX.tenant.limits ? KX.tenant.limits : null;
      const card = UI.el('<div class="card"><div class="card-title">الفروع والمنافذ — تعدد الفروع حسب الخطة' +
        (limits ? ' <span class="badge blue">حد خطتك: ' + limits.branches + ' فرع</span>' : '') +
        '<button class="btn btn-primary btn-sm" id="brAdd">+ فرع جديد</button></div>' +
        UI.table({
          columns: [
            { label: 'الكود', key: 'code', fmt: function (v) { return '<b class="mono">' + KX.esc(v) + '</b>'; } },
            { label: 'الاسم', key: 'name', fmt: function (v, r) { return '<b>' + KX.esc(v) + '</b>' + (r.id === 'br_main' ? ' <span class="badge blue">الرئيسي</span>' : ''); } },
            { label: 'الهاتف', key: 'phone', fmt: function (v) { return KX.esc(v || '—'); } },
            { label: 'العنوان', key: 'address', fmt: function (v) { return KX.esc(v || '—'); } },
            { label: 'إجراء', fmt: function (v, r) { return r.id === 'br_main' ? '—' : '<button class="btn btn-danger-soft btn-sm" data-bdel="' + r.id + '">حذف</button>'; } }
          ],
          rows: rows, emptyMsg: 'لا توجد فروع'
        }) +
        '<div class="form-hint" style="margin-top:10px;">كل فاتورة مبيعات/شراء تُسجل على الفرع المختار من شريط الأعلى، وتقارير المقارنة بين الفروع تعتمد عليها.</div></div>');
      pane.appendChild(card);
      document.getElementById('brAdd').onclick = async function () {
        if (limits && !limits.trial && rows.length >= limits.branches) {
          return UI.toast('وصلت للحد الأقصى للفروع في خطتك (' + limits.branches + ') — اطلب ترقية الاشتراك', 'warn');
        }
        await UI.formModal({
          title: 'إضافة فرع جديد',
          fields: [
            { name: 'name', label: 'اسم الفرع', required: true, hint: 'مثال: فرع مدينة نصر' },
            { name: 'phone', label: 'هاتف الفرع' },
            { name: 'address', label: 'العنوان' }
          ],
          submitLabel: 'حفظ الفرع',
          onSubmit: async function (v) {
            const seq = await KX.DB.nextNo('branch');
            await KX.DB.put('branches', { id: KX.uid('br'), code: 'BR-' + String(100 + seq), name: v.name, phone: v.phone || '', address: v.address || '', active: true, createdAt: KX.now() });
            await KX.DB.audit('branch_create', 'فرع جديد: ' + v.name);
            UI.toast('تم إضافة الفرع', 'success');
            KX.App.refresh();
          }
        });
      };
      pane.querySelectorAll('[data-bdel]').forEach(function (b) {
        b.onclick = async function () {
          if (!(await UI.confirm('حذف الفرع؟ الفواتير المسجلة عليه ستبقى محفوظة باسمه', { danger: true }))) return;
          await KX.DB.del('branches', b.getAttribute('data-bdel'));
          UI.toast('تم الحذف', 'success');
          KX.App.refresh();
        };
      });
    }

    /* ---------- v10: Subscription tab ---------- */
    async function tabSubs(pane) {
      const t = KX.tenant;
      if (!t) {
        pane.appendChild(UI.el('<div class="alert-box ok" style="display:block;">هذه النسخة تعمل محلياً بدون ربط بمنصة Korvexa السحابية — افتح حساب مشترك من صفحة تسجيل الدخول لتفعيل لوحة الاشتراك.</div>'));
        return;
      }
      const st = KX.SAAS.status(t);
      const plan = KX.SAAS.plan(t.planId);
      const sector = KX.SAAS.sector(t.sectorId);
      const users = await KX.DB.all('users');
      const branches = await KX.DB.all('branches');
      const mods = (t.limits.modules || KX.MODULES);
      pane.appendChild(UI.el('<div class="kpi-row">' +
        UI.stat('كود المنشأة', '<span class="mono">' + t.code + '</span>', 'c-cyan', 'استخدمه في تسجيل الدخول') +
        UI.stat('الخطة الحالية', plan.name, '', '$' + KX.fmt(t.subscription.monthlyUSD) + '/شهر (بمضاعف القطاع)') +
        UI.stat('حالة الاشتراك', UI.badge(st.st, st.cls), '', 'ينتهي ' + KX.dateAr(t.subscription.endsAt)) +
        UI.stat('القطاع المسجل', sector.icon + ' ' + sector.name, '', 'مضاعف ×' + sector.mult.toFixed(2)) +
        '</div>'));
      pane.appendChild(UI.el('<div class="card"><div class="card-title">📊 الاستخدام مقابل حدود الخطة</div>' + UI.table({
        columns: [
          { label: 'البند', key: 'k' },
          { label: 'المستخدم', key: 'used', fmt: function (v) { return '<b>' + v + '</b>'; }, cls: 'num' },
          { label: 'الحد', key: 'lim', fmt: function (v) { return String(v); }, cls: 'num' },
          { label: 'الحالة', fmt: function (v, r) { return UI.badge('ضمن النظام', 'green'); } }
        ],
        rows: [
          { k: 'المستخدمون', used: users.filter(function (u) { return u.active !== false; }).length, lim: t.limits.users },
          { k: 'الفروع', used: branches.length, lim: t.limits.branches },
          { k: 'الموقع الإلكتروني', used: t.subscription.siteAddon ? 'مفعّل (+$5/شهر)' : 'غير مفعّل', lim: 'إضافة اختيارية' }
        ]
      }) + '</div>'));
      pane.appendChild(UI.el('<div class="card"><div class="card-title">🧩 الوحدات المشمولة في خطتك</div><div class="flex-row">' +
        mods.map(function (m) { return '<span class="badge green">✔ ' + (KX.MODULE_NAMES[m] || m) + '</span>'; }).join(' ') +
        '</div><div class="form-hint" style="margin-top:10px;">الوحدات غير المشمولة مخفية من القائمة الجانبية — الترقية تتم من مالك المنصة وتفعّلها فوراً.</div></div>'));
    }

    /* ---------- Company tab ---------- */
    async function tabCompany(pane) {
      const s = await KX.DB.getSettings();
      const logoSrc = s.logoData || 'assets/logo-full.png';
      const card = UI.el('<div class="card"><div class="card-title">بيانات المنشأة</div><div class="form-grid">' +
        '<div class="form-group"><label>اسم الشركة</label><input class="form-control" id="cName" value="' + KX.esc(s.companyName) + '"></div>' +
        '<div class="form-group"><label>الهاتف</label><input class="form-control" id="cPhone" value="' + KX.esc(s.phone) + '"></div>' +
        '<div class="form-group"><label>البريد الإلكتروني</label><input class="form-control" id="cEmail" value="' + KX.esc(s.email) + '"></div>' +
        '<div class="form-group"><label>الرقم الضريبي</label><input class="form-control" id="cTaxNo" value="' + KX.esc(s.taxNo) + '"></div>' +
        '<div class="form-group" style="grid-column:1/-1;"><label>العنوان</label><input class="form-control" id="cAddr" value="' + KX.esc(s.address) + '"></div>' +
        '<div class="form-group"><label>العملة</label><input class="form-control" id="cCur" value="' + KX.esc(s.currency) + '"></div>' +
        '<div class="form-group"><label>ملاحظة أسفل المستندات المطبوعة</label><input class="form-control" id="cFoot" value="' + KX.esc(s.printCfg.footerNote || '') + '"></div>' +
        '</div>' +
        '<div class="card-title" style="margin-top:18px;">شعار الشركة (يظهر في الواجهة والمستندات المطبوعة)</div>' +
        '<div class="flex-row"><img src="' + logoSrc + '" alt="logo" style="height:64px;background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:6px;">' +
        '<input type="file" id="cLogo" accept="image/*" style="display:none;"><button class="btn btn-outline" id="cLogoBtn">📁 تغيير الشعار</button>' +
        (s.logoData ? '<button class="btn btn-danger-soft" id="cLogoDel">إرجاع الشعار الأصلي</button>' : '') + '</div>' +
        '<div class="flex-row" style="margin-top:16px;"><button class="btn btn-primary" id="cSave">💾 حفظ بيانات الشركة</button></div></div>');
      pane.appendChild(card);

      document.getElementById('cLogoBtn').onclick = function () { document.getElementById('cLogo').click(); };
      document.getElementById('cLogo').onchange = function () {
        const f = this.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = function () {
          const img = new Image();
          img.onload = async function () {
            // downscale to max height 180 for performance
            const scale = Math.min(1, 180 / img.height);
            const cv = document.createElement('canvas');
            cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            const data = cv.toDataURL('image/png');
            await KX.DB.saveSettings({ logoData: data });
            UI.toast('تم تحديث الشعار', 'success');
            KX.App.refresh();
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(f);
      };
      const delBtn = document.getElementById('cLogoDel');
      if (delBtn) delBtn.onclick = async function () {
        await KX.DB.saveSettings({ logoData: '' });
        UI.toast('تم إرجاع الشعار الافتراضي', 'success');
        KX.App.refresh();
      };

      document.getElementById('cSave').onclick = async function () {
        await KX.DB.saveSettings({
          companyName: document.getElementById('cName').value.trim() || 'شركتي',
          phone: document.getElementById('cPhone').value.trim(),
          email: document.getElementById('cEmail').value.trim(),
          taxNo: document.getElementById('cTaxNo').value.trim(),
          address: document.getElementById('cAddr').value.trim(),
          currency: document.getElementById('cCur').value.trim() || 'ج.م',
          printCfg: Object.assign({}, s.printCfg, { footerNote: document.getElementById('cFoot').value })
        });
        UI.toast('تم حفظ بيانات الشركة', 'success');
        KX.App.refresh();
      };
    }

    /* ---------- Taxes & numbering tab ---------- */
    async function tabTax(pane) {
      const s = await KX.DB.getSettings();
      const prefRows = [
        ['invoice', 'فواتير المبيعات'], ['order', 'أوامر البيع'], ['quote', 'عروض الأسعار'],
        ['sret', 'مرتجعات المبيعات'], ['purchase', 'فواتير الشراء'], ['pret', 'مرتجعات الشراء'],
        ['voucher', 'سندات القبض/الصرف'], ['journal', 'قيود اليومية'], ['emp', 'ملفات الموظفين'], ['asset', 'الأصول الثابتة']
      ];
      const card = UI.el('<div class="card"><div class="card-title">الضرائب والسلوك التشغيلي</div><div class="form-grid">' +
        '<div class="form-group"><label>نسبة ض.ق.م الافتراضية %</label><input type="number" class="form-control" id="tRate" value="' + s.taxRate + '" min="0" max="100" step="0.5"></div>' +
        '<div class="form-group"><label>السماح بالبيع برصيد سالب</label><select class="form-control" id="tNeg"><option value="no"' + (s.allowNegativeStock ? '' : ' selected') + '>لا (ممنوع)</option><option value="yes"' + (s.allowNegativeStock ? ' selected' : '') + '>نعم (مسموح مع تحذير)</option></select></div>' +
        '<div class="form-group"><label>نسبة التأمينات الافتراضية %</label><input type="number" class="form-control" id="tIns" value="' + (s.insuranceRate || 0) + '" min="0" step="0.5"></div>' +
        '</div>' +
        '<div class="card-title" style="margin-top:18px;">الترقيم المتسلسل للمستندات</div>' +
        '<div class="form-grid">' + prefRows.map(function (r) {
          return '<div class="form-group"><label>' + r[1] + ' — البادئة</label><input class="form-control" data-pre="' + r[0] + '" value="' + KX.esc(s.prefixes[r[0]] || '') + '"></div>' +
            '<div class="form-group"><label>' + r[1] + ' — الرقم القادم</label><input type="number" class="form-control" data-seq="' + r[0] + '" value="' + (s.nextSeq[r[0]] || 1) + '" min="1"></div>';
        }).join('') + '</div>' +
        '<div class="flex-row" style="margin-top:16px;"><button class="btn btn-primary" id="tSave">💾 حفظ الإعدادات</button></div></div>');
      pane.appendChild(card);

      document.getElementById('tSave').onclick = async function () {
        const prefixes = {}, nextSeq = {};
        pane.querySelectorAll('[data-pre]').forEach(function (inp) { prefixes[inp.getAttribute('data-pre')] = inp.value.trim(); });
        pane.querySelectorAll('[data-seq]').forEach(function (inp) { nextSeq[inp.getAttribute('data-seq')] = Number(inp.value) || 1; });
        await KX.DB.saveSettings({
          taxRate: Number(document.getElementById('tRate').value) || 0,
          allowNegativeStock: document.getElementById('tNeg').value === 'yes',
          insuranceRate: Number(document.getElementById('tIns').value) || 0,
          prefixes: prefixes, nextSeq: nextSeq
        });
        UI.toast('تم حفظ إعدادات الضرائب والترقيم', 'success');
      };
    }

    /* ---------- Users tab ---------- */
    async function tabUsers(pane) {
      const isAdmin = KX.session && KX.session.role === 'admin';
      const users = await KX.DB.all('users');
      const card = UI.el('<div class="card"><div class="card-title">حسابات المستخدمين والصلاحيات' +
        (isAdmin ? '<button class="btn btn-primary btn-sm" id="uAdd">+ مستخدم جديد</button>' : '') + '</div>' +
        (isAdmin ? '' : '<div class="alert-box ok">أنت ترى هذه القائمة للقراءة فقط — إدارة المستخدمين لمدير النظام</div>') +
        '<div id="uTable"></div></div>');
      pane.appendChild(card);

      document.getElementById('uTable').innerHTML = UI.table({
        columns: [
          { label: 'المستخدم', key: 'username', fmt: function (v, r) { return '<b>' + KX.esc(v) + '</b><div class="form-hint">' + KX.esc(r.fullName || '') + '</div>'; } },
          { label: 'الدور', key: 'role', fmt: function (v) { return UI.badge(KX.ROLES[v] || v, v === 'admin' ? 'violet' : 'blue'); } },
          { label: 'الحالة', key: 'active', fmt: function (v, r) { return r.active === false ? UI.badge('موقوف', 'red') : UI.badge('نشط', 'green'); } },
          { label: 'آخر دخول', key: 'lastLogin', fmt: function (v) { return v ? KX.dateTimeAr(v) : '—'; } },
          { label: 'الحساب', key: 'createdAt', fmt: function (v) { return KX.dateAr(v); } },
          { label: 'إجراء', fmt: function (v, r) {
              if (!isAdmin) return '—';
              let h = '<button class="btn btn-outline btn-sm" data-rp="' + r.id + '">🔑 كلمة مرور</button> ';
              if (r.id !== KX.session.userId) {
                h += '<button class="btn btn-danger-soft btn-sm" data-tg="' + r.id + '">' + (r.active === false ? 'تنشيط' : 'إيقاف') + '</button>';
              }
              return h;
            } }
        ],
        rows: users, emptyMsg: 'لا يوجد مستخدمون'
      });

      if (isAdmin) {
        document.getElementById('uAdd').onclick = async function () {
          await UI.formModal({
            title: 'إضافة مستخدم جديد',
            fields: [
              { name: 'username', label: 'اسم المستخدم (إنجليزي)', type: 'text', required: true, hint: 'يُحفظ بأحرف صغيرة' },
              { name: 'fullName', label: 'الاسم الكامل', type: 'text' },
              { name: 'role', label: 'الدور والصلاحيات', type: 'select', required: true, options: Object.keys(KX.ROLES).map(function (k) { return { value: k, label: KX.ROLES[k] }; }) },
              { name: 'password', label: 'كلمة المرور', type: 'password', required: true, hint: '6 أحرف على الأقل — يُشفّر بـ PBKDF2' }
            ],
            submitLabel: 'إنشاء الحساب',
            onSubmit: async function (v) {
              await KX.Auth.createUser(v);
              UI.toast('تم إنشاء المستخدم', 'success');
              KX.App.refresh();
            }
          });
        };
        pane.querySelectorAll('[data-rp]').forEach(function (b) {
          b.onclick = async function () {
            const u = users.find(function (x) { return x.id === b.getAttribute('data-rp'); });
            await UI.formModal({
              title: 'تعيين كلمة مرور جديدة: ' + u.username,
              fields: [{ name: 'password', label: 'كلمة المرور الجديدة', type: 'password', required: true, hint: 'سيُطلب من المستخدم تغييرها عند الدخول إن أردت' }],
              submitLabel: 'تعيين',
              onSubmit: async function (v) {
                await KX.Auth.setPassword(u.id, v.password);
                UI.toast('تم تعيين كلمة المرور', 'success');
              }
            });
          };
        });
        pane.querySelectorAll('[data-tg]').forEach(function (b) {
          b.onclick = async function () {
            const u = users.find(function (x) { return x.id === b.getAttribute('data-tg'); });
            try {
              await KX.Auth.setUserActive(u.id, u.active === false);
              UI.toast('تم التحديث', 'success');
              KX.App.refresh();
            } catch (e) { UI.toast(e.message, 'error'); }
          };
        });
      }
    }

    /* ---------- Security tab ---------- */
    async function tabSecurity(pane) {
      const card = UI.el('<div class="card"><div class="card-title">تغيير كلمة المرور الخاصة بي</div>' +
        (KX.session && KX.session.mustChange ? '<div class="alert-box error">⚠️ ما زلت تستخدم كلمة المرور الافتراضية — غيّرها الآن لحماية بيانات شركتك</div>' : '') +
        '<div class="form-grid">' +
        '<div class="form-group"><label>كلمة المرور الحالية</label><input type="password" class="form-control" id="secOld"></div>' +
        '<div class="form-group"><label>كلمة المرور الجديدة</label><input type="password" class="form-control" id="secNew"></div>' +
        '<div class="form-group"><label>تأكيد الجديدة</label><input type="password" class="form-control" id="secNew2"></div>' +
        '</div><div class="flex-row" style="margin-top:14px;"><button class="btn btn-primary" id="secSave">🔐 تحديث كلمة المرور</button></div></div>');
      pane.appendChild(card);
      document.getElementById('secSave').onclick = async function () {
        const o = document.getElementById('secOld').value, n = document.getElementById('secNew').value, n2 = document.getElementById('secNew2').value;
        if (n !== n2) return UI.toast('كلمتا المرور غير متطابقتين', 'error');
        try {
          await KX.Auth.changeMyPassword(o, n);
          UI.toast('تم تحديث كلمة المرور بنجاح', 'success');
          pane.innerHTML = '';
          tabSecurity(pane);
        } catch (e) { UI.toast(e.message, 'error'); }
      };
    }

    /* ---------- Backup tab ---------- */
    async function tabBackup(pane) {
      const isAdmin = KX.session && KX.session.role === 'admin';
      const card = UI.el('<div class="card"><div class="card-title">النسخ الاحتياطي واستعادة البيانات</div>' +
        '<p style="font-weight:600;color:var(--muted);font-size:.84rem;margin-bottom:14px;">نزّل نسخة كاملة من قاعدة البيانات (جميع الجداول) كملف JSON واحتفظ بها — أو استعدها على أي جهاز آخر ليعمل النظام بنفس البيانات فوراً.</p>' +
        '<div class="flex-row">' +
        '<button class="btn btn-primary" id="bkExport">⬇️ تنزيل نسخة احتياطية كاملة</button>' +
        (isAdmin ? '<input type="file" id="bkImport" accept=".json" style="display:none;"><button class="btn btn-outline" id="bkImportBtn">⬆️ استعادة من ملف</button>' : '') +
        '</div>' +
        (isAdmin ? '<div class="card-title" style="margin-top:22px;">أدوات البيانات (لمدير النظام فقط)</div><div class="flex-row">' +
          '<button class="btn btn-outline" id="bkDemo">🧪 توليد بيانات تجريبية واقعية</button>' +
          '<button class="btn btn-danger-soft" id="bkWipe">🧹 تفريغ البيانات الحركية (الاحتفاظ بالأساسيات)</button>' +
          '<button class="btn btn-red" id="bkReset">💣 إعادة تعيين كاملة للنظام</button></div>' : '') +
        '</div>');
      pane.appendChild(card);

      document.getElementById('bkExport').onclick = async function () {
        const data = await KX.DB.backup();
        UI.download('korvexa-backup-' + KX.today() + '.json', JSON.stringify(data, null, 2), 'application/json');
        UI.toast('تم تنزيل النسخة الاحتياطية', 'success');
      };

      if (isAdmin) {
        document.getElementById('bkImportBtn').onclick = function () { document.getElementById('bkImport').click(); };
        document.getElementById('bkImport').onchange = function () {
          const f = this.files[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = async function () {
            try {
              const data = JSON.parse(reader.result);
              const ok = await UI.confirm('استعادة النسخة ستحل محل كل البيانات الحالية (' + data.exportedAt ? 'نسخة بتاريخ ' + KX.dateTimeAr(data.exportedAt) : 'ملف' + '). هل أنت متأكد؟', { danger: true });
              if (!ok) return;
              await KX.DB.restore(data);
              UI.toast('تمت الاستعادة بنجاح — أعد الدخول إذا لزم', 'success');
              setTimeout(function () { window.location.reload(); }, 800);
            } catch (e) { UI.toast('فشل الاستعادة: ' + e.message, 'error'); }
          };
          reader.readAsText(f);
        };

        document.getElementById('bkDemo').onclick = async function () {
          const ok = await UI.confirm('سيتم توليد بيانات تجريبية واقعية (عملاء، أصناف، فاتورة شراء وبيع، موظفين، قيد افتتاحي). متابعة؟');
          if (!ok) return;
          await KX.DB.seedDemo();
          UI.toast('تم توليد البيانات التجريبية', 'success');
          KX.App.refresh();
        };

        document.getElementById('bkWipe').onclick = async function () {
          const ok = await UI.confirm('تفريغ كل الحركات (فواتير، قيود، سندات، حركات مخزون، حضور، رواتب) مع الاحتفاظ بالحسابات والأصناف والعملاء؟', { danger: true });
          if (!ok) return;
          await KX.DB.wipeTransactions();
          UI.toast('تم تفريغ البيانات الحركية — النظام جاهز لبدء تشغيل حقيقي', 'success');
          KX.App.refresh();
        };

        document.getElementById('bkReset').onclick = async function () {
          const ok = await UI.confirm('إعادة تعيين كاملة: ستُحذف كل البيانات ويبدأ النظام من الصفر (يُحتفظ بحساب admin). هذا إجراء لا يمكن التراجع عنه!', { danger: true });
          if (!ok) return;
          const ok2 = await UI.confirm('تأكيد أخير: اكتب تأكيد في رسالة المتصفح. متابعة؟', { danger: true });
          if (!ok2) return;
          const stores = ['accounts', 'journal', 'vouchers', 'partners', 'categories', 'warehouses', 'treasuries', 'products', 'stockMoves', 'stockLevels', 'salesDocs', 'purchases', 'expenses', 'assets', 'employees', 'attendance', 'leaves', 'payrollRuns', 'settings', 'counters'];
          for (const st of stores) await KX.DB.clear(st);
          await KX.DB.seed();
          UI.toast('تمت إعادة التعيين — جارٍ تحديث الصفحة', 'success');
          setTimeout(function () { window.location.reload(); }, 800);
        };
      }
    }

    /* ---------- Audit tab ---------- */
    async function tabAudit(pane) {
      const rows = (await KX.DB.all('audit')).sort(function (a, b) { return b.ts.localeCompare(a.ts); });
      const card = UI.el('<div class="card"><div class="card-title">سجل التدقيق (آخر 300 عملية)</div><div id="auTable"></div></div>');
      pane.appendChild(card);
      document.getElementById('auTable').innerHTML = UI.table({
        columns: [
          { label: 'الوقت', key: 'ts', fmt: function (v) { return KX.dateTimeAr(v); } },
          { label: 'المستخدم', key: 'username', fmt: function (v) { return '<b>' + KX.esc(v) + '</b>'; } },
          { label: 'الإجراء', key: 'action', fmt: function (v) { return UI.badge(v, 'blue'); } },
          { label: 'التفاصيل', key: 'detail', fmt: function (v) { return KX.esc(v || '—'); } }
        ],
        rows: rows.slice(0, 300), emptyMsg: 'السجل فارغ'
      });
    }

    /* ---------- About tab ---------- */
    async function tabAbout(pane) {
      const s = await KX.DB.getSettings();
      const counts = {};
      const storeNames = ['journal', 'salesDocs', 'purchases', 'products', 'partners', 'employees'];
      for (const st of storeNames) counts[st] = (await KX.DB.all(st)).length;
      const card = UI.el('<div class="card" style="text-align:center;">' +
        '<img src="' + (s.logoData || 'assets/logo-full.png') + '" alt="Korvexa" style="height:90px;">' +
        '<h2 style="font-weight:900;margin-top:10px;">Korvexa Cloud ERP</h2>' +
        '<div class="form-hint">الإصدار ' + KX.VERSION + ' — منصة إدارة الأعمال السحابية المتكاملة</div>' +
        '<div class="kpi-row" style="margin-top:18px;">' +
        UI.stat('القيود المحاسبية', KX.num(counts.journal)) +
        UI.stat('مستندات البيع', KX.num(counts.salesDocs)) +
        UI.stat('مستندات الشراء', KX.num(counts.purchases)) +
        UI.stat('الأصناف', KX.num(counts.products)) +
        UI.stat('العملاء والموردون', KX.num(counts.partners)) +
        UI.stat('الموظفون', KX.num(counts.employees)) +
        '</div>' +
        '<div style="margin-top:14px;max-width:640px;margin-inline:auto;text-align:start;">' +
        '<div class="card-title">مواصفات تقنية</div>' +
        UI.table({
          columns: [{ label: 'المكوّن', key: 'k' }, { label: 'التفاصيل', key: 'v' }],
          rows: [
            { k: 'قاعدة البيانات', v: 'IndexedDB حقيقية — مخزنات منفصلة، فهارس، معاملات ذرية (Atomic Transactions)' },
            { k: 'أمان الدخول', v: 'مصادقة PBKDF2-HMAC-SHA256 بـ 120,000 دورة + Salt عشوائي + قفل تلقائي بعد 5 محاولات' },
            { k: 'المحاسبة', v: 'قيد مزدوج مُتحقق التوازن، قيود عكسية فقط (لا تعديل على المرحّل)، دليل حسابات شجري' },
            { k: 'المخزون', v: 'تكلفة المتوسط المرجح WAC، مخازن متعددة، كارت صنف، جرد وتسويات' },
            { k: 'التقارير', v: '9 تقارير + قوائم مالية (ميزان مراجعة، دخل، ميزانية عمومية) مع تصدير CSV وطباعة' },
            { k: 'العمل بدون إنترنت', v: 'PWA كامل قابل للتثبيت على الجوال والحاسب ويعمل Offline' }
          ]
        }) + '</div></div>');
      pane.appendChild(card);
    }

    loadTab('company');
  };
})();
