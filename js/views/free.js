/** Refeição livre: avulsa ou substituindo uma refeição planejada. */
(function () {
  const MC = window.MC;
  const { util: U, ui } = MC;
  const DAYS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];

  const find = (id) => (MC.store.data.freeMeals || []).find((x) => x.id === id);

  /** Refeições do plano do dia (e a já substituída, mesmo que tenha saído do plano). */
  function options(date, item) {
    const s = MC.store, taken = MC.adherence.replacements(s.data, date);
    const list = [...s.mealsFor(date)].sort((a, b) => a.time.localeCompare(b.time))
      .filter((m) => !taken[m.id] || taken[m.id].id === item?.id)
      .map((m) => [m.id, `${m.time} · ${m.name} (${U.fmt(s.mealOn(date, m).total.kcal)} kcal)`]);
    const r = item?.replaces;
    if (r && item.date === date && !list.some(([id]) => id === r.mealId)) list.push([r.mealId, `${r.mealName} (fora do plano atual)`]);
    return list;
  }

  function form(item, preset = {}) {
    const date = item?.date || preset.date || MC.state.date;
    const mealId = item?.replaces?.mealId || preset.mealId || '';
    const html = (list, value) => list.map(([v, l]) => `<option value="${U.esc(v)}" ${v === value ? 'selected' : ''}>${U.esc(l)}</option>`).join('');
    ui.form({
      title: item ? 'Editar refeição livre' : 'Nova refeição livre',
      fields: [
        { name: 'mode', label: 'O que fazer', type: 'select', value: mealId ? 'replace' : 'extra', wide: true, options: [['extra', 'Adicionar sem substituir nenhuma refeição'], ['replace', 'Substituir uma refeição planejada']] },
        { name: 'wd', label: 'Dia da semana', type: 'select', value: String(U.weekday(date)), options: DAYS.map((l, i) => [String(i), l]), wide: true },
        { name: 'mealId', label: 'Refeição substituída', type: 'select', value: mealId, options: options(date, item), wide: true },
        { name: 'name', label: 'Nome da refeição livre', value: item?.name, required: true, wide: true },
        { name: 'date', label: 'Data', type: 'date', value: date, required: true },
        { name: 'kcal', label: 'Calorias estimadas (kcal)', type: 'number', value: item?.kcal, required: true },
        { name: 'notes', label: 'Observações (opcional)', type: 'textarea', value: item?.notes, wide: true },
      ],
      onChange(f, changed) {
        const el = f.elements;
        // O dia da semana e a data andam juntos.
        if (changed === 'wd' && el.date.value) el.date.value = U.addDays(U.weekStart(el.date.value), Number(el.wd.value));
        if (changed === 'date' && el.date.value) el.wd.value = String(U.weekday(el.date.value));
        if (changed === 'wd' || changed === 'date') el.mealId.innerHTML = html(options(el.date.value || date, item), el.mealId.value);
        const replace = el.mode.value === 'replace';
        [el.wd, el.mealId].forEach((x) => { x.closest('label').hidden = !replace; });
      },
      onSubmit: (v) => {
        if (!(v.kcal > 0 && v.kcal <= 20000)) throw new Error('Informe as calorias, entre 1 e 20000 kcal.');
        if (v.notes.length > 500) throw new Error('Observações: use até 500 caracteres.');
        const entry = { id: item?.id || U.uid('free'), name: v.name, date: v.date, kcal: v.kcal, ...(v.notes ? { notes: v.notes } : {}) };
        if (v.mode === 'replace') {
          // O select é refeito quando a data muda: lê o valor direto da janela.
          const chosen = document.getElementById('f_mealId').value;
          const meal = MC.store.mealsFor(v.date).find((m) => m.id === chosen);
          const same = item?.replaces && item.replaces.mealId === chosen && item.date === v.date;
          if (!meal && !same) throw new Error('Escolha a refeição que será substituída.');
          // Fotografia do que estava planejado, para o histórico.
          entry.replaces = same ? item.replaces : { mealId: meal.id, mealName: meal.name, kcal: MC.store.mealOn(v.date, meal).total.kcal };
        }
        MC.store.saveFree(entry);
        const other = U.weekStart(entry.date) !== U.weekStart(MC.state.date);
        ui.toast(other ? `Salva na semana de ${U.fmtDate(U.weekStart(entry.date))}` : entry.replaces ? `${entry.replaces.mealName}: substituída` : 'Refeição livre salva');
      },
    });
  }

  const actions = {
    'free-add': () => form(),
    'free-edit': (el) => form(find(el.dataset.id)),
    'free-swap': (el) => form(null, { mealId: el.dataset.id, date: MC.state.date }),
    'free-undo': (el) => {
      const x = find(el.dataset.id);
      ui.confirm(`Desfazer a substituição de “${x.replaces.mealName}”? A refeição planejada volta a valer como antes. “${x.name}” continua salva como refeição livre avulsa (para apagá-la, use ✕).`,
        () => MC.store.update((d) => { delete d.freeMeals.find((y) => y.id === x.id).replaces; }), 'Desfazer substituição');
    },
    'free-del': (el) => ui.confirm(find(el.dataset.id)?.replaces ? 'Excluir esta refeição livre? A refeição planejada que ela substituía volta a valer como antes.' : 'Excluir esta refeição livre?',
      () => MC.store.update((d) => { d.freeMeals = d.freeMeals.filter((x) => x.id !== el.dataset.id); })),
  };

  MC.free = { form, actions };
})();
