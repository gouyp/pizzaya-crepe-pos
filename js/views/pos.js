/* Point of Sale (POS) View */
(function () {
  const esc = (s) => Store.escapeHtml(s);

  const local = {
    categoryId: 'all',
    search: '',
    orderType: 'dinein', // dinein | takeaway | delivery
    tableId: 'T1',
    customerName: '',
    customerPhone: '',
    customerAddress: '',
    discount: 0,
    cart: [] // { key, menuId, name, basePrice, unitPrice, qty, mods, note }
  };

  function setTableContext(tableId) {
    local.orderType = 'dinein';
    local.tableId = tableId;
  }

  function render(container) {
    const st = Store.get();
    const cats = [...st.categories].sort((a, b) => (a.sort || 0) - (b.sort || 0));

    // Default tableId if invalid
    if (!st.tables.find((t) => t.id === local.tableId) && st.tables.length) {
      local.tableId = st.tables[0].id;
    }

    const q = local.search.trim().toLowerCase();
    const items = st.menuItems.filter((m) => {
      const catOk = local.categoryId === 'all' || m.categoryId === local.categoryId;
      const qOk = !q || m.name.toLowerCase().includes(q) || (m.nameEn || '').toLowerCase().includes(q);
      return catOk && qOk;
    });

    const totals = Store.calcTotals(local.cart, local.orderType, local.discount);

    const catPills = `
      <button class="pill-btn ${local.categoryId === 'all' ? 'active' : ''}" onclick="PosView.setCategory('all')">الكل (${st.menuItems.length})</button>
      ${cats.map((c) => `
        <button class="pill-btn ${local.categoryId === c.id ? 'active' : ''}" onclick="PosView.setCategory('${c.id}')">${esc(c.icon)} ${esc(c.name)}</button>
      `).join('')}
    `;

    const productsHtml = items.length
      ? items.map((m) => {
          const cat = st.categories.find((c) => c.id === m.categoryId);
      const hasSizes = Array.isArray(m.sizes) && m.sizes.length > 0;
      const priceLabel = hasSizes
        ? `يبدأ من ${Store.fmtMoney(Math.min(...m.sizes.map(s => s.price)))}`
        : Store.fmtMoney(m.price);
      return `
            <button class="pos-item-card ${m.available ? '' : 'unavailable'}" ${m.available ? `onclick="PosView.onItemClick('${m.id}')"` : 'disabled'}>
              <div class="pos-item-emoji">${esc(m.emoji || '🍽️')}</div>
              <div>
                <div class="pos-item-name">${esc(m.name)}</div>
                <div class="pos-item-cat">${cat ? esc(cat.name) : ''}${hasSizes ? ` • ${m.sizes.length} أحجام/أشكال` : ''}${!m.available ? ' • <span class="text-danger">غير متوفر</span>' : ''}</div>
              </div>
              <div class="pos-item-bottom">
                <span class="pos-item-price" style="font-size:${hasSizes ? '12.5px' : '14px'}">${priceLabel}</span>
                <span class="pos-add-dot">+</span>
              </div>
            </button>
          `;
        }).join('')
      : `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🔍</div><h4>لا توجد أصناف مطابقة</h4></div>`;

    let metaHtml = '';
    if (local.orderType === 'dinein') {
      metaHtml = `
        <div class="flex items-center gap-8">
          <label class="form-label" style="white-space:nowrap">الطاولة:</label>
          <select class="select" onchange="PosView.setField('tableId', this.value)">
            ${st.tables.map((t) => `<option value="${t.id}" ${t.id === local.tableId ? 'selected' : ''}>${esc(t.name)} (${t.capacity} أفراد - ${UI.tableStatusLabel(t.status)})</option>`).join('')}
          </select>
        </div>
      `;
    } else if (local.orderType === 'delivery') {
      metaHtml = `
        <input class="input" placeholder="اسم العميل" value="${esc(local.customerName)}" oninput="PosView.setField('customerName', this.value, true)" />
        <input class="input" placeholder="رقم الجوال" value="${esc(local.customerPhone)}" oninput="PosView.setField('customerPhone', this.value, true)" />
        <input class="input" placeholder="العنوان بالتفصيل" value="${esc(local.customerAddress)}" oninput="PosView.setField('customerAddress', this.value, true)" />
      `;
    } else {
      metaHtml = `
        <input class="input" placeholder="اسم العميل (اختياري للطلب السفري)" value="${esc(local.customerName)}" oninput="PosView.setField('customerName', this.value, true)" />
      `;
    }

    const cartHtml = local.cart.length
      ? local.cart.map((it, idx) => `
          <div class="cart-row">
            <div class="cart-row-top">
              <div>
                <div class="cart-row-name">${esc(it.name)}</div>
                ${it.mods.length ? `<div class="cart-row-mods">+ ${esc(it.mods.join('، '))}</div>` : ''}
                ${it.note ? `<div class="cart-row-mods text-danger">ملاحظة: ${esc(it.note)}</div>` : ''}
              </div>
              <button class="btn btn-ghost btn-sm" style="padding:2px 6px" onclick="PosView.removeCartItem(${idx})" title="حذف">🗑️</button>
            </div>
            <div class="cart-row-bottom">
              <div class="qty-ctrl">
                <button onclick="PosView.changeQty(${idx}, -1)">-</button>
                <span>${it.qty}</span>
                <button onclick="PosView.changeQty(${idx}, 1)">+</button>
              </div>
              <strong>${Store.fmtMoney(it.unitPrice * it.qty)}</strong>
            </div>
          </div>
        `).join('')
      : `<div class="empty-state" style="padding:36px 10px"><div class="empty-icon">🛒</div><div>اختر أصنافاً من القائمة للبدء</div></div>`;

    const activeShift = Store.getActiveShift();
    const shiftBanner = Store.hasPermission('shifts')
      ? (activeShift
          ? `<div class="card mb-12" style="padding:9px 14px;background:var(--primary-soft);border-color:var(--primary);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px">
              <span>${UI.shiftTypeLabel(activeShift.type)} <strong>#${activeShift.number}</strong> مفتوح (${esc(activeShift.openedByName)})</span>
              <button class="btn btn-secondary btn-sm" onclick="App.navigate('shifts')">تفاصيل / إنهاء الشفت</button>
            </div>`
          : `<div class="card mb-12" style="padding:9px 14px;background:var(--warn-soft);border-color:var(--warn);display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px">
              <span>⚠️ <strong>لا يوجد شفت مفتوح حالياً!</strong> يُنصح ببدء الشفت الصباحي أو المسائي لاحتساب الدرج بدقة.</span>
              <button class="btn btn-warn btn-sm" onclick="App.navigate('shifts')">🚀 فتح شفت</button>
            </div>`)
      : '';

    container.innerHTML = `
      ${shiftBanner}
      <div class="pos-layout">
        <div>
          <div class="card" style="padding:14px">
            <div class="flex flex-wrap items-center gap-12">
              <div class="search-box" style="max-width:none">
                <span class="search-icon">🔍</span>
                <input class="input" id="pos-search-input" placeholder="ابحث عن صنف بالاسم..." value="${esc(local.search)}" oninput="PosView.setSearch(this.value)" />
              </div>
              <button class="btn btn-secondary btn-sm" onclick="App.navigate('tables')">🪑 الطاولات</button>
              ${Store.hasPermission('posCustomItem') ? `<button class="btn btn-primary btn-sm" onclick="PosView.openCustomItemModal()">+ صنف خاص للعميل</button>` : ''}
              ${Store.hasPermission('menuAdd') ? `<button class="btn btn-secondary btn-sm" onclick="MenuView.openItemForm()">+ صنف جديد للمنيو</button>` : ''}
            </div>
            <div class="pill-list mt-12">${catPills}</div>
          </div>
          <div class="pos-products-grid">${productsHtml}</div>
        </div>

        <aside class="pos-cart">
          <div class="pos-cart-header">
            <div class="flex items-center justify-between">
              <h3 style="font-size:15px;font-weight:800">🧾 الطلب الحالي (${local.cart.reduce((s, x) => s + x.qty, 0)})</h3>
              ${local.cart.length ? `<button class="btn btn-ghost btn-sm text-danger" onclick="PosView.clearCart()">مسح</button>` : ''}
            </div>
            <div class="order-type-switch">
              <button class="order-type-btn ${local.orderType === 'dinein' ? 'active' : ''}" onclick="PosView.setOrderType('dinein')">🍽️ صالة</button>
              <button class="order-type-btn ${local.orderType === 'takeaway' ? 'active' : ''}" onclick="PosView.setOrderType('takeaway')">🛍️ سفري</button>
              <button class="order-type-btn ${local.orderType === 'delivery' ? 'active' : ''}" onclick="PosView.setOrderType('delivery')">🛵 توصيل</button>
            </div>
          </div>

          <div class="pos-cart-meta">${metaHtml}</div>
          <div class="pos-cart-items">${cartHtml}</div>

          <div class="pos-cart-footer">
            <div class="flex items-center justify-between gap-8" style="font-size:12px">
              <span class="text-muted">خصم (${esc(st.settings.currency)}):</span>
              <input class="input" type="number" min="0" step="1" style="width:92px;padding:4px 8px;text-align:center" value="${local.discount}" onchange="PosView.setDiscount(this.value)" />
            </div>
            <div class="summary-line"><span>المجموع الفرعي</span><span>${Store.fmtMoney(totals.subtotal)}</span></div>
            ${totals.discount > 0 ? `<div class="summary-line text-danger"><span>الخصم</span><span>-${Store.fmtMoney(totals.discount)}</span></div>` : ''}
            ${st.settings.taxEnabled ? `<div class="summary-line"><span>الضريبة (${st.settings.taxRate}%)</span><span>${Store.fmtMoney(totals.tax)}</span></div>` : ''}
            ${totals.deliveryFee > 0 ? `<div class="summary-line"><span>رسوم التوصيل</span><span>${Store.fmtMoney(totals.deliveryFee)}</span></div>` : ''}
            <div class="summary-total"><span>الإجمالي النهائي</span><span class="text-primary">${Store.fmtMoney(totals.total)}</span></div>

            <div class="grid-2" style="gap:8px;margin-top:4px">
              <button class="btn btn-warn" ${local.cart.length ? '' : 'disabled'} onclick="PosView.sendToKitchen()">👨‍🍳 إرسال للمطبخ</button>
              <button class="btn btn-primary" ${local.cart.length ? '' : 'disabled'} onclick="PosView.openPaymentModal()">💳 دفع وفاتورة</button>
            </div>
          </div>
        </aside>
      </div>
    `;
  }

  function refresh() {
    if (App.currentRoute === 'pos') render(document.getElementById('view-container'));
  }

  function setCategory(catId) { local.categoryId = catId; refresh(); }
  function setOrderType(t) { local.orderType = t; refresh(); }
  function setField(k, v, silent = false) { local[k] = v; if (!silent) refresh(); }
  function setDiscount(v) { local.discount = Math.max(0, Number(v || 0)); refresh(); }
  function setSearch(v) {
    local.search = v;
    const pos = document.getElementById('pos-search-input')?.selectionStart || v.length;
    refresh();
    const el = document.getElementById('pos-search-input');
    if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
  }

  function onItemClick(menuId) {
    const item = Store.get().menuItems.find((m) => m.id === menuId);
    if (!item || !item.available) return;
    if ((item.sizes && item.sizes.length) || (item.modifiers && item.modifiers.length)) {
      openModifierModal(item);
    } else {
      addToCart(item, null, [], '');
    }
  }

  function openModifierModal(item) {
    const hasSizes = Array.isArray(item.sizes) && item.sizes.length > 0;
    const hasMods = Array.isArray(item.modifiers) && item.modifiers.length > 0;
    UI.openModal({
      title: `${item.emoji || '🍽️'} ${item.name}`,
      body: `
        <p class="text-muted mb-12" style="font-size:12.5px">${esc(item.description || '')}</p>
        ${hasSizes ? `
          <div class="form-label mb-12">اختر الحجم / الشكل:</div>
          <div class="size-grid mb-16" id="pos-size-list">
            ${item.sizes.map((sz, i) => `
              <label class="size-option">
                <input type="radio" name="pos-size" value="${i}" ${i === 0 ? 'checked' : ''} />
                <span class="size-name">${esc(sz.name)}</span>
                <span class="size-price">${Store.fmtMoney(sz.price)}</span>
              </label>
            `).join('')}
          </div>
        ` : ''}
        ${hasMods ? `
          <div class="form-label mb-12">إضافات وخيارات اختيارية:</div>
          <div class="mod-grid" id="pos-mod-list">
            ${item.modifiers.map((m, i) => `
              <label class="mod-option">
                <span class="flex items-center gap-6">
                  <input type="checkbox" value="${i}" />
                  <span>${esc(m.name)}</span>
                </span>
                <span class="text-primary font-bold" style="font-size:12px">${m.price > 0 ? '+' + Store.fmtMoney(m.price) : 'مجاني'}</span>
              </label>
            `).join('')}
          </div>
        ` : ''}
        <div class="form-group mt-16">
          <label class="form-label">ملاحظة خاصة للمطبخ</label>
          <input id="pos-mod-note" class="input" placeholder="مثال: بدون بصل، مقرمشة زيادة..." />
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="PosView.confirmModifier('${item.id}')">إضافة للطلب</button>
      `
    });
  }

  function confirmModifier(menuId) {
    const item = Store.get().menuItems.find((m) => m.id === menuId);
    if (!item) return;
    let selectedSize = null;
    const sizeRadio = document.querySelector('#pos-size-list input[name="pos-size"]:checked');
    if (sizeRadio && item.sizes) {
      selectedSize = item.sizes[Number(sizeRadio.value)] || null;
    }
    const checks = Array.from(document.querySelectorAll('#pos-mod-list input:checked'));
    const selected = checks.map((c) => item.modifiers[Number(c.value)]).filter(Boolean);
    const note = (document.getElementById('pos-mod-note')?.value || '').trim();
    addToCart(item, selectedSize, selected, note);
    UI.closeModal();
  }

  function openCustomItemModal() {
    if (!Store.hasPermission('posCustomItem')) {
      UI.toast('ليس لديك صلاحية لإضافة صنف مخصّص', 'danger'); return;
    }
    const st = Store.get();
    UI.openModal({
      title: '➕ إضافة صنف خاص لطلب العميل',
      size: 'narrow',
      body: `
        <p class="text-muted mb-12" style="font-size:12px">أضف طلباً خاصاً أو صنفاً غير موجود بالمنيو مباشرة إلى فاتورة العميل الحالية (ويمكنك حفظه في المنيو الدائم أيضاً).</p>
        <div class="form-grid">
          <div class="form-group full"><label class="form-label">اسم الصنف / الطلب الخاص</label><input id="ci-name" class="input" placeholder="مثال: كريب جمبري مخصّص" /></div>
          <div class="form-group"><label class="form-label">السعر (${esc(st.settings.currency)})</label><input id="ci-price" class="input" type="number" step="0.5" min="1" value="100" /></div>
          <div class="form-group"><label class="form-label">الكمية</label><input id="ci-qty" class="input" type="number" min="1" value="1" /></div>
          <div class="form-group full"><label class="form-label">ملاحظة للمطبخ</label><input id="ci-note" class="input" placeholder="مثال: إكسترا جبن بدون فلفل" /></div>
          ${Store.hasPermission('menuAdd') ? `
            <div class="form-group full">
              <label class="flex items-center gap-8" style="font-size:12.5px;cursor:pointer">
                <input type="checkbox" id="ci-save-menu" style="accent-color:var(--primary)" onchange="document.getElementById('ci-cat-wrap').style.display=this.checked?'flex':'none'" />
                <span>حفظ هذا الصنف أيضاً في المنيو الدائم</span>
              </label>
            </div>
            <div class="form-group full" id="ci-cat-wrap" style="display:none">
              <label class="form-label">تصنيف الصنف في المنيو</label>
              <select id="ci-cat" class="select">
                ${st.categories.map((c) => `<option value="${c.id}">${esc(c.icon)} ${esc(c.name)}</option>`).join('')}
              </select>
            </div>
          ` : ''}
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="PosView.confirmCustomItem()">إضافة لطلب العميل</button>
      `
    });
  }

  function confirmCustomItem() {
    const name = (document.getElementById('ci-name')?.value || '').trim();
    const price = Math.max(0, Number(document.getElementById('ci-price')?.value || 0));
    const qty = Math.max(1, Number(document.getElementById('ci-qty')?.value || 1));
    const note = (document.getElementById('ci-note')?.value || '').trim();
    if (!name || price <= 0) { UI.toast('أدخل اسم الصنف وسعراً صحيحاً', 'warn'); return; }

    let menuId = 'custom_' + Date.now().toString(36);
    if (document.getElementById('ci-save-menu')?.checked && Store.hasPermission('menuAdd')) {
      const catId = document.getElementById('ci-cat')?.value || Store.get().categories[0]?.id;
      const newItem = {
        id: Store.uid('m'), categoryId: catId, name, nameEn: '',
        price, cost: 0, prepTime: 10, emoji: '✨', available: true,
        description: note || 'صنف مضاف حديثاً', sizes: [], modifiers: [], recipe: []
      };
      Store.get().menuItems.push(newItem);
      menuId = newItem.id;
      Store.save('menu_saved');
    }

    local.cart.push({
      key: `${menuId}|custom|${Date.now()}`,
      menuId, name, basePrice: price, unitPrice: price, qty, mods: ['صنف مخصّص'], note
    });
    UI.closeModal();
    UI.toast(`تمت إضافة "${name}" للطلب`);
    refresh();
  }

  function addToCart(item, selectedSize, selectedMods, note) {
    const modNames = selectedMods.map((m) => m.name);
    const extra = selectedMods.reduce((s, m) => s + Number(m.price || 0), 0);
    const basePrice = selectedSize ? Number(selectedSize.price) : Number(item.price);
    const displayName = selectedSize ? `${item.name} — ${selectedSize.name}` : item.name;
    const key = `${item.id}|${selectedSize ? selectedSize.name : ''}|${modNames.sort().join(',')}|${note}`;
    const existing = local.cart.find((c) => c.key === key);
    if (existing) {
      existing.qty++;
    } else {
      local.cart.push({
        key, menuId: item.id, name: displayName,
        basePrice, unitPrice: basePrice + extra,
        qty: 1, mods: modNames, note
      });
    }
    refresh();
  }

  function changeQty(idx, delta) {
    const row = local.cart[idx];
    if (!row) return;
    row.qty += delta;
    if (row.qty <= 0) local.cart.splice(idx, 1);
    refresh();
  }

  function removeCartItem(idx) {
    local.cart.splice(idx, 1);
    refresh();
  }

  function clearCart() {
    local.cart = [];
    local.discount = 0;
    refresh();
  }

  function resetDraftMeta() {
    local.cart = [];
    local.discount = 0;
    local.customerName = '';
    local.customerPhone = '';
    local.customerAddress = '';
  }

  function sendToKitchen() {
    if (!local.cart.length) return;
    if (local.orderType === 'delivery' && !local.customerPhone.trim()) {
      UI.toast('يرجى إدخال رقم الجوال لطلب التوصيل', 'warn');
      return;
    }
    const ord = Store.createOrder({
      type: local.orderType,
      tableId: local.orderType === 'dinein' ? local.tableId : null,
      customerName: local.customerName,
      customerPhone: local.customerPhone,
      customerAddress: local.customerAddress,
      items: local.cart,
      discount: local.discount,
      paymentStatus: 'unpaid',
      kitchenStatus: 'new'
    });
    UI.playChime();
    UI.toast(`تم إرسال الطلب #${ord.number} إلى شاشة المطبخ`);
    resetDraftMeta();
    refresh();
  }

  function openPaymentModal() {
    if (!local.cart.length) return;
    const totals = Store.calcTotals(local.cart, local.orderType, local.discount);
    window.__posTotal = totals.total;
    UI.openModal({
      title: 'إتمام الدفع وإصدار الفاتورة',
      size: 'narrow',
      body: `
        <div class="card" style="background:var(--primary-soft);border-color:var(--primary);text-align:center;margin-bottom:14px">
          <div class="text-muted" style="font-size:12px">المبلغ المطلوب</div>
          <div style="font-size:28px;font-weight:800;color:var(--primary)">${Store.fmtMoney(totals.total)}</div>
        </div>
        <div class="form-group mb-12">
          <label class="form-label">طريقة الدفع</label>
          <select id="pay-method" class="select" onchange="PosView.onPayMethodChange()">
            <option value="cash">💵 نقدي (كاش)</option>
            <option value="card">💳 بطاقة / مدى</option>
            <option value="transfer">🏦 تحويل بنكي</option>
          </select>
        </div>
        <div id="cash-calc-box" class="form-group mb-12">
          <label class="form-label">المبلغ المستلم من العميل</label>
          <input id="pay-received" class="input" type="number" min="0" step="0.5" value="${totals.total}" oninput="PosView.updateChange()" />
          <div class="flex justify-between mt-12" style="font-size:14px;font-weight:800">
            <span>الباقي للعميل:</span>
            <span id="pay-change" class="text-primary">0 ${esc(Store.get().settings.currency)}</span>
          </div>
        </div>
        <label class="flex items-center gap-8" style="font-size:12.5px;cursor:pointer">
          <input type="checkbox" id="pay-send-kds" checked style="accent-color:var(--primary)" />
          <span>إرسال الطلب أيضاً لشاشة المطبخ للتجهيز</span>
        </label>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="PosView.confirmPayment()">✅ تأكيد الدفع وعرض الفاتورة</button>
      `
    });
  }

  function onPayMethodChange() {
    const m = document.getElementById('pay-method')?.value;
    const box = document.getElementById('cash-calc-box');
    if (box) box.style.display = m === 'cash' ? 'flex' : 'none';
  }

  function updateChange() {
    const recv = Number(document.getElementById('pay-received')?.value || 0);
    const ch = Math.max(0, recv - (window.__posTotal || 0));
    const el = document.getElementById('pay-change');
    if (el) el.textContent = Store.fmtMoney(ch);
  }

  function confirmPayment() {
    const method = document.getElementById('pay-method')?.value || 'cash';
    const sendKds = document.getElementById('pay-send-kds')?.checked;
    const ord = Store.createOrder({
      type: local.orderType,
      tableId: local.orderType === 'dinein' ? local.tableId : null,
      customerName: local.customerName,
      customerPhone: local.customerPhone,
      customerAddress: local.customerAddress,
      items: local.cart,
      discount: local.discount,
      paymentMethod: method,
      paymentStatus: 'paid',
      kitchenStatus: sendKds ? 'new' : 'served'
    });
    UI.closeModal();
    UI.playChime();
    UI.toast(`تم إصدار الفاتورة #${ord.number} بنجاح`);
    resetDraftMeta();
    refresh();
    UI.showReceiptModal(ord.id);
  }

  window.PosView = {
    render, setTableContext, setCategory, setOrderType, setField, setDiscount, setSearch,
    onItemClick, confirmModifier, openCustomItemModal, confirmCustomItem,
    changeQty, removeCartItem, clearCart,
    sendToKitchen, openPaymentModal, onPayMethodChange, updateChange, confirmPayment
  };
})();
