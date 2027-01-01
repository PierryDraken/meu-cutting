/** Persistência em LocalStorage, backup/restauração e operações sobre os dados.
 *  Multiusuário no futuro: um índice (meta) e uma chave de dados por usuário.
 *  Para trocar por um servidor, substitua apenas este arquivo. */
(function (root) {
  const MC = root.MC;
  const U = MC.util;
  const N = MC.nutrition;
  const SCHEMA = 1;
  const META = 'meucutting:meta';
  const userKey = (id) => `meucutting:user:${id}`;

  /* ---------- Validação (usada na leitura e na restauração) ---------- */
  const fail = (msg) => { throw new Error(msg); };
  const obj = (v, w) => (v && typeof v === 'object' && !Array.isArray(v) ? v : fail(`${w}: objeto esperado`));
  const arr = (v, w) => (Array.isArray(v) ? v : fail(`${w}: lista esperada`));
  const str = (v, w) => (typeof v === 'string' && v.length <= 200 ? v : fail(`${w}: texto inválido`));
  const num = (v, w) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fail(`${w}: número inválido`));
  const optNum = (v, w) => (v === null || v === undefined ? null : num(v, w));
  const unit = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : fail(`medida inválida: ${v}`));

  const items = (list, w) => arr(list, w).forEach((i) => { obj(i, w); str(i.id, w); str(i.foodId, w); num(i.qty, `${w} quantidade`); unit(i.unit); });
  const nutrients = (x, w) => N.KEYS.forEach((k) => num(x[k], `${w} ${k}`));

  /** Refeições de todos os dias (ou da dieta única, em dados antigos). */
  const planMeals = (data) => (data.week ? data.week.flat() : data.meals);

  /** Dados antigos tinham uma só dieta: ela é copiada para os sete dias.
   *  Os ids das refeições se repetem entre os dias de propósito, para o histórico continuar ligado a elas. */
  function migrateWeek(data) {
    if (data.week) return false;
    data.week = Array.from({ length: 7 }, () => U.clone(data.meals));
    delete data.meals;
    MC.library.addMeasures(data);
    return true;
  }
  /** O peso ficava dentro de cada dia (um por data): passa para a lista de pesagens. */
  function migrateWeights(data) {
    if (data.weights) return false;
    data.weights = Object.keys(data.days).sort().filter((d) => data.days[d].weight !== null && data.days[d].weight !== undefined).map((date) => {
      const day = data.days[date];
      const entry = { id: `peso_${date}`, date, kg: day.weight, note: '', ...(day.weightDemo ? { demo: true } : {}) };
      day.weight = null;
      delete day.weightDemo;
      return entry;
    });
    return true;
  }
  /** Fases antigas começavam sozinhas: as que já tinham começado seguem iniciadas. Nada é arquivado aqui. */
  function migratePhases(data) {
    const old = (data.phases || []).filter((f) => f.startedAt === undefined);
    old.forEach((f) => {
      f.plannedStart = f.start;
      f.startedAt = f.closedAt || f.start <= U.iso() ? f.start : null;
    });
    return old.length > 0;
  }
  const migrate = (data) => [migrateWeek(data), migrateWeights(data), migratePhases(data)].some(Boolean);

  /* ---------- Copiar e colar ---------- */
  /** Cópia independente de uma refeição, com a identificação pedida. */
  function adopt(meal, id) {
    const map = {};
    const options = meal.options.map((o) => {
      map[o.id] = U.uid('o');
      return { ...U.clone(o), id: map[o.id], items: o.items.map((i) => ({ ...i, id: U.uid('it') })) };
    });
    return { ...U.clone(meal), id, options, defaultOptionId: map[meal.defaultOptionId] || options[0].id, demo: false };
  }
  /** Trocas "só neste dia" ainda não consumidas deixam de valer quando o plano daquele dia é substituído. */
  function dropSwaps(data, weekday, ids, today) {
    Object.entries(data.days).forEach(([date, day]) => {
      if (date < today || U.weekday(date) !== weekday) return;
      ids.forEach((id) => { if (day.meals[id] && !day.meals[id].consumed) delete day.meals[id]; });
    });
  }

  /** Lança Error com mensagem legível se a estrutura não for válida. */
  function validate(data) {
    obj(data, 'dados');
    const g = obj(data.goals, 'metas');
    ['kcal', 'p', 'c', 'f', 'water', 'cardio', 'strength'].forEach((k) => num(g[k], `meta ${k}`));
    optNum(g.weight, 'meta de peso');
    arr(data.foods, 'alimentos').forEach((f) => {
      obj(f, 'alimento'); str(f.id, 'alimento'); str(f.name, 'nome do alimento'); nutrients(f, f.name);
      Object.entries(obj(f.measures, 'medidas')).forEach(([u, m]) => { unit(u); num(m && m.g, `medida de ${f.name}`); if (m.label !== undefined) str(m.label, `medida de ${f.name}`); });
    });
    if (data.week !== undefined && (!Array.isArray(data.week) || data.week.length !== 7)) fail('dieta semanal: eram esperados 7 dias');
    (data.week !== undefined ? data.week.flatMap((day) => arr(day, 'dia da dieta')) : arr(data.meals, 'refeições')).forEach((m) => {
      obj(m, 'refeição'); str(m.id, 'refeição'); str(m.name, 'nome da refeição'); str(m.time, 'horário');
      const opts = arr(m.options, 'opções');
      if (!opts.length) fail(`refeição ${m.name} sem opções`);
      opts.forEach((o) => { str(o.id, 'opção'); str(o.name, 'nome da opção'); items(o.items, 'item'); });
      str(m.defaultOptionId, 'opção padrão');
    });
    // Opcionais: pesagens e registro dos relatórios.
    if (data.weights !== undefined) {
      arr(data.weights, 'pesagens').forEach((x) => {
        obj(x, 'pesagem'); str(x.id, 'pesagem'); num(x.kg, 'peso da pesagem');
        if (typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) fail('pesagem: data inválida');
        if (typeof x.note !== 'string' || x.note.length > 500) fail('pesagem: observação inválida');
      });
    }
    if (data.reports !== undefined) {
      const r = obj(data.reports, 'relatórios');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.since)) fail('relatórios: data inválida');
      Object.entries(obj(r.days, 'relatórios')).forEach(([date, d]) => {
        obj(d, date); num(d.kcal, `planejado de ${date}`); optNum(d.daily, `gasto de ${date}`); arr(d.meals, date).forEach((id) => str(id, date));
      });
    }
    // Opcionais: passos e metas semanais (backups antigos não têm).
    if (data.steps !== undefined) {
      arr(data.steps, 'passos').forEach((x) => {
        obj(x, 'passos'); str(x.id, 'passos'); num(x.steps, 'passos'); optNum(x.weight, 'peso nos passos');
        if (typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) fail('passos: data inválida');
      });
    }
    if (data.weekGoals !== undefined) {
      Object.entries(obj(data.weekGoals, 'metas semanais')).forEach(([week, g]) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) fail('metas semanais: data inválida');
        obj(g, week); optNum(g.cardio, 'meta de cardio'); optNum(g.steps, 'meta de passos');
      });
    }
    // Opcionais: perfil e histórico de adesão.
    const isDate = (v, w) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fail(`${w}: data inválida`));
    const config = (x, w) => { num(x.limit, `${w}: limite`); if (!['lose', 'gain', 'maintain'].includes(x.goal)) fail(`${w}: objetivo inválido`); };
    if (data.profile !== undefined) {
      const p = obj(data.profile, 'perfil');
      str(p.name, 'nome do perfil'); isDate(p.since, 'perfil'); config({ limit: p.freeLimit, goal: p.goal }, 'perfil');
    }
    if (data.adherence !== undefined) {
      const a = obj(data.adherence, 'adesão');
      Object.entries(obj(a.days, 'adesão')).forEach(([date, d]) => {
        isDate(date, 'adesão'); obj(d, date); optNum(d.kcalGoal, `meta de ${date}`);
        arr(d.meals, date).forEach((m) => { obj(m, date); str(m.id, date); str(m.name, date); str(m.time, date); });
      });
      Object.entries(obj(a.weeks, 'adesão')).forEach(([date, x]) => { isDate(date, 'adesão'); config(obj(x, date), date); });
    }
    // Opcional: backups antigos não têm refeições livres.
    if (data.freeMeals !== undefined) {
      arr(data.freeMeals, 'refeições livres').forEach((x) => {
        obj(x, 'refeição livre'); str(x.id, 'refeição livre'); str(x.name, 'nome da refeição livre'); num(x.kcal, 'calorias da refeição livre');
        if (typeof x.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.date)) fail('refeição livre: data inválida');
        if (x.notes !== undefined && (typeof x.notes !== 'string' || x.notes.length > 500)) fail('refeição livre: observação inválida');
        if (x.replaces !== undefined) { const r = obj(x.replaces, 'substituição'); str(r.mealId, 'substituição'); str(r.mealName, 'substituição'); num(r.kcal, 'calorias substituídas'); }
      });
    }
    // Opcionais: mascote e fases.
    const day = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (data.pet !== undefined) {
      const p = obj(data.pet, 'pet');
      if (typeof p.name !== 'string' || p.name.length > 30) fail('pet: nome inválido');
      num(p.best, 'recorde do pet');
      arr(p.unlocked, 'recompensas').forEach((n) => num(n, 'recompensa'));
    }
    if (data.phases !== undefined) {
      arr(data.phases, 'fases').forEach((f) => {
        obj(f, 'fase'); str(f.id, 'fase'); str(f.name, 'nome da fase');
        if (!['cutting', 'bulking', 'maintain'].includes(f.type)) fail('fase: tipo inválido');
        if (!day(f.start) || !day(f.end) || f.end < f.start) fail('fase: datas inválidas');
        if (f.closedAt !== null && !day(f.closedAt)) fail('fase: data de encerramento inválida');
        optNum(f.startWeight, 'peso inicial da fase'); optNum(f.goalWeight, 'peso-meta');
        if (typeof f.objective !== 'string' || typeof f.notes !== 'string') fail('fase: texto inválido');
        if (f.startedAt !== undefined && f.startedAt !== null && !day(f.startedAt)) fail('fase: data de início efetivo inválida');
        if (f.closedAt !== null) {
          const r = obj(f.report, 'relatório da fase');
          arr(r.points, 'relatório da fase'); arr(r.weeks, 'relatório da fase');
          ['food', 'activity', 'energy', 'weight'].forEach((k) => obj(r[k], 'relatório da fase'));
        }
      });
    }
    // Opcional: ciclo atual e ciclos arquivados.
    if (data.cycle !== undefined && !day(obj(data.cycle, 'ciclo').start)) fail('ciclo: data inválida');
    if (data.archives !== undefined) {
      arr(data.archives, 'arquivos de fases').forEach((a) => {
        obj(a, 'arquivo'); str(a.id, 'arquivo');
        if (!day(a.from) || !day(a.to)) fail('arquivo de fase: datas inválidas');
        // Os registros arquivados passam pelas mesmas regras dos ativos.
        ['days', 'adherence', 'reports'].forEach((k) => obj(a[k], 'arquivo de fase'));
        validate(MC.cycles.viewData({ ...data, pet: undefined, phases: undefined, archives: undefined, cycle: undefined }, a));
      });
    }
    // Opcional: backups anteriores à calculadora não têm este campo.
    if (data.energy !== undefined) {
      const e = obj(data.energy, 'gasto energético');
      if (![null, 'm', 'f'].includes(e.sex)) fail('gasto energético: sexo inválido');
      ['age', 'weight', 'height', 'activity'].forEach((k) => optNum(e[k], `gasto energético ${k}`));
    }
    Object.entries(obj(data.days, 'histórico')).forEach(([date, d]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail(`data inválida: ${date}`);
      obj(d, date);
      Object.values(obj(d.meals, date)).forEach((e) => {
        obj(e, date);
        if (e.items) items(e.items, date);
        if (e.consumed) {
          str(e.consumed.mealName, date); str(e.consumed.optionName, date); nutrients(obj(e.consumed.total, date), date);
          arr(e.consumed.rows, date).forEach((r) => { str(r.name, date); num(r.qty, date); unit(r.unit); nutrients(r, date); });
        }
      });
      arr(d.water, date).forEach((w) => { str(w.id, date); num(w.ml, 'água'); str(w.time, date); });
      arr(d.cardio, date).forEach((c) => { str(c.id, date); str(c.type, date); num(c.minutes, 'minutos'); optNum(c.km, 'km'); optNum(c.kcal, 'kcal do cardio'); if (c.notes !== undefined && (typeof c.notes !== 'string' || c.notes.length > 500)) fail(`${date}: observação do cardio inválida`); });
      arr(d.strength, date).forEach((s) => {
        str(s.id, date);
        // Diário (name) ou formato anterior (exercise), ambos aceitos.
        if (s.name !== undefined) {
          str(s.name, 'nome do treino'); str(s.muscles, 'músculos');
          if (typeof s.notes !== 'string' || s.notes.length > 2000) fail(`${date}: observações inválidas`);
        } else { str(s.exercise, date); num(s.sets, 'séries'); num(s.reps, 'repetições'); num(s.load, 'carga'); }
      });
      optNum(d.weight, 'peso');
    });
    return data;
  }

  /* ---------- Store ---------- */
  function createStore(backend, preset) {
    let meta, data = preset;
    const write = (k, v) => backend.setItem(k, JSON.stringify(v));

    /** Guarda, por dia, o que o relatório não pode recalcular depois: plano e gasto estimado.
     *  Dias passados não mudam; hoje e o resto da semana acompanham o que está salvo. */
    function snapshotReports(today) {
      const thisWeek = U.weekStart(today), end = U.addDays(thisWeek, 6);
      const r = (data.reports = data.reports || { since: thisWeek, days: {} });
      const daily = N.energy(data.energy)?.daily ?? null;
      let date = r.since;
      for (let i = 0; date <= end && i < 3700; i++, date = U.addDays(date, 1)) {
        const old = r.days[date];
        if (date >= today || !old) {
          const plan = store.planned(date);
          r.days[date] = { kcal: plan.kcal, meals: store.mealsFor(date).map((m) => m.id), daily };
        } else if (old.daily === null && date >= thisWeek) old.daily = daily;
      }
    }

    const store = {
      get data() { return data; },
      get user() { return meta.users.find((u) => u.id === meta.activeUserId); },

      /** Carrega (ou cria com dados demonstrativos). Dados corrompidos NÃO são sobrescritos. */
      load() {
        const raw = backend.getItem(META);
        if (!raw) {
          meta = { schema: SCHEMA, activeUserId: 'u1', users: [{ id: 'u1', name: 'Eu' }] };
          data = MC.seed.demo();
          migrate(data);
          write(userKey('u1'), data);
          write(META, meta);
          return;
        }
        meta = JSON.parse(raw);
        const stored = backend.getItem(userKey(meta.activeUserId));
        data = stored ? validate(JSON.parse(stored)) : MC.seed.empty();
        const before = !data.week ? 'semana' : !data.weights ? 'peso' : 'fases';
        if (migrate(data) && stored) {
          // Guarda os dados exatamente como estavam antes da mudança de formato.
          try { backend.setItem(`meucutting:antes-${before}:${meta.activeUserId}`, stored); } catch { /* sem espaço: segue */ }
          write(userKey(meta.activeUserId), data);
        }
      },
      rawDump() {
        const out = {};
        for (let i = 0; i < backend.length; i++) {
          const k = backend.key(i);
          if (k.startsWith('meucutting:')) out[k] = backend.getItem(k);
        }
        return JSON.stringify(out, null, 2);
      },

      /** Aplica uma alteração e grava. Se gravar falhar, desfaz. */
      update(fn) {
        const before = U.clone(data);
        try {
          fn(data);
          const from = data.cycle?.start;
          if (from && MC.cycles.dates(data).some((d) => d < from)) {
            fail(`Essa data é anterior à fase atual e está arquivada. Escolha a partir de ${U.fmtDate(from, { day: '2-digit', month: '2-digit', year: 'numeric' })}.`);
          }
          snapshotReports(U.iso());
          write(userKey(meta.activeUserId), data);
        } catch (e) { data = before; throw e; }
      },
      setUserName(name) { this.user.name = name; write(META, meta); },

      exportJSON() {
        return JSON.stringify({ app: 'meu-cutting', schema: SCHEMA, exportedAt: new Date().toISOString(), user: { name: this.user.name }, data }, null, 2);
      },
      /** Valida o backup inteiro ANTES de substituir qualquer coisa. */
      parseBackup(text) {
        let b;
        try { b = JSON.parse(text); } catch { fail('O arquivo não é um JSON válido.'); }
        if (!b || b.app !== 'meu-cutting') fail('Este arquivo não é um backup do Meu Cutting.');
        if (b.schema !== SCHEMA) fail(`Versão de backup não suportada: ${b.schema}`);
        validate(b.data);
        return b;
      },
      restore(text) {
        const b = this.parseBackup(text);
        this.replace(b.data);
        if (b.user && typeof b.user.name === 'string') this.setUserName(b.user.name.slice(0, 60));
      },
      /** Guarda o que vale hoje para a adesão. Só grava se algo mudou. */
      syncAdherence(today = U.iso()) {
        if (!data.profile) return;
        const next = U.clone(data);
        MC.adherence.snapshot(next, today);
        if (JSON.stringify(next) !== JSON.stringify(data)) this.update((d) => { d.adherence = next.adherence; });
      },
      /** Guarda recorde e recompensas novas do mascote. */
      syncPet(today = U.iso()) {
        const probe = { ...data, pet: data.pet && U.clone(data.pet) };
        if (MC.pet.sync(probe, today)) this.update((d) => { d.pet = probe.pet; });
      },
      /** Atualiza o registro dos relatórios (virada de dia ou de semana). Só grava se algo mudou. */
      syncReports(today = U.iso()) {
        const before = JSON.stringify(data.reports);
        const old = data.reports && U.clone(data.reports);
        try {
          snapshotReports(today);
          if (JSON.stringify(data.reports) !== before) write(userKey(meta.activeUserId), data);
        } catch (e) { data.reports = old; throw e; }
      },
      replace(next) { migrate(next); write(userKey(meta.activeUserId), next); data = next; },

      /* ----- Dieta por dia da semana ----- */
      mealsFor(date) { return data.week[U.weekday(date)]; },

      /** Substitui a dieta de um dia pela copiada. A origem não muda. */
      pasteDay(meals, weekday, today = U.iso()) {
        this.update((d) => {
          const old = d.week[weekday], free = [...old];
          // Refeição equivalente (mesmo id ou nome) herda o id, para o que já foi marcado continuar ligado.
          const take = (test) => { const i = free.findIndex(test); return i < 0 ? null : free.splice(i, 1)[0].id; };
          const ids = meals.map((m) => take((x) => x.id === m.id));
          meals.forEach((m, i) => { ids[i] = ids[i] || take((x) => N.normalize(x.name) === N.normalize(m.name)); });
          d.week[weekday] = meals.map((m, i) => adopt(m, ids[i] || U.uid('m')));
          dropSwaps(d, weekday, new Set([...old, ...d.week[weekday]].map((m) => m.id)), today);
        });
      },
      /** Cola uma refeição: nova (replaceId vazio) ou no lugar de outra. */
      pasteMeal(meal, weekday, { replaceId = '', name = meal.name, time = meal.time } = {}, today = U.iso()) {
        this.update((d) => {
          const list = d.week[weekday];
          const i = replaceId ? list.findIndex((m) => m.id === replaceId) : -1;
          if (replaceId && i < 0) fail('A refeição a substituir não existe mais.');
          const next = { ...adopt(meal, replaceId || U.uid('m')), name, time };
          if (i < 0) list.push(next); else { list[i] = next; dropSwaps(d, weekday, [replaceId], today); }
        });
      },

      /* ----- Consultas do dia ----- */
      day(date) { return data.days[date] || { meals: {}, water: [], cardio: [], strength: [], weight: null }; },
      ensureDay(d, date) { return (d.days[date] = d.days[date] || { meals: {}, water: [], cardio: [], strength: [], weight: null }); },

      /** Refeição como vale em determinada data: registro consumido > troca do dia > plano. */
      mealOn(date, meal) {
        const e = this.day(date).meals[meal.id] || {};
        const option = meal.options.find((o) => o.id === (e.optionId || meal.defaultOptionId)) || meal.options[0];
        const list = e.items || option.items;
        if (e.consumed) {
          return { option, items: list, rows: e.consumed.rows, total: e.consumed.total, optionName: e.consumed.optionName, consumed: true, changed: !!e.items };
        }
        const changed = !!e.items || option.id !== meal.defaultOptionId;
        return { option, items: list, ...N.calcItems(list, data.foods), optionName: e.label || (e.items ? `${option.name} (com troca)` : option.name), consumed: false, changed };
      },
      setConsumed(date, mealId, value) {
        if (value && MC.adherence.replacements(data, date)[mealId]) fail('Esta refeição foi substituída por uma refeição livre. Desfaça a substituição antes.');
        const meal = this.mealsFor(date).find((m) => m.id === mealId);
        const current = meal && this.mealOn(date, meal);
        if (value && current && (current.total.invalid || !current.items.length)) fail('Refeição vazia ou com item inválido. Corrija antes de marcar.');
        this.update((d) => {
          const day = this.ensureDay(d, date);
          const e = (day.meals[mealId] = day.meals[mealId] || { optionId: null, items: null, consumed: null });
          if (!value) { e.consumed = null; return; }
          // Fotografia: editar o plano depois não altera o que já foi registrado.
          e.optionId = current.option.id;
          e.consumed = U.clone({ mealName: meal.name, optionName: current.optionName, rows: current.rows, total: current.total, demo: !!meal.demo });
        });
      },
      /** Totais das refeições marcadas como consumidas (inclui as já apagadas do plano).
       *  Refeição substituída por uma livre não entra. */
      consumed(date) {
        const replaced = MC.adherence.replacements(data, date);
        const list = Object.entries(this.day(date).meals).filter(([id, e]) => e.consumed && !replaced[id]).map(([, e]) => e);
        return { ...N.sum(list.map((e) => e.consumed.total)), count: list.length };
      },
      freeOn(date) { return (data.freeMeals || []).filter((x) => x.date === date); },
      /** Consumo real do dia: refeições marcadas + refeições livres (estas só têm calorias). */
      intake(date) {
        const eaten = this.consumed(date), free = this.freeOn(date);
        return { ...eaten, kcal: eaten.kcal + free.reduce((s, x) => s + x.kcal, 0), count: eaten.count + free.length, free: free.length };
      },
      saveFree(entry) {
        this.update((d) => {
          const list = (d.freeMeals = d.freeMeals || []);
          if (entry.replaces && list.some((x) => x.id !== entry.id && x.date === entry.date && x.replaces?.mealId === entry.replaces.mealId)) fail('Essa refeição já foi substituída nesse dia.');
          const i = list.findIndex((x) => x.id === entry.id);
          if (i < 0) list.push(entry); else list[i] = entry;
        });
      },
      /** Planejado de cada dia (seg–dom) da semana da data, com as trocas de cada dia. */
      plannedWeek(date) {
        const start = U.weekStart(date);
        const days = Array.from({ length: 7 }, (_, i) => { const d = U.addDays(start, i); return { date: d, ...this.planned(d) }; });
        return { days, total: N.sum(days) };
      },
      /** Refeições livres da semana (seg–dom) que contém a data. */
      freeWeek(date) {
        const start = U.weekStart(date), end = U.addDays(start, 6);
        const list = (data.freeMeals || []).filter((x) => x.date >= start && x.date <= end).sort((a, b) => a.date.localeCompare(b.date));
        return { start, end, list, total: list.reduce((s, x) => s + x.kcal, 0) };
      },
      /** Metas semanais valendo na semana da data: a última definida até ela. */
      weekGoals(date) {
        const start = U.weekStart(date);
        const key = Object.keys(data.weekGoals || {}).filter((w) => w <= start).sort().pop();
        return { cardio: null, steps: null, ...(key ? data.weekGoals[key] : {}) };
      },
      setWeekGoal(name, value, today = U.iso()) {
        const next = { ...this.weekGoals(today), [name]: value };
        this.update((d) => { (d.weekGoals = d.weekGoals || {})[U.weekStart(today)] = next; });
      },
      cardioWeek(date) {
        const start = U.weekStart(date), list = [];
        for (let i = 0; i < 7; i++) { const d = U.addDays(start, i); this.day(d).cardio.forEach((entry) => list.push({ date: d, entry })); }
        return { start, list, total: list.reduce((s, x) => s + x.entry.minutes, 0) };
      },
      /** Passos da semana. Cada registro é estimado com o peso guardado nele (ou o atual). */
      stepsWeek(date) {
        const start = U.weekStart(date), end = U.addDays(start, 6), weight = data.energy?.weight;
        const list = (data.steps || []).filter((x) => x.date >= start && x.date <= end).sort((a, b) => a.date.localeCompare(b.date))
          .map((x) => ({ ...x, kcal: N.stepsKcal(x.steps, x.weight || weight) }));
        return { start, list, total: list.reduce((s, x) => s + x.steps, 0), kcal: list.reduce((s, x) => s + (x.kcal || 0), 0), missing: list.some((x) => x.kcal === null) };
      },
      planned(date) { return N.sum(this.mealsFor(date).map((m) => this.mealOn(date, m).total)); },
      water: (day) => day.water.reduce((s, w) => s + w.ml, 0),
      cardioMin: (day) => day.cardio.reduce((s, c) => s + c.minutes, 0),

      /** Treinos do dia: cada sessão conta 1; exercícios do formato anterior contam 1 por dia. */
      sessions: (day) => day.strength.filter((x) => x.name !== undefined).length + (day.strength.some((x) => x.name === undefined) ? 1 : 0),
      weekSessions(date) {
        const start = U.weekStart(date);
        return Array.from({ length: 7 }, (_, i) => this.sessions(this.day(U.addDays(start, i)))).reduce((a, b) => a + b, 0);
      },
      /** Médias por semana (seg–dom), calculadas só sobre dias que têm registro. */
      weekly() {
        const weeks = {};
        const blank = () => ({ food: [], water: [], weight: [], cardio: 0, strength: 0 });
        const dates = new Set([...Object.keys(data.days), ...(data.freeMeals || []).map((x) => x.date)]);
        [...dates].sort().forEach((date) => {
          const day = this.day(date);
          const w = (weeks[U.weekStart(date)] ||= blank());
          const c = this.intake(date);
          if (c.count) w.food.push(c);
          if (day.water.length) w.water.push(this.water(day));
          w.cardio += this.cardioMin(day);
          w.strength += this.sessions(day);
        });
        (data.weights || []).forEach((x) => (weeks[U.weekStart(x.date)] ||= blank()).weight.push(x.kg));
        const avg = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
        return Object.entries(weeks).sort((a, b) => b[0].localeCompare(a[0]))
          .map(([start, w]) => ({
            start, foodDays: w.food.length,
            kcal: avg(w.food.map((x) => x.kcal)), p: avg(w.food.map((x) => x.p)), c: avg(w.food.map((x) => x.c)), f: avg(w.food.map((x) => x.f)),
            water: avg(w.water), weight: avg(w.weight), cardio: w.cardio, strength: w.strength,
          }))
          .filter((w) => w.foodDays || w.water !== null || w.weight !== null || w.cardio || w.strength);
      },

      hasDemo() {
        return data.foods.some((f) => f.demo) || planMeals(data).some((m) => m.demo) ||
          (data.weights || []).some((x) => x.demo) || Object.values(data.days).some((d) => [...d.water, ...d.cardio, ...d.strength].some((x) => x.demo) || Object.values(d.meals).some((e) => e.consumed?.demo));
      },
      /** Remove só o que é demonstrativo; preserva o que o usuário criou ou editou. */
      removeDemo() {
        this.update((d) => {
          d.weights = d.weights.filter((x) => !x.demo);
          // A semana atual volta a ser registrada sem o plano de demonstração; semanas encerradas não mudam.
          const monday = U.weekStart(U.iso());
          Object.keys(d.reports?.days || {}).filter((x) => x >= monday).forEach((x) => delete d.reports.days[x]);
          d.week = d.week.map((list) => list.filter((m) => !m.demo));
          const inPlan = (date, id) => d.week[U.weekday(date)].some((m) => m.id === id);
          // Refeições demo removidas deixam de ser cobradas na adesão.
          Object.entries(d.adherence?.days || {}).forEach(([date, day]) => { day.meals = day.meals.filter((x) => inPlan(date, x.id)); });
          const used = new Set(d.week.flat().flatMap((m) => m.options.flatMap((o) => o.items.map((i) => i.foodId))));
          Object.entries(d.days).forEach(([date, day]) => Object.entries(day.meals).forEach(([id, e]) => {
            if (inPlan(date, id)) (e.items || []).forEach((i) => used.add(i.foodId));
          }));
          d.foods = d.foods.filter((f) => !f.demo || used.has(f.id));
          Object.entries(d.days).forEach(([date, day]) => {
            ['water', 'cardio', 'strength'].forEach((k) => (day[k] = day[k].filter((x) => !x.demo)));
            Object.entries(day.meals).forEach(([id, e]) => {
              if (e.consumed?.demo) e.consumed = null;
              if (!inPlan(date, id) && !e.consumed) delete day.meals[id];
            });
            if (!Object.keys(day.meals).length && !day.water.length && !day.cardio.length && !day.strength.length && day.weight === null) delete d.days[date];
          });
        });
      },
    };
    return store;
  }

  MC.storage = { createStore, validate, migrate, META, userKey, viewStore: (data) => createStore(null, data) };
})(typeof window !== 'undefined' ? window : globalThis);
