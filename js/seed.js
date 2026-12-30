/** DADOS DEMONSTRATIVOS. Todo registro criado aqui leva demo:true.
 *  Nutrientes por 100 g: TACO/UNICAMP 4ª ed., conferidos em reproduções online da
 *  tabela (tabelatacoonline.com.br; batata-doce em solufition.com.br).
 *  Pesos das medidas caseiras são ESTIMATIVAS (est:true) — pese os seus. */
(function (root) {
  const MC = root.MC;
  const U = MC.util;

  const m = (g) => ({ g, est: true });
  const food = (id, name, kcal, p, c, f, measures) =>
    ({ id, name, kcal, p, c, f, measures, estimated: false, source: 'TACO 4ª ed. (NEPA/UNICAMP)', demo: true });

  function foods() {
    return [
      food('d_arroz', 'Arroz branco cozido (tipo 1)', 128, 2.5, 28.1, 0.2, { colher: m(25) }),
      food('d_integral', 'Arroz integral cozido', 124, 2.6, 25.8, 1.0, { colher: m(25) }),
      food('d_feijao', 'Feijão carioca cozido', 76, 4.8, 13.6, 0.5, { colher: m(17), concha: m(80) }),
      food('d_frango', 'Peito de frango sem pele grelhado', 159, 32, 0, 2.5, { un: m(100) }),
      food('d_patinho', 'Patinho sem gordura grelhado', 219, 35.9, 0, 7.3, { un: m(100) }),
      food('d_ovo', 'Ovo de galinha cozido', 146, 13.3, 0.6, 9.5, { un: m(50) }),
      food('d_pao', 'Pão francês', 300, 8, 58.6, 3.1, { un: m(50) }),
      food('d_aveia', 'Aveia em flocos', 394, 13.9, 66.6, 8.5, { colher: m(15) }),
      food('d_banana', 'Banana prata', 98, 1.3, 26, 0.1, { un: m(70) }),
      food('d_batata', 'Batata-doce cozida', 77, 0.6, 18.4, 0.1, { colher: m(35), un: m(150) }),
    ];
  }

  function meals() {
    const it = (foodId, qty, unit) => ({ id: U.uid('it'), foodId, qty, unit });
    const meal = (id, name, time, opts) => {
      const options = opts.map(([oname, items], i) => ({ id: `${id}_o${i + 1}`, name: oname, items }));
      return { id, name, time, options, defaultOptionId: options[0].id, demo: true };
    };
    return [
      meal('d_cafe', 'Café da manhã', '07:00', [
        ['Pão com ovos', [it('d_pao', 1, 'un'), it('d_ovo', 2, 'un'), it('d_banana', 1, 'un')]],
        ['Aveia com banana', [it('d_aveia', 3, 'colher'), it('d_banana', 1, 'un'), it('d_ovo', 2, 'un')]],
      ]),
      meal('d_almoco', 'Almoço', '12:30', [
        ['Frango com arroz e feijão', [it('d_frango', 150, 'g'), it('d_arroz', 5, 'colher'), it('d_feijao', 1, 'concha')]],
        ['Patinho com arroz integral', [it('d_patinho', 120, 'g'), it('d_integral', 5, 'colher'), it('d_feijao', 1, 'concha')]],
      ]),
      meal('d_lanche', 'Lanche', '16:00', [
        ['Banana com aveia', [it('d_banana', 2, 'un'), it('d_aveia', 2, 'colher')]],
      ]),
      meal('d_jantar', 'Jantar', '19:30', [
        ['Frango com batata-doce', [it('d_frango', 150, 'g'), it('d_batata', 200, 'g')]],
        ['Omelete com pão', [it('d_ovo', 3, 'un'), it('d_pao', 1, 'un')]],
      ]),
    ];
  }

  /** Metas apenas ilustrativas — NÃO são recomendação nutricional. */
  const goals = (demo = true) => ({ kcal: 1900, p: 140, c: 200, f: 60, water: 2500, cardio: 30, strength: 3, weight: null, demo });

  /** 13 dias anteriores de histórico fictício, para as telas de Evolução. */
  function history(data, today) {
    const days = {};
    for (let n = 13; n >= 1; n--) {
      const date = U.addDays(today, -n);
      const day = { meals: {}, water: [], cardio: [], strength: [], weight: null };
      data.meals.forEach((meal, i) => {
        if ((n + i) % 7 === 0) return; // algumas refeições "puladas"
        const opt = meal.options[(n + i) % meal.options.length];
        const { rows, total } = MC.nutrition.calcItems(opt.items, data.foods);
        day.meals[meal.id] = { optionId: opt.id, items: null, consumed: { mealName: meal.name, optionName: opt.name, rows, total, demo: true } };
      });
      day.water.push({ id: U.uid('w'), ml: 1800 + ((n * 137) % 900), time: '18:00', demo: true });
      if (n % 2) day.cardio.push({ id: U.uid('c'), type: 'Caminhada', minutes: 30 + (n % 3) * 5, km: null, kcal: null, demo: true });
      if (n % 7 === 1 || n % 7 === 3 || n % 7 === 5) day.strength.push({ id: U.uid('s'), name: 'Treino de pernas', muscles: 'Quadríceps e glúteos', notes: '', demo: true });
      if (n % 3 === 1) { day.weight = Math.round((80 + n * 0.09) * 10) / 10; day.weightDemo = true; }
      days[date] = day;
    }
    return days;
  }

  MC.seed = {
    goals,
    empty: () => ({ goals: goals(true), foods: [], meals: [], days: {} }),
    demo(today = U.iso()) {
      const data = { goals: goals(true), foods: foods(), meals: meals(), days: {} };
      data.days = history(data, today);
      return data;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
