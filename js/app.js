/* Main Application Router, Auth Gate & RBAC Shell Controller */
(function () {
  const routes = {
    dashboard: () => DashboardView.render(document.getElementById('view-container')),
    pos: () => PosView.render(document.getElementById('view-container')),
    tables: () => TablesView.render(document.getElementById('view-container')),
    kds: () => KdsView.render(document.getElementById('view-container')),
    shifts: () => ShiftsView.render(document.getElementById('view-container')),
    menu: () => MenuView.render(document.getElementById('view-container')),
    inventory: () => InventoryView.render(document.getElementById('view-container')),
    reports: () => ReportsView.render(document.getElementById('view-container')),
    qr: () => QrView.render(document.getElementById('view-container')),
    settings: () => SettingsView.render(document.getElementById('view-container'))
  };

  let currentRoute = 'dashboard';
  let customerMode = false;

  function applyShellMeta() {
    const s = Store.get().settings;
    const cu = Store.getCurrentUser();
    document.documentElement.setAttribute('data-theme', s.theme || 'light');
    document.documentElement.setAttribute('dir', s.lang === 'en' ? 'ltr' : 'rtl');
    document.documentElement.setAttribute('lang', s.lang || 'ar');

    const displayName = s.lang === 'en' ? (s.restaurantNameEn || s.restaurantName) : s.restaurantName;
    document.getElementById('brand-name').textContent = displayName;
    const loginBrand = document.getElementById('login-brand-name');
    if (loginBrand) loginBrand.textContent = displayName;
    document.title = `${displayName} — نظام إدارة المطعم`;

    const logoImg = document.getElementById('brand-logo-img');
    const logoFb = document.getElementById('brand-logo-fallback');
    const loginLogo = document.getElementById('login-logo-img');
    if (logoImg && s.logoUrl) {
      logoImg.style.display = 'block';
      if (logoFb) logoFb.style.display = 'none';
      if (logoImg.getAttribute('src') !== s.logoUrl) logoImg.setAttribute('src', s.logoUrl);
    }
    if (loginLogo && s.logoUrl && loginLogo.getAttribute('src') !== s.logoUrl) {
      loginLogo.setAttribute('src', s.logoUrl);
    }
    const fav = document.getElementById('app-favicon');
    if (fav && s.logoUrl) fav.setAttribute('href', s.logoUrl);

    document.getElementById('btn-theme').textContent = s.theme === 'dark' ? '☀️' : '🌙';
    document.getElementById('btn-lang').textContent = s.lang === 'en' ? 'AR' : 'EN';
    const loginLang = document.getElementById('login-lang-btn');
    if (loginLang) loginLang.textContent = s.lang === 'en' ? 'AR' : 'EN';
    document.getElementById('btn-sound').classList.toggle('muted', !s.soundEnabled);

    const roleLabels = {
      admin: ['م', 'صلاحية كاملة'],
      cashier: ['ك', 'كاشير (صلاحيات محددة)'],
      kitchen: ['ش', 'شيف المطبخ (KDS فقط)'],
      waiter: ['و', 'مضيف الصالة']
    };
    const rm = roleLabels[(cu && cu.role) || s.activeRole] || roleLabels.cashier;
    document.getElementById('role-avatar').textContent = cu ? (cu.fullName || rm[0]).charAt(0) : rm[0];
    document.getElementById('current-user-name').textContent = cu ? cu.fullName : 'غير مسجل';
    document.getElementById('current-role-label').textContent = cu ? `${rm[1]} • @${cu.username}` : '';

    // Enforce sidebar & quick button visibility by permission
    document.querySelectorAll('#sidebar-nav .nav-item[data-route]').forEach((btn) => {
      const r = btn.getAttribute('data-route');
      btn.style.display = cu && Store.canAccessRoute(r) ? 'flex' : 'none';
    });
    const newOrderBtn = document.getElementById('topbar-new-order');
    if (newOrderBtn) newOrderBtn.style.display = cu && Store.hasPermission('pos') ? 'inline-flex' : 'none';
    const qrSideBtn = document.getElementById('btn-sidebar-qr');
    if (qrSideBtn) qrSideBtn.style.display = cu && Store.hasPermission('qr') ? 'flex' : 'none';

    const dict = UI.I18N[s.lang || 'ar'] || UI.I18N.ar;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (dict[k]) el.textContent = dict[k];
    });

    const t = dict.titles[currentRoute] || ['', ''];
    document.getElementById('page-title').textContent = t[0];
    document.getElementById('page-subtitle').textContent = t[1];

    updateBadges();
  }

  function updateBadges() {
    const st = Store.get();
    const occ = st.tables.filter((t) => t.status === 'occupied').length;
    const kds = st.orders.filter((o) => ['new', 'preparing'].includes(o.kitchenStatus)).length;
    const low = st.inventory.filter((i) => i.qty <= i.minQty).length;

    const setBadge = (id, count) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = count;
      el.style.display = count > 0 ? 'inline-block' : 'none';
    };
    setBadge('badge-tables', occ);
    setBadge('badge-kds', kds);
    setBadge('badge-inventory', low);
    const shiftBadge = document.getElementById('badge-shifts');
    if (shiftBadge) {
      const sh = Store.getActiveShift();
      shiftBadge.style.display = sh ? 'inline-block' : 'none';
      shiftBadge.textContent = sh ? (sh.type === 'morning' ? 'صباحي' : 'مسائي') : '';
    }
  }

  function showLoginScreen() {
    document.getElementById('app-shell').style.display = 'none';
    document.getElementById('customer-qr-shell').style.display = 'none';
    document.getElementById('login-screen').style.display = 'grid';
    const err = document.getElementById('login-error');
    if (err) err.style.display = 'none';
    applyShellMeta();
  }

  function showAppShell() {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('customer-qr-shell').style.display = 'none';
    document.getElementById('app-shell').style.display = 'flex';
  }

  function handleLogin(ev) {
    ev.preventDefault();
    const u = document.getElementById('login-username')?.value || '';
    const p = document.getElementById('login-password')?.value || '';
    const rem = Boolean(document.getElementById('login-remember')?.checked);
    const res = Store.login(u, p, rem);
    const errEl = document.getElementById('login-error');
    if (!res.ok) {
      if (errEl) { errEl.textContent = res.error; errEl.style.display = 'block'; }
      return;
    }
    if (errEl) errEl.style.display = 'none';
    document.getElementById('login-password').value = '';
    showAppShell();
    const dest = Store.getDefaultRouteForUser(res.user);
    UI.toast(`أهلاً بك، ${res.user.fullName}`);
    navigate(dest);
  }

  function fillDemoLogin(u, p) {
    document.getElementById('login-username').value = u;
    document.getElementById('login-password').value = p;
  }

  function toggleLoginPw() {
    const el = document.getElementById('login-password');
    if (el) el.type = el.type === 'password' ? 'text' : 'password';
  }

  function logout() {
    Store.logout();
    UI.closeModal();
    UI.toast('تم تسجيل الخروج بنجاح', 'info');
    openCustomerQr('');
  }

  function openLogin() {
    customerMode = false;
    history.replaceState(null, '', '#login');
    showLoginScreen();
  }

  function navigate(route) {
    const cu = Store.getCurrentUser();
    if (!cu) { showLoginScreen(); return; }
    if (!routes[route]) route = Store.getDefaultRouteForUser(cu);
    if (!Store.canAccessRoute(route)) {
      UI.toast('ليس لديك صلاحية للوصول إلى هذا القسم', 'danger');
      route = Store.getDefaultRouteForUser(cu);
    }
    currentRoute = route;
    App.currentRoute = route;
    customerMode = false;
    showAppShell();

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-route') === route);
    });

    toggleSidebar(false);
    applyShellMeta();
    routes[route]();
    window.scrollTo(0, 0);
    if (window.location.hash.startsWith('#qr')) {
      history.replaceState(null, '', '#' + route);
    }
  }

  function toggleSidebar(open) {
    document.getElementById('sidebar').classList.toggle('open', open);
    document.getElementById('sidebar-backdrop').classList.toggle('open', open);
  }

  function toggleTheme() {
    const s = Store.get().settings;
    s.theme = s.theme === 'dark' ? 'light' : 'dark';
    Store.save('theme');
    applyShellMeta();
  }

  function toggleLang() {
    const s = Store.get().settings;
    s.lang = s.lang === 'en' ? 'ar' : 'en';
    Store.save('lang');
    applyShellMeta();
  }

  function toggleSound() {
    const s = Store.get().settings;
    s.soundEnabled = !s.soundEnabled;
    Store.save('sound');
    applyShellMeta();
    UI.toast(s.soundEnabled ? 'تم تفعيل تنبيهات الصوت للطلبات الجديدة' : 'تم كتم تنبيهات الصوت', 'info');
    if (s.soundEnabled) UI.playChime();
  }

  function openCustomerQr(tableId = '') {
    customerMode = true;
    document.getElementById('app-shell').style.display = 'none';
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('customer-qr-shell').style.display = 'block';
    QrView.openCustomer(tableId || null);
    history.replaceState(null, '', tableId ? `#qr?table=${encodeURIComponent(tableId)}` : '#qr');
  }

  function exitCustomerQr(silent = false) {
    if (!customerMode) return;
    customerMode = false;
    document.getElementById('customer-qr-shell').style.display = 'none';
    if (!Store.getCurrentUser()) {
      showLoginScreen();
      if (!silent) history.replaceState(null, '', '#login');
      return;
    }
    showAppShell();
    if (!silent) {
      history.replaceState(null, '', '#' + currentRoute);
      navigate(currentRoute);
    }
  }

  function startClock() {
    const tick = () => {
      const el = document.getElementById('live-clock');
      if (el) el.textContent = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    };
    tick();
    setInterval(tick, 1000);
  }

  // Subscribe to store updates (including cross-tab QR orders & save errors!)
  Store.subscribe((event, payload, fromExternal) => {
    if (event === 'save_error' && payload) {
      UI.toast(`⚠️ خطأ في حفظ البيانات: ${payload.error}`, 'danger');
      return;
    }
    updateBadges();
    if (fromExternal) {
      if (event === 'new_order' && payload && Store.getCurrentUser()) {
        UI.playChime();
        UI.toast(`🔔 وصل طلب جديد #${payload.number} (${UI.orderTypeLabel(payload.source)})!`, 'info');
      }
      if (customerMode) {
        QrView.renderCustomer();
      } else if (Store.getCurrentUser() && ['kds', 'dashboard', 'tables', 'reports', 'shifts'].includes(currentRoute)) {
        routes[currentRoute]();
      }
    }
  });

  function init() {
    Store.initStorage().then(() => {
      applyShellMeta();
      startClock();

      if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      }

      const hash = window.location.hash || '';
      if (hash === '#login') {
        showLoginScreen();
      } else if (hash.startsWith('#qr')) {
        const match = hash.match(/table=([^&]+)/);
        openCustomerQr(match ? decodeURIComponent(match[1]) : '');
      } else if (Store.getCurrentUser() && routes[hash.replace('#', '')]) {
        navigate(hash.replace('#', ''));
      } else if (Store.getCurrentUser() && hash && hash !== '#') {
        navigate(Store.getDefaultRouteForUser());
      } else {
        // Default landing page = gorgeous public Customer Ordering Storefront!
        openCustomerQr('');
      }
    });
  }

  window.App = {
    currentRoute, navigate, toggleSidebar, toggleTheme, toggleLang, toggleSound,
    applyShellMeta, updateBadges, openCustomerQr, exitCustomerQr,
    openLogin, handleLogin, fillDemoLogin, toggleLoginPw, logout
  };

  document.addEventListener('DOMContentLoaded', init);
})();
