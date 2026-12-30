/** Regras nutricionais — funções puras, sem acesso à tela nem ao armazenamento.
 *  Os valores dos alimentos são por 100 g. Arredondamento só na exibição. */
(function (root) {
  const MC = root.MC;
  const KEYS = ['kcal', 'p', 'c', 'f'];
  const UNITS = { g: 'g', un: 'unidade', colher: 'colher', concha: 'concha' };
  const zero = () => ({ kcal: 0, p: 0, c: 0, f: 0 });

  /** Nome comparável: sem acentos, maiúsculas ou espaços repetidos. */
  const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  /** Nome da medida: o definido pelo usuário ou, nos dados antigos, o padrão. */
  const unitLabel = (food, unit) => (unit === 'g' ? 'g' : food?.measures?.[unit]?.label || UNITS[unit] || 'medida');

  /** Gramas de uma unidade da medida; null se o alimento não tem essa medida cadastrada. */
  function gramsPerUnit(food, unit) {
    if (unit === 'g') return 1;
    const m = food && food.measures && food.measures[unit];
    return m && m.g > 0 ? m.g : null;
  }
  const units = (food) => ['g', ...Object.keys(food.measures || {}).filter((u) => gramsPerUnit(food, u) !== null)];
  const isEstimated = (food, unit) => !!(food.estimated || (unit !== 'g' && food.measures?.[unit]?.est));

  /** Calcula um item {foodId, qty, unit} contra a lista de alimentos. */
  function calcItem(item, foods) {
    const food = foods.find((f) => f.id === item.foodId);
    const per = food ? gramsPerUnit(food, item.unit) : null;
    if (per === null || !(item.qty >= 0)) {
      return { ...zero(), name: food ? food.name : 'Alimento removido', qty: item.qty, unit: item.unit, unitLabel: unitLabel(food, item.unit), grams: 0, invalid: true, estimated: false };
    }
    const grams = item.qty * per;
    const out = { name: food.name, qty: item.qty, unit: item.unit, unitLabel: unitLabel(food, item.unit), grams, estimated: isEstimated(food, item.unit), demo: !!food.demo };
    KEYS.forEach((k) => (out[k] = (food[k] * grams) / 100));
    return out;
  }

  /** Soma nutrientes e propaga as marcas "estimado" e "incompleto". */
  function sum(list) {
    const t = { ...zero(), estimated: false, invalid: false };
    list.forEach((x) => {
      KEYS.forEach((k) => (t[k] += x[k] || 0));
      t.estimated = t.estimated || !!x.estimated;
      t.invalid = t.invalid || !!x.invalid;
    });
    return t;
  }
  const calcItems = (items, foods) => {
    const rows = items.map((i) => calcItem(i, foods));
    return { rows, total: sum(rows) };
  };
  const diff = (a, b) => Object.fromEntries(KEYS.map((k) => [k, b[k] - a[k]]));

  /** Quantidade do novo alimento que iguala um nutriente do original.
   *  Gramas: inteiro. Demais medidas: múltiplos de 0,25. null = impossível. */
  function equivalentQty(target, food, unit, key) {
    const per = gramsPerUnit(food, unit);
    if (per === null) return null;
    const perUnit = (food[key] * per) / 100;
    if (!(perUnit > 0) || !(target > 0)) return null;
    const step = unit === 'g' ? 1 : 0.25;
    return Math.max(step, Math.round(target / perUnit / step) * step);
  }

  /* ---------- Gasto energético: Harris-Benedict revisada (1984) ---------- */
  const ACTIVITY = [[1.2, 'Sedentário'], [1.375, 'Levemente ativo'], [1.55, 'Moderadamente ativo'], [1.725, 'Muito ativo'], [1.9, 'Extremamente ativo']];
  const LIMITS = { age: [18, 100], weight: [20, 400], height: [100, 250] };
  const within = (k, v) => typeof v === 'number' && v >= LIMITS[k][0] && v <= LIMITS[k][1];
  /** Retorna {bmr, daily, weekly} sem arredondar, ou null se faltar/for inválido algum dado. */
  function energy(e) {
    if (!e || !['m', 'f'].includes(e.sex) || !Object.keys(LIMITS).every((k) => within(k, e[k])) || !ACTIVITY.some(([f]) => f === e.activity)) return null;
    const bmr = e.sex === 'm'
      ? 88.362 + 13.397 * e.weight + 4.799 * e.height - 5.677 * e.age
      : 447.593 + 9.247 * e.weight + 3.098 * e.height - 4.33 * e.age;
    const daily = bmr * e.activity;
    return { bmr, daily, weekly: daily * 7 };
  }

  /* ---------- Passos (estimativa) ----------
   *  Passo médio de 0,70 m; custo líquido de caminhar ≈ 0,5 kcal por kg por km
   *  (equação de caminhada do ACSM, sem a parcela de repouso, já contida na TMB). */
  const STEP_M = 0.7, KCAL_KG_KM = 0.5;
  const stepsKcal = (steps, weight) => (weight > 0 ? Math.round(((steps * STEP_M) / 1000) * weight * KCAL_KG_KM) : null);

  MC.nutrition = { STEP_M, KCAL_KG_KM, stepsKcal, ACTIVITY, LIMITS, within, energy, KEYS, UNITS, normalize, unitLabel, zero, gramsPerUnit, units, isEstimated, calcItem, calcItems, sum, diff, equivalentQty };
})(typeof window !== 'undefined' ? window : globalThis);
