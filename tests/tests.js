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
    const s = fresh(), meal = s.data.week[0][1];
    const items = MC.util.clone(meal.options[0].items);
    items[0].foodId = 'd_patinho';
    s.update((d) => { s.ensureDay(d, today).meals[meal.id] = { optionId: meal.options[0].id, items, consumed: null }; });
    ok(s.data.week[0][1].options[0].items[0].foodId === 'd_frango');
    ok(s.mealOn(today, s.data.week[0][1]).items[0].foodId === 'd_patinho');
    ok(s.mealOn('2000-01-01', s.data.week[0][1]).items[0].foodId === 'd_frango');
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
    eq(s.data.foods.length, 0); eq(s.data.week.flat().length, 0); eq(s.water(s.day(today)), 300); ok(!s.hasDemo());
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
    const meal = s.data.week[0][3];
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
  const eat = (s, date, n = 4) => s.data.week[0].slice(0, n).forEach((m) => s.setConsumed(date, m.id, true));
  const free = (s, ...dates) => s.update((d) => { d.freeMeals = dates.map((date, i) => ({ id: 'f' + i, name: 'Livre', date, kcal: 900 })); });
  const week = (s, today = '2026-03-09') => A.evaluateWeek(s.data, '2026-03-02', today);
  const fullWeek = (s) => { for (let i = 0; i < 7; i++) eat(s, MC.util.addDays('2026-03-02', i)); };

  test('adesão: semana completa = 100% e semana vazia = 0%', () => {
    const s = withProfile(); eq(week(s).score, 0); eq(week(s).missed, 28);
    fullWeek(s); eq(week(s).score, 100); eq(week(s).done, 28);
  });
  test('adesão: refeição não cumprida reduz a nota', () => {
    const s = withProfile(); fullWeek(s);
    s.data.week[0].forEach((m) => s.setConsumed('2026-03-04', m.id, false));
    eq(week(s).score, 86); // 24 de 28
  });
  test('adesão: livre dentro do limite cobre refeição e não penaliza calorias', () => {
    const s = withProfile(1); fullWeek(s);
    s.setConsumed('2026-03-04', s.data.week[0][3].id, false);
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
    s.update((d) => { d.profile.freeLimit = 7; d.profile.goal = 'gain'; d.week[0].push({ id: 'novo', name: 'Ceia', time: '22:00', options: [{ id: 'o', name: 'o', items: [] }], defaultOptionId: 'o' }); });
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

  test('biblioteca: busca sem acentos, em qualquer ordem, sem duplicar os originais', () => {
    const s = fresh(), L = MC.library;
    ok(L.size > 590);
    const hit = (q) => L.search(s.data, q).map((x) => x.food);
    ok(hit('peito de frango')[0].id === 'd_frango');
    ok(!hit('frango peito grelhado').some((f) => f.id === 't_410'));
    ok(hit('mucarela').some((f) => f.id === 't_463'));
    ok(hit('TILAPIA grelhado')[0].id === 'b_C0486E');
    ['arroz','macarrao','cuscuz','aveia','farofa','pipoca','tapioca','lentilha','grao de bico','ervilha','coxa','sobrecoxa','patinho','alcatra','carne moida','picanha','tilapia','atum','sardinha','ovo','acerola','maracuja','coco','batata doce','inhame','chuchu','leite integral','leite desnatado','leite po desnatado','requeijao','iogurte natural','pao forma','biscoito agua sal','torrada','granola','mel','pasta amendoim']
      .forEach((q) => ok(hit(q).length, `nada para ${q}`));
  });
  test('biblioteca: valores válidos em todos os alimentos e medidas em gramas', () => {
    MC.library.search(MC.seed.empty(), '').forEach(({ food: f }) => {
      ['kcal', 'p', 'c', 'f'].forEach((k) => ok(Number.isFinite(f[k]) && f[k] >= 0, f.name));
      ok(f.source, f.name);
      Object.values(f.measures).forEach((m) => ok(m.g > 0 && m.label, f.name));
    });
  });
  test('medidas caseiras são específicas de cada alimento', () => {
    const L = MC.library, oat = L.get('t_7'), rice = L.get('t_3');
    ok(oat.measures.colher.g === 15 && rice.measures.colher.g === 25);
    const r = N.calcItem({ foodId: 't_7', qty: 2, unit: 'colher' }, [oat]);
    eq(r.grams, 30); eq(r.kcal, 394 * 0.3); ok(r.estimated);
  });
  test('dados antigos (dieta única) são copiados para os sete dias, sem perdas', () => {
    const store = memory(), old = MC.seed.demo();
    old.foods.push({ id: 'f_x', name: 'Meu bolo', kcal: 300, p: 5, c: 40, f: 12, source: '', estimated: false, demo: false, measures: {} });
    const raw = JSON.stringify(old);
    store.setItem(MC.storage.META, JSON.stringify({ schema: 1, activeUserId: 'u1', users: [{ id: 'u1', name: 'Eu' }] }));
    store.setItem(MC.storage.userKey('u1'), raw);
    const s = MC.storage.createStore(store); s.load();
    ok(s.data.week.length === 7 && s.data.meals === undefined);
    s.data.week.forEach((d) => ok(JSON.stringify(d) === JSON.stringify(old.meals)));
    // O peso muda de lugar (dia → lista de pesagens); o resto de cada dia fica igual.
    const noWeight = (days) => JSON.stringify(Object.entries(days).map(([d, x]) => [d, { ...x, weight: null, weightDemo: undefined }]));
    ok(noWeight(s.data.days) === noWeight(old.days));
    const before = Object.entries(old.days).filter(([, x]) => x.weight !== null).map(([d, x]) => `${d}:${x.weight}`).sort();
    ok(before.length && s.data.weights.map((w) => `${w.date}:${w.kg}`).join() === before.join());
    ok(s.data.foods.some((f) => f.id === 'f_x'));
    ok(store.getItem('meucutting:antes-semana:u1') === raw);
    const arroz = s.data.foods.find((f) => f.id === 'd_arroz');
    ok(arroz.measures.colher.g === 25 && arroz.measures.concha.g === 100);
  });
  test('cada dia da semana é independente e a semana soma os sete', () => {
    const s = fresh();
    s.update((d) => { d.week[1][0].options[0].items[0].qty = 3; d.week[2] = []; });
    eq(s.data.week[0][0].options[0].items[0].qty, 1);
    eq(s.planned('2026-03-04').kcal, 0); // quarta
    ok(s.planned('2026-03-03').kcal > s.planned('2026-03-02').kcal);
    eq(s.plannedWeek('2026-03-02').total.kcal, [2, 3, 4, 5, 6, 7, 8].reduce((t, d) => t + s.planned(`2026-03-0${d}`).kcal, 0));
  });
  test('copiar e colar um dia: cópia independente, origem intacta', () => {
    const s = fresh();
    s.update((d) => { d.week[0][1].name = 'Almoço de segunda'; d.week[0].pop(); });
    const source = MC.util.clone(s.data.week[0]);
    s.pasteDay(source, 1);
    ok(JSON.stringify(s.data.week[0]) === JSON.stringify(source));
    ok(s.data.week[1].map((m) => m.name).join() === source.map((m) => m.name).join());
    eq(s.data.week[1].length, 3);
    ok(s.data.week[1][1].options.length === source[1].options.length);
    ok(s.data.week[1][1].options[0].id !== source[1].options[0].id);
    ok(s.data.week[1][1].defaultOptionId === s.data.week[1][1].options[0].id);
    eq(s.planned('2026-03-03').kcal, s.planned('2026-03-02').kcal);
    s.update((d) => { d.week[1][0].options[0].items[0].qty = 9; });
    eq(s.data.week[0][0].options[0].items[0].qty, 1);
  });
  test('colar refeição: nova ou no lugar de outra, com horário próprio', () => {
    const s = fresh(), lunch = MC.util.clone(s.data.week[0][1]);
    s.pasteMeal(lunch, 2, { time: '15:00', name: 'Pós-treino' });
    eq(s.data.week[2].length, 5); eq(s.data.week[0].length, 4);
    const dinner = s.data.week[2][3];
    s.pasteMeal(lunch, 2, { replaceId: dinner.id });
    eq(s.data.week[2].length, 5);
    ok(s.data.week[2][3].id === dinner.id && s.data.week[2][3].name === lunch.name);
  });
  test('colar não altera o que já foi marcado como consumido', () => {
    const s = fresh(), day = '2026-03-03';
    s.setConsumed(day, 'd_cafe', true);
    const before = s.consumed(day).kcal;
    s.pasteDay(MC.util.clone(s.data.week[0]).slice(1), 1, day);
    eq(s.consumed(day).kcal, before);
  });
  test('backup leva a dieta semanal e os alimentos da biblioteca; backup antigo é migrado', () => {
    const a = fresh(), b = fresh();
    a.update((d) => { MC.library.ensure(d, 'b_C0486E'); d.week[4][0].options[0].items.push({ id: 'z', foodId: 'b_C0486E', qty: 120, unit: 'g' }); });
    b.restore(a.exportJSON());
    ok(JSON.stringify(a.data) === JSON.stringify(b.data));
    const old = JSON.parse(a.exportJSON()); old.data = MC.seed.demo();
    b.restore(JSON.stringify(old));
    ok(b.data.week.length === 7 && b.data.week[6].length === 4);
  });

  /* ---------- Peso e relatório semanal ---------- */
  const R = MC.report;
  const weigh = (s, list) => s.update((d) => { d.weights = list.map(([date, kg], i) => ({ id: `w${i}`, date, kg, note: '' })); });

  test('média semanal usa só as pesagens existentes, de segunda a domingo', () => {
    const s = fresh();
    weigh(s, [['2026-03-02', 80], ['2026-03-05', 81], ['2026-03-08', 82], ['2026-03-09', 79]]);
    eq(R.weekWeights(s.data, '2026-03-02').avg, 81);
    eq(R.weekWeights(s.data, '2026-03-09').avg, 79);
    ok(R.weekWeights(s.data, '2026-03-16').avg === null);
  });
  test('comparação: diferença, percentual, tendência e semana sem vizinha', () => {
    eq(R.compare(79, 80).diff, -1); eq(R.compare(79, 80).pct, -1.25);
    ok(R.compare(79, 80).trend === 'loss' && R.compare(81, 80).trend === 'gain' && R.compare(80.1, 80).trend === 'stable' && R.compare(80.2, 80).trend === 'gain');
    ok(R.compare(null, 80) === null && R.compare(80, null) === null);
    const s = fresh();
    weigh(s, [['2026-03-02', 80], ['2026-03-16', 78]]);
    ok(R.weeklyWeights(s.data).every((w) => w.change === null));
  });
  test('períodos do gráfico', () => {
    ok(R.periodStart('7d', '2026-03-10') === '2026-03-04');
    ok(R.periodStart('30d', '2026-03-10') === '2026-02-09');
    ok(R.periodStart('6m', '2026-08-31') === '2026-02-28');
    ok(R.periodStart('1a', '2028-02-29') === '2027-02-28');
    ok(R.periodStart('tudo', '2026-03-10') === '');
  });
  test('relatório: planejado não vira consumido; sem registros os dados ficam incompletos', () => {
    const s = fresh(), monday = MC.util.weekStart(MC.util.iso());
    s.update((d) => { d.days = {}; d.freeMeals = []; });
    const r = R.week(s, monday);
    ok(r.planned > 0 && r.registered === null && r.macros === null && r.balance === null && r.meals === 0);
  });
  test('relatório: semana completa calcula déficit; passos somam e cardio não', () => {
    const s = fresh(), U = MC.util, today = U.iso(), monday = U.weekStart(today), sunday = U.addDays(monday, 6);
    s.update((d) => {
      d.energy = { sex: 'm', weight: 80, height: 180, age: 30, activity: 1.55 };
      d.reports = undefined; d.days = {}; d.freeMeals = [];
    });
    const daily = MC.nutrition.energy(s.data.energy).daily;
    for (let i = 0; i < 7; i++) s.mealsFor(U.addDays(monday, i)).forEach((m) => s.setConsumed(U.addDays(monday, i), m.id, true));
    s.update((d) => {
      d.steps = [{ id: 's', date: monday, steps: 10000, weight: 80 }];
      s.ensureDay(d, monday).cardio.push({ id: 'c', type: 'Corrida', minutes: 60, kcal: 500 });
    });
    const r = R.week(s, monday, sunday);
    ok(r.balance.full && r.balance.days === 7);
    eq(r.hb, Math.round(daily * 7));
    eq(r.expenditure, r.hb + r.stepsKcal); ok(r.stepsKcal > 0);
    eq(r.balance.gap, r.balance.consumed - r.expenditure);
    eq(r.balance.vsPlan, 0);
    eq(r.cardio, 60);
  });
  test('relatório antigo não muda quando a dieta, o gasto e as metas mudam depois', () => {
    const s = fresh(), U = MC.util, monday = U.weekStart(U.iso()), last = U.addDays(monday, -7);
    s.update((d) => {
      d.energy = { sex: 'm', weight: 80, height: 180, age: 30, activity: 1.55 };
      d.weekGoals = { [last]: { cardio: 150, steps: 50000 } };
      d.reports = { since: last, days: {} };
    });
    const before = R.week(s, last);
    s.update((d) => { d.week = d.week.map(() => []); d.energy.weight = 120; });
    s.setWeekGoal('cardio', 999);
    const after = R.week(s, last);
    ok(before.planned > 0 && before.hb > 0);
    eq(after.planned, before.planned); eq(after.hb, before.hb); eq(after.cardioGoal, 150); eq(after.stepsGoal, 50000);
    eq(R.week(s, monday).cardioGoal, 999);
    ok(R.weeks(s.data).includes(last));
  });
  test('semana anterior ao recurso não é recalculada com o plano atual', () => {
    const s = fresh(), r = R.week(s, '2020-01-06');
    ok(r.planned === null && r.hb === null && r.expenditure === null);
  });
  test('backup leva pesagens e relatórios; backup antigo é migrado; dados inválidos são recusados', () => {
    const a = fresh(), b = fresh();
    weigh(a, [['2026-03-02', 80], ['2026-03-02', 80.4]]);
    b.restore(a.exportJSON());
    ok(JSON.stringify(a.data.weights) === JSON.stringify(b.data.weights) && JSON.stringify(a.data.reports) === JSON.stringify(b.data.reports));
    const bad = JSON.parse(a.exportJSON()); bad.data.weights[0].date = 'ontem';
    let failed = false; try { b.restore(JSON.stringify(bad)); } catch { failed = true; }
    ok(failed && b.data.weights.length === 2);
    const old = JSON.parse(a.exportJSON()); old.data = MC.seed.demo();
    const n = Object.values(old.data.days).filter((x) => x.weight !== null).length;
    b.restore(JSON.stringify(old));
    eq(b.data.weights.length, n);
  });

  /* ---------- Substituição, pet, fases e cores ---------- */
  {
  const P = MC.pet, F = MC.phases, U = MC.util;
  /** Semana de 02/03/2026 (segunda), perfil desde esse dia, 4 refeições por dia, nada registrado. */
  const clean = () => {
    const s = fresh();
    s.update((d) => { d.days = {}; d.freeMeals = []; d.weights = []; d.profile = { name: 'T', goal: 'lose', freeLimit: 2, since: '2026-03-02' }; d.goals.demo = true; });
    return s;
  };
  const eat = (s, date, n) => s.mealsFor(date).slice(0, n).forEach((m) => s.setConsumed(date, m.id, true));
  const swap = (s, date, i, kcal = 850, id = `s${date}${i}`) => {
    const m = s.mealsFor(date)[i];
    s.saveFree({ id, name: 'Hambúrguer', date, kcal, replaces: { mealId: m.id, mealName: m.name, kcal: s.mealOn(date, m).total.kcal } });
    return m;
  };
  const dayOf = (s, date, today = '2026-03-09') => A.evaluateWeek(s.data, U.weekStart(date), today).days[U.weekday(date)];

  test('substituição: a livre conta como cumprida e como consumo; a planejada não', () => {
    const s = clean(), d = '2026-03-02';
    eat(s, d, 4);
    const all = s.consumed(d).kcal;
    const meal = swap(s, d, 3);
    const planned = s.data.days[d].meals[meal.id].consumed.total.kcal;
    eq(s.consumed(d).kcal, all - planned);
    eq(s.intake(d).kcal, all - planned + 850);
    eq(s.intake(d).count, 4);
    eq(dayOf(s, d).score, 100);
    ok(s.data.week[0].length === 4);
    s.update((x) => { delete x.freeMeals[0].replaces; });
    eq(s.consumed(d).kcal, all);
  });
  test('substituição: não marca a refeição substituída nem substitui duas vezes', () => {
    const s = clean(), d = '2026-03-02', meal = swap(s, d, 0);
    let a = false, b = false;
    try { s.setConsumed(d, meal.id, true); } catch { a = true; }
    try { swap(s, d, 0, 500, 'outra'); } catch { b = true; }
    ok(a && b && s.data.freeMeals.length === 1);
  });
  test('substituição não cobre uma segunda refeição; a avulsa continua cobrindo', () => {
    const s = clean(), d = '2026-03-02';
    swap(s, d, 0);
    let x = dayOf(s, d);
    ok(x.meals.filter((m) => m.state === 'done').length === 1 && x.meals.filter((m) => m.state === 'missed').length === 3);
    eq(x.score, 25);
    s.saveFree({ id: 'solta', name: 'Pizza', date: d, kcal: 600 });
    x = dayOf(s, d);
    eq(x.meals.filter((m) => m.state === 'covered').length, 1);
  });
  test('pet: 80% ganha o dia, 75% não; hoje não conta; recorde fica', () => {
    const s = clean();
    s.update((d) => { d.week = d.week.map((l) => [...l, { ...U.clone(l[0]), id: 'quinta_ref', name: 'Ceia' }]); }); // 5 refeições
    eat(s, '2026-03-02', 5); eat(s, '2026-03-03', 4); eat(s, '2026-03-04', 5);
    let p = P.status(s.data, '2026-03-05');
    ok(p.current === 3 && p.best === 3 && p.total === 3);
    eat(s, '2026-03-05', 2);
    eq(P.status(s.data, '2026-03-05').current, 3); // hoje ainda não interrompe
    s.syncPet('2026-03-05');
    p = P.status(s.data, '2026-03-06');
    ok(p.current === 0 && p.best === 3 && p.total === 3 && p.mood === 'cheer');
    eat(s, '2026-03-06', 4);
    ok(P.status(s.data, '2026-03-07').current === 1 && P.status(s.data, '2026-03-07').mood === 'party');
  });
  test('pet: recompensas em 7 dias são permanentes, mesmo se o registro mudar', () => {
    const s = clean();
    for (let i = 0; i < 7; i++) eat(s, U.addDays('2026-03-02', i), 4);
    s.syncPet('2026-03-09');
    eq(s.data.pet.best, 7); ok(s.data.pet.unlocked.join() === '7');
    s.update((d) => { d.days = {}; });
    s.syncPet('2026-03-12');
    const p = P.status(s.data, '2026-03-12');
    ok(p.current === 0 && p.best === 7 && p.unlocked.length === 1 && p.next.days === 15);
  });
  test('fases: duração inclui os dois dias; datas planejadas podem coincidir', () => {
    eq(F.length('2026-03-02', '2026-03-29'), 28);
    ok(F.endFor('2026-03-02', 28) === '2026-03-29');
    const p = F.progress({ start: '2026-03-02', end: '2026-03-11' }, '2026-03-04');
    ok(p.elapsed === 3 && p.left === 7 && p.pct === 30);
    F.check({ phases: [{ id: 'a', name: 'A', start: '2026-03-02', end: '2026-03-11', closedAt: null }] }, { id: 'b', start: '2026-03-11', end: '2026-03-20' });
  });
  test('fase: relatório guardado não muda com dieta, meta, gasto e perfil novos', () => {
    const s = clean();
    s.update((d) => {
      d.energy = { sex: 'm', weight: 80, height: 180, age: 30, activity: 1.55 };
      d.reports = { since: '2026-03-02', days: {} };
      d.weekGoals = { '2026-03-02': { cardio: 140, steps: 70000 } };
      d.weights = [{ id: 'a', date: '2026-03-02', kg: 80, note: '' }, { id: 'b', date: '2026-03-08', kg: 79, note: '' }];
      d.phases = [{ id: 'f', name: 'Cut', type: 'cutting', start: '2026-03-02', end: '2026-03-08', startWeight: null, goalWeight: 75, objective: '', notes: '', closedAt: null, startedAt: '2026-03-02', plannedStart: '2026-03-02' }];
    });
    eat(s, '2026-03-02', 4);
    F.sync(s, '2026-03-09');
    const f = s.data.phases[0], saved = JSON.stringify(f.report);
    ok(f.closedAt === '2026-03-08' && f.report.days === 7);
    eq(f.report.weight.diff, -1); eq(f.report.activity.cardioTarget.goal, 140); eq(f.report.food.completeDays, 1);
    ok(f.report.food.plannedKcal > 0 && f.report.food.consumedKcal > 0 && f.report.energy.gapDays === 1);
    s.update((d) => { d.week = d.week.map(() => []); d.energy.weight = 130; d.goals.kcal = 900; d.weekGoals = {}; d.profile.freeLimit = 9; });
    ok(JSON.stringify(s.data.phases[0].report) === saved);
    const again = F.report(s, s.data.phases[0], '2026-03-08', '2026-03-20');
    eq(again.food.plannedKcal, f.report.food.plannedKcal);
  });
  test('backup leva substituições, pet e fases', () => {
    const a = clean(), b = fresh();
    swap(a, '2026-03-02', 1);
    a.update((d) => { d.pet = { name: 'Brutus', best: 9, unlocked: [7] }; d.phases = [{ id: 'f', name: 'Bulk', type: 'bulking', start: '2026-03-02', end: '2026-04-02', startWeight: 70, goalWeight: null, objective: 'x', notes: '', closedAt: null, startedAt: null, plannedStart: '2026-03-02' }]; });
    b.restore(a.exportJSON());
    ok(['freeMeals', 'pet', 'phases'].every((k) => JSON.stringify(a.data[k]) === JSON.stringify(b.data[k])));
  });
  test('cores: um azul por aba, clareando em ordem e legível; redistribui com mais abas', () => {
    const T = MC.theme, lum = (h) => T.contrast(h, '#000000');
    [6, 9, 10, 12].forEach((n) => {
      const c = T.palette(n);
      eq(new Set(c.map((x) => x.ink)).size, n);
      ok(c.every((x, i) => !i || (lum(x.ink) > lum(c[i - 1].ink) && lum(x.fill) > lum(c[i - 1].fill))), 'ordem');
      ok(c.every((x) => T.contrast(x.ink, '#282c34') >= 4.3 && T.contrast(x.ink, '#1f2228') >= 4.5 && T.contrast(x.fill, x.on) >= 4.5), 'contraste');
    });
    ok(T.palette(9)[4].ink !== T.palette(10)[4].ink);
  });

  }

  /* ---------- Ciclos ---------- */
  {
    const C = MC.cycles, U = MC.util, F = MC.phases, R = MC.report;
    const today = U.iso(), ago = (n) => U.addDays(today, -n);
    const phase = (id, extra = {}) => ({ id, name: id, type: 'cutting', start: today, end: U.addDays(today, 55), startWeight: null, goalWeight: null, objective: '', notes: '', closedAt: null, startedAt: null, plannedStart: today, ...extra });
    /** Histórico de 20 dias: refeições, treino, cardio, água, passos, peso e uma livre. */
    const history = () => {
      const s = fresh();
      s.update((d) => { d.days = {}; d.freeMeals = []; d.weights = []; d.steps = []; d.reports = { since: ago(20), days: {} }; d.profile = { name: 'T', goal: 'lose', freeLimit: 2, since: ago(20) }; d.phases = [phase('um'), phase('dois')]; d.pet = { name: 'Brutus', best: 0, unlocked: [] }; });
      for (let n = 20; n >= 0; n--) s.mealsFor(ago(n)).forEach((m) => s.setConsumed(ago(n), m.id, true));
      s.update((d) => {
        const day = s.ensureDay(d, ago(3));
        day.cardio.push({ id: 'c', type: 'Corrida', minutes: 30, kcal: 100 });
        day.strength.push({ id: 't', name: 'Peito', muscles: 'Peito', notes: '' });
        day.water.push({ id: 'a', ml: 500, time: '08:00' });
        d.steps = [{ id: 'p', date: ago(2), steps: 9000, weight: 80 }];
        d.weights = [{ id: 'w1', date: ago(15), kg: 82, note: '' }, { id: 'w2', date: ago(1), kg: 80, note: '' }];
        d.freeMeals = [{ id: 'l', name: 'Pizza', date: ago(4), kcal: 700 }];
      });
      s.syncAdherence();
      return s;
    };
    const all = (data) => [data, ...(data.archives || [])];
    const total = (data, fn) => all(data).reduce((sum, d) => sum + fn(d), 0);
    const meals = (d) => Object.values(d.days).reduce((s, x) => s + Object.values(x.meals).filter((e) => e.consumed).length, 0);

    test('criar uma fase não a inicia nem arquiva nada', () => {
      const s = history();
      F.sync(s);
      ok(!C.active(s.data) && !s.data.archives && s.data.phases.every((f) => !f.startedAt && !f.closedAt));
    });
    test('iniciar: move o acompanhamento para o arquivo, sem apagar nem duplicar', () => {
      const s = history();
      const before = JSON.parse(JSON.stringify(s.data)), n = meals(before);
      C.start(s, 'um', { weight: 79.5, keepToday: false });
      const d = s.data, a = d.archives[0];
      ok(d.archives.length === 1 && a.phaseId === null && a.to === today);
      eq(meals(d), 0); eq(total(d, meals), n);
      eq(d.weights.length, 1); ok(d.weights[0].kg === 79.5 && d.weights[0].date === today);
      ok(a.weights.length === 2 && a.freeMeals.length === 1 && a.steps.length === 1 && !d.freeMeals.length && !d.steps.length && !Object.keys(d.days).length);
      eq(a.pet.best, 21);
      const p = MC.pet.status(d);
      ok(p.current === 0 && p.best === 0 && p.name === 'Brutus' && d.profile.since === today);
      ok(['foods', 'week', 'goals', 'energy'].every((k) => JSON.stringify(d[k]) === JSON.stringify(before[k])) && d.profile.name === 'T');
      ok(d.phases[0].startedAt === today && d.phases[0].end === U.addDays(today, 55) && C.active(d).id === 'um');
    });
    test('iniciar mantendo hoje: os registros de hoje ficam no ciclo novo', () => {
      const s = history(), n = meals(s.data);
      C.start(s, 'um');
      eq(meals(s.data), s.mealsFor(today).length); eq(total(s.data, meals), n);
      eq(s.data.archives[0].to === ago(1) ? 1 : 0, 1);
    });
    test('segunda fase: encerra a ativa e cada ciclo fica com os seus registros', () => {
      const s = history();
      C.start(s, 'um', { weight: 80, keepToday: false });
      s.update((d) => { d.phases[0].startedAt = d.phases[0].start = ago(2); d.cycle.start = ago(2); d.weights[0].date = ago(2); d.profile.since = ago(2); d.reports.since = ago(2); });
      s.mealsFor(ago(1)).forEach((m) => s.setConsumed(ago(1), m.id, true));
      C.start(s, 'dois', { weight: 78 });
      const d = s.data, um = d.phases[0], a = d.archives.find((x) => x.phaseId === 'um');
      ok(um.closedAt === ago(1) && um.archiveId === a.id && C.active(d).id === 'dois' && d.phases.filter((f) => f.startedAt && !f.closedAt).length === 1);
      ok(a.weights.length === 1 && a.weights[0].kg === 80 && d.weights.length === 1 && d.weights[0].kg === 78);
      eq(um.report.food.consumedKcal > 0 ? 1 : 0, 1); eq(um.report.weight.end, 80);
    });
    test('datas arquivadas não aceitam registros novos; a dieta continua editável', () => {
      const s = history();
      C.start(s, 'um');
      let failed = false;
      try { s.update((d) => { d.weights.push({ id: 'x', date: ago(5), kg: 70, note: '' }); }); } catch { failed = true; }
      ok(failed && !s.data.weights.some((w) => w.id === 'x'));
      s.update((d) => { d.week[0][0].name = 'Café reforçado'; });
      eq(s.data.week[0][0].name === 'Café reforçado' ? 1 : 0, 1);
    });
    test('histórico arquivado: relatório semanal e aderência consultáveis; o novo não mistura', () => {
      const s = history();
      C.start(s, 'um', { keepToday: false });
      const a = s.data.archives[0], view = C.view(s, a), last = U.weekStart(ago(7));
      const old = R.week(view, last, C.viewToday(a));
      ok(old.meals > 0 && old.planned > 0 && old.adherence.score !== null);
      const now = R.week(s, U.weekStart(today));
      ok(now.meals === 0 && now.registered === null && now.strength === 0 && now.cardio === 0 && now.steps === 0);
      ok(R.weeks(s.data).length === 1);
    });
    test('backup com várias fases e arquivos vai e volta; backup antigo continua aceito', () => {
      const s = history(), b = fresh();
      C.start(s, 'um', { keepToday: false });
      C.start(s, 'dois');
      b.restore(s.exportJSON());
      ok(['phases', 'archives', 'cycle', 'days', 'weights', 'pet'].every((k) => JSON.stringify(b.data[k]) === JSON.stringify(s.data[k])));
      const bad = JSON.parse(s.exportJSON()); bad.data.archives[0].weights[0].kg = 'x';
      let failed = false; try { b.restore(JSON.stringify(bad)); } catch { failed = true; }
      ok(failed);
      const old = JSON.parse(history().exportJSON());
      old.data.phases = [{ id: 'v', name: 'Antiga', type: 'cutting', start: ago(10), end: U.addDays(today, 10), startWeight: null, goalWeight: null, objective: '', notes: '', closedAt: null }];
      b.restore(JSON.stringify(old));
      ok(b.data.phases[0].startedAt === ago(10) && !b.data.archives);
    });
  }

  root.MC_TEST_RESULTS = results;
})(typeof window !== 'undefined' ? window : globalThis);
