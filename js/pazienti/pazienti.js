// Risposte dei pazienti — logica pura (nessuna pagina, nessun accesso diretto a localStorage).
// Serve a registrare, per ogni paziente del gruppo e per ogni quesito, se ha risposto bene o no,
// senza trascrivere a mano alla fine. I pazienti sono indicati solo da un NUMERO (1, 2, 3…): nessun nome.
// Modulo UMD (globale `PdmPazienti` nel browser, `require` in Node), provato da tests/pazienti.test.js.
//
// Forma dei dati (per gruppo, chiave `pdm_pazienti::<gruppo>` in localStorage):
//   { n: numero di pazienti,
//     cur: seduta in corso oppure null,
//     log: sedute chiuse (le ultime 60), in forma compatta }
// Seduta in corso: { t, ex, exName, level, n, sid, q:[ { v:[ "ok" | "ko" | null, … ], x:[ testo digitato, … ], e: risposta attesa | null }, … ] }
//   (v e x hanno un posto per paziente, nell'ordine dei numeri; `sid` è l'identificativo della seduta online, null finché non è salvata online;
//    `e` è il numero giusto del quesito, se l'app lo conosceva quando il quesito era a schermo: serve a controllare le risposte arrivate dal telefono.)
// Seduta chiusa: { t, ex, exName, level, n, sid, q: quesiti con almeno una risposta, pts:[ {ok,ko}, … ], pct: % del gruppo | null }
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PdmPazienti = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const KEY_PREFIX = "pdm_pazienti::";
  const MIN_N = 1, MAX_N = 12, DEFAULT_N = 6;
  const MAX_Q = 200;     // quesiti al massimo in una seduta
  const MAX_LOG = 60;    // sedute chiuse ricordate per gruppo
  const MAX_TEXT = 6;    // lunghezza massima di ciò che si digita per un paziente
  // Un colore per numero (testo bianco sopra: contrasto sufficiente). Serve solo a riconoscere a colpo d'occhio i pazienti;
  // il numero è sempre scritto, quindi il colore non è l'unica informazione.
  const COLORS = ["#1F5F8B", "#A6503A", "#2F6F63", "#7B4B94", "#8A6100", "#B0366B", "#4F5D2F", "#5B5B5B", "#0E7C86", "#8B3A3A", "#3F4FA0", "#6B4F2A"];

  function clampN(n) {
    n = Math.floor(Number(n));
    if (!isFinite(n)) return DEFAULT_N;
    return Math.max(MIN_N, Math.min(MAX_N, n));
  }
  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function blank() { return { n: DEFAULT_N, cur: null, log: [] }; }
  function blankQuestion(n) { return { v: new Array(n).fill(null), x: new Array(n).fill(""), e: null }; }
  const SID_RE = /^[A-Za-z0-9]{8,40}$/;
  function validSid(x) { return typeof x === "string" && SID_RE.test(x) ? x : null; }
  function validExpected(e) { return typeof e === "number" && isFinite(e) && e >= 0 && e <= 9999 && Math.floor(e) === e ? e : null; }

  // Nuova seduta, con un primo quesito vuoto.
  function newSession(n, ex, exName, level, now) {
    n = clampN(n);
    return { t: now, ex: String(ex), exName: String(exName), level: Number(level) || 1, n: n, sid: null, q: [blankQuestion(n)] };
  }

  // Aggiunge un quesito in fondo; restituisce il suo indice (oppure -1 se si è al massimo).
  function addQuestion(s) {
    if (s.q.length >= MAX_Q) return -1;
    s.q.push(blankQuestion(s.n));
    return s.q.length - 1;
  }

  // Cambia il numero di pazienti anche a seduta in corso: i posti nuovi sono vuoti, quelli tolti spariscono.
  function setPatients(state, n) {
    n = clampN(n);
    state.n = n;
    if (state.cur) {
      state.cur.n = n;
      state.cur.q.forEach(function (q) {
        q.v = fit(q.v, n, null);
        q.x = fit(q.x, n, "");
      });
    }
    return n;
  }
  function fit(arr, n, fill) {
    const out = arr.slice(0, n);
    while (out.length < n) out.push(fill);
    return out;
  }

  function validVerdict(v) { return v === "ok" || v === "ko" ? v : null; }

  // Segna esito di un paziente. Se è lo stesso già segnato lo toglie (secondo tocco = annulla).
  function toggleVerdict(s, qi, pi, verdict) {
    const q = s.q[qi];
    if (!q || pi < 0 || pi >= s.n) return null;
    const v = validVerdict(verdict);
    q.v[pi] = (q.v[pi] === v) ? null : v;
    return q.v[pi];
  }

  // Controlla un numero digitato rispetto a quello atteso. Restituisce "ok", "ko" o null (niente da giudicare:
  // risposta attesa sconosciuta, campo vuoto o testo che non è un numero intero).
  function gradeNumeric(expected, text) {
    if (typeof expected !== "number" || !isFinite(expected)) return null;
    const t = String(text == null ? "" : text).trim();
    if (!/^\d{1,4}$/.test(t)) return null;
    return Number(t) === expected ? "ok" : "ko";
  }

  // Registra ciò che l'operatore ha digitato per un paziente. Se la risposta attesa è nota, mette l'esito da sola
  // (l'operatore può sempre correggerla coi pulsanti ✔/✘). Campo svuotato = si cancellano testo ed esito.
  function enterValue(s, qi, pi, text, expected) {
    const q = s.q[qi];
    if (!q || pi < 0 || pi >= s.n) return null;
    const t = String(text == null ? "" : text).trim().slice(0, MAX_TEXT);
    q.x[pi] = t;
    if (!t) { q.v[pi] = null; return null; }
    const g = gradeNumeric(expected, t);
    if (g) q.v[pi] = g;
    return g;
  }

  // Ricorda la risposta giusta del quesito a schermo (o null se non è un numero solo): serve a controllare le risposte dal telefono.
  function setExpected(s, qi, expected) {
    const q = s.q[qi];
    if (!q) return false;
    q.e = validExpected(expected);
    return true;
  }

  // Risposta arrivata dal telefono di un paziente. Restituisce true solo se CAMBIA qualcosa: la stessa risposta riconsegnata
  // (succede ogni volta che la connessione si riprende) non rimette a posto un esito che l'operatore ha corretto a mano.
  // Accetta solo numeri interi fino a 4 cifre, quesiti e pazienti che esistono; il resto è ignorato.
  function applyAnswer(s, qi, pi, text) {
    if (!Number.isInteger(qi) || !Number.isInteger(pi)) return false;
    const q = s.q[qi];
    if (!q || pi < 0 || pi >= s.n) return false;
    const t = String(text == null ? "" : text).trim();
    if (!/^\d{1,4}$/.test(t)) return false;
    if (q.x[pi] === t) return false;
    enterValue(s, qi, pi, t, q.e);
    return true;
  }

  // Quante risposte ci sono già nel quesito (testo digitato o esito segnato).
  function answeredCount(s, qi) {
    const q = s.q[qi];
    if (!q) return 0;
    let n = 0;
    for (let i = 0; i < s.n; i++) if (q.x[i] || q.v[i]) n++;
    return n;
  }

  // Identificativo del documento di una risposta online: «quesito_paziente» (numeri da zero), come chiedono le regole di Firestore.
  function answerDocId(qi, pi) { return qi + "_" + pi; }

  // Indirizzo da mettere nel QR code: la pagina risposta.html accanto a quella da cui si sta lavorando, con l'identificativo
  // della seduta. Con la pagina aperta da file (doppio clic) l'indirizzo non servirebbe a nessun telefono: restituisce null.
  function buildJoinUrl(pageHref, sid) {
    if (!validSid(sid)) return null;
    let u;
    try { u = new URL("risposta.html", pageHref); } catch (e) { return null; }
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.search = ""; u.hash = "s=" + sid;
    return u.toString();
  }

  // Riepilogo: per paziente (giuste, sbagliate, %) e per tutto il gruppo.
  function summary(s) {
    const pts = [];
    for (let i = 0; i < s.n; i++) pts.push({ ok: 0, ko: 0 });
    s.q.forEach(function (q) {
      q.v.forEach(function (v, i) {
        if (i >= s.n) return;
        if (v === "ok") pts[i].ok++;
        else if (v === "ko") pts[i].ko++;
      });
    });
    let ok = 0, ko = 0;
    pts.forEach(function (p) { ok += p.ok; ko += p.ko; p.pct = pct(p.ok, p.ok + p.ko); });
    return { pts: pts, ok: ok, ko: ko, pct: pct(ok, ok + ko), questions: s.q.filter(hasAnyVerdict).length };
  }
  function pct(ok, tot) { return tot ? Math.round(100 * ok / tot) : null; }
  function hasAnyVerdict(q) { return q.v.some(function (v) { return v === "ok" || v === "ko"; }); }

  // Chiude la seduta in corso: la salva in forma compatta nel registro (se c'è almeno un esito) e svuota `cur`.
  // Restituisce la voce salvata, o null se non c'era niente da salvare.
  function closeSession(state) {
    const s = state.cur;
    state.cur = null;
    if (!s) return null;
    const sum = summary(s);
    if (!sum.ok && !sum.ko) return null;
    const entry = {
      t: s.t, ex: s.ex, exName: s.exName, level: s.level, n: s.n, sid: s.sid || null,
      q: sum.questions,
      pts: sum.pts.map(function (p) { return { ok: p.ok, ko: p.ko }; }),
      pct: sum.pct
    };
    state.log.push(entry);
    state.log = state.log.slice(-MAX_LOG);
    return entry;
  }

  // ---- lettura e scrittura (il file importato o salvato è trattato come dato non fidato) ----
  function sanitizeSession(s) {
    if (!isObj(s) || !Array.isArray(s.q)) return null;
    const n = clampN(s.n);
    const q = s.q.slice(0, MAX_Q).map(function (row) {
      const v = Array.isArray(row && row.v) ? row.v : [], x = Array.isArray(row && row.x) ? row.x : [];
      return {
        v: fit(v.map(validVerdict), n, null),
        x: fit(x.map(function (t) { return typeof t === "string" ? t.slice(0, MAX_TEXT) : ""; }), n, ""),
        e: validExpected(row && row.e)
      };
    });
    if (!q.length) q.push(blankQuestion(n));
    return { t: Number(s.t) || 0, ex: String(s.ex || ""), exName: String(s.exName || ""), level: Number(s.level) || 1, n: n, sid: validSid(s.sid), q: q };
  }
  function sanitizeEntry(e) {
    if (!isObj(e) || !Array.isArray(e.pts)) return null;
    const pts = e.pts.slice(0, MAX_N).map(function (p) {
      const ok = Math.max(0, Math.floor(Number(p && p.ok)) || 0), ko = Math.max(0, Math.floor(Number(p && p.ko)) || 0);
      return { ok: ok, ko: ko };
    });
    let ok = 0, tot = 0;
    pts.forEach(function (p) { ok += p.ok; tot += p.ok + p.ko; });
    return { t: Number(e.t) || 0, ex: String(e.ex || ""), exName: String(e.exName || ""), level: Number(e.level) || 1, n: pts.length, sid: validSid(e.sid), q: Math.max(0, Math.floor(Number(e.q)) || 0), pts: pts, pct: pct(ok, tot) };
  }
  function sanitize(obj) {
    const out = blank();
    if (!isObj(obj)) return out;
    out.n = clampN(obj.n);
    out.cur = sanitizeSession(obj.cur);
    if (out.cur) out.cur.n = out.n = out.cur.n; // se c'è una seduta in corso, il numero dei pazienti è il suo
    out.log = Array.isArray(obj.log) ? obj.log.map(sanitizeEntry).filter(Boolean).slice(-MAX_LOG) : [];
    return out;
  }

  function key(group) { return KEY_PREFIX + group; }
  // `storage` ha getItem / setItem come localStorage.
  function load(storage, group) {
    if (!group) return blank();
    try { return sanitize(JSON.parse(storage.getItem(key(group)) || "null")); }
    catch (e) { return blank(); }
  }
  function save(storage, group, state) {
    if (!group) return false;
    try { storage.setItem(key(group), JSON.stringify(state)); return true; }
    catch (e) { return false; }
  }

  return {
    KEY_PREFIX: KEY_PREFIX, MIN_N: MIN_N, MAX_N: MAX_N, DEFAULT_N: DEFAULT_N, COLORS: COLORS,
    clampN: clampN, blank: blank, newSession: newSession, addQuestion: addQuestion,
    setPatients: setPatients, toggleVerdict: toggleVerdict, gradeNumeric: gradeNumeric, enterValue: enterValue,
    setExpected: setExpected, applyAnswer: applyAnswer, answeredCount: answeredCount, answerDocId: answerDocId, buildJoinUrl: buildJoinUrl, validSid: validSid,
    summary: summary, closeSession: closeSession, sanitize: sanitize, load: load, save: save, key: key
  };
});
