/** Testes dos cálculos e do armazenamento. Rodam no navegador (tests.html) ou: node tests/run.js */
(function (root) {
  const MC = root.MC;
  const N = MC.nutrition;
  const results = [];
  const test = (name, fn) => { try { fn(); results.push([true, name]); } catch (e) { results.push([false, `${name} — ${e.message}`]); } };
  const eq = (a, b, msg = '') => { if (Math.abs(a - b) > 1e-6) throw new Error(`${msg} esperado ${b}, obtido ${a}`); };
  const ok = (c, msg) => { if (!c) throw new Error(msg || 'condição falsa'); };
  const throws = (fn) => { try { fn(); } catch { return; } throw new Error('deveria ter falhado'); };
  const memory = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), key: (i) => [...m.keys()][i], get length() { return m.size; } };
  };
  const fresh = () => { const s = MC.storage.createStore(memory()); s.load(); return s; };
  const today = MC.util.iso();
  const foods = MC.seed.demo().foods;

  test('gramas: 150 g de frango = 238,5 kcal e 48 g de proteína', () => {
    const r = N.calcItem({ foodId: 'd_frango', qty: 150, unit: 'g' }, foods);
    eq(r.kcal, 238.5); eq(r.p, 48); ok(!r.estimated);
  });
  test('colher, concha e unidade convertem para gramas e marcam estimativa', () => {
    eq(N.calcItem({ foodId: 'd_arroz', qty: 5, unit: 'colher' }, foods).grams, 125);
    eq(N.calcItem({ foodId: 'd_feijao', qty: 1, unit: 'concha' }, foods).kcal, 60.8);
    const ovo = N.calcItem({ foodId: 'd_ovo', qty: 2, unit: 'un' }, foods);
    eq(ovo.kcal, 146); ok(ovo.estimated);
  });
  test('medida não cadastrada é inválida, nunca inventada', () => ok(N.calcItem({ foodId: 'd_frango', qty: 1, unit: 'concha' }, foods).invalid));
  test('equivalência por calorias arredonda para gramas inteiros', () => {
    eq(N.equivalentQty(238.5, foods.find((f) => f.id === 'd_patinho'), 'g', 'kcal'), 109);
    ok(N.equivalentQty(10, foods.find((f) => f.id === 'd_frango'), 'g', 'c') === null);
  });
  test('refeição consumida não muda quando o alimento é editado', () => {
    const s = fresh();
    s.setConsumed(today, 'd_almoco', true);
    const before = s.consumed(today).kcal;
    s.update((d) => { d.foods.find((f) => f.id === 'd_frango').kcal = 500; });
    eq(s.consumed(today).kcal, before);
  });
  test('troca do dia não altera o plano nem outros dias', () => {
    const s = fresh(), meal = s.data.meals[1];
    const items = MC.util.clone(meal.options[0].items);
    items[0].foodId = 'd_patinho';
    s.update((d) => { s.ensureDay(d, today).meals[meal.id] = { optionId: meal.options[0].id, items, consumed: null }; });
    ok(s.data.meals[1].options[0].items[0].foodId === 'd_frango');
    ok(s.mealOn(today, s.data.meals[1]).items[0].foodId === 'd_patinho');
    ok(s.mealOn('2000-01-01', s.data.meals[1]).items[0].foodId === 'd_frango');
  });
  test('backup e restauração preservam tudo', () => {
    const a = fresh(), b = fresh();
    a.update((d) => { d.goals.kcal = 1777; });
    b.restore(a.exportJSON());
    ok(JSON.stringify(a.data) === JSON.stringify(b.data));
  });
  test('backup inválido é recusado sem alterar os dados', () => {
    const s = fresh(), before = JSON.stringify(s.data);
    throws(() => s.restore('isto não é json'));
    throws(() => s.restore('{"app":"outro"}'));
    const bad = JSON.parse(s.exportJSON()); bad.data.foods[0].kcal = -5;
    throws(() => s.restore(JSON.stringify(bad)));
    ok(JSON.stringify(s.data) === before);
  });
  test('remover demonstração preserva o que é do usuário', () => {
    const s = fresh();
    s.update((d) => { s.ensureDay(d, today).water.push({ id: 'meu', ml: 300, time: '08:00' }); });
    s.removeDemo();
    eq(s.data.foods.length, 0); eq(s.data.meals.length, 0); eq(s.water(s.day(today)), 300); ok(!s.hasDemo());
  });
  test('média semanal considera só dias com registro', () => {
    const s = fresh();
    s.replace(MC.seed.empty());
    s.update((d) => {
      s.ensureDay(d, '2026-03-02').water.push({ id: 'a', ml: 1000, time: '08:00' });
      s.ensureDay(d, '2026-03-04').water.push({ id: 'b', ml: 2000, time: '08:00' });
    });
    eq(s.weekly()[0].water, 1500);
    ok(s.weekly()[0].start === '2026-03-02');
  });

  test('medida personalizada converte e é registrada com o nome', () => {
    const food = { id: 'f1', name: 'Granola', kcal: 400, p: 10, c: 60, f: 12, measures: { med_1: { g: 160, est: false, label: 'xícara' } } };
    const r = N.calcItem({ foodId: 'f1', qty: 1.5, unit: 'med_1' }, [food]);
    eq(r.grams, 240); eq(r.kcal, 960); eq(r.p, 24); eq(r.c, 144); eq(r.f, 28.8);
    ok(r.unitLabel === 'xícara' && !r.estimated);
    ok(N.units(food).join() === 'g,med_1');
  });
  test('nomes repetidos são detectados sem acento e sem caixa', () => ok(N.normalize('  Feijão   PRETO ') === N.normalize('feijao preto')));
  test('backup com medida personalizada é restaurado; o antigo também', () => {
    const a = fresh(), b = fresh();
    const old = a.exportJSON();
    a.update((d) => { d.foods.push({ id: 'f1', name: 'Granola', kcal: 400, p: 10, c: 60, f: 12, source: '', estimated: false, demo: false, measures: { med_1: { g: 160, est: false, label: 'xícara' } } }); });
    b.restore(a.exportJSON());
    ok(b.data.foods.find((f) => f.id === 'f1').measures.med_1.label === 'xícara');
    b.restore(old);
    ok(!b.data.foods.some((f) => f.id === 'f1'));
  });

  const person = { sex: 'm', age: 30, weight: 80, height: 175, activity: 1.2 };
  test('Harris-Benedict masculina', () => eq(N.energy(person).bmr, 1829.637));
  test('Harris-Benedict feminina', () => eq(N.energy({ sex: 'f', age: 30, weight: 60, height: 165, activity: 1.2 }).bmr, 1383.683));
  test('os cinco fatores de atividade, diário e semanal', () => {
    [1.2, 1.375, 1.55, 1.725, 1.9].forEach((activity) => {
      const r = N.energy({ ...person, activity });
      eq(r.daily, 1829.637 * activity); eq(r.weekly, 1829.637 * activity * 7);
    });
  });
  test('dados incompletos ou fora do limite não são calculados', () => {
    ok(N.energy(undefined) === null);
    ok(N.energy({ ...person, sex: null }) === null);
    ok(N.energy({ ...person, age: 12 }) === null);
    ok(N.energy({ ...person, activity: 2 }) === null);
  });
  test('semana soma cada dia e respeita a troca de um dia', () => {
    const s = fresh();
    s.replace(MC.seed.demo('2026-01-01'));
    s.update((d) => { d.days = {}; });
    const base = s.planned('2026-03-02').kcal;
    eq(s.plannedWeek('2026-03-04').total.kcal, base * 7);
    const meal = s.data.meals[3];
    s.update((d) => { s.ensureDay(d, '2026-03-05').meals[meal.id] = { optionId: meal.options[1].id, items: null, consumed: null }; });
    const delta = s.planned('2026-03-05').kcal - base;
    ok(Math.abs(delta) > 1);
    eq(s.plannedWeek('2026-03-08').total.kcal, base * 7 + delta);
    eq(s.plannedWeek('2026-03-09').total.kcal, base * 7);
  });
  test('gasto entra no backup; backup antigo continua válido', () => {
    const a = fresh(), b = fresh();
    const old = a.exportJSON();
    a.update((d) => { d.energy = { ...person }; });
    b.restore(a.exportJSON());
    eq(b.data.energy.weight, 80);
    b.restore(old);
    ok(b.data.energy === undefined);
  });

  test('refeições livres: semana de segunda a domingo, sem somar a anterior', () => {
    const s = fresh();
    ok(s.freeWeek(today).total === 0);
    s.update((d) => { d.freeMeals = [
      { id: 'a', name: 'Pizza', date: '2026-03-02', kcal: 850 },  // segunda
      { id: 'b', name: 'Bolo', date: '2026-03-08', kcal: 400 },   // domingo
      { id: 'c', name: 'Churrasco', date: '2026-03-09', kcal: 1000 }, // segunda seguinte
    ]; });
    eq(s.freeWeek('2026-03-05').total, 1250);
    eq(s.freeWeek('2026-03-09').total, 1000);
    eq(s.freeWeek('2026-03-16').total, 0);
    eq(s.data.freeMeals.length, 3);
  });
  test('refeições livres entram no backup; backup antigo continua válido', () => {
    const a = fresh(), b = fresh();
    const old = a.exportJSON();
    a.update((d) => { d.freeMeals = [{ id: 'a', name: 'Pizza', date: today, kcal: 850 }]; });
    b.restore(a.exportJSON());
    eq(b.freeWeek(today).total, 850);
    b.restore(old);
    eq(b.freeWeek(today).total, 0);
  });

  /* Adesão: perfil desde segunda 02/03/2026, 4 refeições por dia, meta 2000 kcal. */
  const A = MC.adherence;
  const withProfile = (freeLimit = 2, goal = 'lose') => {
    const s = fresh();
    s.replace(MC.seed.demo('2026-01-01'));
    s.update((d) => { d.days = {}; d.goals = { ...d.goals, kcal: 2000, demo: false }; d.profile = { name: 'T', goal, freeLimit, since: '2026-03-02' }; });
    s.syncAdherence('2026-03-02');
    return s;
  };
  const eat = (s, date, n = 4) => s.data.meals.slice(0, n).forEach((m) => s.setConsumed(date, m.id, true));
  const free = (s, ...dates) => s.update((d) => { d.freeMeals = dates.map((date, i) => ({ id: 'f' + i, name: 'Livre', date, kcal: 900 })); });
  const week = (s, today = '2026-03-09') => A.evaluateWeek(s.data, '2026-03-02', today);
  const fullWeek = (s) => { for (let i = 0; i < 7; i++) eat(s, MC.util.addDays('2026-03-02', i)); };

  test('adesão: semana completa = 100% e semana vazia = 0%', () => {
    const s = withProfile(); eq(week(s).score, 0); eq(week(s).missed, 28);
    fullWeek(s); eq(week(s).score, 100); eq(week(s).done, 28);
  });
  test('adesão: refeição não cumprida reduz a nota', () => {
    const s = withProfile(); fullWeek(s);
    s.data.meals.forEach((m) => s.setConsumed('2026-03-04', m.id, false));
    eq(week(s).score, 86); // 24 de 28
  });
  test('adesão: livre dentro do limite cobre refeição e não penaliza calorias', () => {
    const s = withProfile(1); fullWeek(s);
    s.setConsumed('2026-03-04', s.data.meals[3].id, false);
    free(s, '2026-03-04');
    const w = week(s); eq(w.covered, 1); eq(w.offDays, 0); eq(w.score, 100);
  });
  test('adesão: livre acima do limite tira 10 pontos cada', () => {
    const s = withProfile(1); fullWeek(s);
    free(s, '2026-03-02', '2026-03-03', '2026-03-04');
    const w = week(s); eq(w.extra, 2); eq(w.penaltyFree, 20); eq(w.offDays, 2, 'dias fora'); // as excedentes contam na meta
    eq(w.score, 70);
    s.update((d) => { d.adherence.weeks['2026-03-02'].limit = 3; });
    eq(week(s).score, 100);
  });
  test('adesão: meta calórica depende do objetivo', () => {
    const lose = withProfile(2, 'lose'); lose.update((d) => { d.adherence.days['2026-03-02'].kcalGoal = 1000; }); fullWeek(lose);
    eq(week(lose).offDays, 1); eq(week(lose).score, 95);
    const gain = withProfile(2, 'gain'); fullWeek(gain);
    eq(week(gain).offDays, 7); eq(week(gain).score, 65); // ~1500 kcal/dia, abaixo de 2000
  });
  test('adesão: hoje pendente e dias futuros não penalizam', () => {
    const s = withProfile(); eat(s, '2026-03-02'); eat(s, '2026-03-03', 1);
    const w = week(s, '2026-03-03'); eq(w.score, 100); eq(w.pending, 3); eq(w.missed, 0);
  });
  test('adesão: semana nova preserva a anterior, mesmo mudando limite e dieta', () => {
    const s = withProfile(2); fullWeek(s);
    s.syncAdherence('2026-03-08'); s.syncAdherence('2026-03-09');
    s.update((d) => { d.profile.freeLimit = 7; d.profile.goal = 'gain'; d.meals.push({ id: 'novo', name: 'Ceia', time: '22:00', options: [{ id: 'o', name: 'o', items: [] }], defaultOptionId: 'o' }); });
    s.syncAdherence('2026-03-10');
    const old = week(s, '2026-03-10'); eq(old.score, 100); eq(old.limit, 2); eq(old.done + old.missed, 28); ok(old.goal === 'lose');
    const now = A.evaluateWeek(s.data, '2026-03-09', '2026-03-10'); eq(now.limit, 7); eq(now.done, 0);
    ok(A.weeks(s.data).join() === '2026-03-09,2026-03-02');
  });
  test('perfil e histórico entram no backup; backup antigo continua válido', () => {
    const a = withProfile(), b = fresh(), old = fresh().exportJSON();
    b.restore(a.exportJSON());
    ok(JSON.stringify(a.data) === JSON.stringify(b.data));
    b.restore(old);
    ok(b.data.profile === undefined && b.data.adherence === undefined);
  });

  test('treinos: cada sessão conta 1; formato anterior conta 1 por dia', () => {
    const s = fresh();
    s.replace(MC.seed.empty());
    const old = (id) => ({ id, exercise: 'Supino', sets: 3, reps: 10, load: 40 });
    const log = (id) => ({ id, name: 'Pull Day', muscles: 'Costas', notes: '' });
    s.update((d) => {
      s.ensureDay(d, '2026-03-02').strength.push(old('a'), old('b'), old('c'));
      s.ensureDay(d, '2026-03-04').strength.push(log('d'), log('e'));
      s.ensureDay(d, '2026-03-09').strength.push(log('f'));
    });
    eq(s.weekSessions('2026-03-05'), 3);
    eq(s.weekSessions('2026-03-09'), 1);
    eq(s.weekly()[1].strength, 3);
  });
  test('backup com formato antigo e novo de treino é aceito', () => {
    const a = fresh(), b = fresh();
    a.update((d) => { a.ensureDay(d, today).strength.push({ id: 'o', exercise: 'Remada', sets: 3, reps: 8, load: 30 }, { id: 'n', name: 'Push', muscles: 'Peito', notes: 'x'.repeat(900) }); });
    b.restore(a.exportJSON());
    ok(JSON.stringify(a.data) === JSON.stringify(b.data));
  });

  test('passos: estimativa por registro', () => {
    eq(N.stepsKcal(10000, 70), 245);
    eq(N.stepsKcal(5000, 80), 140);
    ok(N.stepsKcal(5000, null) === null);
  });
  test('passos e cardio somam só a semana (seg–dom)', () => {
    const s = fresh(); s.replace(MC.seed.empty());
    s.update((d) => {
      d.steps = [{ id: 'a', date: '2026-03-02', steps: 10000, weight: 70 }, { id: 'b', date: '2026-03-08', steps: 5000, weight: 70 }, { id: 'c', date: '2026-03-09', steps: 9000, weight: 70 }];
      s.ensureDay(d, '2026-03-03').cardio.push({ id: 'x', type: 'Corrida', minutes: 70, km: null, kcal: null });
      s.ensureDay(d, '2026-03-07').cardio.push({ id: 'y', type: 'Esteira', minutes: 50, km: null, kcal: null });
    });
    eq(s.stepsWeek('2026-03-05').total, 15000); eq(s.stepsWeek('2026-03-05').kcal, 245 + 123);
    eq(s.stepsWeek('2026-03-09').total, 9000); eq(s.cardioWeek('2026-03-05').total, 120); eq(s.cardioWeek('2026-03-09').total, 0);
  });
  test('meta semanal vale daqui para a frente e entra no backup', () => {
    const s = fresh(), b = fresh(), old = fresh().exportJSON();
    s.setWeekGoal('cardio', 200, '2026-03-02'); s.setWeekGoal('steps', 25000, '2026-03-04'); s.setWeekGoal('cardio', 300, '2026-03-11');
    eq(s.weekGoals('2026-03-02').cardio, 200); eq(s.weekGoals('2026-03-16').cardio, 300); eq(s.weekGoals('2026-03-16').steps, 25000);
    ok(s.weekGoals('2026-02-23').cardio === null);
    b.restore(s.exportJSON()); eq(b.weekGoals('2026-03-02').steps, 25000);
    b.restore(old); ok(b.data.weekGoals === undefined && b.data.steps === undefined);
  });

  root.MC_TEST_RESULTS = results;
})(typeof window !== 'undefined' ? window : globalThis);
