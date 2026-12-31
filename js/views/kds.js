/* Kitchen Display System (KDS) View */
(function () {
  const esc = (s) => Store.escapeHtml(s);
  let timerInterval = null;
  let fullscreen = false;
  let tab = 'active'; // active | served

  function render(container) {
    const st = Store.get();
    const newOrders = st.orders.filter((o) => o.kitchenStatus === 'new').reverse();
    const prepOrders = st.orders.filter((o) => o.kitchenStatus === 'preparing').reverse();
    const readyOrders = st.orders.filter((o) => o.kitchenStatus === 'ready').reverse();
    const servedOrders = st.orders.filter((o) => o.kitchenStatus === 'served').slice(0, 20);

    const buildTicket = (o) => {
      const tbl = o.tableId ? st.tables.find((t) => t.id === o.tableId) : null;
      const mins = UI.elapsedMinutes(o.createdAt);
      const lateCls = o.kitchenStatus !== 'served' ? (mins >= 20 ? 'late-danger' : mins >= 10 ? 'late-warn' : '') : '';
      const timerCls = mins >= 20 ? 'danger' : mins >= 10 ? 'warn' : '';

      let actions = '';
      if (o.kitchenStatus === 'new') {
        actions = `<button class="btn btn-warn btn-sm btn-block" onclick="KdsView.setStatus('${o.id}','preparing')">🔥 بدء التحضير</button>`;
      } else if (o.kitchenStatus === 'preparing') {
        actions = `
          <div class="flex gap-6">
            <button class="btn btn-secondary btn-sm" onclick="KdsView.setStatus('${o.id}','new')" title="إرجاع">↩</button>
            <button class="btn btn-primary btn-sm" style="flex:1" onclick="KdsView.setStatus('${o.id}','ready')">✅ جاهز للتسليم</button>
          </div>
        `;
      } else if (o.kitchenStatus === 'ready') {
        actions = `
          <div class="flex gap-6">
            <button class="btn btn-secondary btn-sm" onclick="KdsView.setStatus('${o.id}','preparing')" title="إرجاع">↩</button>
            <button class="btn btn-info btn-sm" style="flex:1" onclick="KdsView.setStatus('${o.id}','served')">🍽️ تم التسليم</button>
          </div>
        `;
      } else {
        actions = `<button class="btn btn-secondary btn-sm btn-block" onclick="KdsView.setStatus('${o.id}','ready')">إعادة فتح</button>`;
      }

      return `
        <div class="kds-ticket ${o.kitchenStatus} ${lateCls}">
          <div class="kds-ticket-head">
            <div>
              <div class="kds-order-no">#${o.number}</div>
              <div class="flex items-center gap-6 mt-12" style="margin-top:3px">
                ${UI.orderTypeBadge(o.type)}
                ${tbl ? `<span class="badge badge-gray">${esc(tbl.name)}</span>` : ''}
              </div>
            </div>
            <span class="kds-timer ${timerCls}" data-timer-start="${o.createdAt}">⏱ ${UI.fmtElapsedTimer(o.createdAt)}</span>
          </div>
          ${o.customerName ? `<div class="text-muted" style="font-size:12px">العميل: ${esc(o.customerName)}</div>` : ''}
          <div class="kds-items-list">
            ${o.items.map((it) => `
              <div class="kds-item-row">
                <span class="kds-qty">${it.qty}×</span>
                <div>
                  <div style="font-weight:700">${esc(it.name)}</div>
                  ${it.mods && it.mods.length ? `<div class="text-muted" style="font-size:11px">+ ${esc(it.mods.join('، '))}</div>` : ''}
                  ${it.note ? `<div class="kds-item-note">⚠ ${esc(it.note)}</div>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
          ${o.note ? `<div class="kds-item-note">ملاحظة الطلب: ${esc(o.note)}</div>` : ''}
          ${actions}
        </div>
      `;
    };

    const bodyHtml = tab === 'active' ? `
      <div class="kds-board">
        <div class="kds-column">
          <div class="kds-col-header new"><span>🆕 طلبات جديدة</span><span class="badge badge-blue">${newOrders.length}</span></div>
          ${newOrders.length ? newOrders.map(buildTicket).join('') : '<div class="empty-state" style="padding:24px"><div class="empty-icon">✨</div><div>لا توجد طلبات جديدة</div></div>'}
        </div>
        <div class="kds-column">
          <div class="kds-col-header preparing"><span>🔥 قيد التحضير</span><span class="badge badge-amber">${prepOrders.length}</span></div>
          ${prepOrders.length ? prepOrders.map(buildTicket).join('') : '<div class="empty-state" style="padding:24px"><div class="empty-icon">🍳</div><div>لا توجد طلبات قيد التحضير</div></div>'}
        </div>
        <div class="kds-column">
          <div class="kds-col-header ready"><span>✅ جاهزة للتسليم</span><span class="badge badge-green">${readyOrders.length}</span></div>
          ${readyOrders.length ? readyOrders.map(buildTicket).join('') : '<div class="empty-state" style="padding:24px"><div class="empty-icon">🛎️</div><div>لا توجد طلبات جاهزة حالياً</div></div>'}
        </div>
      </div>
    ` : `
      <div class="grid-3">${servedOrders.length ? servedOrders.map(buildTicket).join('') : '<div class="empty-state" style="grid-column:1/-1">لا توجد طلبات مكتملة</div>'}</div>
    `;

    container.innerHTML = `
      <div class="toolbar">
        <div class="tabs">
          <button class="tab-btn ${tab === 'active' ? 'active' : ''}" onclick="KdsView.setTab('active')">الطلبات النشطة (${newOrders.length + prepOrders.length + readyOrders.length})</button>
          <button class="tab-btn ${tab === 'served' ? 'active' : ''}" onclick="KdsView.setTab('served')">تم تسليمها (${servedOrders.length})</button>
        </div>
        <div class="flex gap-8">
          ${Store.hasPermission('settings') ? `<button class="btn btn-outline-danger btn-sm" onclick="KdsView.clearAllKitchen()">🧹 تصفير المطبخ</button>` : ''}
          <button class="btn btn-secondary btn-sm" onclick="KdsView.toggleFullscreen()">${fullscreen ? '🗗 خروج من ملء الشاشة' : '⛶ وضع ملء الشاشة'}</button>
        </div>
      </div>
      ${bodyHtml}
    `;

    startTimer();
  }

  function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      if (App.currentRoute !== 'kds') { clearInterval(timerInterval); timerInterval = null; return; }
      document.querySelectorAll('[data-timer-start]').forEach((el) => {
        const start = el.getAttribute('data-timer-start');
        el.textContent = '⏱ ' + UI.fmtElapsedTimer(start);
        const mins = UI.elapsedMinutes(start);
        el.classList.toggle('danger', mins >= 20);
        el.classList.toggle('warn', mins >= 10 && mins < 20);
      });
    }, 1000);
  }

  function setStatus(orderId, status) {
    Store.updateOrderKitchenStatus(orderId, status);
    UI.toast(`تم نقل الطلب إلى: ${UI.kitchenStatusLabel(status)}`, 'info');
    if (App.currentRoute === 'kds') render(document.getElementById('view-container'));
  }

  function setTab(t) { tab = t; render(document.getElementById('view-container')); }

  function toggleFullscreen() {
    fullscreen = !fullscreen;
    document.getElementById('app-shell').classList.toggle('kds-fullscreen', fullscreen);
    render(document.getElementById('view-container'));
  }

  function clearAllKitchen() {
    UI.confirmAction('سيتم مسح كل الطلبات النشطة في شاشة المطبخ وتحرير طاولاتها. هل تريد المتابعة؟', () => {
      const n = Store.clearKitchenOrders();
      App.updateBadges();
      UI.toast(`تم تصفير ${n} طلب من المطبخ`);
      render(document.getElementById('view-container'));
    }, true);
  }

  window.KdsView = { render, setStatus, setTab, toggleFullscreen, clearAllKitchen };
})();
