/** Ciclos: iniciar uma fase arquiva o acompanhamento anterior e começa um histórico novo.
 *  Os registros são MOVIDOS (nunca apagados nem duplicados) para data.archives, separados por fase.
 *  Dieta, alimentos, metas, perfil, gasto energético e nome do mascote continuam como estão. */
(function (root) {
  const MC = root.MC;
  const U = MC.util;
  const F = MC.phases;

  const dayHasRecords = (d) => d.water.length || d.cardio.length || d.strength.length || Object.values(d.meals).some((e) => e.consumed);

  /** Datas de todos os registros de acompanhamento ativos. */
  function dates(data) {
    return [
      ...Object.entries(data.days).filter(([, d]) => dayHasRecords(d)).map(([date]) => date),
      ...[data.freeMeals, data.steps, data.weights].flatMap((l) => (l || []).map((x) => x.date)),
    ];
  }

  /** Quantidades de registros com data entre from e to (para explicar o que será arquivado). */
  function count(data, from = '', to = '9999-99-99') {
    const inside = (date) => date >= from && date <= to;
    const days = Object.entries(data.days).filter(([date]) => inside(date)).map(([, d]) => d);
    const list = (l) => (l || []).filter((x) => inside(x.date)).length;
    return {
      meals: days.reduce((s, d) => s + Object.values(d.meals).filter((e) => e.consumed).length, 0),
      strength: days.reduce((s, d) => s + d.strength.length, 0),
      cardio: days.reduce((s, d) => s + d.cardio.length, 0),
      water: days.reduce((s, d) => s + d.water.length, 0),
      free: list(data.freeMeals), steps: list(data.steps), weights: list(data.weights),
    };
  }

  const pick = (object, test) => Object.fromEntries(Object.entries(object || {}).filter(([k]) => test(k)));

  /** Tira de `data` o que tem data antes de `cutoff` e devolve separado em grupos (um por fase já iniciada). */
  function split(data, previous, start, cutoff, today) {
    const old = dates(data).filter((d) => d < cutoff).sort();
    const groups = previous.map((f) => ({ phase: f, from: f.startedAt }));
    const firstStart = groups[0]?.from || cutoff;
    const early = old.filter((d) => d < firstStart);
    if (early.length) groups.unshift({ phase: null, from: early[0] });
    const archives = groups.map((g, i) => {
      const next = groups[i + 1]?.from;
      const to = next ? U.addDays(next, -1) : U.addDays(cutoff, -1);
      const end = to < g.from ? g.from : to;
      // O primeiro grupo leva também o que for anterior ao seu começo.
      const mine = (d) => d < cutoff && (i === 0 || d >= g.from) && (!next || d < next);
      const byDate = (l) => (l || []).filter((x) => mine(x.date));
      const week = (w) => U.addDays(w, 6) >= g.from && w <= end;
      const since = data.profile && data.profile.since > g.from ? data.profile.since : g.from;
      return {
        id: U.uid('arq'), phaseId: g.phase?.id || null, from: g.from, to: end, archivedAt: today,
        days: U.clone(pick(data.days, mine)),
        freeMeals: U.clone(byDate(data.freeMeals)), steps: U.clone(byDate(data.steps)), weights: U.clone(byDate(data.weights)),
        adherence: U.clone({ days: pick(data.adherence?.days, mine), weeks: pick(data.adherence?.weeks, week) }),
        reports: U.clone({ since: g.from, days: pick(data.reports?.days, mine) }),
        weekGoals: U.clone(data.weekGoals || {}), goals: U.clone(data.goals),
        ...(data.profile ? { profile: { ...data.profile, since } } : {}),
        ...(data.energy ? { energy: U.clone(data.energy) } : {}),
        // O recorde e as recompensas ficam com o último ciclo que está sendo fechado.
        pet: i === groups.length - 1 && data.pet ? U.clone(data.pet) : { name: data.pet?.name || '', best: 0, unlocked: [] },
      };
    });

    const keep = (d) => d >= cutoff;
    data.days = pick(data.days, keep);
    ['freeMeals', 'steps', 'weights'].forEach((k) => { if (data[k]) data[k] = data[k].filter((x) => keep(x.date)); });
    if (data.adherence) data.adherence = { days: pick(data.adherence.days, (d) => d >= start), weeks: pick(data.adherence.weeks, (w) => U.addDays(w, 6) >= start) };
    data.reports = { since: start, days: pick(data.reports?.days, (d) => d >= start) };
    return archives;
  }

  /** Dados como eram em um ciclo arquivado: só para consulta. */
  function viewData(data, archive) {
    const { id, phaseId, from, to, archivedAt, ...records } = archive;
    const view = { ...data, profile: undefined, energy: undefined, ...records, cycle: { start: from, end: to, phaseId }, phases: [], archives: [] };
    ['profile', 'energy'].forEach((k) => { if (!view[k]) delete view[k]; });
    return view;
  }
  const view = (store, archive) => MC.storage.viewStore(viewData(store.data, archive));
  /** "Hoje" de um ciclo arquivado: o dia seguinte ao último. */
  const viewToday = (archive) => U.addDays(archive.to, 1);

  const active = (data) => (data.phases || []).find((f) => f.startedAt && !f.closedAt) || null;
  const archives = (data) => [...(data.archives || [])].sort((a, b) => b.from.localeCompare(a.from));

  /**
   * Inicia a fase. Tudo acontece em uma única gravação: se algo falhar, nada muda.
   * keepToday: registros de hoje ficam no ciclo novo (senão vão para o anterior).
   */
  function start(store, id, { weight = null, keepToday = true, today = U.iso() } = {}) {
    const found = (store.data.phases || []).find((f) => f.id === id);
    if (!found || found.startedAt) throw new Error('Esta fase já foi iniciada ou não existe.');
    if (weight !== null && !(weight >= 20 && weight <= 400)) throw new Error('Informe o peso entre 20 e 400 kg.');
    const cutoff = keepToday ? today : U.addDays(today, 1);

    store.update((d) => {
      // Recorde e adesão do ciclo que termina são atualizados antes de arquivar.
      MC.adherence.snapshot(d, today);
      MC.pet.sync(d, cutoff);
      const f = d.phases.find((x) => x.id === id);
      const previous = d.phases.filter((x) => x.startedAt && !x.archiveId).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
      previous.filter((x) => !x.closedAt).forEach((x) => {
        const last = U.addDays(cutoff, -1);
        x.closedAt = last < x.start ? x.start : last > x.end ? x.end : last;
      });
      const created = split(d, previous, today, cutoff, today);
      created.forEach((a) => {
        const x = previous.find((p) => p.id === a.phaseId);
        if (!x) return;
        x.archiveId = a.id;
        x.report = F.report(view(store, a), x, x.closedAt || x.end, viewToday(a));
      });
      d.archives = [...(d.archives || []), ...created];

      const length = F.length(f.start, f.end);
      Object.assign(f, { plannedStart: f.plannedStart || f.start, startedAt: today, start: today, end: F.endFor(today, length) });
      d.cycle = { start: today, phaseId: id };
      if (d.profile) d.profile.since = today;
      if (d.pet) d.pet = { name: d.pet.name, best: 0, unlocked: [] };
      if (weight !== null) {
        f.startWeight = weight;
        d.weights = d.weights || [];
        if (!d.weights.some((w) => w.date === today && w.kg === weight)) d.weights.push({ id: U.uid('w'), date: today, kg: weight, note: 'Peso inicial da fase' });
      }
    });
  }

  MC.cycles = { dates, count, split, viewData, view, viewToday, active, archives, start };
})(typeof window !== 'undefined' ? window : globalThis);
