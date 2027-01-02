/* ============================================================================
   Korvexa Cloud ERP — Direct InstaPay & Vodafone Cash Subscription Gateway
   + Custom Tenant Subdomain Routing
   ============================================================================ */
(function () {
  'use strict';

  const KX = (window.KX = window.KX || {});
  const UI = KX.UI;

  // ضع أرقامك الافتراضية هنا (ويمكنك تعديلها أيضاً من لوحة الإدارة platform.html)
  const DEFAULT_WALLETS = {
    instapayHandle: 'badawymom@instapay',
    instapayPhone:  '+201003372099',
    vcashNumber:    '+201003372099',
    whatsappAdmin:  '2013372099', // رقم الواتساب بصيغة دولية بدون + لاستقبال الإيصالات
    receiverName:   'إدارة منصة Korvexa Cloud ERP'
  };

  async function getWalletConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem('kx_platform_wallets') || 'null');
      if (saved && (saved.vcashNumber || saved.instapayHandle)) {
        return Object.assign({}, DEFAULT_WALLETS, saved);
      }
    } catch (e) {}
    return DEFAULT_WALLETS;
  }

  const CATALOG = [
    { id: 'starter',  name: 'الباقة الأساسية (Starter)',  monthly: 350,  quota: '1 مستخدم • فرع 1 • 5 مخازن' },
    { id: 'pro',      name: 'الباقة الاحترافية (Pro)',    monthly: 650,  quota: '3 مستخدمين • فرع 1 • 5 مخازن' },
    { id: 'business', name: 'باقة الأعمال (Business)',    monthly: 1150, quota: '7 مستخدمين • 3 فروع • 10 مخازن' },
    { id: 'ent',      name: 'الباقة المؤسسية (Enterprise)',monthly: 2200, quota: '20 مستخدماً • 10 فروع • 25 مخزناً' }
  ];

  const ADDONS = [
    { id: 'addon_user',      name: '➕ مستخدم إضافي', price: 100 },
    { id: 'addon_branch',    name: '➕ فرع إضافي',    price: 150 },
    { id: 'addon_warehouse', name: '➕ مخزن إضافي',   price: 50 }
  ];

  async function openTransferCheckout(itemTitle, amountEgp, method) {
    const cfg = await getWalletConfig();
    const liveAcc = (KX.Support && KX.Support.getAccountNo) ? KX.Support.getAccountNo() : 'KX-1001';
    const companyName = (document.getElementById('topCompany') && document.getElementById('topCompany').textContent) || 'منشأة مشتركة';

    const isInsta = method === 'instapay';
    const targetAccount = isInsta ? cfg.instapayHandle : cfg.vcashNumber;
    const targetAltPhone = isInsta ? cfg.instapayPhone : '';
    const methodLabel = isInsta ? 'إنستاباي (InstaPay)' : 'فودافون كاش (Vodafone Cash)';

    await KX.DB.audit('transfer_request', 'طلب اشتراك (' + itemTitle + ') بقيمة ' + amountEgp + ' EGP عبر ' + methodLabel + ' لحساب #' + liveAcc);

    const waText = encodeURIComponent(
      'السلام عليكم، تم تحويل مبلغ الاشتراك في Korvexa Cloud ERP:\n' +
      '• رقم الحساب: ' + liveAcc + '\n' +
      '• اسم المنشأة: ' + companyName + '\n' +
      '• الباقة / الإضافة: ' + itemTitle + '\n' +
      '• المبلغ المحول: ' + amountEgp + ' EGP\n' +
      '• وسيلة التحويل: ' + methodLabel + '\n' +
      '(مرفق صورة إيصال التحويل للتفعيل)'
    );
    const waUrl = 'https://wa.me' + String(cfg.whatsappAdmin).replace(/[^0-9]/g, '') + '?text=' + waText;

    const m = UI.modal({
      title: '📲 إتمام الاشتراك عبر ' + methodLabel,
      body:
        '<div style="padding:16px;background:#f8fafc;border:1px solid var(--border);border-radius:12px;margin-bottom:14px;">' +
          '<div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span>رقم حسابك للتفعيل:</span><b class="mono" style="color:var(--primary);">' + KX.esc(liveAcc) + '</b></div>' +
          '<div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span>الباقة / الإضافة:</span><b>' + KX.esc(itemTitle) + '</b></div>' +
          '<div style="display:flex;justify-content:space-between;margin-bottom:12px;padding-bottom:10px;border-bottom:1px dashed #cbd5e1;"><span>المبلغ المطلوب تحويله:</span><b style="color:var(--green);font-size:1.15rem;">' + amountEgp.toLocaleString('en-US') + ' EGP</b></div>' +

          '<div style="font-size:.84rem;color:var(--muted);margin-bottom:6px;">قم بالتحويل إلى ' + methodLabel + ' (' + KX.esc(cfg.receiverName) + '):</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:#ffffff;border:2px solid var(--primary);padding:10px 14px;border-radius:10px;">' +
            '<b class="mono" id="kxTransferTarget" style="font-size:1.1rem;direction:ltr;">' + KX.esc(targetAccount) + '</b>' +
            '<button type="button" class="btn btn-outline btn-sm" id="btnCopyTarget">📋 نسخ</button>' +
          '</div>' +
          (targetAltPhone ? ('<div style="font-size:.8rem;color:var(--muted);margin-top:6px;">أو برقم الهاتف المسجل على إنستاباي: <b class="mono" dir="ltr">' + KX.esc(targetAltPhone) + '</b></div>') : '') +
        '</div>' +

        '<div style="display:flex;flex-direction:column;gap:8px;">' +
          '<a href="' + waUrl + '" target="_blank" class="btn btn-green" style="width:100%;padding:12px;font-size:.95rem;text-align:center;">💬 إرسال صورة الإيصال عبر واتساب للتفعيل الفوري</a>' +
          '<button type="button" class="btn btn-outline" id="btnConfirmSent" style="width:100%;">✅ تم التحويل — تسجيل طلب التفعيل في النظام</button>' +
        '</div>',
      footer: false
    });

    m.body.querySelector('#btnCopyTarget').onclick = function () {
      navigator.clipboard.writeText(targetAccount);
      UI.toast('📋 تم نسخ ' + targetAccount + ' بنجاح', 'success');
    };

    m.body.querySelector('#btnConfirmSent').onclick = async function () {
      await KX.DB.audit('transfer_submitted', 'تأكيد العميل تحويل ' + amountEgp + ' EGP عبر ' + methodLabel + ' لباقة ' + itemTitle + ' (#' + liveAcc + ')');
      m.close();
      UI.toast('🎉 تم تسجيل إشعار التحويل بنجاح وسيتم تفعيل باقتك خلال دقائق!', 'success');
    };
  }

  if (KX.App) {
    KX.App.openUpgradeModal = function () {
      const liveAcc = (KX.Support && KX.Support.getAccountNo) ? KX.Support.getAccountNo() : 'KX-1001';
      let isYearly = false;
      let selectedMethod = 'instapay';

      const m = UI.modal({
        title: '💳 الاشتراك وتجديد الباقات (InstaPay & Vodafone Cash) — #' + liveAcc,
        wide: true,
        body:
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">' +
            '<div style="display:inline-flex;background:#f1f5f9;padding:4px;border-radius:10px;">' +
              '<button type="button" class="btn btn-sm btn-primary" id="pgBillM">اشتراك شهري</button>' +
              '<button type="button" class="btn btn-sm" id="pgBillY" style="background:transparent;">اشتراك سنوي (خصم 20%)</button>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:8px;">' +
              '<label style="font-size:.82rem;font-weight:800;">وسيلة التحويل:</label>' +
              '<select class="form-control" id="pgMethodSel" style="width:auto;font-weight:800;">' +
                '<option value="instapay">⚡ إنستاباي (InstaPay)</option>' +
                '<option value="vcash">📱 فودافون كاش (Vodafone Cash)</option>' +
              '</select>' +
            '</div>' +
          '</div>' +

          '<div id="pgPlansGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;text-align:center;margin-bottom:14px;"></div>' +

          '<div style="padding:12px;background:#f8fafc;border:1px solid var(--border);border-radius:10px;">' +
            '<div style="font-weight:800;margin-bottom:8px;">➕ شراء إضافات مرنة (Add-ons):</div>' +
            '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">' +
              ADDONS.map(function (ad) {
                return '<div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;">' +
                  '<div><div style="font-weight:800;font-size:.85rem;">' + ad.name + '</div><div style="font-size:.75rem;color:var(--muted);">' + ad.price + ' EGP/شهر</div></div>' +
                  '<button type="button" class="btn btn-outline btn-sm pg-addon-btn" data-name="' + ad.name + '" data-price="' + ad.price + '">تحويل</button>' +
                '</div>';
              }).join('') +
            '</div>' +
          '</div>',
        footer: false
      });

      const grid = m.body.querySelector('#pgPlansGrid');
      const btnM = m.body.querySelector('#pgBillM');
      const btnY = m.body.querySelector('#pgBillY');
      const selMethod = m.body.querySelector('#pgMethodSel');

      selMethod.onchange = function () { selectedMethod = this.value; };

      function renderPlans() {
        const mult = isYearly ? 0.8 : 1;
        const cycleLbl = isYearly ? 'سنوي (شهرياً)' : '/ شهر';
        grid.innerHTML = CATALOG.map(function (p) {
          const price = Math.round(p.monthly * mult);
          const totalToPay = isYearly ? price * 12 : price;
          const label = p.name + (isYearly ? ' - سنوي' : ' - شهري');
          return '<div class="card" style="margin:0;display:flex;flex-direction:column;justify-content:space-between;">' +
            '<div>' +
              '<h4>' + p.name + '</h4>' +
              '<div style="font-size:1.35rem;font-weight:900;color:var(--primary);margin:6px 0;">' + price.toLocaleString('en-US') + ' EGP <small style="font-size:.72rem;">' + cycleLbl + '</small></div>' +
              '<p class="form-hint">' + p.quota + '</p>' +
            '</div>' +
            '<button type="button" class="btn btn-primary btn-sm pg-pay-btn" style="margin-top:10px;width:100%;" data-name="' + label + '" data-amt="' + totalToPay + '">تحويل (' + totalToPay.toLocaleString('en-US') + ' EGP)</button>' +
          '</div>';
        }).join('');

        grid.querySelectorAll('.pg-pay-btn').forEach(function (b) {
          b.onclick = function () {
            m.close();
            openTransferCheckout(b.dataset.name, Number(b.dataset.amt), selectedMethod);
          };
        });
      }

      btnM.onclick = function () {
        isYearly = false;
        btnM.className = 'btn btn-sm btn-primary';
        btnY.className = 'btn btn-sm';
        btnY.style.background = 'transparent';
        renderPlans();
      };
      btnY.onclick = function () {
        isYearly = true;
        btnY.className = 'btn btn-sm btn-primary';
        btnM.className = 'btn btn-sm';
        btnM.style.background = 'transparent';
        renderPlans();
      };

      m.body.querySelectorAll('.pg-addon-btn').forEach(function (b) {
        b.onclick = function () {
          m.close();
          openTransferCheckout(b.dataset.name, Number(b.dataset.price), selectedMethod);
        };
      });

      renderPlans();
    };
  }

  /* ==========================================================================
     التوجيه الذكي للنطاق الفرعي المخصص لكل مشترك (Subdomain Routing)
     ========================================================================== */
  (function initSubdomainRouting() {
    const ROOT_DOMAIN = 'korvexa.com';
    const host = window.location.hostname.toLowerCase();

    if (host.endsWith('github.io') || host.endsWith('vercel.app') || host === 'localhost' || host === '127.0.0.1') return;

    const isRoot = host === ROOT_DOMAIN || host === 'www.' + ROOT_DOMAIN;
    const isSubdomain = host.endsWith('.' + ROOT_DOMAIN) && !isRoot;

    if (isSubdomain && (window.location.pathname === '/' || window.location.pathname.endsWith('index.html'))) {
      window.location.replace('/app.html' + window.location.hash);
      return;
    }

    if (isRoot && window.location.pathname.endsWith('app.html') && KX.DB) {
      KX.DB.getSettings().then(async function (s) {
        let slug = s.companySlug || localStorage.getItem('kx_pending_slug');
        if (!slug) {
          slug = (s.companyName || 'company').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18) || 'workspace';
        }
        if (!s.companySlug) {
          await KX.DB.saveSettings({ companySlug: slug });
        }
        window.location.replace('https://' + slug + '.' + ROOT_DOMAIN + '/app.html' + window.location.hash);
      });
    }
  })();
     /* ==========================================================================
     إصلاح روابط واتساب المحظورة (about:blank#blocked) + حماية كوتا المستخدمين
     ========================================================================== */
  document.addEventListener('click', function (e) {
    const waBtn = e.target.closest('a, button');
    if (!waBtn) return;
    const txt = (waBtn.textContent || '').trim();
    const href = waBtn.getAttribute('href') || '';

    if (txt.includes('إرسال عبر واتساب') || href.startsWith('whatsapp://')) {
      e.preventDefault();
      e.stopImmediatePropagation();

      const modal = waBtn.closest('.modal, .kx-modal, [role="dialog"]') || document;
      const modalText = modal.innerText || '';
      const emailMatch = modalText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      const passMatch = modalText.match(/Kx#[0-9A-Za-z]+/);
      const loginLink = window.location.origin + '/login.html';

      const msg =
        'مرحباً بك في نظام Korvexa Cloud ERP\n' +
        'تم تفعيل حساب الدخول الخاص بك:\n' +
        '• رابط الدخول: ' + loginLink + '\n' +
        (emailMatch ? ('• البريد الإلكتروني: ' + emailMatch[0] + '\n') : '') +
        (passMatch ? ('• كلمة المرور: ' + passMatch[0] + '\n') : '');
       const cleanUrl = ['https:/', '/whatsapp.com'].join('') + encodeURIComponent(msg);
      window.open(cleanUrl, '_blank', 'noopener,noreferrer');
    }
  }, true);
  /* ==========================================================================
     فرض كوتا المستخدمين على زر (+ دعوة موظف) + زر واتساب في جدول فريق العمل
     ========================================================================== */
  document.addEventListener('click', async function (e) {
    const inviteBtn = e.target.closest('button');
    if (inviteBtn && (inviteBtn.textContent || '').includes('دعوة موظف')) {
      if (KX.DB) {
        const s = await KX.DB.getSettings();
        const quota = Object.assign({ maxUsers: 1 }, s.planQuota || {});
        const currentUsers = Object.keys(s.userBranchAccess || {}).length || 1;
        if (currentUsers >= quota.maxUsers) {
          e.preventDefault();
          e.stopImmediatePropagation();
          UI.toast('⚠️ وصلت للحد الأقصى للمستخدمين في باقتك (' + quota.maxUsers + ' مستخدم) — أضف مستخدماً إضافياً (100 EGP/شهر)', 'error');
          if (KX.App && KX.App.openUpgradeModal) KX.App.openUpgradeModal();
        }
      }
    }
  }, true);

  // إضافة خيار إرسال بيانات الدخول واتساب في قائمة (•••) بجدول فريق العمل
  const teamObserver = new MutationObserver(function () {
    if (!window.location.hash.includes('settings_users')) return;
    document.querySelectorAll('.action-menu, .dropdown-menu, [role="menu"]').forEach(function (menu) {
      if (menu.dataset.waAdded === '1') return;
      if (!(menu.innerText || '').includes('تخصيص الفروع')) return;
      menu.dataset.waAdded = '1';

      const row = menu.closest('tr');
      const rowText = row ? row.innerText : '';
      const emailMatch = rowText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      const email = emailMatch ? emailMatch[0] : '';

      const item = document.createElement('button');
      item.type = 'button';
      item.className = menu.querySelector('button')?.className || 'btn btn-sm';
      item.style.cssText = 'width:100%;text-align:right;color:#059669;font-weight:800;';
      item.innerHTML = '💬 إرسال بيانات الدخول واتساب';
      item.onclick = function () {
        const loginLink = window.location.origin + '/login.html';
        const msg =
          'مرحباً بك في نظام Korvexa Cloud ERP\n' +
          'بيانات الدخول الخاصة بك:\n' +
          '• رابط الدخول: ' + loginLink + '\n' +
          (email ? ('• البريد الإلكتروني: ' + email + '\n') : '');
        const cleanUrl = ['https:/', '/whatsapp.com'].join('') + encodeURIComponent(msg);
        window.open(cleanUrl, '_blank', 'noopener,noreferrer');
      };
      menu.prepend(item);
    });
  });

  document.addEventListener('DOMContentLoaded', function () {
    const host = document.getElementById('pageHost');
    if (host) teamObserver.observe(host, { childList: true, subtree: true });
  });

})();
