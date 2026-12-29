/* ============================================================================
   Korvexa Cloud ERP v14.1 — Production Login & Cloud Onboarding Controller
   Full Replacement:
   - Unified Email & Password Tenant Login
   - New Company Cloud Signup with Country Dial Code & Eye Toggle
   - Platform Super-Admin Cloud Login (Supabase Auth + platform_admins check)
   ============================================================================ */
(function () {
  'use strict';

  const KX = window.KX;

  document.addEventListener('DOMContentLoaded', async function () {
    await KX.SAAS.seedPlatform();

    // Check active session
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KX.SESSION_KEY) || sessionStorage.getItem(KX.SESSION_KEY) || 'null'); } catch (e) { raw = null; }
    if (raw && raw.token) {
      if (raw.scope === 'platform') { window.location.href = 'platform.html'; return; }
      try {
        await KX.DB.use(raw.dbName);
        const rec = await KX.DB.get('sessions', raw.token);
        if (rec) { window.location.href = 'app.html'; return; }
      } catch (e) { localStorage.removeItem(KX.SESSION_KEY); }
    }

    // Populate Sectors & Countries
    const suSector = document.getElementById('suSector');
    suSector.innerHTML = KX.SAAS.SECTORS.map(s => `<option value="${s.id}">${s.icon} ${s.name}</option>`).join('');

    const suCountry = document.getElementById('suCountry');
    suCountry.innerHTML = KX.Tax.COUNTRIES.map(c =>
      `<option value="${c.code}">${c.flag} ${c.name}${c.vat != null ? ' — ض.ق.م ' + c.vat + '%' : ''}</option>`
    ).join('');

    // Auto-sync Currency & Phone Dial Code when Country changes
    const countryCurrencyMap = { EG: 'EGP', SA: 'SAR', AE: 'AED', KW: 'KWD', QA: 'QAR', BH: 'BHD', OM: 'OMR', JO: 'JOD' };
    suCountry.onchange = function () {
      const code = suCountry.value;
      const curr = countryCurrencyMap[code];
      const suCurr = document.getElementById('suCurrency');
      if (curr && Array.from(suCurr.options).some(o => o.value === curr)) {
        suCurr.value = curr;
      }
      const dialSelect = document.getElementById('suDialCode');
      if (dialSelect) {
        const match = Array.from(dialSelect.options).find(o => o.dataset.country === code);
        if (match) dialSelect.value = match.value;
      }
    };

    const alertBox = document.getElementById('loginAlert');
    function show(msg, ok) { alertBox.className = 'alert-box ' + (ok ? 'ok' : 'error'); alertBox.textContent = msg; }
    function hide() { alertBox.className = 'alert-box'; alertBox.textContent = ''; }

    // Mode Tabs
    document.querySelectorAll('.lt-btn').forEach(b => {
      b.onclick = function () {
        document.querySelectorAll('.lt-btn').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        const mode = b.getAttribute('data-mode');
        document.getElementById('paneTenant').style.display = mode === 'tenant' ? '' : 'none';
        document.getElementById('paneSignup').style.display = mode === 'signup' ? '' : 'none';
        document.getElementById('panePlatform').style.display = mode === 'platform' ? '' : 'none';
        hide();
      };
    });

    const urlMode = new URLSearchParams(window.location.search).get('mode');
    if (urlMode === 'signup' || urlMode === 'platform') {
      const btn = document.querySelector(`.lt-btn[data-mode="${urlMode}"]`);
      if (btn) btn.click();
    }

    // Unified Password Eye Toggle Helper
    function bindPasswordEye(btnId, inputId) {
      const btn = document.getElementById(btnId);
      const inp = document.getElementById(inputId);
      if (btn && inp) {
        btn.onclick = function () {
          const isPass = inp.type === 'password';
          inp.type = isPass ? 'text' : 'password';
          this.textContent = isPass ? '🙈' : '👁️';
        };
      }
    }
    bindPasswordEye('passEye', 'loginPass');
    bindPasswordEye('suPassEye', 'suPass');
    bindPasswordEye('poPassEye', 'poPass');

    function busy(btn, on, label) {
      btn.disabled = on;
      btn.textContent = on ? '⏳ جارٍ الاتصال…' : label;
    }

    async function attachTenantContext(t, memberProfile) {
      const sRaw = JSON.parse(localStorage.getItem(KX.SESSION_KEY) || sessionStorage.getItem(KX.SESSION_KEY) || 'null');
      if (!sRaw) return;
      sRaw.scope = 'tenant';
      sRaw.tenantId = t.id;
      sRaw.tenantCode = t.code;
      sRaw.dbName = t.dbName;
      sRaw.role = (memberProfile && memberProfile.role) || 'owner';
      sRaw.mustChangePassword = !!(memberProfile && memberProfile.must_change_password);
      localStorage.setItem(KX.SESSION_KEY, JSON.stringify(sRaw));
    }

    /* ---------- 1) Unified Email & Password Login ---------- */
    const btnLogin = document.getElementById('btnDoLogin');
    const passInput = document.getElementById('loginPass');
    async function doTenantLogin() {
      hide();
      const email = document.getElementById('loginEmail').value.trim().toLowerCase();
      const password = passInput.value;
      if (!email || !email.includes('@')) return show('أدخل البريد الإلكتروني المسجل', false);
      if (!password) return show('أدخل كلمة المرور', false);

      busy(btnLogin, true, '🔓 دخول إلى النظام');
      try {
        const sb = await KX.Cloud.loginUser(email, password);
        const cloudTenant = sb.tenant;
        if (!cloudTenant) throw new Error('لا توجد منشأة مرتبطة بهذا البريد الإلكتروني');

        const memberProfile = await KX.Cloud.fetchMyMemberProfile();
        if (memberProfile && memberProfile.is_active === false) {
          KX.Cloud.logoutUser();
          throw new Error('تم إيقاف حسابك بواسطة مدير المنشأة');
        }

        const dbName = 'kx_cloud_' + cloudTenant.id.slice(0, 8);
        await KX.DB.use(dbName);
        await KX.DB.seed();

        const users = await KX.DB.all('users');
        const localUser = users.find(u => u.username === 'admin') || users[0];
        const { salt, hash, algo } = await KX.Auth.hashPassword(password);
        localUser.salt = salt;
        localUser.hash = hash;
        localUser.algo = algo;
        localUser.fullName = (memberProfile && memberProfile.full_name) || cloudTenant.name_ar;
        localUser.role = (memberProfile && memberProfile.role === 'owner') ? 'admin' : (memberProfile && memberProfile.role) || 'admin';
        await KX.DB.put('users', localUser);

        await KX.Cloud.syncWorkspaceDown();
        const res = await KX.Auth.login('admin', password);
        if (!res.ok) throw new Error(res.msg);

        await attachTenantContext({ id: cloudTenant.id, code: cloudTenant.id.slice(0, 8).toUpperCase(), dbName: dbName }, memberProfile);
        show('✅ أهلاً بك ' + localUser.fullName + ' — جارٍ فتح النظام…', true);
        setTimeout(() => { window.location.href = 'app.html'; }, 450);
      } catch (e) {
        show(e.message || 'تعذر تسجيل الدخول', false);
        busy(btnLogin, false, '🔓 دخول إلى النظام');
      }
    }
    btnLogin.onclick = doTenantLogin;
    ['loginEmail', 'loginPass'].forEach(id => {
      document.getElementById(id).addEventListener('keydown', e => { if (e.key === 'Enter') doTenantLogin(); });
    });

    /* ---------- 2) Forgot Password ---------- */
    document.getElementById('btnForgotPass').onclick = async function (e) {
      e.preventDefault();
      hide();
      const email = document.getElementById('loginEmail').value.trim().toLowerCase();
      if (!email || !email.includes('@')) return show('اكتب بريدك الإلكتروني في الخانة أعلاه أولاً ثم اضغط نسيت كلمة المرور', false);
      try {
        await fetch(KX.Cloud.getUrl() + '/auth/v1/recover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'apikey': KX.Cloud.getKey() },
          body: JSON.stringify({ email: email })
        });
        show('✅ تم إرسال رابط تعيين كلمة مرور جديدة إلى بريدك الإلكتروني', true);
      } catch (err) {
        show('تعذر إرسال الرابط حالياً', false);
      }
    };

    /* ---------- 3) Admin First-Time Company Registration ---------- */
    const btnSignup = document.getElementById('btnSignup');
    btnSignup.onclick = async function () {
      hide();
      const companyName = document.getElementById('suName').value.trim();
      const ownerName = document.getElementById('suOwnerName').value.trim() || 'المدير العام';
      const email = document.getElementById('suEmail').value.trim().toLowerCase();
      const dialCode = document.getElementById('suDialCode') ? document.getElementById('suDialCode').value : '';
      const rawPhone = document.getElementById('suPhone') ? document.getElementById('suPhone').value.trim().replace(/^0+/, '') : '';
      const fullPhone = rawPhone ? (dialCode + rawPhone) : '';
      const country = suCountry.value;
      const currency = document.getElementById('suCurrency').value;
      const lang = document.getElementById('suLang').value;
      const password = document.getElementById('suPass').value;

      if (!companyName) return show('أدخل اسم المنشأة', false);
      if (!email || !email.includes('@')) return show('أدخل بريداً إلكترونياً صحيحاً', false);
      if (password.length < 6) return show('كلمة المرور يجب أن تكون 6 أحرف على الأقل', false);

      busy(btnSignup, true, '✨ إنشاء المنشأة وبدء التجربة (14 يوم)');
      try {
        const sb = await KX.Cloud.signupTenant({
          companyAr: companyName,
          companyEn: companyName,
          ownerName: ownerName,
          email: email,
          password: password,
          country: country,
          currency: currency,
          lang: lang
        });

        const tenantId = sb.tenant.id;
        const dbName = 'kx_cloud_' + tenantId.slice(0, 8);
        await KX.DB.use(dbName);
        await KX.DB.seed();

        const users = await KX.DB.all('users');
        const adminUser = users[0];
        const { salt, hash, algo } = await KX.Auth.hashPassword(password);
        adminUser.salt = salt; adminUser.hash = hash; adminUser.algo = algo; adminUser.fullName = ownerName;
        await KX.DB.put('users', adminUser);

        await KX.DB.saveSettings({
          companyName: companyName,
          email: email,
          phone: fullPhone,
          currency: currency,
          country: country
        });
        localStorage.setItem('kx_app_lang', lang);

        const res = await KX.Auth.login('admin', password);
        if (!res.ok) throw new Error(res.msg);

        await attachTenantContext({ id: tenantId, code: tenantId.slice(0, 8).toUpperCase(), dbName: dbName }, { role: 'owner', must_change_password: false });
        show('🎉 تم تأسيس منشأتك بنجاح! جارٍ الدخول للنظام…', true);
        setTimeout(() => { window.location.href = 'app.html'; }, 800);
      } catch (e) {
        show(e.message || 'تعذر إنشاء الحساب', false);
        busy(btnSignup, false, '✨ إنشاء المنشأة وبدء التجربة (14 يوم)');
      }
    };

    /* ---------- 4) Platform Super-Admin Login (Cloud Email OR Local Owner) ---------- */
    const btnPo = document.getElementById('btnPoLogin');
    btnPo.onclick = async function () {
      hide();
      const poIdentifier = document.getElementById('poUser').value.trim().toLowerCase();
      const poPassword = document.getElementById('poPass').value;
      if (!poIdentifier || !poPassword) return show('أدخل البريد الإلكتروني وكلمة المرور', false);

      busy(btnPo, true, '🛰️ دخول لوحة المنصة');
      try {
        if (poIdentifier.includes('@')) {
          // Authenticate via Supabase Auth & verify Super Admin privilege via RPC
          const sb = await KX.Cloud.loginUser(poIdentifier, poPassword);
          const checkRes = await fetch(KX.Cloud.getUrl() + '/rest/v1/rpc/admin_list_tenants', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': KX.Cloud.getKey(),
              'Authorization': 'Bearer ' + sb.access_token
            },
            body: '{}'
          });
          if (!checkRes.ok) {
            KX.Cloud.logoutUser();
            throw new Error('هذا البريد غير مسجل كمالك للمنصة في جدول platform_admins');
          }
          KX.Auth.createPlatformSession({ id: sb.user.id, username: poIdentifier, fullName: 'مالك المنصة' });
          show('✅ مرحباً بك في لوحة تحكم المنصة السحابية…', true);
          setTimeout(() => { window.location.href = 'platform.html'; }, 400);
        } else {
          // Fallback to local IndexedDB owner account
          const res = await KX.SAAS.platformLogin(poIdentifier, poPassword);
          if (!res.ok) throw new Error(res.msg);
          KX.Auth.createPlatformSession(res.user);
          window.location.href = 'platform.html';
        }
      } catch (e) {
        show(e.message || 'تعذر دخول لوحة المنصة', false);
        busy(btnPo, false, '🛰️ دخول لوحة المنصة');
      }
    };

    // Always keep Cloud Platform Login form visible by default
    const poLoginForm = document.getElementById('poLoginForm');
    const poSetup = document.getElementById('poSetup');
    if (poLoginForm) poLoginForm.style.display = '';
    if (poSetup) poSetup.style.display = 'none';

    const btnPoCreate = document.getElementById('btnPoCreate');
    if (btnPoCreate) {
      btnPoCreate.onclick = async function () {
        hide();
        const p1 = document.getElementById('poNewPass').value;
        const p2 = document.getElementById('poNewPass2').value;
        if (p1 !== p2) return show('كلمتا المرور غير متطابقتين', false);
        try {
          const u = await KX.SAAS.createOwner(document.getElementById('poNewUser').value, p1);
          const res = await KX.SAAS.platformLogin(u, p1);
          KX.Auth.createPlatformSession(res.user);
          window.location.href = 'platform.html';
        } catch (e) { show(e.message, false); }
      };
    }
  });
})();
