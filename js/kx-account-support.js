/* ============================================================================
   Korvexa Cloud ERP v14.2 — Dynamic 10-Min Support PIN & Account Info Console
   Inspired by Enterprise SaaS Support & Quota Management (Daftra-style)
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const UI = KX.UI;
  const Support = (KX.Support = {});

  /* 1. حساب رمز الدعم الديناميكي المتغير كل 10 دقائق (600 ثانية) */
  Support.computePin = function (tenantId) {
    const idStr = String(tenantId || 'local_tenant');
    const window10m = Math.floor(Date.now() / (10 * 60 * 1000));
    const seed = idStr + '::' + window10m;
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = ((hash << 5) - hash) + seed.charCodeAt(i);
      hash |= 0;
    }
    const pin = (Math.abs(hash) % 9000) + 1000;
    const secLeft = 600 - (Math.floor(Date.now() / 1000) % 600);
    const mins = Math.floor(secLeft / 60);
    const secs = secLeft % 60;
    return {
      pin: String(pin),
      remainingText: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
      secLeft: secLeft
    };
  };

  Support.getAccountNo = function () {
    const sb = KX.Cloud && KX.Cloud.getSession();
    if (sb && sb.tenant) {
      return sb.tenant.account_no || ('KX-' + sb.tenant.id.slice(0, 6).toUpperCase());
    }
    return 'KX-100492';
  };

  /* 2. قائمة منسدلة احترافية عند الضغط على شارة المستخدم في الشريط العلوي */
  Support.initUserDropdown = function () {
    const chip = document.getElementById('userProfileChip');
    if (!chip) return;

    // إنشاء القائمة المنسدلة
    const menu = document.createElement('div');
    menu.id = 'kxUserDropdown';
    menu.style.cssText = `
      position: fixed; top: 64px; inset-inline-end: 20px; width: 280px;
      background: var(--card, #ffffff); border: 1px solid var(--border, #e2e8f0);
      border-radius: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.22);
      padding: 16px; z-index: 3000; display: none; font-family: inherit;
    `;
    document.body.appendChild(menu);

    let timer = null;

    function renderMenu() {
      const sb = KX.Cloud && KX.Cloud.getSession();
      const tid = (sb && sb.tenant && sb.tenant.id) || 'local';
      const accNo = Support.getAccountNo();
      const info = Support.computePin(tid);

      menu.innerHTML = `
        <div style="background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;border-radius:12px;padding:12px 14px;margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span style="font-size:.78rem;color:#94a3b8;">🛡️ رمز الدعم الفني المؤقت</span>
            <span style="font-size:.75rem;background:rgba(16,185,129,.2);color:#6ee7b7;padding:2px 8px;border-radius:99px;font-weight:800;">يتجدد خلال ${info.remainingText}</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <b class="mono" style="font-size:1.45rem;letter-spacing:3px;color:#38bdf8;">${info.pin}</b>
            <button type="button" id="btnCopyPin" class="btn btn-sm" style="background:rgba(255,255,255,.12);color:#fff;border:none;padding:4px 10px;font-size:.75rem;">📋 نسخ</button>
          </div>
          <div style="border-top:1px dashed rgba(255,255,255,.15);margin-top:8px;padding-top:6px;display:flex;justify-content:space-between;font-size:.78rem;">
            <span style="color:#94a3b8;">رقم الحساب:</span>
            <b class="mono" style="color:#fbbf24;">#${KX.esc(accNo)}</b>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:4px;">
          <button type="button" class="btn btn-outline" id="ddAccountInfo" style="justify-content:flex-start;border:none;width:100%;">📊 معلومات الحساب واستهلاك الباقة</button>
          <button type="button" class="btn btn-outline" id="ddEditProfile" style="justify-content:flex-start;border:none;width:100%;">🔐 تغيير كلمة المرور وبياناتي</button>
          <button type="button" class="btn btn-outline" id="ddSettings" style="justify-content:flex-start;border:none;width:100%;">⚙️ إعدادات المنشأة والفريق</button>
          <hr style="border:none;border-top:1px solid var(--border,#e2e8f0);margin:6px 0;">
          <button type="button" class="btn btn-danger-soft" id="ddLogout" style="justify-content:flex-start;width:100%;">⏻ تسجيل الخروج</button>
        </div>
      `;

      const cp = document.getElementById('btnCopyPin');
      if (cp) cp.onclick = (e) => {
        e.stopPropagation();
        navigator.clipboard.writeText(`رقم الحساب: ${accNo} | رمز الدعم: ${info.pin}`);
        UI.toast('تم نسخ رقم الحساب ورمز الدعم الفني المؤقت', 'success');
      };

      document.getElementById('ddAccountInfo').onclick = () => { closeMenu(); KX.App.navigate('account_info'); };
      document.getElementById('ddEditProfile').onclick = () => { closeMenu(); if (KX.App.openMyProfileModal) KX.App.openMyProfileModal(false); };
      document.getElementById('ddSettings').onclick = () => { closeMenu(); KX.App.navigate('settings'); };
      document.getElementById('ddLogout').onclick = () => {
        if (KX.Cloud) KX.Cloud.logoutUser();
        KX.Auth.logout();
      };
    }

    function openMenu() {
      renderMenu();
      menu.style.display = 'block';
      if (!timer) timer = setInterval(renderMenu, 1000);
    }

    function closeMenu() {
      menu.style.display = 'none';
      if (timer) { clearInterval(timer); timer = null; }
    }

    // استبدال الحدث الافتراضي لشريحة المستخدم لفتح القائمة المنسدلة
    chip.onclick = function (e) {
      if (e.target && e.target.id === 'btnLogout') return;
      e.stopPropagation();
      if (menu.style.display === 'block') closeMenu();
      else openMenu();
    };

    document.addEventListener('click', function (e) {
      if (!menu.contains(e.target) && !chip.contains(e.target)) closeMenu();
    });
  };

  /* 3. صفحة "معلومات الحساب واستهلاك الباقة" (مثل صورة دفترا الثانية تماماً) */
  KX.pages.account_info = async function (root) {
    const s = await KX.DB.getSettings();
    const sb = KX.Cloud && KX.Cloud.getSession();
    const tenant = (sb && sb.tenant) || {};
    const accNo = Support.getAccountNo();
    const pinInfo = Support.computePin(tenant.id || 'local');

    const [users, branches, customers, employees, invoices, treasuries, warehouses, prods] = await Promise.all([
      KX.DB.all('users'), KX.DB.all('branches'), KX.DB.all('partners'),
      KX.DB.all('employees'), KX.DB.all('salesDocs'), KX.DB.all('treasuries'),
      KX.DB.all('warehouses'), KX.DB.all('products')
    ]);

    const planName = (tenant.plan || 'Pro').toUpperCase();
    const expDate = tenant.plan_expires_at ? KX.dateAr(tenant.plan_expires_at) : 'نشط';

    root.appendChild(UI.pageHeader(
      'معلومات الحساب واستهلاك الباقة',
      '🏢',
      'رقم الحساب: #' + accNo + ' — رمز الدعم الفني المؤقت: ' + pinInfo.pin + ' (يتجدد كل 10 دقائق)',
      '<button class="btn btn-primary" id="aiBackupBtn">⬇️ تنزيل نسخة احتياطية</button>'
    ));

    // بطاقة ملخص الباقة والهوية
    const topGrid = UI.el(`
      <div class="grid-2" style="margin-bottom:18px;">
        <div class="card" style="text-align:center;display:flex;flex-direction:column;justify-content:center;align-items:center;">
          <span class="badge violet" style="font-size:.85rem;padding:6px 14px;">باقة الحساب الحالية</span>
          <h2 style="font-size:2rem;font-weight:900;margin:10px 0 4px;color:var(--primary);">${KX.esc(planName)}</h2>
          <div class="form-hint" style="margin-bottom:14px;">تنتهي في: <b>${expDate}</b></div>
          <div class="flex-row" style="gap:10px;">
            <button class="btn btn-green" id="aiUpgradeBtn">⬆️ ترقية الباقة</button>
            <button class="btn btn-outline" id="aiCoaBtn">🌳 لوحة الحسابات</button>
          </div>
        </div>

        <div class="card">
          <div class="card-title">📋 تفاصيل المنشأة والهوية التقنية</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:.9rem;">
            <div><span class="form-hint">اسم المنشأة</span><div><b>${KX.esc(s.companyName)}</b></div></div>
            <div><span class="form-hint">رقم الحساب (Account ID)</span><div><b class="mono" style="color:var(--primary);">#${KX.esc(accNo)}</b></div></div>
            <div><span class="form-hint">العملة الافتراضية</span><div><b>${KX.esc(s.currency || 'EGP')}</b></div></div>
            <div><span class="form-hint">رمز الدعم الفني الآن</span><div><b class="mono" style="color:var(--green);">${pinInfo.pin}</b> <small>(${pinInfo.remainingText})</small></div></div>
            <div><span class="form-hint">المنطقة الزمنية</span><div><b>Cairo (UTC+02:00)</b></div></div>
            <div><span class="form-hint">صيغة التاريخ</span><div><b>YYYY-MM-DD (${KX.today()})</b></div></div>
          </div>
        </div>
      </div>
    `);
    root.appendChild(topGrid);

    // أشرطة استهلاك الباقة (Quota Progress Bars)
    function quotaRow(label, used, max, allowAddon) {
      const unlimited = max === '∞';
      const pct = unlimited ? 10 : Math.min(100, Math.round((used / max) * 100));
      const barColor = pct >= 90 ? '#ef4444' : pct >= 70 ? '#f59e0b' : '#10b981';
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--border);gap:16px;">
          <div style="width:190px;font-weight:800;">${label}</div>
          <div style="flex:1;max-width:360px;">
            <div style="font-size:.82rem;margin-bottom:4px;font-weight:700;">مستخدم: <b>${used}</b> / ${max}</div>
            <div style="height:8px;background:#e2e8f0;border-radius:99px;overflow:hidden;">
              <div style="width:${pct}%;height:100%;background:${barColor};border-radius:99px;"></div>
            </div>
          </div>
          <div style="width:130px;text-align:end;">
            ${allowAddon ? '<button class="btn btn-outline btn-sm" data-addon="' + KX.esc(label) + '">+ طلب إضافي</button>' : '<span class="form-hint">مشمول</span>'}
          </div>
        </div>
      `;
    }

    const quotaCard = UI.el(`
      <div class="card">
        <div class="card-title">📊 استهلاك موارد الباقة</div>
        ${quotaRow('المستخدمون', users.length, 10, true)}
        ${quotaRow('الفروع والمستودعات', Math.max(branches.length, warehouses.length), 5, true)}
        ${quotaRow('العملاء والموردون', customers.length, '∞', false)}
        ${quotaRow('الموظفون', employees.length, 25, true)}
        ${quotaRow('الفواتير وعروض الأسعار', invoices.length, '∞', false)}
        ${quotaRow('الأصناف والمنتجات', prods.length, '∞', false)}
        ${quotaRow('الخزائن والبنوك', treasuries.length, 10, false)}
      </div>
    `);
    root.appendChild(quotaCard);

    document.getElementById('aiBackupBtn').onclick = async () => {
      const data = await KX.DB.backup();
      UI.download('korvexa-backup-' + accNo + '-' + KX.today() + '.json', JSON.stringify(data, null, 2), 'application/json');
      UI.toast('تم تنزيل نسخة احتياطية كاملة للمنشأة', 'success');
    };
    document.getElementById('aiCoaBtn').onclick = () => KX.App.navigate('coa');
    document.getElementById('aiUpgradeBtn').onclick = () => UI.toast('تم إرسال طلب ترقية الباقة لإدارة المنصة — سنتواصل معك فوراً', 'info');
    quotaCard.querySelectorAll('[data-addon]').forEach(b => {
      b.onclick = () => UI.toast('تم تسجيل طلب زيادة (' + b.getAttribute('data-addon') + ') لحسابك #' + accNo, 'success');
    });
  };

  // تشغيل القائمة المنسدلة تلقائياً بعد تحميل الصفحة
  document.addEventListener('DOMContentLoaded', function () {
    setTimeout(Support.initUserDropdown, 400);
  });
})();
