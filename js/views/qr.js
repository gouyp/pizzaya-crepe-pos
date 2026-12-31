/* Customer Storefront & Electronic QR Menu (Default Landing View + Admin QR Generator) */
(function () {
  const esc = (s) => Store.escapeHtml(s);

  const cust = {
    tableId: null,
    orderType: 'delivery', // delivery | takeaway | dinein
    categoryId: 'all',
    search: '',
    cart: [],
    lastOrderId: null
  };

  function getQrLink(tableId) {
    const base = window.location.href.split('#')[0];
    return tableId ? `${base}#qr?table=${encodeURIComponent(tableId)}` : `${base}#qr`;
  }

  /* -------- Admin QR Table Cards Generator -------- */
  function render(container) {
    const st = Store.get();
    const cards = [
      { id: '', label: 'طلب سفري / واجهة المتجر العامة', sub: 'بدون تحديد طاولة' },
      ...st.tables.map((t) => ({ id: t.id, label: t.name, sub: `${t.zone} • ${t.capacity} أفراد` }))
    ].map((c) => {
      const link = getQrLink(c.id);
      return `
        <div class="qr-card">
          <div>
            <div style="font-size:15px;font-weight:800">${esc(c.label)}</div>
            <div class="text-muted" style="font-size:11.5px">${esc(c.sub)}</div>
          </div>
          <div class="qr-img-wrap">
            <img src="${UI.qrImageUrl(link)}" alt="QR ${esc(c.label)}" onerror="this.style.display='none';this.nextElementSibling.style.display='block'" />
            <div class="qr-fallback" style="display:none">📱<br/>يتطلب الاتصال بالإنترنت لعرض صورة الباركود.<br/>يمكنك تجربة الرابط مباشرة بالأسفل.</div>
          </div>
          <div class="flex gap-6" style="width:100%">
            <button class="btn btn-primary btn-sm" style="flex:1" onclick="App.openCustomerQr('${c.id}')">↗ معاينة</button>
            <button class="btn btn-secondary btn-sm" onclick="QrView.copyLink('${esc(c.id)}')">نسخ</button>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="card mb-16" style="background:linear-gradient(135deg,var(--primary-soft),var(--surface));border-color:var(--primary)">
        <div class="flex flex-wrap items-center justify-between gap-12">
          <div>
            <h3 style="font-size:16px;font-weight:800">📱 واجهة الطلبات ومنيو QR للعملاء</h3>
            <p class="text-muted" style="font-size:13px;margin-top:4px">أي طلب يرسله العميل من واجهة المتجر أو عبر QR يصل فوراً إلى <strong>شاشة المطبخ (KDS)</strong> و<strong>الكاشير</strong> بالتزامن المباشر.</p>
          </div>
          <div class="flex gap-8">
            <button class="btn btn-secondary" onclick="QrView.printAllCards()">🖨️ طباعة بطاقات الطاولات</button>
            <button class="btn btn-primary" onclick="App.openCustomerQr('')">↗ فتح واجهة العملاء</button>
          </div>
        </div>
      </div>

      <div class="qr-grid">${cards}</div>
    `;
  }

  function copyLink(tableId) {
    const link = getQrLink(tableId);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(() => UI.toast('تم نسخ رابط المنيو')).catch(() => UI.toast(link, 'info'));
    } else {
      UI.toast('انسخ الرابط: ' + link, 'info');
    }
  }

  function printAllCards() {
    const st = Store.get();
    const pa = document.getElementById('print-area');
    const logoUrl = st.settings.logoUrl || '';
    pa.innerHTML = `
      <div class="print-qr-grid">
        ${st.tables.map((t) => `
          <div class="print-qr-card">
            ${logoUrl ? `<img src="${esc(logoUrl)}" style="width:76px;height:76px;border-radius:50%;object-fit:cover;margin:0 auto 6px;display:block" onerror="this.style.display='none'" />` : ''}
            <div style="font-size:18px;font-weight:800">${esc(st.settings.restaurantName)}</div>
            <div style="font-size:15px;font-weight:700;margin:4px 0 10px">${esc(t.name)} — امسح الرمز للطلب</div>
            <img src="${UI.qrImageUrl(getQrLink(t.id))}" style="width:180px;height:180px;margin:0 auto;display:block" />
            <div style="font-size:11px;color:#475569;margin-top:8px">تصفح منيو البيتزا والكريب والسخن وأرسل طلبك مباشرة</div>
          </div>
        `).join('')}
      </div>
    `;
    window.print();
  }

  /* -------- Public Eye-Catching Customer Storefront -------- */
  function openCustomer(tableId = null) {
    cust.tableId = tableId || null;
    cust.orderType = tableId ? 'dinein' : (cust.orderType || 'delivery');
    cust.categoryId = 'all';
    cust.search = '';
    renderCustomer();
  }

  function itemPriceText(m) {
    if (Array.isArray(m.sizes) && m.sizes.length > 0) {
      return `يبدأ من ${Store.fmtMoney(Math.min(...m.sizes.map((s) => s.price)))}`;
    }
    return Store.fmtMoney(m.price);
  }

  function renderCustomer() {
    const shell = document.getElementById('customer-qr-shell');
    const st = Store.get();
    const s = st.settings;
    const tbl = cust.tableId ? st.tables.find((t) => t.id === cust.tableId) : null;
    const cats = [...st.categories].sort((a, b) => (a.sort || 0) - (b.sort || 0));
    const q = cust.search.trim().toLowerCase();
    const availableItems = st.menuItems.filter((m) => m.available);
    const items = availableItems.filter((m) => {
      const catOk = cust.categoryId === 'all' || m.categoryId === cust.categoryId;
      const qOk = !q || m.name.toLowerCase().includes(q) || (m.description || '').toLowerCase().includes(q) || (m.nameEn || '').toLowerCase().includes(q);
      return catOk && qOk;
    });

    // Featured best-sellers (pick appetizing variety across crepes, pizza & hot section)
    const featuredIds = ['cm12', 'pz4', 'pz5', 'cm1', 'cs1', 'h8'];
    const featured = featuredIds.map((id) => availableItems.find((m) => m.id === id)).filter(Boolean);
    const showFeatured = cust.categoryId === 'all' && !q && featured.length > 0;

    const totalQty = cust.cart.reduce((sum, x) => sum + x.qty, 0);
    const totalPrice = Store.calcTotals(cust.cart, cust.tableId ? 'qr' : cust.orderType, 0).total;
    const currentCustomer = Store.getCurrentCustomer();
    const staffUser = Store.getCurrentUser();

    const trackedOrder = cust.lastOrderId ? st.orders.find((o) => o.id === cust.lastOrderId) : null;
    const trackerHtml = trackedOrder && trackedOrder.kitchenStatus !== 'cancelled' ? `
      <div class="store-tracker">
        <div class="flex flex-wrap items-center justify-between gap-8">
          <div>
            <div style="font-size:15px;font-weight:800">🎉 تم استلام طلبك #${trackedOrder.number} بنجاح!</div>
            <div class="text-muted" style="font-size:12.5px">الحالة الآن: <strong class="text-primary">${UI.kitchenStatusLabel(trackedOrder.kitchenStatus)}</strong> • الإجمالي: <strong>${Store.fmtMoney(trackedOrder.total)}</strong></div>
          </div>
          <button class="btn btn-secondary btn-sm" onclick="QrView.dismissTracker()">إخفاء</button>
        </div>
        <div class="store-steps">
          <span class="active">✓ تم الاستلام</span>
          <span class="${['preparing', 'ready', 'served'].includes(trackedOrder.kitchenStatus) ? 'active' : ''}">🔥 جاري التحضير</span>
          <span class="${['ready', 'served'].includes(trackedOrder.kitchenStatus) ? 'active' : ''}">✅ جاهز للتسليم</span>
        </div>
      </div>
    ` : '';

    const logoUrl = s.logoUrl || '';
    const mediaGradients = [
      'linear-gradient(135deg, #fff7ed, #ffedd5)',
      'linear-gradient(135deg, #ecfdf5, #d1fae5)',
      'linear-gradient(135deg, #fef2f2, #fee2e2)',
      'linear-gradient(135deg, #fefce8, #fef08a)',
      'linear-gradient(135deg, #f5f3ff, #ede9fe)'
    ];

    const renderCard = (m, idx) => {
      const cat = st.categories.find((c) => c.id === m.categoryId);
      const hasSizes = Array.isArray(m.sizes) && m.sizes.length > 0;
      const grad = mediaGradients[idx % mediaGradients.length];
      return `
        <article class="store-card" onclick="QrView.addCustItem('${m.id}')">
          <div class="store-card-media" style="background:${grad}">
            <span class="store-card-emoji">${esc(m.emoji || '🍽️')}</span>
            ${hasSizes ? `<span class="store-media-badge">${m.sizes.length} أحجام/أشكال</span>` : ''}
            <span class="store-time-badge">⏱ ${m.prepTime || 10} د</span>
          </div>
          <div class="store-card-body">
            <div class="store-card-cat">${cat ? `${esc(cat.icon)} ${esc(cat.name)}` : ''}</div>
            <h3 class="store-card-title">${esc(m.name)}</h3>
            <p class="store-card-desc">${esc(m.description || '')}</p>
            <div class="store-card-foot">
              <strong class="store-price">${itemPriceText(m)}</strong>
              <button type="button" class="btn btn-primary btn-sm" onclick="event.stopPropagation();QrView.addCustItem('${m.id}')">
                ${hasSizes ? 'اختر الحجم +' : '+ أضف'}
              </button>
            </div>
          </div>
        </article>
      `;
    };

    shell.innerHTML = `
      <!-- Top Storefront Navbar -->
      <header class="store-nav">
        <div class="store-nav-inner">
          <div class="flex items-center gap-12" style="cursor:pointer" onclick="QrView.setCustCat('all')">
            ${logoUrl ? `<div class="cust-logo-wrap"><img class="cust-logo" src="${esc(logoUrl)}" alt="${esc(s.restaurantName)}" onerror="this.parentElement.style.display='none'" /></div>` : ''}
            <div>
              <div class="store-brand-name">${esc(s.restaurantName)}</div>
              <div class="store-brand-sub">${tbl ? `📍 طلب من ${esc(tbl.name)} (${esc(tbl.zone)})` : `📞 ${esc(s.phone || '')} • ${esc(s.address || 'طلب أونلاين سريع')}`}</div>
            </div>
          </div>

          <div class="flex items-center gap-8">
            <a href="download.html" class="store-nav-btn" style="text-decoration:none">💻 تحميل (.exe)</a>
            <button type="button" class="store-nav-btn" onclick="App.toggleTheme()" title="الوضع الليلي / النهاري">${s.theme === 'dark' ? '☀️' : '🌙'}</button>
            <button type="button" class="store-nav-btn" onclick="QrView.openCustomerAccountModal()">
              ${currentCustomer ? `👤 ${esc(currentCustomer.name.split(' ')[0])}` : '👤 حسابي'}
            </button>
            ${staffUser
              ? `<button type="button" class="store-staff-btn" onclick="App.exitCustomerQr()">لوحة الإدارة</button>`
              : `<button type="button" class="store-staff-btn" onclick="App.openLogin()">🔐 دخول الإدارة</button>`}
          </div>
        </div>
      </header>

      <main class="store-main">
        <!-- Eye-catching Hero Banner -->
        <section class="store-hero">
          <div class="store-hero-content">
            <div class="store-hero-pill">🔥 طازج وسخن من الفرن مباشرة</div>
            <h1 class="store-hero-title">أحلى بيتزا وكريب…<br/>اطلب الآن في ثوانٍ!</h1>
            <p class="store-hero-desc">كريب لحوم وفراخ بجميع الأشكال، بيتزا إيطالي وشرقي بكل الأحجام، كريب حلو، وقسم السخن الكامل — اطلب مباشرة بدون تسجيل حساب.</p>
            <div class="store-hero-actions">
              <button type="button" class="btn btn-primary btn-lg" onclick="document.getElementById('store-menu-anchor').scrollIntoView({behavior:'smooth'})">🍔 تصفح المنيو واطلب</button>
              <button type="button" class="btn btn-hero-ghost btn-lg" onclick="QrView.openCustCart()">🛒 السلة (${totalQty})</button>
            </div>
            <div class="store-hero-chips">
              <span>⚡ تحضير سريع</span>
              <span>🛵 توصيل: ${Store.fmtMoney(s.deliveryFee || 0)}</span>
              <span>✨ بدون اشتراط تسجيل حساب</span>
            </div>
          </div>
          ${logoUrl ? `<div class="store-hero-logo"><img src="${esc(logoUrl)}" alt="${esc(s.restaurantName)}" onerror="this.parentElement.style.display='none'" /></div>` : ''}
        </section>

        ${trackerHtml}

        <!-- Featured / Best Sellers -->
        ${showFeatured ? `
          <section class="store-section">
            <div class="store-section-head">
              <h2>⭐ الأكثر طلباً عند الزبائن</h2>
              <span class="badge badge-amber">مختارات الشيف</span>
            </div>
            <div class="store-featured-grid">
              ${featured.map((m, i) => `
                <div class="store-feat-card" onclick="QrView.addCustItem('${m.id}')">
                  <div class="store-feat-emoji">${esc(m.emoji || '🔥')}</div>
                  <div style="flex:1;min-width:0">
                    <div class="store-feat-title">${esc(m.name)}</div>
                    <div class="store-feat-price">${itemPriceText(m)}</div>
                  </div>
                  <button type="button" class="pos-add-dot" style="border:none">+</button>
                </div>
              `).join('')}
            </div>
          </section>
        ` : ''}

        <!-- Filter Bar + Full Menu Grid -->
        <section class="store-section" id="store-menu-anchor">
          <div class="store-filter-bar">
            <div class="search-box" style="max-width:380px">
              <span class="search-icon">🔍</span>
              <input id="cust-search" class="input" placeholder="ابحث عن بيتزا، كريب، فطيرة، مشروب سخن..." value="${esc(cust.search)}" oninput="QrView.setCustSearch(this.value)" />
            </div>
            <div class="pill-list">
              <button type="button" class="pill-btn ${cust.categoryId === 'all' ? 'active' : ''}" onclick="QrView.setCustCat('all')">الكل (${availableItems.length})</button>
              ${cats.map((c) => {
                const count = availableItems.filter((m) => m.categoryId === c.id).length;
                return `<button type="button" class="pill-btn ${cust.categoryId === c.id ? 'active' : ''}" onclick="QrView.setCustCat('${c.id}')">${esc(c.icon)} ${esc(c.name)} (${count})</button>`;
              }).join('')}
            </div>
          </div>

          <div class="store-grid">
            ${items.map((m, i) => renderCard(m, i)).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🔍</div><h4>لا توجد أصناف مطابقة للبحث</h4></div>'}
          </div>
        </section>

        <footer class="store-footer">
          <div><strong>${esc(s.restaurantName)}</strong> — ${esc(s.address || '')}</div>
          <div class="text-muted" style="font-size:12px;margin-top:4px">${esc(s.receiptFooter || '')}</div>
          <div style="margin-top:10px"><a href="download.html" style="color:var(--primary);font-weight:700;text-decoration:none;font-size:13px">💻 تحميل تطبيق الديسكتوب للويندوز (.exe)</a></div>
        </footer>
      </main>

      ${totalQty > 0 ? `
        <button type="button" class="cust-cart-bar" onclick="QrView.openCustCart()">
          <span>🛒 إتمام الطلب (${totalQty} أصناف)</span>
          <span>${Store.fmtMoney(totalPrice)} ←</span>
        </button>
      ` : ''}
    `;
  }

  function setCustCat(c) { cust.categoryId = c; renderCustomer(); }
  function setCustSearch(v) {
    cust.search = v;
    const pos = document.getElementById('cust-search')?.selectionStart || v.length;
    renderCustomer();
    const el = document.getElementById('cust-search');
    if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
  }
  function setOrderType(t) { cust.orderType = t; openCustCart(); }
  function dismissTracker() { cust.lastOrderId = null; renderCustomer(); }

  function addCustItem(menuId) {
    const m = Store.get().menuItems.find((x) => x.id === menuId);
    if (!m) return;
    const hasSizes = Array.isArray(m.sizes) && m.sizes.length > 0;
    const hasMods = Array.isArray(m.modifiers) && m.modifiers.length > 0;
    if (hasSizes || hasMods) {
      UI.openModal({
        title: `${m.emoji || '🍽️'} ${m.name}`,
        size: 'narrow',
        body: `
          <p class="text-muted mb-12" style="font-size:12.5px">${esc(m.description || '')}</p>
          ${hasSizes ? `
            <div class="form-label mb-12">اختر الحجم / الشكل:</div>
            <div class="size-grid mb-16" id="cust-size-list">
              ${m.sizes.map((sz, i) => `
                <label class="size-option">
                  <input type="radio" name="cust-size" value="${i}" ${i === 0 ? 'checked' : ''} />
                  <span class="size-name">${esc(sz.name)}</span>
                  <span class="size-price">${Store.fmtMoney(sz.price)}</span>
                </label>
              `).join('')}
            </div>
          ` : ''}
          ${hasMods ? `
            <div class="form-label mb-12">إضافات اختيارية:</div>
            <div class="mod-grid" id="cust-mod-list">
              ${m.modifiers.map((mod, i) => `
                <label class="mod-option">
                  <span class="flex items-center gap-6"><input type="checkbox" value="${i}" /><span>${esc(mod.name)}</span></span>
                  <span class="text-primary font-bold" style="font-size:11px">${mod.price > 0 ? '+' + Store.fmtMoney(mod.price) : 'مجاني'}</span>
                </label>
              `).join('')}
            </div>
          ` : ''}
          <div class="form-group mt-12"><label class="form-label">ملاحظة للمطبخ (اختياري)</label><input id="cust-mod-note" class="input" placeholder="مثال: بدون بصل، مقرمشة زيادة..." /></div>
        `,
        footer: `
          <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
          <button class="btn btn-primary" onclick="QrView.confirmCustAdd('${m.id}')">إضافة للسلة</button>
        `
      });
    } else {
      pushCustCart(m, null, [], '');
    }
  }

  function confirmCustAdd(menuId) {
    const m = Store.get().menuItems.find((x) => x.id === menuId);
    if (!m) return;
    let selectedSize = null;
    const sizeRadio = document.querySelector('#cust-size-list input[name="cust-size"]:checked');
    if (sizeRadio && m.sizes) selectedSize = m.sizes[Number(sizeRadio.value)] || null;
    const checks = Array.from(document.querySelectorAll('#cust-mod-list input:checked'));
    const selected = checks.map((c) => m.modifiers[Number(c.value)]).filter(Boolean);
    const note = (document.getElementById('cust-mod-note')?.value || '').trim();
    pushCustCart(m, selectedSize, selected, note);
    UI.closeModal();
  }

  function pushCustCart(m, selectedSize, mods, note) {
    const modNames = mods.map((x) => x.name);
    const extra = mods.reduce((s, x) => s + Number(x.price || 0), 0);
    const basePrice = selectedSize ? Number(selectedSize.price) : Number(m.price);
    const displayName = selectedSize ? `${m.name} — ${selectedSize.name}` : m.name;
    const key = `${m.id}|${selectedSize ? selectedSize.name : ''}|${modNames.sort().join(',')}|${note}`;
    const ex = cust.cart.find((c) => c.key === key);
    if (ex) ex.qty++;
    else cust.cart.push({ key, menuId: m.id, name: displayName, unitPrice: basePrice + extra, qty: 1, mods: modNames, note });
    UI.toast(`تمت إضافة ${displayName} للسلة`);
    renderCustomer();
  }

  function openCustCart() {
    if (!cust.cart.length) {
      UI.openModal({
        title: '🛒 سلة طلبك',
        size: 'narrow',
        body: '<div class="empty-state" style="padding:28px 10px"><div class="empty-icon">🛒</div><h4>السلة فارغة حالياً</h4><p>أضف أصنافاً من المنيو للبدء!</p></div>',
        footer: '<button class="btn btn-primary" onclick="UI.closeModal()">تصفح المنيو</button>'
      });
      return;
    }

    const st = Store.get();
    const effectiveType = cust.tableId ? 'qr' : cust.orderType;
    const totals = Store.calcTotals(cust.cart, effectiveType, 0);
    const curCust = Store.getCurrentCustomer();

    UI.openModal({
      title: '🛒 تأكيد طلبك',
      body: `
        ${!cust.tableId ? `
          <div class="order-type-switch mb-12">
            <button type="button" class="order-type-btn ${cust.orderType === 'delivery' ? 'active' : ''}" onclick="QrView.setOrderType('delivery')">🛵 توصيل</button>
            <button type="button" class="order-type-btn ${cust.orderType === 'takeaway' ? 'active' : ''}" onclick="QrView.setOrderType('takeaway')">🛍️ استلام من الفرع</button>
            <button type="button" class="order-type-btn ${cust.orderType === 'dinein' ? 'active' : ''}" onclick="QrView.setOrderType('dinein')">🍽️ داخل الصالة</button>
          </div>
        ` : `<div class="badge badge-purple mb-12">📍 طلب من ${esc(st.tables.find(t => t.id === cust.tableId)?.name || cust.tableId)}</div>`}

        ${cust.cart.map((it, idx) => `
          <div class="flex items-center justify-between" style="padding:8px 0;border-bottom:1px solid var(--border)">
            <div>
              <div class="font-bold" style="font-size:13px">${esc(it.name)}</div>
              ${it.mods.length ? `<div class="text-muted" style="font-size:11px">+ ${esc(it.mods.join('، '))}</div>` : ''}
            </div>
            <div class="flex items-center gap-8">
              <div class="qty-ctrl">
                <button type="button" onclick="QrView.changeCustQty(${idx},-1)">-</button>
                <span>${it.qty}</span>
                <button type="button" onclick="QrView.changeCustQty(${idx},1)">+</button>
              </div>
              <strong style="min-width:60px;text-align:end;font-size:13px">${Store.fmtMoney(it.unitPrice * it.qty)}</strong>
            </div>
          </div>
        `).join('')}

        <div class="form-grid mt-12">
          <div class="form-group">
            <label class="form-label">الاسم</label>
            <input id="cust-name" class="input" value="${esc(curCust ? curCust.name : '')}" placeholder="اسمك" />
          </div>
          <div class="form-group">
            <label class="form-label">رقم الجوال ${cust.orderType === 'delivery' && !cust.tableId ? '(مطلوب للتوصيل)' : '(اختياري)'}</label>
            <input id="cust-phone" class="input" value="${esc(curCust ? curCust.phone : '')}" placeholder="010..." />
          </div>
          ${cust.orderType === 'delivery' && !cust.tableId ? `
            <div class="form-group full">
              <label class="form-label">عنوان التوصيل بالتفصيل</label>
              <input id="cust-address" class="input" value="${esc(curCust ? curCust.address : '')}" placeholder="الشارع، رقم العمارة، الدور..." />
            </div>
          ` : ''}
          ${cust.orderType === 'dinein' && !cust.tableId ? `
            <div class="form-group full">
              <label class="form-label">رقم الطاولة</label>
              <select id="cust-table-sel" class="select">
                ${st.tables.map((t) => `<option value="${t.id}">${esc(t.name)} (${esc(t.zone)})</option>`).join('')}
              </select>
            </div>
          ` : ''}
          <div class="form-group full"><label class="form-label">ملاحظات للطلب</label><input id="cust-note" class="input" placeholder="اختياري..." /></div>
        </div>

        <div class="mt-12" style="font-size:13px">
          <div class="summary-line"><span>المجموع الفرعي</span><span>${Store.fmtMoney(totals.subtotal)}</span></div>
          ${totals.deliveryFee > 0 ? `<div class="summary-line"><span>رسوم التوصيل</span><span>${Store.fmtMoney(totals.deliveryFee)}</span></div>` : ''}
          ${st.settings.taxEnabled ? `<div class="summary-line"><span>الضريبة</span><span>${Store.fmtMoney(totals.tax)}</span></div>` : ''}
          <div class="summary-total mt-12"><span>الإجمالي المطلوب</span><span class="text-primary">${Store.fmtMoney(totals.total)}</span></div>
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">متابعة التصفح</button>
        <button class="btn btn-primary" onclick="QrView.submitCustOrder()">🚀 إرسال الطلب الآن</button>
      `
    });
  }

  function changeCustQty(idx, d) {
    if (!cust.cart[idx]) return;
    cust.cart[idx].qty += d;
    if (cust.cart[idx].qty <= 0) cust.cart.splice(idx, 1);
    renderCustomer();
    if (cust.cart.length) openCustCart();
    else UI.closeModal();
  }

  function submitCustOrder() {
    if (!cust.cart.length) return;
    const isDelivery = !cust.tableId && cust.orderType === 'delivery';
    const phone = (document.getElementById('cust-phone')?.value || '').trim();
    const address = (document.getElementById('cust-address')?.value || '').trim();
    if (isDelivery && !phone) {
      UI.toast('يرجى إدخال رقم الجوال لتأكيد طلب التوصيل', 'warn'); return;
    }
    const chosenTable = cust.tableId || (cust.orderType === 'dinein' ? document.getElementById('cust-table-sel')?.value || null : null);
    const ord = Store.createOrder({
      type: cust.tableId ? 'qr' : cust.orderType,
      tableId: chosenTable,
      customerName: (document.getElementById('cust-name')?.value || '').trim(),
      customerPhone: phone,
      customerAddress: address,
      note: (document.getElementById('cust-note')?.value || '').trim(),
      items: cust.cart,
      paymentStatus: 'unpaid',
      kitchenStatus: 'new'
    });
    cust.lastOrderId = ord.id;
    cust.cart = [];
    UI.closeModal();
    UI.playChime();
    UI.toast(`🎉 تم إرسال طلبك #${ord.number} إلى المطبخ بنجاح!`);
    renderCustomer();
    window.scrollTo(0, 0);
  }

  /* -------- Optional Customer Account Modal -------- */
  let accTab = 'login';
  function openCustomerAccountModal(tab = null) {
    if (tab) accTab = tab;
    const cur = Store.getCurrentCustomer();
    if (cur) {
      const myOrders = Store.get().orders.filter((o) => o.customerPhone && o.customerPhone === cur.phone).slice(0, 10);
      UI.openModal({
        title: `👤 أهلاً بك، ${cur.name}`,
        body: `
          <div class="card mb-12" style="background:var(--surface-2);font-size:13px">
            <div>الجوال: <strong>${esc(cur.phone)}</strong></div>
            ${cur.address ? `<div>العنوان: ${esc(cur.address)}</div>` : ''}
          </div>
          <div class="form-label mb-12">📋 طلباتي السابقة (${myOrders.length})</div>
          ${myOrders.length ? myOrders.map((o) => `
            <div class="flex justify-between items-center" style="padding:8px 0;border-bottom:1px solid var(--border);font-size:13px">
              <div><strong>#${o.number}</strong> <span class="text-muted" style="font-size:11px">(${UI.fmtDateTime(o.createdAt)})</span><br/><span class="badge badge-gray">${UI.kitchenStatusLabel(o.kitchenStatus)}</span></div>
              <strong class="text-primary">${Store.fmtMoney(o.total)}</strong>
            </div>
          `).join('') : '<div class="text-muted" style="font-size:13px">لا توجد طلبات مسجلة بهذا الرقم بعد.</div>'}
        `,
        footer: `
          <button class="btn btn-outline-danger btn-sm" style="margin-inline-end:auto" onclick="QrView.doCustomerLogout()">تسجيل الخروج</button>
          <button class="btn btn-primary" onclick="UI.closeModal()">متابعة الطلب</button>
        `
      });
      return;
    }

    UI.openModal({
      title: 'حساب العميل (اختياري)',
      size: 'narrow',
      body: `
        <p class="text-muted mb-12" style="font-size:12px">يمكنك الطلب مباشرة بدون حساب. إنشاء حساب يساعدك على حفظ عنوانك ومتابعة طلباتك السابقة فقط.</p>
        <div class="tabs mb-16" style="width:100%">
          <button type="button" class="tab-btn ${accTab === 'login' ? 'active' : ''}" style="flex:1" onclick="QrView.openCustomerAccountModal('login')">تسجيل الدخول</button>
          <button type="button" class="tab-btn ${accTab === 'register' ? 'active' : ''}" style="flex:1" onclick="QrView.openCustomerAccountModal('register')">حساب جديد</button>
        </div>
        ${accTab === 'login' ? `
          <div class="form-group mb-12"><label class="form-label">رقم الجوال</label><input id="ca-phone" class="input" placeholder="010..." /></div>
          <div class="form-group"><label class="form-label">كلمة المرور</label><input id="ca-pass" class="input" type="password" /></div>
        ` : `
          <div class="form-group mb-12"><label class="form-label">الاسم</label><input id="ca-name" class="input" placeholder="الاسم الكامل" /></div>
          <div class="form-group mb-12"><label class="form-label">رقم الجوال</label><input id="ca-phone" class="input" placeholder="010..." /></div>
          <div class="form-group mb-12"><label class="form-label">العنوان (اختياري)</label><input id="ca-addr" class="input" placeholder="عنوان التوصيل الافتراضي" /></div>
          <div class="form-group"><label class="form-label">كلمة المرور</label><input id="ca-pass" class="input" type="password" placeholder="4 أحرف/أرقام على الأقل" /></div>
        `}
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="QrView.submitCustomerAuth('${accTab}')">${accTab === 'login' ? 'دخول' : 'إنشاء الحساب'}</button>
      `
    });
  }

  function submitCustomerAuth(mode) {
    const phone = document.getElementById('ca-phone')?.value || '';
    const password = document.getElementById('ca-pass')?.value || '';
    let res;
    if (mode === 'register') {
      res = Store.registerCustomer({
        name: document.getElementById('ca-name')?.value || '',
        phone,
        address: document.getElementById('ca-addr')?.value || '',
        password
      });
    } else {
      res = Store.loginCustomer(phone, password);
    }
    if (!res.ok) { UI.toast(res.error, 'danger'); return; }
    UI.closeModal();
    UI.toast(`أهلاً بك يا ${res.customer.name}!`);
    renderCustomer();
  }

  function doCustomerLogout() {
    Store.logoutCustomer();
    UI.closeModal();
    UI.toast('تم تسجيل خروج حساب العميل', 'info');
    renderCustomer();
  }

  window.QrView = {
    render, copyLink, printAllCards, openCustomer, renderCustomer,
    setCustCat, setCustSearch, setOrderType, dismissTracker,
    addCustItem, confirmCustAdd, openCustCart, changeCustQty, submitCustOrder,
    openCustomerAccountModal, submitCustomerAuth, doCustomerLogout
  };
})();
