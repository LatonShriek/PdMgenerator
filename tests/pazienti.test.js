// Prove della logica «Risposte dei pazienti» (js/pazienti/pazienti.js): esiti per paziente, controllo dei numeri,
// riepilogo, chiusura della seduta, lettura di dati rovinati.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/pazienti/pazienti.js');

const memStorage = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m }; };

test('numero di pazienti: limiti e valore di partenza', () => {
  assert.equal(P.clampN(6), 6);
  assert.equal(P.clampN(0), 1);
  assert.equal(P.clampN(99), 12);
  assert.equal(P.clampN('abc'), P.DEFAULT_N);
  assert.equal(P.clampN(7.9), 7);
});

test('nuova seduta: un quesito vuoto con un posto per paziente', () => {
  const s = P.newSession(6, 'griglie', 'Griglie-Conteggio', 5, 1000);
  assert.equal(s.n, 6);
  assert.equal(s.q.length, 1);
  assert.deepEqual(s.q[0].v, [null, null, null, null, null, null]);
  assert.deepEqual(s.q[0].x, ['', '', '', '', '', '']);
  assert.equal(s.level, 5);
});

test('✔/✘: un secondo tocco sullo stesso esito lo toglie, l\'altro esito lo sostituisce', () => {
  const s = P.newSession(3, 'x', 'X', 1, 0);
  assert.equal(P.toggleVerdict(s, 0, 1, 'ok'), 'ok');
  assert.equal(P.toggleVerdict(s, 0, 1, 'ok'), null);
  P.toggleVerdict(s, 0, 1, 'ok');
  assert.equal(P.toggleVerdict(s, 0, 1, 'ko'), 'ko');
  assert.equal(s.q[0].v[1], 'ko');
  // fuori dai limiti: niente
  assert.equal(P.toggleVerdict(s, 0, 7, 'ok'), null);
  assert.equal(P.toggleVerdict(s, 5, 0, 'ok'), null);
  assert.equal(P.toggleVerdict(s, 0, 0, 'boh'), null);
});

test('controllo del numero digitato', () => {
  assert.equal(P.gradeNumeric(7, '7'), 'ok');
  assert.equal(P.gradeNumeric(7, ' 7 '), 'ok');
  assert.equal(P.gradeNumeric(7, '07'), 'ok');
  assert.equal(P.gradeNumeric(7, '8'), 'ko');
  assert.equal(P.gradeNumeric(0, '0'), 'ok');
  assert.equal(P.gradeNumeric(7, ''), null);
  assert.equal(P.gradeNumeric(7, 'sette'), null);
  assert.equal(P.gradeNumeric(7, '7.5'), null);
  assert.equal(P.gradeNumeric(7, '-7'), null);
  assert.equal(P.gradeNumeric(null, '7'), null);   // risposta attesa sconosciuta: non si giudica
  assert.equal(P.gradeNumeric(NaN, '7'), null);
});

test('digitando un numero con risposta attesa nota l\'esito si mette da solo e si può correggere a mano', () => {
  const s = P.newSession(3, 'griglie', 'G', 1, 0);
  assert.equal(P.enterValue(s, 0, 0, '5', 5), 'ok');
  assert.equal(P.enterValue(s, 0, 1, '4', 5), 'ko');
  assert.deepEqual(s.q[0].v, ['ok', 'ko', null]);
  assert.deepEqual(s.q[0].x, ['5', '4', '']);
  P.toggleVerdict(s, 0, 1, 'ok'); // l'operatore ritiene giusta la risposta
  assert.equal(s.q[0].v[1], 'ok');
  // senza risposta attesa il testo resta ma l'esito no
  assert.equal(P.enterValue(s, 0, 2, '9', null), null);
  assert.equal(s.q[0].x[2], '9');
  assert.equal(s.q[0].v[2], null);
  // campo svuotato: sparisce anche l'esito
  P.enterValue(s, 0, 0, '', 5);
  assert.equal(s.q[0].v[0], null);
  assert.equal(s.q[0].x[0], '');
});

test('il testo digitato è tagliato a una lunghezza ragionevole', () => {
  const s = P.newSession(2, 'x', 'X', 1, 0);
  P.enterValue(s, 0, 0, '1234567890123', null);
  assert.equal(s.q[0].x[0].length, 6);
});

test('riepilogo per paziente e per gruppo', () => {
  const s = P.newSession(3, 'x', 'X', 1, 0);
  P.addQuestion(s); P.addQuestion(s);
  // paziente 1: ✔✔✔ · paziente 2: ✔✘✘ · paziente 3: nessuna risposta
  [['ok', 'ok', 'ok'], ['ok', 'ko', 'ko']].forEach((r, pi) => r.forEach((v, qi) => P.toggleVerdict(s, qi, pi, v)));
  const sum = P.summary(s);
  assert.deepEqual(sum.pts.map(p => [p.ok, p.ko, p.pct]), [[3, 0, 100], [1, 2, 33], [0, 0, null]]);
  assert.equal(sum.ok, 4); assert.equal(sum.ko, 2);
  assert.equal(sum.pct, 67);
  assert.equal(sum.questions, 3);
});

test('seduta senza esiti: % del gruppo assente, non zero', () => {
  const s = P.newSession(4, 'x', 'X', 1, 0);
  const sum = P.summary(s);
  assert.equal(sum.pct, null);
  assert.equal(sum.questions, 0);
});

test('numero massimo di quesiti', () => {
  const s = P.newSession(2, 'x', 'X', 1, 0);
  let last = 0; for (let i = 0; i < 300; i++) { const r = P.addQuestion(s); if (r < 0) break; last = r; }
  assert.equal(s.q.length, 200);
  assert.equal(P.addQuestion(s), -1);
  assert.equal(last, 199);
});

test('cambiare il numero di pazienti a seduta in corso adegua tutti i quesiti', () => {
  const st = P.blank();
  st.cur = P.newSession(3, 'x', 'X', 1, 0);
  P.addQuestion(st.cur);
  P.toggleVerdict(st.cur, 0, 2, 'ko');
  P.setPatients(st, 5);
  assert.equal(st.n, 5);
  assert.deepEqual(st.cur.q.map(q => q.v.length), [5, 5]);
  assert.equal(st.cur.q[0].v[2], 'ko'); // ciò che c'era resta
  P.setPatients(st, 2);
  assert.deepEqual(st.cur.q.map(q => q.v.length), [2, 2]);
  assert.equal(P.summary(st.cur).ko, 0); // il paziente 3 non c'è più, il suo esito non conta
});

test('chiudere la seduta: salva la forma compatta, svuota la seduta in corso', () => {
  const st = P.blank();
  st.cur = P.newSession(2, 'griglie', 'Griglie-Conteggio', 7, 5000);
  P.addQuestion(st.cur); P.addQuestion(st.cur); // il terzo resta vuoto
  P.toggleVerdict(st.cur, 0, 0, 'ok'); P.toggleVerdict(st.cur, 0, 1, 'ko');
  P.toggleVerdict(st.cur, 1, 0, 'ok');
  const e = P.closeSession(st);
  assert.equal(st.cur, null);
  assert.equal(st.log.length, 1);
  assert.deepEqual(e, { t: 5000, ex: 'griglie', exName: 'Griglie-Conteggio', level: 7, n: 2, sid: null, q: 2, pts: [{ ok: 2, ko: 0 }, { ok: 0, ko: 1 }], pct: 67 });
});

test('chiudere una seduta senza esiti non lascia tracce nel registro', () => {
  const st = P.blank();
  st.cur = P.newSession(2, 'x', 'X', 1, 0);
  assert.equal(P.closeSession(st), null);
  assert.equal(st.cur, null);
  assert.equal(st.log.length, 0);
  assert.equal(P.closeSession(st), null); // niente seduta: nessun errore
});

test('il registro ricorda al massimo 60 sedute', () => {
  const st = P.blank();
  for (let i = 0; i < 70; i++) {
    st.cur = P.newSession(1, 'x', 'X', 1, i);
    P.toggleVerdict(st.cur, 0, 0, 'ok');
    P.closeSession(st);
  }
  assert.equal(st.log.length, 60);
  assert.equal(st.log[0].t, 10);
  assert.equal(st.log[59].t, 69);
});

test('salvataggio e lettura per gruppo: gruppi diversi non si mescolano', () => {
  const store = memStorage();
  const a = P.blank(); a.n = 4; a.cur = P.newSession(4, 'griglie', 'G', 3, 1);
  P.toggleVerdict(a.cur, 0, 0, 'ok');
  assert.equal(P.save(store, 'Gruppo A', a), true);
  const readA = P.load(store, 'Gruppo A');
  assert.equal(readA.cur.q[0].v[0], 'ok');
  assert.equal(readA.n, 4);
  const readB = P.load(store, 'Gruppo B');
  assert.equal(readB.cur, null);
  assert.equal(readB.n, P.DEFAULT_N);
  assert.equal(P.save(store, '', a), false); // senza gruppo non si salva
  assert.deepEqual(P.load(store, ''), P.blank());
});

test('dati rovinati o strani: si ripulisce senza errori e senza fidarsi', () => {
  const store = memStorage();
  store._m[P.key('G')] = '{non json';
  assert.deepEqual(P.load(store, 'G'), P.blank());
  const sporco = P.sanitize({
    n: 500,
    cur: { t: 'x', ex: 5, exName: null, level: 'alto', n: 3, q: [{ v: ['ok', 'ciao', 7, 'ko', 'ok'], x: ['12', 3, '<b>'] }, 'spazzatura'] },
    log: [{ pts: [{ ok: -4, ko: 'x' }, { ok: 2, ko: 2 }] }, 'no', { t: 1 }]
  });
  assert.equal(sporco.cur.n, 3);
  assert.equal(sporco.n, 3);
  assert.deepEqual(sporco.cur.q[0].v, ['ok', null, null]);   // i posti oltre il numero di pazienti sono scartati
  assert.deepEqual(sporco.cur.q[0].x, ['12', '', '<b>']);    // il testo resta testo: la pagina lo scrive con textContent/value
  assert.equal(sporco.cur.q[1].v.length, 3);
  assert.equal(sporco.cur.level, 1);
  assert.equal(sporco.log.length, 1);
  assert.deepEqual(sporco.log[0].pts, [{ ok: 0, ko: 0 }, { ok: 2, ko: 2 }]);
  assert.equal(sporco.log[0].pct, 50);
  assert.deepEqual(P.sanitize(null), P.blank());
  assert.deepEqual(P.sanitize([1, 2]), P.blank());
});

test('colori: uno per ogni numero possibile, tutti diversi', () => {
  assert.equal(P.COLORS.length, P.MAX_N);
  assert.equal(new Set(P.COLORS).size, P.MAX_N);
  P.COLORS.forEach(c => assert.match(c, /^#[0-9A-F]{6}$/));
});

// ---- fase 2: risposte dal telefono e salvataggio online ----

test('risposta attesa del quesito: solo interi plausibili, altrimenti null', () => {
  const s = P.newSession(2, 'griglie', 'G', 1, 0);
  assert.equal(P.setExpected(s, 0, 7), true);
  assert.equal(s.q[0].e, 7);
  P.setExpected(s, 0, null); assert.equal(s.q[0].e, null);
  P.setExpected(s, 0, 7.5); assert.equal(s.q[0].e, null);
  P.setExpected(s, 0, -1); assert.equal(s.q[0].e, null);
  P.setExpected(s, 0, 12345); assert.equal(s.q[0].e, null);
  assert.equal(P.setExpected(s, 9, 3), false);
});

test('risposta dal telefono: si controlla da sola con la risposta attesa del SUO quesito', () => {
  const s = P.newSession(3, 'griglie', 'G', 1, 0);
  P.setExpected(s, 0, 7);
  const q1 = P.addQuestion(s); P.setExpected(s, q1, 4);
  assert.equal(P.applyAnswer(s, 0, 0, '7'), true);
  assert.equal(P.applyAnswer(s, q1, 0, '7'), true);   // stessa risposta, altro quesito: qui è sbagliata
  assert.equal(s.q[0].v[0], 'ok');
  assert.equal(s.q[q1].v[0], 'ko');
});

test('la stessa risposta riconsegnata non cancella la correzione dell\'operatore, una risposta cambiata sì', () => {
  const s = P.newSession(2, 'griglie', 'G', 1, 0);
  P.setExpected(s, 0, 7);
  P.applyAnswer(s, 0, 0, '8');                 // ✘ automatico
  P.toggleVerdict(s, 0, 0, 'ok');              // l'operatore la ritiene giusta
  assert.equal(P.applyAnswer(s, 0, 0, '8'), false);
  assert.equal(s.q[0].v[0], 'ok');             // la correzione resta
  assert.equal(P.applyAnswer(s, 0, 0, '7'), true); // il paziente cambia risposta: si rivaluta
  assert.equal(s.q[0].v[0], 'ok');
  assert.equal(P.applyAnswer(s, 0, 0, '9'), true);
  assert.equal(s.q[0].v[0], 'ko');
});

test('risposte dal telefono non valide sono ignorate', () => {
  const s = P.newSession(2, 'griglie', 'G', 1, 0);
  P.setExpected(s, 0, 7);
  [['7', 5, 0], ['7', 0, 5], ['7', 0, -1], ['abc', 0, 0], ['', 0, 0], ['12345', 0, 0], ['7.5', 0, 0], ['-3', 0, 0]].forEach(([t, q, p]) => assert.equal(P.applyAnswer(s, q, p, t), false, t + ' ' + q + ' ' + p));
  assert.equal(P.applyAnswer(s, '0', 0, '7'), false);   // indici che non sono numeri
  assert.equal(P.applyAnswer(s, 0, NaN, '7'), false);
  assert.deepEqual(s.q[0].v, [null, null]);
});

test('senza risposta attesa il numero arrivato dal telefono resta scritto ma non si giudica', () => {
  const s = P.newSession(2, 'griglie', 'G', 1, 0);
  assert.equal(P.applyAnswer(s, 0, 1, '12'), true);
  assert.equal(s.q[0].x[1], '12');
  assert.equal(s.q[0].v[1], null);
});

test('conteggio delle risposte di un quesito', () => {
  const s = P.newSession(4, 'griglie', 'G', 1, 0);
  assert.equal(P.answeredCount(s, 0), 0);
  P.applyAnswer(s, 0, 0, '3'); P.toggleVerdict(s, 0, 2, 'ko'); P.applyAnswer(s, 0, 0, '4');
  assert.equal(P.answeredCount(s, 0), 2);
  assert.equal(P.answeredCount(s, 7), 0);
});

test('identificativo della risposta online e della seduta', () => {
  assert.equal(P.answerDocId(3, 5), '3_5');
  assert.equal(P.validSid('abcdefgh1234'), 'abcdefgh1234');
  assert.equal(P.validSid('corto'), null);
  assert.equal(P.validSid('ha spazi e simboli!!'), null);
  assert.equal(P.validSid('../../etc/passwd/xxxxxxxx'), null);
  assert.equal(P.validSid(null), null);
});

test('indirizzo del QR: pagina risposta.html accanto a quella in uso, solo con http/https', () => {
  const sid = 'AbCd1234EfGh5678';
  assert.equal(P.buildJoinUrl('https://pdm.example.it/app/index.html?x=1#y', sid), 'https://pdm.example.it/app/risposta.html#s=' + sid);
  assert.equal(P.buildJoinUrl('https://pdm.example.it/', sid), 'https://pdm.example.it/risposta.html#s=' + sid);
  assert.equal(P.buildJoinUrl('file:///home/r/index.html', sid), null);   // da file il telefono non può aprirlo
  assert.equal(P.buildJoinUrl('boh', sid), null);
  assert.equal(P.buildJoinUrl('https://x.it/', 'no'), null);
});

test('la seduta con identificativo e risposta attesa sopravvive a salvataggio e lettura; dati strani no', () => {
  const store = memStorage();
  const st = P.blank();
  st.cur = P.newSession(3, 'griglie', 'G', 4, 1);
  st.cur.sid = 'AbCd1234EfGh5678';
  P.setExpected(st.cur, 0, 9);
  P.save(store, 'G1', st);
  const back = P.load(store, 'G1');
  assert.equal(back.cur.sid, 'AbCd1234EfGh5678');
  assert.equal(back.cur.q[0].e, 9);
  const sporco = P.sanitize({ cur: { n: 2, sid: '<script>alert(1)</script>', q: [{ v: [], x: [], e: 'x' }] } });
  assert.equal(sporco.cur.sid, null);
  assert.equal(sporco.cur.q[0].e, null);
});

test('chiudendo la seduta il registro ricorda l\'identificativo online (serve a cancellarla a fine percorso)', () => {
  const st = P.blank();
  st.cur = P.newSession(1, 'x', 'X', 1, 0);
  st.cur.sid = 'AbCd1234EfGh5678';
  P.toggleVerdict(st.cur, 0, 0, 'ok');
  const e = P.closeSession(st);
  assert.equal(e.sid, 'AbCd1234EfGh5678');
  assert.equal(st.log[0].sid, 'AbCd1234EfGh5678');
});
