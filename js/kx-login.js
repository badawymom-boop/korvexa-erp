/* =========================================================
   Korvexa Cloud ERP v10 — kx-login.js
   Login controller for login.html with 3 modes:
   1) Tenant login (company code + user + password)
   2) New subscriber signup (14-day trial, instant workspace)
   3) Platform owner login (Korvexa Cloud Platform console)
   ========================================================= */
(function () {
  'use strict';

  const KX = window.KX;
  const UI = KX.UI;

  document.addEventListener('DOMContentLoaded', async function () {
    // platform DB must exist before any login attempt (settings only — no public default owner)
    await KX.SAAS.seedPlatform();

    // cloud configured on this device? silently refresh platform data (owner record, tenants)
    await KX.Cloud.quietPull();

    // already logged in? route to the right surface
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KX.SESSION_KEY) || sessionStorage.getItem(KX.SESSION_KEY) || 'null'); } catch (e) { raw = null; }
    if (raw && raw.token) {
      if (raw.scope === 'platform') { window.location.href = 'platform.html'; return; }
      // verify tenant session still valid
      try {
        await KX.DB.use(raw.dbName);
        const rec = await KX.DB.get('sessions', raw.token);
        if (rec) { window.location.href = 'app.html'; return; }
      } catch (e) { localStorage.removeItem(KX.SESSION_KEY); }
    }

    // populate selects
    const suSector = document.getElementById('suSector');
    suSector.innerHTML = KX.SAAS.SECTORS.map(function (s) {
      return '<option value="' + s.id + '">' + s.icon + ' ' + s.name + ' (×' + s.mult.toFixed(2) + ')</option>';
    }).join('');
    const suCountry = document.getElementById('suCountry');
    suCountry.innerHTML = KX.Tax.COUNTRIES.map(function (c) {
      return '<option value="' + c.code + '">' + c.flag + ' ' + c.name + (c.vat != null ? ' — ض.ق.م ' + c.vat + '%' : '') + '</option>';
    }).join('');

    const alertBox = document.getElementById('loginAlert');
    function show(msg, ok) { alertBox.className = 'alert-box ' + (ok ? 'ok' : 'error'); alertBox.textContent = msg; }
    function hide() { alertBox.className = 'alert-box'; alertBox.textContent = ''; }

    // mode tabs
    document.querySelectorAll('.lt-btn').forEach(function (b) {
      b.onclick = function () {
        document.querySelectorAll('.lt-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        const mode = b.getAttribute('data-mode');
        document.getElementById('paneTenant').style.display = mode === 'tenant' ? '' : 'none';
        document.getElementById('paneSignup').style.display = mode === 'signup' ? '' : 'none';
        document.getElementById('panePlatform').style.display = mode === 'platform' ? '' : 'none';
        hide();
      };
    });
    // deep link: login.html?mode=signup|platform
    const urlMode = new URLSearchParams(window.location.search).get('mode');
    if (urlMode === 'signup' || urlMode === 'platform') {
      const btn = document.querySelector('.lt-btn[data-mode="' + urlMode + '"]');
      if (btn) btn.click();
    }

    const passInput = document.getElementById('loginPass');
    document.getElementById('passEye').onclick = function () {
      const isPass = passInput.type === 'password';
      passInput.type = isPass ? 'text' : 'password';
      this.textContent = isPass ? '🙈' : '👁️';
    };

    function busy(btn, on, label) {
      btn.disabled = on;
      btn.textContent = on ? '⏳ جارٍ التحقق…' : label;
    }

    /** Persist tenant context into the live session (local + DB row). */
    async function attachTenantContext(t) {
      const raw = JSON.parse(localStorage.getItem(KX.SESSION_KEY) || sessionStorage.getItem(KX.SESSION_KEY) || 'null');
      if (!raw) return;
      raw.scope = 'tenant'; raw.tenantId = t.id; raw.tenantCode = t.code; raw.dbName = t.dbName;
      if (localStorage.getItem(KX.SESSION_KEY)) localStorage.setItem(KX.SESSION_KEY, JSON.stringify(raw));
      if (sessionStorage.getItem(KX.SESSION_KEY)) sessionStorage.setItem(KX.SESSION_KEY, JSON.stringify(raw));
      try {
        const rec = await KX.DB.get('sessions', raw.token);
        if (rec) {
          rec.scope = 'tenant'; rec.tenantId = t.id; rec.tenantCode = t.code; rec.dbName = t.dbName;
          await KX.DB.put('sessions', rec);
        }
      } catch (e) { /* noop */ }
    }

    /* ---------- 1) tenant login ---------- */
    const btnLogin = document.getElementById('btnDoLogin');
    async function doTenantLogin() {
      hide();
      const code = document.getElementById('tenantCode').value.trim().toUpperCase();
      const username = document.getElementById('loginUser').value.trim();
      const password = document.getElementById('loginPass').value;
      if (!code) return show('أدخل كود المنشأة (مثال: KX3A9FQ)', false);
      busy(btnLogin, true, '🔓 دخول نظام المنشأة');
      try {
        const t = await KX.SAAS.tenantByCode(code);
        if (!t) { show('لا توجد منشأة بهذا الكود — تأكد من الكود أو أنشئ حساباً جديداً', false); busy(btnLogin, false, '🔓 دخول نظام المنشأة'); return; }
        if (t.suspended) { show('اشتراك هذه المنشأة موقوف من مالك المنصة', false); busy(btnLogin, false, '🔓 دخول نظام المنشأة'); return; }
        const st = KX.SAAS.status(t);
        if (st.st === 'منتهي') { show('انتهى اشتراك المنشأة — راجع مالك المنصة للتجديد (الكود: ' + t.code + ')', false); busy(btnLogin, false, '🔓 دخول نظام المنشأة'); return; }
        await KX.DB.use(t.dbName);
        await KX.DB.seed();
        const res = await KX.Auth.login(username, password);
        if (!res.ok) { show(res.msg, false); busy(btnLogin, false, '🔓 دخول نظام المنشأة'); return; }
        // remember-me handling
        if (!document.getElementById('rememberMe').checked) {
          const data = localStorage.getItem(KX.SESSION_KEY);
          if (data) { sessionStorage.setItem(KX.SESSION_KEY, data); localStorage.removeItem(KX.SESSION_KEY); }
        }
        await attachTenantContext(t);
        show('✅ أهلاً بك في ' + t.name + ' — جارٍ فتح النظام…', true);
        setTimeout(function () { window.location.href = 'app.html'; }, 400);
      } catch (e) {
        show('خطأ: ' + (e.message || 'تعذر فتح قاعدة بيانات المنشأة'), false);
        busy(btnLogin, false, '🔓 دخول نظام المنشأة');
      }
    }
    btnLogin.onclick = doTenantLogin;
    ['tenantCode', 'loginUser', 'loginPass'].forEach(function (id) {
      document.getElementById(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') doTenantLogin(); });
    });
    document.getElementById('tenantCode').focus();

    /* ---------- 2) signup (trial) ---------- */
    const btnSignup = document.getElementById('btnSignup');
    btnSignup.onclick = async function () {
      hide();
      const name = document.getElementById('suName').value.trim();
      const username = document.getElementById('suUser').value.trim().toLowerCase() || 'admin';
      const password = document.getElementById('suPass').value;
      if (!name) return show('أدخل اسم المنشأة', false);
      if (password.length < 6) return show('كلمة مرور المدير يجب أن تكون 6 أحرف على الأقل', false);
      busy(btnSignup, true, '✨ ابدأ التجربة المجانية 14 يوم (كل الوحدات)');
      try {
        const t = await KX.SAAS.createTenant({
          name: name, sectorId: suSector.value, country: suCountry.value,
          phone: document.getElementById('suPhone').value.trim(),
          planId: 'trial', durationId: 'm',
          adminUser: username, adminPass: password, demo: false
        });
        await KX.DB.use(t.dbName);
        const res = await KX.Auth.login(username, password);
        if (!res.ok) throw new Error(res.msg);
        await attachTenantContext(t);
        show('🎉 تم إنشاء مساحة عملك! كود منشأتك: ' + t.code + ' — احفظه للدخول لاحقاً', true);
        setTimeout(function () { window.location.href = 'app.html'; }, 1200);
      } catch (e) {
        show(e.message || 'تعذر إنشاء الحساب', false);
        busy(btnSignup, false, '✨ ابدأ التجربة المجانية 14 يوم (كل الوحدات)');
      }
    };

    /* ---------- 3) platform owner ---------- */
    const btnPo = document.getElementById('btnPoLogin');
    btnPo.onclick = async function () {
      hide();
      busy(btnPo, true, '🛰️ دخول لوحة المنصة');
      const res = await KX.SAAS.platformLogin(document.getElementById('poUser').value, document.getElementById('poPass').value);
      if (!res.ok) { show(res.msg, false); busy(btnPo, false, '🛰️ دخول لوحة المنصة'); return; }
      KX.Auth.createPlatformSession(res.user);
      show('✅ مرحباً — جارٍ فتح لوحة المنصة…', true);
      setTimeout(function () { window.location.href = 'platform.html'; }, 350);
    };
    ['poUser', 'poPass'].forEach(function (id) {
      document.getElementById(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') btnPo.click(); });
    });

    // first-run vs normal login: show the setup panel when no owner exists on this browser
    const poLoginForm = document.getElementById('poLoginForm');
    const poSetup = document.getElementById('poSetup');
    const poReset = document.getElementById('poReset');
    const btnPoResetToggle = document.getElementById('btnPoResetToggle');
    async function refreshOwnerView() {
      const exists = await KX.SAAS.ownerExists();
      poSetup.style.display = exists ? 'none' : '';
      poLoginForm.style.display = exists ? '' : 'none';
      poReset.style.display = 'none';
      btnPoResetToggle.textContent = exists ? '🔑 نسيت كلمة المرور؟ استعادة حساب المالك' : '🔑 لديك حساب بالفعل؟ العودة لتسجيل الدخول';
      return exists;
    }
    refreshOwnerView();

    // first-run: create the private owner account and enter the console directly
    const btnPoCreate = document.getElementById('btnPoCreate');
    btnPoCreate.onclick = async function () {
      hide();
      const p1 = document.getElementById('poNewPass').value;
      const p2 = document.getElementById('poNewPass2').value;
      if (p1 !== p2) { show('كلمتا المرور غير متطابقتين', false); return; }
      busy(btnPoCreate, true, '✅ إنشاء حساب المالك والدخول');
      try {
        const u = await KX.SAAS.createOwner(
          document.getElementById('poNewUser').value,
          p1
        );
        const res = await KX.SAAS.platformLogin(u, p1);
        if (!res.ok) throw new Error(res.msg);
        KX.Auth.createPlatformSession(res.user);
        show('✅ تم إنشاء حسابك الخاص — احفظ اسم المستخدم وكلمة المرور في مكان آمن، جارٍ فتح لوحة المنصة…', true);
        setTimeout(function () { window.location.href = 'platform.html'; }, 900);
      } catch (e) {
        show(e.message || 'تعذر إنشاء الحساب', false);
        busy(btnPoCreate, false, '✅ إنشاء حساب المالك والدخول');
      }
    };

    // recovery toggle
    btnPoResetToggle.onclick = async function () {
      hide();
      const exists = poLoginForm.style.display !== 'none';
      if (exists) {
        poLoginForm.style.display = 'none';
        poSetup.style.display = 'none';
        poReset.style.display = '';
      } else {
        poReset.style.display = 'none';
        await refreshOwnerView();
      }
    };

    // recovery apply: set a NEW private password for the local owner
    const btnPoResetApply = document.getElementById('btnPoResetApply');
    btnPoResetApply.onclick = async function () {
      hide();
      busy(btnPoResetApply, true, '🔑 تعيين كلمة المرور الجديدة');
      try {
        await KX.SAAS.resetOwnerPassword(
          document.getElementById('poResetPass').value,
          document.getElementById('poResetPass2').value
        );
        document.getElementById('poResetPass').value = '';
        document.getElementById('poResetPass2').value = '';
        await refreshOwnerView();
        document.getElementById('poUser').value = 'owner';
        show('✅ تم تعيين كلمة المرور الجديدة لهذا المتصفح — ادخل الآن واحتفظ بها في مكان آمن', true);
      } catch (e) {
        show(e.message || 'تعذر التعيين', false);
      }
      busy(btnPoResetApply, false, '🔑 تعيين كلمة المرور الجديدة');
    };
    if (KX.Cloud && KX.Cloud.configured()) document.getElementById('poResetCloudNote').style.display = ''; // noop element safety

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline optional */ });
    }
  });
})();
