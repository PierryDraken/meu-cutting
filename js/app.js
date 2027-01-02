/** Inicialização, roteamento por #hash e delegação de eventos. */
(function () {
  const MC = window.MC;
  const { util: U, ui } = MC;
  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const ROUTES = {
    dashboard: ['home', 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10'],
    resumo: ['dashboard', 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z'],
    dieta: ['diet', 'M7 3v7a2 2 0 004 0V3M9 12v9M17 3c-2 1-3 4-3 8h3v10'],
    trocas: ['swap', 'M4 8h14l-4-4M20 16H6l4 4'],
    treino: ['tracking', 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12'],
    evolucao: ['progress', 'M4 4v16h16M7 15l4-5 3 3 5-7'],
    fases: ['phases', 'M5 21V4M5 4h11l-2 4 2 4H5'],
    pet: ['pet', 'M9 5L7 2 6 7M15 5l2-3 1 5M5 13a7 8 0 0114 0 7 7 0 01-14 0zM9.5 11.5v.1M14.5 11.5v.1M10 15q2 2 4 0'],
    perfil: ['profile', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6'],
    dados: ['data', 'M12 3v12M7 10l5 5 5-5M5 21h14'],
  };
  MC.state = { date: U.iso() };
  let view;

  function render() {
    const route = ROUTES[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
    const changed = view !== MC.views[ROUTES[route][0]];
    view = MC.views[ROUTES[route][0]];
    const y = window.scrollY;
    // Cada passo é independente: uma falha não impede os outros nem a tela.
    [() => MC.store.syncAdherence(), () => MC.store.syncReports(), () => MC.phases.sync(MC.store), () => MC.store.syncPet()]
      .forEach((sync) => { try { sync(); } catch (e) { console.warn('Não foi possível atualizar:', e); } });
    // Um azul por aba, calculado pela quantidade de abas.
    const colors = MC.theme.palette(Object.keys(ROUTES).length);
    MC.theme.apply(colors[Object.keys(ROUTES).indexOf(route)]);
    document.getElementById('nav').innerHTML = `<div class="brand">Meu <span>Cutting</span></div>${Object.entries(ROUTES)
      .map(([r, [name, d]], i) => `<a href="#${r}" style="--tab:${colors[i].ink}" ${r === route ? 'aria-current="page"' : ''}>${icon(d)}<span>${MC.views[name].title}</span></a>`).join('')}`;
    document.getElementById('banner').innerHTML = MC.store.hasDemo()
      ? '<div class="notice"><strong>Modo demonstração:</strong> itens marcados como DEMO e as metas iniciais são exemplos, não uma dieta recomendada. <a href="#dados">Gerenciar</a></div>'
      : MC.store.data.goals.demo ? '<div class="notice">As metas atuais são <strong>ilustrativas</strong>. <a href="#evolucao">Defina as suas</a></div>' : '';
    const el = document.getElementById('view');
    el.innerHTML = view.render();
    view.afterRender?.(el);
    document.title = `${view.title} · Meu Cutting`;
    window.scrollTo(0, changed ? 0 : y);
  }
  MC.app = { render };

  const shared = {
    'day-prev': () => { MC.state.date = U.addDays(MC.state.date, -1); render(); },
    'day-next': () => { MC.state.date = U.addDays(MC.state.date, 1); render(); },
    'day-today': () => { MC.state.date = U.iso(); render(); },
  };

  function start() {
    const main = document.getElementById('view');
    try {
      MC.store = MC.storage.createStore(window.localStorage);
      MC.store.load();
    } catch (e) {
      // Não sobrescreve nada: oferece baixar o conteúdo bruto.
      main.innerHTML = `<div class="card stack"><h1>Não foi possível abrir seus dados</h1><p>${U.esc(e.message)}</p>
        <p class="muted">Nada foi apagado. Verifique se o navegador permite armazenamento local.</p><button id="raw">Baixar dados brutos</button></div>`;
      document.getElementById('raw').onclick = () => MC.views.data.download('meu-cutting-dados-brutos.json', MC.store.rawDump());
      return;
    }
    main.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const fn = shared[el.dataset.action] || view.actions?.[el.dataset.action];
      if (fn) fn(el);
    });
    main.addEventListener('change', (e) => {
      const name = e.target.dataset.change;
      if (name === 'day-set') { if (e.target.value) MC.state.date = e.target.value; render(); } else if (name) view.changes[name](e.target);
    });
    main.addEventListener('input', (e) => { const name = e.target.dataset.input; if (name) view.inputs[name](e.target); });
    window.addEventListener('hashchange', render);
    // Gráficos são desenhados na largura atual: redesenha ao girar o celular ou redimensionar.
    let width = window.innerWidth, resize;
    window.addEventListener('resize', () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      clearTimeout(resize);
      resize = setTimeout(() => view.afterRender?.(document.getElementById('view')), 150);
    });
    // Outra aba alterou os dados: recarrega para não sobrescrever.
    window.addEventListener('storage', (e) => {
      if (e.key && !e.key.startsWith('meucutting:')) return;
      try { MC.store.load(); document.getElementById('modal').close(); render(); ui.toast('Dados atualizados em outra aba'); } catch (err) { ui.toast(err.message); }
    });
    // App reaberto em outro dia (PWA em segundo plano): quem estava em "hoje" avança junto,
    // e a nova semana começa com a lista de refeições livres vazia.
    let today = U.iso();
    document.addEventListener('visibilitychange', () => {
      const now = U.iso();
      if (document.visibilityState !== 'visible' || now === today) return;
      if (MC.state.date === today) MC.state.date = now;
      today = now;
      if (!document.getElementById('modal').open) render();
    });
    render();
  }
  start();

  // PWA: registra o service worker. Só em http(s) — abrindo o arquivo direto, o app segue como antes.
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' })
        .catch((e) => console.warn('Service worker não registrado:', e));
    });
  }
})();
