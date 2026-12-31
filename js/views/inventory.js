/* Inventory, Suppliers & Expenses View */
(function () {
  const esc = (s) => Store.escapeHtml(s);
  const local = { tab: 'stock' }; // stock | suppliers | expenses

  function render(container) {
    const st = Store.get();
    const lowStock = st.inventory.filter((i) => i.qty <= i.minQty);
    const totalInvValue = st.inventory.reduce((s, i) => s + i.qty * i.costPerUnit, 0);
    const totalExpenses = st.expenses.reduce((s, e) => s + Number(e.amount), 0);
    const supplierDebt = st.suppliers.reduce((s, sp) => s + Number(sp.balance || 0), 0);

    const headerTabs = `
      <div class="grid-4 mb-16">
        <div class="kpi-card"><div><div class="kpi-label">قيمة المخزون الحالية</div><div class="kpi-value">${Store.fmtMoney(totalInvValue)}</div></div><div class="kpi-icon green">📦</div></div>
        <div class="kpi-card"><div><div class="kpi-label">أصناف منخفضة</div><div class="kpi-value ${lowStock.length ? 'text-danger' : ''}">${lowStock.length}</div></div><div class="kpi-icon red">⚠️</div></div>
        <div class="kpi-card"><div><div class="kpi-label">إجمالي المصروفات</div><div class="kpi-value text-warn">${Store.fmtMoney(totalExpenses)}</div></div><div class="kpi-icon amber">💸</div></div>
        <div class="kpi-card"><div><div class="kpi-label">مستحقات الموردين</div><div class="kpi-value" style="color:var(--info)">${Store.fmtMoney(supplierDebt)}</div></div><div class="kpi-icon blue">🚚</div></div>
      </div>

      <div class="toolbar">
        <div class="tabs">
          <button class="tab-btn ${local.tab === 'stock' ? 'active' : ''}" onclick="InventoryView.setTab('stock')">📦 المخزون (${st.inventory.length})</button>
          <button class="tab-btn ${local.tab === 'suppliers' ? 'active' : ''}" onclick="InventoryView.setTab('suppliers')">🚚 الموردون (${st.suppliers.length})</button>
          <button class="tab-btn ${local.tab === 'expenses' ? 'active' : ''}" onclick="InventoryView.setTab('expenses')">💸 المصروفات (${st.expenses.length})</button>
        </div>
        ${local.tab === 'stock' ? `<button class="btn btn-primary" onclick="InventoryView.openInvForm()">+ صنف مخزون جديد</button>` : ''}
        ${local.tab === 'suppliers' ? `<button class="btn btn-primary" onclick="InventoryView.openSupplierForm()">+ إضافة مورد</button>` : ''}
        ${local.tab === 'expenses' ? `<button class="btn btn-primary" onclick="InventoryView.openExpenseForm()">+ تسجيل مصروف</button>` : ''}
      </div>
    `;

    if (local.tab === 'suppliers') {
      const rows = st.suppliers.map((sp) => `
        <tr>
          <td><strong>${esc(sp.name)}</strong><div class="text-muted" style="font-size:11px">${esc(sp.notes || '')}</div></td>
          <td>${esc(sp.contact || '-')}</td>
          <td>${esc(sp.phone || '-')}</td>
          <td><span class="badge badge-blue">${esc(sp.category || '-')}</span></td>
          <td><strong class="${sp.balance > 0 ? 'text-danger' : 'text-primary'}">${Store.fmtMoney(sp.balance || 0)}</strong></td>
          <td>
            <div class="flex gap-6">
              <button class="btn btn-secondary btn-sm" onclick="InventoryView.openSupplierForm('${sp.id}')">تعديل</button>
              <button class="btn btn-outline-danger btn-sm" onclick="InventoryView.deleteSupplier('${sp.id}')">حذف</button>
            </div>
          </td>
        </tr>
      `).join('');
      container.innerHTML = headerTabs + `
        <div class="card" style="padding:0">
          <div class="table-wrap" style="border:none">
            <table class="data-table">
              <thead><tr><th>المورد</th><th>الشخص المسؤول</th><th>الهاتف</th><th>المجال</th><th>الرصيد المستحق</th><th>إجراءات</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="6" style="text-align:center">لا يوجد موردون</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    if (local.tab === 'expenses') {
      const rows = [...st.expenses].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((e) => {
        const sp = e.supplierId ? st.suppliers.find((x) => x.id === e.supplierId) : null;
        return `
          <tr>
            <td><strong>${esc(e.title)}</strong><div class="text-muted" style="font-size:11px">${esc(e.note || '')}</div></td>
            <td><span class="badge badge-amber">${esc(e.category)}</span></td>
            <td>${sp ? esc(sp.name) : '-'}</td>
            <td>${esc(e.date)}</td>
            <td>${UI.paymentMethodLabel(e.paymentMethod)}</td>
            <td><strong class="text-danger">${Store.fmtMoney(e.amount)}</strong></td>
            <td><button class="btn btn-outline-danger btn-sm" onclick="InventoryView.deleteExpense('${e.id}')">حذف</button></td>
          </tr>
        `;
      }).join('');
      container.innerHTML = headerTabs + `
        <div class="card" style="padding:0">
          <div class="table-wrap" style="border:none">
            <table class="data-table">
              <thead><tr><th>البند</th><th>الفئة</th><th>المورد</th><th>التاريخ</th><th>طريقة الدفع</th><th>المبلغ</th><th>إجراء</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="7" style="text-align:center">لا توجد مصروفات مسجلة</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    // Stock tab
    const rows = st.inventory.map((i) => {
      const sp = st.suppliers.find((x) => x.id === i.supplierId);
      const isLow = i.qty <= i.minQty;
      const pct = Math.min(100, Math.round((i.qty / Math.max(1, i.minQty * 2)) * 100));
      return `
        <tr>
          <td><strong>${esc(i.name)}</strong><div class="text-muted" style="font-size:11px">SKU: ${esc(i.sku || '-')} ${sp ? '• ' + esc(sp.name) : ''}</div></td>
          <td><strong>${i.qty}</strong> ${esc(i.unit)}</td>
          <td class="text-muted">${i.minQty} ${esc(i.unit)}</td>
          <td>
            <div class="progress"><div class="${isLow ? 'progress-red' : pct < 55 ? 'progress-amber' : 'progress-green'}" style="width:${pct}%"></div></div>
          </td>
          <td>${Store.fmtMoney(i.costPerUnit)}</td>
          <td><span class="badge ${isLow ? 'badge-red' : 'badge-green'}">${isLow ? 'نقص مخزون' : 'كافي'}</span></td>
          <td>
            <div class="flex gap-6">
              <button class="btn btn-primary btn-sm" onclick="InventoryView.openAdjustModal('${i.id}','in')">+ توريد</button>
              <button class="btn btn-warn btn-sm" onclick="InventoryView.openAdjustModal('${i.id}','out')">- صرف</button>
              <button class="btn btn-secondary btn-sm" onclick="InventoryView.openInvForm('${i.id}')">تعديل</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    const logsRows = (st.stockLogs || []).slice(0, 8).map((l) => {
      const item = st.inventory.find((i) => i.id === l.invId);
      return `
        <tr>
          <td>${esc(item ? item.name : '-')}</td>
          <td><span class="badge ${l.type === 'in' ? 'badge-green' : 'badge-red'}">${l.type === 'in' ? 'وارد +' : 'منصرف -'} ${l.qty}</span></td>
          <td>${esc(l.note || '-')}</td>
          <td class="text-muted">${UI.fmtDateTime(l.date)}</td>
        </tr>
      `;
    }).join('');

    container.innerHTML = headerTabs + `
      <div class="card" style="padding:0">
        <div class="table-wrap" style="border:none">
          <table class="data-table">
            <thead><tr><th>المادة / الصنف</th><th>الكمية الحالية</th><th>الحد الأدنى</th><th>المستوى</th><th>التكلفة/وحدة</th><th>الحالة</th><th>إجراءات</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="7" style="text-align:center">لا توجد أصناف مخزون</td></tr>'}</tbody>
          </table>
        </div>
      </div>

      <div class="card mt-16">
        <div class="card-header"><div class="card-title">📋 سجل آخر حركات المخزون</div></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>الصنف</th><th>الحركة</th><th>ملاحظة</th><th>التوقيت</th></tr></thead>
            <tbody>${logsRows || '<tr><td colspan="4" style="text-align:center">لا توجد حركات</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function refresh() { if (App.currentRoute === 'inventory') render(document.getElementById('view-container')); }
  function setTab(t) { local.tab = t; refresh(); }

  function openInvForm(id = null) {
    const st = Store.get();
    const i = id ? st.inventory.find((x) => x.id === id) : null;
    UI.openModal({
      title: i ? 'تعديل صنف مخزون' : 'إضافة صنف مخزون',
      body: `
        <div class="form-grid">
          <div class="form-group full"><label class="form-label">اسم المادة</label><input id="inv-name" class="input" value="${esc(i ? i.name : '')}" /></div>
          <div class="form-group"><label class="form-label">رمز SKU</label><input id="inv-sku" class="input" value="${esc(i ? i.sku || '' : '')}" /></div>
          <div class="form-group"><label class="form-label">الوحدة (كجم / لتر / قطعة)</label><input id="inv-unit" class="input" value="${esc(i ? i.unit : 'كجم')}" /></div>
          <div class="form-group"><label class="form-label">الكمية الحالية</label><input id="inv-qty" class="input" type="number" step="0.1" min="0" value="${i ? i.qty : 0}" /></div>
          <div class="form-group"><label class="form-label">حد إعادة الطلب</label><input id="inv-min" class="input" type="number" step="0.1" min="0" value="${i ? i.minQty : 5}" /></div>
          <div class="form-group"><label class="form-label">التكلفة للوحدة</label><input id="inv-cost" class="input" type="number" step="0.1" min="0" value="${i ? i.costPerUnit : 10}" /></div>
          <div class="form-group">
            <label class="form-label">المورد</label>
            <select id="inv-sup" class="select">
              <option value="">— بدون مورد —</option>
              ${st.suppliers.map((sp) => `<option value="${sp.id}" ${i && i.supplierId === sp.id ? 'selected' : ''}>${esc(sp.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      `,
      footer: `
        ${i ? `<button class="btn btn-outline-danger btn-sm" style="margin-inline-end:auto" onclick="InventoryView.deleteInv('${i.id}')">حذف</button>` : ''}
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="InventoryView.saveInv('${id || ''}')">حفظ</button>
      `
    });
  }

  function saveInv(id) {
    const name = (document.getElementById('inv-name')?.value || '').trim();
    if (!name) { UI.toast('أدخل اسم المادة', 'warn'); return; }
    const data = {
      name,
      sku: (document.getElementById('inv-sku')?.value || '').trim(),
      unit: (document.getElementById('inv-unit')?.value || 'قطعة').trim(),
      qty: Math.max(0, Number(document.getElementById('inv-qty')?.value || 0)),
      minQty: Math.max(0, Number(document.getElementById('inv-min')?.value || 0)),
      costPerUnit: Math.max(0, Number(document.getElementById('inv-cost')?.value || 0)),
      supplierId: document.getElementById('inv-sup')?.value || ''
    };
    const st = Store.get();
    if (id) {
      const i = st.inventory.find((x) => x.id === id);
      if (i) Object.assign(i, data);
    } else {
      st.inventory.push({ id: Store.uid('inv'), ...data });
    }
    Store.save('inv_saved');
    UI.closeModal();
    UI.toast('تم حفظ بيانات المخزون');
    refresh();
  }

  function deleteInv(id) {
    UI.confirmAction('هل تريد حذف هذا الصنف من المخزون؟', () => {
      Store.get().inventory = Store.get().inventory.filter((x) => x.id !== id);
      Store.save('inv_deleted');
      UI.toast('تم حذف الصنف');
      refresh();
    }, true);
  }

  function openAdjustModal(invId, type) {
    const i = Store.get().inventory.find((x) => x.id === invId);
    if (!i) return;
    UI.openModal({
      title: `${type === 'in' ? 'توريد / إضافة كمية' : 'صرف / خصم كمية'}: ${i.name}`,
      size: 'narrow',
      body: `
        <div class="mb-12 text-muted">الكمية الحالية: <strong>${i.qty} ${esc(i.unit)}</strong></div>
        <div class="form-group mb-12"><label class="form-label">الكمية (${esc(i.unit)})</label><input id="adj-qty" class="input" type="number" step="0.1" min="0.1" value="5" /></div>
        <div class="form-group"><label class="form-label">ملاحظة / سبب الحركة</label><input id="adj-note" class="input" placeholder="${type === 'in' ? 'فاتورة شراء جديدة' : 'استهلاك يومي / تالف'}" /></div>
        ${type === 'in' ? `<label class="flex items-center gap-8 mt-12" style="font-size:12.5px"><input type="checkbox" id="adj-expense" checked style="accent-color:var(--primary)" /> تسجيل التكلفة تلقائياً كمصروف مشتريات</label>` : ''}
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn ${type === 'in' ? 'btn-primary' : 'btn-warn'}" onclick="InventoryView.saveAdjust('${invId}','${type}')">تأكيد</button>
      `
    });
  }

  function saveAdjust(invId, type) {
    const st = Store.get();
    const i = st.inventory.find((x) => x.id === invId);
    const qty = Math.max(0, Number(document.getElementById('adj-qty')?.value || 0));
    if (!i || qty <= 0) { UI.toast('أدخل كمية صحيحة', 'warn'); return; }
    const note = (document.getElementById('adj-note')?.value || '').trim();
    i.qty = Math.round(Math.max(0, type === 'in' ? i.qty + qty : i.qty - qty) * 100) / 100;
    st.stockLogs.unshift({ id: Store.uid('log'), invId, type, qty, note: note || (type === 'in' ? 'توريد' : 'صرف'), date: new Date().toISOString() });

    if (type === 'in' && document.getElementById('adj-expense')?.checked) {
      st.expenses.unshift({
        id: Store.uid('exp'), title: `شراء ${i.name} (${qty} ${i.unit})`,
        category: 'مشتريات', amount: Math.round(qty * i.costPerUnit * 100) / 100,
        date: Store.todayStr(), paymentMethod: 'cash', supplierId: i.supplierId || '', note
      });
    }
    Store.save('inv_adjusted');
    UI.closeModal();
    UI.toast('تم تحديث المخزون بنجاح');
    refresh();
  }

  function openSupplierForm(id = null) {
    const sp = id ? Store.get().suppliers.find((x) => x.id === id) : null;
    UI.openModal({
      title: sp ? 'تعديل مورد' : 'إضافة مورد جديد',
      body: `
        <div class="form-grid">
          <div class="form-group full"><label class="form-label">اسم الشركة / المورد</label><input id="sp-name" class="input" value="${esc(sp ? sp.name : '')}" /></div>
          <div class="form-group"><label class="form-label">الشخص المسؤول</label><input id="sp-contact" class="input" value="${esc(sp ? sp.contact || '' : '')}" /></div>
          <div class="form-group"><label class="form-label">رقم الهاتف</label><input id="sp-phone" class="input" value="${esc(sp ? sp.phone || '' : '')}" /></div>
          <div class="form-group"><label class="form-label">التصنيف / المجال</label><input id="sp-cat" class="input" value="${esc(sp ? sp.category || '' : 'مواد غذائية')}" /></div>
          <div class="form-group"><label class="form-label">الرصيد المستحق</label><input id="sp-bal" class="input" type="number" step="1" value="${sp ? sp.balance || 0 : 0}" /></div>
          <div class="form-group full"><label class="form-label">ملاحظات</label><textarea id="sp-notes" class="textarea">${esc(sp ? sp.notes || '' : '')}</textarea></div>
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="InventoryView.saveSupplier('${id || ''}')">حفظ</button>
      `
    });
  }

  function saveSupplier(id) {
    const name = (document.getElementById('sp-name')?.value || '').trim();
    if (!name) { UI.toast('أدخل اسم المورد', 'warn'); return; }
    const data = {
      name,
      contact: (document.getElementById('sp-contact')?.value || '').trim(),
      phone: (document.getElementById('sp-phone')?.value || '').trim(),
      category: (document.getElementById('sp-cat')?.value || '').trim(),
      balance: Number(document.getElementById('sp-bal')?.value || 0),
      notes: (document.getElementById('sp-notes')?.value || '').trim()
    };
    const st = Store.get();
    if (id) {
      const sp = st.suppliers.find((x) => x.id === id);
      if (sp) Object.assign(sp, data);
    } else {
      st.suppliers.push({ id: Store.uid('sup'), ...data });
    }
    Store.save('sup_saved');
    UI.closeModal();
    UI.toast('تم حفظ بيانات المورد');
    refresh();
  }

  function deleteSupplier(id) {
    UI.confirmAction('هل تريد حذف هذا المورد؟', () => {
      Store.get().suppliers = Store.get().suppliers.filter((x) => x.id !== id);
      Store.save('sup_deleted');
      UI.toast('تم حذف المورد');
      refresh();
    }, true);
  }

  function openExpenseForm() {
    const st = Store.get();
    UI.openModal({
      title: 'تسجيل مصروف جديد',
      body: `
        <div class="form-grid">
          <div class="form-group full"><label class="form-label">وصف المصروف</label><input id="exp-title" class="input" placeholder="مثال: فاتورة غاز أو رواتب" /></div>
          <div class="form-group">
            <label class="form-label">الفئة</label>
            <select id="exp-cat" class="select">
              <option>مشتريات</option><option>رواتب</option><option>إيجار</option>
              <option>كهرباء ومياه</option><option>صيانة</option><option>توصيل</option><option>تسويق</option><option>أخرى</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">المبلغ</label><input id="exp-amount" class="input" type="number" step="0.5" min="0" /></div>
          <div class="form-group"><label class="form-label">التاريخ</label><input id="exp-date" class="input" type="date" value="${Store.todayStr()}" /></div>
          <div class="form-group">
            <label class="form-label">طريقة الدفع</label>
            <select id="exp-method" class="select"><option value="cash">نقدي</option><option value="card">بطاقة / مدى</option><option value="transfer">تحويل بنكي</option></select>
          </div>
          <div class="form-group full">
            <label class="form-label">المورد (اختياري)</label>
            <select id="exp-sup" class="select">
              <option value="">— لا يوجد —</option>
              ${st.suppliers.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full"><label class="form-label">ملاحظة</label><input id="exp-note" class="input" /></div>
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="InventoryView.saveExpense()">حفظ المصروف</button>
      `
    });
  }

  function saveExpense() {
    const title = (document.getElementById('exp-title')?.value || '').trim();
    const amount = Number(document.getElementById('exp-amount')?.value || 0);
    if (!title || amount <= 0) { UI.toast('أدخل وصف المصروف ومبلغاً صحيحاً', 'warn'); return; }
    Store.get().expenses.unshift({
      id: Store.uid('exp'), title,
      category: document.getElementById('exp-cat')?.value || 'أخرى',
      amount,
      date: document.getElementById('exp-date')?.value || Store.todayStr(),
      paymentMethod: document.getElementById('exp-method')?.value || 'cash',
      supplierId: document.getElementById('exp-sup')?.value || '',
      note: (document.getElementById('exp-note')?.value || '').trim()
    });
    Store.save('exp_saved');
    UI.closeModal();
    UI.toast('تم تسجيل المصروف بنجاح');
    refresh();
  }

  function deleteExpense(id) {
    UI.confirmAction('هل تريد حذف سجل هذا المصروف؟', () => {
      Store.get().expenses = Store.get().expenses.filter((x) => x.id !== id);
      Store.save('exp_deleted');
      UI.toast('تم حذف المصروف');
      refresh();
    }, true);
  }

  window.InventoryView = {
    render, setTab, openInvForm, saveInv, deleteInv,
    openAdjustModal, saveAdjust, openSupplierForm, saveSupplier, deleteSupplier,
    openExpenseForm, saveExpense, deleteExpense
  };
})();
