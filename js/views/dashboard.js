/** Resumo diário. Cada tela expõe render() e actions{}. */
(function () {
  const MC = window.MC;
  const { util: U, ui } = MC;

  let period = 'day';

  /** Planejado x gasto estimado, por dia ou por semana. */
  function balance(date) {
    const s = MC.store, week = period === 'week';
    const w = week ? s.plannedWeek(date) : null;
    const plan = week ? w.total : s.planned(date);
    const e = MC.nutrition.energy(s.data.energy);
    const spent = e ? (week ? e.weekly : e.daily) : null;
    const tabs = `<div class="row" role="group" aria-label="Período">${[['day', 'Diário'], ['week', 'Semanal']].map(([k, l]) => `<button class="sm" aria-pressed="${period === k}" data-action="period" data-period="${k}">${l}</button>`).join('')}
        ${week ? `<span class="small muted">Semana de ${U.fmtDate(w.days[0].date)} a ${U.fmtDate(w.days[6].date)}</span>` : ''}</div>`;
    const warn = `${e ? '' : '<div class="info">Para ver o gasto, preencha <strong>Gasto energético</strong> na <a href="#treino">aba Treino</a>.</div>'}
      ${plan.invalid ? '<div class="error">Há item inválido na dieta: o total planejado está incompleto.</div>' : ''}`;
    const approx = plan.estimated ? '≈ ' : '';

    if (week) {
      // Soma dos valores já arredondados, para a conta na tela fechar exatamente.
      const list = s.freeWeek(date).list;
      // Refeição substituída sai do planejado: no lugar dela entra a livre.
      const out = list.reduce((sum, x) => {
        const meal = x.replaces && s.mealsFor(x.date).find((m) => m.id === x.replaces.mealId);
        return sum + (meal ? s.mealOn(x.date, meal).total.kcal : 0);
      }, 0);
      const diet = Math.round(plan.kcal - out), free = Math.round(s.freeWeek(date).total), total = diet + free;
      const steps = s.stepsWeek(date);
      const expenditure = e ? Math.round(spent) + steps.kcal : null; // o cardio não é somado
      const gap = e ? total - expenditure : null;
      const line = (label, value) => `<li><div class="muted">${label}</div><strong class="num">${value}</strong></li>`;
      return `<div class="balance">${tabs}
        <ul class="list small">${line(out ? 'Calorias planejadas da dieta (sem as substituídas)' : 'Calorias planejadas da dieta', `${approx}${U.fmt(diet)} kcal`)}
          ${line('Calorias das refeições livres', `+ ${U.fmt(free)} kcal`)}
          ${line('Consumo semanal total considerado', `≈ ${U.fmt(total)} kcal`)}
          ${line('Gasto por Harris-Benedict (semana)', e ? `≈ ${U.fmt(spent)} kcal` : '—')}
          ${line('Calorias estimadas dos passos', `+ ${U.fmt(steps.kcal)} kcal`)}
          ${line('Gasto energético semanal estimado', e ? `≈ ${U.fmt(expenditure)} kcal` : '—')}
          ${e ? line(gap < 0 ? 'Déficit energético estimado' : gap > 0 ? 'Superávit energético estimado' : 'Sem déficit nem superávit', `≈ ${U.fmt(Math.abs(gap))} kcal`) : ''}</ul>${steps.missing ? '<div class="info">Há passos sem estimativa: informe seu peso em <a href="#treino">Gasto energético</a>.</div>' : ''}${warn}</div>`;
    }

    const gap = e ? Math.round(plan.kcal) - Math.round(spent) : 0;
    const box = (label, value) => `<div><div class="muted small">${label}</div><div class="num"><strong>${value}</strong></div></div>`;
    return `<div class="balance">${tabs}
      <div class="pair">${box('Planejado para consumir no dia', `${approx}${U.fmt(plan.kcal)} kcal`)}
        ${box('Gasto estimado no dia', e ? `≈ ${U.fmt(spent)} kcal` : '—')}</div>
      ${e ? `<div class="small muted">Planejado ${gap === 0 ? 'igual ao gasto estimado' : `${U.fmt(Math.abs(gap))} kcal ${gap < 0 ? 'abaixo' : 'acima'} do gasto estimado`}.</div>` : ''}${warn}
    </div>`;
  }

  /** Atalho para o perfil, com a nota da semana da data selecionada. */
  function adherenceCard(date) {
    const data = MC.store.data;
    if (!data.profile) return '';
    const start = U.weekStart(date);
    if (!MC.adherence.weeks(data).includes(start)) return '';
    const w = MC.adherence.evaluateWeek(data, start, U.iso());
    return `<section class="card"><header><h2>Adesão da semana</h2><a href="#perfil" class="small">Ver perfil</a></header>
      <div class="num"><strong>${w.score === null ? '—' : w.score + '%'}</strong> · ${w.done} cumpridas · ${w.missed} não cumpridas · livres ${w.free} de ${w.limit}</div>${ui.progress(w.score || 0, 100)}</section>`;
  }

  /** Lista da semana da data selecionada. Semanas anteriores ficam guardadas nas suas datas. */
  function freeSection(date) {
    const w = MC.store.freeWeek(date), current = w.start === U.weekStart(U.iso());
    return `<section class="card"><header><h2>Refeições livres da semana</h2><button class="sm primary" data-action="free-add">+ Adicionar refeição livre</button></header>
      <div class="small muted">${current ? 'Semana atual' : 'Semana selecionada'}: ${U.fmtDate(w.start)} a ${U.fmtDate(w.end)}</div>
      <ul class="list meals">${w.list.map((x) => `<li><div><div>${U.esc(x.name)}${x.replaces ? ' <span class="tag mine">substituição</span>' : ''}</div><div class="small muted num">${U.fmtDate(x.date, { weekday: 'long', day: '2-digit', month: '2-digit' })} · ${U.fmt(x.kcal)} kcal (estimado)</div>
        ${x.replaces ? `<div class="small muted">No lugar de: ${U.esc(x.replaces.mealName)} (${U.fmt(x.replaces.kcal)} kcal)</div>` : ''}${x.notes ? `<div class="small muted notes">${U.esc(x.notes)}</div>` : ''}</div>
        <div class="row"><button class="sm" data-action="free-edit" data-id="${U.esc(x.id)}">Editar</button>${x.replaces ? `<button class="sm" data-action="free-undo" data-id="${U.esc(x.id)}">Desfazer</button>` : ''}<button class="sm danger" data-action="free-del" data-id="${U.esc(x.id)}" aria-label="Excluir ${U.esc(x.name)}">✕</button></div></li>`).join('')
        || '<li class="empty">Nenhuma refeição livre nesta semana.</li>'}</ul>
      <p class="num" style="margin-bottom:0"><strong>Total da semana:</strong> ${U.fmt(w.total)} kcal${MC.store.data.profile ? ` · ${w.list.length} de ${MC.store.data.adherence?.weeks[w.start]?.limit ?? MC.store.data.profile.freeLimit} permitidas` : ''}</p></section>`;
  }

  MC.views.dashboard = {
    title: 'Resumo',
    render() {
      const s = MC.store, date = MC.state.date, g = s.data.goals, day = s.day(date);
      const eaten = s.intake(date), plan = s.planned(date), water = s.water(day), cardio = s.cardioMin(day);
      const left = g.kcal - eaten.kcal;
      const macro = (label, k) => `<div class="card"><div class="muted small">${label}</div>
        <div class="num"><strong>${U.fmt(eaten[k], 1)}</strong> / ${U.fmt(g[k])} g</div>${ui.progress(eaten[k], g[k])}</div>`;

      const planRows = [...s.mealsFor(date)].sort((a, b) => a.time.localeCompare(b.time)).map((m) => {
        const x = s.mealOn(date, m);
        const swapped = MC.adherence.replacements(s.data, date)[m.id];
        if (swapped) {
          return `<li class="done replaced"><div><h3>${U.esc(m.time)} · ${U.esc(m.name)} <span class="tag mine">substituída</span></h3>
            <div class="small muted">Planejado (não consumido): ${U.fmt(x.total.kcal)} kcal</div><div class="small num">Livre: ${U.esc(swapped.name)} · ${U.fmt(swapped.kcal)} kcal</div></div>
            <div class="row"><button class="sm" data-action="free-undo" data-id="${U.esc(swapped.id)}">Desfazer</button></div></li>`;
        }
        return `<li class="${x.consumed ? 'done' : ''}"><div><h3>${U.esc(m.time)} · ${U.esc(m.name)}${ui.demo(m.demo)}${x.changed ? ' <span class="tag ok">trocada</span>' : ''}</h3>
          <div class="small muted">${U.esc(x.optionName)}: ${x.rows.map((r) => `${U.esc(r.name)} (${ui.qty(r)})`).join(', ') || 'sem alimentos'}</div>
          <div class="small num">${ui.macros(x.total)}${ui.est(x.total.estimated)}${x.total.invalid ? ' <span class="tag demo">item inválido</span>' : ''}</div></div>
          <div class="row"><button class="sm ${x.consumed ? '' : 'primary'}" data-action="toggle" data-id="${U.esc(m.id)}" data-on="${x.consumed ? '' : '1'}">${x.consumed ? 'Desfazer' : 'Comi'}</button>
          <button class="sm" data-action="swap" data-id="${U.esc(m.id)}">Trocar</button>
          <button class="sm" data-action="free-swap" data-id="${U.esc(m.id)}">Livre</button></div></li>`;
      });
      const orphans = Object.entries(day.meals).filter(([id, e]) => e.consumed && !s.mealsFor(date).some((m) => m.id === id))
        .map(([id, e]) => `<li class="done"><div><h3>${U.esc(e.consumed.mealName)} (fora do plano atual)</h3><div class="small num">${ui.macros(e.consumed.total)}</div></div>
          <button class="sm" data-action="toggle" data-id="${U.esc(id)}" data-on="">Desfazer</button></li>`);

      return `<div class="head"><h1>Resumo do dia</h1>${ui.dateBar()}</div>
      ${s.data.cycle && date < s.data.cycle.start ? '<div class="info">Esta data é anterior à fase atual. Os registros antigos estão em <a href="#fases">Minhas Fases</a>.</div>' : ''}
      <div class="grid">
        ${MC.petView.card()}
        <section class="card"><div class="muted small">Calorias consumidas</div>
          <div><span class="big">${eaten.estimated ? '≈ ' : ''}${U.fmt(eaten.kcal)}</span> <span class="muted">/ ${U.fmt(g.kcal)} kcal${g.demo ? ' (meta demonstrativa)' : ''}</span></div>
          ${ui.progress(eaten.kcal, g.kcal)}
          <div class="small muted" style="margin-top:6px">${left >= 0 ? `Restam ${U.fmt(left)} kcal` : `${U.fmt(-left)} kcal acima da meta`} · Planejado no dia: ${U.fmt(plan.kcal)} kcal · ${eaten.count} refeição(ões) registrada(s)${eaten.free ? ' (livres sem macros)' : ''}</div>
          ${balance(date)}</section>
        ${adherenceCard(date)}
        <section class="card"><header><h2>Peso e relatório</h2></header><div class="row"><button data-action="go-weight">Evolução do peso</button><button data-action="go-report">Relatório semanal</button></div></section>
        <div class="grid three">${macro('Proteínas', 'p')}${macro('Carboidratos', 'c')}${macro('Gorduras', 'f')}</div>
        <section class="card"><header><h2>Refeições</h2><a href="#dieta" class="small">Editar dieta</a></header>
          <ul class="list meals">${planRows.concat(orphans).join('') || '<li class="empty">Nenhuma refeição cadastrada. Comece em Dieta.</li>'}</ul></section>
        ${freeSection(date)}
        <div class="grid two">
          <section class="card"><header><h2>Água</h2><span class="num">${U.fmt(water)} / ${U.fmt(g.water)} ml</span></header>${ui.progress(water, g.water)}
            <div class="row" style="margin-top:10px">${[200, 300, 500].map((n) => `<button data-action="water" data-ml="${n}">+${n} ml</button>`).join('')}</div></section>
          <section class="card"><header><h2>Cardio e musculação</h2><a href="#treino" class="small">Registrar</a></header>
            <div class="num">${U.fmt(cardio)} / ${U.fmt(g.cardio)} min de cardio</div>${ui.progress(cardio, g.cardio)}
            <div class="small num" style="margin-top:6px">Semana: cardio ${U.fmt(s.cardioWeek(date).total)}${s.weekGoals(date).cardio ? ' / ' + U.fmt(s.weekGoals(date).cardio) : ''} min · passos ${U.fmt(s.stepsWeek(date).total)}${s.weekGoals(date).steps ? ' / ' + U.fmt(s.weekGoals(date).steps) : ''}</div>
            <div class="small muted" style="margin-top:8px">${s.sessions(day)} treino(s) de musculação${day.strength.some((x) => x.name) ? ': ' + day.strength.filter((x) => x.name).map((x) => U.esc(x.name)).join(', ') : ''}. As calorias de cardio não são descontadas da dieta.</div></section>
        </div>
      </div>`;
    },
    actions: {
      'go-weight': () => MC.views.progress.show('peso'),
      'go-report': () => MC.views.progress.show('relatorio'),
      ...MC.free.actions,
      period: (el) => { period = el.dataset.period; MC.app.render(); },
      toggle: (el) => ui.run(() => MC.store.setConsumed(MC.state.date, el.dataset.id, !!el.dataset.on)),
      swap: (el) => { MC.views.swap.open(el.dataset.id); location.hash = 'trocas'; },
      water: (el) => MC.views.tracking.addWater(Number(el.dataset.ml)),
    },
  };
})();
