/* Settings, Users & Permissions (RBAC), Roles & Backup View */
(function () {
  const esc = (s) => Store.escapeHtml(s);
  const local = { tab: 'users' }; // users | restaurant | backup

  const PERM_LABELS = [
    ['dashboard', 'لوحة التحكم والمبيعات'],
    ['pos', 'نقطة البيع (POS)'],
    ['posCustomItem', 'إضافة صنف مخصّص سريع للعميل'],
    ['tables', 'إدارة الطاولات'],
    ['kds', 'شاشة المطبخ (KDS)'],
    ['shifts', 'فتح وإنهاء الشفت الخاص به'],
    ['shiftsHistory', 'الاطلاع على سجل جميع الشفتات السابقة'],
    ['editInvoices', 'تعديل الفواتير (مع حفظ سجل التعديل)'],
    ['menuView', 'عرض قائمة الطعام'],
    ['menuAdd', 'إضافة أصناف جديدة للمنيو'],
    ['menuManage', 'تعديل/حذف الأصناف ورؤية التكلفة'],
    ['inventory', 'المخزون والموردون والمصروفات'],
    ['reports', 'التقارير والأرباح وسجل الفواتير'],
    ['qr', 'منيو QR للعملاء'],
    ['settings', 'الإعدادات وإدارة المستخدمين']
  ];

  const ROLE_NAME = {
    admin: 'مدير النظام (كامل الصلاحيات)',
    cashier: 'كاشير',
    kitchen: 'شيف مطبخ',
    waiter: 'مضيف صالة'
  };

  function render(container) {
    const st = Store.get();
    const s = st.settings;

    const tabsHtml = `
      <div class="toolbar">
        <div class="tabs">
          <button class="tab-btn ${local.tab === 'users' ? 'active' : ''}" onclick="SettingsView.setTab('users')">👥 المستخدمون والصلاحيات (${(st.users || []).length})</button>
          <button class="tab-btn ${local.tab === 'restaurant' ? 'active' : ''}" onclick="SettingsView.setTab('restaurant')">🏪 بيانات المطعم والضريبة</button>
          <button class="tab-btn ${local.tab === 'backup' ? 'active' : ''}" onclick="SettingsView.setTab('backup')">🗄️ النسخ الاحتياطي</button>
        </div>
        ${local.tab === 'users' ? `<button class="btn btn-primary" onclick="SettingsView.openUserForm()">+ إضافة مستخدم جديد</button>` : ''}
      </div>
    `;

    if (local.tab === 'users') {
      const cu = Store.getCurrentUser();
      const rows = (st.users || []).map((u) => {
        const permCount = Object.values(u.permissions || {}).filter(Boolean).length;
        const badgeCls = u.role === 'admin' ? 'badge-purple' : u.role === 'cashier' ? 'badge-green' : u.role === 'kitchen' ? 'badge-amber' : 'badge-blue';
        return `
          <tr>
            <td>
              <div class="flex items-center gap-8">
                <div class="role-avatar" style="background:${u.role === 'admin' ? 'var(--purple)' : u.role === 'cashier' ? 'var(--primary)' : '#475569'}">${esc((u.fullName || u.username).charAt(0))}</div>
                <div>
                  <div class="font-bold">${esc(u.fullName)} ${cu && cu.id === u.id ? '<span class="badge badge-gray">أنت</span>' : ''}</div>
                  <div class="text-muted" style="font-size:11px;direction:ltr;text-align:start">@${esc(u.username)}</div>
                </div>
              </div>
            </td>
            <td><span class="badge ${badgeCls}">${esc(ROLE_NAME[u.role] || u.role)}</span></td>
            <td>${u.role === 'admin' ? `كافة الصلاحيات (${PERM_LABELS.length}/${PERM_LABELS.length})` : `${permCount} / ${PERM_LABELS.length} صلاحية`}</td>
            <td>
              <button class="badge ${u.active ? 'badge-green' : 'badge-red'}" style="border:none;cursor:pointer" ${cu && cu.id === u.id ? 'disabled' : `onclick="SettingsView.toggleUserActive('${u.id}')"`}>
                ${u.active ? '● نشط' : '○ موقوف'}
              </button>
            </td>
            <td>
              <div class="flex gap-6">
                <button class="btn btn-secondary btn-sm" onclick="SettingsView.openUserForm('${u.id}')">تعديل / صلاحيات</button>
                ${cu && cu.id !== u.id && u.role !== 'admin' ? `<button class="btn btn-outline-danger btn-sm" onclick="SettingsView.deleteUser('${u.id}')">حذف</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');

      container.innerHTML = tabsHtml + `
        <div class="card mb-16" style="background:var(--info-soft);border-color:var(--info)">
          <div style="font-size:13px;line-height:1.6">
            🔒 <strong>إدارة حسابات الموظفين:</strong> كل موظف يسجل الدخول باسم مستخدم وكلمة مرور خاصة به، ولا يرى إلا الأقسام المسموح بها فقط.
            <span class="text-muted">ملاحظة: يُنصح بتغيير كلمة المرور الافتراضية للمدير (<code>admin123</code>) قبل تسليم السيستم للعميل.</span>
          </div>
        </div>
        <div class="card" style="padding:0">
          <div class="table-wrap" style="border:none">
            <table class="data-table">
              <thead><tr><th>المستخدم</th><th>الدور</th><th>الصلاحيات</th><th>الحالة</th><th>إجراءات</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    if (local.tab === 'backup') {
      const stats = Store.getStorageStats();
      const daysSinceBackup = stats.lastBackupAt ? Math.floor((Date.now() - new Date(stats.lastBackupAt).getTime()) / 86400000) : null;
      const needsBackup = daysSinceBackup === null || daysSinceBackup >= 7;
      container.innerHTML = tabsHtml + `
        <div class="grid-4 mb-16">
          <div class="kpi-card"><div><div class="kpi-label">محرك قاعدة البيانات</div><div class="kpi-value text-primary" style="font-size:19px">${stats.engine === 'indexedDB' ? 'IndexedDB ✓' : 'LocalStorage'}</div><div class="kpi-meta">${stats.engine === 'indexedDB' ? 'مساحة ضخمة تكفي سنين' : 'محدود (~5MB)'}</div></div><div class="kpi-icon green">🗄️</div></div>
          <div class="kpi-card"><div><div class="kpi-label">إجمالي الفواتير المحفوظة</div><div class="kpi-value">${stats.ordersCount}</div><div class="kpi-meta">${stats.shiftsCount} شفت مسجّل</div></div><div class="kpi-icon blue">🧾</div></div>
          <div class="kpi-card"><div><div class="kpi-label">حجم البيانات الحالي</div><div class="kpi-value">${stats.mb >= 1 ? stats.mb + ' MB' : stats.kb + ' KB'}</div><div class="kpi-meta">حفظ دائم بدون حذف تلقائي</div></div><div class="kpi-icon purple">💾</div></div>
          <div class="kpi-card"><div><div class="kpi-label">آخر نسخة احتياطية</div><div class="kpi-value ${needsBackup ? 'text-warn' : 'text-primary'}" style="font-size:16px">${stats.lastBackupAt ? UI.fmtDateTime(stats.lastBackupAt) : 'لم يتم بعد'}</div><div class="kpi-meta">${needsBackup ? 'يُنصح بأخذ نسخة احتياطية' : 'النسخة حديثة ✓'}</div></div><div class="kpi-icon ${needsBackup ? 'amber' : 'green'}">🛡️</div></div>
        </div>
        ${stats.lastSaveError ? `<div class="card mb-16" style="background:var(--danger-soft);border-color:var(--danger);color:var(--danger);font-weight:700">⚠️ آخر خطأ حفظ: ${esc(stats.lastSaveError)}</div>` : ''}
        <div class="card">
          <div class="card-header"><div class="card-title">🗄️ النسخ الاحتياطي وإدارة البيانات</div></div>
          <p class="text-muted mb-12" style="font-size:13px">يتم حفظ جميع البيانات (الطلبات، الشفتات، تعديلات الفواتير، المنيو، والمستخدمين) تلقائياً في قاعدة بيانات <strong>${stats.engine}</strong> داخل هذا الجهاز بدون تاريخ انتهاء. يُنصح بحفظ نسخة JSON أسبوعياً على فلاشة أو Drive خارجي للأمان الكامل.</p>
          <div class="flex flex-wrap gap-8">
            <button class="btn btn-primary" onclick="SettingsView.exportBackup()">⬇ تحميل نسخة احتياطية (JSON)</button>
            <label class="btn btn-secondary" style="cursor:pointer">
              ⬆ استعادة نسخة احتياطية
              <input type="file" accept=".json,application/json" style="display:none" onchange="SettingsView.importBackup(event)" />
            </label>
          </div>
        </div>

        <div class="card mt-16" style="border-color:var(--danger)">
          <div class="card-header"><div class="card-title text-danger">🧹 تصفير البيانات القديمة وتسليم السيستم على نظيف</div></div>
          <p class="text-muted mb-12" style="font-size:13px;line-height:1.6">
            استخدم هذه الخيارات بعد انتهاء التجربة وقبل تسليم السيستم لصاحب المطعم. يُفضّل أخذ نسخة احتياطية JSON قبل التصفير.
          </p>
          <div class="flex flex-wrap gap-8">
            <button class="btn btn-warn" onclick="SettingsView.clearKitchen()">🧹 تصفير طلبات المطبخ النشطة فقط</button>
            <button class="btn btn-danger" onclick="SettingsView.wipeForHandover()">🧼 تسليم على نظيف (مسح الفواتير والشفتات والمصروفات مع إبقاء المنيو)</button>
            <button class="btn btn-outline-danger" onclick="SettingsView.resetDemo()">🔄 إعادة ضبط البيانات التجريبية</button>
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = tabsHtml + `
      <div class="grid-2">
        <div class="card">
          <div class="card-header"><div class="card-title">🏪 بيانات المطعم والفاتورة</div></div>
          <div class="form-grid">
            <div class="form-group full"><label class="form-label">اسم المطعم (عربي)</label><input id="set-name" class="input" value="${esc(s.restaurantName)}" /></div>
            <div class="form-group full"><label class="form-label">اسم المطعم (إنجليزي)</label><input id="set-name-en" class="input" value="${esc(s.restaurantNameEn || '')}" /></div>
            <div class="form-group"><label class="form-label">رقم الهاتف</label><input id="set-phone" class="input" value="${esc(s.phone || '')}" /></div>
            <div class="form-group"><label class="form-label">الرقم الضريبي</label><input id="set-taxno" class="input" value="${esc(s.taxNumber || '')}" /></div>
            <div class="form-group full"><label class="form-label">العنوان</label><input id="set-addr" class="input" value="${esc(s.address || '')}" /></div>
            <div class="form-group full"><label class="form-label">رسالة أسفل الفاتورة</label><input id="set-footer" class="input" value="${esc(s.receiptFooter || '')}" /></div>
            <div class="form-group full"><label class="form-label">رابط / مسار اللوجو</label><input id="set-logo" class="input" dir="ltr" value="${esc(s.logoUrl || '')}" /></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">💰 الضريبة والعملة والتوصيل</div></div>
          <div class="form-grid">
            <div class="form-group"><label class="form-label">رمز العملة</label><input id="set-curr" class="input" value="${esc(s.currency)}" /></div>
            <div class="form-group"><label class="form-label">رسوم التوصيل الافتراضية</label><input id="set-deliv" class="input" type="number" min="0" step="1" value="${s.deliveryFee}" /></div>
            <div class="form-group">
              <label class="form-label">تفعيل ضريبة القيمة المضافة</label>
              <select id="set-tax-on" class="select">
                <option value="1" ${s.taxEnabled ? 'selected' : ''}>مفعّلة</option>
                <option value="0" ${!s.taxEnabled ? 'selected' : ''}>غير مفعّلة</option>
              </select>
            </div>
            <div class="form-group"><label class="form-label">نسبة الضريبة (%)</label><input id="set-tax-rate" class="input" type="number" min="0" max="50" step="0.5" value="${s.taxRate}" /></div>
          </div>

          <button class="btn btn-primary mt-16 btn-block" onclick="SettingsView.saveSettings()">💾 حفظ الإعدادات</button>
        </div>
      </div>
    `;
  }

  function refresh() { if (App.currentRoute === 'settings') render(document.getElementById('view-container')); }
  function setTab(t) { local.tab = t; refresh(); }

  function openUserForm(userId = null) {
    const u = userId ? (Store.get().users || []).find((x) => x.id === userId) : null;
    const role = u ? u.role : 'cashier';
    const perms = u ? u.permissions : { ...Store.ROLE_PRESETS.cashier };
    UI.openModal({
      title: u ? `تعديل المستخدم: ${u.fullName}` : 'إضافة مستخدم جديد',
      size: 'wide',
      body: `
        <div class="form-grid">
          <div class="form-group"><label class="form-label">الاسم الكامل</label><input id="usr-fullname" class="input" value="${esc(u ? u.fullName : '')}" placeholder="مثال: أحمد الكاشير" /></div>
          <div class="form-group"><label class="form-label">اسم المستخدم (للدخول)</label><input id="usr-username" class="input" dir="ltr" value="${esc(u ? u.username : '')}" placeholder="cashier2" ${u && u.role === 'admin' ? 'readonly' : ''} /></div>
          <div class="form-group">
            <label class="form-label">${u ? 'كلمة مرور جديدة (اتركها فارغة للإبقاء عليها)' : 'كلمة المرور'}</label>
            <input id="usr-password" class="input" type="password" dir="ltr" placeholder="${u ? '••••••••' : 'أدخل كلمة مرور'}" />
          </div>
          <div class="form-group">
            <label class="form-label">الدور (قالب صلاحيات)</label>
            <select id="usr-role" class="select" onchange="SettingsView.applyRolePresetToForm(this.value)" ${u && u.role === 'admin' ? 'disabled' : ''}>
              <option value="cashier" ${role === 'cashier' ? 'selected' : ''}>كاشير</option>
              <option value="kitchen" ${role === 'kitchen' ? 'selected' : ''}>شيف مطبخ</option>
              <option value="waiter" ${role === 'waiter' ? 'selected' : ''}>مضيف صالة</option>
              <option value="admin" ${role === 'admin' ? 'selected' : ''}>مدير النظام (كل الصلاحيات)</option>
            </select>
          </div>
        </div>
        <div class="form-label mt-16 mb-12">الصلاحيات المخصّصة لهذا الحساب:</div>
        <div class="perm-grid" id="usr-perm-grid">
          ${PERM_LABELS.map(([key, label]) => `
            <label class="perm-item">
              <input type="checkbox" data-perm="${key}" ${perms[key] ? 'checked' : ''} ${role === 'admin' ? 'disabled' : ''} />
              <span>${label}</span>
            </label>
          `).join('')}
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="SettingsView.saveUser('${userId || ''}')">💾 حفظ المستخدم</button>
      `
    });
  }

  function applyRolePresetToForm(role) {
    const preset = Store.ROLE_PRESETS[role] || Store.ROLE_PRESETS.cashier;
    document.querySelectorAll('#usr-perm-grid input[data-perm]').forEach((cb) => {
      const k = cb.getAttribute('data-perm');
      cb.checked = Boolean(preset[k]);
      cb.disabled = role === 'admin';
    });
  }

  function saveUser(userId) {
    const st = Store.get();
    const fullName = (document.getElementById('usr-fullname')?.value || '').trim();
    const username = (document.getElementById('usr-username')?.value || '').trim().toLowerCase().replace(/\s+/g, '');
    const password = document.getElementById('usr-password')?.value || '';
    const existing = userId ? st.users.find((x) => x.id === userId) : null;
    const role = existing && existing.role === 'admin' ? 'admin' : (document.getElementById('usr-role')?.value || 'cashier');

    if (!fullName || !username) { UI.toast('أدخل الاسم الكامل واسم المستخدم', 'warn'); return; }
    if (!existing && password.length < 3) { UI.toast('كلمة المرور يجب أن تكون 3 أحرف أو أرقام على الأقل', 'warn'); return; }
    if (st.users.some((x) => x.username.toLowerCase() === username && x.id !== userId)) {
      UI.toast('اسم المستخدم مستخدم بالفعل', 'danger'); return;
    }

    const permissions = role === 'admin'
      ? { ...Store.ROLE_PRESETS.admin }
      : Array.from(document.querySelectorAll('#usr-perm-grid input[data-perm]')).reduce((acc, cb) => {
          acc[cb.getAttribute('data-perm')] = cb.checked;
          return acc;
        }, {});

    if (existing) {
      existing.fullName = fullName;
      existing.username = username;
      existing.role = role;
      existing.permissions = permissions;
      if (password) existing.passwordHash = Store.hashPassword(password);
    } else {
      st.users.push({
        id: Store.uid('usr'), username, fullName, role,
        passwordHash: Store.hashPassword(password), active: true,
        permissions, createdAt: new Date().toISOString()
      });
    }
    Store.save('users_updated');
    App.applyShellMeta();
    UI.closeModal();
    UI.toast('تم حفظ بيانات المستخدم والصلاحيات');
    refresh();
  }

  function toggleUserActive(userId) {
    const u = (Store.get().users || []).find((x) => x.id === userId);
    if (!u) return;
    u.active = !u.active;
    Store.save('users_updated');
    UI.toast(u.active ? `تم تفعيل حساب ${u.fullName}` : `تم إيقاف حساب ${u.fullName}`, 'info');
    refresh();
  }

  function deleteUser(userId) {
    const st = Store.get();
    const u = st.users.find((x) => x.id === userId);
    if (!u || u.role === 'admin') return;
    UI.confirmAction(`هل تريد حذف حساب "${u.fullName}" نهائياً؟`, () => {
      st.users = st.users.filter((x) => x.id !== userId);
      Store.save('users_deleted');
      UI.toast('تم حذف المستخدم');
      refresh();
    }, true);
  }

  function saveSettings() {
    const s = Store.get().settings;
    s.restaurantName = (document.getElementById('set-name')?.value || 'بيتزايا وكريب').trim();
    s.restaurantNameEn = (document.getElementById('set-name-en')?.value || '').trim();
    s.phone = (document.getElementById('set-phone')?.value || '').trim();
    s.taxNumber = (document.getElementById('set-taxno')?.value || '').trim();
    s.address = (document.getElementById('set-addr')?.value || '').trim();
    s.receiptFooter = (document.getElementById('set-footer')?.value || '').trim();
    s.logoUrl = (document.getElementById('set-logo')?.value || '').trim();
    s.currency = (document.getElementById('set-curr')?.value || 'ج.م').trim();
    s.deliveryFee = Math.max(0, Number(document.getElementById('set-deliv')?.value || 0));
    s.taxEnabled = document.getElementById('set-tax-on')?.value === '1';
    s.taxRate = Math.max(0, Number(document.getElementById('set-tax-rate')?.value || 0));
    Store.save('settings_updated');
    App.applyShellMeta();
    UI.toast('تم حفظ الإعدادات بنجاح');
  }

  function exportBackup() {
    Store.get().settings.lastBackupAt = new Date().toISOString();
    Store.save('backup_exported');
    const blob = new Blob([JSON.stringify(Store.get(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pizzaya-crepe-backup-${Store.todayStr()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    UI.toast('تم تحميل النسخة الاحتياطية وتحديث تاريخ آخر نسخة');
    refresh();
  }

  function importBackup(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        Store.importState(JSON.parse(reader.result));
        App.applyShellMeta();
        UI.toast('تمت استعادة البيانات بنجاح');
        App.navigate('dashboard');
      } catch (e) {
        UI.toast('ملف النسخة الاحتياطية غير صالح', 'danger');
      }
    };
    reader.readAsText(file);
  }

  function clearKitchen() {
    UI.confirmAction('سيتم مسح جميع الطلبات النشطة في شاشة المطبخ (الجديدة وقيد التحضير والجاهزة) وتحرير طاولاتها، مع الاحتفاظ بالفواتير المدفوعة القديمة. هل تريد المتابعة؟', () => {
      const count = Store.clearKitchenOrders();
      App.updateBadges();
      UI.toast(`تم تصفير ${count} طلب من شاشة المطبخ بنجاح`);
      refresh();
    }, true);
  }

  function wipeForHandover() {
    UI.confirmAction('تحذير: سيتم مسح جميع الفواتير والطلبات القديمة والشفتات والمصروفات وسجل المخزون وتصفير أرقام الفواتير إلى #1001، مع الإبقاء على اسم المطعم واللوجو والمنيو والطاولات وحسابات المستخدمين كما هي. هل أنت متأكد؟', () => {
      Store.wipeTransactionalData();
      App.updateBadges();
      UI.toast('تم تصفير السيستم بالكامل — جاهز الآن للتسليم على نظيف! ✨');
      refresh();
    }, true);
  }

  function resetDemo() {
    UI.confirmAction('سيتم إعادة تعيين جميع البيانات إلى البيانات التجريبية الافتراضية. هل أنت متأكد؟', () => {
      Store.resetDemo();
      App.applyShellMeta();
      UI.toast('تمت إعادة ضبط البيانات التجريبية', 'info');
      App.navigate('dashboard');
    }, true);
  }

  window.SettingsView = {
    render, setTab, openUserForm, applyRolePresetToForm, saveUser,
    toggleUserActive, deleteUser, saveSettings, exportBackup, importBackup,
    clearKitchen, wipeForHandover, resetDemo
  };
})();
