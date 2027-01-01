/** Aba "Relatório Semanal" e histórico das semanas. */
(function () {
  const MC = window.MC;
  const { util: U, ui, report: R } = MC;
  const { kg, signed, trend, stat } = MC.weightFormat;
  const view = { week: null, rows: 10 };

  /** Intervalo da semana; mostra o ano quando ela não é toda do ano atual. */
  function range(start) {
    const end = U.addDays(start, 6), year = U.iso().slice(0, 4);
    const opts = start.startsWith(year) && end.startsWith(year) ? undefined : { day: '2-digit', month: '2-digit', year: '2-digit' };
    return `${U.fmtDate(start, opts)} a ${U.fmtDate(end, opts)}`;
  }
  const kcal = (v) => (v === null ? '—' : `${U.fmt(v)} kcal`);
  const line = (label, value, id = '') => `<li ${id ? `data-row="${id}"` : ''}><div class="muted">${label}</div><strong class="num">${value}</strong></li>`;
  const card = (id, title, body) => `<section class="card" id="${id}"><header><h2>${title}</h2></header>${body}</section>`;
  /** Barras horizontais comparando valores em kcal na mesma escala. */
  function bars(rows) {
    const max = Math.max(1, ...rows.map((r) => r[1] || 0));
    return `<div class="compare-bars">${rows.map(([label, v]) => `<div class="small"><div class="row between"><span class="muted">${label}</span><span class="num">${kcal(v)}</span></div>
      <div class="bar"><i style="width:${v ? (v / max) * 100 : 0}%"></i></div></div>`).join('')}</div>`;
  }

  function nutrition(r) {
    const b = r.balance;
    const incomplete = !b || !b.full;
    return card('rep-food', 'Alimentação', `${r.cycleFrom ? `<div class="small muted">Nesta semana contam só os dias da fase atual, a partir de ${U.fmtDate(r.cycleFrom)}.</div>` : ''}${bars([['Planejadas na semana', r.planned], ['Registradas (marcadas como consumidas + livres)', r.registered]])}
      <ul class="list small">${line('Calorias planejadas para a semana', kcal(r.planned), 'planned')}
        ${line('Calorias efetivamente registradas', r.registered === null ? 'sem registros' : kcal(r.registered), 'registered')}
        ${line(incomplete ? `Registrado − planejado (só ${b ? b.days : 0} dia(s) completo(s))` : 'Registrado − planejado', b && b.vsPlan !== null ? `${signed(b.vsPlan, 0)} kcal` : '—', 'diff')}
        ${line('Proteínas / carboidratos / gorduras registrados', r.macros ? `${U.fmt(r.macros.p)} / ${U.fmt(r.macros.c)} / ${U.fmt(r.macros.f)} g` : '—', 'macros')}
        ${line('Refeições registradas', r.meals, 'meals')}
        ${line('Refeições livres cadastradas', `${r.free}${r.free ? ` (${U.fmt(r.freeKcal)} kcal)` : ''}`, 'free')}</ul>
      ${r.substitutions.length ? `<div class="small"><strong>Substituições:</strong> ${r.substitutions.map((x) => `${U.fmtDate(x.date)} ${U.esc(x.replaces.mealName)} → ${U.esc(x.name)}`).join('; ')}</div>` : ''}
      ${incomplete ? `<div class="info"><strong>Dados incompletos:</strong> ${b ? b.days : 0} de ${r.cycleDays} dias com todas as refeições registradas (${r.registeredDays} com algum registro). A dieta planejada não é contada como consumida.</div>` : ''}
      ${r.planned === null ? '<div class="small muted">O planejado desta semana não foi guardado na época (anterior ao relatório).</div>' : ''}
      ${r.free ? '<div class="small muted">Refeições livres entram nas calorias, mas não têm proteínas, carboidratos e gorduras.</div>' : ''}`);
  }

  function energy(r) {
    const b = r.balance, has = b && b.gap !== null;
    const word = has ? (b.gap < 0 ? 'Déficit estimado' : b.gap > 0 ? 'Superávit estimado' : 'Sem déficit nem superávit') : '';
    const label = !has ? 'Déficit ou superávit estimado' : b.full ? word : `${word} (parcial: ${b.days} dia(s) completo(s))`;
    return card('rep-energy', 'Gasto energético (estimativas)', `<ul class="list small">${line('Gasto semanal por Harris-Benedict', r.hb === null ? '—' : `≈ ${kcal(r.hb)}`, 'hb')}
        ${line('Calorias dos passos', `+ ${kcal(r.stepsKcal)}`, 'stepskcal')}
        ${line('Gasto energético semanal estimado', r.expenditure === null ? '—' : `≈ ${kcal(r.expenditure)}`, 'total')}
        ${line(label, has ? `≈ ${kcal(Math.abs(b.gap))}` : 'dados insuficientes', 'gap')}</ul>
      ${has && !b.full ? `<div class="small muted">Parcial: nesses dias, ${U.fmt(b.consumed)} kcal registradas × ${U.fmt(b.spent)} kcal de gasto. Não representa a semana inteira.</div>` : ''}
      ${r.hb === null ? '<div class="small muted">Sem o gasto da semana: a calculadora estava vazia ou a semana é anterior ao relatório.</div>' : ''}
      ${r.stepsMissing ? '<div class="small muted">Há passos sem estimativa de calorias (sem peso informado).</div>' : ''}
      <div class="small muted">O cardio não é somado, para não contar duas vezes. Dias passados mantêm o gasto calculado na época.</div>`);
  }

  function weight(r) {
    const w = r.weight, c = w.change;
    return card('rep-weight', 'Peso', !w.count ? '<div class="empty">Não há dados suficientes: nenhuma pesagem nesta semana.</div>' : `<ul class="list small">
        ${line('Primeira pesagem da semana', `${kg(w.first.kg)} · ${U.fmtDate(w.first.date)}`, 'first')}
        ${line('Última pesagem da semana', `${kg(w.last.kg)} · ${U.fmtDate(w.last.date)}`, 'last')}
        ${line('Variação dentro da semana', w.count > 1 ? `${signed(w.last.kg - w.first.kg)} kg` : 'dados insuficientes', 'inside')}
        ${line('Média semanal', kg(w.avg), 'avg')}
        ${line('Média da semana anterior', w.previous === null ? 'sem pesagens' : kg(w.previous), 'prev')}
        ${line('Diferença entre as médias', c ? `${signed(c.diff)} kg (${signed(c.pct)}%)` : 'dados insuficientes', 'change')}
        ${line('Tendência', trend(c), 'trend')}</ul>`)
      .replace('</header>', '<button class="sm" data-action="r-weight">Ver evolução do peso</button></header>');
  }

  function activity(r) {
    const goal = (label, value, target, pct, unit) => `<div data-row="${unit}"><div class="row between"><span class="muted small">${label}</span><span class="num small">${target ? `${pct}%` : 'sem meta'}</span></div>
      <div class="num stat-value">${U.fmt(value)} ${unit}</div><div class="small muted">Meta semanal: ${target ? `${U.fmt(target)} ${unit}` : 'não definida'}</div>${ui.progress(value, target || 0)}</div>`;
    return card('rep-activity', 'Atividade física', `<div class="stack"><div data-row="strength">${stat('Treinos de musculação', U.fmt(r.strength))}</div>
      ${goal('Cardio', r.cardio, r.cardioGoal, r.cardioPct, 'min')}${goal('Passos', r.steps, r.stepsGoal, r.stepsPct, 'passos')}</div>`);
  }

  function adherence(r) {
    const a = r.adherence;
    return card('rep-adherence', 'Aderência à dieta', !a ? `<div class="empty">${MC.store.data.profile ? 'Sem acompanhamento nesta semana.' : 'Crie seu perfil para acompanhar a aderência.'} <a href="#perfil">Meu Perfil</a></div>`
      : `<div class="big" data-row="score">${a.score === null ? '—' : `${a.score}%`}</div>${ui.progress(a.score || 0, 100)}
        <ul class="list small">${line('Refeições planejadas concluídas', a.done, 'done')}${line('Refeições não concluídas', a.missed, 'missed')}
          ${a.pending ? line('Pendentes de hoje', a.pending) : ''}${line('Refeições livres', a.free, 'afree')}${line('Limite semanal de refeições livres', a.limit, 'limit')}</ul>
        <div class="small muted">Mesmo cálculo da aba Perfil.</div>`);
  }

  function historyList(selected) {
    const all = R.weeks(MC.store.data);
    return `<section class="card" id="rep-history"><header><h2>Relatórios anteriores</h2><span class="small muted">${all.length} semana(s)</span></header>
      <ul class="list">${all.slice(0, view.rows).map((start) => {
        const r = R.week(MC.store, start);
        return `<li><div><div><strong>${range(start)}</strong>${r.current ? ' <span class="tag ok">atual</span>' : ''}</div>
          <div class="small muted num">Peso médio: ${r.weight.avg === null ? '—' : kg(r.weight.avg)} · Aderência: ${r.adherence?.score == null ? '—' : r.adherence.score + '%'}<br>Treinos: ${r.strength} · Cardio: ${U.fmt(r.cardio)} min · Passos: ${U.fmt(r.steps)}</div></div>
          <button class="sm" data-action="r-open" data-week="${start}" aria-pressed="${start === selected}">Abrir</button></li>`;
      }).join('')}</ul>${all.length > view.rows ? '<button class="sm" data-action="r-more">Mostrar mais</button>' : ''}</section>`;
  }

  MC.reportView = {
    /** Os quadros de uma semana, sem navegação (usado no histórico arquivado). */
    cards: (r) => `<div class="grid two">${nutrition(r)}${energy(r)}${weight(r).replace(/<button[^>]*data-action="r-weight">[^<]*<\/button>/, '')}${activity(r)}${adherence(r)}</div>`,
    render() {
      const now = U.weekStart(U.iso()), start = view.week && view.week < now ? view.week : now;
      const r = R.week(MC.store, start);
      return `<div class="stack"><section class="card"><div class="row between"><button class="sm" data-action="r-step" data-step="-7" aria-label="Semana anterior" ${MC.store.data.cycle && start <= U.weekStart(MC.store.data.cycle.start) ? 'disabled' : ''}>‹</button>
          <div style="text-align:center"><h2>${range(start)}</h2><div class="small muted">${r.current ? 'Semana atual (parcial)' : 'Semana encerrada'}</div></div>
          <button class="sm" data-action="r-step" data-step="7" aria-label="Próxima semana" ${r.current ? 'disabled' : ''}>›</button></div></section>
        <div class="grid two">${nutrition(r)}${energy(r)}${weight(r)}${activity(r)}${adherence(r)}</div>
        ${historyList(start)}</div>`;
    },
    actions: {
      'r-step': (el) => { view.week = U.addDays(view.week && view.week < U.weekStart(U.iso()) ? view.week : U.weekStart(U.iso()), Number(el.dataset.step)); MC.app.render(); },
      'r-open': (el) => { view.week = el.dataset.week; MC.app.render(); window.scrollTo(0, 0); },
      'r-more': () => { view.rows += 10; MC.app.render(); },
      'r-weight': () => { MC.views.progress.show('peso'); },
    },
  };
})();
