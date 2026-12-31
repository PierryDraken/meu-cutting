/** Componentes de interface: formulários em janela, avisos e trechos de HTML. */
(function () {
  const MC = window.MC;
  const U = MC.util;
  const esc = U.esc;
  const modal = () => document.getElementById('modal');
  let timer;

  const ui = {
    toast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(timer);
      timer = setTimeout(() => t.classList.remove('show'), 3200);
    },

    field(f) {
      const attrs = `name="${f.name}" id="f_${f.name}"`;
      const wide = f.wide ? ' wide' : '';
      if (f.type === 'checkbox') return `<label class="check${wide}"><input type="checkbox" ${attrs} ${f.value ? 'checked' : ''}> ${esc(f.label)}</label>`;
      if (f.type === 'html') return `<div class="${wide.trim()}">${f.html}</div>`;
      const control = f.type === 'textarea'
        ? `<textarea ${attrs} rows="4" maxlength="2000">${esc(f.value ?? '')}</textarea>`
        : f.type === 'select'
        ? `<select ${attrs}>${f.options.map(([v, l]) => `<option value="${esc(v)}" ${v === f.value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
        : `<input ${attrs} type="${f.type === 'number' || !f.type ? 'text' : f.type}" ${f.type === 'number' ? 'inputmode="decimal"' : 'maxlength="100"'} value="${esc(f.type === 'number' && typeof f.value === 'number' ? String(f.value).replace('.', ',') : f.value ?? '')}">`;
      return `<label class="field${wide}">${esc(f.label)}${control}</label>`;
    },

    /** Abre um formulário. Campos number chegam convertidos (vazio → null).
     *  onSubmit lança Error para mostrar a mensagem e manter a janela aberta. */
    form({ title, fields, onSubmit, submit = 'Salvar', onChange }) {
      const d = modal();
      d.innerHTML = `<form novalidate><h2>${esc(title)}</h2><div class="form-grid">${fields.map(ui.field).join('')}</div>
        <div class="error" role="alert"></div>
        <div class="row" style="justify-content:flex-end"><button type="button" data-close>Cancelar</button><button class="primary">${esc(submit)}</button></div></form>`;
      const form = d.querySelector('form');
      d.querySelector('[data-close]').onclick = () => d.close();
      const read = () => {
        const out = {};
        fields.filter((f) => f.type !== 'html').forEach((f) => {
          const el = form.elements[f.name];
          if (f.type === 'checkbox') out[f.name] = el.checked;
          else if (f.type === 'number') {
            const raw = el.value.trim();
            const n = U.num(raw);
            if (raw && !(Number.isFinite(n) && n >= 0)) throw new Error(`"${f.label}": informe um número igual ou maior que zero.`);
            if (!raw && f.required) throw new Error(`Preencha "${f.label}".`);
            out[f.name] = raw ? n : null;
          } else {
            out[f.name] = el.value.trim();
            if (f.required && !out[f.name]) throw new Error(`Preencha "${f.label}".`);
          }
        });
        return out;
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        try {
          onSubmit(read());
          d.close();
          MC.app.render();
        } catch (err) { form.querySelector('.error').textContent = err.message; }
      };
      if (onChange) { form.oninput = (e) => onChange(form, e.target.name); onChange(form, null); }
      d.showModal();
    },

    confirm(message, action, label = 'Excluir') {
      ui.form({ title: 'Confirmar', submit: label, fields: [{ name: '_m', type: 'html', wide: true, html: `<p>${esc(message)}</p>` }], onSubmit: action });
    },

    /** Executa ação simples (sem formulário) mostrando erros. */
    run(fn, ok) {
      try { fn(); MC.app.render(); if (ok) ui.toast(ok); } catch (e) { ui.toast(e.message); }
    },

    demo: (x) => (x ? ' <span class="tag demo">DEMO</span>' : ''),
    est: (x) => (x ? ' <span class="tag est" title="Contém valor ou peso de medida estimado">≈ estimado</span>' : ''),
    /** Quantidade legível (já escapada). Recebe uma linha calculada (com unitLabel). */
    qty(i) {
      const n = U.fmt(i.qty, 2), label = i.unit === 'g' ? 'g' : i.unitLabel || MC.nutrition.UNITS[i.unit] || 'medida';
      const plural = { unidade: 'unidades', colher: 'colheres', concha: 'conchas', 'colher de sopa': 'colheres de sopa', 'colher de chá': 'colheres de chá', 'colher de servir': 'colheres de servir', 'xícara de chá': 'xícaras de chá', 'copo americano': 'copos americanos', 'copo médio': 'copos médios', fatia: 'fatias', porção: 'porções', bife: 'bifes', filé: 'filés' };
      if (i.unit === 'g') return `${n} g`;
      if (i.qty <= 1) return `${n} ${esc(label)}`;
      return plural[label] ? `${n} ${plural[label]}` : `${n} × ${esc(label)}`;
    },
    macros: (t) => `${t.estimated ? '≈ ' : ''}${U.fmt(t.kcal)} kcal · P ${U.fmt(t.p, 1)} g · C ${U.fmt(t.c, 1)} g · G ${U.fmt(t.f, 1)} g`,
    progress(value, goal) {
      const pct = goal > 0 ? (value / goal) * 100 : 0;
      return `<div class="bar ${pct > 105 ? 'over' : ''}" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100, pct)}%"></i></div>`;
    },
    /** Comparação lado a lado de dois totais. */
    compare(a, b, la = 'Atual', lb = 'Nova') {
      const d = MC.nutrition.diff(a, b);
      const rows = [['Calorias', 'kcal', 'kcal', 0], ['Proteínas', 'p', 'g', 1], ['Carboidratos', 'c', 'g', 1], ['Gorduras', 'f', 'g', 1]];
      const sign = (v, dec) => { const r = U.fmt(Math.abs(v), dec); return r === '0' ? '0' : (v > 0 ? '+' : '−') + r; };
      return `<div class="table-wrap"><table><thead><tr><th></th><th>${esc(la)}${a.estimated ? ' ≈' : ''}</th><th>${esc(lb)}${b.estimated ? ' ≈' : ''}</th><th>Diferença</th></tr></thead><tbody>${rows
        .map(([name, k, u, dec]) => `<tr><td>${name}</td><td>${U.fmt(a[k], dec)} ${u}</td><td>${U.fmt(b[k], dec)} ${u}</td><td>${sign(d[k], dec)} ${u}</td></tr>`).join('')}</tbody></table></div>`;
    },
    dateBar() {
      const date = MC.state.date;
      return `<div class="datebar"><button data-action="day-prev" aria-label="Dia anterior">‹</button>
        <input type="date" data-change="day-set" value="${date}" aria-label="Data">
        <button data-action="day-next" aria-label="Próximo dia">›</button>
        ${date !== U.iso() ? '<button data-action="day-today">Hoje</button>' : ''}</div>`;
    },
  };
  MC.ui = ui;
})();
