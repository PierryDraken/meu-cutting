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
      </div>`;
    },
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
