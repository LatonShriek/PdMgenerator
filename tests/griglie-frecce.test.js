// Griglie-Conteggio: una consegna di gruppo sulle frecce non nomina mai frecce che nella griglia non ci sono.
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'js/generators/griglie.js'), 'utf8');
const c = vm.createContext({ MAX_LEVEL: 32, state: {}, console, Math });
vm.runInContext(src + '\nthis.__x = { familyPredicates, GRID_CATEGORY_POOLS };', c);
const { familyPredicates, GRID_CATEGORY_POOLS } = c.__x;

test('frecce: in ogni variante la consegna elenca solo frecce presenti, ed esattamente quelle contate', () => {
  for (const pool of GRID_CATEGORY_POOLS.arrows.variants) {
    for (const p of familyPredicates(pool)) {
      const listed = Array.from(p.plain.match(/\(([^)]*)\)/)[1].split(" "));
      assert.ok(listed.length >= 2, `${pool.join('')}: ${p.plain}`);
      for (const s of listed) assert.ok(pool.includes(s), `${pool.join('')}: «${s}» non è nella griglia (${p.plain})`);
      assert.strictEqual(Array.from(pool).filter(s => p.f({ sym: s })).sort().join(""), [...listed].sort().join(""));
    }
  }
});

// Nelle consegne generate: ogni alternativa nominata ha almeno una cella, ogni «tranne» ne toglie almeno una.
test('consegne generate: tutto ciò che è nominato è presente nella griglia', () => {
  const m = vm.createContext({ MAX_LEVEL: 32, state: { materialOverride: {} }, console, Math });
  const all = ['js/util.js', 'js/generators/griglie.js'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
  vm.runInContext(all + '\nthis.g = genGriglie;', m);
  for (let level = 1; level <= 32; level++) {
    const s = m.g(level, []).slides[0];
    assert.strictEqual(s.rules.length, 10, `livello ${level}`);
    for (const r of s.rules) if (r.complete) assert.ok(r.complete(s.cells), `livello ${level}: ${r.text}`);
  }
});
