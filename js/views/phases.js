/** Aba "Fases": cadastro, andamento, controle e relatório final. */
(function () {
  const MC = window.MC;
  const { util: U, ui, phases: F, report: R, cycles: C } = MC;
  const view = { open: null, archive: null, week: null };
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
    const closed = !!item?.closedAt, started = !!item?.startedAt;
    ui.form({
      title: item ? 'Editar fase' : 'Nova fase',
      fields: [
        { name: 'name', label: 'Nome da fase', value: item?.name, required: true, wide: true },
        { name: 'type', label: 'Tipo', type: 'select', value: item?.type || 'cutting', options: Object.entries(F.TYPES), wide: true },
        // Fase encerrada: as datas não mudam (use Prorrogar para reabrir).
        ...(closed ? [] : [
          { name: 'start', label: started ? 'Início efetivo (não muda)' : 'Data de início planejada', type: 'date', value: start, required: true },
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
        if (started && !closed && v.start !== item.start) throw new Error('A data de início de uma fase já iniciada não muda.');
        if (v.name.length > 60) throw new Error('Nome: use até 60 caracteres.');
        const f = {
          id: item?.id || U.uid('fase'), name: v.name, type: v.type,
          start: closed ? item.start : v.start, end: closed ? item.end : v.end,
          startWeight: v.startWeight, goalWeight: v.goalWeight, objective: v.objective, notes: v.notes,
          closedAt: item?.closedAt || null, ...(item?.report ? { report: item.report } : {}),
          startedAt: item?.startedAt || null, plannedStart: started ? item.plannedStart : closed ? item.start : v.start,
          ...(item?.archiveId ? { archiveId: item.archiveId } : {}),
        };
        F.check(MC.store.data, f);
        save(f);
        view.open = null;
        view.report = false;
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
        const other = C.active(MC.store.data);
        if (other && other.id !== f.id) throw new Error(`A fase “${other.name}” está ativa. Só uma fase pode ficar ativa.`);
        F.check(MC.store.data, next);
        save(next);
        ui.toast('Fase prorrogada');
      },
    });
  }

  /** Janela de confirmação antes de iniciar: o que é arquivado e o que continua. */
  function startForm(f) {
    const data = MC.store.data, today = U.iso(), other = C.active(data);
    const old = C.count(data, '', U.addDays(today, -1)), now = C.count(data, today, today);
    const text = (c) => [[c.weights, 'pesagem(ns)'], [c.meals, 'refeição(ões) consumida(s)'], [c.free, 'refeição(ões) livre(s)'], [c.strength, 'treino(s) de musculação'],
      [c.cardio, 'cardio(s)'], [c.steps, 'registro(s) de passos'], [c.water, 'registro(s) de água']].filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(', ');
    const pet = MC.pet.status(data);
    const hasToday = !!text(now);
    const weight = R.weights(data).pop()?.kg ?? f.startWeight;
    ui.form({
      title: `Iniciar “${f.name}”?`, submit: 'Confirmar e iniciar',
      fields: [
        { name: '_i', type: 'html', wide: true, html: `<div class="stack small" id="start-info">
          <p style="margin:0">Iniciar esta fase <strong>encerra o ciclo de acompanhamento anterior</strong> e abre um histórico novo, a partir de hoje (${date(today)}), com término em ${date(F.endFor(today, F.length(f.start, f.end)))}.</p>
          ${other ? `<div class="info">A fase ativa “${U.esc(other.name)}” será <strong>encerrada e arquivada</strong>.</div>` : ''}
          <div><strong>Será arquivado</strong> (continua disponível para consulta, nada é apagado): ${text(old) || 'nenhum registro anterior a hoje'}. Também os relatórios semanais, a aderência, as estatísticas e a sequência do mascote (hoje: ${pet.current} dia(s), recorde ${pet.best}).</div>
          <div><strong>Continua como está:</strong> alimentos, dieta e quantidades, substituições, perfil, metas, gasto energético, configurações e o nome do mascote.</div>
          <div class="muted">A nova fase começa com peso, treinos, cardio, passos, adesão e mascote zerados. É uma boa hora para exportar um backup (aba Dados).</div></div>` },
        ...(hasToday ? [{ name: 'today', label: `Registros de hoje (${text(now)})`, type: 'select', value: 'keep', wide: true, options: [['keep', 'Ficam na nova fase'], ['archive', 'Vão para o ciclo anterior']] }] : []),
        { name: 'weight', label: 'Peso inicial da nova fase (kg)', type: 'number', value: weight, wide: true },
      ],
      onSubmit: (v) => {
        C.start(MC.store, f.id, { weight: v.weight, keepToday: v.today !== 'archive' });
        view.open = null;
        view.report = false;
        MC.state.date = U.iso();
        ui.toast('Fase iniciada');
      },
    });
    // A explicação vem primeiro: abre no topo, sem saltar para os campos.
    const dialog = document.getElementById('modal');
    document.activeElement?.blur();
    [dialog, ...dialog.querySelectorAll('*')].forEach((el) => { el.scrollTop = 0; });
  }

  const tag = (f) => `<span class="tag mine">${F.TYPES[f.type]}</span>`;
  const buttons = (f) => (f.archiveId ? `<div class="row"><button class="sm" data-action="ph-edit" data-id="${f.id}">Editar</button></div>` : `<div class="row">
    <button class="sm" data-action="ph-edit" data-id="${f.id}">Editar</button>
    ${f.startedAt && !f.closedAt ? `<button class="sm" data-action="ph-close" data-id="${f.id}">Encerrar</button><button class="sm" data-action="ph-extend" data-id="${f.id}">Prorrogar</button>` : ''}
    ${f.closedAt ? `<button class="sm" data-action="ph-extend" data-id="${f.id}">Prorrogar</button>` : `<button class="sm danger" data-action="ph-del" data-id="${f.id}">Excluir</button>`}</div>`);

  /** Fase criada, ainda não iniciada. */
  const waiting = (f) => `<section class="card stack planned" data-phase="${f.id}"><div><h2>${U.esc(f.name)} ${tag(f)} <span class="tag est">Não iniciada</span></h2>
    <div class="small muted num">Início planejado: ${date(f.start)} · ${F.length(f.start, f.end)} dias${f.goalWeight ? ` · meta ${kg(f.goalWeight)}` : ''}</div>
    ${f.objective ? `<div class="small muted">${U.esc(f.objective)}</div>` : ''}${f.notes ? `<div class="small muted notes">${U.esc(f.notes)}</div>` : ''}</div>
    <div><button class="primary" data-action="ph-start" data-id="${f.id}">Iniciar fase</button></div>${buttons(f)}</section>`;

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
          ${f.closedAt && !f.archiveId ? `<div class="row" style="margin-top:8px"><button class="sm" data-action="ph-redo" data-id="${f.id}">Atualizar com registros feitos depois</button></div>` : ''}`)}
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

  /* ----- Ciclos arquivados ----- */
  const getArchive = (id) => (MC.store.data.archives || []).find((a) => a.id === id);
  const fold = (id, title, n, body) => `<details class="card" id="${id}"><summary><strong>${title}</strong> <span class="muted small">${n}</span></summary>${body}</details>`;
  const rows = (list) => `<ul class="list small">${list.join('') || '<li class="empty">Sem registros.</li>'}</ul>`;
  const row = (when, text, extra = '') => `<li><div><div class="muted">${date(when)}</div><div>${text}</div>${extra ? `<div class="muted notes">${extra}</div>` : ''}</div></li>`;

  function archived(a) {
    const s = C.view(MC.store, a), data = s.data, today = C.viewToday(a);
    const days = Object.entries(data.days).sort(([x], [y]) => y.localeCompare(x));
    const byDate = (l) => [...l].sort((x, y) => y.date.localeCompare(x.date));
    const meals = days.flatMap(([d, day]) => {
      const replaced = MC.adherence.replacements(data, d);
      return Object.entries(day.meals).filter(([id, e]) => e.consumed && !replaced[id]).map(([, e]) => row(d, `${U.esc(e.consumed.mealName)} · ${U.fmt(e.consumed.total.kcal)} kcal`, e.consumed.rows.map((x) => U.esc(x.name)).join(', ')));
    });
    const strength = days.flatMap(([d, day]) => day.strength.map((x) => row(d, U.esc(x.name ?? x.exercise), x.name !== undefined ? [x.muscles, x.notes].filter(Boolean).map((t) => U.esc(t)).join(' · ') : `${x.sets}×${x.reps} · ${U.fmt(x.load, 1)} kg`)));
    const cardio = days.flatMap(([d, day]) => day.cardio.map((x) => row(d, `${U.esc(x.type)} · ${U.fmt(x.minutes)} min${x.km ? ` · ${U.fmt(x.km, 2)} km` : ''}`, U.esc(x.notes || ''))));
    const water = days.filter(([, day]) => day.water.length).map(([d, day]) => row(d, `${U.fmt(s.water(day))} ml`));
    const pet = MC.pet.status(data, today);
    const weeks = R.weeks(data, a.to).filter((w) => {
      const end = U.addDays(w, 6), c = C.count(data, w, end);
      return Object.values(c).some(Boolean) || Object.keys(data.reports.days).some((d) => d >= w && d <= end);
    });
    const chosen = weeks.includes(view.week) ? view.week : null;
    const adherence = data.profile ? MC.adherence.weeks(data).map((w) => MC.adherence.evaluateWeek(data, w, today)) : [];
    return `<div class="stack" id="ph-archive">
      <section class="card"><h2>Histórico arquivado</h2><div class="small muted">${date(a.from)} a ${date(a.to)} · só para consulta</div></section>
      ${fold('ar-weeks', 'Relatórios semanais', `${weeks.length} semana(s)`, `<div class="row">${weeks.map((w) => `<button class="sm" data-action="ph-week" data-week="${w}" aria-pressed="${w === chosen}">${U.fmtDate(w)} a ${U.fmtDate(U.addDays(w, 6))}</button>`).join('')}</div>`).replace('<details ', chosen ? '<details open ' : '<details ')}
      ${chosen ? MC.reportView.cards(R.week(s, chosen, today)) : ''}
      ${fold('ar-weight', 'Peso', `${data.weights.length} pesagem(ns)`, rows(byDate(data.weights).map((x) => row(x.date, kg(x.kg), U.esc(x.note)))))}
      ${fold('ar-meals', 'Refeições consumidas', meals.length, rows(meals))}
      ${fold('ar-free', 'Refeições livres', (data.freeMeals || []).length, rows(byDate(data.freeMeals || []).map((x) => row(x.date, `${U.esc(x.name)} · ${U.fmt(x.kcal)} kcal`, x.replaces ? `No lugar de: ${U.esc(x.replaces.mealName)}` : ''))))}
      ${fold('ar-strength', 'Musculação', strength.length, rows(strength))}
      ${fold('ar-cardio', 'Cardio', cardio.length, rows(cardio))}
      ${fold('ar-steps', 'Passos', (data.steps || []).length, rows(byDate(data.steps || []).map((x) => row(x.date, `${U.fmt(x.steps)} passos`))))}
      ${fold('ar-water', 'Água', water.length, rows(water))}
      ${fold('ar-adherence', 'Aderência', adherence.length, rows(adherence.map((w) => row(w.start, `${w.score === null ? '—' : `${w.score}%`} · ${w.done} cumpridas, ${w.missed} não cumpridas`))))}
      ${fold('ar-pet', `Mascote${pet.name ? ` (${U.esc(pet.name)})` : ''}`, `recorde ${pet.best}`, `<div class="pet-big">${MC.mascot('calm', pet.unlocked.map((r) => r.days))}</div>
        <ul class="list small">${line('Maior sequência', `${pet.best} dia(s)`)}${line('Dias concluídos', pet.total)}${line('Recompensas', pet.unlocked.map((r) => r.name).join(', ') || 'nenhuma')}</ul>`)}</div>`;
  }

  /** Fases finalizadas e ciclos sem fase, do mais recente para o mais antigo. */
  function history(phases) {
    const data = MC.store.data;
    const items = [
      ...phases.map((f) => ({ start: f.start, html: `<li><div><div>${U.esc(f.name)} ${tag(f)} <span class="tag ${f.archiveId ? 'est' : 'ok'}">${f.archiveId ? 'Arquivada' : 'Finalizada'}</span></div>
        <div class="small muted num">${date(f.start)} a ${date(f.closedAt)}${f.report.weight.diff === null ? '' : ` · ${signed(f.report.weight.diff)} kg`}</div></div>
        <button class="sm" data-action="ph-view" data-id="${f.id}">Abrir</button></li>` })),
      ...C.archives(data).filter((a) => !phases.some((f) => f.archiveId === a.id)).map((a) => ({ start: a.from, html: `<li><div><div>Registros sem fase</div><div class="small muted num">${date(a.from)} a ${date(a.to)}</div></div>
        <button class="sm" data-action="ph-records" data-id="${a.id}">Abrir</button></li>` })),
    ].sort((x, y) => y.start.localeCompare(x.start));
    return `<section class="card" id="ph-history"><header><h2>Fases anteriores</h2></header><ul class="list">${items.map((x) => x.html).join('') || '<li class="empty">As fases finalizadas e arquivadas aparecerão aqui.</li>'}</ul></section>`;
  }

  MC.views.phases = {
    title: 'Fases',
    /** Volta à lista, mostrando a fase atual. */
    reset() { view.open = null; view.archive = null; view.report = false; view.week = null; },
    render() {
      const all = F.list(MC.store.data);
      const loose = view.archive && getArchive(view.archive);
      if (loose) return `<div class="head"><h1>Registros sem fase</h1><button data-action="ph-back">Voltar</button></div>${archived(loose)}`;
      const chosen = view.open && get(view.open);
      // Fase em andamento abre o relatório só quando pedido (view.report).
      if (chosen && (chosen.closedAt || view.report)) {
        const a2 = chosen.archiveId && getArchive(chosen.archiveId);
        return reportCard(chosen) + (a2 ? `<div style="margin-top:12px">${archived(a2)}</div>` : '');
      }
      const now = C.active(MC.store.data);
      const planned = all.filter((f) => !f.startedAt && !f.closedAt).reverse();
      return `<div class="head"><h1>Minhas Fases</h1><button class="primary" data-action="ph-new">+ Nova fase</button></div>
        <div class="stack"><h2 class="section">Fase atual</h2>
          ${now ? current(now) : '<section class="card"><div class="empty">Nenhuma fase iniciada. Crie uma fase e toque em “Iniciar fase”.</div></section>'}
          ${planned.length ? `<h2 class="section">Não iniciadas</h2>${planned.map(waiting).join('')}` : ''}
          ${history(all.filter((f) => f.closedAt))}</div>`;
    },
    afterRender() {
      const box = document.getElementById('chart-phase');
      if (!box) return;
      const holder = box.closest('[data-id]');
      const f = holder ? get(holder.dataset.id) : get(view.open);
      if (!f) return;
      const points = f.closedAt ? f.report.points : R.weights(MC.store.data).filter((x) => x.date >= f.start && x.date <= f.end);
      MC.chart.line(box, points.map((x) => ({ date: x.date, value: x.kg, title: `${date(x.date)}: ${kg(x.kg)}` })), 'Peso na fase');
    },
    actions: {
      'ph-new': () => form(),
      'ph-edit': (el) => form(get(el.dataset.id)),
      'ph-close': (el) => closeForm(get(el.dataset.id)),
      'ph-extend': (el) => extendForm(get(el.dataset.id)),
      'ph-del': (el) => ui.confirm('Excluir esta fase? Seus registros (peso, refeições, treinos) não são apagados.', () => { MC.store.update((d) => { d.phases = d.phases.filter((x) => x.id !== el.dataset.id); if (d.cycle?.phaseId === el.dataset.id) d.cycle.phaseId = null; }); view.open = null; view.report = false; }),
      'ph-start': (el) => startForm(get(el.dataset.id)),
      'ph-records': (el) => { view.archive = el.dataset.id; view.week = null; MC.app.render(); window.scrollTo(0, 0); },
      'ph-week': (el) => { view.week = el.dataset.week; MC.app.render(); },
      'ph-view': (el) => { view.week = null; view.open = el.dataset.id; view.report = true; MC.app.render(); window.scrollTo(0, 0); },
      'ph-back': () => { view.open = null; view.archive = null; view.report = false; MC.app.render(); },
      'ph-weight': () => MC.weight.form(),
      'ph-redo': (el) => ui.confirm('Refazer o relatório com os registros atuais desta fase? O plano, o gasto e as metas continuam os da época.', () => {
        const f = get(el.dataset.id), result = F.report(MC.store, f, f.closedAt);
        MC.store.update((d) => { d.phases.find((x) => x.id === f.id).report = result; });
      }, 'Atualizar'),
    },
  };
})();
