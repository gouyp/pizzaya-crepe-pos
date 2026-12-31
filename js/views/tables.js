/* Tables & Floor Management View */
(function () {
  const esc = (s) => Store.escapeHtml(s);
  const local = { zoneFilter: 'all' };

  function render(container) {
    const st = Store.get();
    const zones = ['all', ...new Set(st.tables.map((t) => t.zone))];

    const counts = {
      available: st.tables.filter((t) => t.status === 'available').length,
      occupied: st.tables.filter((t) => t.status === 'occupied').length,
      reserved: st.tables.filter((t) => t.status === 'reserved').length,
      cleaning: st.tables.filter((t) => t.status === 'cleaning').length
    };

    const filtered = st.tables.filter((t) => local.zoneFilter === 'all' || t.zone === local.zoneFilter);

    const cards = filtered.map((t) => {
      const ord = t.activeOrderId ? st.orders.find((o) => o.id === t.activeOrderId) : null;
      const badgeCls = {
        available: 'badge-green',
        occupied: 'badge-red',
        reserved: 'badge-blue',
        cleaning: 'badge-amber'
      }[t.status] || 'badge-gray';

      return `
        <div class="table-card status-${t.status}" onclick="TablesView.openTableActions('${t.id}')">
          <div class="table-card-head">
            <div>
              <div class="table-number">${esc(t.name)}</div>
              <div class="table-zone">📍 ${esc(t.zone)} • ${t.capacity} مقاعد</div>
            </div>
            <span class="badge ${badgeCls}">${UI.tableStatusLabel(t.status)}</span>
          </div>
          <div class="table-meta">
            ${ord ? `
              <div>طلب نشط: <strong>#${ord.number}</strong> (${UI.kitchenStatusLabel(ord.kitchenStatus)})</div>
              <div class="table-amount">${Store.fmtMoney(ord.total)}</div>
            ` : t.status === 'reserved' && t.reservation ? `
              <div>حجز: <strong>${esc(t.reservation.name)}</strong></div>
              <div>الوقت: ${esc(t.reservation.time)} • ${t.reservation.guests} أشخاص</div>
            ` : `
              <div>اضغط لفتح طلب أو إدارة الطاولة</div>
            `}
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="grid-4 mb-16">
        <div class="kpi-card"><div><div class="kpi-label">متاحة</div><div class="kpi-value text-primary">${counts.available}</div></div><div class="kpi-icon green">✅</div></div>
        <div class="kpi-card"><div><div class="kpi-label">مشغولة</div><div class="kpi-value text-danger">${counts.occupied}</div></div><div class="kpi-icon red">🍽️</div></div>
        <div class="kpi-card"><div><div class="kpi-label">محجوزة</div><div class="kpi-value" style="color:var(--info)">${counts.reserved}</div></div><div class="kpi-icon blue">📅</div></div>
        <div class="kpi-card"><div><div class="kpi-label">تحتاج تنظيف</div><div class="kpi-value text-warn">${counts.cleaning}</div></div><div class="kpi-icon amber">🧹</div></div>
      </div>

      <div class="toolbar">
        <div class="pill-list">
          ${zones.map((z) => `
            <button class="pill-btn ${local.zoneFilter === z ? 'active' : ''}" onclick="TablesView.setZone('${esc(z)}')">${z === 'all' ? 'جميع الصالات' : esc(z)}</button>
          `).join('')}
        </div>
        <button class="btn btn-primary" onclick="TablesView.openTableForm()">+ إضافة طاولة</button>
      </div>

      <div class="tables-grid">${cards}</div>
    `;
  }

  function refresh() {
    if (App.currentRoute === 'tables') render(document.getElementById('view-container'));
  }

  function setZone(z) { local.zoneFilter = z; refresh(); }

  function openTableActions(tableId) {
    const st = Store.get();
    const tbl = st.tables.find((t) => t.id === tableId);
    if (!tbl) return;
    const ord = tbl.activeOrderId ? st.orders.find((o) => o.id === tbl.activeOrderId) : null;
    const freeTables = st.tables.filter((t) => t.status === 'available' && t.id !== tbl.id);

    let body = `
      <div class="flex items-center justify-between mb-16">
        <div>
          <div style="font-size:18px;font-weight:800">${esc(tbl.name)}</div>
          <div class="text-muted">${esc(tbl.zone)} • السعة ${tbl.capacity} أشخاص</div>
        </div>
        <span class="badge ${tbl.status === 'available' ? 'badge-green' : tbl.status === 'occupied' ? 'badge-red' : tbl.status === 'reserved' ? 'badge-blue' : 'badge-amber'}">${UI.tableStatusLabel(tbl.status)}</span>
      </div>
    `;

    if (ord) {
      body += `
        <div class="card mb-16" style="background:var(--surface-2)">
          <div class="flex justify-between mb-12">
            <strong>الطلب النشط #${ord.number}</strong>
            <span class="badge badge-amber">${UI.kitchenStatusLabel(ord.kitchenStatus)}</span>
          </div>
          ${ord.items.map((it) => `<div class="flex justify-between" style="font-size:13px;padding:3px 0"><span>${it.qty}× ${esc(it.name)}</span><span>${Store.fmtMoney(it.unitPrice * it.qty)}</span></div>`).join('')}
          <div class="flex justify-between font-bold mt-12" style="border-top:1px dashed var(--border);padding-top:8px">
            <span>الإجمالي</span><span class="text-primary">${Store.fmtMoney(ord.total)}</span>
          </div>
        </div>
        <div class="flex flex-wrap gap-8 mb-16">
          <button class="btn btn-primary" onclick="TablesView.settleTableOrder('${ord.id}','cash')">💵 تحصيل نقدي</button>
          <button class="btn btn-info" onclick="TablesView.settleTableOrder('${ord.id}','card')">💳 تحصيل بطاقة</button>
          <button class="btn btn-secondary" onclick="UI.showReceiptModal('${ord.id}')">🖨️ عرض الفاتورة</button>
        </div>
        ${freeTables.length ? `
          <div class="flex items-center gap-8">
            <select id="transfer-target" class="select">
              ${freeTables.map((ft) => `<option value="${ft.id}">${esc(ft.name)} (${esc(ft.zone)})</option>`).join('')}
            </select>
            <button class="btn btn-secondary" onclick="TablesView.transferOrder('${tbl.id}')">⇄ نقل الطلب</button>
          </div>
        ` : ''}
      `;
    } else if (tbl.status === 'reserved' && tbl.reservation) {
      body += `
        <div class="card mb-16" style="background:var(--info-soft)">
          <div class="font-bold mb-12">تفاصيل الحجز</div>
          <div>الاسم: <strong>${esc(tbl.reservation.name)}</strong></div>
          <div>الجوال: ${esc(tbl.reservation.phone)}</div>
          <div>الوقت: ${esc(tbl.reservation.time)} • ${tbl.reservation.guests} أشخاص</div>
        </div>
        <div class="flex flex-wrap gap-8">
          <button class="btn btn-primary" onclick="TablesView.startOrder('${tbl.id}')">🧾 وصول الضيف وبدء طلب</button>
          <button class="btn btn-secondary" onclick="TablesView.setStatus('${tbl.id}','available')">إلغاء الحجز</button>
        </div>
      `;
    } else {
      body += `
        <div class="flex flex-wrap gap-8">
          <button class="btn btn-primary" onclick="TablesView.startOrder('${tbl.id}')">🧾 فتح طلب جديد في POS</button>
          <button class="btn btn-info" onclick="TablesView.openReserveForm('${tbl.id}')">📅 حجز الطاولة</button>
          ${tbl.status !== 'available' ? `<button class="btn btn-secondary" onclick="TablesView.setStatus('${tbl.id}','available')">✅ تعيين كمتاحة</button>` : ''}
          ${tbl.status === 'available' ? `<button class="btn btn-warn" onclick="TablesView.setStatus('${tbl.id}','cleaning')">🧹 تحتاج تنظيف</button>` : ''}
        </div>
      `;
    }

    UI.openModal({
      title: `إدارة ${tbl.name}`,
      body,
      footer: `
        <button class="btn btn-outline-danger btn-sm" style="margin-inline-end:auto" onclick="TablesView.deleteTable('${tbl.id}')">حذف الطاولة</button>
        <button class="btn btn-secondary btn-sm" onclick="TablesView.openTableForm('${tbl.id}')">تعديل البيانات</button>
        <button class="btn btn-secondary btn-sm" onclick="UI.closeModal()">إغلاق</button>
      `
    });
  }

  function startOrder(tableId) {
    UI.closeModal();
    PosView.setTableContext(tableId);
    App.navigate('pos');
  }

  function settleTableOrder(orderId, method) {
    const ord = Store.settleOrder(orderId, method);
    if (!ord) return;
    UI.closeModal();
    UI.toast(`تم تحصيل فاتورة الطاولة #${ord.number}`);
    refresh();
    UI.showReceiptModal(ord.id);
  }

  function setStatus(tableId, status) {
    const tbl = Store.get().tables.find((t) => t.id === tableId);
    if (!tbl) return;
    tbl.status = status;
    if (status !== 'reserved') tbl.reservation = null;
    Store.save('table_status');
    UI.closeModal();
    UI.toast('تم تحديث حالة الطاولة');
    refresh();
  }

  function transferOrder(fromId) {
    const toId = document.getElementById('transfer-target')?.value;
    if (!toId) return;
    const st = Store.get();
    const from = st.tables.find((t) => t.id === fromId);
    const to = st.tables.find((t) => t.id === toId);
    if (!from || !to || !from.activeOrderId) return;
    const ord = st.orders.find((o) => o.id === from.activeOrderId);
    if (ord) ord.tableId = to.id;
    to.activeOrderId = from.activeOrderId;
    to.status = 'occupied';
    from.activeOrderId = null;
    from.status = 'cleaning';
    Store.save('table_transfer');
    UI.closeModal();
    UI.toast(`تم نقل الطلب إلى ${to.name}`);
    refresh();
  }

  function openReserveForm(tableId) {
    UI.openModal({
      title: 'حجز طاولة',
      size: 'narrow',
      body: `
        <div class="form-grid">
          <div class="form-group full"><label class="form-label">اسم العميل</label><input id="res-name" class="input" required /></div>
          <div class="form-group full"><label class="form-label">رقم الجوال</label><input id="res-phone" class="input" /></div>
          <div class="form-group"><label class="form-label">عدد الأشخاص</label><input id="res-guests" class="input" type="number" min="1" value="4" /></div>
          <div class="form-group"><label class="form-label">الوقت</label><input id="res-time" class="input" type="time" value="20:00" /></div>
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="TablesView.saveReservation('${tableId}')">تأكيد الحجز</button>
      `
    });
  }

  function saveReservation(tableId) {
    const name = (document.getElementById('res-name')?.value || '').trim();
    if (!name) { UI.toast('أدخل اسم العميل', 'warn'); return; }
    const tbl = Store.get().tables.find((t) => t.id === tableId);
    if (!tbl) return;
    tbl.status = 'reserved';
    tbl.reservation = {
      name,
      phone: (document.getElementById('res-phone')?.value || '').trim(),
      guests: Number(document.getElementById('res-guests')?.value || 2),
      time: document.getElementById('res-time')?.value || '20:00'
    };
    Store.save('table_reserved');
    UI.closeModal();
    UI.toast(`تم حجز ${tbl.name} باسم ${name}`);
    refresh();
  }

  function openTableForm(tableId = null) {
    const tbl = tableId ? Store.get().tables.find((t) => t.id === tableId) : null;
    UI.openModal({
      title: tbl ? 'تعديل الطاولة' : 'إضافة طاولة جديدة',
      size: 'narrow',
      body: `
        <div class="form-grid">
          <div class="form-group"><label class="form-label">الرمز (مثال T9)</label><input id="tbl-num" class="input" value="${esc(tbl ? tbl.number : 'T' + (Store.get().tables.length + 1))}" /></div>
          <div class="form-group"><label class="form-label">الاسم الظاهر</label><input id="tbl-name" class="input" value="${esc(tbl ? tbl.name : 'طاولة ' + (Store.get().tables.length + 1))}" /></div>
          <div class="form-group"><label class="form-label">عدد المقاعد</label><input id="tbl-cap" class="input" type="number" min="1" value="${tbl ? tbl.capacity : 4}" /></div>
          <div class="form-group"><label class="form-label">القسم / الصالة</label><input id="tbl-zone" class="input" value="${esc(tbl ? tbl.zone : 'صالة رئيسية')}" /></div>
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="TablesView.saveTable('${tableId || ''}')">حفظ</button>
      `
    });
  }

  function saveTable(tableId) {
    const num = (document.getElementById('tbl-num')?.value || '').trim();
    const name = (document.getElementById('tbl-name')?.value || '').trim();
    const capacity = Math.max(1, Number(document.getElementById('tbl-cap')?.value || 4));
    const zone = (document.getElementById('tbl-zone')?.value || 'صالة رئيسية').trim();
    if (!num || !name) { UI.toast('أدخل رمز واسم الطاولة', 'warn'); return; }
    const st = Store.get();
    if (tableId) {
      const tbl = st.tables.find((t) => t.id === tableId);
      if (tbl) Object.assign(tbl, { number: num, name, capacity, zone });
    } else {
      st.tables.push({ id: num.replace(/\s+/g, '') + '_' + Date.now().toString(36).slice(-3), number: num, name, capacity, zone, status: 'available', activeOrderId: null, reservation: null });
    }
    Store.save('table_saved');
    UI.closeModal();
    UI.toast('تم حفظ بيانات الطاولة');
    refresh();
  }

  function deleteTable(tableId) {
    const tbl = Store.get().tables.find((t) => t.id === tableId);
    if (!tbl) return;
    if (tbl.activeOrderId) { UI.toast('لا يمكن حذف طاولة عليها طلب نشط', 'danger'); return; }
    UI.confirmAction(`هل تريد حذف "${tbl.name}"؟`, () => {
      Store.get().tables = Store.get().tables.filter((t) => t.id !== tableId);
      Store.save('table_deleted');
      UI.toast('تم حذف الطاولة');
      refresh();
    }, true);
  }

  window.TablesView = {
    render, setZone, openTableActions, startOrder, settleTableOrder,
    setStatus, transferOrder, openReserveForm, saveReservation,
    openTableForm, saveTable, deleteTable
  };
})();
