// Prova nel browser: il lettore a tocco delle Griglie.
//   - nessun riscontro prima di «Conferma»; un secondo tocco toglie la cella
//   - primo errore: sbagliate segnalate e tolte (non si ritoccano), «Ne manca qualcuna» solo se ne mancano
//   - secondo errore: soluzione (trovate / dimenticate / sbagliate), poi «Avanti»
//   - doppio conteggio in due passaggi; consegne non adatte al tocco sostituite, numero di consegne invariato
//   - riepilogo con omissioni e falsi positivi per tentativo
//   - modo «numero»: tastiera a schermo, «Non è corretto, ricontrolla» senza «di più/di meno», al secondo errore totale
//     giusto e celle evidenziate; doppio conteggio con due caselle; «in quante righe»; riepilogo con eccessi e difetti
//   - cambio di modo: subito se la consegna non ha tentativi, altrimenti dalla successiva; riepilogo diviso per modo
//   - aiuto a tocco: dopo un conteggio sbagliato si sceglie (riprova / tocco, poi tocco / soluzione), totale e celle
//     coperti, due tentativi a tocco, nel doppio solo i totali sbagliati, assente in «in quante righe», riepilogo a parte
//   - numeri di riga e colonna attorno alla griglia; consegne senza «metà», «prime», «ultime»
//   - dall'app, con tocchi veri su tablet: scarica il file, lo apre senza rete e completa la serie a tutti i livelli provati,
//     nei due modi e con cambi di modo
//   CHROMIUM_PATH=/usr/bin/google-chrome node tests/griglie-player-browser.js
const path = require('path'); const fs = require('fs'); const os = require('os');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const errs = [];
const check = (name, cond, extra) => { if (!cond) errs.push(name + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); };
(async () => {
  const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const pg = await b.newPage();
  const appErr = []; pg.on('pageerror', e => appErr.push(e.message));
  await pg.goto('file://' + path.join(__dirname, '..', 'index.html'));

  // 1) comportamento su una griglia costruita a mano
  const html = await pg.evaluate(() => {
    const cells = Array.from({ length: 35 }, (_, i) => ({ row: Math.floor(i / 7), col: i % 7, sym: i < 5 ? '●' : '■', fill: null, border: 'nero', symColor: 'rosso' }));
    const mk = (text, f) => ({ text, matches: f, score: 1 });
    const dbl = { vk: 'double', text: 'Conta separatamente…', matches: c => c.col === 0, score: 3 };
    Object.defineProperty(dbl, 'groups', { value: [{ label: 'A', f: c => c.col === 0 && c.row < 2 }, { label: 'B', f: c => c.col === 0 && c.row > 2 }] });
    return griglieBuildPlayerHtml({ type: 'griglie', slides: [{ rows: 5, cols: 7, cells, rules: [mk('Conta i cerchi.', c => c.sym === '●'), mk('Conta la prima riga.', c => c.row === 0), dbl] }] }, 1);
  });
  const p = await b.newPage({ viewport: { width: 1180, height: 820 } });
  const pErr = []; p.on('pageerror', e => pErr.push(e.message));
  await p.setContent(html); await p.click('#go');
  const cls = () => p.evaluate(() => [...document.querySelectorAll('#grid .s')].map(d => d.className));
  const count = async c => (await cls()).filter(x => x.split(' ').includes(c)).length;
  const tap = async (...ks) => { for (const k of ks) await p.click(`#grid .s[data-k="${k}"]`, { force: true }); };
  const ok = async () => { await p.click('#ok', { force: true }); await p.waitForTimeout(500); };
  const txt = id => p.evaluate(i => document.getElementById(i).textContent, id);
  check('testo con «Tocca»', (await txt('task')) === 'Tocca i cerchi.', await txt('task'));
  check('Conferma spento senza selezione', await p.isDisabled('#ok'));
  await tap(0, 1, 2, 10); await tap(2);
  check('secondo tocco toglie', (await count('sel')) === 3);
  check('nessun riscontro prima di Conferma', (await txt('fb')) === '' && (await count('err')) === 0 && (await count('found')) === 0);
  await ok();   // 2 giuste, 1 sbagliata, 3 mancanti
  check('sbagliata segnalata', (await count('err')) === 1);
  check('le giuste restano selezionate', (await count('sel')) === 2);
  check('Ne manca qualcuna', /Ne manca qualcuna/.test(await txt('fb')));
  await tap(10);
  check('la segnalata non si ritocca', (await count('sel')) === 2 && (await count('err')) === 1);
  await tap(2, 20); await ok();   // secondo errore: trovate 0,1,2; dimenticate 3,4; sbagliate 20 e la 10 del primo tentativo
  check('soluzione', (await count('found')) === 3 && (await count('missed')) === 2 && (await count('wrong')) === 2, await cls());
  check('Avanti', (await txt('ok')) === 'Avanti');
  await tap(3);
  check('soluzione non modificabile', (await count('missed')) === 2);
  await ok();
  // consegna 2: solo omissioni al primo tentativo, poi giusta
  await tap(0, 1); await ok();
  check('solo omissioni: nessuna ✕', (await count('err')) === 0 && !/✕/.test(await txt('fb')) && /Ne manca/.test(await txt('fb')));
  await tap(2, 3, 4, 5, 6); await ok();
  check('giusta al secondo', (await txt('fb')) === 'Giusto!');
  await ok();
  // consegna 3: due passaggi
  check('passaggio 1', /Passaggio 1 di 2: tocca A/.test(await txt('task')));
  await tap(0, 7); await ok(); await ok();
  check('passaggio 2, stessa consegna', /Passaggio 2 di 2: tocca B/.test(await txt('task')) && /Consegna 3 di 3/.test(await txt('prog')));
  await tap(21, 28); await ok(); await ok();
  const fin = (await p.evaluate(() => document.getElementById('msg').innerText)).replace(/\s+/g, ' ');
  for (const [n, re] of [['primo', /primo tentativo 1 \/ 3 \(33%\)/], ['secondo', /secondo tentativo 1 /], ['non risolte', /Non risolte 1 /],
    ['om1', /1° tentativo: omissioni 8 /], ['fp1', /1° tentativo: falsi positivi 1 /], ['om2', /2° tentativo: omissioni 2 /], ['fp2', /2° tentativo: falsi positivi 1 /]]) check('riepilogo ' + n, re.test(fin), fin);
  await p.click('#go2');
  check('Ricomincia', /Consegna 1 di 3/.test(await txt('prog')) && (await count('sel')) === 0);
  check('nessun errore nella pagina', !pErr.length, pErr);

  // 1b) modo «numero» su una griglia costruita a mano (5 righe × 7 colonne)
  const hand = start => pg.evaluate(m => {
    const cells = Array.from({ length: 35 }, (_, i) => ({ row: Math.floor(i / 7), col: i % 7, sym: i < 5 ? '●' : '■', fill: null, border: 'nero', symColor: 'rosso' }));
    const mk = (text, f, extra) => Object.assign({ text, matches: f, score: 1 }, extra);
    const dbl = { vk: 'double', text: 'Conta in due totali separati: A e B.', matches: c => c.col === 0, score: 4 };
    Object.defineProperty(dbl, 'groups', { value: [{ label: 'quanti A', f: c => c.col === 0 && c.row < 2 }, { label: 'quanti B', f: c => c.col === 0 && c.row > 1 }] });
    const rows = mk('In quante righe compare almeno un elemento «x»?', c => c.col === 0 && c.row < 4, { vk: 'rows', score: 2, parts: { A: 0 }, axes: [], base: 'z', count: 4 });
    const deck = { type: 'griglie', slides: [{ rows: 5, cols: 7, cells, rules: [mk('Conta i cerchi.', c => c.sym === '●'), mk('Conta la riga 1.', c => c.row === 0, { score: 1.5 }), dbl] }] };
    const rowsDeck = { type: 'griglie', slides: [{ rows: 5, cols: 7, cells, rules: [rows] }] };
    const num = griglieNumberTask(rows, cells);
    return { html: griglieBuildPlayerHtml(deck, 1, m), rowsN: num.fields[0].n, rowsCells: num.fields[0].set.length };
  }, start);
  const h = await hand('numero');
  check('«in quante righe»: la risposta è il numero di righe', h.rowsN === 4 && h.rowsCells === 4, h);
  const q = await b.newPage({ viewport: { width: 1180, height: 820 } });
  const qErr = []; q.on('pageerror', e => qErr.push(e.message));
  await q.setContent(h.html); await q.click('#go');
  const qt = id => q.evaluate(i => document.getElementById(i).textContent, id);
  const qn = c => q.evaluate(k => document.querySelectorAll('#grid .s.' + k).length, c);
  const type = async str => { for (const d of str) await q.click(`#keys [data-d="${d}"]`); };
  const qok = async () => { await q.click('#ok', { force: true }); await q.waitForTimeout(500); };
  const boxes = () => q.evaluate(() => [...document.querySelectorAll('#boxes .box')].map(x => ({ c: x.className, t: x.innerText.replace(/\s+/g, ' ') })));
  check('numeri di colonna 1–7', (await q.locator('#grid .nc').allTextContents()).join() === '1,2,3,4,5,6,7');
  check('numeri di riga 1–5', (await q.locator('#grid .nr').allTextContents()).join() === '1,2,3,4,5');
  check('testo con «Conta»', (await qt('task')) === 'Conta i cerchi.', await qt('task'));
  check('Conferma spento senza numero', await q.isDisabled('#ok'));
  await q.click('#grid .s[data-k="0"]', { force: true });
  check('in modo numero le celle non si selezionano', (await qn('sel')) === 0);
  await type('129'); await q.click('#keys [data-d="del"]');
  check('al massimo due cifre, Cancella toglie l\'ultima', /…|1/.test((await boxes())[0].t) && (await q.evaluate(() => typed[0])) === '1');
  await q.click('#keys [data-d="del"]'); await type('8'); await qok();
  const fb1 = await qt('fb');
  const scelte = () => q.evaluate(() => [...document.querySelectorAll('#scelta button')].filter(x => x.offsetParent).map(x => x.textContent).join(' | '));
  const scegli = async n => { await q.click('#s' + n, { force: true }); await q.waitForTimeout(500); };
  check('primo errore: si sceglie, senza «di più/di meno»', fb1 === 'Non è corretto. Cosa vuoi fare?' && !/più|meno/.test(fb1) && (await scelte()) === 'Riprova a contare | Prova toccando le celle' && !(await q.isVisible('#ok')), [fb1, await scelte()]);
  check('durante la scelta la tastiera è spenta', await q.isDisabled('#keys [data-d="1"]'));
  check('primo errore: niente celle evidenziate né numero giusto', (await qn('found')) === 0 && !/5/.test((await boxes())[0].t.replace('✕ 8', '')), await boxes());
  await scegli(1);
  check('«Riprova a contare»: secondo tentativo', (await qt('fb')) === 'Ricontrolla e premi Conferma.' && (await q.isVisible('#ok')) && (await scelte()) === '', await qt('fb'));
  await type('3'); await qok();
  check('secondo errore: tocco o soluzione, ancora coperta', (await scelte()) === 'Prova toccando le celle | Mostra la soluzione' && (await qn('found')) + (await qn('dim')) === 0 && !/5/.test((await boxes())[0].t), [await scelte(), await boxes()]);
  await scegli(2);
  check('secondo errore: totale giusto', /La risposta giusta è 5\./.test(await qt('fb')), await qt('fb'));
  check('secondo errore: celle evidenziate', (await qn('found')) === 5 && (await qn('dim')) === 30);
  check('tastiera spenta sulla soluzione', await q.isDisabled('#keys [data-d="1"]'));
  await qok();
  await type('7'); await qok();
  check('giusta al primo', (await qt('fb')) === 'Giusto!' && (await qn('found')) === 0);
  await qok();
  // doppio conteggio: due caselle nella stessa schermata
  check('doppio conteggio: due caselle', (await boxes()).length === 2 && (await qt('task')) === 'Conta in due totali separati: A e B.');
  await type('2'); check('Conferma spento con una casella vuota', await q.isDisabled('#ok'));
  await q.locator('#boxes .box').nth(1).click(); await type('1'); await qok();
  check('un totale giusto resta segnato', (await qt('fb')) === 'Il totale con ✓ è giusto. L\'altro non è corretto. Cosa vuoi fare?' && /good/.test((await boxes())[0].c), await boxes());
  await scegli(1);
  await q.locator('#boxes .box').nth(0).click(); await type('9');
  check('il totale giusto non si riscrive', (await q.evaluate(() => typed.join('|'))) === '2|9', await q.evaluate(() => typed.join('|')));
  await qok(); await scegli(2);
  check('doppio, secondo errore: due gruppi evidenziati', (await qn('found')) === 5 && (await q.locator('#grid .s.found .b').allTextContents()).sort().join() === '1,1,2,2,2');
  await qok();
  const qfin = (await q.evaluate(() => document.getElementById('msg').innerText)).replace(/\s+/g, ' ');
  // tentativo 1: 8 (giusto 5, +3), 7 giusto, 2 giusto e 1 (giusto 3, −2). Tentativo 2: 3 (giusto 5, −2), 9 (giusto 3, +6)
  for (const [n, re] of [['primo', /primo tentativo 1 \/ 3 \(33%\)/], ['non risolte', /Non risolte 2 /], ['modi', /a tocco \/ col numero 0 \/ 3/],
    ['eccesso 1', /1° tentativo: totali in eccesso 1 \(\+3 in tutto\)/], ['difetto 1', /1° tentativo: totali in difetto 1 \(−2 in tutto\)/],
    ['eccesso 2', /2° tentativo: totali in eccesso 1 \(\+6 in tutto\)/], ['difetto 2', /2° tentativo: totali in difetto 1 \(−2 in tutto\)/]]) check('riepilogo numero ' + n, re.test(qfin), qfin);
  check('senza tocco niente omissioni', !/omissioni/.test(qfin), qfin);

  // 1c) cambio di modo
  await q.click('#go2');
  const bm = () => qt('bm');
  check('pulsante «Passa al tocco»', (await bm()) === 'Passa al tocco');
  await type('4'); await q.click('#bm');
  check('consegna non tentata: cambia subito', (await qt('task')) === 'Tocca i cerchi.' && (await bm()) === 'Passa al numero' && !(await q.isVisible('#pad')), [await qt('task'), await bm()]);
  await q.click('#grid .s[data-k="0"]', { force: true }); await q.click('#bm');
  check('tornando al numero la casella è vuota', (await q.evaluate(() => typed[0] + '|' + sel.length)) === '|0');
  await type('4'); await qok();          // primo tentativo sbagliato: ora il cambio è rimandato
  await q.click('#bm');
  check('consegna già tentata: il cambio è rimandato', (await qt('task')) === 'Conta i cerchi.' && /Dalla prossima: tocco/.test(await bm()), await bm());
  await q.click('#bm');
  check('si può annullare', (await bm()) === 'Passa al tocco');
  await q.click('#bm'); await scegli(1); await type('5'); await qok();
  check('si finisce la consegna nel modo iniziale', (await qt('fb')) === 'Giusto!');
  await qok();
  check('la consegna dopo è a tocco', (await qt('task')) === 'Tocca la riga 1.' && (await bm()) === 'Passa al numero', await qt('task'));
  for (let k = 0; k < 7; k++) await q.click(`#grid .s[data-k="${k}"]`, { force: true });
  await qok(); await qok();
  check('doppio a tocco: passaggio 1', /Passaggio 1 di 2/.test(await qt('task')));
  for (const k of [0, 7]) await q.click(`#grid .s[data-k="${k}"]`, { force: true });
  await qok(); await qok();
  await q.click('#bm');
  check('al secondo passaggio il cambio è rimandato', /Passaggio 2 di 2/.test(await qt('task')) && /Dalla prossima: numero/.test(await bm()), await bm());
  for (const k of [14, 21, 28]) await q.click(`#grid .s[data-k="${k}"]`, { force: true });
  await qok(); await qok();
  const mf = (await q.evaluate(() => document.getElementById('msg').innerText)).replace(/\s+/g, ' ');
  for (const [n, re] of [['totale', /primo tentativo 2 \/ 3/], ['modi', /a tocco \/ col numero 2 \/ 1/], ['tocco', /A tocco: 1° · 2° · non risolte 2 · 0 · 0/],
    ['numero', /Col numero: 1° · 2° · non risolte 0 · 1 · 0/], ['om', /1° tentativo: omissioni 0 /], ['difetto', /1° tentativo: totali in difetto 1 \(−1 in tutto\)/]]) check('riepilogo misto ' + n, re.test(mf), mf);
  await q.click('#go2');
  check('Ricomincia torna al modo di partenza', (await qt('task')) === 'Conta i cerchi.' && (await bm()) === 'Passa al tocco');
  check('nessun errore nella pagina (numero)', !qErr.length, qErr);
  await q.close();

  // 1c bis) aiuto a tocco dopo un conteggio sbagliato
  const e = await b.newPage({ viewport: { width: 1180, height: 820 } });
  const eErr = []; e.on('pageerror', x => eErr.push(x.message));
  await e.setContent(h.html); await e.click('#go');
  const et = id => e.evaluate(i => document.getElementById(i).textContent, id);
  const en = c => e.evaluate(k => document.querySelectorAll('#grid .s.' + k).length, c);
  const etype = async str => { for (const d of str) await e.click(`#keys [data-d="${d}"]`); };
  const eclick = async id => { await e.click(id, { force: true }); await e.waitForTimeout(500); };
  const etap = async ks => { for (const k of ks) await e.click(`#grid .s[data-k="${k}"]`, { force: true }); };
  // consegna 1: tocco scelto dopo il primo errore
  await etype('8'); await eclick('#ok'); await eclick('#s2');
  check('aiuto: stessa regola a tocco', (await et('task')) === 'Tocca i cerchi.' && !(await e.isVisible('#pad')) && !(await e.isVisible('#scelta')) && (await e.isVisible('#ok')) && (await et('fb')) === 'Ora tocca le celle.' && /Consegna 1 di 3 · aiuto a tocco/.test(await e.evaluate(() => prog.textContent)), [await et('task'), await et('fb')]);
  check('aiuto: niente celle suggerite', (await en('found')) + (await en('dim')) + (await en('sel')) === 0);
  await etap([0, 1]); await eclick('#ok');
  check('aiuto: due tentativi, ancora senza totale', (await et('fb')) === 'Ne manca qualcuna. Riprova e premi Conferma.', await et('fb'));
  await etap([2, 3, 4]); await eclick('#ok');
  check('aiuto: alla fine compare il totale', (await et('fb')) === 'Giusto!  Il totale era 5.', await et('fb'));
  await eclick('#ok');
  check('consegna dopo: di nuovo dal conteggio', (await et('task')) === 'Conta la riga 1.' && (await e.isVisible('#pad')) && (await et('bm')) === 'Passa al tocco');
  // consegna 2: tocco scelto dopo due errori, non risolto
  await etype('9'); await eclick('#ok'); await eclick('#s1'); await etype('6'); await eclick('#ok'); await eclick('#s1');
  check('aiuto dopo due errori', (await et('task')) === 'Tocca la riga 1.', await et('task'));
  await e.click('#bm');
  check('durante l\'aiuto il cambio di modo è rimandato', /Dalla prossima: tocco/.test(await et('bm')) && (await et('task')) === 'Tocca la riga 1.', await et('bm'));
  await e.click('#bm');
  await etap([0, 10]); await eclick('#ok'); await eclick('#ok');
  check('aiuto non risolto: soluzione a tocco e totale', /Ecco la soluzione/.test(await et('fb')) && /Il totale era 7\./.test(await et('fb')) && (await en('missed')) === 6, await et('fb'));
  await eclick('#ok');
  // consegna 3 (doppio): sbagliato solo il secondo totale, si tocca solo quello
  await etype('2'); await e.locator('#boxes .box').nth(1).click(); await etype('1'); await eclick('#ok'); await eclick('#s2');
  check('doppio: aiuto solo sul totale sbagliato', (await et('task')) === 'Tocca quanti B.', await et('task'));
  await etap([14, 21, 28]); await eclick('#ok');
  check('doppio: totale di quel gruppo', (await et('fb')) === 'Giusto!  Il totale era 3.', await et('fb'));
  await eclick('#ok');
  const em = (await e.evaluate(() => document.getElementById('msg').innerText)).replace(/\s+/g, ' ');
  for (const [n, re] of [['principale', /primo tentativo 0 \/ 3 \(0%\)/], ['non risolte', /Non risolte 3 /], ['modi', /a tocco \/ col numero 0 \/ 3/], ['scelto', /scelto dopo 1 \/ 2 errori 2 \/ 1/],
    ['esiti', /Aiuto a tocco: 1° · 2° · non risolte 1 · 1 · 0|Aiuto a tocco: 1° · 2° · non risolte 1 · 1 · 1/], ['om', /Aiuto a tocco: omissioni \(1° \/ 2° tentativo\) /], ['nota', /l'esito dell'aiuto è a parte/]]) check('aiuto riepilogo ' + n, re.test(em), em);
  check('aiuto: esiti esatti', /Aiuto a tocco: 1° · 2° · non risolte 1 · 1 · 1/.test(em), em);
  await e.click('#go2');
  check('Ricomincia azzera l\'aiuto', (await et('task')) === 'Conta i cerchi.' && (await e.isVisible('#pad')) && (await e.evaluate(() => help === null && !res.length)));
  // due tocchi ravvicinati su «Conferma» non scelgono per sbaglio
  await etype('8'); const bx = await e.locator('#ok').boundingBox();
  await e.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2); await e.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2);
  check('doppio tocco: la scelta resta aperta', (await e.evaluate(() => phase)) === 'choice', await e.evaluate(() => phase));
  check('aiuto: nessun errore nella pagina', !eErr.length, eErr);
  await e.close();
  // «in quante righe»: il tocco porrebbe un'altra domanda, quindi niente aiuto
  const r4 = await b.newPage({ viewport: { width: 1180, height: 820 } });
  const soloRighe = await pg.evaluate(() => {
    const d = (() => { for (let i = 0; i < 600; i++) { const x = genGriglie(1 + i % 32, []); if (griglieTaskPairs(x.slides[0], 1 + i % 32).some(p => p.num.vk === 'rows')) return griglieBuildPlayerHtml(x, 1 + i % 32, 'numero'); } return null; })();
    return d;
  });
  check('trovata una griglia con «in quante righe»', !!soloRighe);
  await r4.setContent(soloRighe); await r4.click('#go');
  await r4.evaluate(() => { ti = TASKS.findIndex(t => t.noHelp); newTask(); });
  const r4w = async () => { await r4.click('#keys [data-d="9"]'); await r4.click('#keys [data-d="9"]'); await r4.click('#ok', { force: true }); await r4.waitForTimeout(500); };
  await r4w();
  check('righe: nessuna scelta al primo errore', !(await r4.isVisible('#scelta')) && /ricontrolla/.test(await r4.evaluate(() => fb.textContent)));
  await r4w();
  check('righe: soluzione al secondo errore', !(await r4.isVisible('#scelta')) && /La risposta giusta è/.test(await r4.evaluate(() => fb.textContent)));
  await r4.close();

  // 1d) la griglia resta intera anche quando messaggi e caselle si allungano (doppio conteggio con etichette lunghe)
  const lungo = await pg.evaluate(() => {
    for (let i = 0; i < 400; i++) { const d = genGriglie(26, []); if (griglieTaskPairs(d.slides[0], 26).some(p => p.num.vk === 'double')) return griglieBuildPlayerHtml(d, 26, 'numero'); }
    return null;
  });
  check('trovata una griglia con doppio conteggio', !!lungo);
  for (const vp of [{ width: 1180, height: 820 }, { width: 820, height: 1180 }, { width: 1024, height: 640 }, { width: 390, height: 780 }]) {
    const z = await b.newPage({ viewport: vp }); await z.setContent(lungo); await z.click('#go');
    for (const m of ['numero', 'tocco']) {
      await z.evaluate(mm => { ti = TASKS.findIndex(t => t.num.fields.length === 2); want = mm; newTask(); }, m);
      for (let tent = 0; tent <= 2; tent++) {
        if (tent) {
          if (m === 'numero' && tent === 2 && (await z.isVisible('#s1'))) { await z.click('#s1', { force: true }); await z.waitForTimeout(500); }
          if (m === 'numero') { await z.click('#keys [data-d="1"]'); await z.locator('#boxes .box').nth(1).click(); await z.click('#keys [data-d="2"]'); }
          else await z.evaluate(() => { const k = SL[TASKS[ti].g].cells.findIndex((c, i) => !step().set.includes(i) && !flagged.includes(i)); document.querySelector(`#grid .s[data-k="${k}"]`).click(); });
          await z.click('#ok', { force: true }); await z.waitForTimeout(500);
        }
        const st = await z.evaluate(() => {
          const a = document.getElementById('area').getBoundingClientRect(), cells = [...document.querySelectorAll('#grid .s, #grid .n')].map(e => e.getBoundingClientRect());
          return { intera: cells.every(r => r.top >= a.top - 1 && r.bottom <= a.bottom + 1 && r.left >= a.left - 1 && r.right <= a.right + 1), ok: [...document.querySelectorAll('#ok, #scelta button')].filter(e => e.offsetParent).every(e => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.left >= 0; }),
            largo: document.documentElement.scrollWidth <= innerWidth };
        });
        check(`${vp.width}×${vp.height} ${m} dopo ${tent} tentativi: griglia intera e comandi visibili`, st.intera && st.ok && st.largo, st);
      }
    }
    await z.close();
  }

  const stesse = await pg.evaluate(() => {
    let male = 0, n = 0, sost = 0;
    for (let lv = 1; lv <= 32; lv++) for (let rep = 0; rep < 3; rep++) {
      const s = genGriglie(lv, []).slides[0], pairs = griglieTaskPairs(s, lv), data = griglieTouchData({ slides: [s] }, lv)[0].tasks;
      data.forEach((t, i) => { const c = t.num; if (t.noHelp) { sost++; if (!c.lines && !c.calc) male++; return; } n++;
        const a = c.fields.map(f => f.set.join()), z = t.steps.map(x => x.set.join());
        if (a.join('|') !== z.join('|') || c.lines || (!c.calc && c.fields.some(f => f.n !== f.set.length))) male++; });
    }
    return { male, n, sost };
  });
  check(`aiuto a tocco: stesse celle del conteggio (${stesse.n} consegne; ${stesse.sost} «in quante righe» senza aiuto)`, stesse.male === 0 && stesse.n > 500, stesse);

  // 2) generatore vero, tutti i livelli: sostituzioni, insiemi non vuoti, doppio conteggio, materiale invariato
  const gen = await pg.evaluate(() => {
    const bad = []; let sost = 0, doppi = 0, righe = 0;
    for (let lv = 1; lv <= 32; lv++) for (let rip = 0; rip < 3; rip++) {
      state.level = lv; const deck = genGriglie(lv, []); const s = deck.slides[0];
      const snap = () => JSON.stringify([s.cells.map(c => [c.sym, c.fill, c.border, c.symColor, c.size, c.bStyle]), s.rules.map(r => [r.text, r.count, r.answer])]); const before = snap();
      const rules = griglieTouchRules(s, lv); const data = griglieTouchData(deck, lv)[0];
      if (snap() !== before) bad.push([lv, 'materiale modificato']);
      if (rules.length !== s.rules.length) bad.push([lv, 'numero consegne', rules.length, s.rules.length]);
      if (rules.some(r => GRID_TOUCH_EXCLUDED.includes(r.vk))) bad.push([lv, 'consegna esclusa presente']);
      if (new Set(rules.map(r => r.text)).size !== rules.length) bad.push([lv, 'doppione']);
      if (griglieTouchRules(s, lv) !== rules) bad.push([lv, 'scelta non stabile']);
      sost += s.rules.filter(r => GRID_TOUCH_EXCLUDED.includes(r.vk)).length;
      const pairs = griglieTaskPairs(s, lv);
      data.tasks.forEach((t, i) => {
        const nr = pairs[i].num, f = t.num.fields;
        if (['compare', 'whichrow'].includes(nr.vk)) bad.push([lv, 'numero: consegna esclusa', nr.text]);
        if (nr.vk === 'rows') { righe++; const m = /^(\d+) (righe|colonne)/.exec(nr.answer); if (!m || +m[1] !== f[0].n) bad.push([lv, 'in quante righe: totale', nr.answer, f[0].n]); }
        else if (nr.vk === 'double') { if (f.length !== 2 || f[0].n + ' e ' + f[1].n !== nr.answer) bad.push([lv, 'doppio: totali', nr.answer, f.map(x => x.n)]); }
        else if (nr.vk === 'diff' || nr.vk === 'sum') { if (f.length !== 1 || f[0].n !== nr.result || !/= (\d+)$/.test(nr.answer) || +/= (\d+)$/.exec(nr.answer)[1] !== nr.result) bad.push([lv, 'somma/differenza: risultato', nr.text, nr.answer, f[0].n]); }
        else if (f.length !== 1 || f[0].n !== nr.count || f[0].set.length !== nr.count) bad.push([lv, 'totale diverso dalla risposta', nr.text, nr.count, f[0].n]);
        if (/metà (sinistra|destra|superiore|inferiore)|(prime|ultime) \d (righe|colonne)|prima e nell|penultima/.test(t.num.text + t.steps.map(x => x.text).join())) bad.push([lv, 'parole vaghe', t.num.text]);
        const r = rules[i]; if (r.vk === 'double') doppi++;
        t.steps.forEach(st => { if (st.set.length < 4 || st.set.length > 14 || /^Conta/.test(st.text)) bad.push([lv, st.text, st.set.length]); });
        const exp = s.cells.map((c, k) => r.matches(c) ? k : -1).filter(k => k >= 0);
        const got = [...new Set(t.steps.flatMap(x => x.set))].sort((a, z) => a - z);
        if (JSON.stringify(got) !== JSON.stringify(exp)) bad.push([lv, 'celle diverse dalla regola', r.text]);
      });
    }
    return { bad: bad.slice(0, 10), n: bad.length, sost, doppi, righe };
  });
  check('96 griglie vere coerenti', gen.n === 0, gen);
  console.log(`  96 griglie: ${gen.sost} consegne sostituite, ${gen.doppi} doppi conteggi, ${gen.righe} «in quante righe» col numero`);
  await pg.close();

  // 3) dall'app, tocchi veri su tablet orizzontale e verticale
  for (const vp of [{ width: 1180, height: 820 }, { width: 820, height: 1180 }, { width: 1024, height: 640 }]) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, acceptDownloads: true });
    const app = await ctx.newPage(); const aErr = []; app.on('pageerror', e => aErr.push(e.message));
    await app.goto('file://' + path.join(__dirname, '..', 'index.html'));
    for (const [lv, modo] of [[1, 'tocco'], [1, 'numero'], [14, 'tocco'], [14, 'numero'], [24, 'numero'], [24, 'misto'], [32, 'misto'], [32, 'numero'], [14, 'aiuto'], [32, 'aiuto']]) {
      const start = modo === 'numero' || modo === 'aiuto' ? 'numero' : 'tocco';
      const [dl] = await Promise.all([app.waitForEvent('download'), app.evaluate(([l, m]) => {
        state.exercise = 'griglie'; state.level = l; state.deck = genGriglie(l, []);
        const c = EX_CONTROLS.griglie(); const sl = c.querySelector('#griglieRisposta'); sl.value = m; sl.dispatchEvent(new Event('change'));
        [...c.querySelectorAll('button')].find(x => x.textContent === 'Scarica come pagina').click();
      }, [lv, start])]);
      check('nome file', (start === 'numero' ? / col numero\.html$/ : / a tocco\.html$/).test(dl.suggestedFilename()), dl.suggestedFilename());
      const f = path.join(os.tmpdir(), `griglie-${modo}-${lv}.html`); await dl.saveAs(f);
      check('nessun invio di dati', !/fetch\(|XMLHttpRequest|firebase|https?:\/\/(?!www\.w3\.org)/.test(fs.readFileSync(f, 'utf8')));
      const c2 = await b.newContext({ viewport: vp, hasTouch: true, offline: true });
      const pl = await c2.newPage(); const e2 = []; pl.on('pageerror', e => e2.push(e.message));
      await pl.goto('file://' + f);
      const touch = async sel => { const bx = await pl.locator(sel).boundingBox(); await pl.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); };
      await touch('#go'); let guard = 0, giro = 0, nTocco = 0, nNumero = 0, aiuti = 0;
      while (guard++ < 60 && !(await pl.evaluate(() => document.getElementById('msg').classList.contains('on')))) {
        if (modo === 'misto' && (await pl.evaluate(() => untouched())) && giro++ % 2 === 0) await touch('#bm');
        const info = await pl.evaluate(() => {
          const a = document.getElementById('area').getBoundingClientRect(), g = document.getElementById('grid').getBoundingClientRect(), btn = document.getElementById('ok').getBoundingClientRect();
          return { m: cur(), set: step().set, campi: fields().map(x => x.n), first: untouched(), fits: g.left >= a.left - 1 && g.right <= a.right + 1 && g.top >= a.top - 1 && g.bottom <= a.bottom + 1, btn: btn.bottom <= innerHeight, side: document.querySelector('#grid .s').getBoundingClientRect().width };
        });
        check(`liv ${lv} ${vp.width}: griglia e pulsante nello schermo`, info.fits && info.btn, info);
        // «aiuto»: si sbaglia apposta il conteggio e si passa al tocco, alternando dopo uno o due errori
        if (modo === 'aiuto' && info.m === 'numero' && (await pl.evaluate(() => canHelp()))) {
          nNumero++;
          const dopo = 1 + aiuti++ % 2;
          for (let k = 1; k <= dopo; k++) {
            for (let n = 0; n < info.campi.length; n++) { if (info.campi.length > 1) await touch(`#boxes .box:nth-child(${n + 1})`); await touch('#keys [data-d="9"]'); await touch('#keys [data-d="9"]'); }
            await touch('#ok'); await pl.waitForTimeout(480);
            if (k < dopo) { await touch('#s1'); await pl.waitForTimeout(480); }
          }
          await touch(dopo === 1 ? '#s2' : '#s1'); await pl.waitForTimeout(480);
          let passi = 0;
          while (passi++ < 3) {
            const st = await pl.evaluate(() => ({ set: step().set, h: !!help, fit: document.getElementById('grid').offsetHeight <= document.getElementById('area').clientHeight + 1, side: document.querySelector('#grid .s').getBoundingClientRect().width }));
            check(`liv ${lv} ${vp.width}: aiuto con griglia intera e celle toccabili`, st.h && st.fit && st.side >= 44, st);
            for (const k of st.set) await touch(`#grid .s[data-k="${k}"]`);
            await touch('#ok'); await pl.waitForTimeout(480);
            check(`liv ${lv} aiuto: giusta`, /^Giusto!  Il totale era \d+\.$/.test(await pl.evaluate(() => document.getElementById('fb').textContent)));
            const altro = await pl.evaluate(() => si + 1 < steps().length);
            await touch('#ok'); await pl.waitForTimeout(480);
            if (!altro) break;
          }
          continue;
        }
        if (info.m === 'tocco') {
          if (info.first) nTocco++;
          check(`liv ${lv} ${vp.width}: celle toccabili (>=44px)`, info.side >= 44, info.side);
          for (const k of info.set) await touch(`#grid .s[data-k="${k}"]`);
        } else {
          nNumero++;
          const pad = await pl.evaluate(() => {
            const k = [...document.querySelectorAll('#keys button, #boxes .box')].map(e => e.getBoundingClientRect());
            return { dentro: k.every(r => r.left >= 0 && r.right <= innerWidth && r.top >= 44 && r.bottom <= document.getElementById('bar').getBoundingClientRect().top + 1), h: Math.min(...k.map(r => r.height)), w: Math.min(...k.map(r => r.width)) };
          });
          check(`liv ${lv} ${vp.width}: tastiera nello schermo e toccabile`, pad.dentro && pad.h >= 44 && pad.w >= 44, pad);
          check(`liv ${lv} ${vp.width}: celle leggibili (>=36px)`, info.side >= 36, info.side);
          for (let n = 0; n < info.campi.length; n++) {
            if (info.campi.length > 1) await touch(`#boxes .box:nth-child(${n + 1})`);
            for (const d of String(info.campi[n])) await touch(`#keys [data-d="${d}"]`);
          }
        }
        await touch('#ok'); await pl.waitForTimeout(480);
        check(`liv ${lv} ${modo}: giusta`, /^Giusto!$/.test(await pl.evaluate(() => document.getElementById('fb').textContent)));
        await touch('#ok'); await pl.waitForTimeout(480);
      }
      const t = await pl.evaluate(() => document.getElementById('msg').innerText.replace(/\s+/g, ' '));
      if (modo !== 'aiuto') check(`liv ${lv} ${vp.width}: tutte al primo tentativo`, /primo tentativo (\d+) \/ \1 \(100%\)/.test(t), t);
      const mm = /a tocco \/ col numero (\d+) \/ (\d+)/.exec(t);
      if (modo === 'aiuto') {
        const sc = /scelto dopo 1 \/ 2 errori (\d+) \/ (\d+)/.exec(t), es = /Aiuto a tocco: 1° · 2° · non risolte (\d+) · 0 · 0/.exec(t);
        check(`liv ${lv} aiuto: riepilogo coerente`, !!sc && !!es && +sc[1] + +sc[2] === aiuti && +es[1] === aiuti && aiuti > 1 && !!mm && +mm[2] === nNumero, [t, aiuti, nNumero]);
      } else check(`liv ${lv} ${modo}: modi nel riepilogo`, !!mm && +mm[1] === nTocco && +mm[2] === nNumero && (modo !== 'misto' || (nTocco > 0 && nNumero > 0)) && (modo !== 'tocco' || nNumero === 0) && (modo !== 'numero' || nTocco === 0), [t, nTocco, nNumero]);
      const alto = await pl.evaluate(() => { const m = document.getElementById('msg'), r = document.getElementById('go2').getBoundingClientRect(); return { scorre: m.scrollHeight > m.clientHeight + 1, giu: r.bottom }; });
      check(`liv ${lv} ${vp.width}: «Ricomincia» raggiungibile`, alto.giu <= vp.height || alto.scorre, alto);
      check('nessun errore nel file', !e2.length, e2);
      await c2.close();
    }
    check('nessun errore nell\'app', !aErr.length, aErr);
    await ctx.close();
  }
  check('nessun errore nell\'app', !appErr.length, appErr);
  await b.close();
  if (errs.length) { console.log('ERRORE\n- ' + errs.slice(0, 25).join('\n- ')); process.exit(1); }
  console.log('OK: il lettore delle Griglie (a tocco e col numero, con cambio di modo) conferma, concede un secondo tentativo, mostra la soluzione e fa il riepilogo');
})();
