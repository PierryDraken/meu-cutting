/** Mascote: sequência de dias com pelo menos 80% de adesão. Só regras (sem tela).
 *
 *  A nota de cada dia é a mesma adesão do Meu Perfil, aplicada a um dia.
 *  Só dias encerrados contam. Dia sem nenhuma refeição a avaliar não soma nem interrompe.
 *  Recorde e recompensas ficam guardados e nunca diminuem. */
(function (root) {
  const MC = root.MC;
  const U = MC.util;
  const GOAL = 80;
  const REWARDS = [
    { days: 7, key: 'pose', name: 'Pose de campeão' },
    { days: 15, key: 'band', name: 'Faixa de treino' },
    { days: 30, key: 'skin', name: 'Novo visual: pelagem gelo' },
    { days: 60, key: 'cape', name: 'Evolução: capa de atleta' },
    { days: 100, key: 'crown', name: 'Coroa e comemoração especial' },
  ];

  /** Dias encerrados desde a criação do perfil, com a nota de cada um. */
  function days(data, today) {
    if (!data.profile) return [];
    const out = [];
    for (let week = U.weekStart(data.profile.since), i = 0; week < today && i < 600; i++, week = U.addDays(week, 7)) {
      MC.adherence.evaluateWeek(data, week, today).days.forEach((d) => { if (d.date >= data.profile.since && d.date < today) out.push({ date: d.date, score: d.score }); });
    }
    return out;
  }

  function status(data, today = U.iso()) {
    let current = 0, run = 0, total = 0, computed = 0, last = null;
    days(data, today).forEach((d) => {
      if (d.score === null) return;
      last = d;
      if (d.score >= GOAL) { run++; total++; computed = Math.max(computed, run); } else run = 0;
    });
    current = run;
    const best = Math.max(computed, data.pet?.best || 0);
    const unlocked = REWARDS.filter((r) => best >= r.days || data.pet?.unlocked.includes(r.days));
    const next = REWARDS.find((r) => !unlocked.includes(r)) || null;
    const yesterday = last && last.date === U.addDays(today, -1) ? last : null;
    let mood = 'calm';
    if (yesterday) mood = yesterday.score >= GOAL ? 'party' : 'cheer';
    else if (!data.profile) mood = 'sleep';
    return { current, best, total, unlocked, next, mood, yesterday, name: data.pet?.name || '' };
  }

  /** Grava recorde e recompensas novas. Retorna true se algo mudou. */
  function sync(data, today) {
    if (!data.profile) return false;
    const s = status(data, today), old = data.pet || { name: '', best: 0, unlocked: [] };
    const unlocked = s.unlocked.map((r) => r.days);
    if (data.pet && s.best === old.best && unlocked.join() === old.unlocked.join()) return false;
    data.pet = { name: old.name, best: s.best, unlocked };
    return true;
  }

  MC.pet = { GOAL, REWARDS, days, status, sync };
})(typeof window !== 'undefined' ? window : globalThis);
