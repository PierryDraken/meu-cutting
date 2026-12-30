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
    const gap = e ? Math.round(plan.kcal) - Math.round(spent) : 0;
    const box = (label, value) => `<div><div class="muted small">${label}</div><div class="num"><strong>${value}</strong></div></div>`;
    return `<div class="balance">
      <div class="row" role="group" aria-label="Período">${[['day', 'Diário'], ['week', 'Semanal']].map(([k, l]) => `<button class="sm" aria-pressed="${period === k}" data-action="period" data-period="${k}">${l}</button>`).join('')}
        ${week ? `<span class="small muted">Semana de ${U.fmtDate(w.days[0].date)} a ${U.fmtDate(w.days[6].date)}</span>` : ''}</div>
      <div class="pair">${box(week ? 'Planejado para consumir na semana' : 'Planejado para consumir no dia', `${plan.estimated ? '≈ ' : ''}${U.fmt(plan.kcal)} kcal`)}
        ${box(week ? 'Gasto estimado na semana' : 'Gasto estimado no dia', e ? `≈ ${U.fmt(spent)} kcal` : '—')}</div>
      ${e ? `<div class="small muted">Planejado ${gap === 0 ? 'igual ao gasto estimado' : `${U.fmt(Math.abs(gap))} kcal ${gap < 0 ? 'abaixo' : 'acima'} do gasto estimado`}.</div>`
        : '<div class="info">Para ver o gasto, preencha <strong>Gasto energético</strong> na <a href="#treino">aba Treino</a>.</div>'}
      ${plan.invalid ? '<div class="error">Há item inválido na dieta: o total planejado está incompleto.</div>' : ''}
    </div>`;
  }

  MC.views.dashboard = {
    title: 'Resumo',
    render() {
      const s = MC.store, date = MC.state.date, g = s.data.goals, day = s.day(date);
      const eaten = s.consumed(date), plan = s.planned(date), water = s.water(day), cardio = s.cardioMin(day);
      const left = g.kcal - eaten.kcal;
      const macro = (label, k) => `<div class="card"><div class="muted small">${label}</div>
        <div class="num"><strong>${U.fmt(eaten[k], 1)}</strong> / ${U.fmt(g[k])} g</div>${ui.progress(eaten[k], g[k])}</div>`;

      const planRows = [...s.data.meals].sort((a, b) => a.time.localeCompare(b.time)).map((m) => {
        const x = s.mealOn(date, m);
        return `<li class="${x.consumed ? 'done' : ''}"><div><h3>${U.esc(m.time)} · ${U.esc(m.name)}${ui.demo(m.demo)}${x.changed ? ' <span class="tag ok">trocada</span>' : ''}</h3>
          <div class="small muted">${U.esc(x.optionName)}: ${x.rows.map((r) => `${U.esc(r.name)} (${ui.qty(r)})`).join(', ') || 'sem alimentos'}</div>
          <div class="small num">${ui.macros(x.total)}${ui.est(x.total.estimated)}${x.total.invalid ? ' <span class="tag demo">item inválido</span>' : ''}</div></div>
          <div class="row"><button class="sm ${x.consumed ? '' : 'primary'}" data-action="toggle" data-id="${U.esc(m.id)}" data-on="${x.consumed ? '' : '1'}">${x.consumed ? 'Desfazer' : 'Comi'}</button>
          <button class="sm" data-action="swap" data-id="${U.esc(m.id)}">Trocar</button></div></li>`;
      });
      const orphans = Object.entries(day.meals).filter(([id, e]) => e.consumed && !s.data.meals.some((m) => m.id === id))
        .map(([id, e]) => `<li class="done"><div><h3>${U.esc(e.consumed.mealName)} (fora do plano atual)</h3><div class="small num">${ui.macros(e.consumed.total)}</div></div>
          <button class="sm" data-action="toggle" data-id="${U.esc(id)}" data-on="">Desfazer</button></li>`);

      return `<div class="head"><h1>Resumo do dia</h1>${ui.dateBar()}</div>
      <div class="grid">
        <section class="card"><div class="muted small">Calorias consumidas</div>
          <div><span class="big">${eaten.estimated ? '≈ ' : ''}${U.fmt(eaten.kcal)}</span> <span class="muted">/ ${U.fmt(g.kcal)} kcal${g.demo ? ' (meta demonstrativa)' : ''}</span></div>
          ${ui.progress(eaten.kcal, g.kcal)}
          <div class="small muted" style="margin-top:6px">${left >= 0 ? `Restam ${U.fmt(left)} kcal` : `${U.fmt(-left)} kcal acima da meta`} · Planejado no dia: ${U.fmt(plan.kcal)} kcal · ${eaten.count} refeição(ões) marcada(s)</div>
          ${balance(date)}</section>
        <div class="grid three">${macro('Proteínas', 'p')}${macro('Carboidratos', 'c')}${macro('Gorduras', 'f')}</div>
        <section class="card"><header><h2>Refeições</h2><a href="#dieta" class="small">Editar dieta</a></header>
          <ul class="list">${planRows.concat(orphans).join('') || '<li class="empty">Nenhuma refeição cadastrada. Comece em Dieta.</li>'}</ul></section>
        <div class="grid two">
          <section class="card"><header><h2>Água</h2><span class="num">${U.fmt(water)} / ${U.fmt(g.water)} ml</span></header>${ui.progress(water, g.water)}
            <div class="row" style="margin-top:10px">${[200, 300, 500].map((n) => `<button data-action="water" data-ml="${n}">+${n} ml</button>`).join('')}</div></section>
          <section class="card"><header><h2>Cardio e musculação</h2><a href="#treino" class="small">Registrar</a></header>
            <div class="num">${U.fmt(cardio)} / ${U.fmt(g.cardio)} min de cardio</div>${ui.progress(cardio, g.cardio)}
            <div class="small muted" style="margin-top:8px">${day.strength.length} exercício(s) de musculação. As calorias de cardio não são descontadas da dieta.</div></section>
        </div>
      </div>`;
    },
    actions: {
      period: (el) => { period = el.dataset.period; MC.app.render(); },
      toggle: (el) => ui.run(() => MC.store.setConsumed(MC.state.date, el.dataset.id, !!el.dataset.on)),
      swap: (el) => { MC.views.swap.open(el.dataset.id); location.hash = 'trocas'; },
      water: (el) => MC.views.tracking.addWater(Number(el.dataset.ml)),
    },
  };
})();
