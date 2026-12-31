/** Aba "Evolução do Peso": pesagens, gráfico, médias e comparação semanal. */
(function () {
  const MC = window.MC;
  const { util: U, ui, report: R } = MC;
  const view = { period: '90d', rows: 15, weeks: 8 };
  const kg = (v) => `${U.fmt(v, 2)} kg`;
  const signed = (v, dec = 2) => { const t = U.fmt(Math.abs(v), dec); return t === '0' ? '0' : `${v > 0 ? '+' : '−'}${t}`; };
  const TREND = { gain: '▲ Ganho', loss: '▼ Perda', stable: '● Estabilidade' };
  const trend = (c) => (c ? TREND[c.trend] : '—');
  const stat = (label, value, hint = '') => `<div><div class="muted small">${label}</div><div class="num stat-value">${value}</div>${hint ? `<div class="small muted">${hint}</div>` : ''}</div>`;

  function form(item) {
    ui.form({
      title: item ? 'Editar pesagem' : 'Nova pesagem',
      fields: [
        { name: 'kg', label: 'Peso (kg)', type: 'number', value: item?.kg, required: true },
        { name: 'date', label: 'Data da pesagem', type: 'date', value: item?.date || U.iso(), required: true },
        { name: 'note', label: 'Observação (opcional)', type: 'textarea', value: item?.note, wide: true },
      ],
      onSubmit: (v) => {
        if (!(v.kg >= 20 && v.kg <= 400)) throw new Error('Informe um peso entre 20 e 400 kg.');
        if (v.date > U.iso()) throw new Error('A data da pesagem não pode estar no futuro.');
        if (v.note.length > 500) throw new Error('Observação: use até 500 caracteres.');
        const entry = { id: item?.id || U.uid('w'), date: v.date, kg: v.kg, note: v.note };
        MC.store.update((d) => {
          const i = d.weights.findIndex((x) => x.id === entry.id);
          if (i < 0) d.weights.push(entry); else d.weights[i] = entry;
        });
        ui.toast('Pesagem salva');
      },
    });
  }

  const inPeriod = () => { const from = R.periodStart(view.period, U.iso()); return R.weights(MC.store.data).filter((x) => x.date >= from && x.date <= U.iso()); };
  /** Semanas que têm alguma pesagem dentro do período (a média usa a semana inteira). */
  const periodWeeks = () => { const starts = new Set(inPeriod().map((x) => U.weekStart(x.date))); return R.weeklyWeights(MC.store.data).filter((w) => starts.has(w.start)); };

  function weekCards() {
    const data = MC.store.data, start = U.weekStart(U.iso());
    const now = R.weekWeights(data, start), prev = R.weekWeights(data, U.addDays(start, -7));
    const c = R.compare(now.avg, prev.avg);
    return `<section class="card" id="weight-week"><header><h2>Média semanal</h2><span class="small muted">segunda a domingo</span></header>
      <div class="stats">${stat('Semana atual', now.avg === null ? '—' : kg(now.avg), `${now.list.length} pesagem(ns)`)}
        ${stat('Semana anterior', prev.avg === null ? '—' : kg(prev.avg), `${prev.list.length} pesagem(ns)`)}
        ${stat('Diferença', c ? `${signed(c.diff)} kg` : '—', c ? `${signed(c.pct)}%` : '')}
        ${stat('Tendência', trend(c), '')}</div>
      <div class="small muted">${c ? `Estabilidade: diferença menor que ${U.fmt(R.STABLE_KG, 1)} kg.` : 'Dados insuficientes: é preciso ter pesagem nesta semana e na anterior.'}</div></section>`;
  }

  function periodSummary() {
    const weeks = periodWeeks(), list = inPeriod();
    if (!list.length) return '';
    const first = weeks[0], last = weeks[weeks.length - 1];
    const c = weeks.length > 1 ? R.compare(last.avg, first.avg) : null;
    return `<div class="stats">${stat('Primeira no período', kg(list[0].kg), U.fmtDate(list[0].date))}${stat('Última no período', kg(list[list.length - 1].kg), U.fmtDate(list[list.length - 1].date))}
      ${stat('Mudança nas médias', c ? `${signed(c.diff)} kg` : '—', c ? `semana de ${U.fmtDate(first.start)} → ${U.fmtDate(last.start)}` : 'precisa de 2 semanas')}
      ${stat('Tendência no período', trend(c))}</div>`;
  }

  function weekTable() {
    const weeks = periodWeeks().reverse();
    const short = { gain: '▲ Ganho', loss: '▼ Perda', stable: '● Estável' };
    return `<div class="table-wrap"><table><thead><tr><th>Semana de</th><th>Média (kg)</th><th>Mudança</th></tr></thead><tbody>${weeks.slice(0, view.weeks)
      .map((w) => `<tr><td>${U.fmtDate(w.start, w.start.slice(0, 4) === U.iso().slice(0, 4) ? { day: '2-digit', month: '2-digit' } : { day: '2-digit', month: '2-digit', year: '2-digit' })}</td>
        <td>${U.fmt(w.avg, 2)}<div class="small muted">${w.list.length} pes.</div></td>
        <td>${w.change ? `${signed(w.change.diff)} kg<div class="small muted">${signed(w.change.pct)}%</div><div class="small">${short[w.change.trend]}</div>` : '—'}</td></tr>`).join('') || '<tr><td colspan="3">Sem pesagens neste período.</td></tr>'}</tbody></table></div>
      ${weeks.length > view.weeks ? '<button class="sm" data-action="w-more-weeks">Mostrar mais semanas</button>' : ''}
      <div class="small muted">A mudança compara com a semana imediatamente anterior; sem pesagem nela, fica “—”.</div>`;
  }

  function history() {
    const all = R.weights(MC.store.data).reverse();
    return `<section class="card" id="weight-history"><header><h2>Histórico de pesagens</h2><span class="small muted">${all.length} registro(s)</span></header>
      <ul class="list">${all.slice(0, view.rows).map((x) => `<li><div><div class="num"><strong>${kg(x.kg)}</strong>${ui.demo(x.demo)}</div>
        <div class="small muted">${U.fmtDate(x.date, { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })}</div>${x.note ? `<div class="small muted notes">${U.esc(x.note)}</div>` : ''}</div>
        <div class="row"><button class="sm" data-action="w-edit" data-id="${U.esc(x.id)}">Editar</button><button class="sm danger" data-action="w-del" data-id="${U.esc(x.id)}" aria-label="Excluir pesagem de ${U.fmtDate(x.date)}">✕</button></div></li>`).join('') || '<li class="empty">Nenhuma pesagem ainda. Toque em “+ Registrar peso”.</li>'}</ul>
      ${all.length > view.rows ? '<div class="row"><button class="sm" data-action="w-more">Mostrar mais</button><button class="sm" data-action="w-all">Mostrar tudo</button></div>' : ''}</section>`;
  }

  MC.weight = {
    form,
    render: () => `<div class="stack">${weekCards()}
      <section class="card stack"><h2>Evolução do peso</h2>
        <div class="row" role="group" aria-label="Período">${R.PERIODS.map(([k, l]) => `<button class="sm" aria-pressed="${view.period === k}" data-action="w-period" data-period="${k}">${l}</button>`).join('')}</div>
        <div id="chart-weight" class="chart-box"></div>${periodSummary()}</section>
      <section class="card stack"><h2>Comparação entre semanas</h2><div id="chart-weeks" class="chart-box"></div>${weekTable()}</section>
      ${history()}
      <div class="small muted">Os números mostram só o que já foi registrado; não são previsão. Registrar peso aqui não altera o peso usado em Gasto energético.</div></div>`,
    draw() {
      const a = document.getElementById('chart-weight');
      if (!a) return;
      MC.chart.line(a, inPeriod().map((x) => ({ date: x.date, value: x.kg, title: `${U.fmtDate(x.date, { day: '2-digit', month: '2-digit', year: 'numeric' })}: ${kg(x.kg)}` })), 'Peso');
      MC.chart.line(document.getElementById('chart-weeks'), periodWeeks().map((w) => ({ date: w.start, value: w.avg, title: `Semana de ${U.fmtDate(w.start)}: média ${kg(w.avg)}` })), 'Média semanal');
    },
    actions: {
      'w-add': () => form(),
      'w-edit': (el) => form(MC.store.data.weights.find((x) => x.id === el.dataset.id)),
      'w-del': (el) => ui.confirm('Excluir esta pesagem?', () => MC.store.update((d) => { d.weights = d.weights.filter((x) => x.id !== el.dataset.id); })),
      'w-period': (el) => { view.period = el.dataset.period; view.weeks = 8; MC.app.render(); },
      'w-more': () => { view.rows += 30; MC.app.render(); },
      'w-all': () => { view.rows = Infinity; MC.app.render(); },
      'w-more-weeks': () => { view.weeks += 12; MC.app.render(); },
    },
  };
  MC.weightFormat = { kg, signed, trend, stat };
})();
