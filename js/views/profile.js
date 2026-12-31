/** Meu Perfil: cadastro, adesão da semana, acompanhamento por dia e histórico. */
(function () {
  const MC = window.MC;
  const { util: U, ui, adherence: A } = MC;
  let selected = null; // segunda-feira escolhida; null = semana atual
  const open = new Set();
  const WEEKDAYS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
  const pct = (s) => (s === null ? '—' : `${s}%`);

  function profileForm() {
    const p = MC.store.data.profile;
    ui.form({
      title: p ? 'Editar perfil' : 'Criar perfil',
      fields: [
        { name: 'name', label: 'Nome', value: p?.name, required: true, wide: true },
        { name: 'goal', label: 'Objetivo atual', type: 'select', value: p?.goal || 'lose', options: Object.entries(A.GOALS), wide: true },
        { name: 'freeLimit', label: 'Máximo de refeições livres por semana', type: 'number', value: p?.freeLimit, required: true, wide: true },
      ],
      onSubmit: (v) => {
        if (!(Number.isInteger(v.freeLimit) && v.freeLimit <= 100)) throw new Error('O limite deve ser um número inteiro, de 0 a 100.');
        const today = U.iso();
        MC.store.update((d) => {
          let since = d.profile?.since;
          if (!since) {
            // Conta a partir de hoje, ou do primeiro dia desta semana em que você já registrou algo seu.
            since = Object.keys(d.days).filter((x) => x >= U.weekStart(today) && x <= today
              && Object.values(d.days[x].meals).some((e) => e.consumed && !e.consumed.demo)).sort()[0] || today;
          }
          d.profile = { name: v.name, goal: v.goal, freeLimit: v.freeLimit, since };
          A.snapshot(d, today);
        });
        ui.toast('Perfil salvo');
      },
    });
  }

  function goalHint(data) {
    const e = MC.nutrition.energy(data.energy), g = data.goals.kcal, obj = data.profile.goal;
    if (data.goals.demo) return '<div class="info">A meta calórica ainda é demonstrativa, por isso <strong>não entra na pontuação</strong>. <a href="#evolucao">Defina a sua meta</a>.</div>';
    if (!e) return '<div class="small muted">Preencha o <a href="#treino">Gasto energético</a> para comparar sua meta com o gasto estimado.</div>';
    const diff = Math.round(g) - Math.round(e.daily);
    const bad = (obj === 'lose' && diff >= 0) || (obj === 'gain' && diff <= 0) || (obj === 'maintain' && Math.abs(diff) > e.daily * 0.05);
    const text = `Meta de ${U.fmt(g)} kcal/dia × gasto estimado de ${U.fmt(e.daily)} kcal/dia (${diff === 0 ? 'iguais' : `${U.fmt(Math.abs(diff))} kcal ${diff < 0 ? 'abaixo' : 'acima'}`}).`;
    return bad ? `<div class="notice" style="margin:0">${text} Isso não combina com o objetivo escolhido; revise a meta.</div>` : `<div class="small muted">${text}</div>`;
  }

  function summary(w, current) {
    const goalText = !w.targetDays ? 'Sem dias avaliados (falta meta própria ou registro)'
      : `${U.fmt(w.intake)} de ${U.fmt(w.target)} kcal em ${w.targetDays} dia(s) · ${w.offDays ? `${w.offDays} dia(s) fora da meta` : 'dentro da meta'}`;
    const line = (label, value) => `<li><div class="muted">${label}</div><strong class="num">${value}</strong></li>`;
    return `<section class="card"><header><h2>Adesão ${current ? 'da semana (parcial)' : 'da semana'}</h2>
        <div class="row"><button class="sm" data-action="week" data-step="-7" aria-label="Semana anterior">‹</button><span class="small">${U.fmtDate(w.start)} a ${U.fmtDate(w.end)}</span>
        <button class="sm" data-action="week" data-step="7" aria-label="Próxima semana" ${current ? 'disabled' : ''}>›</button></div></header>
      <div class="big">${pct(w.score)}</div>${ui.progress(w.score || 0, 100)}
      <ul class="list small">${line('Refeições planejadas cumpridas', w.done)}
        ${line('Refeições planejadas não cumpridas', w.missed)}
        ${w.pending ? line('Pendentes de hoje (ainda não contam)', w.pending) : ''}
        ${w.covered ? line('Cobertas por refeição livre', w.covered) : ''}
        ${line('Refeições livres realizadas', w.free)}
        ${line('Limite de refeições livres', w.limit)}
        <li style="display:block"><div class="muted">Meta calórica semanal</div><strong class="num">${goalText}</strong></li></ul></section>`;
  }

  function formula(w) {
    return `<section class="card stack"><h2>Como a nota é calculada</h2>
      ${w.score === null ? '<div class="muted small">A nota aparece quando houver ao menos uma refeição cumprida ou não cumprida.</div>'
        : `<ul class="list small"><li><div>Refeições cumpridas: ${w.done} de ${w.done + w.missed}</div><strong class="num">${w.mealScore}%</strong></li>
          <li><div>Dias fora da meta: ${w.offDays} × ${A.RULES.offDay}</div><strong class="num">− ${w.penaltyGoal}</strong></li>
          <li><div>Refeições livres acima do limite: ${w.extra} × ${A.RULES.extraFree}</div><strong class="num">− ${w.penaltyFree}</strong></li>
          <li><div>Adesão (entre 0 e 100)</div><strong class="num">${w.score}%</strong></li></ul>`}
      <div class="small muted">• Refeição livre dentro do limite não tira pontos: ela cobre uma refeição não marcada do mesmo dia e suas calorias não contam contra a meta. Acima do limite, perde pontos e as calorias contam.<br>
      • Refeição livre que substitui uma planejada conta como cumprida (e entra no limite semanal como as outras).<br>
      • Meta (margem de 5%): para perder peso, conta ficar acima; para ganhar massa, ficar abaixo; para manter, os dois.<br>
      • As refeições de hoje só contam como não cumpridas depois que o dia termina.</div></section>`;
  }

  function dayList(w, data) {
    const STATE = { done: ['Cumprida', 'ok'], missed: ['Não cumprida', 'demo'], pending: ['Pendente', 'demo'], covered: ['Coberta por livre', 'mine'], future: ['A fazer', 'est'] };
    const today = U.iso();
    return `<section class="card"><header><h2>Dia a dia</h2></header>${w.days.map((d, i) => {
      const left = d.meals.filter((m) => m.state === 'missed' || m.state === 'pending').length;
      const badge = d.status === 'off' ? ['Antes do perfil', 'est'] : d.status === 'future' ? ['A fazer', 'est'] : d.status === 'pending' ? [`${left} pendente(s)`, 'demo'] : d.status === 'complete' ? ['Completo', 'ok'] : ['Sem refeições', 'est'];
      const notes = [d.free ? `${d.free} refeição(ões) livre(s)` : '', d.off === 'over' ? 'acima da meta' : d.off === 'under' ? 'abaixo da meta' : ''].filter(Boolean).join(' · ');
      return `<details class="day" data-date="${d.date}" ${open.has(d.date) ? 'open' : ''}><summary><span>${WEEKDAYS[i]} <span class="muted small">${U.fmtDate(d.date)}${d.date === today ? ' · hoje' : ''}</span></span><span class="tag ${badge[1]}">${badge[0]}</span></summary>
        ${notes ? `<div class="small muted">${notes}</div>` : ''}
        <ul class="list">${d.meals.map((m) => {
          // Só dá para marcar refeições que ainda existem no plano.
          const can = !m.replacedBy && d.date <= today && data.week[U.weekday(d.date)].some((x) => x.id === m.id);
          return `<li><div class="small">${U.esc(m.time)} · ${U.esc(m.name)} <span class="tag ${STATE[m.state][1]}">${STATE[m.state][0]}</span>${m.replacedBy ? ` <span class="tag mine">livre: ${U.esc(m.replacedBy)}</span>` : ''}</div>
            ${can ? `<button class="sm" data-action="mark" data-date="${d.date}" data-id="${U.esc(m.id)}" data-on="${m.state === 'done' ? '' : '1'}">${m.state === 'done' ? 'Desfazer' : 'Comi'}</button>` : ''}</li>`;
        }).join('') || '<li class="empty">Nada a acompanhar neste dia.</li>'}</ul></details>`;
    }).join('')}</section>`;
  }

  function history(data, thisWeek) {
    const past = A.weeks(data).filter((s) => s !== thisWeek);
    return `<section class="card"><header><h2>Histórico de adesão</h2></header>
      <ul class="list">${past.map((s) => {
        const w = A.evaluateWeek(data, s, U.iso());
        return `<li><div><div>${U.fmtDate(w.start)} a ${U.fmtDate(w.end, { day: '2-digit', month: '2-digit', year: 'numeric' })}</div>
          <div class="small muted">${w.done} cumpridas · ${w.missed} não cumpridas · livres ${w.free}/${w.limit}</div></div>
          <strong class="num">${pct(w.score)}</strong><button class="sm" data-action="open-week" data-week="${s}">Ver</button></li>`;
      }).join('') || '<li class="empty">As semanas encerradas aparecerão aqui.</li>'}</ul></section>`;
  }

  MC.views.profile = {
    title: 'Perfil',
    render() {
      const data = MC.store.data, p = data.profile;
      const head = `<div class="head"><h1>Meu Perfil</h1>${p ? '<button data-action="edit-profile">Editar perfil</button>' : ''}</div>`;
      if (!p) return `${head}<section class="card stack"><p>Informe seu nome, objetivo e quantas refeições livres quer permitir por semana para acompanhar sua adesão à dieta.</p>
        <div><button class="primary" data-action="edit-profile">Criar perfil</button></div></section>`;
      const thisWeek = U.weekStart(U.iso());
      const start = selected && A.weeks(data).includes(selected) ? selected : thisWeek;
      const w = A.evaluateWeek(data, start, U.iso());
      return `${head}<div class="stack">
        <section class="card stack"><div><h2>${U.esc(p.name)}</h2><div class="muted small">${A.GOALS[p.goal]} · até ${p.freeLimit} refeição(ões) livre(s) por semana · acompanhando desde ${U.fmtDate(p.since, { day: '2-digit', month: '2-digit', year: 'numeric' })}</div></div>${goalHint(data)}</section>
        <div class="grid two">${summary(w, start === thisWeek)}${formula(w)}</div>
        ${dayList(w, data)}${history(data, thisWeek)}</div>`;
    },
    actions: {
      'edit-profile': () => profileForm(),
      week: (el) => {
        const thisWeek = U.weekStart(U.iso());
        const next = U.addDays(selected || thisWeek, Number(el.dataset.step));
        if (next !== thisWeek && !A.weeks(MC.store.data).includes(next)) return ui.toast('Não há acompanhamento nessa semana.');
        selected = next === thisWeek ? null : next;
        MC.app.render();
      },
      'open-week': (el) => { selected = el.dataset.week; MC.app.render(); window.scrollTo(0, 0); },
      mark: (el) => { open.add(el.dataset.date); ui.run(() => MC.store.setConsumed(el.dataset.date, el.dataset.id, !!el.dataset.on)); },
    },
    /** Lembra quais dias estão abertos entre um redesenho e outro. */
    afterRender(root) {
      root.querySelectorAll('details.day').forEach((d) => { d.ontoggle = () => (d.open ? open.add(d.dataset.date) : open.delete(d.dataset.date)); });
    },
  };
})();
