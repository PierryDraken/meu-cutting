/** Gráfico de linha (uma série) em SVG, desenhado na largura real do cartão. */
(function () {
  const MC = window.MC;
  const { util: U } = MC;
  const H = 220, L = 42, R = 16, T = 22, B = 24;
  const kg = (v) => U.fmt(v, 2);
  const time = (d) => U.parseDate(d).getTime();

  /** points: [{date, value, title}] em ordem de data. */
  function line(box, points, label) {
    if (!points.length) { box.innerHTML = '<div class="empty">Sem pesagens neste período.</div>'; return; }
    const W = Math.max(260, box.clientWidth || 320);
    const values = points.map((p) => p.value);
    let lo = Math.min(...values), hi = Math.max(...values);
    const pad = Math.max((hi - lo) * 0.15, 0.6);
    const step = [0.5, 1, 2, 5, 10, 20, 50].find((s) => (hi - lo + 2 * pad) / s <= 4) || 100;
    lo = Math.floor((lo - pad) / step) * step;
    hi = Math.ceil((hi + pad) / step) * step;
    const t0 = time(points[0].date), t1 = time(points[points.length - 1].date);
    const x = (p) => (t1 === t0 ? (L + W - R) / 2 : L + 8 + ((time(p.date) - t0) / (t1 - t0)) * (W - R - L - 16));
    const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const ticks = [];
    for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
    const xy = points.map((p) => [x(p), y(p.value)]);
    const last = points.length - 1;
    // Valores: todos quando há espaço; senão só primeiro, último, maior e menor, sem sobrepor.
    const crowded = xy.some((p, i) => i && p[0] - xy[i - 1][0] < 36);
    const wanted = crowded ? [last, 0, values.indexOf(Math.max(...values)), values.indexOf(Math.min(...values))] : points.map((_, i) => i);
    const labelled = [];
    wanted.forEach((i) => { if (labelled.every((j) => Math.abs(xy[i][0] - xy[j][0]) >= 36)) labelled.push(i); });
    const long = t1 - t0 > 300 * 864e5;
    const date = (d) => U.fmtDate(d, long ? { month: '2-digit', year: '2-digit' } : { day: '2-digit', month: '2-digit' });
    const axis = [...new Set([0, Math.round(last / 2), last])].filter((i, n, all) => !n || xy[i][0] - xy[all[n - 1]][0] > 56);
    const anchor = (px) => (px < L + 22 ? 'start' : px > W - 36 ? 'end' : 'middle');

    box.innerHTML = `<div class="chart-tip small num" aria-live="polite">Toque no gráfico para ver cada ponto.</div>
      <svg class="chart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${U.esc(label)}: de ${kg(values[0])} kg em ${U.fmtDate(points[0].date)} a ${kg(values[last])} kg em ${U.fmtDate(points[last].date)}">
        ${ticks.map((v) => `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${U.fmt(v, 1)}</text>`).join('')}
        <text x="2" y="12">kg</text>
        <line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>
        <polyline class="series" points="${xy.map((p) => p.join(',')).join(' ')}"/>
        ${xy.map((p, i) => (crowded && points.length > 45 && !labelled.includes(i) ? '' : `<circle class="dot" cx="${p[0]}" cy="${p[1]}" r="4"/>`)).join('')}
        ${labelled.map((i) => `<text class="value" x="${xy[i][0]}" y="${xy[i][1] - 9}" text-anchor="${anchor(xy[i][0])}">${kg(values[i])}</text>`).join('')}
        ${axis.map((i) => `<text x="${xy[i][0]}" y="${H - 6}" text-anchor="${anchor(xy[i][0])}">${date(points[i].date)}</text>`).join('')}
        <rect class="hit" x="${L}" y="0" width="${W - L}" height="${H}" fill="transparent"/></svg>`;
    const svg = box.querySelector('svg'), tip = box.querySelector('.chart-tip'), cross = svg.querySelector('.cross');
    const show = (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      const i = xy.reduce((best, p, n) => (Math.abs(p[0] - px) < Math.abs(xy[best][0] - px) ? n : best), 0);
      cross.setAttribute('x1', xy[i][0]);
      cross.setAttribute('x2', xy[i][0]);
      cross.setAttribute('visibility', 'visible');
      tip.textContent = points[i].title;
    };
    svg.addEventListener('pointermove', show);
    svg.addEventListener('pointerdown', show);
  }

  MC.chart = { line };
})();
