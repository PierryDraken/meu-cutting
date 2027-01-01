/** Aba "Pet" e o destaque do mascote no Resumo. */
(function () {
  const MC = window.MC;
  const { util: U, ui, pet: P } = MC;

  const title = (s) => s.name || 'Seu mascote';
  const plural = (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

  function message(s) {
    const data = MC.store.data;
    if (!data.profile) return 'Crie seu perfil para começarmos a contar os dias.';
    if (s.mood === 'party') {
      const special = s.current >= 100 ? '🏆 Cem dias ou mais: você é lenda! ' : '';
      return `${special}🎉 Ontem você fechou com ${s.yesterday.score}% de adesão. ${plural(s.current)} seguidos, mandou bem!`;
    }
    if (s.mood === 'cheer') return `Ontem ficou em ${s.yesterday.score}%. Hoje é um novo começo, e o recorde e as conquistas continuam seus.`;
    return `O dia vale quando fecha com ${P.GOAL}% de adesão ou mais. Ele é contado depois que termina.`;
  }

  function progress(s) {
    if (!s.next) return '<div class="small">Todas as recompensas desbloqueadas. 👑</div>';
    return `<div class="small muted">Próxima recompensa: <strong>${s.next.name}</strong> (${s.next.days} dias seguidos)</div>${ui.progress(s.current, s.next.days)}
      <div class="small muted num">${s.current} de ${s.next.days} · faltam ${plural(Math.max(0, s.next.days - s.current))}</div>`;
  }

  function nameForm() {
    const s = P.status(MC.store.data);
    ui.form({
      title: s.name ? 'Renomear mascote' : 'Dar um nome ao mascote',
      fields: [{ name: 'name', label: 'Nome do mascote', value: s.name, required: true, wide: true }],
      onSubmit: (v) => {
        if (v.name.length > 30) throw new Error('Use até 30 caracteres.');
        MC.store.update((d) => { d.pet = { best: 0, unlocked: [], ...d.pet, name: v.name }; });
        ui.toast('Nome salvo');
      },
    });
  }

  const look = (s) => MC.mascot(s.mood, s.unlocked.map((r) => r.days), title(s));

  MC.petView = {
    /** Cartão compacto para o Resumo. */
    card() {
      const s = P.status(MC.store.data);
      return `<section class="card pet-card" id="pet-card"><div class="pet-small">${look(s)}</div>
        <div><div class="row between"><h2>${U.esc(title(s))}</h2><a href="#pet" class="small">Ver pet</a></div>
          <div class="num"><strong>🔥 ${plural(s.current)}</strong> <span class="muted small">· recorde ${s.best}</span></div>
          <div class="small">${message(s)}</div></div></section>`;
    },
  };

  MC.views.pet = {
    title: 'Pet',
    render() {
      const data = MC.store.data, s = P.status(data);
      const stat = (label, value, id) => `<div id="${id}"><div class="muted small">${label}</div><div class="num stat-value">${value}</div></div>`;
      const today = data.profile && MC.adherence.weeks(data).includes(U.weekStart(U.iso()))
        ? MC.adherence.evaluateWeek(data, U.weekStart(U.iso()), U.iso()).days[U.weekday(U.iso())] : null;
      return `<div class="head"><h1>Meu Pet</h1><button class="primary" data-action="pet-name">${s.name ? 'Renomear' : 'Dar um nome'}</button></div>
        <div class="stack"><section class="card pet-stage stack">
          <div class="pet-big">${look(s)}</div><h2 id="pet-name">${U.esc(title(s))}</h2><p style="margin:0">${message(s)}</p>
          ${data.profile ? '' : '<div><a href="#perfil">Criar meu perfil</a></div>'}
          ${today?.score != null ? `<div class="small muted">Hoje, até agora: ${today.score}% (só conta quando o dia terminar).</div>` : ''}</section>
        <section class="card stack"><div class="stats">${stat('Sequência atual', plural(s.current), 'pet-current')}${stat('Recorde', plural(s.best), 'pet-best')}
          ${stat('Dias concluídos', s.total, 'pet-total')}${stat('Recompensas', `${s.unlocked.length} de ${P.REWARDS.length}`, 'pet-count')}</div>${progress(s)}</section>
        <section class="card"><header><h2>Recompensas</h2></header><ul class="list">${P.REWARDS.map((r) => {
          const got = s.unlocked.includes(r);
          return `<li class="reward ${got ? 'got' : ''}" data-days="${r.days}"><div><div>${got ? '✓' : '🔒'} ${r.name}</div><div class="small muted">${r.days} dias seguidos</div></div><span class="tag ${got ? 'ok' : 'est'}">${got ? 'Desbloqueada' : 'Bloqueada'}</span></li>`;
        }).join('')}</ul></section>
        <div class="small muted">Sequência, recorde e recompensas são da fase atual; os de fases anteriores ficam em Minhas Fases. Cada dia usa a mesma adesão do Meu Perfil: refeições cumpridas, meta calórica e limite de refeições livres. Refeição livre que substitui uma planejada conta como cumprida. Dia sem refeição planejada não soma nem interrompe.</div></div>`;
    },
    actions: { 'pet-name': () => nameForm() },
  };
})();
