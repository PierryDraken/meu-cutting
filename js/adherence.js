/** Adesão semanal à dieta — regras puras (sem tela).
 *
 *  ADESÃO = % de refeições cumpridas − 5 por dia fora da meta calórica − 10 por refeição livre acima do limite
 *  (sempre entre 0 e 100). A mesma conta vale para a semana e para um único dia (usado pelo pet).
 *  Uma refeição livre que SUBSTITUI uma refeição planejada conta como refeição cumprida.
 *
 *  O que valia em cada dia (refeições planejadas e meta) e em cada semana (limite e objetivo)
 *  fica guardado em data.adherence, para mudanças futuras não reescreverem o passado. */
(function (root) {
  const MC = root.MC;
  const U = MC.util;
  const RULES = { tolerance: 0.05, offDay: 5, extraFree: 10 };
  const GOALS = { lose: 'Perder peso (déficit calórico)', gain: 'Ganhar massa muscular (superávit calórico)', maintain: 'Manter o peso (manutenção)' };

  const planNow = (data, date) => [...(data.week ? data.week[U.weekday(date)] : data.meals)].sort((a, b) => a.time.localeCompare(b.time)).map((m) => ({ id: m.id, name: m.name, time: m.time }));
  const dayNow = (data, date) => ({ meals: planNow(data, date), kcalGoal: data.goals.demo ? null : data.goals.kcal });
  const weekNow = (data) => ({ limit: data.profile.freeLimit, goal: data.profile.goal });

  /** Substituições da data: {id da refeição planejada: refeição livre}. */
  function replacements(data, date) {
    const out = {};
    (data.freeMeals || []).forEach((x) => { if (x.date === date && x.replaces) out[x.replaces.mealId] = x; });
    return out;
  }

  /** A fórmula da adesão. null quando não há refeição a avaliar. */
  function score(done, missed, offDays, extra) {
    if (!(done + missed)) return null;
    return Math.max(0, Math.min(100, Math.round((done / (done + missed)) * 100) - offDays * RULES.offDay - extra * RULES.extraFree));
  }

  /** Atualiza as "fotografias". Dias e semanas passados só são preenchidos se faltarem. */
  function snapshot(data, today) {
    if (!data.profile) return;
    const a = (data.adherence = data.adherence || { days: {}, weeks: {} });
    const thisWeek = U.weekStart(today);
    let date = data.profile.since;
    for (let i = 0; date <= today && i < 3700; i++, date = U.addDays(date, 1)) {
      if (date === today || !a.days[date]) a.days[date] = dayNow(data, date);
      const week = U.weekStart(date);
      if (week === thisWeek || !a.weeks[week]) a.weeks[week] = weekNow(data);
    }
  }

  /** Semanas com acompanhamento, da mais recente para a mais antiga. */
  const weeks = (data) => Object.keys(data.adherence?.weeks || {}).sort().reverse();

  function evaluateWeek(data, start, today) {
    const { since } = data.profile;
    const config = data.adherence?.weeks[start] || weekNow(data);
    const end = U.addDays(start, 6);
    const free = (data.freeMeals || []).filter((x) => x.date >= start && x.date <= end).sort((a, b) => a.date.localeCompare(b.date));
    const allowed = free.slice(0, config.limit), extra = free.slice(config.limit);
    const sumOn = (list, date) => list.filter((x) => x.date === date).reduce((s, x) => s + x.kcal, 0);
    const total = { done: 0, missed: 0, pending: 0, covered: 0, offDays: 0, intake: 0, target: 0, targetDays: 0 };

    const days = Array.from({ length: 7 }, (_, i) => {
      const date = U.addDays(start, i);
      const counted = date >= since && date <= today;
      const future = date > today;
      const snap = data.adherence?.days[date];
      const records = data.days[date]?.meals || {};
      const replaced = replacements(data, date);
      // A refeição substituída não conta como consumida: quem entra nas calorias é a livre.
      const eaten = Object.entries(records).filter(([id, e]) => e.consumed && !replaced[id]).map(([, e]) => e);
      const consumed = eaten.reduce((s, e) => s + e.consumed.total.kcal, 0);
      const freeHere = free.filter((x) => x.date === date).length;
      // Cada refeição livre dentro do limite cobre uma refeição não marcada do mesmo dia.
      const list = date < since ? [] : (snap?.meals || planNow(data, date));
      const substitutes = new Set(list.map((m) => replaced[m.id]?.id).filter(Boolean));
      let cover = allowed.filter((x) => x.date === date && !substitutes.has(x.id)).length;
      const meals = list.map((m) => {
        let state;
        if (replaced[m.id]) state = future ? 'future' : 'done';
        else if (records[m.id]?.consumed) state = 'done';
        else if (future) state = 'future';
        else if (cover > 0) { cover--; state = 'covered'; }
        else state = date === today ? 'pending' : 'missed';
        return { ...m, state, ...(replaced[m.id] ? { replacedBy: replaced[m.id].name } : {}) };
      });
      const count = (s) => meals.filter((m) => m.state === s).length;
      if (counted) ['done', 'missed', 'pending', 'covered'].forEach((s) => (total[s] += count(s)));

      const goal = counted ? snap?.kcalGoal ?? (snap ? null : dayNow(data, date).kcalGoal) : null;
      const registered = eaten.length || freeHere;
      const actual = consumed + sumOn(free, date);
      let off = null;
      if (goal && registered) {
        const over = consumed + sumOn(extra, date) > goal * (1 + RULES.tolerance); // livres permitidas não contam
        const under = date < today && actual < goal * (1 - RULES.tolerance);
        if (over && config.goal !== 'gain') off = 'over';
        else if (under && config.goal !== 'lose') off = 'under';
        if (off) total.offDays++;
        total.intake += actual; total.target += goal; total.targetDays++;
      }
      const status = date < since ? 'off' : future ? 'future' : count('missed') || count('pending') ? 'pending' : meals.length ? 'complete' : 'empty';
      const daily = counted ? score(count('done'), count('missed') + count('pending'), off ? 1 : 0, extra.filter((x) => x.date === date).length) : null;
      return { date, meals, status, off, goal, actual, free: freeHere, score: daily };
    });

    const base = total.done + total.missed;
    const mealScore = base ? Math.round((total.done / base) * 100) : null;
    const penaltyGoal = total.offDays * RULES.offDay;
    const penaltyFree = extra.length * RULES.extraFree;
    const final = score(total.done, total.missed, total.offDays, extra.length);
    return { start, end, days, ...total, free: free.length, limit: config.limit, goal: config.goal, extra: extra.length, mealScore, penaltyGoal, penaltyFree, score: final };
  }

  MC.adherence = { RULES, GOALS, snapshot, weeks, evaluateWeek, replacements, score };
})(typeof window !== 'undefined' ? window : globalThis);
