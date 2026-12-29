  /* ============================================================
     PLATFORM OWNER CONSOLE (platform.html) — Live Supabase Cloud Control
     Includes Support PIN Impersonation + Tenant Management
     ============================================================ */
  SAAS.renderConsole = async function (root) {
    const UI = KX.UI;
    root.appendChild(UI.el(
      '<div class="page-header"><div><h2 class="page-title"><span class="t-ico">🛰️</span>لوحة تحكم مالك المنصة</h2>' +
      '<div class="page-desc">إدارة المشتركين، الدعم الفني المباشر، تفعيل الاشتراكات وترقية الباقات — Korvexa Cloud v14.3</div></div>' +
      '<div class="page-actions"><button class="btn btn-outline" id="ptLogout">خروج ⏻</button></div></div>'));

    const tabs = UI.el('<div><div class="tabs">' +
      '<button class="tab-btn active" data-t="cloud_tenants">☁️ المشتركون والدعم الفني</button>' +
      '<button class="tab-btn" data-t="plan">💳 الباقات والقطاعات</button>' +
      '<button class="tab-btn" data-t="set">⚙️ إعدادات مالك المنصة</button>' +
      '</div><div id="ptPane"></div></div>');
    root.appendChild(tabs);

    const pane = tabs.querySelector('#ptPane');
    tabs.querySelectorAll('.tab-btn').forEach(function (b) {
      b.onclick = function () {
        tabs.querySelectorAll('.tab-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        loadTab(b.getAttribute('data-t'));
      };
    });

    document.getElementById('ptLogout').onclick = function () {
      if (KX.Cloud) KX.Cloud.logoutUser();
      KX.Auth.logout();
    };

    async function loadTab(t) {
      pane.innerHTML = '';
      if (t === 'cloud_tenants') return tabCloudTenants(pane);
      if (t === 'plan') return tabPlans(pane);
      if (t === 'set') return tabSettings(pane);
    }

    /* ----- Live Supabase Cloud Tenants & Support PIN Console ----- */
    async function tabCloudTenants(pane) {
      const sbSess = KX.Cloud && KX.Cloud.getSession();
      if (!sbSess || !sbSess.access_token) {
        pane.appendChild(UI.el(
          '<div class="card" style="max-width:480px;margin:20px auto;">' +
            '<div class="card-title">🔐 ربط جلسة مالك المنصة مع Supabase</div>' +
            '<p class="form-hint" style="margin-bottom:14px;">أدخل بريدك الإلكتروني وكلمة المرور المسجلة في جدول <b>platform_admins</b> لعرض جميع المنشآت والتحكم في اشتراكاتها.</p>' +
            '<div class="form-group" style="margin-bottom:10px;"><label>البريد الإلكتروني لمالك المنصة</label><input class="form-control" id="saEmail" type="email" placeholder="owner@korvexa.com"></div>' +
            '<div class="form-group" style="margin-bottom:14px;"><label>كلمة المرور</label><input class="form-control" id="saPass" type="password" placeholder="••••••••"></div>' +
            '<button class="btn btn-primary" id="btnSaConnect" style="width:100%;">☁️ اتصال وجلب المنشآت</button>' +
          '</div>'
        ));
        document.getElementById('btnSaConnect').onclick = async function () {
          const email = document.getElementById('saEmail').value.trim();
          const pass = document.getElementById('saPass').value;
          if (!email || !pass) return UI.toast('أدخل البريد وكلمة المرور', 'warn');
          try {
            await KX.Cloud.loginUser(email, pass);
            UI.toast('✅ تم الاتصال بالسحابة بنجاح', 'success');
            tabCloudTenants(pane);
          } catch (e) {
            UI.toast(e.message || 'فشل الاتصال', 'error');
          }
        };
        return;
      }

      // 1. بطاقة الدخول السريع للدعم الفني (Support PIN Access Card)
      const supportCard = UI.el(`
        <div class="card" style="border-inline-start:4px solid #0ea5e9;margin-bottom:18px;">
          <div class="card-title">🛠️ جلسة الدعم الفني المباشر وإصلاح الأعطال (Support PIN)</div>
          <p class="form-hint" style="margin-bottom:12px;">اطلب من المشترك <b>رقم الحساب (#KX-xxxxxx)</b> و<b>رمز الدعم الفني المؤقت (4 أرقام)</b> الظاهر في قائمة ملفه الشخصي للدخول الفوري إلى حسابه ومساعدته.</p>
          <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;">
            <div class="form-group" style="min-width:190px;">
              <label>رقم الحساب (Account ID)</label>
              <input class="form-control mono" id="supAccNo" placeholder="KX-498653" style="text-transform:uppercase;font-weight:800;">
            </div>
            <div class="form-group" style="min-width:160px;">
              <label>رمز الدعم المؤقت (4 أرقام)</label>
              <input class="form-control mono" id="supPinInput" placeholder="4817" maxlength="4" style="font-weight:900;letter-spacing:3px;">
            </div>
            <div class="form-group">
              <button class="btn btn-cyan" id="btnEnterSupport">🚪 دخول لحساب المشترك للدعم</button>
            </div>
          </div>
        </div>
      `);
      pane.appendChild(supportCard);

      document.getElementById('btnEnterSupport').onclick = async function () {
        const accNo = document.getElementById('supAccNo').value.trim();
        const pin = document.getElementById('supPinInput').value.trim();
        if (!accNo || pin.length !== 4) return UI.toast('أدخل رقم الحساب ورمز الدعم المكون من 4 أرقام', 'warn');

        const btn = document.getElementById('btnEnterSupport');
        btn.disabled = true; btn.textContent = '⏳ جارٍ التحقق من الرمز…';
        try {
          const vRes = await fetch(KX.Cloud.getUrl() + '/rest/v1/rpc/admin_verify_support_pin', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': KX.Cloud.getKey(),
              'Authorization': 'Bearer ' + sbSess.access_token
            },
            body: JSON.stringify({ p_account_no: accNo, p_pin: pin })
          });
          if (!vRes.ok) {
            const err = await vRes.json().catch(() => ({}));
            throw new Error(err.message || 'رمز الدعم غير صحيح');
          }
          const targetTenant = await vRes.json();

          // تهيئة جلسة دعم فني للمنشأة المستهدفة وفتحها
          const curSb = KX.Cloud.getSession();
          curSb.tenant = targetTenant;
          localStorage.setItem('kx_sb_session', JSON.stringify(curSb));

          const dbName = 'kx_cloud_' + targetTenant.id.slice(0, 8);
          await KX.DB.use(dbName);
          await KX.DB.seed();
          await KX.Cloud.syncWorkspaceDown();

          const users = await KX.DB.all('users');
          const adminUser = users[0];
          await KX.Auth.createSession(adminUser, {
            scope: 'tenant',
            tenantId: targetTenant.id,
            tenantCode: targetTenant.account_no,
            dbName: dbName,
            impersonated: true
          });
          UI.toast('✅ تم التحقق! جارٍ فتح مساحة عمل: ' + targetTenant.name_ar, 'success');
          setTimeout(() => { window.location.href = 'app.html'; }, 500);
        } catch (e) {
          UI.toast(e.message || 'تعذر التحقق', 'error');
          btn.disabled = false; btn.textContent = '🚪 دخول لحساب المشترك للدعم';
        }
      };

      // 2. جلب وعرض جميع المنشآت المسجلة
      const listHost = UI.el('<div id="cloudListHost"><div style="padding:30px;text-align:center;color:var(--muted);font-weight:700;">⏳ جارٍ جلب المنشآت المسجلة من Supabase…</div></div>');
      pane.appendChild(listHost);

      try {
        const res = await fetch(KX.Cloud.getUrl() + '/rest/v1/rpc/admin_list_tenants', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': KX.Cloud.getKey(),
            'Authorization': 'Bearer ' + sbSess.access_token
          },
          body: '{}'
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || 'تأكد من إضافة بريدك في جدول platform_admins في Supabase');
        }
        const tenants = await res.json();
        listHost.innerHTML = '';

        const activeCount = tenants.filter(t => t.is_active).length;
        const paidCount = tenants.filter(t => t.plan !== 'trial' && t.is_active).length;
        const totalUsers = KX.sum(tenants.map(t => Number(t.users_count || 0)));

        listHost.appendChild(UI.el('<div class="kpi-row">' +
          UI.stat('إجمالي المنشآت المسجلة', KX.num(tenants.length), 'c-cyan', 'على قاعدة بيانات Supabase') +
          UI.stat('منشآت نشطة', KX.num(activeCount), 'c-green', paidCount + ' باقة مدفوعة') +
          UI.stat('إجمالي المستخدمين', KX.num(totalUsers), 'c-amber', 'عبر جميع الشركات') +
          '</div>'));

        const card = UI.el('<div class="card"><div class="card-title">🏢 قائمة المنشآت المشتركة' +
          '<button class="btn btn-outline btn-sm" id="btnRefreshCloudTenants">🔄 تحديث</button></div>' +
          '<div id="cloudTenantsTable"></div></div>');
        listHost.appendChild(card);

        document.getElementById('btnRefreshCloudTenants').onclick = () => tabCloudTenants(pane);

        document.getElementById('cloudTenantsTable').innerHTML = UI.table({
          columns: [
            { label: 'رقم الحساب', key: 'id', fmt: (v) => `<b class="mono" style="color:var(--primary);">#KX-${KX.esc(v.slice(0, 6).toUpperCase())}</b>` },
            { label: 'اسم المنشأة', key: 'name_ar', fmt: (v, r) => `<b>${KX.esc(v)}</b><div class="form-hint">${KX.esc(r.owner_email || '—')}</div>` },
            { label: 'الدولة والعملة', fmt: (v, r) => `${KX.esc(r.country_code)} • <b>${KX.esc(r.base_currency)}</b>` },
            { label: 'الباقة', key: 'plan', fmt: (v) => UI.badge(v.toUpperCase(), v === 'trial' ? 'cyan' : 'violet') },
            { label: 'المستخدمون', key: 'users_count', cls: 'num' },
            { label: 'انتهاء الاشتراك', key: 'plan_expires_at', fmt: (v) => v ? KX.dateAr(v) : '—' },
            { label: 'الحالة', key: 'is_active', fmt: (v) => v ? UI.badge('نشط', 'green') : UI.badge('موقوف', 'red') },
            { label: 'التحكم السحابي', fmt: (v, r) => `
              <div class="flex-row" style="gap:6px;">
                <button class="btn btn-primary btn-sm" data-upg="${r.id}">⬆️ ترقية وتمديد</button>
                <button class="btn btn-outline btn-sm" data-tog="${r.id}" data-act="${r.is_active ? '0' : '1'}">${r.is_active ? '⏸️ إيقاف' : '▶️ تفعيل'}</button>
              </div>
            ` }
          ],
          rows: tenants,
          emptyMsg: 'لا توجد منشآت مسجلة على السحابة بعد'
        });

        listHost.querySelectorAll('[data-upg]').forEach(btn => {
          btn.onclick = () => {
            const t = tenants.find(x => x.id === btn.getAttribute('data-upg'));
            const m = UI.modal({
              title: '⬆️ ترقية وتمديد اشتراك: ' + t.name_ar,
              body: `
                <div class="form-group" style="margin-bottom:12px;">
                  <label>اختر الباقة الجديدة</label>
                  <select class="form-control" id="upgPlan">
                    <option value="trial" ${t.plan === 'trial' ? 'selected' : ''}>تجربة مجانية (Trial)</option>
                    <option value="basic" ${t.plan === 'basic' ? 'selected' : ''}>الباقة الأساسية (Basic)</option>
                    <option value="pro" ${t.plan === 'pro' ? 'selected' : ''}>الباقة المتقدمة (Pro)</option>
                    <option value="business" ${t.plan === 'business' ? 'selected' : ''}>باقة الأعمال (Business)</option>
                    <option value="enterprise" ${t.plan === 'enterprise' ? 'selected' : ''}>الباقة المؤسسية (Enterprise)</option>
                  </select>
                </div>
                <div class="form-group" style="margin-bottom:16px;">
                  <label>إضافة مدة اشتراك (بالأيام)</label>
                  <select class="form-control" id="upgDays">
                    <option value="0">بدون إضافة أيام (تغيير الباقة فقط)</option>
                    <option value="30" selected>+30 يوم (شهر واحد)</option>
                    <option value="90">+90 يوم (3 أشهر)</option>
                    <option value="180">+180 يوم (6 أشهر)</option>
                    <option value="365">+365 يوم (سنة كاملة)</option>
                  </select>
                </div>
                <button class="btn btn-green" id="btnConfirmUpg" style="width:100%;padding:11px;">✅ اعتماد التحديث السحابي</button>
              `,
              footer: false
            });

            document.getElementById('btnConfirmUpg').onclick = async () => {
              const newPlan = document.getElementById('upgPlan').value;
              const addDays = parseInt(document.getElementById('upgDays').value) || 0;
              try {
                const upRes = await fetch(KX.Cloud.getUrl() + '/rest/v1/rpc/admin_update_tenant', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'apikey': KX.Cloud.getKey(),
                    'Authorization': 'Bearer ' + sbSess.access_token
                  },
                  body: JSON.stringify({ p_tenant_id: t.id, p_plan: newPlan, p_add_days: addDays, p_is_active: true })
                });
                if (!upRes.ok) throw new Error('تعذر تحديث بيانات المنشأة');
                UI.toast('✅ تم تحديث الباقة وتمديد الاشتراك بنجاح', 'success');
                m.close();
                tabCloudTenants(pane);
              } catch (e) { UI.toast(e.message, 'error'); }
            };
          };
        });

        listHost.querySelectorAll('[data-tog]').forEach(btn => {
          btn.onclick = async () => {
            const id = btn.getAttribute('data-tog');
            const nextActive = btn.getAttribute('data-act') === '1';
            try {
              const upRes = await fetch(KX.Cloud.getUrl() + '/rest/v1/rpc/admin_update_tenant', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'apikey': KX.Cloud.getKey(),
                  'Authorization': 'Bearer ' + sbSess.access_token
                },
                body: JSON.stringify({ p_tenant_id: id, p_plan: null, p_add_days: 0, p_is_active: nextActive })
              });
              if (!upRes.ok) throw new Error('تعذر تغيير الحالة');
              UI.toast(nextActive ? '✅ تم تفعيل المنشأة' : '⏸️ تم إيقاف المنشأة', 'success');
              tabCloudTenants(pane);
            } catch (e) { UI.toast(e.message, 'error'); }
          };
        });

      } catch (e) {
        listHost.innerHTML = `<div class="card" style="border-color:#fecaca;"><h3 style="color:var(--red);">تنبيه الصلاحيات</h3><p>${KX.esc(e.message)}</p><button class="btn btn-outline btn-sm" id="btnResetSaSess">تغيير حساب مالك المنصة</button></div>`;
        document.getElementById('btnResetSaSess').onclick = () => {
          KX.Cloud.logoutUser();
          tabCloudTenants(pane);
        };
      }
    }

    function tabPlans(pane) {
      pane.appendChild(UI.el('<div class="card"><div class="card-title">الباقات والقطاعات المعتمدة</div>' +
        UI.table({
          columns: [
            { label: 'القطاع', fmt: (v, r) => `${r.icon} <b>${r.name}</b>` },
            { label: 'المضاعف', key: 'mult', fmt: (v) => `<b>×${v.toFixed(2)}</b>`, cls: 'num' },
            { label: 'الأساسية', fmt: (r) => '$' + KX.fmt(SAAS.monthlyUSD('basic', r.id)), cls: 'num' },
            { label: 'المتقدمة', fmt: (r) => '$' + KX.fmt(SAAS.monthlyUSD('pro', r.id)), cls: 'num' },
            { label: 'الأعمال', fmt: (r) => '$' + KX.fmt(SAAS.monthlyUSD('business', r.id)), cls: 'num' }
          ],
          rows: SAAS.SECTORS, emptyMsg: ''
        }) + '</div>'));
    }

    async function tabSettings(pane) {
      const me = await PDB.byIndex('pt_users', 'username', KX.session.username);
      const card = UI.el('<div class="card"><div class="card-title">تحديث كلمة مرور الدخول المحلي للمنصة</div><div class="form-grid">' +
        '<div class="form-group"><label>اسم المستخدم</label><input class="form-control" value="' + KX.esc(KX.session.username) + '" readonly></div>' +
        '<div class="form-group"><label>كلمة المرور الجديدة (8 أحرف على الأقل)</label><input type="password" class="form-control" id="poPass"></div>' +
        '</div><div class="flex-row" style="margin-top:14px;"><button class="btn btn-primary" id="poSave">💾 تحديث كلمة المرور</button></div></div>');
      pane.appendChild(card);
      document.getElementById('poSave').onclick = async function () {
        const pass = document.getElementById('poPass').value;
        if (!pass || pass.length < 8) return UI.toast('كلمة المرور 8 أحرف على الأقل', 'warn');
        const u = me[0];
        const { salt, hash, algo } = await KX.Auth.hashPassword(pass);
        u.salt = salt; u.hash = hash; u.algo = algo; u.mustChange = false;
        await PDB.put('pt_users', u);
        UI.toast('تم تحديث كلمة المرور بنجاح', 'success');
      };
    }

    await loadTab('cloud_tenants');
  };
})();
