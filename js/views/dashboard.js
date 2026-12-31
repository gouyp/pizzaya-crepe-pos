/* Dashboard View */
(function () {
  const esc = (s) => Store.escapeHtml(s);

  function render(container) {
    const st = Store.get();
    const today = Store.todayStr();

    const paidOrders = st.orders.filter((o) => o.paymentStatus === 'paid');
    const todayPaid = paidOrders.filter((o) => (o.createdAt || '').slice(0, 10) === today);
    const todaySales = todayPaid.reduce((s, o) => s + o.total, 0);
    const activeOrders = st.orders.filter((o) => ['new', 'preparing', 'ready'].includes(o.kitchenStatus));
    const occupiedTables = st.tables.filter((t) => t.status === 'occupied').length;
    const lowStock = st.inventory.filter((i) => i.qty <= i.minQty);
    const todayExpenses = st.expenses.filter((e) => e.date === today).reduce((s, e) => s + Number(e.amount), 0);

    // Build 7-day sales array
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('ar-SA', { weekday: 'short' });
      const total = paidOrders
        .filter((o) => (o.createdAt || '').slice(0, 10) === iso)
        .reduce((s, o) => s + o.total, 0);
      days.push({ iso, label, total: Math.round(total) });
    }
    const maxVal = Math.max(100, ...days.map((d) => d.total));

    const barW = 46;
    const gap = 22;
    const svgW = days.length * (barW + gap) + gap;
    const svgH = 190;
    const barsSvg = days.map((d, idx) => {
      const h = Math.max(6, Math.round((d.total / maxVal) * 130));
      const x = gap + idx * (barW + gap);
      const y = 152 - h;
      const fill = d.iso === today ? '#10b981' : '#94a3b8';
      return `
        <g>
          <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="8" fill="${fill}" opacity="${d.iso === today ? 1 : 0.45}"></rect>
          <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">${d.total || 0}</text>
          <text x="${x + barW / 2}" y="172" text-anchor="middle" font-size="11" fill="#64748b">${esc(d.label)}</text>
        </g>
      `;
    }).join('');

    const recentOrders = st.orders.slice(0, 6).map((o) => {
      const tbl = o.tableId ? st.tables.find((t) => t.id === o.tableId) : null;
      const statusCls = {
        new: 'badge-blue', preparing: 'badge-amber', ready: 'badge-green', served: 'badge-gray', cancelled: 'badge-red'
      }[o.kitchenStatus] || 'badge-gray';
      return `
        <tr>
          <td><strong>#${o.number}</strong></td>
          <td>${UI.orderTypeBadge(o.type)}${tbl ? ` <span class="text-muted" style="font-size:11px">(${esc(tbl.name)})</span>` : ''}</td>
          <td><span class="badge ${statusCls}">${UI.kitchenStatusLabel(o.kitchenStatus)}</span></td>
          <td><strong>${Store.fmtMoney(o.total)}</strong></td>
          <td>${o.paymentStatus === 'paid' ? '<span class="badge badge-green">مدفوع</span>' : o.paymentStatus === 'refunded' ? '<span class="badge badge-red">مسترجع</span>' : '<span class="badge badge-amber">معلّق</span>'}</td>
          <td><button class="btn btn-secondary btn-sm" onclick="UI.showReceiptModal('${o.id}')">فاتورة</button></td>
        </tr>
      `;
    }).join('');

    const lowStockHtml = lowStock.length
      ? lowStock.map((i) => {
          const pct = Math.min(100, Math.round((i.qty / Math.max(1, i.minQty)) * 100));
          return `
            <div class="flex items-center justify-between gap-12" style="padding:10px 0;border-bottom:1px solid var(--border)">
              <div>
                <div class="font-bold" style="font-size:13px">${esc(i.name)}</div>
                <div class="text-muted" style="font-size:11px">المتوفر: ${i.qty} ${esc(i.unit)} • الحد الأدنى: ${i.minQty}</div>
              </div>
              <div style="width:90px;text-align:end">
                <span class="badge badge-red mb-12" style="margin-bottom:4px">نقص</span>
                <div class="progress"><div class="progress-red" style="width:${pct}%"></div></div>
              </div>
            </div>
          `;
        }).join('')
      : `<div class="empty-state" style="padding:20px"><div class="empty-icon">✅</div><div>جميع أصناف المخزون فوق الحد الأدنى</div></div>`;

    container.innerHTML = `
      <div class="grid-4">
        <div class="kpi-card">
          <div>
            <div class="kpi-label">مبيعات اليوم</div>
            <div class="kpi-value">${Store.fmtMoney(todaySales)}</div>
            <div class="kpi-meta">${todayPaid.length} فاتورة مدفوعة اليوم</div>
          </div>
          <div class="kpi-icon green">💰</div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">الطلبات النشطة بالمطبخ</div>
            <div class="kpi-value">${activeOrders.length}</div>
            <div class="kpi-meta">${st.orders.filter(o => o.kitchenStatus === 'new').length} جديد • ${st.orders.filter(o => o.kitchenStatus === 'preparing').length} قيد التحضير</div>
          </div>
          <div class="kpi-icon amber">👨‍🍳</div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">الطاولات المشغولة</div>
            <div class="kpi-value">${occupiedTables} / ${st.tables.length}</div>
            <div class="kpi-meta">${st.tables.filter(t => t.status === 'available').length} طاولة متاحة الآن</div>
          </div>
          <div class="kpi-icon blue">🪑</div>
        </div>
        <div class="kpi-card">
          <div>
            <div class="kpi-label">تنبيهات نقص المخزون</div>
            <div class="kpi-value ${lowStock.length ? 'text-danger' : ''}">${lowStock.length}</div>
            <div class="kpi-meta">مصروفات اليوم: ${Store.fmtMoney(todayExpenses)}</div>
          </div>
          <div class="kpi-icon red">📦</div>
        </div>
      </div>

      <div class="card mt-16">
        <div class="card-header">
          <div class="card-title">⚡ اختصارات سريعة</div>
        </div>
        <div class="flex flex-wrap gap-8">
          <button class="btn btn-primary" onclick="App.navigate('pos')">🧾 فتح نقطة البيع</button>
          <button class="btn btn-secondary" onclick="App.navigate('kds')">👨‍🍳 شاشة المطبخ (${activeOrders.length})</button>
          <button class="btn btn-secondary" onclick="App.navigate('tables')">🪑 خريطة الطاولات</button>
          <button class="btn btn-secondary" onclick="App.navigate('menu')">🍔 إضافة صنف جديد</button>
          <button class="btn btn-secondary" onclick="App.navigate('qr')">📱 طباعة باركود QR</button>
          <button class="btn btn-secondary" onclick="App.openCustomerQr()">↗ تجربة طلب العميل</button>
        </div>
      </div>

      <div class="grid-2-1 mt-16">
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">📊 مبيعات آخر 7 أيام</div>
              <div class="card-sub">العمود الأخضر يمثل مبيعات اليوم</div>
            </div>
            <button class="btn btn-secondary btn-sm" onclick="App.navigate('reports')">التقارير الكاملة ←</button>
          </div>
          <div class="chart-box">
            <svg viewBox="0 0 ${svgW} ${svgH}" class="svg-chart" style="max-height:220px">${barsSvg}</svg>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">⚠️ نواقص المخزون</div>
            <button class="btn btn-secondary btn-sm" onclick="App.navigate('inventory')">المخزون</button>
          </div>
          <div>${lowStockHtml}</div>
        </div>
      </div>

      <div class="card mt-16">
        <div class="card-header">
          <div class="card-title">🧾 أحدث الطلبات</div>
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('reports')">عرض كل الفواتير</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>رقم الطلب</th><th>النوع</th><th>حالة المطبخ</th><th>الإجمالي</th><th>الدفع</th><th>إجراء</th></tr>
            </thead>
            <tbody>${recentOrders || '<tr><td colspan="6" style="text-align:center">لا توجد طلبات بعد</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  window.DashboardView = { render };
})();
