/** Peso e relatório semanal — só cálculos, sem tela. */
(function (root) {
  const MC = root.MC;
  const U = MC.util;
  const N = MC.nutrition;
  /** Diferença entre médias semanais menor que isto é "estável". */
  const STABLE_KG = 0.2;
  const avg = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
  const inRange = (x, a, b) => x.date >= a && x.date <= b;

  /** Pesagens em ordem de data (no mesmo dia, na ordem em que foram feitas). */
  const weights = (data) => [...(data.weights || [])].sort((a, b) => a.date.localeCompare(b.date));
  /** Semana (seg–dom): só as pesagens que existem entram na média. */
  function weekWeights(data, start) {
    const list = weights(data).filter((x) => inRange(x, start, U.addDays(start, 6)));
    return { start, list, avg: avg(list.map((x) => x.kg)) };
  }
  function compare(current, previous) {
    if (current === null || previous === null) return null;
    const diff = current - previous;
    return { diff, pct: (diff / previous) * 100, trend: Math.abs(diff) < STABLE_KG - 1e-9 ? 'stable' : diff > 0 ? 'gain' : 'loss' };
  }
  /** Médias das semanas que têm pesagem, da mais antiga para a mais recente, comparadas com a semana imediatamente anterior. */
  function weeklyWeights(data) {
    return [...new Set(weights(data).map((x) => U.weekStart(x.date)))].map((start) => {
      const w = weekWeights(data, start);
      return { ...w, change: compare(w.avg, weekWeights(data, U.addDays(start, -7)).avg) };
    });
  }
  const PERIODS = [['7d', '7 dias'], ['30d', '30 dias'], ['90d', '90 dias'], ['6m', '6 meses'], ['1a', '1 ano'], ['tudo', 'Tudo']];
  /** Primeiro dia do período que termina hoje; '' = todo o histórico. */
  function periodStart(period, today) {
    if (period === 'tudo') return '';
    if (period.endsWith('d')) return U.addDays(today, 1 - Number(period.slice(0, -1)));
    const d = U.parseDate(today), day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() - (period === '6m' ? 6 : 12));
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return U.iso(d);
  }

  /** Passos antigos só usam o peso guardado neles; o peso atual vale apenas para a semana atual. */
  const stepsKcalOf = (data, x, current) => N.stepsKcal(x.steps, x.weight || (current ? data.energy?.weight : null));

  /** O que foi registrado em um dia, comparado com o plano guardado na época. */
  function day(store, date, today, current = U.weekStart(date) === U.weekStart(today)) {
    const data = store.data;
    const snap = data.reports?.days[date] || null;
    const records = data.days[date]?.meals || {};
    const eaten = store.consumed(date);
    const free = store.freeOn(date);
    const replaced = MC.adherence.replacements(data, date);
    const planned = data.adherence?.days[date]?.meals.map((m) => m.id) || snap?.meals || null;
    const missing = planned ? planned.filter((id) => !records[id]?.consumed && !replaced[id]).length : null;
    // Só as livres que não substituem uma refeição do plano cobrem outra que faltou.
    const covering = free.filter((x) => !x.replaces || !planned?.includes(x.replaces.mealId)).length;
    // Dia completo: cada refeição planejada foi marcada, substituída ou coberta por uma refeição livre.
    const complete = date <= today && planned !== null && (eaten.count > 0 || free.length > 0) && missing <= covering;
    return {
      date, snap, eaten, complete, registered: eaten.count > 0 || free.length > 0,
      kcal: eaten.kcal + free.reduce((s, x) => s + x.kcal, 0),
      steps: (data.steps || []).filter((x) => x.date === date).reduce((s, x) => s + (stepsKcalOf(data, x, current) || 0), 0),
    };
  }

  /** Relatório de uma semana. O plano, o gasto e as metas são os guardados na época. */
  function week(store, start, today = U.iso()) {
    const data = store.data, end = U.addDays(start, 6), current = start === U.weekStart(today);
    const free = (data.freeMeals || []).filter((x) => inRange(x, start, end));
    const steps = (data.steps || []).filter((x) => inRange(x, start, end)).map((x) => ({ ...x, kcal: stepsKcalOf(data, x, current) }));
    const all = Array.from({ length: 7 }, (_, i) => day(store, U.addDays(start, i), today, current));
    // Semana em que o ciclo começou (ou terminou): só os dias que pertencem a ele.
    const from = data.cycle?.start, to = data.cycle?.end;
    const days = all.filter((d) => (!from || d.date >= from) && (!to || d.date <= to));
    const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
    const complete = days.filter((d) => d.complete);
    const planned = days.length && days.every((d) => d.snap) ? Math.round(sum(days, (d) => d.snap.kcal)) : null;
    const hasDaily = (list) => list.every((d) => typeof d.snap?.daily === 'number');
    const hb = days.length && hasDaily(days) ? Math.round(sum(days, (d) => d.snap.daily)) : null;
    const stepsKcal = sum(steps, (x) => x.kcal || 0);
    const expenditure = hb === null ? null : hb + stepsKcal;

    let balance = null;
    if (complete.length) {
      const consumed = Math.round(sum(complete, (d) => d.kcal));
      const plan = complete.every((d) => d.snap) ? Math.round(sum(complete, (d) => d.snap.kcal)) : null;
      const spent = hasDaily(complete) ? Math.round(sum(complete, (d) => d.snap.daily)) + sum(complete, (d) => d.steps) : null;
      balance = { days: complete.length, full: complete.length === days.length, consumed, planned: plan, vsPlan: plan === null ? null : consumed - plan, spent, gap: spent === null ? null : consumed - spent };
    }

    const w = weekWeights(data, start), prev = weekWeights(data, U.addDays(start, -7));
    const goals = store.weekGoals(start);
    const cardio = store.cardioWeek(start).total, stepsTotal = sum(steps, (x) => x.steps);
    const pct = (v, g) => (g ? Math.round((v / g) * 100) : null);
    const adherence = data.profile && MC.adherence.weeks(data).includes(start) ? MC.adherence.evaluateWeek(data, start, today) : null;
    return {
      start, end, current, days, planned, cycleDays: days.length, cycleFrom: from > start ? from : null,
      registeredDays: days.filter((d) => d.registered).length,
      registered: days.some((d) => d.registered) ? Math.round(sum(days, (d) => d.kcal)) : null,
      macros: days.some((d) => d.eaten.count) ? Object.fromEntries(['p', 'c', 'f'].map((k) => [k, sum(days, (d) => d.eaten[k])])) : null,
      meals: sum(days, (d) => d.eaten.count), substitutions: free.filter((x) => x.replaces), free: free.length, freeKcal: sum(free, (x) => x.kcal),
      balance, hb, stepsKcal, expenditure, stepsMissing: steps.some((x) => x.kcal === null),
      weight: { count: w.list.length, first: w.list[0] || null, last: w.list[w.list.length - 1] || null, avg: w.avg, previous: prev.avg, change: compare(w.avg, prev.avg) },
      strength: store.weekSessions(start),
      cardio, cardioGoal: goals.cardio, cardioPct: pct(cardio, goals.cardio),
      steps: stepsTotal, stepsGoal: goals.steps, stepsPct: pct(stepsTotal, goals.steps),
      adherence,
    };
  }

  /** Semanas com algum registro (mais recentes primeiro), incluindo a atual. */
  function weeks(data, today = U.iso()) {
    const dates = [
      ...Object.entries(data.days).filter(([, d]) => d.water.length || d.cardio.length || d.strength.length || Object.values(d.meals).some((e) => e.consumed)).map(([date]) => date),
      ...[data.freeMeals, data.steps, data.weights].flatMap((l) => (l || []).map((x) => x.date)),
      ...Object.keys(data.reports?.days || {}), ...Object.keys(data.adherence?.weeks || {}), today,
    ];
    const now = U.weekStart(today), first = data.cycle ? U.weekStart(data.cycle.start) : '';
    return [...new Set(dates.map((d) => U.weekStart(d)))].filter((w) => w <= now && w >= first).sort().reverse();
  }

  MC.report = { STABLE_KG, PERIODS, periodStart, weights, weekWeights, weeklyWeights, compare, day, week, weeks };
})(typeof window !== 'undefined' ? window : globalThis);
