/** Cadastro de refeições, opções alternativas, itens e alimentos. */
(function () {
  const MC = window.MC;
  const { util: U, ui, nutrition: N } = MC;
  const view = { tab: 'meals', opt: {} };

  const findMeal = (d, id) => d.meals.find((m) => m.id === id);
  const findOpt = (d, el) => { const m = findMeal(d, el.dataset.meal); return [m, m.options.find((o) => o.id === el.dataset.opt)]; };
  const ref = (m, o) => `data-meal="${U.esc(m.id)}" data-opt="${U.esc(o.id)}"`;

  function mealForm(meal) {
    ui.form({
      title: meal ? 'Editar refeição' : 'Nova refeição',
      fields: [
        { name: 'name', label: 'Nome', value: meal?.name, required: true, wide: true },
        { name: 'time', label: 'Horário', type: 'time', value: meal?.time || '12:00', required: true },
      ],
      onSubmit: (v) => MC.store.update((d) => {
        if (meal) Object.assign(findMeal(d, meal.id), v, { demo: false });
        else {
          const id = U.uid('m'), oid = U.uid('o');
          d.meals.push({ id, ...v, options: [{ id: oid, name: 'Opção 1', items: [] }], defaultOptionId: oid });
        }
      }),
    });
  }

  function optionForm(el, option) {
    ui.form({
      title: option ? 'Renomear opção' : 'Nova opção alternativa',
      fields: [
        { name: 'name', label: 'Nome da opção', value: option?.name, required: true, wide: true },
        ...(option ? [] : [{ name: 'copy', label: 'Copiar os alimentos da opção atual', type: 'checkbox', value: true, wide: true }]),
      ],
      onSubmit: (v) => MC.store.update((d) => {
        const [m, o] = findOpt(d, el);
        if (option) o.name = v.name;
        else {
          const id = U.uid('o');
          m.options.push({ id, name: v.name, items: v.copy ? o.items.map((i) => ({ ...i, id: U.uid('it') })) : [] });
          view.opt[m.id] = id;
        }
        m.demo = false;
      }),
    });
  }

  function itemForm(el, item) {
    const foods = [...MC.store.data.foods].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    if (!foods.length) return ui.toast('Cadastre um alimento primeiro (aba Meus alimentos).');
    let lastFood = null;
    ui.form({
      title: item ? 'Editar porção' : 'Adicionar alimento',
      fields: [
        { name: 'foodId', label: 'Alimento', type: 'select', wide: true, value: item?.foodId, options: foods.map((f) => [f.id, MC.foods.optionName(f)]) },
        { name: 'qty', label: 'Quantidade', type: 'number', value: item?.qty ?? 100, required: true },
        { name: 'unit', label: 'Medida', type: 'select', value: item?.unit || 'g', options: [['g', 'g']] },
        { name: 'preview', type: 'html', wide: true, html: '<div class="info" id="preview"></div>' },
      ],
      onChange(form) {
        const food = foods.find((f) => f.id === form.elements.foodId.value);
        const sel = form.elements.unit;
        if (food.id !== lastFood) {
          const wanted = lastFood === null ? item?.unit || 'g' : sel.value;
          sel.innerHTML = N.units(food).map((u) => `<option value="${U.esc(u)}">${U.esc(N.unitLabel(food, u))}${u === 'g' ? '' : ` (${U.fmt(food.measures[u].g, 1)} g${food.measures[u].est ? ', estimado' : ''})`}</option>`).join('');
          sel.value = N.units(food).includes(wanted) ? wanted : 'g';
          lastFood = food.id;
        }
        const r = N.calcItem({ foodId: food.id, qty: U.num(form.elements.qty.value), unit: sel.value }, foods);
        form.querySelector('#preview').textContent = r.invalid ? 'Informe a quantidade.' : `${U.fmt(r.grams, 1)} g → ${ui.macros(r)}`;
      },
      onSubmit(v) {
        if (!(v.qty > 0)) throw new Error('A quantidade precisa ser maior que zero.');
        MC.store.update((d) => {
          const [m, o] = findOpt(d, el);
          const next = { id: item?.id || U.uid('it'), foodId: v.foodId, qty: v.qty, unit: v.unit };
          if (item) o.items[o.items.findIndex((i) => i.id === item.id)] = next; else o.items.push(next);
          m.demo = false;
        });
      },
    });
  }

  function mealCard(meal) {
    const data = MC.store.data;
    const opt = meal.options.find((o) => o.id === view.opt[meal.id]) || meal.options.find((o) => o.id === meal.defaultOptionId) || meal.options[0];
    const { rows, total } = N.calcItems(opt.items, data.foods);
    const r = ref(meal, opt);
    return `<section class="card"><header><h2>${U.esc(meal.time)} · ${U.esc(meal.name)}${ui.demo(meal.demo)}</h2>
        <div class="row"><button class="sm" data-action="meal-edit" ${r}>Editar</button><button class="sm danger" data-action="meal-del" ${r}>Excluir</button></div></header>
      <div class="row">${meal.options.map((o) => `<button class="sm" aria-pressed="${o.id === opt.id}" data-action="opt-show" ${ref(meal, o)}>${U.esc(o.name)}${o.id === meal.defaultOptionId ? ' ★' : ''}</button>`).join('')}
        <button class="sm" data-action="opt-add" ${r}>+ opção</button></div>
      <ul class="list">${rows.map((x, i) => `<li><div><div>${U.esc(x.name)} — <strong>${ui.qty(x)}</strong>${x.unit !== 'g' && !x.invalid ? ` <span class="muted small">(${U.fmt(x.grams)} g)</span>` : ''}${ui.demo(x.demo)}</div>
          <div class="small muted num">${x.invalid ? 'Item inválido: edite ou exclua.' : ui.macros(x)}${ui.est(x.estimated)}</div></div>
          <div class="row"><button class="sm" data-action="item-edit" data-item="${U.esc(opt.items[i].id)}" ${r}>Editar</button><button class="sm danger" data-action="item-del" data-item="${U.esc(opt.items[i].id)}" ${r} aria-label="Excluir ${U.esc(x.name)}">✕</button></div></li>`).join('') || '<li class="empty">Opção sem alimentos.</li>'}</ul>
      <p class="num"><strong>Total:</strong> ${ui.macros(total)}${ui.est(total.estimated)}</p>
      <div class="row"><button class="primary sm" data-action="item-add" ${r}>+ alimento</button>
        ${opt.id !== meal.defaultOptionId ? `<button class="sm" data-action="opt-default" ${r}>Tornar padrão ★</button>` : ''}
        <button class="sm" data-action="opt-rename" ${r}>Renomear opção</button>
        ${meal.options.length > 1 ? `<button class="sm danger" data-action="opt-del" ${r}>Excluir opção</button>` : ''}</div></section>`;
  }

  MC.views.diet = {
    title: 'Dieta',
    render() {
      const meals = view.tab === 'meals';
      return `<div class="head"><h1>Dieta</h1><button class="primary" data-action="${meals ? 'meal-add' : 'food-add'}">${meals ? '+ refeição' : '+ Adicionar alimento'}</button></div>
        <div class="row" style="margin-bottom:12px"><button aria-pressed="${meals}" data-action="tab" data-tab="meals">Refeições</button>
          <button aria-pressed="${!meals}" data-action="tab" data-tab="foods">Meus alimentos</button></div>
        ${meals
          ? `<div class="grid two">${[...MC.store.data.meals].sort((a, b) => a.time.localeCompare(b.time)).map(mealCard).join('') || '<div class="card span-all empty">Nenhuma refeição ainda. Toque em “+ refeição”.</div>'}</div>`
          : MC.foods.render()}`;
    },
    inputs: { search: (el) => MC.foods.inputs.search(el) },
    actions: {
      tab: (el) => { view.tab = el.dataset.tab; MC.app.render(); },
      'meal-add': () => mealForm(),
      'meal-edit': (el) => mealForm(findMeal(MC.store.data, el.dataset.meal)),
      'meal-del': (el) => ui.confirm('Excluir esta refeição e todas as opções? O histórico já registrado é mantido.', () => MC.store.update((d) => { d.meals = d.meals.filter((m) => m.id !== el.dataset.meal); })),
      'opt-show': (el) => { view.opt[el.dataset.meal] = el.dataset.opt; MC.app.render(); },
      'opt-add': (el) => optionForm(el),
      'opt-rename': (el) => optionForm(el, findOpt(MC.store.data, el)[1]),
      'opt-default': (el) => ui.run(() => MC.store.update((d) => { const [m, o] = findOpt(d, el); m.defaultOptionId = o.id; m.demo = false; }), 'Opção padrão atualizada'),
      'opt-del': (el) => ui.confirm('Excluir esta opção?', () => MC.store.update((d) => {
        const [m, o] = findOpt(d, el);
        m.options = m.options.filter((x) => x.id !== o.id);
        if (m.defaultOptionId === o.id) m.defaultOptionId = m.options[0].id;
        m.demo = false;
      })),
      'item-add': (el) => itemForm(el),
      'item-edit': (el) => itemForm(el, findOpt(MC.store.data, el)[1].items.find((i) => i.id === el.dataset.item)),
      'item-del': (el) => ui.confirm('Remover este alimento da opção?', () => MC.store.update((d) => {
        const [m, o] = findOpt(d, el);
        o.items = o.items.filter((i) => i.id !== el.dataset.item);
        m.demo = false;
      })),
      ...MC.foods.actions,
    },
  };
})();
