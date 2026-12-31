/* Reports, Profit Analytics & Invoices View */
(function () {
  const esc = (s) => Store.escapeHtml(s);
  const local = { tab: 'analytics', range: '7d', fromDate: '', toDate: '', search: '' };

  function inRange(dateStr) {
    if (!dateStr || local.range === 'all') return true;
    const d = dateStr.slice(0, 10);
    if (local.range === 'custom') {
      if (local.fromDate && d < local.fromDate) return false;
      if (local.toDate && d > local.toDate) return false;
      return true;
    }
    const today = new Date();
    const diffDays = Math.floor((new Date(today.toISOString().slice(0, 10)) - new Date(d)) / 86400000);
    if (local.range === 'today') return diffDays === 0;
    if (local.range === '7d') return diffDays >= 0 && diffDays < 7;
    if (local.range === '30d') return diffDays >= 0 && diffDays < 30;
    return true;
  }

  function render(container) {
    const st = Store.get();
    const orders = st.orders.filter((o) => inRange(o.createdAt));
    const paid = orders.filter((o) => o.paymentStatus === 'paid');
    const expenses = st.expenses.filter((e) => inRange(e.date));

    const header = `
      <div class="toolbar">
        <div class="tabs">
          <button class="tab-btn ${local.tab === 'analytics' ? 'active' : ''}" onclick="ReportsView.setTab('analytics')">📈 التقارير والأرباح</button>
          <button class="tab-btn ${local.tab === 'invoices' ? 'active' : ''}" onclick="ReportsView.setTab('invoices')">🧾 سجل الفواتير (${orders.length})</button>
        </div>
        <div class="flex flex-wrap gap-8">
          <select class="select" style="width:auto" onchange="ReportsView.setRange(this.value)">
            <option value="today" ${local.range === 'today' ? 'selected' : ''}>اليوم</option>
            <option value="7d" ${local.range === '7d' ? 'selected' : ''}>آخر 7 أيام</option>
            <option value="30d" ${local.range === '30d' ? 'selected' : ''}>آخر 30 يوم</option>
            <option value="all" ${local.range === 'all' ? 'selected' : ''}>كل الفترات</option>
            <option value="custom" ${local.range === 'custom' ? 'selected' : ''}>تاريخ مخصّص (من/إلى)</option>
          </select>
          ${local.range === 'custom' ? `
            <input type="date" class="input" style="width:auto" value="${esc(local.fromDate)}" onchange="ReportsView.setDate('fromDate', this.value)" title="من تاريخ" />
            <input type="date" class="input" style="width:auto" value="${esc(local.toDate)}" onchange="ReportsView.setDate('toDate', this.value)" title="إلى تاريخ" />
          ` : ''}
          <button class="btn btn-secondary btn-sm" onclick="ReportsView.exportInvoicesCsv()">⬇ تصدير CSV</button>
        </div>
      </div>
    `;

    if (local.tab === 'invoices') {
      const q = local.search.trim().toLowerCase();
      const filtered = orders.filter((o) => !q || String(o.number).includes(q) || (o.customerName || '').toLowerCase().includes(q));
      const rows = filtered.map((o) => {
        const tbl = o.tableId ? st.tables.find((t) => t.id === o.tableId) : null;
        return `
          <tr>
            <td><strong>#${o.number}</strong>${o.editHistory && o.editHistory.length ? ` <span class="badge badge-amber" title="معدّلة ${o.editHistory.length} مرة">معدّلة</span>` : ''}</td>
            <td class="text-muted">${UI.fmtDateTime(o.createdAt)}</td>
            <td>${UI.orderTypeBadge(o.type)}${tbl ? ` <span style="font-size:11px">(${esc(tbl.name)})</span>` : ''}</td>
            <td>${esc(o.customerName || '-')}</td>
            <td class="text-muted" style="font-size:12px">${esc(o.createdBy || '-')}</td>
            <td>${UI.paymentMethodLabel(o.paymentMethod)}</td>
            <td><strong>${Store.fmtMoney(o.total)}</strong></td>
            <td>${o.paymentStatus === 'paid' ? '<span class="badge badge-green">مدفوع</span>' : o.paymentStatus === 'refunded' ? '<span class="badge badge-red">مسترجع</span>' : '<span class="badge badge-amber">غير مدفوع</span>'}</td>
            <td>
              <div class="flex gap-6">
                <button class="btn btn-secondary btn-sm" onclick="UI.showReceiptModal('${o.id}')">🖨️ فاتورة</button>
                ${Store.hasPermission('editInvoices') && o.paymentStatus !== 'refunded' ? `<button class="btn btn-warn btn-sm" onclick="UI.openEditInvoiceModal('${o.id}', () => ReportsView.refresh())">✏️ تعديل</button>` : ''}
                ${o.paymentStatus === 'unpaid' ? `<button class="btn btn-primary btn-sm" onclick="ReportsView.markPaid('${o.id}')">تحصيل</button>` : ''}
                ${o.paymentStatus === 'paid' ? `<button class="btn btn-outline-danger btn-sm" onclick="ReportsView.refund('${o.id}')">استرجاع</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');

      container.innerHTML = header + `
        <div class="card mb-16" style="padding:12px">
          <div class="search-box">
            <span class="search-icon">🔍</span>
            <input id="inv-search" class="input" placeholder="بحث برقم الفاتورة أو اسم العميل..." value="${esc(local.search)}" oninput="ReportsView.setSearch(this.value)" />
          </div>
        </div>
        <div class="card" style="padding:0">
          <div class="table-wrap" style="border:none">
            <table class="data-table">
              <thead><tr><th>رقم الفاتورة</th><th>التاريخ</th><th>النوع</th><th>العميل</th><th>المستخدم</th><th>الدفع</th><th>الإجمالي</th><th>الحالة</th><th>إجراءات</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="9" style="text-align:center">لا توجد فواتير</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    // Analytics Calculations
    const revenue = paid.reduce((s, o) => s + o.total, 0);
    const totalTax = paid.reduce((s, o) => s + (o.tax || 0), 0);
    const totalExp = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const netProfit = revenue - totalExp;
    const avgTicket = paid.length ? revenue / paid.length : 0;

    // Bar chart: last 7 days Sales vs Expenses
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      days.push({
        label: d.toLocaleDateString('ar-SA', { weekday: 'short' }),
        sales: Math.round(st.orders.filter((o) => o.paymentStatus === 'paid' && (o.createdAt || '').slice(0, 10) === iso).reduce((s, o) => s + o.total, 0)),
        exp: Math.round(st.expenses.filter((e) => e.date === iso).reduce((s, e) => s + Number(e.amount || 0), 0))
      });
    }
    const maxV = Math.max(100, ...days.flatMap((d) => [d.sales, d.exp]));
    const bw = 20, g = 24;
    const svgW = days.length * (bw * 2 + 6 + g) + g;
    const barChart = days.map((d, idx) => {
      const x0 = g + idx * (bw * 2 + 6 + g);
      const hs = Math.max(3, Math.round((d.sales / maxV) * 135));
      const he = Math.max(3, Math.round((d.exp / maxV) * 135));
      return `
        <g>
          <rect x="${x0}" y="${155 - hs}" width="${bw}" height="${hs}" rx="4" fill="#10b981"><title>المبيعات: ${d.sales}</title></rect>
          <rect x="${x0 + bw + 6}" y="${155 - he}" width="${bw}" height="${he}" rx="4" fill="#f59e0b"><title>المصروفات: ${d.exp}</title></rect>
          <text x="${x0 + bw + 3}" y="176" text-anchor="middle" font-size="11" fill="#64748b">${esc(d.label)}</text>
        </g>
      `;
    }).join('');

    // Donut chart: Sales by Order Type
    const typeDefs = [
      { key: 'dinein', label: 'صالة', color: '#10b981' },
      { key: 'takeaway', label: 'سفري', color: '#f59e0b' },
      { key: 'delivery', label: 'توصيل', color: '#0284c7' },
      { key: 'qr', label: 'طلب QR', color: '#7c3aed' }
    ];
    const typeStats = typeDefs.map((td) => ({
      ...td,
      val: paid.filter((o) => o.type === td.key).reduce((s, o) => s + o.total, 0)
    }));
    const donutTotal = typeStats.reduce((s, x) => s + x.val, 0) || 1;
    let offset = 0;
    const radius = 58, circ = 2 * Math.PI * radius;
    const donutArcs = typeStats.map((ts) => {
      const frac = ts.val / donutTotal;
      const len = frac * circ;
      const arc = `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="${ts.color}" stroke-width="22" stroke-dasharray="${len} ${circ}" stroke-dashoffset="${-offset}" transform="rotate(-90 80 80)"></circle>`;
      offset += len;
      return arc;
    }).join('');

    // Top selling items
    const itemMap = {};
    paid.forEach((o) => {
      o.items.forEach((it) => {
        if (!itemMap[it.name]) itemMap[it.name] = { name: it.name, qty: 0, rev: 0 };
        itemMap[it.name].qty += it.qty;
        itemMap[it.name].rev += it.unitPrice * it.qty;
      });
    });
    const topItems = Object.values(itemMap).sort((a, b) => b.rev - a.rev).slice(0, 8);
    const maxItemRev = Math.max(1, ...topItems.map((x) => x.rev));

    // Payment breakdown
    const payMethods = ['cash', 'card', 'transfer'].map((m) => ({
      label: UI.paymentMethodLabel(m),
      val: paid.filter((o) => o.paymentMethod === m).reduce((s, o) => s + o.total, 0)
    }));

    container.innerHTML = header + `
      <div class="grid-4">
        <div class="kpi-card"><div><div class="kpi-label">إجمالي المبيعات</div><div class="kpi-value text-primary">${Store.fmtMoney(revenue)}</div><div class="kpi-meta">${paid.length} فاتورة مدفوعة</div></div><div class="kpi-icon green">💰</div></div>
        <div class="kpi-card"><div><div class="kpi-label">إجمالي المصروفات</div><div class="kpi-value text-warn">${Store.fmtMoney(totalExp)}</div><div class="kpi-meta">${expenses.length} سند مصروف</div></div><div class="kpi-icon amber">💸</div></div>
        <div class="kpi-card"><div><div class="kpi-label">صافي الربح (المبيعات − المصروفات)</div><div class="kpi-value ${netProfit >= 0 ? 'text-primary' : 'text-danger'}">${Store.fmtMoney(netProfit)}</div><div class="kpi-meta">الضريبة المحصّلة: ${Store.fmtMoney(totalTax)}</div></div><div class="kpi-icon ${netProfit >= 0 ? 'green' : 'red'}">📊</div></div>
        <div class="kpi-card"><div><div class="kpi-label">متوسط قيمة الفاتورة</div><div class="kpi-value" style="color:var(--info)">${Store.fmtMoney(avgTicket)}</div><div class="kpi-meta">طلبات ملغاة/مسترجعة: ${orders.filter(o => o.paymentStatus === 'refunded').length}</div></div><div class="kpi-icon blue">🧾</div></div>
      </div>

      <div class="grid-2-1 mt-16">
        <div class="card">
          <div class="card-header">
            <div><div class="card-title">📊 المبيعات مقابل المصروفات (آخر 7 أيام)</div></div>
            <div class="flex gap-12" style="font-size:12px">
              <span><i class="legend-dot" style="background:#10b981"></i>المبيعات</span>
              <span><i class="legend-dot" style="background:#f59e0b"></i>المصروفات</span>
            </div>
          </div>
          <div class="chart-box">
            <svg viewBox="0 0 ${svgW} 190" class="svg-chart" style="max-height:220px">${barChart}</svg>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">🍕 توزيع المبيعات حسب النوع</div></div>
          <div class="chart-box" style="min-height:170px">
            <svg viewBox="0 0 160 160" width="160" height="160">
              ${paid.length ? donutArcs : '<circle cx="80" cy="80" r="58" fill="none" stroke="#e2e8f0" stroke-width="22"></circle>'}
              <text x="80" y="76" text-anchor="middle" font-size="11" fill="#64748b">الإجمالي</text>
              <text x="80" y="94" text-anchor="middle" font-size="14" font-weight="800" fill="currentColor">${Math.round(revenue)}</text>
            </svg>
          </div>
          <div class="legend-list">
            ${typeStats.map((ts) => `
              <div class="legend-row">
                <span><i class="legend-dot" style="background:${ts.color}"></i>${ts.label}</span>
                <strong>${Store.fmtMoney(ts.val)} (${Math.round((ts.val / donutTotal) * 100)}%)</strong>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="grid-2 mt-16">
        <div class="card">
          <div class="card-header"><div class="card-title">🏆 أكثر الأصناف مبيعاً</div></div>
          ${topItems.length ? topItems.map((it) => `
            <div style="margin-bottom:11px">
              <div class="flex justify-between" style="font-size:13px;margin-bottom:4px">
                <strong>${esc(it.name)}</strong>
                <span class="text-muted">${it.qty} طلب • <strong class="text-primary">${Store.fmtMoney(it.rev)}</strong></span>
              </div>
              <div class="progress"><div class="progress-green" style="width:${Math.round((it.rev / maxItemRev) * 100)}%"></div></div>
            </div>
          `).join('') : '<div class="empty-state">لا توجد بيانات مبيعات في هذه الفترة</div>'}
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">💳 توزيع طرق الدفع</div></div>
          ${payMethods.map((p) => {
            const pct = revenue > 0 ? Math.round((p.val / revenue) * 100) : 0;
            return `
              <div style="margin-bottom:14px">
                <div class="flex justify-between" style="font-size:13px;margin-bottom:5px">
                  <strong>${p.label}</strong>
                  <span>${Store.fmtMoney(p.val)} (${pct}%)</span>
                </div>
                <div class="progress"><div class="progress-green" style="width:${pct}%;background:var(--info)"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function refresh() { if (App.currentRoute === 'reports') render(document.getElementById('view-container')); }
  function setTab(t) { local.tab = t; refresh(); }
  function setRange(r) { local.range = r; refresh(); }
  function setDate(k, v) { local[k] = v; refresh(); }
  function setSearch(v) {
    local.search = v;
    const pos = document.getElementById('inv-search')?.selectionStart || v.length;
    refresh();
    const el = document.getElementById('inv-search');
    if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
  }

  function markPaid(orderId) {
    const ord = Store.settleOrder(orderId, 'cash');
    if (ord) { UI.toast(`تم تحصيل الفاتورة #${ord.number}`); refresh(); }
  }

  function refund(orderId) {
    UI.confirmAction('هل تريد استرجاع وإلغاء هذه الفاتورة؟', () => {
      Store.refundOrder(orderId);
      UI.toast('تم تسجيل استرجاع الفاتورة', 'warn');
      refresh();
    }, true);
  }

  function exportInvoicesCsv() {
    const st = Store.get();
    const orders = st.orders.filter((o) => inRange(o.createdAt));
    UI.exportCSV(
      `restaurant-invoices-${local.range}.csv`,
      ['رقم الفاتورة', 'التاريخ', 'النوع', 'العميل', 'المجموع الفرعي', 'الخصم', 'الضريبة', 'الإجمالي', 'طريقة الدفع', 'حالة الدفع'],
      orders.map((o) => [o.number, o.createdAt, UI.orderTypeLabel(o.type), o.customerName, o.subtotal, o.discount, o.tax, o.total, UI.paymentMethodLabel(o.paymentMethod), o.paymentStatus])
    );
  }

  window.ReportsView = { render, refresh, setTab, setRange, setDate, setSearch, markPaid, refund, exportInvoicesCsv };
})();
