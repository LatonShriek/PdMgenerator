// Esportazione dei profili: filtro dei campi, niente nomi, codici, limiti delle opzioni uguali ai controlli dell'app.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const P = require('../js/profili/profili-export.js');

const ctx = {
  exercises: [{ id: 'griglie', name: 'Griglie-Conteggio' }, { id: 'fascicolo', name: 'Fascicolo' }],
  materials: { griglie: [{ id: 'auto', label: 'Auto' }, { id: 'digits', label: 'Cifre' }] },
  defaults: { griglieRowsOverride: null }, settingKeys: ['materialOverride', 'griglieRowsOverride', 'digitRule'], maxLevel: 32,
};

test('nel file non entrano nomi né campi non previsti', () => {
  const data = P.buildExport([{
    code: 'P01', group: 'Mario Rossi', onlineRead: true,
    progress: { u: 1000, nome: 'Mario Rossi', levels: { griglie: 5, altro: 3 }, ex: { griglie: { log: [{ t: 2000, level: 5, pct: 80, nota: 'diagnosi segreta' }] } } },
    settings: { griglieRowsOverride: 6, digitRule: 'testo libero con Mario Rossi', note: 'Mario Rossi', materialOverride: { griglie: 'digits', x: 'Mario Rossi' } },
    history: { materialHistory: { usedGriglie: ['a', 'b', { nome: 'Mario Rossi' }] } },
  }], ctx, '2026-11-29T00:00:00.000Z', 'letti');
  const text = JSON.stringify(data);
  assert.ok(!/Mario|Rossi|diagnosi/.test(text));
  assert.equal(data.profili[0].esercizi[0].ultimoLivelloImpostato, 5);
  assert.deepEqual(data.profili[0].impostazioni, { materialOverride: { griglie: 'digits' }, griglieRowsOverride: 6 });
  assert.deepEqual(data.profili[0].materialeGiaProposto.materialHistory.usedGriglie, ['a', 'b']);
});

test('un dato mancante resta mancante', () => {
  const p = P.buildProfile({ code: 'P02', progress: null, settings: null }, ctx);
  assert.deepEqual(p.esercizi, []);
  assert.equal(p.impostazioni, null);
});

test('codici: semplici, diversi tra loro e dai nomi', () => {
  assert.equal(P.checkCodes([{ group: 'Anna', code: 'P01' }, { group: 'Gruppo A', code: 'G02' }]), null);
  assert.ok(P.checkCodes([{ group: 'Anna', code: 'anna' }]));
  assert.ok(P.checkCodes([{ group: 'a', code: 'P01' }, { group: 'b', code: 'p01' }]));
  assert.ok(P.checkCodes([{ group: 'a', code: 'Mario Rossi' }]));
  assert.equal(P.nextCode(['P01', 'p02']), 'P03');
});

test('i limiti delle opzioni numeriche sono quelli di js/controls.js', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'controls.js'), 'utf8');
  const found = [...src.matchAll(/numerosityControl\("[^"]+", "(\w+)", (\d+), (\d+),/g)];
  assert.ok(found.length >= 10);
  const all = Object.values(P.OPTIONS).flat();
  for (const [, key, min, max] of found) {
    const o = all.find((x) => x[0] === key);
    assert.ok(o, key);
    assert.deepEqual([o[3], o[4]], [Number(min), Number(max)], key);
  }
});

test('ogni impostazione di gruppo dell\'app è nel catalogo', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'progression.js'), 'utf8');
  const keys = JSON.parse(src.match(/const GROUP_SETTING_KEYS = (\[[\s\S]*?\]);/)[1]);
  const known = new Set(Object.values(P.OPTIONS).flat().map((o) => o[0]));
  const missing = keys.filter((k) => !known.has(k) && k !== 'materialOverride');
  assert.deepEqual(missing.sort(), ['catMode', 'digitRule']); // salvate dall'app ma senza controllo a schermo
});
