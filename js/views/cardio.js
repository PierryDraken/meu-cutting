/** Cardio e passos: metas semanais (seg–dom), registros e histórico.
 *  Metas: cada alteração vale da semana atual em diante; semanas passadas mantêm a meta da época. */
(function () {
  const MC = window.MC;
  const { util: U, ui, nutrition: N } = MC;
  const TYPES = ['Esteira', 'Caminhada', 'Corrida', 'Bicicleta', 'Elíptico', 'Outro'];
  const longDate = (d) => U.fmtDate(d, { weekday: 'short', day: '2-digit', month: '2-digit' });
  const range = (start) => `${U.fmtDate(start)} a ${U.fmtDate(U.addDays(start, 6))}`;

  /** "25.000" e "25 000" são vinte e cinco mil. Retorna null se não for um inteiro. */
  function integer(text) {
    const s = String(text ?? '').trim().replace(/\s/g, '');
    return /^(\d+|\d{1,3}(\.\d{3})+)$/.test(s) ? Number(s.replace(/\./g, '')) : null;
  }

  function goalForm(key) {
    const steps = key === 'steps';
    const current = MC.store.weekGoals(U.iso())[key];
    ui.form({
      title: steps ? 'Meta semanal de passos' : 'Meta semanal de cardio',
      fields: [
        { name: 'goal', label: steps ? 'Passos por semana' : 'Minutos por semana', value: current ? U.fmt(current) : '', required: true, wide: true },
        { name: 'info', type: 'html', wide: true, html: '<div class="small muted">Vale a partir da semana atual. Semanas anteriores mantêm a meta que tinham.</div>' },
      ],
      onSubmit: (v) => {
        const n = integer(v.goal), max = steps ? 1000000 : 10080;
        if (!(n > 0 && n <= max)) throw new Error(`Informe um número inteiro entre 1 e ${U.fmt(max)}.`);
        MC.store.setWeekGoal(key, n);
        ui.toast('Meta salva');
      },
    });
  }

  function cardioForm(ref) {
    const x = ref?.entry;
    const known = x && TYPES.find((t) => t.toLowerCase() === x.type.toLowerCase());
    // Modalidades digitadas na versão anterior continuam disponíveis ao editar.
    const types = x && !known ? [x.type, ...TYPES] : TYPES;
    ui.form({
      title: x ? 'Editar cardio' : 'Registrar cardio',
      fields: [
        { name: 'type', label: 'Modalidade', type: 'select', value: x ? known || x.type : 'Caminhada', options: types.map((t) => [t, t]), wide: true },
        { name: 'minutes', label: 'Duração (min)', type: 'number', value: x?.minutes ?? 30, required: true },
        { name: 'date', label: 'Data', type: 'date', value: ref?.date || MC.state.date, required: true },
        { name: 'km', label: 'Distância (km, opcional)', type: 'number', value: x?.km },
        { name: 'kcal', label: 'Gasto estimado (kcal, opcional)', type: 'number', value: x?.kcal },
        { name: 'notes', label: 'Observação (opcional)', type: 'textarea', value: x?.notes, wide: true },
      ],
      onSubmit: (v) => {
        if (!(v.minutes > 0 && v.minutes <= 1440)) throw new Error('Informe uma duração entre 1 e 1440 minutos.');
        if (v.notes.length > 500) throw new Error('Observação: use até 500 caracteres.');
        const next = { id: x?.id || U.uid('c'), type: v.type, minutes: v.minutes, km: v.km, kcal: v.kcal, notes: v.notes };
        MC.store.update((d) => {
          if (ref) {
            const source = d.days[ref.date];
            if (ref.date === v.date) { source.cardio[source.cardio.findIndex((c) => c.id === x.id)] = next; return; }
            source.cardio = source.cardio.filter((c) => c.id !== x.id);
          }
          MC.store.ensureDay(d, v.date).cardio.push(next);
        });
      },
    });
  }

  function stepsForm(item) {
    ui.form({
      title: item ? 'Editar passos' : 'Registrar passos',
      fields: [
        { name: 'steps', label: 'Quantidade de passos', value: item ? U.fmt(item.steps) : '', required: true, wide: true },
        { name: 'date', label: 'Data', type: 'date', value: item?.date || MC.state.date, required: true, wide: true },
      ],
      onSubmit: (v) => {
        const steps = integer(v.steps);
        if (!(steps > 0 && steps <= 200000)) throw new Error('Informe um número inteiro de passos, entre 1 e 200.000.');
        const weight = MC.store.data.energy?.weight ?? null;
        const past = U.weekStart(v.date) < U.weekStart(U.iso());
        // Registro de semana passada mantém o peso que já tinha; o da semana atual usa o peso atual.
        const entry = { id: item?.id || U.uid('p'), date: v.date, steps, weight: (past && item?.weight) || weight };
        MC.store.update((d) => {
          const list = (d.steps = d.steps || []);
          const i = list.findIndex((s) => s.id === entry.id);
          if (i < 0) list.push(entry); else list[i] = entry;
        });
      },
    });
  }

  /** Meta, realizado, restante e porcentagem. */
  function progress(done, goal, unit) {
    const line = (label, value) => `<div><div class="muted small">${label}</div><div class="num"><strong>${value}</strong></div></div>`;
    const pct = goal ? Math.round((done / goal) * 100) : null;
    return `<div class="pair">${line('Meta semanal', goal ? `${U.fmt(goal)} ${unit}` : 'não definida')}${line('Realizado', `${U.fmt(done)} ${unit}`)}
      ${line('Restante', goal ? `${U.fmt(Math.max(0, goal - done))} ${unit}` : '—')}${line('Progresso', pct === null ? '—' : `${pct}%`)}</div>${ui.progress(done, goal || 0)}`;
  }

  const buttons = (kind, x, date) => `<div class="row"><button class="sm" data-action="${kind}-edit" data-id="${U.esc(x.id)}" data-date="${date}">Editar</button>
    <button class="sm danger" data-action="${kind}-del" data-id="${U.esc(x.id)}" data-date="${date}" aria-label="Excluir">✕</button></div>`;

  function cardioCard(date) {
    const w = MC.store.cardioWeek(date), goal = MC.store.weekGoals(date).cardio;
    return `<section class="card stack" id="cardio-card"><header style="margin:0"><h2>Cardio</h2><button class="sm primary" data-action="cardio-add">+ Registrar cardio</button></header>
      <div class="row"><span class="small muted">Semana de ${range(w.start)}</span><button class="sm" data-action="goal" data-key="cardio">${goal ? 'Editar meta' : 'Definir meta'}</button></div>
      ${progress(w.total, goal, 'min')}
      <ul class="list">${w.list.map(({ date: d, entry: x }) => `<li><div>${U.esc(x.type)} · ${U.fmt(x.minutes)} min${ui.demo(x.demo)}
        <div class="small muted">${longDate(d)}${x.km !== null ? ` · ${U.fmt(x.km, 2)} km` : ''}${x.kcal !== null ? ` · ≈ ${U.fmt(x.kcal)} kcal (estimado)` : ''}</div>
        ${x.notes ? `<div class="small muted notes">${U.esc(x.notes)}</div>` : ''}</div>${buttons('cardio', x, d)}</li>`).join('') || '<li class="empty">Nenhum cardio nesta semana.</li>'}</ul></section>`;
  }

  function stepsCard(date) {
    const w = MC.store.stepsWeek(date), goal = MC.store.weekGoals(date).steps;
    const hasWeight = !!MC.store.data.energy?.weight;
    return `<section class="card stack" id="steps-card"><header style="margin:0"><h2>Meta de passos</h2><button class="sm primary" data-action="steps-add">+ Registrar passos</button></header>
      <div class="row"><span class="small muted">Semana de ${range(w.start)}</span><button class="sm" data-action="goal" data-key="steps">${goal ? 'Editar meta' : 'Definir meta'}</button></div>
      ${progress(w.total, goal, 'passos')}
      ${hasWeight || !w.missing && w.list.length ? '' : '<div class="info">Para estimar as calorias, informe seu <strong>peso</strong> em Gasto energético, no fim desta tela.</div>'}
      <ul class="list">${w.list.map((x) => `<li><div>${U.fmt(x.steps)} passos<div class="small muted">${longDate(x.date)} · ${x.kcal === null ? 'calorias: informe o peso' : `≈ ${U.fmt(x.kcal)} kcal (estimativa)`}</div></div>${buttons('steps', x, x.date)}</li>`).join('') || '<li class="empty">Nenhum passo registrado nesta semana.</li>'}</ul>
      <div class="num"><strong>Calorias estimadas na semana:</strong> ≈ ${U.fmt(w.kcal)} kcal</div>
      <div class="small muted">Estimativa, não medição: passos × ${U.fmt(N.STEP_M, 2)} m = distância; distância (km) × peso (kg) × ${U.fmt(N.KCAL_KG_KM, 1)} = kcal (gasto de caminhar além do repouso). Entram no gasto semanal do Resumo.<br>
      O nível de atividade do Gasto energético já pode incluir parte dos seus passos; nesse caso a soma conta esse gasto duas vezes.</div></section>`;
  }

  /** Semanas anteriores à atual que têm algum registro. */
  function historyCard() {
    const data = MC.store.data, current = U.weekStart(U.iso());
    const dates = [...Object.keys(data.days).filter((d) => data.days[d].cardio.length), ...(data.steps || []).map((s) => s.date)];
    const weeks = [...new Set(dates.map((d) => U.weekStart(d)))].filter((w) => w < current).sort().reverse();
    const of = (value, goal) => `${U.fmt(value)}${goal ? ` / ${U.fmt(goal)} (${Math.round((value / goal) * 100)}%)` : ''}`;
    return `<section class="card"><details id="cardio-history"><summary><strong>Histórico semanal de cardio e passos</strong> <span class="muted small">(${weeks.length})</span></summary>
      <ul class="list">${weeks.slice(0, 26).map((start) => {
        const g = MC.store.weekGoals(start), c = MC.store.cardioWeek(start), s = MC.store.stepsWeek(start);
        return `<li><div><div>${range(start)}</div><div class="small muted">Cardio: ${of(c.total, g.cardio)} min<br>Passos: ${of(s.total, g.steps)} · ≈ ${U.fmt(s.kcal)} kcal</div></div>
          <button class="sm" data-action="see-week" data-week="${start}">Ver</button></li>`;
      }).join('') || '<li class="empty">As semanas anteriores aparecerão aqui.</li>'}</ul></details></section>`;
  }

  const cardioRef = (el) => ({ date: el.dataset.date, entry: MC.store.day(el.dataset.date).cardio.find((c) => c.id === el.dataset.id) });

  MC.cardio = {
    integer,
    cards: (date) => `<div class="stack">${cardioCard(date)}${stepsCard(date)}${historyCard()}</div>`,
    actions: {
      goal: (el) => goalForm(el.dataset.key),
      'cardio-add': () => cardioForm(null),
      'cardio-edit': (el) => cardioForm(cardioRef(el)),
      'cardio-del': (el) => ui.confirm('Excluir este registro de cardio?', () => MC.store.update((d) => {
        const day = d.days[el.dataset.date];
        day.cardio = day.cardio.filter((c) => c.id !== el.dataset.id);
      })),
      'steps-add': () => stepsForm(null),
      'steps-edit': (el) => stepsForm(MC.store.data.steps.find((s) => s.id === el.dataset.id)),
      'steps-del': (el) => ui.confirm('Excluir este registro de passos?', () => MC.store.update((d) => { d.steps = d.steps.filter((s) => s.id !== el.dataset.id); })),
      'see-week': (el) => { MC.state.date = el.dataset.week; MC.app.render(); window.scrollTo(0, 0); },
    },
  };
})();
