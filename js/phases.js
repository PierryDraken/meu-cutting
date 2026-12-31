/** Fases (cutting, bulking, manutenção): datas, andamento e relatório final. Só regras. */
(function (root) {
  const MC = root.MC;
  const U = MC.util;
  const R = MC.report;
  const TYPES = { cutting: 'Cutting', bulking: 'Bulking', maintain: 'Manutenção' };
  const MAX_DAYS = 1100;

  const length = (start, end) => Math.round((U.parseDate(end) - U.parseDate(start)) / 864e5) + 1;
  const endFor = (start, days) => U.addDays(start, days - 1);
  const list = (data) => [...(data.phases || [])].sort((a, b) => b.start.localeCompare(a.start));
  /** Último dia que pertence à fase. */
  const lastDay = (f) => f.closedAt || f.end;

  function progress(f, today = U.iso()) {
    const planned = length(f.start, f.end);
    const elapsed = today < f.start ? 0 : Math.min(planned, length(f.start, today));
    return { planned, elapsed, left: planned - elapsed, pct: Math.round((elapsed / planned) * 100), upcoming: today < f.start };
  }

  /** Recusa fases que ocupam os mesmos dias. */
  function check(data, f) {
    if (f.end < f.start) throw new Error('A data final precisa ser depois do início.');
    if (length(f.start, f.end) > MAX_DAYS) throw new Error(`Uma fase pode ter no máximo ${MAX_DAYS} dias.`);
    const other = (data.phases || []).find((x) => x.id !== f.id && f.start <= lastDay(x) && lastDay(f) >= x.start);
    if (other) throw new Error(`As datas se sobrepõem à fase “${other.name}”. Encerre-a ou escolha outro período.`);
  }

  /** Relatório dos dias início..fim, com o plano, o gasto e as metas que valiam em cada dia. */
  function report(store, f, end, today = U.iso()) {
    const data = store.data, dates = [];
    for (let d = f.start, i = 0; d <= end && i < MAX_DAYS + 7; i++, d = U.addDays(d, 1)) dates.push(d);
    const sum = (l, fn) => l.reduce((s, x) => s + fn(x), 0);
    const avg = (l) => (l.length ? sum(l, (x) => x) / l.length : null);
    const days = dates.map((date) => R.day(store, date, today));
    const points = R.weights(data).filter((x) => x.date >= f.start && x.date <= end).map((x) => ({ date: x.date, kg: x.kg }));
    const weeks = [...new Set(points.map((p) => U.weekStart(p.date)))].map((start) => ({ start, avg: avg(points.filter((p) => U.weekStart(p.date) === start).map((p) => p.kg)) }));

    const startWeight = f.startWeight ?? points[0]?.kg ?? null;
    const endWeight = points.length ? points[points.length - 1].kg : null;
    const diff = startWeight !== null && endWeight !== null ? endWeight - startWeight : null;

    const planned = days.filter((d) => d.snap);
    const registered = days.filter((d) => d.registered);
    const free = (data.freeMeals || []).filter((x) => x.date >= f.start && x.date <= end);
    const scores = data.profile ? MC.pet.days(data, today).filter((d) => d.date >= f.start && d.date <= end && d.score !== null).map((d) => d.score) : [];

    const complete = days.filter((d) => d.complete && typeof d.snap?.daily === 'number');
    const expense = days.filter((d) => typeof d.snap?.daily === 'number');
    const steps = (data.steps || []).filter((x) => x.date >= f.start && x.date <= end);
    // Meta do período: a meta semanal de cada dia, dividida por 7 e somada.
    const target = (k) => {
      const goals = dates.map((d) => store.weekGoals(d)[k]).filter((v) => v);
      return goals.length ? { goal: Math.round(sum(goals, (v) => v / 7)), days: goals.length } : null;
    };

    return {
      end, plannedDays: length(f.start, f.end), days: dates.length,
      weight: { start: startWeight, end: endWeight, diff, pct: diff === null ? null : (diff / startWeight) * 100, goal: f.goalWeight },
      points, weeks,
      food: {
        plannedKcal: planned.length ? Math.round(sum(planned, (d) => d.snap.kcal)) : null, plannedDays: planned.length,
        consumedKcal: registered.length ? Math.round(sum(registered, (d) => d.kcal)) : null, registeredDays: registered.length,
        averageKcal: registered.length ? Math.round(sum(registered, (d) => d.kcal) / registered.length) : null,
        completeDays: days.filter((d) => d.complete).length,
        adherence: scores.length ? Math.round(avg(scores)) : null, adherenceDays: scores.length,
        free: free.length, substitutions: free.filter((x) => x.replaces).length,
      },
      activity: {
        strength: sum(dates, (d) => store.sessions(store.day(d))),
        cardio: sum(dates, (d) => store.cardioMin(store.day(d))), cardioTarget: target('cardio'),
        steps: sum(steps, (x) => x.steps), stepsTarget: target('steps'),
      },
      energy: {
        // Média semanal: gasto diário médio × 7 + calorias dos passos por semana.
        weekly: expense.length ? Math.round((sum(expense, (d) => d.snap.daily + d.steps) / expense.length) * 7) : null, expenseDays: expense.length,
        gap: complete.length ? Math.round(sum(complete, (d) => d.kcal - d.snap.daily - d.steps)) : null, gapDays: complete.length,
      },
    };
  }

  /** Encerra em `date` e guarda o relatório daquele momento. */
  function close(store, id, date, today = U.iso()) {
    const f = store.data.phases.find((x) => x.id === id);
    if (date < f.start) throw new Error('O encerramento não pode ser antes do início.');
    if (date > f.end) throw new Error('Depois do término planejado, use “Prorrogar”.');
    if (date > today) throw new Error('O encerramento não pode ser no futuro.');
    const result = report(store, f, date, today);
    store.update((d) => Object.assign(d.phases.find((x) => x.id === id), { closedAt: date, report: result }));
  }

  /** Fases cujo término já passou são encerradas sozinhas. */
  function sync(store, today = U.iso()) {
    (store.data.phases || []).filter((f) => !f.closedAt && f.end < today).forEach((f) => close(store, f.id, f.end, today));
  }

  MC.phases = { TYPES, length, endFor, list, lastDay, progress, check, report, close, sync };
})(typeof window !== 'undefined' ? window : globalThis);
