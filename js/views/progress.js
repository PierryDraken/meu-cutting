/** Histórico, médias semanais, peso e metas. */
(function () {
  const MC = window.MC;
  const { util: U, ui } = MC;

  /** Barras de calorias dos últimos 14 dias com linha da meta. */
  function chart() {
    const s = MC.store, goal = s.data.goals.kcal;
    const days = Array.from({ length: 14 }, (_, i) => U.addDays(U.iso(), i - 13));
    const vals = days.map((d) => s.consumed(d).kcal);
    const max = Math.max(goal, ...vals, 1) * 1.1, W = 560, H = 190, base = 165, left = 36;
    const step = (W - left) / 14, y = (v) => base - (v / max) * 150;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Calorias consumidas nos últimos 14 dias">
      ${vals.map((v, i) => `<rect x="${left + i * step + 5}" y="${y(v)}" width="${step - 10}" height="${base - y(v)}" rx="3" fill="#3b82f6"><title>${U.fmtDate(days[i])}: ${v ? U.fmt(v) + ' kcal' : 'sem registro'}</title></rect>
        ${i % 2 === 1 ? `<text x="${left + i * step + step / 2}" y="${H - 6}" text-anchor="middle">${U.fmtDate(days[i])}</text>` : ''}`).join('')}
      <line x1="${left}" x2="${W}" y1="${base}" y2="${base}" stroke="#353a44"/>
      <line x1="${left}" x2="${W}" y1="${y(goal)}" y2="${y(goal)}" stroke="#fbbf24" stroke-dasharray="5 4"/>
      <text x="0" y="${y(goal) + 4}">${U.fmt(goal)}</text><text x="0" y="${base + 4}">0</text></svg>
      <div class="small muted">Barras: kcal consumidas. Linha tracejada: meta atual. Dia sem barra = sem registro.</div>`;
  }

  const cell = (v, dec = 0) => (v === null ? '—' : U.fmt(v, dec));

  MC.views.progress = {
    title: 'Evolução',
    render() {
      const s = MC.store, g = s.data.goals;
      const dates = Object.keys(s.data.days).sort().reverse().filter((d) => {
        const x = s.data.days[d];
        return s.consumed(d).count || x.water.length || x.cardio.length || x.strength.length || x.weight !== null;
      });
      const weights = dates.filter((d) => s.data.days[d].weight !== null);
      const demoDays = dates.some((d) => Object.values(s.data.days[d].meals).some((e) => e.consumed?.demo));
      const today = s.day(U.iso()).weight;
      return `<div class="head"><h1>Evolução</h1><div class="row"><button data-action="weight">Registrar peso</button><button class="primary" data-action="goals">Editar metas</button></div></div>
      <div class="stack">
        ${demoDays ? '<div class="notice">O histórico inclui registros <strong>demonstrativos</strong> (fictícios).</div>' : ''}
        <section class="card"><header><h2>Metas diárias${ui.demo(g.demo)}</h2></header>
          <div class="num">${U.fmt(g.kcal)} kcal · P ${U.fmt(g.p)} g · C ${U.fmt(g.c)} g · G ${U.fmt(g.f)} g · Água ${U.fmt(g.water)} ml · Cardio ${U.fmt(g.cardio)} min · Musculação ${U.fmt(g.strength)}×/semana${g.weight ? ` · Peso-alvo ${U.fmt(g.weight, 1)} kg` : ''}</div>
          <div class="small muted">${weights.length ? `Último peso: ${U.fmt(s.data.days[weights[0]].weight, 1)} kg (${U.fmtDate(weights[0])})${g.weight ? `, ${U.fmt(Math.abs(s.data.days[weights[0]].weight - g.weight), 1)} kg de diferença para o alvo` : ''}` : 'Nenhum peso registrado.'}${today !== null ? ' · Peso de hoje já registrado.' : ''}</div></section>
        <section class="card"><header><h2>Calorias — últimos 14 dias</h2></header>${chart()}</section>
        <section class="card"><header><h2>Médias semanais</h2></header>
          <div class="table-wrap"><table><thead><tr><th>Semana de</th><th>Dias c/ refeição</th><th>kcal</th><th>P (g)</th><th>C (g)</th><th>G (g)</th><th>Água (ml)</th><th>Cardio total (min)</th><th>Treinos de musculação</th><th>Peso (kg)</th></tr></thead>
          <tbody>${s.weekly().map((w) => `<tr><td>${U.fmtDate(w.start)}</td><td>${w.foodDays}</td><td>${cell(w.kcal)}</td><td>${cell(w.p)}</td><td>${cell(w.c)}</td><td>${cell(w.f)}</td><td>${cell(w.water)}</td><td>${U.fmt(w.cardio)}</td><td>${w.strength}</td><td>${cell(w.weight, 1)}</td></tr>`).join('') || '<tr><td colspan="10">Sem registros.</td></tr>'}</tbody></table></div>
          <div class="small muted">Cada média considera apenas os dias com aquele registro. Um dia com refeições não marcadas puxa a média para baixo.</div></section>
        <section class="card"><header><h2>Histórico (últimos 30 dias com registro)</h2></header>
          <div class="table-wrap"><table><thead><tr><th>Data</th><th>kcal</th><th>P</th><th>C</th><th>G</th><th>Água</th><th>Cardio</th><th>Treinos</th><th>Peso</th><th></th></tr></thead>
          <tbody>${dates.slice(0, 30).map((d) => {
            const x = s.data.days[d], c = s.consumed(d);
            return `<tr><td>${U.fmtDate(d, { weekday: 'short', day: '2-digit', month: '2-digit' })}</td>${['kcal', 'p', 'c', 'f'].map((k) => `<td>${c.count ? U.fmt(c[k]) : '—'}</td>`).join('')}
              <td>${U.fmt(s.water(x))}</td><td>${U.fmt(s.cardioMin(x))}</td><td>${s.sessions(x)}</td><td>${cell(x.weight, 1)}</td><td><button class="sm" data-action="open" data-date="${d}">Abrir</button></td></tr>`;
          }).join('') || '<tr><td colspan="10">Sem registros.</td></tr>'}</tbody></table></div></section>
      </div>`;
    },
    actions: {
      open: (el) => { MC.state.date = el.dataset.date; location.hash = 'resumo'; },
      weight: () => ui.form({
        title: 'Peso corporal',
        fields: [
          { name: 'date', label: 'Data', type: 'date', value: MC.state.date, required: true },
          { name: 'weight', label: 'Peso (kg) — vazio apaga', type: 'number', value: MC.store.day(MC.state.date).weight },
        ],
        onChange(form, changed) {
          if (changed === 'date') { const w = MC.store.day(form.elements.date.value).weight; form.elements.weight.value = w === null ? '' : String(w).replace('.', ','); }
        },
        onSubmit: (v) => {
          if (v.weight !== null && !(v.weight >= 20 && v.weight <= 400)) throw new Error('Informe um peso entre 20 e 400 kg.');
          MC.store.update((d) => { const day = MC.store.ensureDay(d, v.date); day.weight = v.weight; delete day.weightDemo; });
        },
      }),
      goals: () => {
        const g = MC.store.data.goals;
        const f = (name, label) => ({ name, label, type: 'number', value: g[name], required: name !== 'weight' });
        ui.form({
          title: 'Metas',
          fields: [f('kcal', 'Calorias (kcal)'), f('p', 'Proteínas (g)'), f('c', 'Carboidratos (g)'), f('f', 'Gorduras (g)'), f('water', 'Água (ml)'), f('cardio', 'Cardio (min/dia)'), f('strength', 'Musculação (treinos/semana)'), f('weight', 'Peso-alvo (kg, opcional)')],
          onSubmit: (v) => MC.store.update((d) => { d.goals = { ...v, demo: false }; }),
        });
      },
    },
  };
})();
