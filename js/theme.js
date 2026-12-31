/** Cores das abas: um azul por aba, do mais forte ao mais claro.
 *  A paleta é calculada a partir da QUANTIDADE de abas (app.js), então uma aba nova
 *  redistribui todos os tons sozinha. Não há cor fixa por aba. */
(function (root) {
  const MC = root.MC;
  const FILL = ['#0755c9', '#c2e1fd']; // botões e preenchimentos: forte → claro
  const INK = ['#4a8cff', '#d4eaff'];  // texto, ícones e linhas sobre o grafite (contraste ≥ 4,5)
  const DARK_TEXT = '#0b1424';

  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const gamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  const luminance = (h) => { const [r, g, b] = rgb(h).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

  /* Mistura em OKLab: os passos parecem iguais aos olhos. */
  function lab(h) {
    const [r, g, b] = rgb(h).map(linear);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  function hex([L, A, B]) {
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    const out = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    return '#' + out.map((c) => Math.round(Math.min(1, Math.max(0, gamma(c))) * 255).toString(16).padStart(2, '0')).join('');
  }
  const mix = ([a, b], t) => { const x = lab(a), y = lab(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };

  function palette(count) {
    return Array.from({ length: count }, (_, i) => {
      const t = count > 1 ? i / (count - 1) : 0;
      const fill = mix(FILL, t);
      // Branco nos tons fortes, escuro nos claros; nos intermediários, o que der contraste ≥ 4,5.
      const on = ['#ffffff', DARK_TEXT].find((c) => contrast(fill, c) >= 4.5) || '#000000';
      return { fill, ink: mix(INK, t), on };
    });
  }

  /** Aplica a cor da aba atual: o CSS usa só estas variáveis. */
  function apply(color, el = document.documentElement) {
    const set = (k, v) => el.style.setProperty(k, v);
    set('--accent', color.ink);
    set('--accent-strong', color.fill);
    set('--on-accent', color.on);
    set('--accent-soft', `${color.ink}22`);
    set('--accent-line', `${color.ink}66`);
  }

  MC.theme = { palette, apply, contrast };
})(typeof window !== 'undefined' ? window : globalThis);
