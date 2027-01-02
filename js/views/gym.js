/** Diário de musculação: uma sessão = nome, músculos, data e observações.
 *  Registros antigos (exercício, séries, repetições, carga) são preservados;
 *  os de um mesmo dia aparecem juntos e contam como um treino. */
(function () {
  const MC = window.MC;
  const { util: U, ui } = MC;
  const WEEKS_PER_PAGE = 4;
  let shown = WEEKS_PER_PAGE;

  const isOld = (x) => x.name === undefined;
  const oldLine = (x) => `${x.exercise}: ${U.fmt(x.sets)}×${U.fmt(x.reps)}, ${U.fmt(x.load, 2)} kg`;
  const longDate = (d) => U.fmtDate(d, { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

  /** Todas as sessões, da data mais recente para a mais antiga. */
  function sessions() {
    const out = [];
    Object.entries(MC.store.data.days).sort(([a], [b]) => b.localeCompare(a)).forEach(([date, day]) => {
      day.strength.filter((x) => !isOld(x)).reverse().forEach((x) => out.push({ date, entry: x }));
      const old = day.strength.filter(isOld);
      if (old.length) out.push({ date, old });
    });
    return out;
  }

  /** ref: null (novo), {date, entry} ou {date, old} (converte o dia antigo ao salvar). */
  function form(ref) {
    const entry = ref?.entry, old = ref?.old;
    ui.form({
      title: ref ? 'Editar treino' : 'Registrar treino',
      fields: [
        { name: 'name', label: 'Nome do treino (ex.: Pull Day)', value: entry?.name ?? (old ? 'Musculação' : ''), required: true, wide: true },
        { name: 'muscles', label: 'Músculos trabalhados (ex.: costas e bíceps)', value: entry?.muscles, required: true, wide: true },
        { name: 'date', label: 'Data do treino', type: 'date', value: ref?.date || MC.state.date, required: true, wide: true },
        { name: 'notes', label: 'Observações (opcional)', type: 'textarea', value: entry?.notes ?? (old ? old.map(oldLine).join('\n') : ''), wide: true },
      ],
      onSubmit(v) {
        if (v.notes.length > 2000) throw new Error('Observações: use até 2000 caracteres.');
        const next = { id: entry?.id || U.uid('s'), name: v.name, muscles: v.muscles, notes: v.notes };
        MC.store.update((d) => {
          const target = MC.store.ensureDay(d, v.date);
          if (ref) {
            const source = d.days[ref.date];
            const i = source.strength.findIndex((x) => x.id === entry?.id);
            // Mesma data: mantém a posição. Outra data ou registro antigo: remove da origem.
            if (entry && ref.date === v.date) { source.strength[i] = next; return; }
            source.strength = source.strength.filter((x) => (old ? !isOld(x) : x.id !== entry.id));
          }
          target.strength.push(next);
        });
        ui.toast('Treino salvo');
      },
    });
  }

  function item({ date, entry, old }) {
    const demo = entry ? entry.demo : old.every((x) => x.demo);
    const body = entry
      ? `<h3>${U.esc(entry.name)}${ui.demo(demo)}</h3><div class="small">${U.esc(entry.muscles)}</div>
         <div class="small muted">${longDate(date)}</div>${entry.notes ? `<div class="small muted notes">${U.esc(entry.notes)}</div>` : ''}`
      : `<h3>Treino (registro anterior)${ui.demo(demo)}</h3><div class="small muted">${longDate(date)}</div>
         <div class="small muted notes">${old.map((x) => U.esc(oldLine(x))).join('\n')}</div>`;
    const ref = `data-date="${date}" data-id="${U.esc(entry ? entry.id : '')}"`;
    return `<li><div>${body}</div><div class="row"><button class="sm" data-action="gym-edit" ${ref}>Editar</button>
      <button class="sm danger" data-action="gym-del" ${ref} aria-label="Excluir treino">✕</button></div></li>`;
  }

  const find = (el) => sessions().find((s) => s.date === el.dataset.date && (el.dataset.id ? s.entry?.id === el.dataset.id : !!s.old));

  MC.gym = {
    sessions,
    card(date, goal) {
      const s = MC.store, start = U.weekStart(date);
      const inWeek = s.weekSessions(date);
      const weeks = {};
      sessions().forEach((x) => (weeks[U.weekStart(x.date)] ||= []).push(x));
      const keys = Object.keys(weeks);
      return `<section class="card" id="gym-card"><header><h2>Musculação</h2><button class="sm primary" data-action="gym-add">+ Registrar treino</button></header>
        <div class="num">${inWeek} / ${U.fmt(goal)} treinos na semana de ${U.fmtDate(start)} a ${U.fmtDate(U.addDays(start, 6))}</div>${ui.progress(inWeek, goal)}
        ${keys.slice(0, shown).map((w) => `<h3 style="margin-top:14px">Semana de ${U.fmtDate(w)} a ${U.fmtDate(U.addDays(w, 6))} <span class="muted small">· ${weeks[w].length} treino(s)</span></h3>
          <ul class="list">${weeks[w].map(item).join('')}</ul>`).join('') || '<div class="empty">Nenhum treino registrado.</div>'}
        ${keys.length > shown ? '<button class="sm" data-action="gym-more">Mostrar semanas anteriores</button>' : ''}</section>`;
    },
    actions: {
      'gym-add': () => form(null),
      'gym-edit': (el) => form(find(el)),
      'gym-del': (el) => {
        const ref = find(el);
        ui.confirm(ref.old ? 'Excluir o registro anterior deste dia (todos os exercícios)?' : 'Excluir este treino?', () => MC.store.update((d) => {
          const day = d.days[ref.date];
          day.strength = day.strength.filter((x) => (ref.old ? !isOld(x) : x.id !== ref.entry.id));
        }));
      },
      'gym-more': () => { shown += WEEKS_PER_PAGE; MC.app.render(); },
    },
  };
})();
