/** Busca de alimentos (os seus + biblioteca) e formulário de porção. */
(function () {
  const MC = window.MC;
  const { util: U, ui, nutrition: N } = MC;
  const PAGE = 40;

  const prep = (name) => (name.match(/\b(cru[as]?|cozid[oa]s?|grelhad[oa]s?|assad[oa]s?|frit[oa]s?|refogad[oa]s?)(?![\wÀ-ú])/i) || [])[0];
  const categoryName = (cat) => (cat === 'meus' ? 'Meus alimentos' : MC.library.CATEGORIES.find(([k]) => k === cat)?.[1] || '');
  const measuresText = (f) => Object.entries(f.measures).map(([u, m]) => `1 ${U.esc(N.unitLabel(f, u))} = ${U.fmt(m.g, 1)} g${m.est ? ' ≈' : ''}`).join(' · ') || 'Só em gramas';

  /** Linhas de resultado; usadas na janela de busca e na aba Biblioteca. */
  function results(query, cat, limit, label) {
    const list = MC.library.search(MC.store.data, query, cat);
    const rows = list.slice(0, limit).map(({ food: f, mine, cat: c }) => `<li><div><div>${U.esc(f.name)}${prep(f.name) ? ` <span class="tag ok">${prep(f.name).toLowerCase()}</span>` : ''}${mine ? ' <span class="tag mine">já no app</span>' : ''}${ui.demo(f.demo)}</div>
        <div class="small num">100 g: ${U.fmt(f.kcal)} kcal · P ${U.fmt(f.p, 1)} · C ${U.fmt(f.c, 1)} · G ${U.fmt(f.f, 1)}</div>
        <div class="small muted">${measuresText(f)}<br>${categoryName(c) ? `${categoryName(c)} · ` : ''}${f.source ? U.esc(f.source) : 'Fonte não informada'}</div></div>
      <button type="button" class="sm primary" data-action="lib-pick" data-pick="${U.esc(f.id)}" aria-label="${label} ${U.esc(f.name)}">${label}</button></li>`).join('');
    return `<li class="small muted">${list.length} alimento(s)</li>${rows || '<li class="empty">Nada encontrado. Tente outra palavra ou cadastre em “Meus alimentos”.</li>'}
      ${list.length > limit ? '<li><button type="button" class="sm" data-action="lib-more" data-more>Mostrar mais</button></li>' : ''}`;
  }

  const categorySelect = (value, attrs) => `<select ${attrs} aria-label="Categoria">${[['', 'Todas as categorias'], ['meus', 'Meus alimentos'], ...MC.library.CATEGORIES]
    .map(([k, l]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${l}</option>`).join('')}</select>`;

  const find = (id) => MC.store.data.foods.find((f) => f.id === id) || MC.library.get(id);

  /** Janela de busca. onPick recebe o alimento escolhido (ainda não copiado para os dados). */
  function open(onPick, title = 'Escolher alimento') {
    const d = document.getElementById('modal');
    let limit = PAGE;
    d.innerHTML = `<div class="picker"><header class="row"><h2>${U.esc(title)}</h2><button type="button" class="sm" data-close>Fechar</button></header>
      <input type="search" id="pick-q" placeholder="Buscar (ex.: peito de frango)" aria-label="Buscar alimento">${categorySelect('', 'id="pick-cat"')}<ul class="list" id="pick-list"></ul></div>`;
    const q = d.querySelector('#pick-q'), cat = d.querySelector('#pick-cat'), list = d.querySelector('#pick-list');
    const draw = () => { list.innerHTML = results(q.value, cat.value, limit, 'Escolher'); };
    const done = () => { d.onclick = null; d.close(); };
    q.oninput = cat.onchange = () => { limit = PAGE; draw(); };
    d.onclick = (e) => {
      if (e.target.closest('[data-close]')) return done();
      if (e.target.closest('[data-more]')) { limit += PAGE; return draw(); }
      const b = e.target.closest('[data-pick]');
      if (b) { const food = find(b.dataset.pick); done(); onPick(food); }
    };
    d.addEventListener('close', () => { d.onclick = null; }, { once: true });
    draw();
    d.showModal();
    q.focus();
  }

  /** Quantidade e medida de um alimento já escolhido. onSave recebe {foodId, qty, unit}. */
  function portion({ food, item, title, extra = [], submit, onSave }) {
    const units = N.units(food);
    const unit = item && units.includes(item.unit) ? item.unit : units[1] || 'g';
    ui.form({
      title,
      submit,
      fields: [
        { name: 'food', type: 'html', wide: true, html: `<div class="row"><strong>${U.esc(food.name)}</strong><button type="button" class="sm" id="change-food">Trocar alimento</button></div>
          <div class="small muted">${food.source ? U.esc(food.source) : 'Fonte não informada'}</div>` },
        ...extra,
        { name: 'qty', label: 'Quantidade', type: 'number', value: item?.qty ?? (unit === 'g' ? 100 : 1), required: true },
        { name: 'unit', label: 'Medida', type: 'select', value: unit, options: units.map((u) => [u, u === 'g' ? 'gramas (g)' : `${N.unitLabel(food, u)} (${U.fmt(food.measures[u].g, 1)} g${food.measures[u].est ? ', aprox.' : ''})`]) },
        { name: 'preview', type: 'html', wide: true, html: '<div class="info" id="preview"></div>' },
      ],
      onChange(form, changed) {
        // Ao alternar entre gramas e medida caseira, parte de um valor plausível.
        if (changed === 'unit') form.elements.qty.value = form.elements.unit.value === 'g' ? '100' : '1';
        const r = N.calcItem({ foodId: food.id, qty: U.num(form.elements.qty.value), unit: form.elements.unit.value }, [food]);
        form.querySelector('#preview').textContent = r.invalid ? 'Informe a quantidade.' : `${U.fmt(r.grams, 1)} g → ${ui.macros(r)}`;
      },
      onSubmit(v) {
        if (!(v.qty > 0)) throw new Error('A quantidade precisa ser maior que zero.');
        onSave({ foodId: food.id, qty: v.qty, unit: v.unit }, v);
      },
    });
    document.getElementById('change-food').onclick = () => {
      document.getElementById('modal').close();
      open((next) => portion({ food: next, item: null, title, extra, submit, onSave }));
    };
  }

  MC.picker = { open, portion, results, categorySelect, find, PAGE };
})();
