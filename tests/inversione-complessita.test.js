// Inversione PdM: scala di complessità del materiale (22 nov 2026): colori 1→2→3 (uguali e diversi), maiuscole e grande/piccolo dall'8, sottolineati dal 10.
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const c = vm.createContext({ console, Math, window: {}, document: {}, MAX_LEVEL: 32 });
const files = ['data/inv-real-block.js', 'data/base.js', 'js/util.js', 'js/state.js', 'js/generators/inversione.js'];
vm.runInContext(files.filter(f => fs.existsSync(path.join(root, f))).map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n') +
  '\nthis.__x = { genInversione, state };', c, { filename: 'inv' });
const { genInversione, state } = c.__x;
state.materialOverride = state.materialOverride || {};

const HEX = { '#D64545': 'red', '#3E9B4F': 'green', '#2F6FD0': 'blue', '#8E44AD': 'violet' };
function stats(level, runs = 30) {
  const o = { colors: new Set(), same: 0, diff: 0, n3: 0, sizes: 0, under: 0, mixedCase: 0, items: 0, maxMarks: 0 };
  for (let r = 0; r < runs; r++) genInversione(level, []).blocks.forEach(b => b.items.forEach(it => {
    o.items++;
    it.marks.forEach(m => o.colors.add(HEX[m.color]));
    o.maxMarks = Math.max(o.maxMarks, it.marks.length);
    if (it.marks.length >= 2) { const k = new Set(it.marks.map(m => m.color)).size; if (k === 1) o.same++; else o.diff++; }
    if (it.marks.length === 3) o.n3++;
    if (it.sizes) o.sizes++;
    if (it.under) { o.under++; assert.ok(it.under.length < [...it.text].length); }
    if (/[a-z]/.test(it.text) && /[A-Z]/.test(it.text)) o.mixedCase++;
  }));
  return o;
}

test('colori: solo rosso fino al 2, verde dal 3, blu dal 7, viola dal 13', () => {
  [1, 2].forEach(l => assert.deepStrictEqual([...stats(l).colors], ['red'], 'livello ' + l));
  const has = (l, col) => stats(l, 60).colors.has(col);
  assert.ok(has(3, 'green') && !has(6, 'blue') && has(7, 'blue') && !has(12, 'violet') && has(13, 'violet'));
});

test('più caratteri colorati: sia dello stesso colore sia di colori diversi', () => {
  const s = stats(10, 60);
  assert.ok(s.same > 5 && s.diff > 5, 'uguali ' + s.same + ' / diversi ' + s.diff);
  const s2 = stats(20, 60); assert.ok(s2.n3 > 0 && s2.same > 5 && s2.diff > 5, 'fino a 3 contrassegni dal 12');
});

test('grande/piccolo dal 5, maiuscole miste dal 6, sottolineati dal 7', () => {
  const l4 = stats(4, 60); assert.strictEqual(l4.sizes + l4.mixedCase + l4.under, 0);
  const l5 = stats(5, 60); assert.ok(l5.sizes > 0 && l5.mixedCase === 0 && l5.under === 0);
  const l6 = stats(6, 60); assert.ok(l6.mixedCase > 0 && l6.under === 0);
  assert.ok(stats(7, 60).under > 0);
});

test('limite di caratteristiche per stringa (colore compreso)', () => {
  for (let level = 1; level <= 32; level++) {
    const max = level <= 4 ? 1 : level <= 10 ? 2 : level <= 18 ? 3 : 4;
    genInversione(level, []).blocks.forEach(b => b.items.forEach(it => {
      const n = 1 + (it.sizes ? 1 : 0) + (it.under ? 1 : 0) + (/[a-z]/.test(it.text) && /[A-Z]/.test(it.text) ? 1 : 0);
      assert.ok(n <= max, `livello ${level}: ${it.text} ha ${n} caratteristiche`);
    }));
  }
});
