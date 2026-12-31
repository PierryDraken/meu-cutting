/** "Meus alimentos": lista, cadastro, medidas caseiras e exclusão.
 *  Originais (vindos da demonstração, id "d_…") têm nome e nutrientes protegidos;
 *  neles só as medidas caseiras podem ser ajustadas. */
(function () {
  const MC = window.MC;
  const { util: U, ui, nutrition: N } = MC;
  const view = { search: '', filter: 'all' };
  const FILTERS = [['all', 'Todos'], ['mine', 'Personalizados'], ['orig', 'Originais']];
  const SUGGESTIONS = ['colher de sopa', 'colher de servir', 'colher de chá', 'concha média', 'xícara', 'copo', 'unidade', 'fatia', 'porção'];

  const isLibrary = (f) => /^[tb]_/.test(f.id);
  /** Originais e itens da biblioteca: nome e nutrientes protegidos. */
  const isOriginal = (f) => f.id.startsWith('d_') || isLibrary(f);
  const tag = (f) => (isOriginal(f) ? ` <span class="tag est">${isLibrary(f) ? 'Biblioteca' : 'Original'}</span>` : ' <span class="tag mine">Meu alimento</span>');
  /** Texto para listas de seleção, onde não cabem etiquetas. */
  const optionName = (f) => f.name + (isOriginal(f) ? (f.demo ? ' (DEMO)' : '') : ' (meu)');

  function measureRow(key = '', m = {}) {
    return `<div class="measure" data-key="${U.esc(key)}">
      <input class="m-label" list="measure-names" maxlength="40" placeholder="Nome (ex.: xícara)" aria-label="Nome da medida" value="${U.esc(m.label ?? N.UNITS[key] ?? '')}">
      <input class="m-grams" inputmode="decimal" placeholder="gramas" aria-label="Peso em gramas de 1 medida" value="${m.g ? String(m.g).replace('.', ',') : ''}">
      <button type="button" class="sm danger" data-remove aria-label="Excluir medida">✕</button>
      <label class="check small"><input type="checkbox" class="m-est" ${m.est ? 'checked' : ''}> peso estimado (não pesei)</label></div>`;
  }

  /** Lê as linhas de medidas do formulário. Linhas totalmente vazias são ignoradas. */
  function readMeasures() {
    const out = {}, names = new Set();
    document.querySelectorAll('#modal .measure').forEach((row) => {
      const label = row.querySelector('.m-label').value.trim().replace(/\s+/g, ' ');
      const raw = row.querySelector('.m-grams').value.trim();
      if (!label && !raw) return;
      const g = U.num(raw);
      if (!label) throw new Error('Dê um nome a cada medida.');
      if (!(g > 0 && g <= 5000)) throw new Error(`Medida "${label}": informe o peso em gramas (maior que zero, até 5000).`);
      const norm = N.normalize(label);
      if (['g', 'grama', 'gramas'].includes(norm)) throw new Error('Gramas já é uma medida padrão.');
      if (names.has(norm)) throw new Error(`A medida "${label}" está repetida.`);
      names.add(norm);
      out[row.dataset.key || U.uid('med')] = { g, est: row.querySelector('.m-est').checked, label };
    });
    return out;
  }

  /** Impede excluir uma medida usada no plano ou numa troca de dia. */
  function assertMeasuresFree(data, food, next) {
    const lost = (i) => i.foodId === food.id && i.unit !== 'g' && !next[i.unit];
    const fail = (unit, where) => { throw new Error(`A medida "${N.unitLabel(food, unit)}" está em uso ${where}. Troque a medida lá antes de excluí-la.`); };
    data.week.forEach((list, wd) => list.forEach((m) => m.options.forEach((o) => o.items.filter(lost).forEach((i) => fail(i.unit, `em ${m.name} (${MC.plan.DAYS[wd]})`)))));
    Object.entries(data.days).forEach(([date, day]) => Object.entries(day.meals).forEach(([id, e]) => {
      if (!e.consumed && data.week[U.weekday(date)].some((m) => m.id === id)) (e.items || []).filter(lost).forEach((i) => fail(i.unit, `numa troca de ${U.fmtDate(date)}`));
    }));
  }

  function form(food) {
    const locked = !!food && isOriginal(food);
    const number = (name, label) => ({ name, label, type: 'number', value: food?.[name], required: true });
    const main = locked
      ? [{ name: 'info', type: 'html', wide: true, html: `<div class="info"><strong>${U.esc(food.name)}</strong> é um alimento original: nome e nutrientes são protegidos. Você pode ajustar as medidas com o peso que você mesmo medir.</div>` }]
      : [
        { name: 'name', label: 'Nome do alimento', value: food?.name, required: true, wide: true },
        { name: 'h', type: 'html', wide: true, html: '<div class="small muted">Valores por <strong>100 g</strong>, copiados do rótulo ou de uma tabela confiável.</div>' },
        number('kcal', 'Calorias (kcal)'), number('p', 'Proteínas (g)'), number('c', 'Carboidratos (g)'), number('f', 'Gorduras (g)'),
        { name: 'source', label: 'Fonte (opcional: rótulo, TACO…)', value: food?.source, wide: true },
        { name: 'estimated', label: 'Os valores nutricionais são estimados', type: 'checkbox', value: food?.estimated, wide: true },
      ];
    ui.form({
      title: locked ? 'Medidas caseiras' : food ? 'Editar alimento' : 'Cadastrar alimento',
      fields: [
        ...main,
        { name: 'measures', type: 'html', wide: true, html: `<h3>Medidas caseiras</h3>
          <div class="small muted">Quanto pesa, em gramas, <strong>1</strong> de cada medida deste alimento.</div>
          <div id="measures">${Object.entries(food?.measures || {}).map(([k, m]) => measureRow(k, m)).join('')}</div>
          <button type="button" class="sm" id="add-measure">+ medida</button>
          <datalist id="measure-names">${SUGGESTIONS.map((s) => `<option value="${s}">`).join('')}</datalist>` },
      ],
      onSubmit(v) {
        const measures = readMeasures();
        if (!locked) {
          if (v.p + v.c + v.f > 100.5) throw new Error('Proteínas + carboidratos + gorduras não podem passar de 100 g por 100 g.');
          if (v.kcal > 900) throw new Error('Nenhum alimento passa de 900 kcal por 100 g. Confira o valor.');
        }
        MC.store.update((d) => {
          if (food) assertMeasuresFree(d, food, measures);
          let next;
          if (locked) next = { ...food, measures, demo: false };
          else {
            const name = v.name.replace(/\s+/g, ' ');
            // Só valida duplicidade se o nome é novo ou mudou.
            if (!food || N.normalize(food.name) !== N.normalize(name)) {
              const twin = d.foods.find((f) => f.id !== food?.id && N.normalize(f.name) === N.normalize(name));
              if (twin) throw new Error(`Já existe um alimento chamado "${twin.name}". Edite-o ou use outro nome.`);
            }
            next = { id: food?.id || U.uid('f'), name, kcal: v.kcal, p: v.p, c: v.c, f: v.f, source: v.source, estimated: v.estimated, measures, demo: false };
          }
          const i = d.foods.findIndex((f) => f.id === next.id);
          if (i < 0) d.foods.push(next); else d.foods[i] = next;
        });
        ui.toast(food ? 'Alimento atualizado' : 'Alimento cadastrado');
      },
    });
    const box = document.getElementById('measures');
    document.getElementById('add-measure').onclick = () => {
      box.insertAdjacentHTML('beforeend', measureRow());
      box.lastElementChild.querySelector('.m-label').focus();
    };
    box.onclick = (e) => e.target.closest('[data-remove]')?.closest('.measure').remove();
  }

  function remove(id) {
    const d = MC.store.data, food = d.foods.find((f) => f.id === id);
    if (!food || food.id.startsWith('d_')) return ui.toast('Alimentos originais não podem ser excluídos.');
    const inPlan = d.week.flatMap((list, wd) => list.filter((m) => m.options.some((o) => o.items.some((i) => i.foodId === id))).map((m) => `${m.name} (${MC.plan.DAYS[wd]})`));
    const inDays = Object.entries(d.days).filter(([date, day]) => Object.entries(day.meals).some(([mid, e]) => !e.consumed && d.week[U.weekday(date)].some((m) => m.id === mid) && e.items?.some((i) => i.foodId === id))).map(([date]) => U.fmtDate(date));
    if (inPlan.length) return ui.toast(`Em uso em: ${inPlan.join(', ')}. Remova-o das refeições antes.`);
    if (inDays.length) return ui.toast(`Em uso numa troca do dia ${inDays.join(', ')}. Desfaça a troca antes.`);
    ui.confirm(`Excluir "${food.name}"? O histórico já registrado é mantido.`, () => MC.store.update((x) => { x.foods = x.foods.filter((f) => f.id !== id); }));
  }

  function items() {
    const q = N.normalize(view.search);
    const list = MC.store.data.foods
      .filter((f) => N.normalize(f.name).includes(q) && (view.filter === 'all' || isOriginal(f) === (view.filter === 'orig')))
      .sort((a, b) => isOriginal(a) - isOriginal(b) || a.name.localeCompare(b.name, 'pt-BR'));
    return list.map((f) => `<li><div><div>${U.esc(f.name)}${tag(f)}${ui.demo(f.demo)}${ui.est(f.estimated)}</div>
      <div class="small muted num">100 g: ${U.fmt(f.kcal, 1)} kcal · P ${U.fmt(f.p, 1)} · C ${U.fmt(f.c, 1)} · G ${U.fmt(f.f, 1)}</div>
      <div class="small muted">${Object.entries(f.measures).map(([u, m]) => `1 ${U.esc(N.unitLabel(f, u))} = ${U.fmt(m.g, 1)} g${m.est ? ' (estimado)' : ''}`).join(' · ') || 'Sem medidas caseiras (só gramas)'}<br>${f.source ? `Fonte: ${U.esc(f.source)}` : 'Fonte não informada'}</div></div>
      <div class="row">${isOriginal(f)
        ? `<button class="sm" data-action="food-edit" data-id="${U.esc(f.id)}">Medidas</button>${isLibrary(f) ? `<button class="sm danger" data-action="food-del" data-id="${U.esc(f.id)}">Remover</button>` : ''}`
        : `<button class="sm" data-action="food-edit" data-id="${U.esc(f.id)}">Editar</button><button class="sm danger" data-action="food-del" data-id="${U.esc(f.id)}">Excluir</button>`}</div></li>`).join('')
      || `<li class="empty">${view.filter === 'mine' && !q ? 'Você ainda não cadastrou alimentos. Toque em “+ Adicionar alimento”.' : 'Nenhum alimento encontrado.'}</li>`;
  }

  MC.foods = {
    isOriginal, optionName,
    render: () => `<section class="card"><input type="search" data-input="search" placeholder="Buscar alimento pelo nome" value="${U.esc(view.search)}" aria-label="Buscar alimento">
      <div class="row" style="margin-top:10px">${FILTERS.map(([k, l]) => `<button class="sm" aria-pressed="${view.filter === k}" data-action="food-filter" data-filter="${k}">${l}</button>`).join('')}</div>
      <ul class="list" id="food-list">${items()}</ul></section>`,
    inputs: { search: (el) => { view.search = el.value; document.getElementById('food-list').innerHTML = items(); } },
    actions: {
      'food-add': () => form(),
      'food-edit': (el) => form(MC.store.data.foods.find((f) => f.id === el.dataset.id)),
      'food-del': (el) => remove(el.dataset.id),
      'food-filter': (el) => { view.filter = el.dataset.filter; MC.app.render(); },
    },
  };
})();
