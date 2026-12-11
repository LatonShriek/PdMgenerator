// Esportazione dei profili attivi (per la skill «PdM settimanale») — logica pura: niente pagina, niente rete.
// REGOLA DI PRIVACY: nel file entrano SOLO i campi scritti qui sotto, e i nomi di gruppo/paziente non entrano mai
// (al loro posto un codice). Si prova con tests/profili-export.test.js.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PdmProfili = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const FORMAT = "pdm-cdcd-profili";
  const VERSION = 1;
  const CODE = /^[A-Za-z0-9_-]{1,12}$/;
  const SHORT = /^[A-Za-z0-9_-]{1,20}$/;   // valori a scelta (es. "auto", "digits", "tocco")

  // Opzioni numeriche e a spunta per esercizio: gli stessi limiti dei controlli in js/controls.js.
  // [chiave, etichetta, tipo, min, max]. null = automatico (deciso dal livello).
  const OPTIONS = {
    griglie: [
      ["griglieRowsOverride", "Numero di righe", "intero", 3, 10],
      ["griglieColsOverride", "Numero di colonne", "intero", 4, 14],
      ["griglieNRichiesteOverride", "Numero di consegne (richieste) sulla griglia", "intero", 4, 30],
      ["griglieSlidePerRegola", "PowerPoint: una slide per regola", "si-no"],
      ["griglieRisposta", "Lettore HTML: modo di risposta", "scelta", ["tocco", "numero", "contatocca"]],
      ["griglieCambio", "Lettore HTML: si può passare da tocco a numero", "si-no"],
      ["griglieAiuto", "Lettore HTML: dopo un errore di conteggio si può passare al tocco", "si-no"],
      ["griglieIstruzione", "Lettore HTML: consegna", "scelta", ["sempre", "nascosta"]],
      ["griglieRileggi", "Lettore HTML: riletture della consegna (vuoto = libere)", "intero", 0, 99]
    ],
    intruso: [
      ["intrusoScreensOverride", "Numero di schermate per sessione", "intero", 4, 40],
      ["intrusoSolutionSlides", "PowerPoint: slide con la soluzione", "si-no"],
      ["intrusoHintAfter", "Lettore HTML: errori prima dell'aiuto", "intero", 1, 5]
    ],
    inversione: [
      ["inversioneItemsOverride", "Numero di stimoli per blocco", "intero", 2, 20],
      ["inversioneForceAlnum", "Aggiungi blocco alfanumerico", "si-no"],
      ["inversioneNL", "Numero di stimoli di lettere (tutte le lunghezze insieme; vuoto = da livello)", "intero", 1, 40],
      ["inversioneNN", "Numero di stimoli di numeri (tutte le lunghezze insieme; vuoto = da livello)", "intero", 1, 40],
      ["inversioneNA", "Numero di stimoli alfanumerici (tutte le lunghezze insieme; vuoto = da livello)", "intero", 1, 40],
      ["inversioneTipi", "Tipo di elementi (L lettere, N numeri, A alfanumerico; vuoto = da livello)", "scelta", ["L", "N", "A", "LN", "LA", "NA", "LNA"]],
      ["inversioneLunghezze", "Numero di elementi per stringa (vuoto = da livello)", "scelta", ["3", "4", "5", "6", "34", "35", "36", "45", "46", "56", "345", "346", "356", "456", "3456"]]
    ],
    serie: [
      ["serieItemsOverride", "Numero di stimoli nella serie", "intero", 20, 600],
      ["serieShowNextCriterion", "Mostra anche la consegna del livello successivo (a schermo)", "si-no"],
      ["serieAutoPlay", "PowerPoint: presentazione automatica", "si-no"],
      ["serieAutoSeconds", "Secondi per stimolo", "numero", 0.5, 30],
      ["serieGoogle", "PowerPoint per Google Presentazioni", "si-no"]
    ],
    categorizzazione: [["categorizzazioneTrialsOverride", "Numero di prove per sessione", "intero", 4, 40]],
    accesso: [["accessoWordsOverride", "Numero di parole per sessione", "intero", 1, 30]],
    classificazioni: [["classificazioniItemsOverride", "Numero di quesiti per sessione", "intero", 4, 40]],
    intrusoconc: [["intrusoconcItemsOverride", "Numero di quesiti per sessione", "intero", 4, 40]],
    analogie: [["analogieItemsOverride", "Numero di quesiti per sessione", "intero", 4, 40]],
    fascicolo: []
  };
  const FORMATS = {
    griglie: ["pptx", "html"], intruso: ["pptx", "html"], serie: ["pptx", "html"],
    inversione: ["pptx"], accesso: ["pptx"], categorizzazione: ["pptx"],
    classificazioni: ["pptx"], intrusoconc: ["pptx"], analogie: ["pptx"], fascicolo: ["docx"]
  };

  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function intIn(v, min, max) { return Number.isInteger(v) && v >= min && v <= max ? v : null; }
  function isoDate(ms) {
    if (typeof ms !== "number" || !(ms > 0)) return null;
    const d = new Date(ms);
    return isNaN(d) ? null : d.toISOString();
  }

  // exercises: elenco {id,name}; materials: MATERIAL_OPTIONS dell'app; defaults: valori di base delle opzioni.
  function buildCatalog(exercises, materials, defaults, maxLevel) {
    return exercises.map(function (ex) {
      const options = (OPTIONS[ex.id] || []).map(function (o) {
        const out = { chiave: o[0], etichetta: o[1], tipo: o[2], predefinito: defaults[o[0]] === undefined ? null : defaults[o[0]] };
        if (o[2] === "intero" || o[2] === "numero") { out.min = o[3]; out.max = o[4]; }
        if (o[2] === "scelta") out.valori = o[3];
        return out;
      });
      if (materials[ex.id]) {
        options.unshift({
          chiave: "materialOverride." + ex.id, etichetta: "Tipo di materiale", tipo: "scelta",
          valori: materials[ex.id].map(function (m) { return m.id; }),
          etichette: materials[ex.id].map(function (m) { return m.label; }),
          predefinito: "auto"
        });
      }
      const fasc = ex.id === "fascicolo";
      return {
        id: ex.id, nome: ex.name,
        scala: fasc ? { tipo: "settimana", min: 1, max: 12 } : { tipo: "livello", min: 1, max: maxLevel },
        formati: FORMATS[ex.id] || [], opzioni: options
      };
    });
  }

  // Solo le chiavi note e solo valori del tipo giusto. Nessun testo libero.
  function cleanSettings(settings, keys, materials) {
    if (!isObj(settings)) return null;
    const out = {};
    keys.forEach(function (k) {
      const v = settings[k];
      if (k === "materialOverride") {
        if (!isObj(v)) return;
        const m = {};
        Object.keys(materials).forEach(function (ex) {
          if (materials[ex].some(function (o) { return o.id === v[ex]; })) m[ex] = v[ex];
        });
        out[k] = m;
      } else if (v === null || typeof v === "boolean" || (typeof v === "number" && isFinite(v)) || (typeof v === "string" && SHORT.test(v))) {
        out[k] = v;
      }
    });
    return out;
  }

  function cleanList(list) {
    return Array.isArray(list) ? list.filter(function (x) { return typeof x === "string" || typeof x === "number"; }) : [];
  }

  // profile: { code, progress (dati di progressione), settings, history: {raccolta:{campo:[...]}}, onlineRead }
  function buildProfile(profile, ctx) {
    const d = isObj(profile.progress) ? profile.progress : {};
    const levels = isObj(d.levels) ? d.levels : {};
    const logs = isObj(d.ex) ? d.ex : {};
    const esercizi = [];
    ctx.exercises.forEach(function (ex) {
      const fasc = ex.id === "fascicolo";
      const level = intIn(levels[ex.id], 1, fasc ? 12 : ctx.maxLevel);
      const sessions = ((logs[ex.id] && Array.isArray(logs[ex.id].log)) ? logs[ex.id].log : [])
        .filter(function (r) { return isObj(r) && intIn(r.level, 1, ctx.maxLevel) !== null; })
        .slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); })
        .slice(-5)
        .map(function (r) { return { data: isoDate(r.t), livello: r.level, percentuale: intIn(r.pct, 0, 100) }; });
      if (level === null && !sessions.length) return;
      const item = { id: ex.id, nome: ex.name, ultimoLivelloImpostato: level, sessioniRegistrate: sessions };
      if (fasc) {
        const parts = {};
        Object.keys(isObj(d.fascicoloParts) ? d.fascicoloParts : {}).forEach(function (k) {
          const w = intIn(d.fascicoloParts[k], 1, 12);
          if (SHORT.test(k) && w !== null) parts[k] = w;
        });
        item.partiConSettimanaPropria = parts;
      }
      esercizi.push(item);
    });
    const history = {};
    Object.keys(profile.history || {}).forEach(function (collection) {
      Object.keys(profile.history[collection] || {}).forEach(function (field) {
        if (!SHORT.test(field)) return;
        const list = cleanList(profile.history[collection][field]);
        if (!list.length) return;
        history[collection] = history[collection] || {};
        history[collection][field] = list;
      });
    });
    return {
      codice: profile.code,
      datiOnlineLetti: !!profile.onlineRead,
      ultimoSalvataggio: isoDate(d.u),
      esercizi: esercizi,
      impostazioni: cleanSettings(profile.settings, ctx.settingKeys, ctx.materials),
      materialeGiaProposto: history
    };
  }

  // Codici: obbligatori, semplici, tutti diversi e diversi dai nomi dei gruppi scelti.
  function checkCodes(rows) {
    const seen = new Set();
    const names = new Set(rows.map(function (r) { return String(r.group).trim().toLowerCase(); }));
    for (let i = 0; i < rows.length; i++) {
      const code = String(rows[i].code || "").trim();
      if (!CODE.test(code)) return "Il codice «" + code + "» non va bene: usa da 1 a 12 lettere, numeri, - o _ (es. P01).";
      const low = code.toLowerCase();
      if (seen.has(low)) return "Il codice «" + code + "» è usato due volte.";
      if (names.has(low) && !/^(p|g)?-?\d+$/i.test(code)) return "Il codice «" + code + "» è uguale al nome di un gruppo o paziente: scegline uno diverso (es. P01).";
      seen.add(low);
    }
    return null;
  }

  function nextCode(used) {
    const have = new Set(used.map(function (c) { return String(c).toLowerCase(); }));
    let n = 1, c;
    do { c = "P" + String(n++).padStart(2, "0"); } while (have.has(c.toLowerCase()));
    return c;
  }

  function buildExport(profiles, ctx, nowIso, onlineStatus) {
    return {
      formato: FORMAT, versione: VERSION, esportatoIl: nowIso,
      datiOnline: onlineStatus,
      nota: "ultimoLivelloImpostato è l'ultimo livello usato nell'app: non indica se è stato raggiunto. I nomi dei gruppi non sono inclusi. Il file può comunque contenere dati sanitari.",
      profili: profiles.map(function (p) { return buildProfile(p, ctx); }),
      catalogo: buildCatalog(ctx.exercises, ctx.materials, ctx.defaults, ctx.maxLevel)
    };
  }

  function fileName(date) {
    const p = function (n) { return String(n).padStart(2, "0"); };
    return "PdM-profili-attivi-" + date.getFullYear() + "-" + p(date.getMonth() + 1) + "-" + p(date.getDate()) + "-" + p(date.getHours()) + p(date.getMinutes()) + ".json";
  }

  return { FORMAT: FORMAT, VERSION: VERSION, OPTIONS: OPTIONS, FORMATS: FORMATS, buildCatalog: buildCatalog, buildProfile: buildProfile, buildExport: buildExport, checkCodes: checkCodes, nextCode: nextCode, fileName: fileName };
});
