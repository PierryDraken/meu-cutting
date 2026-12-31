/** Dieta de cada dia da semana: refeições, opções, itens, copiar/colar e biblioteca. */
(function () {
  const MC = window.MC;
  const { util: U, ui, nutrition: N } = MC;
  const DAYS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
  const SHORT = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const CLIP = 'meucutting-copia';
  const view = { tab: 'meals', opt: {}, wd: null, seen: null, q: '', cat: '', limit: 40 };
  MC.plan = { DAYS };

  /** Área de transferência do app: sobrevive a recarregar a página, sem entrar nos dados. */
  let clip = {};
  try { clip = JSON.parse(sessionStorage.getItem(CLIP)) || {}; } catch { /* segue vazia */ }
  function copy(patch, message) {
    Object.assign(clip, U.clone(patch));
    try { sessionStorage.setItem(CLIP, JSON.stringify(clip)); } catch { /* fica só na memória */ }
    MC.app.render();
    ui.toast(message);
  }

  /** O dia mostrado acompanha a data do app até o usuário escolher outro. */
  function weekday() {
    if (view.seen !== MC.state.date) { view.seen = MC.state.date; view.wd = U.weekday(MC.state.date); }
    return view.wd;
  }
  const meals = (d = MC.store.data) => d.week[weekday()];
  const sorted = (list) => [...list].sort((a, b) => a.time.localeCompare(b.time));
  const findMeal = (d, id) => meals(d).find((m) => m.id === id);
  const findOpt = (d, el) => { const m = findMeal(d, el.dataset.meal); return [m, m.options.find((o) => o.id === el.dataset.opt)]; };
  const ref = (m, o) => `data-meal="${U.esc(m.id)}" data-opt="${U.esc(o.id)}"`;
  const key = (mealId) => `${weekday()}:${mealId}`;
  /** Total planejado de um dia da semana (opção padrão de cada refeição). */
  const dayTotal = (wd) => N.sum(MC.store.data.week[wd].map((m) => N.calcItems((m.options.find((o) => o.id === m.defaultOptionId) || m.options[0]).items, MC.store.data.foods).total));

  function mealForm(meal) {
    ui.form({
      title: meal ? 'Editar refeição' : `Nova refeição (${DAYS[weekday()]})`,
      fields: [
        { name: 'name', label: 'Nome', value: meal?.name, required: true, wide: true },
        { name: 'time', label: 'Horário', type: 'time', value: meal?.time || '12:00', required: true },
      ],
      onSubmit: (v) => MC.store.update((d) => {
        if (meal) Object.assign(findMeal(d, meal.id), v, { demo: false });
        else {
          const id = U.uid('m'), oid = U.uid('o');
          meals(d).push({ id, ...v, options: [{ id: oid, name: 'Opção 1', items: [] }], defaultOptionId: oid });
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
          view.opt[key(m.id)] = id;
        }
        m.demo = false;
      }),
    });
  }

  /** Grava um item na opção (copiando o alimento da biblioteca, se for o caso). */
  function saveItem(d, el, item, value) {
    MC.library.ensure(d, value.foodId);
    const [m, o] = findOpt(d, el);
    const next = { id: item?.id || U.uid('it'), ...value };
    if (item) o.items[o.items.findIndex((i) => i.id === item.id)] = next; else o.items.push(next);
    m.demo = false;
  }
  function itemForm(el, item, food) {
    MC.picker.portion({ food, item, title: item ? 'Editar porção' : 'Adicionar alimento', onSave: (value) => MC.store.update((d) => saveItem(d, el, item, value)) });
  }

  /** Da aba Biblioteca direto para uma refeição de qualquer dia. */
  function addFromLibrary(food) {
    const options = MC.store.data.week.flatMap((list, wd) => sorted(list).map((m) => [`${wd}|${m.id}`, `${SHORT[wd]} · ${m.time} ${m.name}`]));
    if (!options.length) return ui.toast('Crie uma refeição antes (aba Refeições).');
    const wd = weekday();
    MC.picker.portion({
      food, title: 'Adicionar a uma refeição',
      extra: [{ name: 'target', label: 'Dia e refeição', type: 'select', wide: true, value: options.find(([v]) => v.startsWith(`${wd}|`))?.[0], options }],
      onSave(value, v) {
        const [day, mealId] = v.target.split('|');
        MC.store.update((d) => {
          MC.library.ensure(d, value.foodId);
          const m = d.week[Number(day)].find((x) => x.id === mealId);
          (m.options.find((o) => o.id === m.defaultOptionId) || m.options[0]).items.push({ id: U.uid('it'), ...value });
          m.demo = false;
        });
        ui.toast(`Adicionado: ${DAYS[Number(day)]}`);
      },
    });
  }

  /* ---------- Colar ---------- */
  function pasteDay() {
    const to = weekday(), from = clip.day;
    if (!from) return ui.toast('Copie um dia primeiro.');
    if (from.wd === to) return ui.toast('Este é o dia que você copiou. Escolha outro.');
    const apply = () => {
      MC.store.pasteDay(from.meals, to);
      view.opt = {};
      ui.toast(`Colado: a dieta de ${DAYS[from.wd]} agora também está em ${DAYS[to]}.`);
    };
    const current = meals().length;
    if (!current) return ui.run(apply);
    ui.confirm(`${DAYS[to]} já tem ${current} refeição(ões). Substituir por uma cópia de ${DAYS[from.wd]}? O histórico já marcado é mantido.`, apply, 'Substituir');
  }

  function pasteMeal() {
    const src = clip.meal;
    if (!src) return ui.toast('Copie uma refeição primeiro.');
    const form = (wd) => {
      const list = sorted(MC.store.data.week[wd]);
      const same = list.find((m) => N.normalize(m.name) === N.normalize(src.meal.name));
      const targets = [['', 'Adicionar como nova refeição'], ...list.map((m) => [m.id, `Substituir: ${m.time} ${m.name}`])];
      ui.form({
        title: `Colar “${src.meal.name}”`,
        submit: 'Colar',
        fields: [
          { name: 'wd', label: 'Dia', type: 'select', value: String(wd), options: DAYS.map((l, i) => [String(i), l]), wide: true },
          { name: 'replaceId', label: 'Onde colar', type: 'select', value: same?.id || '', options: targets, wide: true },
          { name: 'name', label: 'Nome', value: same?.name || src.meal.name, required: true },
          { name: 'time', label: 'Horário', type: 'time', value: same?.time || src.meal.time, required: true },
        ],
        onChange(f, changed) {
          if (changed === 'wd') { const next = Number(f.elements.wd.value); document.getElementById('modal').close(); form(next); }
          if (changed === 'replaceId') {
            const t = list.find((m) => m.id === f.elements.replaceId.value) || src.meal;
            f.elements.name.value = t.name;
            f.elements.time.value = t.time;
          }
        },
        onSubmit(v) {
          const to = Number(v.wd);
          const apply = () => {
            MC.store.pasteMeal(src.meal, to, { replaceId: v.replaceId, name: v.name, time: v.time });
            view.wd = to;
            view.opt = {};
            ui.toast(`Refeição colada em ${DAYS[to]}.`);
          };
          if (!v.replaceId) return apply();
          const target = MC.store.data.week[to].find((m) => m.id === v.replaceId);
          // A confirmação abre depois que este formulário fechar.
          setTimeout(() => ui.confirm(`Substituir “${target.name}” de ${DAYS[to]}, com seus alimentos e opções, pela refeição copiada?`, apply, 'Substituir'), 0);
        },
      });
    };
    form(weekday());
  }

  function mealCard(meal) {
    const data = MC.store.data;
    const opt = meal.options.find((o) => o.id === view.opt[key(meal.id)]) || meal.options.find((o) => o.id === meal.defaultOptionId) || meal.options[0];
    const { rows, total } = N.calcItems(opt.items, data.foods);
    const r = ref(meal, opt);
    return `<section class="card meal-card"><header><h2>${U.esc(meal.time)} · ${U.esc(meal.name)}${ui.demo(meal.demo)}</h2>
        <div class="row"><button class="sm" data-action="meal-copy" ${r}>Copiar refeição</button><button class="sm" data-action="meal-edit" ${r}>Editar</button><button class="sm danger" data-action="meal-del" ${r}>Excluir</button></div></header>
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

  function weekSummary() {
    const totals = DAYS.map((_, i) => dayTotal(i)), sum = N.sum(totals);
    const row = (label, t) => `<tr><td>${label}</td><td>${U.fmt(t.kcal)}</td><td>${U.fmt(t.p)}</td><td>${U.fmt(t.c)}</td><td>${U.fmt(t.f)}</td></tr>`;
    return `<section class="card" id="week-summary"><header><h2>Semana planejada</h2></header><div class="table-wrap"><table><thead><tr><th>Dia</th><th>kcal</th><th>P (g)</th><th>C (g)</th><th>G (g)</th></tr></thead>
      <tbody>${totals.map((t, i) => row(SHORT[i], t)).join('')}${row('<strong>Total</strong>', sum)}${row('Média', Object.fromEntries(N.KEYS.map((k) => [k, sum[k] / 7])))}</tbody></table></div></section>`;
  }

  function dayPlan() {
    const wd = weekday(), list = sorted(meals()), t = dayTotal(wd);
    const stat = (label, value) => `<div><div class="muted small">${label}</div><div class="num"><strong>${value}</strong></div></div>`;
    return `<div class="weekdays" role="group" aria-label="Dia da semana">${DAYS.map((l, i) => `<button class="sm" aria-pressed="${i === wd}" data-action="weekday" data-wd="${i}" aria-label="${l}">${SHORT[i]}</button>`).join('')}</div>
      <div class="stack">
        <section class="card stack" id="day-summary"><h2>${DAYS[wd]}</h2>
          <div class="stats">${stat('Calorias', `${U.fmt(t.kcal)} kcal`)}${stat('Proteínas', `${U.fmt(t.p, 1)} g`)}${stat('Carboidratos', `${U.fmt(t.c, 1)} g`)}${stat('Gorduras', `${U.fmt(t.f, 1)} g`)}</div>
          <div class="row"><button class="sm" data-action="day-copy">Copiar dia</button><button class="sm" data-action="day-paste" ${clip.day ? '' : 'disabled'}>Colar dia</button>
            <button class="sm" data-action="meal-paste" ${clip.meal ? '' : 'disabled'}>Colar refeição</button></div>
          ${clip.day || clip.meal ? `<div class="small muted">Copiado: ${[clip.day ? `dia ${DAYS[clip.day.wd]}` : '', clip.meal ? `refeição “${U.esc(clip.meal.meal.name)}” (${DAYS[clip.meal.wd]})` : ''].filter(Boolean).join(' · ')}</div>` : ''}</section>
        <div class="grid two">${list.map(mealCard).join('') || `<div class="card span-all empty">Nenhuma refeição neste dia. Toque em “+ refeição” ou cole um dia.</div>`}</div>
        ${weekSummary()}
      </div>`;
  }

  const library = () => `<section class="card stack"><input type="search" data-input="lib" placeholder="Buscar na biblioteca (ex.: arroz integral)" value="${U.esc(view.q)}" aria-label="Buscar na biblioteca">
    ${MC.picker.categorySelect(view.cat, 'data-change="lib-cat"')}
    <ul class="list" id="lib-list">${MC.picker.results(view.q, view.cat, view.limit, 'Adicionar')}</ul>
    <div class="small muted">Valores por 100 g. Medidas com ≈ são médias do IBGE: ajuste em “Meus alimentos” se você pesar o seu.</div></section>`;
  const drawLibrary = () => { document.getElementById('lib-list').innerHTML = MC.picker.results(view.q, view.cat, view.limit, 'Adicionar'); };

  MC.views.diet = {
    title: 'Dieta',
    render() {
      const tab = (id, label) => `<button aria-pressed="${view.tab === id}" data-action="tab" data-tab="${id}">${label}</button>`;
      const head = view.tab === 'meals' ? '<button class="primary" data-action="meal-add">+ refeição</button>'
        : view.tab === 'foods' ? '<button class="primary" data-action="food-add">+ Adicionar alimento</button>' : '';
      return `<div class="head"><h1>Dieta</h1>${head}</div>
        <div class="row" style="margin-bottom:12px">${tab('meals', 'Refeições')}${tab('library', 'Biblioteca')}${tab('foods', 'Meus alimentos')}</div>
        ${view.tab === 'meals' ? dayPlan() : view.tab === 'library' ? library() : MC.foods.render()}`;
    },
    inputs: {
      search: (el) => MC.foods.inputs.search(el),
      lib: (el) => { view.q = el.value; view.limit = MC.picker.PAGE; drawLibrary(); },
    },
    changes: { 'lib-cat': (el) => { view.cat = el.value; view.limit = MC.picker.PAGE; drawLibrary(); } },
    actions: {
      tab: (el) => { view.tab = el.dataset.tab; MC.app.render(); },
      weekday: (el) => { view.wd = Number(el.dataset.wd); MC.app.render(); },
      'lib-more': () => { view.limit += MC.picker.PAGE; drawLibrary(); },
      'lib-pick': (el) => addFromLibrary(MC.picker.find(el.dataset.pick)),
      'day-copy': () => copy({ day: { wd: weekday(), meals: meals() } }, `Dia copiado: ${DAYS[weekday()]}. Escolha outro dia e toque em “Colar dia”.`),
      'day-paste': () => pasteDay(),
      'meal-copy': (el) => { const meal = findMeal(MC.store.data, el.dataset.meal); copy({ meal: { wd: weekday(), meal } }, `Refeição “${meal.name}” copiada.`); },
      'meal-paste': () => pasteMeal(),
      'meal-add': () => mealForm(),
      'meal-edit': (el) => mealForm(findMeal(MC.store.data, el.dataset.meal)),
      'meal-del': (el) => ui.confirm(`Excluir esta refeição de ${DAYS[weekday()]}, com todas as opções? Os outros dias não mudam e o histórico é mantido.`, () => MC.store.update((d) => { d.week[weekday()] = meals(d).filter((m) => m.id !== el.dataset.meal); })),
      'opt-show': (el) => { view.opt[key(el.dataset.meal)] = el.dataset.opt; MC.app.render(); },
      'opt-add': (el) => optionForm(el),
      'opt-rename': (el) => optionForm(el, findOpt(MC.store.data, el)[1]),
      'opt-default': (el) => ui.run(() => MC.store.update((d) => { const [m, o] = findOpt(d, el); m.defaultOptionId = o.id; m.demo = false; }), 'Opção padrão atualizada'),
      'opt-del': (el) => ui.confirm('Excluir esta opção?', () => MC.store.update((d) => {
        const [m, o] = findOpt(d, el);
        m.options = m.options.filter((x) => x.id !== o.id);
        if (m.defaultOptionId === o.id) m.defaultOptionId = m.options[0].id;
        m.demo = false;
      })),
      'item-add': (el) => MC.picker.open((food) => itemForm(el, null, food)),
      'item-edit': (el) => {
        const item = findOpt(MC.store.data, el)[1].items.find((i) => i.id === el.dataset.item);
        const food = MC.picker.find(item.foodId);
        if (food) itemForm(el, item, food); else MC.picker.open((next) => itemForm(el, item, next));
      },
      'item-del': (el) => ui.confirm('Remover este alimento da opção?', () => MC.store.update((d) => {
        const [m, o] = findOpt(d, el);
        o.items = o.items.filter((i) => i.id !== el.dataset.item);
        m.demo = false;
      })),
      ...MC.foods.actions,
    },
  };
})();
