/* Shared UI Helpers: Modals, Toasts, Thermal Receipt, CSV Export, Audio Chime, Labels */
(function () {
  const esc = (s) => Store.escapeHtml(s);

  const I18N = {
    ar: {
      appSubtitle: 'نظام إدارة متكامل',
      navDashboard: 'لوحة التحكم',
      navPos: 'نقطة البيع (POS)',
      navTables: 'إدارة الطاولات',
      navKds: 'شاشة المطبخ (KDS)',
      navShifts: 'إدارة وإنهاء الشفت',
      navMenu: 'قائمة الطعام',
      navInventory: 'المخزون والمصروفات',
      navReports: 'التقارير والفواتير',
      navQr: 'منيو QR للعملاء',
      navSettings: 'الإعدادات',
      openCustomerMenu: 'معاينة منيو العملاء',
      backToStorefront: 'العودة لواجهة الطلبات (العملاء)',
      newOrder: 'طلب جديد',
      logoutBtn: 'تسجيل الخروج',
      loginSubtitle: 'سجّل الدخول باسم المستخدم وكلمة المرور',
      usernameLabel: 'اسم المستخدم',
      passwordLabel: 'كلمة المرور',
      rememberMe: 'تذكّر تسجيل الدخول على هذا الجهاز',
      loginBtn: 'تسجيل الدخول',
      demoAccountsTitle: 'الحسابات الافتراضية للتجربة (يُنصح بتغييرها بعد البيع)',
      titles: {
        dashboard: ['لوحة التحكم', 'ملخص أداء المطعم والطلبات النشطة اليوم'],
        pos: ['نقطة البيع (POS)', 'إنشاء الطلبات وإرسالها للمطبخ وإصدار الفواتير'],
        tables: ['إدارة الطاولات', 'خريطة الصالة وحالات الطاولات والحجوزات'],
        kds: ['شاشة المطبخ (KDS)', 'متابعة تجهيز الطلبات في الزمن الحقيقي'],
        shifts: ['إدارة وإنهاء الشفت', 'فتح وتسليم الشفت الصباحي والمسائي وحساب صافي الدرج'],
        menu: ['إدارة قائمة الطعام', 'التصنيفات والأصناف والأسعار والتوافر'],
        inventory: ['المخزون والموردون والمصروفات', 'مراقبة الكميات وتنبيهات النقص والمصاريف اليومية'],
        reports: ['التقارير والأرباح والفواتير', 'تحليلات المبيعات وصافي الربح وسجل الفواتير'],
        qr: ['منيو QR للعملاء', 'توليد باركود الطاولات والطلب الذاتي المباشر'],
        settings: ['الإعدادات والأدوار', 'بيانات المطعم والضريبة والعملة والنسخ الاحتياطي']
      }
    },
    en: {
      appSubtitle: 'All-in-One POS Suite',
      navDashboard: 'Dashboard',
      navPos: 'Point of Sale',
      navTables: 'Tables',
      navKds: 'Kitchen (KDS)',
      navShifts: 'Shifts & Closing',
      navMenu: 'Menu',
      navInventory: 'Inventory & Costs',
      navReports: 'Reports & Invoices',
      navQr: 'QR Menu',
      navSettings: 'Settings',
      openCustomerMenu: 'Customer QR Preview',
      backToStorefront: 'Back to Ordering Storefront',
      newOrder: 'New Order',
      logoutBtn: 'Sign Out',
      loginSubtitle: 'Sign in with your username and password',
      usernameLabel: 'Username',
      passwordLabel: 'Password',
      rememberMe: 'Remember me on this device',
      loginBtn: 'Sign In',
      demoAccountsTitle: 'Default demo accounts (change passwords after delivery)',
      titles: {
        dashboard: ['Dashboard', 'Today’s restaurant overview & live activity'],
        pos: ['Point of Sale (POS)', 'Create orders, send to kitchen & print invoices'],
        tables: ['Tables Management', 'Floor status, active bills & reservations'],
        kds: ['Kitchen Display (KDS)', 'Real-time order preparation board'],
        shifts: ['Shifts & Closing', 'Open/close morning & evening shifts with Z-Report'],
        menu: ['Menu Management', 'Categories, items, pricing & availability'],
        inventory: ['Inventory, Suppliers & Expenses', 'Stock tracking, low-stock alerts & daily expenses'],
        reports: ['Reports, Profit & Invoices', 'Sales analytics, net profit & invoice history'],
        qr: ['Customer QR Menu', 'Printable table QR codes & self-ordering'],
        settings: ['Settings & Roles', 'Restaurant info, tax, currency & backups']
      }
    }
  };

  function orderTypeLabel(type) {
    const map = {
      dinein: 'صالة',
      takeaway: 'سفري',
      delivery: 'توصيل',
      qr: 'طلب QR'
    };
    return map[type] || type;
  }

  function orderTypeBadge(type) {
    const cls = {
      dinein: 'badge-green',
      takeaway: 'badge-amber',
      delivery: 'badge-blue',
      qr: 'badge-purple'
    }[type] || 'badge-gray';
    const icon = { dinein: '🍽️', takeaway: '🛍️', delivery: '🛵', qr: '📱' }[type] || '•';
    return `<span class="badge ${cls}">${icon} ${orderTypeLabel(type)}</span>`;
  }

  function paymentMethodLabel(m) {
    return { cash: 'نقدي (كاش)', card: 'بطاقة / مدى', transfer: 'تحويل بنكي', split: 'مقسّم' }[m] || m;
  }

  function kitchenStatusLabel(s) {
    return {
      new: 'جديد',
      preparing: 'قيد التحضير',
      ready: 'جاهز',
      served: 'تم التسليم',
      cancelled: 'ملغي'
    }[s] || s;
  }

  function tableStatusLabel(s) {
    return {
      available: 'متاحة',
      occupied: 'مشغولة',
      reserved: 'محجوزة',
      cleaning: 'تحتاج تنظيف'
    }[s] || s;
  }

  function fmtDateTime(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    return d.toLocaleString('ar-SA', { dateStyle: 'short', timeStyle: 'short' });
  }

  function fmtTime(iso) {
    if (!iso) return '-';
    return new Date(iso).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
  }

  function elapsedMinutes(iso) {
    return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  }

  function fmtElapsedTimer(iso) {
    const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function toast(message, type = 'success') {
    const c = document.getElementById('toast-container');
    if (!c) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const icon = { success: '✅', warn: '⚠️', danger: '❌', info: 'ℹ️' }[type] || '✅';
    el.innerHTML = `<span>${icon}</span><span>${esc(message)}</span>`;
    c.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.2s';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function playChime() {
    if (!Store.get().settings.soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;
      [660, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.26);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.28);
      });
    } catch (e) { /* audio blocked until user interaction */ }
  }

  function openModal({ title, body, footer = '', size = '' }) {
    const root = document.getElementById('modal-root');
    const dialog = document.getElementById('modal-dialog');
    dialog.className = `modal-dialog ${size}`;
    document.getElementById('modal-title').textContent = title || '';
    document.getElementById('modal-body').innerHTML = body || '';
    document.getElementById('modal-footer').innerHTML = footer || '';
    document.getElementById('modal-footer').style.display = footer ? 'flex' : 'none';
    root.style.display = 'grid';
  }

  function closeModal() {
    document.getElementById('modal-root').style.display = 'none';
  }

  function onBackdropClick(ev) {
    if (ev.target && ev.target.id === 'modal-root') closeModal();
  }

  function confirmAction(message, onConfirm, danger = false) {
    window.__uiConfirmCb = () => { closeModal(); onConfirm(); };
    openModal({
      title: 'تأكيد الإجراء',
      size: 'narrow',
      body: `<p style="font-size:14px;line-height:1.6">${esc(message)}</p>`,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" onclick="window.__uiConfirmCb && window.__uiConfirmCb()">تأكيد</button>
      `
    });
  }

  function buildReceiptHtml(order) {
    const st = Store.get();
    const s = st.settings;
    const tbl = order.tableId ? st.tables.find((t) => t.id === order.tableId) : null;
    const rows = order.items.map((it) => `
      <tr>
        <td>
          ${esc(it.name)}
          ${it.mods && it.mods.length ? `<div style="font-size:10px;color:#444">+ ${esc(it.mods.join('، '))}</div>` : ''}
          ${it.note ? `<div style="font-size:10px;color:#444">(${esc(it.note)})</div>` : ''}
        </td>
        <td style="text-align:center">${it.qty}</td>
        <td class="num">${(it.unitPrice * it.qty).toFixed(2)}</td>
      </tr>
    `).join('');

    const logoSrc = s.logoUrl || 'assets/logo.jpg';
    return `
      <div class="receipt-preview">
        <div class="receipt-center">
          <img class="receipt-logo" src="${esc(logoSrc)}" alt="${esc(s.restaurantName)}" onerror="this.style.display='none'" />
          <div style="font-size:17px;font-weight:800">${esc(s.restaurantName)}</div>
          <div>${esc(s.address)}</div>
          <div>هاتف: ${esc(s.phone)}</div>
          ${s.taxNumber ? `<div>الرقم الضريبي: ${esc(s.taxNumber)}</div>` : ''}
        </div>
        <hr class="receipt-hr" />
        <div class="receipt-row"><span>رقم الطلب:</span><strong>#${order.number}</strong></div>
        <div class="receipt-row"><span>النوع:</span><span>${orderTypeLabel(order.type)}${tbl ? ' — ' + esc(tbl.name) : ''}</span></div>
        <div class="receipt-row"><span>التاريخ:</span><span>${fmtDateTime(order.createdAt)}</span></div>
        ${order.createdBy ? `<div class="receipt-row"><span>الكاشير:</span><span>${esc(order.createdBy)}</span></div>` : ''}
        ${order.customerName ? `<div class="receipt-row"><span>العميل:</span><span>${esc(order.customerName)}</span></div>` : ''}
        ${order.customerPhone ? `<div class="receipt-row"><span>الجوال:</span><span>${esc(order.customerPhone)}</span></div>` : ''}
        ${order.customerAddress ? `<div style="font-size:11px">العنوان: ${esc(order.customerAddress)}</div>` : ''}
        <hr class="receipt-hr" />
        <table class="receipt-table">
          <thead>
            <tr><th>الصنف</th><th style="text-align:center">كمية</th><th class="num">الإجمالي</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <hr class="receipt-hr" />
        <div class="receipt-row"><span>المجموع الفرعي</span><span>${Store.fmtMoney(order.subtotal)}</span></div>
        ${order.discount > 0 ? `<div class="receipt-row"><span>الخصم</span><span>-${Store.fmtMoney(order.discount)}</span></div>` : ''}
        ${s.taxEnabled ? `<div class="receipt-row"><span>الضريبة (${s.taxRate}%)</span><span>${Store.fmtMoney(order.tax)}</span></div>` : ''}
        ${order.deliveryFee > 0 ? `<div class="receipt-row"><span>رسوم التوصيل</span><span>${Store.fmtMoney(order.deliveryFee)}</span></div>` : ''}
        <div class="receipt-row receipt-total"><span>الإجمالي</span><span>${Store.fmtMoney(order.total)}</span></div>
        <div class="receipt-row" style="margin-top:6px"><span>حالة الدفع:</span><strong>${order.paymentStatus === 'paid' ? 'مدفوع' : order.paymentStatus === 'refunded' ? 'مسترجع' : 'غير مدفوع'}</strong></div>
        ${order.paymentStatus === 'paid' ? `<div class="receipt-row"><span>طريقة الدفع:</span><span>${paymentMethodLabel(order.paymentMethod)}</span></div>` : ''}
        ${order.editHistory && order.editHistory.length ? `<div style="font-size:10px;text-align:center;margin-top:4px;border-top:1px dotted #000;padding-top:3px">⚠ تم تعديل هذه الفاتورة (${order.editHistory.length} مرة)</div>` : ''}
        <hr class="receipt-hr" />
        <div class="receipt-center" style="font-size:11px">${esc(s.receiptFooter)}</div>
        <div class="receipt-center" style="margin-top:6px;letter-spacing:3px;font-weight:700">|||| || ||| |||| |||</div>
      </div>
    `;
  }

  function shiftTypeLabel(t) {
    return t === 'evening' ? '🌙 شفت مسائي' : '☀️ شفت صباحي';
  }

  function buildShiftReportHtml(sh) {
    const s = Store.get().settings;
    const varLabel = sh.variance === 0 ? 'مطابق (0)' : sh.variance < 0 ? `عجز ${Store.fmtMoney(Math.abs(sh.variance))}` : `زيادة +${Store.fmtMoney(sh.variance)}`;
    return `
      <div class="receipt-preview">
        <div class="receipt-center">
          <div style="font-size:17px;font-weight:800">${esc(s.restaurantName)}</div>
          <div style="font-weight:700;margin-top:2px">تقرير إغلاق الشفت (Z-Report)</div>
        </div>
        <hr class="receipt-hr" />
        <div class="receipt-row"><span>رقم الشفت:</span><strong>#${sh.number}</strong></div>
        <div class="receipt-row"><span>النوع:</span><span>${shiftTypeLabel(sh.type)}</span></div>
        <div class="receipt-row"><span>الكاشير:</span><span>${esc(sh.openedByName)}</span></div>
        <div class="receipt-row"><span>وقت الفتح:</span><span>${fmtDateTime(sh.openedAt)}</span></div>
        <div class="receipt-row"><span>وقت الإغلاق:</span><span>${fmtDateTime(sh.closedAt)}</span></div>
        <hr class="receipt-hr" />
        <div class="receipt-row"><span>عدد الفواتير المدفوعة:</span><strong>${sh.ordersCount}</strong></div>
        <div class="receipt-row"><span>مبيعات كاش:</span><span>${Store.fmtMoney(sh.cashSales)}</span></div>
        <div class="receipt-row"><span>مبيعات بطاقة:</span><span>${Store.fmtMoney(sh.cardSales)}</span></div>
        <div class="receipt-row"><span>تحويل بنكي:</span><span>${Store.fmtMoney(sh.transferSales)}</span></div>
        <div class="receipt-row"><span>إجمالي الخصومات:</span><span>${Store.fmtMoney(sh.totalDiscounts)}</span></div>
        <div class="receipt-row"><span>المسترجع:</span><span>${Store.fmtMoney(sh.totalRefunds)}</span></div>
        <div class="receipt-row receipt-total"><span>صافي مبيعات الشفت:</span><span>${Store.fmtMoney(sh.netSales)}</span></div>
        <hr class="receipt-hr" />
        <div class="receipt-row"><span>عهدة بداية الدرج:</span><span>${Store.fmtMoney(sh.openingCash)}</span></div>
        <div class="receipt-row"><span>+ مبيعات الكاش:</span><span>${Store.fmtMoney(sh.cashSales)}</span></div>
        <div class="receipt-row"><span>− مصروفات الدرج:</span><span>${Store.fmtMoney(sh.drawerExpenses)}</span></div>
        <div class="receipt-row"><strong>المتوقع في الدرج:</strong><strong>${Store.fmtMoney(sh.expectedCash)}</strong></div>
        <div class="receipt-row"><strong>الفعلي بعد الجرد:</strong><strong>${Store.fmtMoney(sh.actualCash)}</strong></div>
        <div class="receipt-row receipt-total"><span>الفرق (عجز/زيادة):</span><span>${varLabel}</span></div>
        ${sh.note ? `<hr class="receipt-hr" /><div style="font-size:11px">ملاحظة: ${esc(sh.note)}</div>` : ''}
        <hr class="receipt-hr" />
        <div class="receipt-center" style="font-size:11px">توقيع الكاشير: ___________ &nbsp; المدير: ___________</div>
      </div>
    `;
  }

  function showShiftReportModal(shiftId) {
    const sh = (Store.get().shifts || []).find((x) => x.id === shiftId);
    if (!sh) return;
    window.__printShiftId = shiftId;
    openModal({
      title: `تقرير إغلاق الشفت #${sh.number}`,
      size: 'narrow',
      body: buildShiftReportHtml(sh),
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إغلاق</button>
        <button class="btn btn-primary" onclick="UI.printShiftReport(window.__printShiftId)">🖨️ طباعة Z-Report</button>
      `
    });
  }

  function printShiftReport(shiftId) {
    const sh = (Store.get().shifts || []).find((x) => x.id === shiftId);
    if (!sh) return;
    document.getElementById('print-area').innerHTML = buildShiftReportHtml(sh);
    window.print();
  }

  /* -------- Reusable Edit Invoice Modal (with Audit Log) -------- */
  let editCtx = null;

  function openEditInvoiceModal(orderId, onSaved = null) {
    if (!Store.hasPermission('editInvoices')) {
      toast('ليس لديك صلاحية لتعديل الفواتير', 'danger'); return;
    }
    const ord = Store.get().orders.find((o) => o.id === orderId);
    if (!ord) return;
    editCtx = {
      orderId,
      onSaved,
      type: ord.type,
      discount: ord.discount || 0,
      paymentMethod: ord.paymentMethod || 'cash',
      customerName: ord.customerName || '',
      customerPhone: ord.customerPhone || '',
      note: ord.note || '',
      reason: '',
      items: ord.items.map((it) => ({ ...it }))
    };
    renderEditInvoiceModal();
  }

  function renderEditInvoiceModal() {
    if (!editCtx) return;
    const st = Store.get();
    const ord = st.orders.find((o) => o.id === editCtx.orderId);
    if (!ord) return;
    const totals = Store.calcTotals(editCtx.items, editCtx.type, editCtx.discount);

    const itemsRows = editCtx.items.map((it, i) => `
      <div class="flex items-center justify-between gap-8" style="padding:8px;border:1px solid var(--border);border-radius:8px;margin-bottom:6px;background:var(--surface-2)">
        <div style="flex:1;min-width:0">
          <div class="font-bold" style="font-size:13px">${esc(it.name)}</div>
        </div>
        <input class="input" type="number" step="0.5" min="0" style="width:78px;padding:4px 6px;text-align:center" value="${it.unitPrice}" onchange="UI.editInvChangePrice(${i}, this.value)" title="السعر" />
        <div class="qty-ctrl">
          <button type="button" onclick="UI.editInvChangeQty(${i}, -1)">-</button>
          <span>${it.qty}</span>
          <button type="button" onclick="UI.editInvChangeQty(${i}, 1)">+</button>
        </div>
        <strong style="min-width:64px;text-align:end;font-size:12.5px">${Store.fmtMoney(it.unitPrice * it.qty)}</strong>
        <button type="button" class="btn btn-ghost btn-sm text-danger" style="padding:2px 6px" onclick="UI.editInvRemove(${i})">🗑️</button>
      </div>
    `).join('');

    const historyHtml = ord.editHistory && ord.editHistory.length ? `
      <details style="margin-top:14px;background:var(--warn-soft);padding:8px 12px;border-radius:8px;font-size:12px">
        <summary style="cursor:pointer;font-weight:700;color:var(--warn)">📜 سجل التعديلات السابقة (${ord.editHistory.length})</summary>
        ${ord.editHistory.map((h) => `
          <div style="padding:6px 0;border-bottom:1px dashed var(--border)">
            <strong>${esc(h.editedBy)}</strong> — ${fmtDateTime(h.editedAt)}<br/>
            السبب: ${esc(h.reason)} • الإجمالي: ${Store.fmtMoney(h.oldTotal)} ← <strong>${Store.fmtMoney(h.newTotal)}</strong>
          </div>
        `).join('')}
      </details>
    ` : '';

    openModal({
      title: `✏️ تعديل الفاتورة #${ord.number}`,
      size: 'wide',
      body: `
        <div class="form-grid mb-12">
          <div class="form-group">
            <label class="form-label">نوع الطلب</label>
            <select class="select" onchange="UI.editInvField('type', this.value, true)">
              <option value="dinein" ${editCtx.type === 'dinein' ? 'selected' : ''}>صالة</option>
              <option value="takeaway" ${editCtx.type === 'takeaway' ? 'selected' : ''}>سفري</option>
              <option value="delivery" ${editCtx.type === 'delivery' ? 'selected' : ''}>توصيل</option>
              <option value="qr" ${editCtx.type === 'qr' ? 'selected' : ''}>طلب QR</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">طريقة الدفع</label>
            <select class="select" onchange="UI.editInvField('paymentMethod', this.value)">
              <option value="cash" ${editCtx.paymentMethod === 'cash' ? 'selected' : ''}>نقدي (كاش)</option>
              <option value="card" ${editCtx.paymentMethod === 'card' ? 'selected' : ''}>بطاقة / مدى</option>
              <option value="transfer" ${editCtx.paymentMethod === 'transfer' ? 'selected' : ''}>تحويل بنكي</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">اسم العميل</label><input class="input" value="${esc(editCtx.customerName)}" oninput="UI.editInvField('customerName', this.value)" /></div>
          <div class="form-group"><label class="form-label">الخصم (${esc(st.settings.currency)})</label><input class="input" type="number" min="0" step="1" value="${editCtx.discount}" onchange="UI.editInvField('discount', Number(this.value || 0), true)" /></div>
        </div>

        <div class="form-label mb-12">أصناف الفاتورة (يمكن تعديل السعر والكمية أو الحذف):</div>
        <div>${itemsRows || '<div class="empty-state" style="padding:14px">الفاتورة فارغة — أضف صنفاً بالأسفل</div>'}</div>

        <div class="flex flex-wrap gap-8 mt-12 mb-16">
          <select id="edit-inv-add-sel" class="select" style="flex:1;min-width:180px">
            <option value="">+ اختر صنفاً من المنيو لإضافته...</option>
            ${st.menuItems.map((m) => `<option value="${m.id}">${esc(m.name)} (${Store.fmtMoney(m.price)})</option>`).join('')}
          </select>
          <button type="button" class="btn btn-secondary btn-sm" onclick="UI.editInvAddFromMenu()">+ إضافة صنف</button>
        </div>

        <div class="form-group mb-12">
          <label class="form-label text-danger">سبب التعديل (إلزامي لحفظ السجل)</label>
          <input id="edit-inv-reason" class="input" placeholder="مثال: خطأ في الكمية / تبديل صنف / خطأ طريقة الدفع" value="${esc(editCtx.reason)}" oninput="UI.editInvField('reason', this.value)" />
        </div>

        <div class="card" style="background:var(--primary-soft);border-color:var(--primary)">
          <div class="flex justify-between" style="font-size:13px"><span>المجموع الفرعي:</span><span>${Store.fmtMoney(totals.subtotal)}</span></div>
          ${totals.discount > 0 ? `<div class="flex justify-between text-danger" style="font-size:13px"><span>الخصم:</span><span>-${Store.fmtMoney(totals.discount)}</span></div>` : ''}
          ${st.settings.taxEnabled ? `<div class="flex justify-between" style="font-size:13px"><span>الضريبة:</span><span>${Store.fmtMoney(totals.tax)}</span></div>` : ''}
          <div class="flex justify-between font-bold mt-12" style="font-size:16px"><span>الإجمالي الجديد:</span><span class="text-primary">${Store.fmtMoney(totals.total)}</span></div>
          <div class="text-muted" style="font-size:11px">الإجمالي السابق قبل التعديل: ${Store.fmtMoney(ord.total)}</div>
        </div>
        ${historyHtml}
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="UI.saveEditedInvoice()">💾 حفظ تعديل الفاتورة</button>
      `
    });
  }

  function editInvField(k, v, rerender = false) {
    if (!editCtx) return;
    editCtx[k] = v;
    if (rerender) renderEditInvoiceModal();
  }
  function editInvChangeQty(i, d) {
    if (!editCtx || !editCtx.items[i]) return;
    editCtx.items[i].qty += d;
    if (editCtx.items[i].qty <= 0) editCtx.items.splice(i, 1);
    renderEditInvoiceModal();
  }
  function editInvChangePrice(i, v) {
    if (!editCtx || !editCtx.items[i]) return;
    editCtx.items[i].unitPrice = Math.max(0, Number(v || 0));
    renderEditInvoiceModal();
  }
  function editInvRemove(i) {
    if (!editCtx) return;
    editCtx.items.splice(i, 1);
    renderEditInvoiceModal();
  }
  function editInvAddFromMenu() {
    const sel = document.getElementById('edit-inv-add-sel');
    if (!editCtx || !sel || !sel.value) return;
    const m = Store.get().menuItems.find((x) => x.id === sel.value);
    if (!m) return;
    editCtx.items.push({ menuId: m.id, name: m.name, qty: 1, unitPrice: m.price, mods: [], note: '' });
    renderEditInvoiceModal();
  }
  function saveEditedInvoice() {
    if (!editCtx) return;
    if (!editCtx.items.length) { toast('لا يمكن حفظ فاتورة بدون أصناف', 'warn'); return; }
    const reason = (document.getElementById('edit-inv-reason')?.value || editCtx.reason || '').trim();
    if (!reason) { toast('يرجى كتابة سبب تعديل الفاتورة', 'warn'); return; }
    const ord = Store.updateOrder(editCtx.orderId, editCtx, reason);
    const cb = editCtx.onSaved;
    editCtx = null;
    closeModal();
    if (ord) toast(`تم تعديل الفاتورة #${ord.number} وحفظها في السجل`);
    if (typeof cb === 'function') cb();
  }

  function showReceiptModal(orderId) {
    const ord = Store.get().orders.find((o) => o.id === orderId);
    if (!ord) return;
    window.__printOrderId = orderId;
    const canEdit = Store.hasPermission('editInvoices');
    openModal({
      title: `فاتورة الطلب #${ord.number}`,
      size: 'narrow',
      body: buildReceiptHtml(ord),
      footer: `
        ${canEdit ? `<button class="btn btn-warn btn-sm" style="margin-inline-end:auto" onclick="UI.openEditInvoiceModal(window.__printOrderId)">✏️ تعديل</button>` : ''}
        <button class="btn btn-secondary" onclick="UI.closeModal()">إغلاق</button>
        <button class="btn btn-primary" onclick="UI.printReceipt(window.__printOrderId)">🖨️ طباعة الفاتورة</button>
      `
    });
  }

  function printReceipt(orderId) {
    const ord = Store.get().orders.find((o) => o.id === orderId);
    if (!ord) return;
    const pa = document.getElementById('print-area');
    pa.innerHTML = buildReceiptHtml(ord);
    window.print();
  }

  function exportCSV(filename, headers, rows) {
    const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('تم تصدير ملف CSV بنجاح');
  }

  function qrImageUrl(data) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(data)}`;
  }

  window.UI = {
    I18N, orderTypeLabel, orderTypeBadge, paymentMethodLabel,
    kitchenStatusLabel, tableStatusLabel, shiftTypeLabel, fmtDateTime, fmtTime,
    elapsedMinutes, fmtElapsedTimer, toast, playChime,
    openModal, closeModal, onBackdropClick, confirmAction,
    buildReceiptHtml, showReceiptModal, printReceipt,
    buildShiftReportHtml, showShiftReportModal, printShiftReport,
    openEditInvoiceModal, editInvField, editInvChangeQty, editInvChangePrice,
    editInvRemove, editInvAddFromMenu, saveEditedInvoice,
    exportCSV, qrImageUrl
  };
})();
