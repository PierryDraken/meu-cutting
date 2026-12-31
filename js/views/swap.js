/** Substituições de refeição completa ou de um único alimento. */
(function () {
  const MC = window.MC;
  const { util: U, ui, nutrition: N } = MC;
  const v = { mode: 'item', mealId: null, source: '', itemId: '', foodId: '', unit: 'g', match: 'kcal', qty: '' };

  const dayMeals = () => [...MC.store.mealsFor(MC.state.date)].sort((a, b) => a.time.localeCompare(b.time));
  const currentMeal = () => dayMeals().find((m) => m.id === v.mealId) || dayMeals()[0];
  const select = (key, label, options) => `<label class="field">${label}<select data-change="set" data-key="${key}">${options
    .map(([val, l]) => `<option value="${U.esc(val)}" ${val === v[key] ? 'selected' : ''}>${U.esc(l)}</option>`).join('')}</select></label>`;

  /** ui.qty vem escapado; select() escapa de novo, então aqui usamos texto puro. */
  const unitText = (row) => { const t = document.createElement('textarea'); t.innerHTML = ui.qty(row); return t.value; };

  /** Opção escolhida no modo refeição completa: "mealId|optionId". */
  function sources(meal, now) {
    const out = [];
    [meal, ...dayMeals().filter((m) => m.id !== meal.id)].forEach((m) => m.options.forEach((o) => {
      if (m.id === meal.id && o.id === now.option.id && !now.changed) return;
      out.push([`${m.id}|${o.id}`, `${m.id === meal.id ? '' : m.name + ': '}${o.name}`, m, o]);
    }));
    return out;
  }

  /** Calcula o item substituto conforme o critério escolhido. */
  function replacement(now) {
    const data = MC.store.data;
    const idx = now.items.findIndex((i) => i.id === v.itemId);
    const food = data.foods.find((f) => f.id === v.foodId);
    if (idx < 0 || !food) return null;
    const orig = now.rows[idx];
    let qty;
    if (v.match === 'manual') qty = U.num(v.qty);
    else qty = N.equivalentQty(orig[v.match], food, v.unit, v.match);
    if (!(qty > 0)) return { idx, orig, error: v.match === 'manual' ? 'Informe a quantidade.' : 'Não dá para igualar: um dos dois alimentos tem zero desse nutriente. Escolha outro critério.' };
    const item = { id: v.itemId, foodId: food.id, qty, unit: v.unit };
    const items = now.items.map((i, n) => (n === idx ? item : i)); // os demais itens ficam intactos
    return { idx, orig, item, items, row: N.calcItem(item, data.foods), total: N.calcItems(items, data.foods).total };
  }

  function mealPanel(meal, now) {
    const list = sources(meal, now);
    if (!list.length) return '<div class="card empty">Não há outra opção. Crie uma alternativa em Dieta.</div>';
    if (!list.some((s) => s[0] === v.source)) v.source = list[0][0];
    const [, , , opt] = list.find((s) => s[0] === v.source);
    const next = N.calcItems(opt.items, MC.store.data.foods);
    return `<section class="card stack">${select('source', 'Trocar por', list.map((s) => [s[0], s[1]]))}
      <ul class="list small">${next.rows.map((r) => `<li><div>${U.esc(r.name)} — ${ui.qty(r)}${ui.est(r.estimated)}</div></li>`).join('') || '<li class="empty">Opção vazia</li>'}</ul>
      ${ui.compare(now.total, next.total)}
      <div class="row"><button class="primary" data-action="meal-day">Usar só neste dia</button><button data-action="meal-plan">Tornar padrão no plano</button></div></section>`;
  }

  function itemPanel(meal, now) {
    const data = MC.store.data;
    if (!now.items.length || !data.foods.length) return '<div class="card empty">Não há alimentos para trocar.</div>';
    if (!now.items.some((i) => i.id === v.itemId)) v.itemId = now.items[0].id;
    const origItem = now.items.find((i) => i.id === v.itemId);
    const foods = data.foods.filter((f) => f.id !== origItem.foodId).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    if (!foods.length) return '<div class="card stack"><div class="empty">Escolha o alimento que vai entrar.</div><button data-action="swap-lib">Buscar na biblioteca</button></div>';
    if (!foods.some((f) => f.id === v.foodId)) v.foodId = foods[0].id;
    const food = foods.find((f) => f.id === v.foodId);
    if (!N.units(food).includes(v.unit)) v.unit = 'g';
    const r = replacement(now);
    return `<section class="card stack">
      <div class="form-grid">
        ${select('itemId', 'Alimento que sai', now.items.map((i, n) => [i.id, `${now.rows[n].name} (${unitText(now.rows[n])})`]))}
        ${select('foodId', 'Alimento que entra', foods.map((f) => [f.id, MC.foods.optionName(f)]))}
        ${select('match', 'Quantidade calculada para', [['kcal', 'Mesmas calorias'], ['p', 'Mesma proteína'], ['c', 'Mesmo carboidrato'], ['f', 'Mesma gordura'], ['manual', 'Informar manualmente']])}
        ${select('unit', 'Medida', N.units(food).map((u) => [u, N.unitLabel(food, u)]))}
        ${v.match === 'manual' ? `<label class="field">Quantidade<input inputmode="decimal" data-change="set" data-key="qty" value="${U.esc(v.qty)}"></label>` : ''}
      </div>
      <div><button class="sm" data-action="swap-lib">Buscar outro na biblioteca</button></div>
      ${r.error ? `<div class="error">${r.error}</div>` : `
        <div class="info">Entra <strong>${ui.qty(r.row)}</strong> de ${U.esc(r.row.name)}${v.unit !== 'g' ? ` (${U.fmt(r.row.grams)} g)` : ''}${ui.est(r.row.estimated)}. Os outros alimentos não mudam.</div>
        <h3>Só o alimento</h3>${ui.compare(r.orig, r.row, 'Sai', 'Entra')}
        <h3>Refeição inteira</h3>${ui.compare(now.total, r.total)}
        <div class="row"><button class="primary" data-action="item-day">Trocar só neste dia</button><button data-action="item-plan">Trocar no plano</button></div>`}
    </section>`;
  }

  /** Grava (ou limpa) a troca válida apenas para a data. */
  function setDay(mealId, patch) {
    MC.store.update((d) => {
      const day = MC.store.ensureDay(d, MC.state.date);
      day.meals[mealId] = { optionId: null, items: null, consumed: null, ...patch };
    });
  }

  MC.views.swap = {
    title: 'Trocas',
    open(mealId) { v.mealId = mealId; v.itemId = ''; v.source = ''; },
    render() {
      const meal = currentMeal();
      const head = `<div class="head"><h1>Substituições</h1>${ui.dateBar()}</div>`;
      if (!meal) return `${head}<div class="card empty">Não há refeições neste dia da semana. Monte a dieta em Dieta.</div>`;
      v.mealId = meal.id;
      const now = MC.store.mealOn(MC.state.date, meal);
      return `${head}<div class="stack">
        <section class="card stack">${select('mealId', 'Refeição', dayMeals().map((m) => [m.id, `${m.time} · ${m.name}`]))}
          <div><strong>${U.esc(now.optionName)}</strong>${now.changed ? ' <span class="tag ok">trocada neste dia</span>' : ''}
            <div class="small muted">${now.rows.map((r) => `${U.esc(r.name)} (${ui.qty(r)})`).join(', ')}</div>
            <div class="small num">${ui.macros(now.total)}</div></div>
          ${now.changed && !now.consumed ? '<div><button class="sm" data-action="reset">Voltar ao plano neste dia</button></div>' : ''}
          <div class="row"><button aria-pressed="${v.mode === 'item'}" data-action="mode" data-mode="item">Um alimento</button>
            <button aria-pressed="${v.mode === 'meal'}" data-action="mode" data-mode="meal">Refeição completa</button></div></section>
        ${now.consumed ? '<div class="notice">Esta refeição já foi marcada como consumida nesta data. Toque em “Desfazer” no Resumo para poder trocá-la.</div>'
          : v.mode === 'meal' ? mealPanel(meal, now) : itemPanel(meal, now)}</div>`;
    },
    changes: {
      set(el) {
        const k = el.dataset.key;
        v[k] = el.value;
        if (k === 'mealId') { v.itemId = ''; v.source = ''; }
        MC.app.render();
      },
    },
    actions: {
      mode: (el) => { v.mode = el.dataset.mode; MC.app.render(); },
      'swap-lib': () => MC.picker.open((food) => ui.run(() => {
        MC.store.update((d) => { MC.library.ensure(d, food.id); });
        v.foodId = food.id;
        v.unit = 'g';
      }), 'Alimento que entra'),
      reset: () => ui.run(() => setDay(v.mealId, {}), 'Plano restaurado neste dia'),
      'meal-day': () => ui.run(() => {
        const meal = currentMeal();
        const [, label, src, opt] = sources(meal, MC.store.mealOn(MC.state.date, meal)).find((s) => s[0] === v.source);
        // Opção de outra refeição: guarda uma cópia dos itens neste dia.
        setDay(meal.id, src.id === meal.id ? { optionId: opt.id } : { optionId: null, items: U.clone(opt.items), label });
      }, 'Refeição trocada neste dia'),
      'meal-plan': () => ui.run(() => {
        const meal = currentMeal();
        const [, label, src, opt] = sources(meal, MC.store.mealOn(MC.state.date, meal)).find((s) => s[0] === v.source);
        MC.store.update((d) => {
          const m = d.week[U.weekday(MC.state.date)].find((x) => x.id === meal.id);
          let id = opt.id;
          if (src.id !== meal.id) {
            id = U.uid('o');
            m.options.push({ id, name: label, items: opt.items.map((i) => ({ ...i, id: U.uid('it') })) });
          }
          m.defaultOptionId = id;
          m.demo = false;
          const day = d.days[MC.state.date];
          if (day?.meals[m.id]) delete day.meals[m.id];
        });
        v.source = '';
      }, 'Plano deste dia da semana atualizado'),
      'item-day': () => ui.run(() => {
        const meal = currentMeal();
        const now = MC.store.mealOn(MC.state.date, meal);
        const r = replacement(now);
        setDay(meal.id, { optionId: now.option.id, items: U.clone(r.items) });
      }, 'Alimento trocado neste dia'),
      'item-plan': () => ui.run(() => {
        const meal = currentMeal();
        const now = MC.store.mealOn(MC.state.date, meal);
        const r = replacement(now);
        MC.store.update((d) => {
          const m = d.week[U.weekday(MC.state.date)].find((x) => x.id === meal.id);
          const o = m.options.find((x) => x.id === now.option.id);
          const i = o.items.findIndex((x) => x.id === v.itemId);
          if (i < 0) throw new Error('Este item só existe na troca do dia. Use “Trocar só neste dia”.');
          o.items[i] = U.clone(r.item);
          m.demo = false;
          const e = d.days[MC.state.date]?.meals[m.id];
          if (e?.items) e.items = e.items.map((x) => (x.id === v.itemId ? U.clone(r.item) : x));
        });
      }, 'Plano atualizado'),
    },
  };
})();
