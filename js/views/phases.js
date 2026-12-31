/** Aba "Fases": cadastro, andamento, controle e relatório final. */
(function () {
  const MC = window.MC;
  const { util: U, ui, phases: F, report: R } = MC;
  const view = { open: null };
  const full = { day: '2-digit', month: '2-digit', year: 'numeric' };
  const date = (d) => U.fmtDate(d, full);
  const kg = (v) => (v === null || v === undefined ? '—' : `${U.fmt(v, 2)} kg`);
  const num = (v, unit) => (v === null || v === undefined ? '—' : `${U.fmt(v)} ${unit}`);
  const signed = (v, dec = 2) => { const t = U.fmt(Math.abs(v), dec); return t === '0' ? '0' : `${v > 0 ? '+' : '−'}${t}`; };
  const line = (label, value, id = '') => `<li ${id ? `data-row="${id}"` : ''}><div class="muted">${label}</div><strong class="num">${value}</strong></li>`;
  const stat = (label, value) => `<div><div class="muted small">${label}</div><div class="num stat-value">${value}</div></div>`;
  const get = (id) => (MC.store.data.phases || []).find((f) => f.id === id);
  const save = (f) => MC.store.update((d) => {
    const list = (d.phases = d.phases || []);
    const i = list.findIndex((x) => x.id === f.id);
    if (i < 0) list.push(f); else list[i] = f;
  });

  function form(item) {
    const today = U.iso(), last = R.weights(MC.store.data).pop();
    const start = item?.start || today, end = item?.end || F.endFor(start, 84);
    const closed = !!item?.closedAt;
    ui.form({
      title: item ? 'Editar fase' : 'Nova fase',
      fields: [
        { name: 'name', label: 'Nome da fase', value: item?.name, required: true, wide: true },
        { name: 'type', label: 'Tipo', type: 'select', value: item?.type || 'cutting', options: Object.entries(F.TYPES), wide: true },
        // Fase encerrada: as datas não mudam (use Prorrogar para reabrir).
        ...(closed ? [] : [
          { name: 'start', label: 'Início', type: 'date', value: start, required: true },
          { name: 'end', label: 'Término planejado', type: 'date', value: end, required: true },
          { name: 'duration', label: 'Duração', type: 'number', value: F.length(start, end) % 7 ? F.length(start, end) : F.length(start, end) / 7, required: true },
          { name: 'unit', label: 'Unidade', type: 'select', value: F.length(start, end) % 7 ? 'd' : 's', options: [['s', 'semanas'], ['d', 'dias']] },
        ]),
        { name: 'startWeight', label: 'Peso inicial (kg)', type: 'number', value: item ? item.startWeight : last?.kg },
        { name: 'goalWeight', label: 'Peso-meta (opcional)', type: 'number', value: item?.goalWeight },
        { name: 'objective', label: 'Objetivo da fase', value: item?.objective, wide: true },
        { name: 'notes', label: 'Observações', type: 'textarea', value: item?.notes, wide: true },
      ],
      onChange: closed ? undefined : (f, changed) => {
        const el = f.elements;
        const size = () => (el.unit.value === 's' ? 7 : 1);
        if (!el.start.value) return;
        if (changed === 'duration' || changed === 'start') {
          const n = Math.round(U.num(el.duration.value) * size());
          if (n >= 1 && n <= 1100) el.end.value = F.endFor(el.start.value, n);
        } else if ((changed === 'end' || changed === 'unit') && el.end.value >= el.start.value) {
          const n = F.length(el.start.value, el.end.value);
          if (changed === 'end' && n % 7 && el.unit.value === 's') el.unit.value = 'd';
          el.duration.value = String(Math.round((n / size()) * 100) / 100).replace('.', ',');
        }
      },
      onSubmit: (v) => {
        for (const k of ['startWeight', 'goalWeight']) if (v[k] !== null && !(v[k] >= 20 && v[k] <= 400)) throw new Error('Informe os pesos entre 20 e 400 kg.');
        if (!closed && !(v.duration > 0)) throw new Error('Informe a duração.');
        if (v.name.length > 60) throw new Error('Nome: use até 60 caracteres.');
        const f = {
          id: item?.id || U.uid('fase'), name: v.name, type: v.type,
          start: closed ? item.start : v.start, end: closed ? item.end : v.end,
          startWeight: v.startWeight, goalWeight: v.goalWeight, objective: v.objective, notes: v.notes,
          closedAt: item?.closedAt || null, ...(item?.report ? { report: item.report } : {}),
        };
        F.check(MC.store.data, f);
        save(f);
        view.open = f.id;
        ui.toast('Fase salva');
      },
    });
  }

  function closeForm(f) {
    const today = U.iso(), value = today < f.end ? today : f.end;
    ui.form({
      title: `Encerrar “${f.name}”`, submit: 'Encerrar fase',
      fields: [{ name: 'date', label: 'Último dia da fase', type: 'date', value, required: true, wide: true },
        { name: '_i', type: 'html', wide: true, html: '<p class="small muted">O relatório final será gerado e guardado. Os dados da fase não são apagados.</p>' }],
      onSubmit: (v) => { F.close(MC.store, f.id, v.date); view.open = f.id; ui.toast('Fase encerrada'); },
    });
  }

  function extendForm(f) {
    ui.form({
      title: `Prorrogar “${f.name}”`, submit: 'Prorrogar',
      fields: [{ name: 'end', label: 'Novo término planejado', type: 'date', value: U.addDays(f.end < U.iso() ? U.iso() : f.end, 14), required: true, wide: true },
        ...(f.closedAt ? [{ name: '_i', type: 'html', wide: true, html: '<p class="small muted">A fase volta a ficar em andamento e o relatório final será refeito no novo término.</p>' }] : [])],
      onSubmit: (v) => {
        if (v.end <= f.end || v.end < U.iso()) throw new Error('Escolha uma data posterior ao término atual e que não esteja no passado.');
        const next = { ...f, end: v.end, originalEnd: f.originalEnd || f.end, closedAt: null };
        delete next.report;
        F.check(MC.store.data, next);
        save(next);
        ui.toast('Fase prorrogada');
      },
    });
  }

  const buttons = (f) => `<div class="row">
    <button class="sm" data-action="ph-edit" data-id="${f.id}">Editar</button>
    ${!f.closedAt && f.start <= U.iso() ? `<button class="sm" data-action="ph-close" data-id="${f.id}">Encerrar</button>` : ''}
    <button class="sm" data-action="ph-extend" data-id="${f.id}">Prorrogar</button>
    ${f.closedAt ? '' : `<button class="sm danger" data-action="ph-del" data-id="${f.id}">Excluir</button>`}</div>`;

  function current(f) {
    const data = MC.store.data, today = U.iso(), p = F.progress(f, today);
    const weights = R.weights(data).filter((x) => x.date >= f.start && x.date <= today && x.date <= f.end);
    const now = weights.length ? weights[weights.length - 1].kg : null;
    const start = f.startWeight ?? weights[0]?.kg ?? null;
    const diff = now !== null && start !== null ? now - start : null;
    const week = R.weekWeights(data, U.weekStart(today < f.start ? f.start : today)).avg;
    return `<section class="card stack" id="ph-current" data-id="${f.id}">
      <div><h2>${U.esc(f.name)} <span class="tag mine">${F.TYPES[f.type]}</span>${p.upcoming ? ' <span class="tag est">Ainda não começou</span>' : ''}</h2>
        ${f.objective ? `<div class="small muted">${U.esc(f.objective)}</div>` : ''}${f.notes ? `<div class="small muted notes">${U.esc(f.notes)}</div>` : ''}</div>
      <div><div class="row between"><span class="muted small">Andamento</span><strong class="num" data-row="pct">${p.pct}%</strong></div>${ui.progress(p.elapsed, p.planned)}</div>
      <div class="stats">${stat('Início', date(f.start))}${stat('Término planejado', date(f.end))}${stat('Dias passados', `${p.elapsed} de ${p.planned}`)}${stat('Faltam', `${p.left} dias`)}
        ${stat('Peso inicial', kg(start))}${stat('Peso atual', kg(now))}${stat('Peso-meta', kg(f.goalWeight))}${stat('Média desta semana', kg(week))}</div>
      <div class="small">${diff === null ? '<span class="muted">Registre pesagens para ver a evolução.</span>' : `Evolução: <strong class="num">${signed(diff)} kg</strong> desde o início${f.goalWeight && now !== null ? ` · ${U.fmt(Math.abs(now - f.goalWeight), 2)} kg até a meta` : ''}`}</div>
      <div id="chart-phase" class="chart-box"></div>
      <div class="row"><button class="sm" data-action="ph-view" data-id="${f.id}">Ver parcial completo</button><button class="sm" data-action="ph-weight">Registrar peso</button></div>
      ${buttons(f)}</section>`;
  }

  function reportCard(f) {
    const r = f.report || F.report(MC.store, f, U.iso() < f.end ? U.iso() : f.end);
    const w = r.weight, food = r.food, a = r.activity, e = r.energy;
    const card = (id, title, body) => `<section class="card" id="${id}"><header><h2>${title}</h2></header>${body}</section>`;
    const goal = (value, t, unit) => `${num(value, unit)}${t ? ` de ${U.fmt(t.goal)} (${Math.round((value / t.goal) * 100) || 0}%)` : ' (sem meta)'}`;
    return `<div class="head"><h1>${f.closedAt ? 'Relatório final' : 'Parcial da fase'}</h1><button data-action="ph-back">Voltar</button></div>
      <div class="stack">${card('ph-general', `${U.esc(f.name)} · ${F.TYPES[f.type]}`, `<ul class="list small">${line('Data inicial', date(f.start))}${line(f.closedAt ? 'Data final' : 'Até', date(r.end))}
          ${line('Duração planejada', `${r.plannedDays} dias`, 'planned')}${line('Duração efetiva', `${r.days} dias`, 'days')}${f.objective ? line('Objetivo', U.esc(f.objective)) : ''}</ul>
          ${f.notes ? `<div class="small muted notes">${U.esc(f.notes)}</div>` : ''}${buttons(f)}
          ${f.closedAt ? `<div class="row" style="margin-top:8px"><button class="sm" data-action="ph-redo" data-id="${f.id}">Atualizar com registros feitos depois</button></div>` : ''}`)}
      ${card('ph-body', 'Evolução corporal', `<ul class="list small">${line('Peso inicial', kg(w.start), 'start')}${line(f.closedAt ? 'Peso final' : 'Peso atual', kg(w.end), 'end')}
          ${line('Diferença', w.diff === null ? 'dados insuficientes' : `${signed(w.diff)} kg`, 'diff')}${line('Variação', w.pct === null ? '—' : `${signed(w.pct)}%`, 'pct')}${w.goal ? line('Peso-meta', kg(w.goal)) : ''}</ul>
          <div id="chart-phase" class="chart-box"></div>
          ${r.weeks.length ? `<div class="table-wrap"><table><thead><tr><th>Semana de</th><th>Média</th></tr></thead><tbody>${r.weeks.map((x) => `<tr><td>${U.fmtDate(x.start)}</td><td>${kg(x.avg)}</td></tr>`).join('')}</tbody></table></div>` : ''}`)}
      ${card('ph-food', 'Alimentação', `<ul class="list small">${line('Calorias planejadas', num(food.plannedKcal, 'kcal'), 'plannedkcal')}${line('Calorias registradas', num(food.consumedKcal, 'kcal'), 'consumed')}
          ${line('Média por dia com registro', num(food.averageKcal, 'kcal'), 'avg')}${line('Aderência média', food.adherence === null ? '—' : `${food.adherence}% (${food.adherenceDays} dias)`, 'adherence')}
          ${line('Refeições livres', `${food.free}${food.substitutions ? ` (${food.substitutions} em substituição)` : ''}`, 'free')}</ul>
          <div class="small muted">Registros em ${food.registeredDays} de ${r.days} dias (${food.completeDays} completos). O que não foi registrado não é contado como consumido.${food.plannedDays < r.days ? ` Plano guardado em ${food.plannedDays} dia(s).` : ''}</div>`)}
      ${card('ph-activity', 'Atividade física', `<ul class="list small">${line('Treinos de musculação', a.strength, 'strength')}${line('Cardio', goal(a.cardio, a.cardioTarget, 'min'), 'cardio')}${line('Passos', goal(a.steps, a.stepsTarget, 'passos'), 'steps')}</ul>
          <div class="small muted">A meta do período soma a meta semanal que valia em cada dia.</div>`)}
      ${card('ph-energy', 'Gasto energético (estimativas)', `<ul class="list small">${line('Gasto semanal médio estimado', e.weekly === null ? '—' : `≈ ${U.fmt(e.weekly)} kcal`, 'weekly')}
          ${line(e.gap === null ? 'Déficit ou superávit' : e.gap < 0 ? 'Déficit estimado' : 'Superávit estimado', e.gap === null ? 'dados insuficientes' : `≈ ${U.fmt(Math.abs(e.gap))} kcal`, 'gap')}</ul>
          <div class="small muted">${e.gap === null ? '' : `Somado só nos ${e.gapDays} dia(s) com todas as refeições registradas. `}Harris-Benedict + passos; o cardio não é somado.</div>`)}</div>`;
  }

  function history(list) {
    return `<section class="card" id="ph-history"><header><h2>Fases anteriores</h2></header><ul class="list">${list.map((f) => `<li><div><div>${U.esc(f.name)} <span class="tag mine">${F.TYPES[f.type]}</span></div>
      <div class="small muted num">${date(f.start)} a ${date(f.closedAt)}${f.report.weight.diff === null ? '' : ` · ${signed(f.report.weight.diff)} kg`}</div></div>
      <button class="sm" data-action="ph-view" data-id="${f.id}">Relatório</button></li>`).join('') || '<li class="empty">As fases encerradas aparecerão aqui.</li>'}</ul></section>`;
  }

  MC.views.phases = {
    title: 'Fases',
    render() {
      const all = F.list(MC.store.data);
      const chosen = view.open && get(view.open);
      // Fase em andamento abre o relatório só quando pedido (view.report).
      if (chosen && (chosen.closedAt || view.report)) return reportCard(chosen);
      const open = all.filter((f) => !f.closedAt).reverse();
      return `<div class="head"><h1>Minhas Fases</h1><button class="primary" data-action="ph-new">+ Nova fase</button></div>
        <div class="stack">${open.length ? open.map((f, i) => (i === 0 ? current(f) : `<section class="card"><header><h2>${U.esc(f.name)} <span class="tag mine">${F.TYPES[f.type]}</span></h2></header><div class="small muted">Planejada: ${date(f.start)} a ${date(f.end)}</div>${buttons(f)}</section>`)).join('')
          : '<section class="card"><div class="empty">Nenhuma fase em andamento. Crie uma de cutting, bulking ou manutenção.</div></section>'}
          ${history(all.filter((f) => f.closedAt))}</div>`;
    },
    afterRender() {
      const box = document.getElementById('chart-phase');
      if (!box) return;
      const holder = box.closest('[data-id]');
      const f = holder ? get(holder.dataset.id) : get(view.open);
      const points = f.closedAt ? f.report.points : R.weights(MC.store.data).filter((x) => x.date >= f.start && x.date <= f.end);
      MC.chart.line(box, points.map((x) => ({ date: x.date, value: x.kg, title: `${date(x.date)}: ${kg(x.kg)}` })), 'Peso na fase');
    },
    actions: {
      'ph-new': () => form(),
      'ph-edit': (el) => form(get(el.dataset.id)),
      'ph-close': (el) => closeForm(get(el.dataset.id)),
      'ph-extend': (el) => extendForm(get(el.dataset.id)),
      'ph-del': (el) => ui.confirm('Excluir esta fase? Seus registros (peso, refeições, treinos) não são apagados.', () => { MC.store.update((d) => { d.phases = d.phases.filter((x) => x.id !== el.dataset.id); }); view.open = null; view.report = false; }),
      'ph-view': (el) => { view.open = el.dataset.id; view.report = true; MC.app.render(); window.scrollTo(0, 0); },
      'ph-back': () => { view.open = null; view.report = false; MC.app.render(); },
      'ph-weight': () => MC.weight.form(),
      'ph-redo': (el) => ui.confirm('Refazer o relatório com os registros atuais desta fase? O plano, o gasto e as metas continuam os da época.', () => {
        const f = get(el.dataset.id), result = F.report(MC.store, f, f.closedAt);
        MC.store.update((d) => { d.phases.find((x) => x.id === f.id).report = result; });
      }, 'Atualizar'),
    },
  };
})();
