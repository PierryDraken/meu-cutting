/** Dashboard: painel geral. Só lê o que os outros módulos registram; não grava nada. */
(function () {
  const MC = window.MC;
  const { util: U, ui, report: R, cycles: C, phases: F } = MC;

  const ICONS = {
    phase: 'M5 21V4M5 4h11l-2 4 2 4H5',
    weight: 'M4 4v16h16M7 15l4-5 3 3 5-7',
    food: 'M7 3v7a2 2 0 004 0V3M9 12v9M17 3c-2 1-3 4-3 8h3v10',
    check: 'M4 12l5 5L20 6',
    pet: 'M9 5L7 2 6 7M15 5l2-3 1 5M5 13a7 8 0 0114 0 7 7 0 01-14 0z',
    strength: 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12',
    cardio: 'M3 12h4l2-6 4 12 2-6h6',
    steps: 'M8 4c2 0 3 2 3 5s-1 4-3 4-3-1-3-4 1-5 3-5zM6 16h4v2a2 2 0 01-4 0zM16 8c2 0 3 2 3 5s-1 4-3 4-3-1-3-4 1-5 3-5zM14 20h4',
  };
  const icon = (k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`;
  const EMPTY = 'Nenhum registro ainda';
  const empty = (text = EMPTY) => `<div class="muted small">${text}</div>`;
  const short = (d) => U.fmtDate(d, { day: '2-digit', month: '2-digit' });
  const signed = (v) => { const t = U.fmt(Math.abs(v), 2); return t === '0' ? '0' : `${v > 0 ? '+' : '−'}${t}`; };
  const plural = (n, one, many) => `${U.fmt(n)} ${n === 1 ? one : many}`;

  /** Cartão que é um atalho. to: aba; anchor: quadro dentro dela. */
  const tile = (id, ico, title, to, body, extra = '') =>
    `<a class="card tile ${extra}" id="${id}" href="#${to}" data-action="h-go" data-to="${to}"><div class="tile-head">${icon(ico)}<h2>${title}</h2><span class="muted" aria-hidden="true">›</span></div>${body}</a>`;

  function greeting() {
    const h = new Date().getHours(), name = MC.store.data.profile?.name;
    const hello = h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
    const date = U.fmtDate(U.iso(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return `<div class="head"><div><h1>${hello}${name ? `, ${U.esc(name)}` : ''}!</h1><div class="muted small">${date.charAt(0).toUpperCase()}${date.slice(1)}</div></div></div>`;
  }

  /** A fase ativa; senão, a que terminou e ainda não foi arquivada. */
  function currentPhase(data) {
    return C.active(data) || F.list(data).find((f) => f.closedAt && !f.archiveId) || null;
  }

  function phaseTile(data, today) {
    const f = currentPhase(data);
    if (!f) {
      const next = F.list(data).filter((x) => !x.startedAt && !x.closedAt).pop();
      return tile('h-phase', 'phase', 'Fase atual', 'fases', next
        ? `<div><strong>${U.esc(next.name)}</strong> <span class="tag est">Não iniciada</span></div>${empty('Toque para iniciar a fase.')}`
        : `${empty('Nenhuma fase iniciada. Toque para criar.')}`, 'wide');
    }
    const p = F.progress(f, f.closedAt || today);
    return tile('h-phase', 'phase', 'Fase atual', 'fases', `<div><strong class="big-name">${U.esc(f.name)}</strong> <span class="tag mine">${F.TYPES[f.type]}</span>${f.closedAt ? ' <span class="tag ok">Finalizada</span>' : ''}</div>
      <div class="row between"><span class="small muted">Dia ${p.elapsed} de ${p.planned}${f.closedAt ? '' : ` · faltam ${plural(p.left, 'dia', 'dias')}`}</span><strong class="num">${p.pct}%</strong></div>${ui.progress(p.elapsed, p.planned)}`, 'wide');
  }

  function weightTile(data, today) {
    const f = currentPhase(data);
    const list = R.weights(data).filter((x) => x.date <= today && (!f || x.date >= f.startedAt));
    const last = list[list.length - 1];
    const start = f?.startWeight ?? list[0]?.kg ?? null;
    const goal = f?.goalWeight ?? data.goals.weight ?? null;
    const small = (label, value) => `<div><div class="muted small">${label}</div><div class="num"><strong>${value}</strong></div></div>`;
    return tile('h-weight', 'weight', 'Peso', 'evolucao', last
      ? `<div><span class="huge num">${U.fmt(last.kg, 2)}</span> <span class="muted">kg</span></div><div class="small muted">${last.date === today ? 'Atualizado hoje' : `Atualizado em ${short(last.date)}`}</div>
        <div class="trio">${small(f ? 'Inicial da fase' : 'Primeiro registro', `${U.fmt(start, 2)} kg`)}${small('Diferença', `${signed(last.kg - start)} kg`)}
        ${small('Meta', goal ? `${U.fmt(goal, 2)} kg` : 'não cadastrada')}</div>
        ${goal ? `<div class="small muted">${Math.abs(last.kg - goal) < 0.005 ? 'Meta alcançada.' : `Diferença até a meta: ${U.fmt(Math.abs(last.kg - goal), 2)} kg`}</div>` : ''}`
      : `${empty()}<div class="small muted">${start !== null ? `Inicial da fase: ${U.fmt(start, 2)} kg · ` : ''}${goal ? `Meta: ${U.fmt(goal, 2)} kg` : 'Toque para registrar o peso.'}</div>`, 'wide');
  }

  function foodTile(data, today) {
    const eaten = MC.store.intake(today), g = data.goals;
    const macros = [['p', 'Proteínas'], ['c', 'Carboidratos'], ['f', 'Gorduras']];
    const meals = eaten.count - eaten.free;
    return tile('h-food', 'food', 'Calorias e macros', 'resumo', `${eaten.count ? `<div><span class="huge num">${U.fmt(eaten.kcal)}</span> <span class="muted">kcal hoje</span></div>` : empty(`${EMPTY} hoje`)}
      <div class="small muted">Meta diária: ${U.fmt(g.kcal)} kcal${g.demo ? ' <span class="tag demo">exemplo</span>' : ''}</div>${ui.progress(eaten.kcal, g.kcal)}
      <div class="trio">${macros.map(([k, l]) => `<div data-macro="${k}"><div class="muted small">${l}</div><div class="num"><strong>${meals ? U.fmt(eaten[k]) : '—'}</strong> <span class="muted small">/ ${U.fmt(g[k])} g</span></div>${ui.progress(meals ? eaten[k] : 0, g[k])}</div>`).join('')}</div>
      ${eaten.free ? '<div class="small muted">Refeições livres entram nas calorias, não nos macros.</div>' : ''}`, 'wide');
  }

  function adherenceTile(data, today) {
    let body;
    if (!data.profile) body = empty('Crie seu perfil para acompanhar.');
    else {
      const d = MC.adherence.evaluateWeek(data, U.weekStart(today), today).days[U.weekday(today)];
      const done = d.meals.filter((m) => m.state === 'done' || m.state === 'covered').length;
      const started = done || MC.store.intake(today).count;
      body = !d.meals.length ? empty('Sem refeições planejadas hoje.') : !started ? `${empty(`${EMPTY} hoje`)}<div class="small muted">0 de ${d.meals.length} refeições</div>`
        : `<div class="huge num">${d.score ?? 100}%</div><div class="small muted">até agora · ${done} de ${d.meals.length} refeições</div>${ui.progress(d.score ?? 100, 100)}`;
    }
    return tile('h-adherence', 'check', 'Aderência hoje', 'perfil', body);
  }

  function petTile(data, today) {
    const s = MC.pet.status(data, today);
    return tile('h-pet', 'pet', U.esc(s.name || 'Mascote'), 'pet', `<div class="home-pet">${MC.mascot(s.mood, s.unlocked.map((r) => r.days), s.name || 'Mascote')}</div>
      ${data.profile ? `<div class="num"><strong>${plural(s.current, 'dia', 'dias')}</strong> <span class="muted small">de sequência</span></div>` : empty('Crie seu perfil para contar os dias.')}`);
  }

  function strengthTile(data, today) {
    const n = MC.store.weekSessions(today), goal = data.goals.strength;
    return tile('h-strength', 'strength', 'Musculação', 'treino', n
      ? `<div><span class="huge num">${n}</span> <span class="muted small">${n === 1 ? 'treino' : 'treinos'} na semana</span></div>${goal ? `<div class="small muted">Meta: ${goal}${data.goals.demo ? ' (exemplo)' : ''}</div>${ui.progress(Math.min(n, goal), goal)}` : ''}`
      : `${empty()}<div class="small muted">nesta semana</div>`);
  }

  function cardioTile(today) {
    const week = MC.store.cardioWeek(today), goal = MC.store.weekGoals(today).cardio;
    return tile('h-cardio', 'cardio', 'Cardio', 'treino', `${week.list.length ? `<div><span class="huge num">${U.fmt(week.total)}</span> <span class="muted small">min na semana</span></div>` : `${empty()}<div class="small muted">nesta semana</div>`}
      ${goal ? `<div class="small muted">Meta: ${U.fmt(goal)} min</div>${ui.progress(Math.min(week.total, goal), goal)}` : empty('Sem meta definida')}`);
  }

  function stepsTile(today) {
    const week = MC.store.stepsWeek(today), goal = MC.store.weekGoals(today).steps;
    const todayList = week.list.filter((x) => x.date === today);
    const day = todayList.reduce((s, x) => s + x.steps, 0), dayKcal = todayList.reduce((s, x) => s + (x.kcal || 0), 0);
    // Não há meta diária separada no app: é a meta semanal dividida pelos 7 dias.
    const daily = goal ? Math.round(goal / 7) : null;
    const pct = goal ? Math.round((week.total / goal) * 100) : null;
    return tile('h-steps', 'steps', 'Passos', 'treino', `<div class="steps-grid">
      <div data-row="day"><div class="muted small">Hoje</div>${todayList.length ? `<div><span class="huge num">${U.fmt(day)}</span> <span class="muted small">passos</span></div>` : empty(`${EMPTY} hoje`)}
        <div class="small muted">${daily ? `Meta diária: ${U.fmt(daily)} (meta semanal ÷ 7)` : 'Sem meta definida'}</div>${daily ? ui.progress(Math.min(day, daily), daily) : ''}
        ${dayKcal ? `<div class="small muted">≈ ${U.fmt(dayKcal)} kcal (estimativa)</div>` : ''}</div>
      <div data-row="week"><div class="muted small">Semana</div>${week.list.length ? `<div><span class="huge num">${U.fmt(week.total)}</span> <span class="muted small">passos</span></div>` : empty()}
        <div class="small muted">${goal ? `Meta semanal: ${U.fmt(goal)} · ${pct}%` : 'Sem meta definida'}</div>${goal ? ui.progress(Math.min(week.total, goal), goal) : ''}
        ${goal ? `<div class="small">${week.total >= goal ? 'Meta semanal alcançada! 🎉' : `Faltam <strong class="num">${U.fmt(goal - week.total)}</strong> passos`}</div>` : ''}
        ${week.kcal ? `<div class="small muted">≈ ${U.fmt(week.kcal)} kcal na semana (estimativa)</div>` : ''}</div></div>`, 'wide steps');
  }

  MC.views.home = {
    title: 'Dashboard',
    render() {
      const data = MC.store.data, today = U.iso();
      return `${greeting()}<div class="home">
        <section class="home-row" aria-label="Fase e peso">${phaseTile(data, today)}${weightTile(data, today)}</section>
        <section class="home-row" aria-label="Alimentação e consistência">${foodTile(data, today)}${adherenceTile(data, today)}${petTile(data, today)}</section>
        <section class="home-row" aria-label="Atividade física">${strengthTile(data, today)}${cardioTile(today)}${stepsTile(today)}</section></div>`;
    },
    actions: {
      'h-go': (el) => {
        const to = el.dataset.to, card = { 'h-strength': 'gym-card', 'h-cardio': 'cardio-card', 'h-steps': 'steps-card' }[el.id];
        // Os atalhos mostram sempre o dia de hoje.
        MC.state.date = U.iso();
        if (to === 'evolucao') MC.views.progress.show('peso');
        else if (to === 'fases') MC.views.phases.reset();
        if (card) window.addEventListener('hashchange', () => document.getElementById(card)?.scrollIntoView({ block: 'start' }), { once: true });
      },
    },
  };
})();
