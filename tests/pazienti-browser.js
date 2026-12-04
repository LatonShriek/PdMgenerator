// Prova nel browser del pannello «Risposte dei pazienti» (modalità operatore): seduta, ✔/✘, controllo automatico del numero nelle Griglie,
// riepilogo, riporto della % nella progressione, chiusura, persistenza per gruppo, esercizi senza numero, telefono.
//   NODE_PATH=... CHROMIUM_PATH=... node tests/pazienti-browser.js
const path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'KO   ') + m); if (!c) fails++; };
(async () => {
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  await ctx.route('**/*', (r) => (r.request().url().startsWith('file://') ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForTimeout(500);

  // senza gruppo: il pannello invita a inserire il gruppo
  await page.evaluate(() => { localStorage.clear(); recallGroupLevel(); renderProgressPanel(); });
  ok(/Inserisci il nome/.test(await page.textContent('#pazientiPanel')), 'senza gruppo il pannello chiede il nome del gruppo');

  // con gruppo: si può iniziare una seduta
  await page.evaluate(() => { localStorage.setItem('pdm_group_name', 'PROVA'); recallGroupLevel(); renderProgressPanel(); });
  ok(await page.isVisible('#pazStart'), 'con il gruppo compare «Inizia la seduta»');
  await page.selectOption('#pazN', '4');
  await page.click('#pazStart');
  ok((await page.locator('.pz-row').count()) === 4, 'quattro righe di pazienti');
  ok(/Quesito 1 di 1/.test(await page.textContent('.pz-qbar')), 'quesito 1 di 1');

  // numero atteso dalla consegna di puro conteggio attiva (la prima consegna con risposta numerica unica)
  const exp = await page.evaluate(() => {
    const s = state.deck.slides[0];
    let k = s.rules.findIndex(r => !r.answer && Number.isFinite(r.count));
    if (k < 0) return null;
    s.ruleIndex = k; render();
    return s.rules[k].count;
  });
  ok(exp != null, 'esiste una consegna di conteggio semplice (risposta attesa ' + exp + ')');
  ok((await page.locator('.pz-val').count()) === 4, 'con risposta nota ci sono i campi per digitare il numero');

  // paziente 1: numero giusto + Invio → ✔ automatico e il focus passa al paziente 2
  await page.fill('.pz-val[data-i="0"]', String(exp)); await page.press('.pz-val[data-i="0"]', 'Enter');
  ok(await page.getAttribute('.pz-btn[data-i="0"][data-v="ok"]', 'aria-pressed') === 'true', 'numero giusto → ✔ da solo');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-i')) === '1', 'Invio porta al campo del paziente 2');
  // paziente 2: numero sbagliato → ✘
  await page.fill('.pz-val[data-i="1"]', String(exp + 1)); await page.press('.pz-val[data-i="1"]', 'Enter');
  ok(await page.getAttribute('.pz-btn[data-i="1"][data-v="ko"]', 'aria-pressed') === 'true', 'numero sbagliato → ✘ da solo');
  // correzione a mano: l'operatore ritiene giusta la risposta del paziente 2
  await page.click('.pz-btn[data-i="1"][data-v="ok"]');
  ok(await page.getAttribute('.pz-btn[data-i="1"][data-v="ok"]', 'aria-pressed') === 'true' && await page.getAttribute('.pz-btn[data-i="1"][data-v="ko"]', 'aria-pressed') === 'false', 'correzione a mano con ✔');
  // paziente 3: ✘ a mano; secondo tocco lo toglie
  await page.click('.pz-btn[data-i="2"][data-v="ko"]');
  ok(await page.getAttribute('.pz-btn[data-i="2"][data-v="ko"]', 'aria-pressed') === 'true', '✘ a mano');
  await page.click('.pz-btn[data-i="2"][data-v="ko"]');
  ok(await page.getAttribute('.pz-btn[data-i="2"][data-v="ko"]', 'aria-pressed') === 'false', 'secondo tocco toglie l\'esito');
  await page.click('.pz-btn[data-i="2"][data-v="ko"]');
  // il tocco su un pulsante subito dopo aver scritto in un campo non va perso (niente ridisegno tra tocco e rilascio)
  await page.fill('.pz-val[data-i="3"]', String(exp)); // scritto ma senza Invio
  await page.click('.pz-btn[data-i="3"][data-v="ko"]');
  ok(await page.getAttribute('.pz-btn[data-i="3"][data-v="ko"]', 'aria-pressed') === 'true', 'tocco subito dopo aver scritto: non si perde');

  // riepilogo: P1 100%, P2 100%, P3 0%, P4 0%  → gruppo 50%
  const line = await page.textContent('#pazGroupLine');
  ok(/50% \(2 giuste su 4 risposte, 1 quesito\)/.test(line), 'riepilogo di gruppo: ' + line);
  ok(/✔1 ✘0 · 100%/.test(await page.textContent('.pz-row:nth-child(1) .pz-tally')), 'riepilogo paziente 1');
  ok(/✔0 ✘1 · 0%/.test(await page.textContent('.pz-row:nth-child(3) .pz-tally')), 'riepilogo paziente 3');

  // secondo quesito: «Nuovo» è disattivato finché l'ultimo è vuoto, qui è compilato quindi attivo
  ok(!(await page.isDisabled('#pazNew')), '«Nuovo quesito» attivo con il quesito compilato');
  await page.click('#pazNew');
  ok(/Quesito 2 di 2/.test(await page.textContent('.pz-qbar')), 'quesito 2 di 2');
  ok(await page.isDisabled('#pazNew'), '«Nuovo quesito» disattivato se l\'ultimo è vuoto');
  await page.click('.pz-btn[data-i="0"][data-v="ok"]'); await page.click('.pz-btn[data-i="1"][data-v="ok"]');
  ok(/67% \(4 giuste su 6 risposte, 2 quesiti\)/.test(await page.textContent('#pazGroupLine')), 'gruppo dopo il 2° quesito: ' + (await page.textContent('#pazGroupLine')));
  await page.click('#pazPrev');
  ok(/Quesito 1 di 2/.test(await page.textContent('.pz-qbar')) && await page.getAttribute('.pz-btn[data-i="0"][data-v="ok"]', 'aria-pressed') === 'true', 'tornando al quesito 1 gli esiti ci sono ancora');

  // persistenza: ricaricando la pagina la seduta in corso è ancora lì
  await page.reload(); await page.waitForTimeout(600);
  ok(await page.isVisible('#pazClose'), 'dopo il ricaricamento la seduta è ancora in corso');
  ok((await page.locator('.pz-row').count()) === 4, 'e i pazienti sono ancora 4');

  // riporto della % nella progressione: la % mostrata nel gruppo finisce nel campo della progressione
  const pctShown = Number((await page.textContent('#pazGroupLine')).match(/(\d+)%/)[1]);
  await page.click('#pazToProg');
  ok(Number(await page.inputValue('#progPct')) === pctShown, 'la % del gruppo (' + pctShown + ') è nel riquadro della progressione');
  // un nuovo ridisegno del riquadro non perde il valore scritto lì
  await page.evaluate(() => renderProgressPanel());
  ok(Number(await page.inputValue('#progPct')) === pctShown, 'il valore resta dopo un ridisegno');

  // cambio esercizio a seduta aperta: avviso, ma niente perdita; esercizio verbale: nessun campo numero, solo ✔/✘
  await page.evaluate(() => { state.exercise = 'analogie'; state.level = state.levels.analogie; buildExList(); renderExControls(); generate(); });
  await page.waitForTimeout(400);
  ok(/le risposte vanno comunque alla seduta in corso/.test(await page.textContent('#pazientiPanel')), 'avviso se a schermo c\'è un altro esercizio');
  ok((await page.locator('.pz-val').count()) === 0, 'esercizio a voce: nessun campo numero');
  ok(/Risposta a voce/.test(await page.textContent('#pazientiPanel')), 'suggerimento per risposta a voce');
  await page.click('#pazToProg');
  ok(/torna a quell'esercizio/.test(await page.textContent('#pazMsg')), 'la % non si riporta nella progressione di un altro esercizio');

  // fascicolo: pannello nascosto
  await page.evaluate(() => { state.exercise = 'fascicolo'; buildExList(); renderExControls(); generate(); });
  await page.waitForTimeout(600);
  ok(!(await page.isVisible('#pazientiPanel')), 'nel Fascicolo il pannello non c\'è');
  await page.evaluate(() => { state.exercise = 'griglie'; state.level = state.levels.griglie; buildExList(); renderExControls(); generate(); });
  await page.waitForTimeout(400);

  // chiusura: la seduta finisce nel registro, con % per paziente; il pannello torna a «Inizia»
  await page.click('#pazClose');
  ok(await page.isVisible('#pazStart'), 'dopo la chiusura si può iniziare un\'altra seduta');
  const log = await page.textContent('#pazLog');
  ok(/Griglie-Conteggio liv\. 1 · gruppo \d+% \(2 quesiti\) — 1: 100% · 2: 100% · 3: 0% · 4: 0%/.test(log), 'registro: ' + log);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pdm_pazienti::PROVA')));
  ok(stored.cur === null && stored.log.length === 1, 'salvato nel browser: nessuna seduta aperta, 1 chiusa');
  ok(!/PROVA|nome/i.test(JSON.stringify(stored.log)), 'nel registro non ci sono nomi (solo numeri)');

  // un altro gruppo non vede i dati del primo
  await page.evaluate(() => { localStorage.setItem('pdm_group_name', 'ALTRO'); recallGroupLevel(); renderProgressPanel(); });
  ok(!(await page.locator('#pazLog').count()), 'un altro gruppo parte senza registro');

  // la copia di sicurezza non contiene queste risposte (restano solo qui)
  const bk = await page.evaluate(() => JSON.stringify(PdmBackup.buildBackup(Object.keys(localStorage), k => localStorage.getItem(k), new Date().toISOString())));
  ok(!/pdm_pazienti/.test(bk), 'le risposte dei pazienti non entrano nella copia di sicurezza');

  // telefono: nessuno scorrimento laterale, pulsanti grandi abbastanza
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { localStorage.setItem('pdm_group_name', 'PROVA'); recallGroupLevel(); renderProgressPanel(); });
  await page.click('#btnMenu'); await page.waitForTimeout(400);
  await page.click('#pazStart');
  const geo = await page.evaluate(() => {
    const b = document.querySelector('.pz-btn').getBoundingClientRect();
    const panel = document.getElementById('pazientiPanel');
    return { w: b.width, h: b.height, over: panel.scrollWidth > panel.clientWidth + 1, docOver: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  ok(geo.w >= 44 && geo.h >= 44, 'pulsanti da dito su telefono: ' + geo.w + '×' + geo.h);
  ok(!geo.over && !geo.docOver, 'nessuno scorrimento laterale su telefono');

  ok(errs.length === 0, 'nessun errore di pagina ' + errs.join('|'));
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
