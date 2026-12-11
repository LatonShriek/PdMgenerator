// Controlli della sidebar specifici di ogni esercizio.
// Spostato da index.html al passo 9 del refactoring, SENZA cambiare il codice (script classico, stesse variabili globali di prima).
const MATERIAL_OPTIONS = {
  griglie: [
    {id:"auto", label:"Automatico (da livello)"},
    {id:"digits", label:"Cifre", kind:"char", pool:["1","2","3","4","6","7"]},
    {id:"letters", label:"Lettere", kind:"char", pool:["A","B","D","E","N","U"]},
    {id:"mixed", label:"Alfanumerico misto", kind:"char", pool:["1","4","D","A","7","N"]},
    {id:"shapes", label:"Forme geometriche", kind:"shape", pool:["●","▲","■"]},
    {id:"arrows", label:"Frecce", kind:"arrow", pool:["↑","↓","←","→"]},
    {id:"cyrillic", label:"Cirillico", kind:"unicode", base:0x0410, count:5},
    {id:"cjk", label:"Ideogrammi cinesi", kind:"unicode", base:0x53E3, count:4},
    {id:"geez", label:"Ge'ez (etiope)", kind:"unicode", base:0x1200, count:5}
  ],
  intruso: [
    {id:"auto", label:"Automatico (da livello, 9 schermate miste)"},
    {id:"digit", label:"Solo cifre"},
    {id:"letter", label:"Solo lettere"},
    {id:"suits", label:"Solo semi delle carte"},
    {id:"music", label:"Solo note musicali"},
    {id:"punct", label:"Solo punteggiatura"},
    {id:"zodiac", label:"Solo simboli zodiacali"},
    {id:"cyrillic", label:"Solo cirillico"},
    {id:"geez", label:"Solo Ge'ez (etiope)"},
    {id:"dice", label:"Solo dadi"},
    {id:"cjk", label:"Solo ideogrammi cinesi"},
    {id:"lower", label:"Solo lettere minuscole"},
    {id:"mixedcase", label:"Solo lettere a/A mescolate"},
    {id:"circles", label:"Solo cerchi parziali"},
    {id:"quadrants", label:"Solo quadranti"},
    {id:"greek", label:"Solo alfabeto greco"},
    {id:"box", label:"Solo tratti da tabella"},
    {id:"sets", label:"Solo simboli insiemistici"},
    {id:"braille", label:"Solo Braille"},
    {id:"katakana", label:"Solo katakana"},
    {id:"hiragana", label:"Solo hiragana"},
    {id:"hebrew", label:"Solo ebraico"},
    {id:"devanagari", label:"Solo devanagari"}
  ],
  inversione: [
    {id:"auto", label:"Automatico (da livello)"},
    {id:"letters", label:"Solo lettere"},
    {id:"digits", label:"Solo numeri"},
    {id:"mixed", label:"Solo alfanumerico misto"}
  ]
};

function materialSelector(exId){
  const wrap = document.createElement("div");
  const label = document.createElement("label");
  label.textContent = "Tipo di materiale";
  wrap.appendChild(label);
  const group = document.createElement("div");
  group.className = "btn-group";
  MATERIAL_OPTIONS[exId].forEach(o=>{
    const chip = document.createElement("button");
    chip.className = "chip" + (state.materialOverride[exId]===o.id ? " active":"");
    chip.textContent = o.label;
    chip.onclick = ()=>{ state.materialOverride[exId] = o.id; renderExControls(); generate(); };
    group.appendChild(chip);
  });
  wrap.appendChild(group);
  return wrap;
}

function bankNote(text){
  const n = document.createElement("div");
  n.className = "level-note";
  n.textContent = text;
  return n;
}

function numerosityControl(labelText, stateKey, min, max, autoValue){
  const wrap = document.createElement("div");
  const countLabel = document.createElement("label");
  countLabel.style.marginTop = "14px";
  countLabel.textContent = labelText;
  wrap.appendChild(countLabel);
  const countRow = document.createElement("div");
  countRow.className = "level-row";
  const isAuto = state[stateKey]==null;
  const countInput = document.createElement("input");
  countInput.type = "range"; countInput.min = String(min); countInput.max = String(max);
  countInput.value = state[stateKey] || autoValue;
  // Casella numerica accanto al cursore: il cursore va bene per i ritocchi, ma con intervalli ampi (fino a 40, o 600 per le
  // serie) è più comodo scrivere il numero esatto. I due controlli restano sincronizzati; il valore è sempre tenuto tra min e max.
  const countBadge = document.createElement("input");
  countBadge.type = "number"; countBadge.min = String(min); countBadge.max = String(max); countBadge.step = "1";
  countBadge.className = "level-badge level-number";
  countBadge.setAttribute("aria-label", labelText);
  countBadge.value = state[stateKey] || autoValue;
  const apply = v => {
    v = Math.max(min, Math.min(max, Math.round(Number(v))));
    if(!isFinite(v)) return;
    state[stateKey] = v;
    countInput.value = String(v); countBadge.value = String(v);
    resetBtn.classList.remove("active");
    resetBtn.textContent = "Torna ad automatico (da livello)";
    generate();
  };
  countInput.addEventListener("input", e=> apply(e.target.value));
  countBadge.addEventListener("change", e=> apply(e.target.value));
  countRow.appendChild(countInput); countRow.appendChild(countBadge);
  wrap.appendChild(countRow);
  const resetBtn = document.createElement("button");
  resetBtn.className = "chip" + (isAuto ? " active":"");
  resetBtn.style.marginTop = "8px";
  resetBtn.textContent = isAuto ? "Automatico (da livello)" : "Torna ad automatico (da livello)";
  resetBtn.onclick = ()=>{ state[stateKey]=null; renderExControls(); generate(); };
  wrap.appendChild(resetBtn);
  return wrap;
}

const EX_CONTROLS = {
  griglie: ()=>{
    const wrap = document.createElement("div");
    wrap.appendChild(materialSelector("griglie"));
    const btn = document.createElement("button");
    btn.className = "action ghost";
    btn.style.marginTop = "10px";
    btn.textContent = "Prossima regola su questa griglia →";
    btn.onclick = ()=>{
      state.deck.slides.forEach(s=>{ s.ruleIndex = (s.ruleIndex+1) % s.rules.length; });
      render();
    };
    wrap.appendChild(btn);
    const rLabel = document.createElement("label");
    rLabel.style.cssText = "display:flex; align-items:center; gap:6px; margin-top:8px; font-weight:600;";
    const rCheck = document.createElement("input");
    rCheck.type = "checkbox"; rCheck.checked = state.griglieSlidePerRegola === true;
    rCheck.addEventListener("change", e=>{ state.griglieSlidePerRegola = e.target.checked; });
    rLabel.appendChild(rCheck); rLabel.appendChild(document.createTextNode("Esportazione: una slide per regola (istruzione → griglia → soluzione evidenziata con risposta)"));
    wrap.appendChild(rLabel);
    // Numerosità manuale: righe e colonne della griglia (di solito decise dal livello). Più celle = cerchi più piccoli sulla slide.
    wrap.appendChild(numerosityControl("Numero di righe", "griglieRowsOverride", 3, 10, gridRowsForLevel(state.level)));
    wrap.appendChild(numerosityControl("Numero di colonne", "griglieColsOverride", 4, 14, gridColsForLevel(state.level)));
    wrap.appendChild(numerosityControl("Numero di consegne (richieste) sulla griglia", "griglieNRichiesteOverride", 4, 30, 10));
    const gridNote = document.createElement("div");
    gridNote.className = "level-note";
    gridNote.textContent = "Ogni consegna conta da 4 a 14 elementi: con più celle aumentano gli elementi «di disturbo», non i numeri da contare. Il numero di consegne (di norma 10) si può portare fino a 30: la rampa di difficoltà si allunga in proporzione.";
    wrap.appendChild(gridNote);
    // Lettore per l'uso individuale (tablet): si toccano le celle o si scrive il numero, poi si conferma; due tentativi.
    const ansLabel = document.createElement("label");
    ansLabel.style.cssText = "display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:12px; font-weight:600;";
    ansLabel.appendChild(document.createTextNode("Nel lettore il paziente"));
    const ansSel = document.createElement("select");
    ansSel.id = "griglieRisposta";
    [["tocco","tocca le celle (più semplice)"],["numero","scrive il numero (se sbaglia, può passare al tocco)"],["contatocca","prima scrive il numero, poi tocca le celle"]].forEach(([v,t])=>{
      const o = document.createElement("option"); o.value = v; o.textContent = t; ansSel.appendChild(o);
    });
    ansSel.value = griglieRispostaValore(state.griglieRisposta);
    ansSel.addEventListener("change", e=>{ state.griglieRisposta = e.target.value; });
    ansLabel.appendChild(ansSel);
    wrap.appendChild(ansLabel);
    // altre scelte di partenza del lettore (si possono cambiare anche dalla schermata di avvio, prima di cominciare)
    const optRow = document.createElement("div");
    optRow.style.cssText = "display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-top:8px; font-weight:600;";
    const helpLab = document.createElement("label"); helpLab.style.cssText = "display:flex; align-items:center; gap:6px;";
    const helpCb = document.createElement("input"); helpCb.type = "checkbox"; helpCb.id = "griglieAiuto"; helpCb.checked = state.griglieAiuto!==false;
    helpCb.addEventListener("change", e=>{ state.griglieAiuto = e.target.checked; });
    helpLab.append(helpCb, document.createTextNode("dopo un errore di conteggio può passare al tocco"));
    const istrLab = document.createElement("label"); istrLab.style.cssText = "display:flex; align-items:center; gap:6px;";
    const istrSel = document.createElement("select"); istrSel.id = "griglieIstruzione";
    [["sempre","sempre visibile"],["nascosta","nascosta appena si risponde («Rileggi»)"]].forEach(([v,t])=>{ const o = document.createElement("option"); o.value = v; o.textContent = t; istrSel.appendChild(o); });
    istrSel.value = state.griglieIstruzione==="nascosta" ? "nascosta" : "sempre";
    istrSel.addEventListener("change", e=>{ state.griglieIstruzione = e.target.value; reLab.style.display = e.target.value==="nascosta" ? "flex" : "none"; });
    istrLab.append(document.createTextNode("La consegna è"), istrSel);
    const reLab = document.createElement("label"); reLab.style.cssText = "display:" + (state.griglieIstruzione==="nascosta" ? "flex" : "none") + "; align-items:center; gap:6px;";
    const reIn = document.createElement("input"); reIn.type = "number"; reIn.id = "griglieRileggi"; reIn.min = 0; reIn.max = 99; reIn.placeholder = "libere"; reIn.style.width = "5em"; reIn.value = state.griglieRileggi;
    reIn.addEventListener("change", e=>{ state.griglieRileggi = e.target.value; });
    reLab.append(document.createTextNode("riletture per consegna"), reIn);
    const swLab = document.createElement("label"); swLab.style.cssText = "display:flex; align-items:center; gap:6px;";
    const swCb = document.createElement("input"); swCb.type = "checkbox"; swCb.id = "griglieCambio"; swCb.checked = state.griglieCambio!==false;
    swCb.addEventListener("change", e=>{ state.griglieCambio = e.target.checked; });
    swLab.append(swCb, document.createTextNode("può passare da tocco a numero"));
    optRow.append(helpLab, swLab, istrLab, reLab);
    wrap.appendChild(optRow);
    const touchRow = document.createElement("div");
    touchRow.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;";
    const touchBtn = document.createElement("button");
    touchBtn.className = "action primary"; touchBtn.style.cssText = "width:auto; margin:0;";
    touchBtn.textContent = "▶ Avvia il lettore";
    touchBtn.addEventListener("click", ()=>griglieOpenPlayer());
    const touchDl = document.createElement("button");
    touchDl.className = "action ghost"; touchDl.style.cssText = "width:auto; margin:0;";
    touchDl.textContent = "Scarica come pagina";
    touchDl.addEventListener("click", ()=>griglieDownloadPlayer());
    touchRow.appendChild(touchBtn); touchRow.appendChild(touchDl);
    wrap.appendChild(touchRow);
    const touchNote = document.createElement("div");
    touchNote.className = "level-note";
    touchNote.textContent = "Per l'uso individuale su tablet (meglio in orizzontale), con due tentativi. A tocco: il paziente tocca le celle richieste; al primo errore le sbagliate vengono segnalate e tolte, e se ne mancano compare «Ne manca qualcuna»; al secondo errore si vede la soluzione; il doppio conteggio si fa in due passaggi. Col numero: scrive il totale (due totali nel doppio conteggio). Se il primo è sbagliato sceglie «Riprova a contare» o «Prova toccando le celle»; dopo il secondo errore «Prova toccando le celle» o «Mostra la soluzione» (totale e celle). Il tocco di aiuto usa la stessa griglia e la stessa regola, con due tentativi. Nel lettore un pulsante in alto cambia modo: subito se la consegna non ha ancora tentativi, altrimenti dalla successiva. Il confronto fra gruppi e «quale riga/colonna» sono sostituiti da altre consegne sulla stessa griglia; «in quante righe/colonne» resta col numero (due tentativi, senza aiuto a tocco) ed è sostituita a tocco. Per la % di riuscita conta solo il primo tentativo; l'aiuto a tocco è riportato a parte. Il file scaricato contiene entrambi i modi, si apre senza rete e non salva né invia dati.";
    wrap.appendChild(touchNote);
    return wrap;
  },
  classificazioni: ()=>{
    const wrap = document.createElement("div");
    const note = document.createElement("div");
    note.className = "level-note";
    note.textContent = "Dati tre termini, nominare la categoria. Livelli 1-8: scelta fra 4 opzioni; poi risposta libera. Banca di categorie in validazione (voci «proposta»): le risposte accettate compaiono con «Mostra risposta».";
    wrap.appendChild(note);
    wrap.appendChild(numerosityControl("Numero di quesiti per sessione", "classificazioniItemsOverride", 4, 40, 8));
    wrap.appendChild(bankNote("Ai livelli bassi la banca ha meno di 40 quesiti: se ne chiedi più di quelli disponibili ne escono meno, mai ripetuti."));
    return wrap;
  },
  intrusoconc: ()=>{
    const wrap = document.createElement("div");
    const note = document.createElement("div");
    note.className = "level-note";
    note.textContent = "Quattro parole: tre della stessa categoria, una no. Fino al livello 8 l'intruso viene da un campo molto lontano; dal 9 sempre più spesso dallo stesso campo (più difficile). Banca di categorie in validazione.";
    wrap.appendChild(note);
    wrap.appendChild(numerosityControl("Numero di quesiti per sessione", "intrusoconcItemsOverride", 4, 40, 8));
    wrap.appendChild(bankNote("Ai livelli bassi la banca ha meno di 40 quesiti: se ne chiedi più di quelli disponibili ne escono meno, mai ripetuti."));
    return wrap;
  },
  analogie: ()=>{
    const wrap = document.createElement("div");
    const note = document.createElement("div");
    note.className = "level-note";
    note.textContent = "A : B = C : ?  Fino al livello 12 la risposta si sceglie fra 4 opzioni; dal 17 anche quesiti invertiti (A : B = ? : D). Banca di coppie in validazione (voci «proposta»).";
    wrap.appendChild(note);
    wrap.appendChild(numerosityControl("Numero di quesiti per sessione", "analogieItemsOverride", 4, 40, 8));
    wrap.appendChild(bankNote("Ai livelli bassi la banca ha meno di 40 quesiti: se ne chiedi più di quelli disponibili ne escono meno, mai ripetuti."));
    return wrap;
  },
  serie: ()=>{
    const wrap = document.createElement("div");
    const note = document.createElement("div");
    note.className = "level-note";
    note.textContent = `32 livelli (i primi 24 sono l'elenco originale, i livelli 25-32 sono una proposta da validare). Ogni livello ha una sola consegna.`;
    wrap.appendChild(note);
    const nextRow = document.createElement("label");
    nextRow.style.cssText = "display:flex; align-items:center; gap:8px; margin-top:14px; font-weight:600;";
    const nextCheck = document.createElement("input");
    nextCheck.type = "checkbox";
    nextCheck.checked = state.serieShowNextCriterion;
    nextCheck.addEventListener("change", e=>{ state.serieShowNextCriterion = e.target.checked; render(); });
    nextRow.appendChild(nextCheck);
    nextRow.appendChild(document.createTextNode("Aggiungi anche la consegna del livello successivo (per gruppi più abili)"));
    wrap.appendChild(nextRow);
    const nextNote = document.createElement("div");
    nextNote.className = "level-note";
    nextNote.textContent = "Controlla solo il pannello a schermo qui in sidebar (utile mentre generi il materiale). Nel file PowerPoint esportato, regola in vigore e regola successiva vanno sempre entrambe nelle note del relatore — mai come testo sulla slide, quindi mai visibili al paziente durante la proiezione o la stampa normale.";
    wrap.appendChild(nextNote);
    wrap.appendChild(numerosityControl("Numero di stimoli nella serie", "serieItemsOverride", 20, 600, 154));

    // Presentazione automatica (solo nel file PowerPoint esportato): ogni stimolo scorre da solo a intervalli regolari.
    const autoRow = document.createElement("label");
    autoRow.style.cssText = "display:flex; align-items:center; gap:8px; margin-top:14px; font-weight:600;";
    const autoCheck = document.createElement("input");
    autoCheck.type = "checkbox";
    autoCheck.checked = state.serieAutoPlay;
    autoRow.appendChild(autoCheck);
    autoRow.appendChild(document.createTextNode("Presentazione automatica nel PowerPoint"));
    wrap.appendChild(autoRow);
    const secRow = document.createElement("div");
    secRow.className = "level-row";
    secRow.style.marginTop = "8px";
    secRow.style.display = "flex";
    const secLabel = document.createElement("span");
    secLabel.className = "level-note";
    secLabel.style.margin = "0";
    secLabel.textContent = "Secondi per stimolo";
    const secInput = document.createElement("input");
    secInput.type = "number"; secInput.min = "0.5"; secInput.max = "30"; secInput.step = "0.5";
    secInput.className = "level-badge level-number";
    secInput.setAttribute("aria-label", "Secondi per stimolo");
    secInput.value = String(state.serieAutoSeconds);
    secInput.addEventListener("change", e=>{
      const v = Math.max(0.5, Math.min(30, Number(e.target.value) || 2));
      state.serieAutoSeconds = v; secInput.value = String(v);
    });
    secRow.appendChild(secLabel); secRow.appendChild(secInput);
    const gLabel = document.createElement("label");
    gLabel.style.cssText = "display:flex; align-items:center; gap:6px; margin-left:14px; font-weight:600;";
    const gCheck = document.createElement("input");
    gCheck.type = "checkbox"; gCheck.checked = state.serieGoogle;
    gCheck.addEventListener("change", e=>{ state.serieGoogle = e.target.checked; });
    gLabel.appendChild(gCheck); gLabel.appendChild(document.createTextNode("Per Google Presentazioni"));
    secRow.appendChild(gLabel);
    wrap.appendChild(secRow);
    autoCheck.addEventListener("change", e=>{ state.serieAutoPlay = e.target.checked; gLabel.style.display = e.target.checked ? "flex" : "none"; });
    gLabel.style.display = state.serieAutoPlay ? "flex" : "none";
    // Lettore autonomo: parte da solo, un tocco ferma e un altro riprende (non dipende da PowerPoint/Google).
    const playRow = document.createElement("div");
    playRow.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;";
    const playBtn = document.createElement("button");
    playBtn.className = "action primary"; playBtn.style.cssText = "width:auto; margin:0;";
    playBtn.textContent = "▶ Avvia la serie a schermo intero";
    playBtn.addEventListener("click", ()=>serieOpenPlayer());
    const dlBtn = document.createElement("button");
    dlBtn.className = "action ghost"; dlBtn.style.cssText = "width:auto; margin:0;";
    dlBtn.textContent = "Scarica come pagina";
    dlBtn.addEventListener("click", ()=>serieDownloadPlayer());
    playRow.appendChild(playBtn); playRow.appendChild(dlBtn);
    wrap.appendChild(playRow);
    const playNote = document.createElement("div");
    playNote.className = "level-note";
    playNote.textContent = "Si apre in una nuova scheda: dopo 3 secondi la serie parte da sola, ogni stimolo resta per i «Secondi per stimolo» scelti sopra. Un tocco (o la barra spaziatrice) ferma, un altro riprende dallo stimolo successivo; il pulsante «⛶ Schermo intero» in alto a destra (o il tasto F) attiva lo schermo intero. Funziona in qualsiasi browser, anche su tablet, e il file scaricato si apre senza rete.";
    wrap.appendChild(playNote);
    const autoNote = document.createElement("div");
    autoNote.className = "level-note";
    autoNote.textContent = "Vale solo per il file PowerPoint (non per l'anteprima a schermo). Dalla prima slide si avvia con un clic; poi gli stimoli scorrono da soli all'intervallo scelto. Un tocco sullo schermo ferma lo stimolo (compare «in pausa»), un altro tocco riprende dallo stimolo successivo. Il file prodotto ha il doppio delle slide: le copie «in pausa» stanno in fondo. Google Presentazioni ignora i timer del PowerPoint: spunta «Per Google Presentazioni» (file senza timer, si scorre con la freccia) e poi in Google usa Condividi › Pubblica sul web › avanza automaticamente.";
    wrap.appendChild(autoNote);
    return wrap;
  },
  intruso: ()=>{
    const wrap = document.createElement("div");
    wrap.appendChild(materialSelector("intruso"));
    wrap.appendChild(numerosityControl("Numero di schermate per sessione", "intrusoScreensOverride", 4, 40, 9));
    const sLabel = document.createElement("label");
    sLabel.style.cssText = "display:flex; align-items:center; gap:6px; margin-top:8px; font-weight:600;";
    const sCheck = document.createElement("input");
    sCheck.type = "checkbox"; sCheck.checked = state.intrusoSolutionSlides !== false;
    sCheck.addEventListener("change", e=>{ state.intrusoSolutionSlides = e.target.checked; });
    sLabel.appendChild(sCheck); sLabel.appendChild(document.createTextNode("Dopo ogni schermata, slide con cerchio rosso sull'unico (nell'esportazione)"));
    wrap.appendChild(sLabel);
    // Lettore a tocco per l'uso individuale (tablet): tocco giusto = avanti; tocco sbagliato = errore; dopo N errori resta attiva solo la riga dell'intruso.
    const hintLabel = document.createElement("label");
    hintLabel.style.cssText = "display:flex; align-items:center; gap:8px; margin-top:14px; font-weight:600;";
    hintLabel.appendChild(document.createTextNode("Lettore a tocco: aiuto (solo la riga giusta) dopo"));
    const hintInput = document.createElement("input");
    hintInput.type = "number"; hintInput.min = "1"; hintInput.max = "5"; hintInput.step = "1";
    hintInput.className = "level-badge level-number";
    hintInput.setAttribute("aria-label", "Errori prima dell'aiuto nel lettore a tocco");
    hintInput.value = String(intrusoHintAfterValue());
    hintInput.addEventListener("change", e=>{ state.intrusoHintAfter = e.target.value; state.intrusoHintAfter = intrusoHintAfterValue(); hintInput.value = String(state.intrusoHintAfter); });
    hintLabel.appendChild(hintInput);
    hintLabel.appendChild(document.createTextNode("errori"));
    wrap.appendChild(hintLabel);
    const touchRow = document.createElement("div");
    touchRow.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;";
    const touchBtn = document.createElement("button");
    touchBtn.className = "action primary"; touchBtn.style.cssText = "width:auto; margin:0;";
    touchBtn.textContent = "▶ Avvia il lettore a tocco";
    touchBtn.addEventListener("click", ()=>intrusoOpenPlayer());
    const touchDl = document.createElement("button");
    touchDl.className = "action ghost"; touchDl.style.cssText = "width:auto; margin:0;";
    touchDl.textContent = "Scarica come pagina";
    touchDl.addEventListener("click", ()=>intrusoDownloadPlayer());
    touchRow.appendChild(touchBtn); touchRow.appendChild(touchDl);
    wrap.appendChild(touchRow);
    const touchNote = document.createElement("div");
    touchNote.className = "level-note";
    touchNote.textContent = "Per l'uso individuale su tablet: il paziente tocca l'unico elemento che compare una sola volta. Se è giusto si passa alla schermata dopo; se è sbagliato l'elemento si attenua (errore) e resta la stessa schermata. Dopo il numero di errori scelto restano attive solo le celle della riga che contiene l'intruso. A fine serie compare il riepilogo (giuste al primo tocco, con errori, con aiuto, tempo): per la % di riuscita conta solo il primo tocco. Il file scaricato si apre senza rete e non salva né invia dati.";
    wrap.appendChild(touchNote);
    return wrap;
  },
  inversione: ()=>{
    const wrap = document.createElement("div");
    // Spunte: tipo di elementi e numero di elementi per stringa. Senza scelta manuale restano quelli del livello (automatico).
    const checkGroup = (title, options, selected, onChange)=>{
      const box = document.createElement("div");
      const lab = document.createElement("label"); lab.textContent = title; lab.style.marginTop = "12px"; box.appendChild(lab);
      const row = document.createElement("div"); row.style.cssText = "display:flex; flex-wrap:wrap; gap:6px 16px; margin-top:6px;";
      options.forEach(([val, text])=>{
        const l = document.createElement("label"); l.style.cssText = "display:flex; align-items:center; gap:6px; font-weight:600;";
        const c = document.createElement("input"); c.type = "checkbox"; c.checked = selected.includes(val);
        c.addEventListener("change", ()=>{
          const now = options.map(o=>o[0]).filter(v => v===val ? c.checked : selected.includes(v));
          if(!now.length){ c.checked = true; return; } // almeno una spunta
          onChange(now.join(""));
        });
        l.append(c, document.createTextNode(text)); row.appendChild(l);
      });
      box.appendChild(row);
      return box;
    };
    wrap.appendChild(checkGroup("Tipo di elementi", [["L","Lettere"],["N","Numeri"],["A","Alfanumerico misto"]], inversioneEffectiveTypes(state.level),
      v=>{ state.inversioneTipi = v; renderExControls(); generate(); }));
    wrap.appendChild(checkGroup("Numero di elementi per stringa", INV_MANUAL_LENS.map(n=>[String(n), String(n)]), inversioneEffectiveLens(state.level).map(String),
      v=>{ state.inversioneLunghezze = v; renderExControls(); generate(); }));
    const autoBtn = document.createElement("button");
    autoBtn.className = "chip" + (!state.inversioneTipi && !state.inversioneLunghezze ? " active" : "");
    autoBtn.style.marginTop = "8px";
    autoBtn.textContent = !state.inversioneTipi && !state.inversioneLunghezze ? "Automatico (da livello)" : "Torna ad automatico (da livello)";
    autoBtn.onclick = ()=>{ state.inversioneTipi = null; state.inversioneLunghezze = null; state.inversioneNL = null; state.inversioneNN = null; state.inversioneNA = null; state.materialOverride.inversione = "auto"; renderExControls(); generate(); };
    wrap.appendChild(autoBtn);
    const label = document.createElement("label");
    label.style.marginTop = "12px";
    label.textContent = "Regole disponibili";
    wrap.appendChild(label);
    const list = document.createElement("div");
    list.className = "level-note";
    list.innerHTML = SEQUENCE_RULES.map(r=>`<b>${r.label}</b> (${r.kinds.join(", ")})`).join("<br>");
    wrap.appendChild(list);
    const howNote = document.createElement("div");
    howNote.className = "level-note";
    howNote.style.marginTop = "8px";
    howNote.textContent = "Con \"Mostra risposta / regola\" attivo, sotto ogni stimolo compaiono TUTTE le trasformazioni valide per quel tipo di blocco insieme, non una sola da scegliere — puoi usarle liberamente durante la seduta.";
    wrap.appendChild(howNote);
    // Numero di stimoli per ciascun TIPO di codice (un valore per tipo, non uno solo per tutti): diviso fra le lunghezze scelte.
    const eff = inversioneEffectiveTypes(state.level);
    const kindOf = {L:"letters", N:"digits", A:"alnum"};
    const autoTot = inversioneAutoTypeTotals(state.level, eff.map(c=>kindOf[c]));
    if(eff.includes("L")) wrap.appendChild(numerosityControl("Numero di stimoli: solo lettere", "inversioneNL", 1, 40, autoTot.letters));
    if(eff.includes("N")) wrap.appendChild(numerosityControl("Numero di stimoli: solo numeri", "inversioneNN", 1, 40, autoTot.digits));
    if(eff.includes("A")) wrap.appendChild(numerosityControl("Numero di stimoli: alfanumerico misto", "inversioneNA", 1, 40, autoTot.alnum));
    const perNote = document.createElement("div");
    perNote.className = "level-note";
    perNote.textContent = "Ogni tipo ha il suo numero, diviso fra le lunghezze spuntate sopra. Dove lasci «Automatico» vale la progressione del livello (o il numero per blocco qui sotto, se lo imposti).";
    wrap.appendChild(perNote);
    wrap.appendChild(numerosityControl("Numero di stimoli per blocco (per i tipi senza un numero proprio)", "inversioneItemsOverride", 2, 20, defaultItemsPerInversione(state.level)));

    const alnumRow = document.createElement("label");
    alnumRow.style.cssText = "display:flex; align-items:center; gap:8px; margin-top:14px; font-weight:600;";
    const alnumCheck = document.createElement("input");
    alnumCheck.type = "checkbox";
    alnumCheck.checked = state.inversioneForceAlnum;
    alnumCheck.addEventListener("change", e=>{ state.inversioneForceAlnum = e.target.checked; generate(); });
    alnumRow.appendChild(alnumCheck);
    alnumRow.appendChild(document.createTextNode("Aggiungi blocco alfanumerico anche a questo livello"));
    wrap.appendChild(alnumRow);
    const alnumNote = document.createElement("div");
    alnumNote.className = "level-note";
    alnumNote.textContent = `Normalmente il blocco alfanumerico misto compare solo dal livello ${INV_ALNUM_FROM}. Con la spunta attiva compare da subito, ma lunghezza e maiuscole/minuscole restano comunque calibrate sul livello selezionato — non si semplifica solo perché arriva prima.`;
    wrap.appendChild(alnumNote);
    return wrap;
  },
  categorizzazione: ()=>{
    const wrap = document.createElement("div");
    const p = document.createElement("div");
    p.className = "level-note";
    p.textContent = "Compito: dividere le 6 immagini in due gruppi da 3, in base a un criterio comune (142 criteri reali, verificati da Rodrigo). Ogni volta che generi materiale, l'app pesca un criterio a caso tra quelli disponibili per il livello e sceglie 3+3 oggetti da pool più ampi dei 3 mostrati negli originali — così la combinazione non è mai identica anche restando sullo stesso livello. Le immagini sono pittogrammi OpenMoji (disegni, non foto); circa 4 termini su 10 non hanno un'icona affidabile in libreria — in quel caso il riquadro mostra il nome dell'oggetto invece del disegno, non è un errore.";
    wrap.appendChild(p);
    wrap.appendChild(numerosityControl("Numero di prove per sessione", "categorizzazioneTrialsOverride", 4, 40, 9));
    return wrap;
  },
  accesso: ()=>{
    const wrap = document.createElement("div");
    wrap.appendChild(numerosityControl("Numero di parole per sessione", "accessoWordsOverride", 1, 30, 1));
    return wrap;
  },
  fascicolo: ()=>{
    const wrap = document.createElement("div");
    const label = document.createElement("label");
    label.setAttribute("for","weekRange");
    label.textContent = "Settimana";
    wrap.appendChild(label);
    const row = document.createElement("div");
    row.className = "level-row";
    const input = document.createElement("input");
    input.type = "range"; input.id = "weekRange"; input.min = "1"; input.max = "12"; input.value = state.fascicoloWeek;
    const badge = document.createElement("div");
    badge.className = "level-badge"; badge.id = "weekBadge"; badge.textContent = state.fascicoloWeek;
    input.addEventListener("input", e=>{
      state.fascicoloWeek = Number(e.target.value);
      badge.textContent = state.fascicoloWeek;
      generate();
    });
    row.appendChild(input); row.appendChild(badge);
    wrap.appendChild(row);
    const note = document.createElement("div");
    note.className = "level-note";
    note.textContent = "Il fascicolo dura 12 settimane in tutto. Ogni settimana fa avanzare in modo coordinato tutti i blocchi (materiale delle griglie, lunghezza dei bersagli, sequenziamento, labirinto, calcolo). Con \"↻ Rigenera\" su una singola parte la puoi far avanzare (o tenere indietro) per conto suo: da quel momento resta alla settimana scelta anche dopo aver rigenerato tutto il fascicolo, ed è ricordata per questo gruppo. \"Mostra risposta / regola\" mostra qui le soluzioni di ogni blocco (il download separato \"Fascicolo con soluzioni\" le include anche nel file .docx).";
    wrap.appendChild(note);

    return wrap;
  }
};

function renderExControls(){
  const host = document.getElementById("exControls");
  host.innerHTML = "";
  const fn = EX_CONTROLS[state.exercise];
  if(fn) host.appendChild(fn());
}
