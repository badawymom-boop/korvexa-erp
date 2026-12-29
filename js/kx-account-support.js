/* ============================================================================
   Korvexa Cloud ERP v19.4 — 10-Min Support PIN, Account Console & Support Banner
   Full Replacement:
   - Displays Active Support Impersonation Banner with "Exit Support Mode" button
   - Replaces "Chart of Accounts" button with full "Subscription & Billing Console"
   - Anchors User Dropdown dynamically right beneath the User Profile Chip
   - Updates Topbar Support PIN & Account ID live every second
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;
  const UI = KX.UI;
  const Support = (KX.Support = {});

  let cachedPin = '----';
  let cachedWindow = -1;

  Support.computeLocalPin = function (tenantId) {
    const currentWin = Math.floor(Date.now() / (10 * 60 * 1000));
    const seed = String(tenantId || 'local') + '::' + currentWin;
    let h = 0;
    for (let i = 0; i < seed.length; i++) {
      h = ((h << 5) - h) + seed.charCodeAt(i);
      h |= 0;
    }
    return String((Math.abs(h) % 9000) + 1000);
  };

  Support.syncPinFromServer = async function () {
    const sb = KX.Cloud && KX.Cloud.getSession();
    const tid = sb && sb.tenant && sb.tenant.id;
    const currentWin = Math.floor(Date.now() / (10 * 60 * 1000));

    if (!tid || !sb.access_token) {
      cachedPin = Support.computeLocalPin(tid);
      cachedWindow = currentWin;
      return cachedPin;
    }

    if (cachedWindow === currentWin && cachedPin !== '----') return cachedPin;

    try {
      const res = await fetch(KX.Cloud.getUrl() + '/rest/v1/rpc/get_support_pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': KX.Cloud.getKey(),
          'Authorization': 'Bearer ' + sb.access_token
        },
        body: JSON.stringify({ p_tenant_id: tid })
      });
      if (res.ok) {
        const pin = await res.json();
        cachedPin = String(pin);
        cachedWindow = currentWin;
      } else {
        cachedPin = Support.computeLocalPin(tid);
      }
    } catch (e) {
      cachedPin = Support.computeLocalPin(tid);
    }
    return cachedPin;
  };

  Support.getCountdown = function () {
    const secLeft = 600 - (Math.floor(Date.now() / 1000) % 600);
    const mins = Math.floor(secLeft / 60);
    const secs = secLeft % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  };

  Support.getAccountNo = function () {
    const sb = KX.Cloud && KX.Cloud.getSession();
    if (sb && sb.tenant) {
      return sb.tenant.account_no || ('KX-' + sb.tenant.id.slice(0, 6).toUpperCase());
    }
    return 'KX-498650';
  };

  /* Active Support Mode Banner (when Platform Owner enters a Client Account) */
  Support.checkSupportModeBanner = function () {
    const raw = localStorage.getItem('kx_support_session');
    if (!raw) return;
    let info = null;
    try { info = JSON.parse(raw); } catch (e) { return; }
    if (!info || !info.tenantId) return;

    const banner = UI.el(
      '<div style="background:linear-gradient(90deg,#b45309,#d97706);color:#fff;padding:7px 16px;font-size:.82rem;font-weight:800;' +
        'display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;z-index:5500;position:relative;">' +
        '<div>🛡️ <b>وضع الدعم الفني المباشر (Platform Support):</b> أنت تعمل الآن داخل حساب <u>' + KX.esc(info.tenantName) + '</u> (#' + KX.esc(info.accountNo) + ')</div>' +
        '<button type="button" id="btnExitSupportMode" class="btn btn-sm" style="background:#fff;color:#92400e;border:none;font-weight:900;padding:3px 12px;">✕ إنهاء جلسة الدعم والعودة للمنصة</button>' +
      '</div>'
    );
    document.body.insertBefore(banner, document.body.firstChild);

    document.getElementById('btnExitSupportMode').onclick = function () {
      const backupPlatformSess = localStorage.getItem('kx_platform_sess_backup');
      localStorage.removeItem('kx_support_session');
      if (backupPlatformSess) {
        localStorage.setItem(KX.SESSION_KEY, backupPlatformSess);
        localStorage.removeItem('kx_platform_sess_backup');
      }
      window.location.href = 'platform.html';
    };
  };

  Support.initUserDropdown = async function () {
    Support.checkSupportModeBanner();
    await Support.syncPinFromServer();

    function refreshTopBadge() {
      const pinEl = document.getElementById('topPinVal');
      const accEl = document.getElementById('topAccVal');
      if (pinEl) pinEl.textContent = cachedPin + ' (' + Support.getCountdown() + ')';
      if (accEl) accEl.textContent = '#' + Support.getAccountNo();
    }
    refreshTopBadge();

    const topBadge = document.getElementById('topSupportBadge');
    if (topBadge) {
      topBadge.onclick = function () {
        const accNo = Support.getAccountNo();
        navigator.clipboard.writeText('رقم الحساب: #' + accNo + ' | رمز الدعم الفني: ' + cachedPin);
        UI.toast('تم نسخ رقم الحساب (#' + accNo + ') ورمز الدعم الفني (' + cachedPin + ')', 'success');
      };
    }

    const chip = document.getElementById('userProfileChip');
    if (!chip) return;

    const menu = document.createElement('div');
    menu.id = 'kxUserDropdown';
    menu.style.cssText =
      'position:fixed;top:62px;left:20px;width:275px;' +
      'background:var(--card,#ffffff);border:1px solid var(--border,#e2e8f0);' +
      'border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,0.22);' +
      'padding:14px;z-index:4000;display:none;font-family:inherit;';
    document.body.appendChild(menu);

    function positionMenuUnderChip() {
      const rect = chip.getBoundingClientRect();
      const menuW = 275;
      let leftPos = rect.left;
      if (leftPos + menuW > window.innerWidth - 12) {
        leftPos = window.innerWidth - menuW - 12;
      }
      if (leftPos < 12) leftPos = 12;
      menu.style.top = (rect.bottom + 8) + 'px';
      menu.style.left = leftPos + 'px';
    }

    function renderMenu() {
      const accNo = Support.getAccountNo();
      const rem = Support.getCountdown();

      menu.innerHTML =
        '<div style="background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;border-radius:10px;padding:12px;margin-bottom:10px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">' +
            '<span style="font-size:.78rem;color:#94a3b8;">🛡️ رقم الدعم:</span>' +
            '<span style="font-size:.72rem;background:rgba(16,185,129,.22);color:#6ee7b7;padding:2px 7px;border-radius:99px;font-weight:800;">يتجدد ' + rem + '</span>' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
            '<b class="mono" style="font-size:1.35rem;letter-spacing:2px;color:#38bdf8;">' + KX.esc(cachedPin) + '</b>' +
            '<button type="button" id="btnCopyPin" class="btn btn-sm" style="background:rgba(255,255,255,.14);color:#fff;border:none;padding:3px 9px;font-size:.74rem;">📋 نسخ</button>' +
          '</div>' +
          '<div style="border-top:1px dashed rgba(255,255,255,.16);padding-top:6px;display:flex;justify-content:space-between;font-size:.8rem;">' +
            '<span style="color:#94a3b8;">🏢 رقم الحساب:</span>' +
            '<b class="mono" style="color:#fbbf24;">#' + KX.esc(accNo) + '</b>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:3px;">' +
          '<button type="button" class="btn btn-outline" id="ddAccountInfo" style="justify-content:flex-start;border:none;width:100%;">📊 معلومات الحساب واستهلاك الباقة</button>' +
          '<button type="button" class="btn btn-outline" id="ddChangeEmail" style="justify-content:flex-start;border:none;width:100%;">✉️ تغيير البريد الإلكتروني</button>' +
          '<button type="button" class="btn btn-outline" id="ddChangePass" style="justify-content:flex-start;border:none;width:100%;">🔐 تغيير كلمة المرور</button>' +
          '<button type="button" class="btn btn-outline" id="ddSettings" style="justify-content:flex-start;border:none;width:100%;">⚙️ إعدادات المنشأة والفريق</button>' +
          '<button type="button" class="btn btn-outline" id="ddRenewSub" style="justify-content:flex-start;border:none;width:100%;color:var(--green);">💳 إدارة الاشتراك والفوترة</button>' +
          '<hr style="border:none;border-top:1px solid var(--border,#e2e8f0);margin:6px 0;">' +
          '<button type="button" class="btn btn-danger-soft" id="ddLogout" style="justify-content:flex-start;width:100%;">⏻ تسجيل الخروج</button>' +
        '</div>';

      document.getElementById('btnCopyPin').onclick = function (e) {
        e.stopPropagation();
        navigator.clipboard.writeText('رقم الحساب: #' + accNo + ' | رقم الدعم: ' + cachedPin);
        UI.toast('تم نسخ رقم الحساب ورقم الدعم الفني بنجاح', 'success');
      };
      document.getElementById('ddAccountInfo').onclick = function () { menu.style.display = 'none'; KX.App.navigate('account_info'); };
      document.getElementById('ddChangeEmail').onclick = function () { menu.style.display = 'none'; if (KX.App.openMyProfileModal) KX.App.openMyProfileModal(false); };
      document.getElementById('ddChangePass').onclick = function () { menu.style.display = 'none'; if (KX.App.openMyProfileModal) KX.App.openMyProfileModal(false); };
      document.getElementById('ddSettings').onclick = function () { menu.style.display = 'none'; KX.App.navigate('settings'); };
      document.getElementById('ddRenewSub').onclick = function () { menu.style.display = 'none'; Support.openSubscriptionModal(); };
      document.getElementById('ddLogout').onclick = function () {
        if (KX.Cloud) KX.Cloud.logoutUser();
        KX.Auth.logout();
      };
    }

    setInterval(async function () {
      const curWin = Math.floor(Date.now() / (10 * 60 * 1000));
      if (curWin !== cachedWindow) await Support.syncPinFromServer();
      refreshTopBadge();
      if (menu.style.display === 'block') renderMenu();
    }, 1000);

    chip.addEventListener('click', async function (e) {
      if (e.target && e.target.id === 'btnLogout') return;
      e.stopImmediatePropagation();
      if (menu.style.display === 'block') {
        menu.style.display = 'none';
      } else {
        await Support.syncPinFromServer();
        positionMenuUnderChip();
        renderMenu();
        menu.style.display = 'block';
      }
    }, true);

    window.addEventListener('resize', function () {
      if (menu.style.display === 'block') positionMenuUnderChip();
    });

    document.addEventListener('click', function (e) {
      if (!menu.contains(e.target) && !chip.contains(e.target)) {
        menu.style.display = 'none';
      }
    });
  };

  /* Subscription & Billing Modal */
  Support.openSubscriptionModal = function () {
    const sb = KX.Cloud && KX.Cloud.getSession();
    const tenant = (sb && sb.tenant) || {};
    const accNo = Support.getAccountNo();
    const curPlan = (tenant.plan || 'Trial').toUpperCase();
    const expDate = tenant.plan_expires_at ? KX.dateAr(tenant.plan_expires_at) : 'نشط';

    const m = UI.modal({
      title: '💳 لوحة إدارة اشتراك المنشأة والفوترة — حساب #' + accNo,
      body:
        '<div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.3);border-radius:12px;padding:14px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">' +
          '<div><div class="form-hint">الباقة الحالية</div><b style="font-size:1.15rem;color:var(--primary);">' + KX.esc(curPlan) + '</b></div>' +
          '<div><div class="form-hint">تاريخ الانتهاء / التجديد</div><b>' + expDate + '</b></div>' +
          '<div><div class="form-hint">حالة الاشتراك</div><span class="badge green">ساري ومفعّل</span></div>' +
        '</div>' +
        '<div class="form-grid" style="margin-bottom:12px;">' +
          '<div class="form-group"><label>اختر الباقة المطلوبة</label>' +
            '<select class="form-control" id="subPlanPick">' +
              '<option value="basic">الباقة الأساسية (Basic — 3 مستخدمين)</option>' +
              '<option value="pro" selected>الباقة الاحترافية (Pro — 10 مستخدمين)</option>' +
              '<option value="business">باقة الأعمال (Business — 25 مستخدماً)</option>' +
              '<option value="enterprise">الباقة المؤسسية (Enterprise — 100 مستخدم)</option>' +
            '</select>' +
          '</div>' +
          '<div class="form-group"><label>مدة الاشتراك</label>' +
            '<select class="form-control" id="subDurPick">' +
              '<option value="1">شهر واحد</option>' +
              '<option value="3">3 أشهر (خصم 5%)</option>' +
              '<option value="12" selected>سنة كاملة (خصم 20% — الأوفر)</option>' +
            '</select>' +
          '</div>' +
        '</div>' +
        '<div class="form-group" style="margin-bottom:14px;"><label>وسيلة الدفع المفضلة</label>' +
          '<select class="form-control" id="subPayMethod">' +
            '<option value="card">💳 بطاقة ائتمان / مدى / فيزا</option>' +
            '<option value="bank">🏦 تحويل بنكي مباشر</option>' +
            '<option value="wallet">📱 محفظة إلكترونية / إنستاباي</option>' +
          '</select>' +
        '</div>' +
        '<button type="button" class="btn btn-green" id="btnSubmitSubReq" style="width:100%;padding:11px;font-weight:800;">✅ تأكيد طلب التجديد / الترقية</button>',
      footer: false
    });

    document.getElementById('btnSubmitSubReq').onclick = function () {
      const plan = document.getElementById('subPlanPick').value.toUpperCase();
      const dur = document.getElementById('subDurPick').value;
      UI.toast('تم إرسال طلب تجديد/ترقية الباقة (' + plan + ' لمدة ' + dur + ' شهر) لحساب #' + accNo + ' بنجاح!', 'success');
      m.close();
    };
  };

  /* صفحة "معلومات الحساب واستهلاك الباقة" */
  KX.pages.account_info = async function (root) {
    await Support.syncPinFromServer();
    const s = await KX.DB.getSettings();
    const sb = KX.Cloud && KX.Cloud.getSession();
    const tenant = (sb && sb.tenant) || {};
    const accNo = Support.getAccountNo();
    const rem = Support.getCountdown();

    const fetched = await Promise.all([
      KX.DB.all('users'), KX.DB.all('branches'), KX.DB.all('partners'),
      KX.DB.all('employees'), KX.DB.all('salesDocs'), KX.DB.all('treasuries'),
      KX.DB.all('warehouses'), KX.DB.all('products')
    ]);
    const users = fetched[0], branches = fetched[1], customers = fetched[2], employees = fetched[3],
          invoices = fetched[4], treasuries = fetched[5], warehouses = fetched[6], prods = fetched[7];

    const planName = (tenant.plan || 'Pro').toUpperCase();
    const expDate = tenant.plan_expires_at ? KX.dateAr(tenant.plan_expires_at) : 'نشط';

    root.appendChild(UI.pageHeader(
      'معلومات الحساب واستهلاك الباقة',
      '🏢',
      'رقم الحساب: #' + accNo + ' — رقم الدعم المؤقت: ' + cachedPin + ' (يتجدد كل 10 دقائق)',
      '<button class="btn btn-primary" id="aiBackupBtn">⬇️ تنزيل نسخة احتياطية</button>'
    ));

    root.appendChild(UI.el(
      '<div class="grid-2" style="margin-bottom:18px;">' +
        '<div class="card" style="text-align:center;display:flex;flex-direction:column;justify-content:center;align-items:center;">' +
          '<span class="badge violet" style="font-size:.85rem;padding:6px 14px;">باقة الحساب الحالية</span>' +
          '<h2 style="font-size:2rem;font-weight:900;margin:10px 0 4px;color:var(--primary);">' + KX.esc(planName) + '</h2>' +
          '<div class="form-hint" style="margin-bottom:14px;">تنتهي في: <b>' + expDate + '</b></div>' +
          '<div class="flex-row" style="gap:10px;">' +
            '<button class="btn btn-green" id="aiUpgradeBtn">⬆️ ترقية وتجديد الباقة</button>' +
            '<button class="btn btn-outline" id="aiBillingBtn">💳 إدارة الاشتراك والفوترة</button>' +
          '</div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="card-title">📋 تفاصيل المنشأة والهوية التقنية</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:.9rem;">' +
            '<div><span class="form-hint">اسم المنشأة</span><div><b>' + KX.esc(s.companyName) + '</b></div></div>' +
            '<div><span class="form-hint">رقم الحساب (Account ID)</span><div><b class="mono" style="color:var(--primary);">#' + KX.esc(accNo) + '</b></div></div>' +
            '<div><span class="form-hint">العملة الافتراضية</span><div><b>' + KX.esc(s.currency || 'EGP') + '</b></div></div>' +
            '<div><span class="form-hint">رمز الدعم الفني الآن</span><div><b class="mono" style="color:var(--green);">' + KX.esc(cachedPin) + '</b> <small>(' + rem + ')</small></div></div>' +
            '<div><span class="form-hint">المنطقة الزمنية</span><div><b>Cairo (UTC+02:00)</b></div></div>' +
            '<div><span class="form-hint">صيغة التاريخ</span><div><b>YYYY-MM-DD (' + KX.today() + ')</b></div></div>' +
          '</div>' +
        '</div>' +
      '</div>'
    ));

    function quotaRow(label, used, max, allowAddon) {
      const unlimited = max === '∞';
      const pct = unlimited ? 10 : Math.min(100, Math.round((used / max) * 100));
      const barColor = pct >= 90 ? '#ef4444' : pct >= 70 ? '#f59e0b' : '#10b981';
      return '<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--border);gap:16px;">' +
        '<div style="width:190px;font-weight:800;">' + label + '</div>' +
        '<div style="flex:1;max-width:360px;">' +
          '<div style="font-size:.82rem;margin-bottom:4px;font-weight:700;">مستخدم: <b>' + used + '</b> / ' + max + '</div>' +
          '<div style="height:8px;background:#e2e8f0;border-radius:99px;overflow:hidden;"><div style="width:' + pct + '%;height:100%;background:' + barColor + ';border-radius:99px;"></div></div>' +
        '</div>' +
        '<div style="width:130px;text-align:end;">' +
          (allowAddon ? '<button class="btn btn-outline btn-sm" data-addon="' + KX.esc(label) + '">+ طلب إضافي</button>' : '<span class="form-hint">مشمول</span>') +
        '</div>' +
      '</div>';
    }

    const quotaCard = UI.el(
      '<div class="card"><div class="card-title">📊 استهلاك موارد الباقة</div>' +
        quotaRow('المستخدمون', users.length, 10, true) +
        quotaRow('الفروع والمستودعات', Math.max(branches.length, warehouses.length), 5, true) +
        quotaRow('العملاء والموردون', customers.length, '∞', false) +
        quotaRow('الموظفون', employees.length, 25, true) +
        quotaRow('الفواتير وعروض الأسعار', invoices.length, '∞', false) +
        quotaRow('الأصناف والمنتجات', prods.length, '∞', false) +
        quotaRow('الخزائن والبنوك', treasuries.length, 10, false) +
      '</div>'
    );
    root.appendChild(quotaCard);

    document.getElementById('aiBackupBtn').onclick = async function () {
      const data = await KX.DB.backup();
      UI.download('korvexa-backup-' + accNo + '-' + KX.today() + '.json', JSON.stringify(data, null, 2), 'application/json');
      UI.toast('تم تنزيل نسخة احتياطية كاملة للمنشأة', 'success');
    };
    document.getElementById('aiBillingBtn').onclick = function () { Support.openSubscriptionModal(); };
    document.getElementById('aiUpgradeBtn').onclick = function () { Support.openSubscriptionModal(); };
    quotaCard.querySelectorAll('[data-addon]').forEach(function (b) {
      b.onclick = function () { UI.toast('تم تسجيل طلب زيادة (' + b.getAttribute('data-addon') + ') لحسابك #' + accNo, 'success'); };
    });
  };

  window.addEventListener('load', function () {
    setTimeout(Support.initUserDropdown, 300);
  });
})();
