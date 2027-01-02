/* ============================================================================
   Korvexa Cloud ERP — Payment Gateway (Paymob & Fawry) + Subdomain Routing
   ============================================================================ */
(function () {
  'use strict';

  const KX = (window.KX = window.KX || {});
  const UI = KX.UI;

  const PAYMENT_CONFIG = {
    mode: 'payment_links', // غيّره إلى 'edge_function' بعد نشر دوال Supabase
    edgeFunctionUrl: 'https://supabase.co',
    links: {
      starter_monthly: 'https://paymob.com',
      starter_yearly:  'https://paymob.com',
      pro_monthly:     'https://paymob.com',
      pro_yearly:      'https://paymob.com',
      business_monthly:'https://paymob.com',
      business_yearly: 'https://paymob.com',
      ent_monthly:     'https://paymob.com',
      ent_yearly:      'https://paymob.com',
      addon_user:      'https://paymob.com',
      addon_branch:    'https://paymob.com',
      addon_warehouse: 'https://paymob.com'
    }
  };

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

  async function startCheckout(itemKey, itemTitle, amountEgp, method) {
    const liveAcc = (KX.Support && KX.Support.getAccountNo) ? KX.Support.getAccountNo() : 'KX-1001';
    const userEmail = (KX.Cloud && KX.Cloud.getSession && KX.Cloud.getSession()?.user?.email) || 'client@korvexa.com';

    await KX.DB.audit('payment_initiated', 'بدء دفع إلكتروني (' + itemTitle + ') بقيمة ' + amountEgp + ' EGP عبر ' + method + ' لحساب #' + liveAcc);

    if (PAYMENT_CONFIG.mode === 'edge_function') {
      UI.toast('⏳ جارٍ الاتصال ببوابة الدفع Paymob / Fawry...', 'info');
      try {
        const res = await fetch(PAYMENT_CONFIG.edgeFunctionUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accountNo: liveAcc,
            email: userEmail,
            itemKey: itemKey,
            itemTitle: itemTitle,
            amountCents: Math.round(amountEgp * 100),
            paymentMethod: method
          })
        });
        const data = await res.json();
        if (data && data.checkoutUrl) {
          window.open(data.checkoutUrl, '_blank');
          return;
        }
        throw new Error(data.error || 'تعذر إنشاء جلسة الدفع');
      } catch (err) {
        UI.toast('⚠️ ' + err.message, 'error');
        return;
      }
    }

    const payUrl = PAYMENT_CONFIG.links[itemKey];
    if (payUrl && !payUrl.includes('KORVEXA_')) {
      window.open(payUrl, '_blank');
    } else {
      UI.modal({
        title: '💳 تأكيد بيانات الدفع الإلكتروني — حساب #' + liveAcc,
        body:
          '<div style="padding:14px;background:#f8fafc;border:1px solid var(--border);border-radius:10px;margin-bottom:12px;">' +
            '<div><b>البند المختار:</b> ' + KX.esc(itemTitle) + '</div>' +
            '<div><b>المبلغ المستحق:</b> <span style="color:var(--green);font-weight:900;">' + amountEgp + ' EGP</span></div>' +
            '<div><b>وسيلة الدفع:</b> ' + KX.esc(method) + '</div>' +
            '<div><b>رقم حسابك:</b> <span class="mono" style="font-weight:900;">' + KX.esc(liveAcc) + '</span></div>' +
          '</div>' +
          '<p style="font-size:.85rem;color:var(--muted);">ضع روابط الدفع الفعلية من حسابك في <b>Paymob</b> داخل <code>PAYMENT_CONFIG.links</code> في ملف <code>js/kx-payment-gateway.js</code>.</p>',
        okLabel: 'تم الفهم'
      });
    }
  }

  if (KX.App) {
    KX.App.openUpgradeModal = function () {
      const liveAcc = (KX.Support && KX.Support.getAccountNo) ? KX.Support.getAccountNo() : 'KX-1001';
      let isYearly = false;
      let selectedMethod = 'بطاقة بنكية (Visa / Mastercard / Meeza)';

      const m = UI.modal({
        title: '💳 بوابة الاشتراك والدفع الإلكتروني (Paymob & Fawry) — #' + liveAcc,
        wide: true,
        body:
          '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">' +
            '<div style="display:inline-flex;background:#f1f5f9;padding:4px;border-radius:10px;">' +
              '<button type="button" class="btn btn-sm btn-primary" id="pgBillM">دفع شهري</button>' +
              '<button type="button" class="btn btn-sm" id="pgBillY" style="background:transparent;">دفع سنوي (خصم 20%)</button>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:6px;">' +
              '<label style="font-size:.82rem;font-weight:800;">وسيلة الدفع:</label>' +
              '<select class="form-control" id="pgMethodSel" style="width:auto;font-weight:700;">' +
                '<option value="بطاقة بنكية (Visa / Mastercard / Meeza)">💳 بطاقة بنكية (Visa / Mastercard / Meeza)</option>' +
                '<option value="محفظة إلكترونية (Vodafone / Etisalat / Orange)">📱 محفظة إلكترونية (Vodafone Cash وغيرها)</option>' +
                '<option value="كود دفع فوري / أمان (Fawry Reference)">🧾 كود دفع نقدي (فوري Fawry / أمان)</option>' +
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
                  '<button type="button" class="btn btn-outline btn-sm pg-addon-btn" data-id="' + ad.id + '" data-name="' + ad.name + '" data-price="' + ad.price + '">دفع</button>' +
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
          const key = p.id + (isYearly ? '_yearly' : '_monthly');
          return '<div class="card" style="margin:0;display:flex;flex-direction:column;justify-content:space-between;">' +
            '<div>' +
              '<h4>' + p.name + '</h4>' +
              '<div style="font-size:1.35rem;font-weight:900;color:var(--primary);margin:6px 0;">' + price.toLocaleString('en-US') + ' EGP <small style="font-size:.72rem;">' + cycleLbl + '</small></div>' +
              '<p class="form-hint">' + p.quota + '</p>' +
            '</div>' +
            '<button type="button" class="btn btn-primary btn-sm pg-pay-btn" style="margin-top:10px;width:100%;" data-key="' + key + '" data-name="' + p.name + '" data-amt="' + totalToPay + '">اشترك الآن (' + totalToPay.toLocaleString('en-US') + ' EGP)</button>' +
          '</div>';
        }).join('');

        grid.querySelectorAll('.pg-pay-btn').forEach(function (b) {
          b.onclick = function () {
            m.close();
            startCheckout(b.dataset.key, b.dataset.name, Number(b.dataset.amt), selectedMethod);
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
          startCheckout(b.dataset.id, b.dataset.name, Number(b.dataset.price), selectedMethod);
        };
      });

      renderPlans();
    };
  }

  /* ==========================================================================
     التوجيه الذكي للنطاق الفرعي المخصص لكل مشترك (Subdomain Routing)
     ========================================================================== */
  (function initSubdomainRouting() {
    const ROOT_DOMAIN = 'korvexa.com'; // استبدله بنطاقك الرسمي فور تفعيله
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
})();
