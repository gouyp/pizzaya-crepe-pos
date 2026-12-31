/* Menu & Categories Management View */
(function () {
  const esc = (s) => Store.escapeHtml(s);
  const local = { tab: 'items', categoryId: 'all', search: '' };

  function render(container) {
    const st = Store.get();
    const canManage = Store.hasPermission('menuManage');
    const canAdd = Store.hasPermission('menuAdd') || canManage;
    const cats = [...st.categories].sort((a, b) => (a.sort || 0) - (b.sort || 0));

    if (local.tab === 'categories' && canManage) {
      const rows = cats.map((c) => {
        const count = st.menuItems.filter((m) => m.categoryId === c.id).length;
        return `
          <tr>
            <td style="font-size:22px;width:54px">${esc(c.icon || '🍽️')}</td>
            <td><strong>${esc(c.name)}</strong><div class="text-muted" style="font-size:11px">${esc(c.nameEn || '')}</div></td>
            <td>${c.sort || 0}</td>
            <td><span class="badge badge-blue">${count} صنف</span></td>
            <td>
              <div class="flex gap-6">
                <button class="btn btn-secondary btn-sm" onclick="MenuView.openCategoryForm('${c.id}')">تعديل</button>
                <button class="btn btn-outline-danger btn-sm" onclick="MenuView.deleteCategory('${c.id}')">حذف</button>
              </div>
            </td>
          </tr>
        `;
      }).join('');

      container.innerHTML = `
        <div class="toolbar">
          <div class="tabs">
            <button class="tab-btn" onclick="MenuView.setTab('items')">الأصناف (${st.menuItems.length})</button>
            <button class="tab-btn active" onclick="MenuView.setTab('categories')">التصنيفات (${cats.length})</button>
          </div>
          <button class="btn btn-primary" onclick="MenuView.openCategoryForm()">+ إضافة تصنيف</button>
        </div>
        <div class="card" style="padding:0">
          <div class="table-wrap" style="border:none">
            <table class="data-table">
              <thead><tr><th>الأيقونة</th><th>الاسم</th><th>الترتيب</th><th>عدد الأصناف</th><th>إجراءات</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="5" style="text-align:center">لا توجد تصنيفات</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      `;
      return;
    }

    const q = local.search.trim().toLowerCase();
    const filtered = st.menuItems.filter((m) => {
      const catOk = local.categoryId === 'all' || m.categoryId === local.categoryId;
      const qOk = !q || m.name.toLowerCase().includes(q) || (m.nameEn || '').toLowerCase().includes(q);
      return catOk && qOk;
    });

    const rows = filtered.map((m) => {
      const cat = st.categories.find((c) => c.id === m.categoryId);
      const profit = m.price - (m.cost || 0);
      const margin = m.price > 0 ? Math.round((profit / m.price) * 100) : 0;
      const hasSizes = Array.isArray(m.sizes) && m.sizes.length > 0;
      const priceText = hasSizes
        ? `${Store.fmtMoney(Math.min(...m.sizes.map(s => s.price)))} - ${Store.fmtMoney(Math.max(...m.sizes.map(s => s.price)))}`
        : Store.fmtMoney(m.price);
      return `
        <tr>
          <td>
            <div class="flex items-center gap-8">
              <span style="font-size:24px;width:36px;height:36px;background:var(--surface-2);border-radius:8px;display:grid;place-items:center">${esc(m.emoji || '🍽️')}</span>
              <div>
                <div class="font-bold">${esc(m.name)}</div>
                <div class="text-muted" style="font-size:11px">${esc(m.nameEn || '')}${hasSizes ? ` • ${m.sizes.length} أحجام/أشكال` : ''}</div>
              </div>
            </div>
          </td>
          <td>${cat ? `<span class="badge badge-gray">${esc(cat.icon)} ${esc(cat.name)}</span>` : '-'}</td>
          <td><strong>${priceText}</strong></td>
          ${canManage ? `<td class="text-muted">${Store.fmtMoney(m.cost || 0)}</td>
          <td><span class="badge ${margin >= 50 ? 'badge-green' : 'badge-amber'}">${margin}%</span></td>` : ''}
          <td>${m.prepTime || 10} د</td>
          <td>
            <button class="badge ${m.available ? 'badge-green' : 'badge-red'}" style="border:none;cursor:pointer" ${canManage ? `onclick="MenuView.toggleAvailable('${m.id}')"` : 'disabled'}>
              ${m.available ? '● متوفر' : '○ موقوف'}
            </button>
          </td>
          ${canManage ? `<td>
            <div class="flex gap-6">
              <button class="btn btn-secondary btn-sm" onclick="MenuView.openItemForm('${m.id}')">تعديل</button>
              <button class="btn btn-outline-danger btn-sm" onclick="MenuView.deleteItem('${m.id}')">حذف</button>
            </div>
          </td>` : ''}
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <div class="toolbar">
        <div class="tabs">
          <button class="tab-btn active" onclick="MenuView.setTab('items')">الأصناف (${st.menuItems.length})</button>
          ${canManage ? `<button class="tab-btn" onclick="MenuView.setTab('categories')">التصنيفات (${cats.length})</button>` : ''}
        </div>
        ${canAdd ? `<button class="btn btn-primary" onclick="MenuView.openItemForm()">+ إضافة صنف جديد</button>` : ''}
      </div>

      <div class="card mb-16" style="padding:14px">
        <div class="flex flex-wrap items-center gap-12">
          <div class="search-box">
            <span class="search-icon">🔍</span>
            <input id="menu-search" class="input" placeholder="بحث في أصناف المنيو..." value="${esc(local.search)}" oninput="MenuView.setSearch(this.value)" />
          </div>
          <div class="pill-list">
            <button class="pill-btn ${local.categoryId === 'all' ? 'active' : ''}" onclick="MenuView.setCategory('all')">الكل</button>
            ${cats.map((c) => `<button class="pill-btn ${local.categoryId === c.id ? 'active' : ''}" onclick="MenuView.setCategory('${c.id}')">${esc(c.icon)} ${esc(c.name)}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="card" style="padding:0">
        <div class="table-wrap" style="border:none">
          <table class="data-table">
            <thead>
              <tr><th>الصنف</th><th>التصنيف</th><th>سعر البيع</th>${canManage ? '<th>التكلفة</th><th>الربح</th>' : ''}<th>التحضير</th><th>الحالة</th>${canManage ? '<th>إجراءات</th>' : ''}</tr>
            </thead>
            <tbody>${rows || `<tr><td colspan="${canManage ? 8 : 5}" style="text-align:center">لا توجد أصناف مطابقة</td></tr>`}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function refresh() { if (App.currentRoute === 'menu') render(document.getElementById('view-container')); }
  function setTab(t) { local.tab = t; refresh(); }
  function setCategory(c) { local.categoryId = c; refresh(); }
  function setSearch(v) {
    local.search = v;
    const pos = document.getElementById('menu-search')?.selectionStart || v.length;
    refresh();
    const el = document.getElementById('menu-search');
    if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
  }

  function toggleAvailable(id) {
    if (!Store.hasPermission('menuManage')) {
      UI.toast('ليس لديك صلاحية لتعديل حالة الصنف', 'danger'); return;
    }
    const m = Store.get().menuItems.find((x) => x.id === id);
    if (!m) return;
    m.available = !m.available;
    Store.save('menu_updated');
    UI.toast(m.available ? `تم تفعيل "${m.name}"` : `تم إيقاف "${m.name}"`, 'info');
    refresh();
  }

  function openItemForm(id = null) {
    const canManage = Store.hasPermission('menuManage');
    const canAdd = Store.hasPermission('menuAdd') || canManage;
    if (id && !canManage) { UI.toast('ليس لديك صلاحية لتعديل الأصناف الموجودة', 'danger'); return; }
    if (!id && !canAdd) { UI.toast('ليس لديك صلاحية لإضافة أصناف جديدة', 'danger'); return; }
    const st = Store.get();
    const m = id ? st.menuItems.find((x) => x.id === id) : null;
    const modsText = m && m.modifiers ? m.modifiers.map((x) => `${x.name}:${x.price}`).join('\n') : '';
    const sizesText = m && m.sizes ? m.sizes.map((x) => `${x.name}:${x.price}`).join('\n') : '';
    UI.openModal({
      title: m ? `تعديل صنف: ${m.name}` : 'إضافة صنف جديد',
      body: `
        <div class="form-grid">
          <div class="form-group"><label class="form-label">اسم الصنف (عربي)</label><input id="mi-name" class="input" value="${esc(m ? m.name : '')}" /></div>
          <div class="form-group"><label class="form-label">الاسم (إنجليزي اختياري)</label><input id="mi-name-en" class="input" value="${esc(m ? m.nameEn || '' : '')}" /></div>
          <div class="form-group">
            <label class="form-label">التصنيف</label>
            <select id="mi-cat" class="select">
              ${st.categories.map((c) => `<option value="${c.id}" ${m && m.categoryId === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">أيقونة / إيموجي</label><input id="mi-emoji" class="input" value="${esc(m ? m.emoji || '🍽️' : '🍽️')}" /></div>
          <div class="form-group"><label class="form-label">سعر البيع</label><input id="mi-price" class="input" type="number" step="0.5" min="0" value="${m ? m.price : 25}" /></div>
          ${canManage ? `<div class="form-group"><label class="form-label">التكلفة التقديرية</label><input id="mi-cost" class="input" type="number" step="0.5" min="0" value="${m ? m.cost || 0 : 10}" /></div>` : `<input id="mi-cost" type="hidden" value="0" />`}
          <div class="form-group"><label class="form-label">وقت التحضير (دقيقة)</label><input id="mi-prep" class="input" type="number" min="1" value="${m ? m.prepTime || 10 : 10}" /></div>
          <div class="form-group">
            <label class="form-label">الحالة</label>
            <select id="mi-avail" class="select">
              <option value="1" ${!m || m.available ? 'selected' : ''}>متوفر للبيع</option>
              <option value="0" ${m && !m.available ? 'selected' : ''}>غير متوفر حالياً</option>
            </select>
          </div>
          <div class="form-group full"><label class="form-label">الوصف</label><textarea id="mi-desc" class="textarea" style="min-height:56px">${esc(m ? m.description || '' : '')}</textarea></div>
          <div class="form-group full">
            <label class="form-label">الأحجام والأشكال (اختياري — كل حجم بسطر: الاسم:السعر)</label>
            <textarea id="mi-sizes" class="textarea" placeholder="صغير (S):90&#10;وسط (M):125&#10;كبير (L):160">${esc(sizesText)}</textarea>
          </div>
          <div class="form-group full">
            <label class="form-label">الإضافات الاختيارية (كل إضافة بسطر بصيغة: الاسم:السعر)</label>
            <textarea id="mi-mods" class="textarea" placeholder="إكسترا موتزاريلا:25&#10;أطراف محشية جبن:35">${esc(modsText)}</textarea>
          </div>
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="MenuView.saveItem('${id || ''}')">حفظ الصنف</button>
      `
    });
  }

  function saveItem(id) {
    const name = (document.getElementById('mi-name')?.value || '').trim();
    if (!name) { UI.toast('يرجى إدخال اسم الصنف', 'warn'); return; }
    const modsRaw = (document.getElementById('mi-mods')?.value || '').trim();
    const modifiers = modsRaw
      ? modsRaw.split('\n').map((line) => {
          const [n, p] = line.split(':');
          return { name: (n || '').trim(), price: Math.max(0, Number((p || '0').trim()) || 0) };
        }).filter((x) => x.name)
      : [];
    const sizesRaw = (document.getElementById('mi-sizes')?.value || '').trim();
    const sizes = sizesRaw
      ? sizesRaw.split('\n').map((line) => {
          const [n, p] = line.split(':');
          return { name: (n || '').trim(), price: Math.max(0, Number((p || '0').trim()) || 0) };
        }).filter((x) => x.name)
      : [];

    const basePriceInput = Math.max(0, Number(document.getElementById('mi-price')?.value || 0));
    const data = {
      name,
      nameEn: (document.getElementById('mi-name-en')?.value || '').trim(),
      categoryId: document.getElementById('mi-cat')?.value,
      emoji: (document.getElementById('mi-emoji')?.value || '🍽️').trim(),
      price: sizes.length ? Math.min(...sizes.map(s => s.price)) : basePriceInput,
      cost: Math.max(0, Number(document.getElementById('mi-cost')?.value || 0)),
      prepTime: Math.max(1, Number(document.getElementById('mi-prep')?.value || 10)),
      available: document.getElementById('mi-avail')?.value === '1',
      description: (document.getElementById('mi-desc')?.value || '').trim(),
      sizes,
      modifiers
    };

    const st = Store.get();
    if (id) {
      const m = st.menuItems.find((x) => x.id === id);
      if (m) Object.assign(m, data);
    } else {
      st.menuItems.push({ id: Store.uid('m'), ...data, recipe: [] });
    }
    Store.save('menu_saved');
    UI.closeModal();
    UI.toast('تم حفظ الصنف بنجاح');
    if (App.currentRoute === 'pos') PosView.render(document.getElementById('view-container'));
    else refresh();
  }

  function deleteItem(id) {
    if (!Store.hasPermission('menuManage')) {
      UI.toast('ليس لديك صلاحية لحذف الأصناف', 'danger'); return;
    }
    const m = Store.get().menuItems.find((x) => x.id === id);
    if (!m) return;
    UI.confirmAction(`هل تريد حذف الصنف "${m.name}" نهائياً؟`, () => {
      Store.get().menuItems = Store.get().menuItems.filter((x) => x.id !== id);
      Store.save('menu_deleted');
      UI.toast('تم حذف الصنف');
      refresh();
    }, true);
  }

  function openCategoryForm(id = null) {
    const c = id ? Store.get().categories.find((x) => x.id === id) : null;
    UI.openModal({
      title: c ? 'تعديل تصنيف' : 'إضافة تصنيف جديد',
      size: 'narrow',
      body: `
        <div class="form-grid">
          <div class="form-group full"><label class="form-label">اسم التصنيف (عربي)</label><input id="cat-name" class="input" value="${esc(c ? c.name : '')}" /></div>
          <div class="form-group full"><label class="form-label">الاسم (إنجليزي)</label><input id="cat-name-en" class="input" value="${esc(c ? c.nameEn || '' : '')}" /></div>
          <div class="form-group"><label class="form-label">الأيقونة</label><input id="cat-icon" class="input" value="${esc(c ? c.icon || '🍽️' : '🍽️')}" /></div>
          <div class="form-group"><label class="form-label">الترتيب</label><input id="cat-sort" class="input" type="number" value="${c ? c.sort || 1 : Store.get().categories.length + 1}" /></div>
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="UI.closeModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="MenuView.saveCategory('${id || ''}')">حفظ</button>
      `
    });
  }

  function saveCategory(id) {
    const name = (document.getElementById('cat-name')?.value || '').trim();
    if (!name) { UI.toast('أدخل اسم التصنيف', 'warn'); return; }
    const data = {
      name,
      nameEn: (document.getElementById('cat-name-en')?.value || '').trim(),
      icon: (document.getElementById('cat-icon')?.value || '🍽️').trim(),
      sort: Number(document.getElementById('cat-sort')?.value || 1)
    };
    const st = Store.get();
    if (id) {
      const c = st.categories.find((x) => x.id === id);
      if (c) Object.assign(c, data);
    } else {
      st.categories.push({ id: Store.uid('cat'), ...data });
    }
    Store.save('cat_saved');
    UI.closeModal();
    UI.toast('تم حفظ التصنيف');
    refresh();
  }

  function deleteCategory(id) {
    const st = Store.get();
    const used = st.menuItems.some((m) => m.categoryId === id);
    if (used) { UI.toast('لا يمكن حذف تصنيف يحتوي على أصناف', 'danger'); return; }
    UI.confirmAction('هل تريد حذف هذا التصنيف؟', () => {
      st.categories = st.categories.filter((x) => x.id !== id);
      Store.save('cat_deleted');
      UI.toast('تم حذف التصنيف');
      refresh();
    }, true);
  }

  window.MenuView = {
    render, setTab, setCategory, setSearch, toggleAvailable,
    openItemForm, saveItem, deleteItem, openCategoryForm, saveCategory, deleteCategory
  };
})();
