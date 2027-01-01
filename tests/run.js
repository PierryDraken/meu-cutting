// Uso: node tests/run.js
['util', 'nutrition', 'adherence', 'library', 'seed', 'storage', 'report', 'pet', 'phases', 'cycles', 'theme'].forEach((f) => require(`../js/${f}.js`));
require('./tests.js');
const results = globalThis.MC_TEST_RESULTS;
results.forEach(([ok, name]) => console.log(`${ok ? 'OK   ' : 'FALHA'} ${name}`));
const failed = results.filter(([ok]) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} testes passaram`);
process.exit(failed ? 1 : 0);
