/** Hidratação, cardio e musculação. */
(function () {
  const MC = window.MC;
  const { util: U, ui } = MC;
  const now = () => new Date().toTimeString().slice(0, 5);
  const find = (key, id) => MC.store.day(MC.state.date)[key].find((x) => x.id === id);

  /** Inclui ou substitui um registro do dia. */
  function save(key, entry) {
    MC.store.update((d) => {
      const list = MC.store.ensureDay(d, MC.state.date)[key];
      const i = list.findIndex((x) => x.id === entry.id);
      if (i < 0) list.push(entry); else list[i] = entry;
    });
  }

  const forms = {
    water: (x) => ui.form({
      title: 'Água',
      fields: [
        { name: 'ml', label: 'Quantidade (ml)', type: 'number', value: x?.ml ?? 250, required: true },
        { name: 'time', label: 'Horário', type: 'time', value: x?.time || now(), required: true },
      ],
      onSubmit: (v) => {
        if (!(v.ml > 0 && v.ml <= 5000)) throw new Error('Informe entre 1 e 5000 ml.');
        save('water', { id: x?.id || U.uid('w'), ...v });
      },
    }),
    cardio: (x) => ui.form({
      title: 'Cardio',
      fields: [
        { name: 'type', label: 'Atividade', value: x?.type ?? 'Caminhada', required: true, wide: true },
        { name: 'minutes', label: 'Duração (min)', type: 'number', value: x?.minutes ?? 30, required: true },
        { name: 'km', label: 'Distância (km, opcional)', type: 'number', value: x?.km },
        { name: 'kcal', label: 'Gasto estimado (kcal, opcional)', type: 'number', value: x?.kcal, wide: true },
      ],
      onSubmit: (v) => {
        if (!(v.minutes > 0 && v.minutes <= 1440)) throw new Error('Informe uma duração entre 1 e 1440 minutos.');
        save('cardio', { id: x?.id || U.uid('c'), ...v });
      },
    }),
    strength: (x) => ui.form({
      title: 'Musculação',
      fields: [
        { name: 'exercise', label: 'Exercício', value: x?.exercise, required: true, wide: true },
        { name: 'sets', label: 'Séries', type: 'number', value: x?.sets ?? 3, required: true },
        { name: 'reps', label: 'Repetições', type: 'number', value: x?.reps ?? 10, required: true },
        { name: 'load', label: 'Carga (kg, 0 = peso do corpo)', type: 'number', value: x?.load ?? 0, required: true, wide: true },
      ],
      onSubmit: (v) => {
        if (!(v.sets > 0 && v.reps > 0)) throw new Error('Séries e repetições precisam ser maiores que zero.');
        save('strength', { id: x?.id || U.uid('s'), ...v });
      },
    }),
  };

  function section(key, title, summary, list, line, extra = '') {
    return `<section class="card"><header><h2>${title}</h2><button class="sm primary" data-action="add" data-key="${key}">+ registrar</button></header>
      <div class="num">${summary}</div>${extra}
      <ul class="list">${list.map((x) => `<li><div>${line(x)}${ui.demo(x.demo)}</div><div class="row">
        <button class="sm" data-action="edit" data-key="${key}" data-id="${U.esc(x.id)}">Editar</button>
        <button class="sm danger" data-action="del" data-key="${key}" data-id="${U.esc(x.id)}" aria-label="Excluir">✕</button></div></li>`).join('') || '<li class="empty">Nada registrado nesta data.</li>'}</ul></section>`;
  }

  const EMPTY = { sex: null, age: null, weight: null, height: null, activity: null };

  function energyResults(data) {
    const e = MC.nutrition.energy(data);
    if (!e) return '<div class="info">Preencha os cinco campos para calcular. A fórmula vale para adultos (18 a 100 anos).</div>';
    const box = (label, v) => `<div><div class="muted small">${label}</div><div class="num"><strong>${U.fmt(v)} kcal</strong></div></div>`;
    return `<div class="pair three">${box('Taxa metabólica basal (TMB)', e.bmr)}${box('Gasto diário (GET)', e.daily)}${box('Gasto semanal (GET × 7)', e.weekly)}</div>`;
  }

  function energyCard() {
    const e = MC.store.data.energy || EMPTY;
    const show = (v) => (v === null || v === undefined ? '' : String(v).replace('.', ','));
    const input = (key, label) => `<label class="field">${label}<input inputmode="decimal" data-input="energy" data-key="${key}" value="${show(e[key])}"></label>`;
    const select = (key, label, options) => `<label class="field">${label}<select data-input="energy" data-key="${key}"><option value="">Selecione</option>${options
      .map(([v, l]) => `<option value="${v}" ${e[key] === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
    return `<section class="card stack" style="margin-top:12px"><h2>Gasto energético</h2>
      <div class="form-grid">
        ${select('sex', 'Sexo biológico', [['m', 'Masculino'], ['f', 'Feminino']])}
        ${input('age', 'Idade (anos)')}${input('weight', 'Peso (kg)')}${input('height', 'Altura (cm)')}
        <div class="wide">${select('activity', 'Nível de atividade física', MC.nutrition.ACTIVITY.map(([v, l]) => [v, `${l} (× ${show(v)})`]))}</div>
      </div>
      <div class="error" id="energy-error" role="alert"></div>
      <div id="energy-results" aria-live="polite">${energyResults(e)}</div>
      <div class="small muted">Estimativa pela fórmula de Harris-Benedict revisada (1984). Os dados são salvos automaticamente. O nível de atividade já considera os treinos, por isso o cardio registrado não é somado.</div></section>`;
  }

  /** Recalcula e salva a cada alteração, sem redesenhar a tela (mantém o cursor no campo). */
  function onEnergyInput() {
    const next = {}, errors = [];
    const names = { age: 'Idade', weight: 'Peso', height: 'Altura' };
    document.querySelectorAll('[data-input=energy]').forEach((el) => {
      const key = el.dataset.key, raw = el.value.trim();
      if (key === 'sex') next.sex = raw || null;
      else if (key === 'activity') next.activity = raw ? Number(raw) : null;
      else {
        const n = U.num(raw), ok = MC.nutrition.within(key, n);
        next[key] = ok ? n : null;
        if (raw && !ok) errors.push(`${names[key]}: informe um valor entre ${MC.nutrition.LIMITS[key].join(' e ')}.`);
      }
    });
    try { MC.store.update((d) => { d.energy = next; }); } catch (e) { errors.push('Não foi possível salvar: ' + e.message); }
    document.getElementById('energy-error').textContent = errors.join(' ');
    document.getElementById('energy-results').innerHTML = energyResults(next);
  }

  MC.views.tracking = {
    title: 'Treino',
    addWater(ml) { ui.run(() => save('water', { id: U.uid('w'), ml, time: now() }), `+${ml} ml`); },
    render() {
      const s = MC.store, day = s.day(MC.state.date), g = s.data.goals, total = s.water(day), min = s.cardioMin(day);
      const trained = Object.entries(s.data.days).filter(([d, x]) => U.weekStart(d) === U.weekStart(MC.state.date) && x.strength.length).length;
      return `<div class="head"><h1>Acompanhamento</h1>${ui.dateBar()}</div><div class="grid three">
        ${section('water', 'Hidratação', `${U.fmt(total)} / ${U.fmt(g.water)} ml`, day.water, (x) => `${U.fmt(x.ml)} ml <span class="muted small">${U.esc(x.time)}</span>`,
          `${ui.progress(total, g.water)}<div class="row" style="margin-top:8px">${[200, 300, 500].map((n) => `<button class="sm" data-action="water" data-ml="${n}">+${n}</button>`).join('')}</div>`)}
        ${section('cardio', 'Cardio', `${U.fmt(min)} / ${U.fmt(g.cardio)} min`, day.cardio,
          (x) => `${U.esc(x.type)} · ${U.fmt(x.minutes)} min${x.km !== null ? ` · ${U.fmt(x.km, 2)} km` : ''}${x.kcal !== null ? ` · ≈ ${U.fmt(x.kcal)} kcal (estimado)` : ''}`, ui.progress(min, g.cardio))}
        ${section('strength', 'Musculação', `${trained} / ${U.fmt(g.strength)} dias de treino na semana`, day.strength,
          (x) => `${U.esc(x.exercise)} · ${U.fmt(x.sets)}×${U.fmt(x.reps)} · ${U.fmt(x.load, 2)} kg`, ui.progress(trained, g.strength))}
      </div>${energyCard()}`;
    },
    inputs: { energy: onEnergyInput },
    actions: {
      water: (el) => MC.views.tracking.addWater(Number(el.dataset.ml)),
      add: (el) => forms[el.dataset.key](),
      edit: (el) => forms[el.dataset.key](find(el.dataset.key, el.dataset.id)),
      del: (el) => ui.confirm('Excluir este registro?', () => MC.store.update((d) => {
        const day = MC.store.ensureDay(d, MC.state.date);
        day[el.dataset.key] = day[el.dataset.key].filter((x) => x.id !== el.dataset.id);
      })),
    },
  };
})();
