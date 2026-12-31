/* Shifts (Morning / Evening) Handover & Z-Report View */
(function () {
  const esc = (s) => Store.escapeHtml(s);
  const local = {
    tab: 'current', // current | history
    fromDate: '',
    toDate: '',
    typeFilter: 'all'
  };

  function render(container) {
    const st = Store.get();
    const canManageShift = Store.hasPermission('shifts');
    const canViewHistory = Store.hasPermission('shiftsHistory');
    const canEditInv = Store.hasPermission('editInvoices');

    if (local.tab === 'history' && !canViewHistory) local.tab = 'current';
    if (!canManageShift && canViewHistory) local.tab = 'history';

    const tabsHtml = `
      <div class="toolbar">
        <div class="tabs">
          ${canManageShift ? `<button class="tab-btn ${local.tab === 'current' ? 'active' : ''}" onclick="ShiftsView.setTab('current')">🕐 الشفت الحالي</button>` : ''}
          ${canViewHistory ? `<button class="tab-btn ${local.tab === 'history' ? 'active' : ''}" onclick="ShiftsView.setTab('history')">📚 سجل الشفتات السابقة (${st.shifts.filter(s => s.status === 'closed').length})</button>` : ''}
        </div>
        ${local.tab === 'history' && canViewHistory ? `<button class="btn btn-secondary btn-sm" onclick="ShiftsView.exportShiftsCsv()">⬇ تصدير CSV</button>` : ''}
      </div>
    `;

    if (local.tab === 'history') {
      const closed = st.shifts.filter((sh) => {
        if (sh.status !== 'closed') return false;
        const d = (sh.openedAt || '').slice(0, 10);
        if (local.fromDate && d < local.fromDate) return false;
        if (local.toDate && d > local.toDate) return false;
        if (local.typeFilter !== 'all' && sh.type !== local.typeFilter) return false;
        return true;
      });

      const totalNet = closed.reduce((s, sh) => s + Number(sh.netSales || 0), 0);
      const totalVar = closed.reduce((s, sh) => s + Number(sh.variance || 0), 0);

      const rows = closed.map((sh) => {
        const varCls = sh.variance === 0 ? 'badge-green' : sh.variance < 0 ? 'badge-red' : 'badge-blue';
        const varLabel = sh.variance === 0 ? 'مطابق' : sh.variance < 0 ? `عجز ${Store.fmtMoney(Math.abs(sh.variance))}` : `زيادة +${Store.fmtMoney(sh.variance)}`;
        return `
          <tr>
            <td><strong>#${sh.number}</strong></td>
            <td><span class="badge ${sh.type === 'morning' ? 'badge-amber' : 'badge-purple'}">${UI.shiftTypeLabel(sh.type)}</span></td>
            <td>${esc(sh.openedByName)}</td>
            <td class="text-muted">${UI.fmtDateTime(sh.openedAt)}</td>
            <td class="text-muted">${UI.fmtDateTime(sh.closedAt)}</td>
            <td>${sh.ordersCount}</td>
            <td><strong class="text-primary">${Store.fmtMoney(sh.netSales)}</strong></td>
            <td>${Store.fmtMoney(sh.expectedCash)} / ${Store.fmtMoney(sh.actualCash)}</td>
            <td><span class="badge ${varCls}">${varLabel}</span></td>
            <td><button class="btn btn-secondary btn-sm" onclick="UI.showShiftReportModal('${sh.id}')">🖨️ تقرير Z</button></td>
          </tr>
        `;
      }).join('');

      container.innerHTML = tabsHtml + `
        <div class="card mb-16" style="padding:14px">
          <div class="flex flex-wrap items-center gap-12">
            <div class="flex items-center gap-6"><label class="form-label">من:</label><input type="date" class="input" style="width:auto" value="${esc(local.fromDate)}" onchange="ShiftsView.setFilter('fromDate', this.value)" /></div>
            <div class="flex items-center gap-6"><label class="form-label">إلى:</label><input type="date" class="input" style="width:auto" value="${esc(local.toDate)}" onchange="ShiftsView.setFilter('toDate', this.value)" /></div>
            <select class="select" style="width:auto" onchange="ShiftsView.setFilter('typeFilter', this.value)">
              <option value="all" ${local.typeFilter === 'all' ? 'selected' : ''}>كل الشفتات</option>
              <option value="morning" ${local.typeFilter === 'morning' ? 'selected' : ''}>صباحي فقط</option>
              <option value="evening" ${local.typeFilter === 'evening' ? 'selected' : ''}>مسائي فقط</option>
            </select>
            <button class="btn btn-ghost btn-sm" onclick="ShiftsView.clearFilters()">مسح الفلتر</button>
            <div style="margin-inline-start:auto;font-size:13px">
              إجمالي الصافي: <strong class="text-primary">${Store.fmtMoney(totalNet)}</strong> •
              صافي الفرق: <strong class="${totalVar < 0 ? 'text-danger' : 'text-primary'}">${Store.fmtMoney(totalVar)}</strong>
            </div>
          </div>
        </div>
        <div class="card" style="padding:0">
          <div class="table-wrap" style="border:none">
            <table class="data-table">
              <thead><tr><th>رقم</th><th>النوع</th><th>الكاشير</th><th>الفتح</th><th>الإغلاق</th><th>الطلبات</th><th>صافي المبيعات</th><th>متوقع / فعلي</th><th>الفرق</th><th>تقرير</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="10" style="text-align:center">لا توجد شفتات مسجلة في هذه الفترة</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    // Current Shift Tab
    const active = Store.getActiveShift();
    if (!active) {
      const hour = new Date().getHours();
      const suggested = hour >= 16 || hour < 4 ? 'evening' : 'morning';
      container.innerHTML = tabsHtml + `
        <div class="card" style="max-width:520px;margin:24px auto;text-align:center;padding:28px">
          <div style="font-size:48px;margin-bottom:10px">🕐</div>
          <h3 style="font-size:19px;font-weight:800;margin-bottom:6px">لا يوجد شفت مفتوح حالياً</h3>
          <p class="text-muted mb-16" style="font-size:13px">ابدأ الشفت (صباحي أو مسائي) وحدّد عهدة الدرج ليتم احتساب جميع المبيعات والعجز/الزيادة بدقة حتى التسليم.</p>

          <div class="form-grid" style="text-align:start">
            <div class="form-group full">
              <label class="form-label">نوع الشفت (الوردية)</label>
              <div class="size-grid">
                <label class="size-option">
                  <input type="radio" name="open-shift-type" value="morning" ${suggested === 'morning' ? 'checked' : ''} />
                  <span class="size-name">☀️ شفت صباحي</span>
                </label>
                <label class="size-option">
                  <input type="radio" name="open-shift-type" value="evening" ${suggested === 'evening' ? 'checked' : ''} />
                  <span class="size-name">🌙 شفت مسائي</span>
                </label>
              </div>
            </div>
            <div class="form-group full">
              <label class="form-label">عهدة بداية الدرج (فكة / كاش افتتاحي) — ${esc(st.settings.currency)}</label>
              <input id="open-shift-cash" class="input" type="number" min="0" step="10" value="500" />
            </div>
            <div class="form-group full">
              <label class="form-label">ملاحظة (اختياري)</label>
              <input id="open-shift-note" class="input" placeholder="مثال: بداية اليوم، استلام من المدير..." />
            </div>
          </div>

          <button class="btn btn-primary btn-lg btn-block mt-16" onclick="ShiftsView.startShift()">🚀 بدء الشفت الآن</button>
        </div>
      `;
      return;
    }

    const sum = Store.calcShiftSummary(active);
    const shiftOrdersRows = sum.shiftOrders.map((o) => `
      <tr>
        <td><strong>#${o.number}</strong>${o.editHistory && o.editHistory.length ? ` <span class="badge badge-amber" title="تم تعديلها ${o.editHistory.length} مرة">معدّلة</span>` : ''}</td>
        <td>${UI.orderTypeBadge(o.type)}</td>
        <td>${UI.paymentMethodLabel(o.paymentMethod)}</td>
        <td><strong>${Store.fmtMoney(o.total)}</strong></td>
        <td>${o.paymentStatus === 'paid' ? '<span class="badge badge-green">مدفوع</span>' : o.paymentStatus === 'refunded' ? '<span class="badge badge-red">مسترجع</span>' : '<span class="badge badge-amber">معلّق</span>'}</td>
        <td class="text-muted">${UI.fmtTime(o.createdAt)}</td>
        <td>
          <div class="flex gap-6">
            <button class="btn btn-secondary btn-sm" onclick="UI.showReceiptModal('${o.id}')">فاتورة</button>
            ${canEditInv ? `<button class="btn btn-warn btn-sm" onclick="UI.openEditInvoiceModal('${o.id}', () => ShiftsView.refresh())">تعديل</button>` : ''}
          </div>
        </td>
      </tr>
    `).join('');

    const drawerExpList = (active.drawerExpensesList || []).map((e) => `
      <div class="flex justify-between items-center" style="padding:7px 0;border-bottom:1px solid var(--border);font-size:13px">
        <div><strong>${esc(e.title)}</strong> <span class="text-muted" style="font-size:11px">(${UI.fmtTime(e.at)})</span></div>
        <strong class="text-danger">-${Store.fmtMoney(e.amount)}</strong>
      </div>
    `).join('');

    container.innerHTML = tabsHtml + `
      <div class="card mb-16" style="background:linear-gradient(135deg,var(--primary-soft),var(--surface));border-color:var(--primary)">
        <div class="flex flex-wrap items-center justify-between gap-12">
          <div>
            <div class="flex items-center gap-8">
              <span class="badge ${active.type === 'morning' ? 'badge-amber' : 'badge-purple'}">${UI.shiftTypeLabel(active.type)}</span>
              <h3 style="font-size:18px;font-weight:800">الشفت المفتوح #${active.number}</h3>
            </div>
            <div class="text-muted" style="font-size:12.5px;margin-top:4px">
              الكاشير: <strong>${esc(active.openedByName)}</strong> • فتح في: ${UI.fmtDateTime(active.openedAt)} • عهدة الدرج: <strong>${Store.fmtMoney(active.openingCash)}</strong>
            </div>
          </div>
          <div class="flex flex-wrap gap-8">
            <button class="btn btn-secondary" onclick="ShiftsView.openDrawerExpenseModal()">💸 صرف من الدرج</button>
            <button class="btn btn-danger" onclick="ShiftsView.openCloseModal()">🧾 إنهاء وتسليم الشفت</button>
          </div>
        </div>
        ${sum.unpaidCount > 0 ? `<div class="mt-12" style="font-size:12.5px;color:var(--warn);font-weight:700">⚠️ يوجد ${sum.unpaidCount} طلب غير مدفوع داخل هذا الشفت — يُفضّل تحصيله أو إغلاقه قبل التسليم.</div>` : ''}
      </div>

      <div class="grid-4 mb-16">
        <div class="kpi-card"><div><div class="kpi-label">صافي مبيعات الشفت</div><div class="kpi-value text-primary">${Store.fmtMoney(sum.netSales)}</div><div class="kpi-meta">${sum.ordersCount} فاتورة مدفوعة</div></div><div class="kpi-icon green">💰</div></div>
        <div class="kpi-card"><div><div class="kpi-label">المتوقع بالدرج (كاش)</div><div class="kpi-value" style="color:var(--info)">${Store.fmtMoney(sum.expectedCash)}</div><div class="kpi-meta">عهدة ${Store.fmtMoney(active.openingCash)} + كاش ${Store.fmtMoney(sum.cashSales)} − صرف ${Store.fmtMoney(sum.drawerExpenses)}</div></div><div class="kpi-icon blue">💵</div></div>
        <div class="kpi-card"><div><div class="kpi-label">بطاقة / تحويل</div><div class="kpi-value">${Store.fmtMoney(sum.cardSales + sum.transferSales)}</div><div class="kpi-meta">بطاقة: ${Store.fmtMoney(sum.cardSales)} • تحويل: ${Store.fmtMoney(sum.transferSales)}</div></div><div class="kpi-icon purple">💳</div></div>
        <div class="kpi-card"><div><div class="kpi-label">مصروفات الدرج / الخصومات</div><div class="kpi-value text-danger">${Store.fmtMoney(sum.drawerExpenses)}</div><div class="kpi-meta">خصومات: ${Store.fmtMoney(sum.totalDiscounts)} • مسترجع: ${Store.fmtMoney(sum.totalRefunds)}</div></div><div class="kpi-icon red">💸</div></div>
      </div>

      <div class="grid-2-1">
        <div class="card" style="padding:0">
          <div class="card-header" style="padding:14px 18px 0"><div class="card-title">🧾 فواتير هذا الشفت (${sum.shiftOrders.length})</div></div>
          <div class="table-wrap" style="border:none">
            <table class="data-table">
              <thead><tr><th>رقم</th><th>النوع</th><th>الدفع</th><th>الإجمالي</th><th>الحالة</th><th>الوقت</th><th>إجراء</th></tr></thead>
              <tbody>${shiftOrdersRows || '<tr><td colspan="7" style="text-align:center">لم يتم تسجيل طلبات في هذا الشفت بعد</td></tr>'}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">💸 مسحوبات ومصروفات الدرج</div>
            <button class="btn btn-secondary btn-sm" onclick="ShiftsView.openDrawerExpenseModal()">+ إضافة</button>
          </div>
          ${drawerExpList || '<div class="empty-state" style="padding:20px"><div class="empty-icon">✨</div><div>لا توجد مسحوبات من الدرج</div></div>'}
        </div>
      </div>
    `;
  }

  function refresh() { if (App.currentRoute === 'shifts') render(document.getElementById('view-container')); }
  function setTab(t) { local.tab = t; refresh(); }
  function setFilter(k, v) { local[k] = v; refresh(); }
  function clearFilters() { local.fromDate = ''; local.toDate = ''; local.typeFilter = 'all'; refresh(); }

  function startShift() {
    const type = document.querySelector('input[name="open-shift-type"]:checked')?.value || 'morning';
    const openingCash = Number(document.getElementById('open-shift-cash')?.value || 0);
    const note = document.getElementById('open-shift-note')?.value || '';
    const res = Store.openShift(type, openingCash, note);
    if (!res.ok) { UI.toast(res.error, 'danger'); return; }
    UI.toast(`تم بدء ${UI.shiftTypeLabel(type)} #${res.shift.number} بنجاح`);
    refresh();
  }

  function openDrawerExpenseModal() {
    UI.openModal({
      title: '💸 تسجيل مصروف سريع من الدرج',
      size: 'narrow',
      body: `
        <div class="form-group mb-12"><label class="form-label">البيان</label><input id="de-title" class="input" placeholder="مثال: شراء ثلج / علب / مواصلات" /></div>
        <div class="form-group"><label class="form-label">المبلغ</label><input id="de-amount" class="input" type="number" min="1" step="0.5" /></div>
        <p class="text-muted mt-12" style="font-size:11.5px">يُخصم تلقائياً من النقدي المتوقع في الدرج ويُسجّل أيضاً في المصروفات العامة.</p>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-warn" onclick="ShiftsView.saveDrawerExpense()">تسجيل الصرف</button>
      `
    });
  }

  function saveDrawerExpense() {
    const active = Store.getActiveShift();
    const title = (document.getElementById('de-title')?.value || '').trim();
    const amount = Number(document.getElementById('de-amount')?.value || 0);
    if (!active || !title || amount <= 0) { UI.toast('أدخل البيان ومبلغاً صحيحاً', 'warn'); return; }
    Store.addShiftDrawerExpense(active.id, title, amount);
    UI.closeModal();
    UI.toast('تم خصم المصروف من درج الشفت');
    refresh();
  }

  function openCloseModal() {
    const active = Store.getActiveShift();
    if (!active) return;
    const sum = Store.calcShiftSummary(active);
    window.__expectedShiftCash = sum.expectedCash;
    UI.openModal({
      title: `🧾 إنهاء وتسليم ${UI.shiftTypeLabel(active.type)} #${active.number}`,
      size: 'narrow',
      body: `
        <div class="card mb-12" style="background:var(--surface-2);font-size:13px">
          <div class="flex justify-between mb-12"><span>صافي مبيعات الشفت:</span><strong class="text-primary">${Store.fmtMoney(sum.netSales)}</strong></div>
          <div class="flex justify-between"><span>عهدة بداية الدرج:</span><span>${Store.fmtMoney(active.openingCash)}</span></div>
          <div class="flex justify-between"><span>مبيعات الكاش:</span><span>+${Store.fmtMoney(sum.cashSales)}</span></div>
          <div class="flex justify-between"><span>مصروفات الدرج:</span><span class="text-danger">-${Store.fmtMoney(sum.drawerExpenses)}</span></div>
          <div class="flex justify-between font-bold mt-12" style="border-top:1px dashed var(--border);padding-top:6px;font-size:15px">
            <span>المتوقع في الدرج:</span><span>${Store.fmtMoney(sum.expectedCash)}</span>
          </div>
        </div>
        <div class="form-group mb-12">
          <label class="form-label">النقدي الفعلي بعد جرد الدرج</label>
          <input id="close-actual-cash" class="input" type="number" min="0" step="0.5" value="${sum.expectedCash}" oninput="ShiftsView.updateCloseVariance()" />
        </div>
        <div class="card mb-12" id="close-variance-box" style="text-align:center;font-weight:800;font-size:15px;background:var(--primary-soft);color:var(--primary)">
          ✅ الدرج مطابق تماماً (0)
        </div>
        <div class="form-group">
          <label class="form-label">ملاحظة التسليم</label>
          <input id="close-note" class="input" placeholder="مثال: تم التسليم للوردية المسائية" />
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-danger" onclick="ShiftsView.confirmCloseShift()">✅ تأكيد إنهاء الشفت وطباعة Z-Report</button>
      `
    });
  }

  function updateCloseVariance() {
    const actual = Number(document.getElementById('close-actual-cash')?.value || 0);
    const diff = Math.round((actual - (window.__expectedShiftCash || 0)) * 100) / 100;
    const box = document.getElementById('close-variance-box');
    if (!box) return;
    if (diff === 0) {
      box.style.background = 'var(--primary-soft)'; box.style.color = 'var(--primary)';
      box.textContent = '✅ الدرج مطابق تماماً (0)';
    } else if (diff < 0) {
      box.style.background = 'var(--danger-soft)'; box.style.color = 'var(--danger)';
      box.textContent = `⚠️ عجز في الدرج: ${Store.fmtMoney(Math.abs(diff))}`;
    } else {
      box.style.background = 'var(--info-soft)'; box.style.color = 'var(--info)';
      box.textContent = `ℹ️ زيادة في الدرج: +${Store.fmtMoney(diff)}`;
    }
  }

  function confirmCloseShift() {
    const active = Store.getActiveShift();
    if (!active) return;
    const actual = Number(document.getElementById('close-actual-cash')?.value || 0);
    const note = document.getElementById('close-note')?.value || '';
    const closed = Store.closeShift(active.id, actual, note);
    UI.closeModal();
    UI.toast(`تم إنهاء ${UI.shiftTypeLabel(closed.type)} #${closed.number}`);
    refresh();
    UI.showShiftReportModal(closed.id);
  }

  function exportShiftsCsv() {
    const closed = Store.get().shifts.filter((s) => s.status === 'closed');
    UI.exportCSV(
      `pizzaya-shifts-${Store.todayStr()}.csv`,
      ['رقم الشفت', 'النوع', 'الكاشير', 'وقت الفتح', 'وقت الإغلاق', 'الطلبات', 'عهدة البداية', 'كاش', 'بطاقة', 'تحويل', 'صافي المبيعات', 'مصروفات الدرج', 'المتوقع', 'الفعلي', 'الفرق', 'ملاحظة'],
      closed.map((s) => [s.number, UI.shiftTypeLabel(s.type), s.openedByName, s.openedAt, s.closedAt, s.ordersCount, s.openingCash, s.cashSales, s.cardSales, s.transferSales, s.netSales, s.drawerExpenses, s.expectedCash, s.actualCash, s.variance, s.note])
    );
  }

  window.ShiftsView = {
    render, refresh, setTab, setFilter, clearFilters,
    startShift, openDrawerExpenseModal, saveDrawerExpense,
    openCloseModal, updateCloseVariance, confirmCloseShift, exportShiftsCsv
  };
})();
