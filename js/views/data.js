/** Backup, restauração e limpeza de dados. */
(function () {
  const MC = window.MC;
  const { util: U, ui } = MC;

  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  MC.views.data = {
    title: 'Dados',
    download,
    render() {
      return `<div class="head"><h1>Meus dados</h1></div><div class="grid two">
        <section class="card stack"><h2>Backup</h2><p class="muted small">Os dados ficam só neste navegador. Limpar o navegador apaga tudo — exporte com frequência.</p>
          <button class="primary" data-action="export">Exportar backup (JSON)</button></section>
        <section class="card stack"><h2>Restaurar</h2><p class="muted small">Substitui todos os dados atuais pelos do arquivo.</p>
          <label class="field">Arquivo de backup<input type="file" accept=".json,application/json" data-change="import"></label></section>
        <section class="card stack"><h2>Dados demonstrativos</h2><p class="muted small">Apaga o que tem a marca DEMO e mantém o que você criou ou editou. Alimentos DEMO usados nas suas refeições ficam.</p>
          <button data-action="remove-demo" ${MC.store.hasDemo() ? '' : 'disabled'}>Remover dados demonstrativos</button>
          <button data-action="load-demo">Recarregar demonstração</button></section>
        <section class="card stack"><h2>Zona de risco</h2><button class="danger" data-action="wipe">Apagar todos os dados</button></section>
        <section class="card span-all small muted">Biblioteca: TACO 4ª ed. (NEPA/UNICAMP, 2011) e, para itens que ela não traz, TBCA (USP/FoRC), obtidos de compilação de terceiros. Carboidratos: na TACO incluem a fibra; na TBCA são os disponíveis (sem fibra). Medidas caseiras: IBGE (POF, Tabela de Medidas Referidas), médias aproximadas. As metas iniciais são ilustrativas e não são recomendação nutricional.</section>
      </div>`;
    },
    changes: {
      import(el) {
        const file = el.files[0];
        if (!file) return;
        file.text().then((text) => {
          const b = MC.store.parseBackup(text);
          ui.confirm(`Substituir os dados atuais por este backup (${(b.data.week ? b.data.week.flat() : b.data.meals).length} refeições, ${Object.keys(b.data.days).length} dias)?`, () => MC.store.restore(text), 'Restaurar');
        }).catch((e) => ui.toast(e.message));
        el.value = '';
      },
    },
    actions: {
      export: () => { download(`meu-cutting-backup-${U.iso()}.json`, MC.store.exportJSON()); ui.toast('Backup gerado'); },
      'remove-demo': () => ui.confirm('Remover os dados demonstrativos?', () => MC.store.removeDemo(), 'Remover'),
      'load-demo': () => ui.confirm('Isso SUBSTITUI todos os seus dados pela demonstração. Exporte um backup antes.', () => MC.store.replace(MC.seed.demo()), 'Substituir'),
      wipe: () => ui.confirm('Apagar refeições, alimentos, histórico, pesagens, relatórios, fases, pet e metas? Não há como desfazer.', () => MC.store.replace({ ...MC.seed.empty(), goals: MC.seed.goals(true) }), 'Apagar tudo'),
    },
  };
})();
