/** Utilidades gerais. Todo o app vive no namespace global MC (sem módulos ES,
 *  para funcionar tanto no GitHub Pages quanto abrindo o index.html direto). */
(function (root) {
  const MC = (root.MC = root.MC || {});
  let seq = 0;
  MC.views = {};

  MC.util = {
    uid: (p = 'id') => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`,

    /** Data LOCAL em AAAA-MM-DD (toISOString usaria UTC e trocaria o dia à noite no Brasil). */
    iso(d = new Date()) {
      const z = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
    },
    parseDate: (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); },
    addDays(s, n) { const d = this.parseDate(s); d.setDate(d.getDate() + n); return this.iso(d); },
    /** Dia da semana: 0 = segunda … 6 = domingo. */
    weekday(s) { return (this.parseDate(s).getDay() + 6) % 7; },
    /** Segunda-feira da semana da data. */
    weekStart(s) { return this.addDays(s, -((this.parseDate(s).getDay() + 6) % 7)); },
    fmtDate(s, opts = { day: '2-digit', month: '2-digit' }) { return this.parseDate(s).toLocaleDateString('pt-BR', opts); },

    fmt: (n, dec = 0) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: dec }),
    /** Aceita "1,5" e "1.5". Retorna NaN para texto inválido ou vazio. */
    num(v) {
      if (typeof v === 'number') return v;
      const s = String(v ?? '').trim().replace(',', '.');
      return s === '' ? NaN : Number(s);
    },
    esc: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    clone: (o) => JSON.parse(JSON.stringify(o)),
  };
})(typeof window !== 'undefined' ? window : globalThis);
