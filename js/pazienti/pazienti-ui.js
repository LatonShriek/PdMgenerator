// Pannello «Risposte dei pazienti» nella barra laterale (modalità operatore).
// L'operatore segna, per ogni paziente (solo un NUMERO, nessun nome) e per ogni quesito, se ha risposto bene (✔) o no (✘);
// dove l'app conosce il numero giusto (Griglie con una sola griglia) basta digitare ciò che ha detto il paziente e l'esito si mette da solo.
// Alla fine della seduta: % per paziente e di gruppo, e un pulsante per riportare la % del gruppo nella Progressione.
// La logica sta in js/pazienti/pazienti.js (provata da tests/pazienti.test.js); qui c'è solo la pagina.
// Le sedute si salvano in questo browser (localStorage, chiave pdm_pazienti::<gruppo>; non sono nella copia di sicurezza) e, se Firebase è collegato,
// anche online (js/pazienti/pazienti-online.js) fino al pulsante «Fine percorso». Le risposte dai telefoni (QR code) arrivano da lì.
// Script classico: usa state, currentGroupKey, EXERCISES come gli altri file.

let pazGroup = null;      // gruppo a cui appartengono i dati in memoria
let pazState = null;      // dati del gruppo (vedi PdmPazienti)
let pazQi = 0;            // quesito mostrato
let pazPhoneOpen = false; // riquadro «Risposte da smartphone» aperto

function pzEl(tag, props, kids){
  const e = document.createElement(tag);
  Object.keys(props || {}).forEach(k=>{
    const v = props[k];
    if(v === false || v == null) return;
    if(k === "text") e.textContent = v;
    else if(k === "class") e.className = v;
    else if(k.slice(0,2) === "on") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  });
  (kids || []).forEach(c=>{ if(c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
  return e;
}

function pazEnsure(){
  const g = currentGroupKey();
  if(g === pazGroup && pazState) return;
  if(typeof pazOnlineStopListening === "function") pazOnlineStopListening();   // cambio di gruppo: si smette di ascoltare la seduta del gruppo lasciato
  pazGroup = g;
  pazState = g ? PdmPazienti.load(localStorage, g) : PdmPazienti.blank();
  pazQi = pazState.cur ? pazState.cur.q.length - 1 : 0;
  pazPhoneOpen = false;
}
// Salva in questo browser; se Firebase è collegato, poi anche online (fra poco, raggruppando i tocchi).
function pazSaveLocalOnly(){ if(pazGroup) PdmPazienti.save(localStorage, pazGroup, pazState); }
function pazSave(){ pazSaveLocalOnly(); if(typeof pazOnlineSchedule === "function") pazOnlineSchedule(false); }

// Numero giusto del quesito a schermo, se l'app lo conosce: solo Griglie con UNA sola griglia e consegna di puro conteggio
// (le altre consegne hanno una risposta che non è un numero solo: «3 e 5», «riga 2»…). Altrimenti null: si segna a mano.
function pazExpected(){
  if(state.exercise !== "griglie" || !state.deck || !state.deck.slides || state.deck.slides.length !== 1) return null;
  const s = state.deck.slides[0], r = s.rules && s.rules[s.ruleIndex];
  return (r && !r.answer && Number.isFinite(r.count)) ? r.count : null;
}

// La risposta giusta a schermo vale solo per la seduta dell'esercizio e livello che sono a schermo.
function pazSameScreen(cur){ return !!cur && cur.ex === state.exercise && cur.level === state.level; }
// Tiene aggiornata, nel quesito in corso, la risposta giusta (serve a giudicare anche le risposte che arrivano dal telefono).
function pazSyncExpected(cur){
  if(!cur) return;
  PdmPazienti.setExpected(cur, pazQi, pazSameScreen(cur) ? pazExpected() : null);
}

function pazQuesiti(n){ return n === 1 ? "1 quesito" : `${n} quesiti`; }

function pazTally(p){
  const tot = p.ok + p.ko;
  return tot ? `✔${p.ok} ✘${p.ko} · ${p.pct}%` : "";
}

function pazRowFor(i, q, expected, cur){
  const typed = expected != null || !!q.x[i] || pazPhoneOpen;
  const v = q.v[i];
  const sum = PdmPazienti.summary(cur).pts[i];
  const row = pzEl("div", { class:"pz-row" }, [
    pzEl("span", { class:"pz-code", text:String(i+1), style:"background:" + PdmPazienti.COLORS[i], "aria-hidden":"true" }),
    typed ? pzEl("input", { class:"pz-val", type:"text", inputmode:"numeric", maxlength:"6", autocomplete:"off", "data-i":String(i), value:q.x[i], placeholder:"n°", "aria-label":`Paziente ${i+1}: numero detto` }) : null,
    pzEl("button", { class:"pz-btn" + (v==="ok" ? " on-ok" : ""), type:"button", "data-i":String(i), "data-v":"ok", "aria-pressed":v==="ok" ? "true" : "false", "aria-label":`Paziente ${i+1}: risposta giusta`, text:"✔" }),
    pzEl("button", { class:"pz-btn" + (v==="ko" ? " on-ko" : ""), type:"button", "data-i":String(i), "data-v":"ko", "aria-pressed":v==="ko" ? "true" : "false", "aria-label":`Paziente ${i+1}: risposta sbagliata`, text:"✘" }),
    pzEl("span", { class:"pz-tally", text:pazTally(sum) })
  ]);
  const inp = row.querySelector(".pz-val");
  if(inp){
    const commit = ()=>{
      if(inp.value.trim() === (pazState.cur.q[pazQi].x[i] || "")) return;
      pazSyncExpected(pazState.cur);
      PdmPazienti.enterValue(pazState.cur, pazQi, i, inp.value, pazState.cur.q[pazQi].e);
      pazSave();
      pazRefreshLive();
    };
    inp.onchange = commit;
    inp.onkeydown = ev=>{
      if(ev.key !== "Enter") return;
      ev.preventDefault();
      commit();
      // Invio = passa al paziente successivo (dopo l'ultimo, chiude la tastiera)
      const next = document.querySelector(`#pazientiPanel .pz-val[data-i="${i+1}"]`);
      if(next){ next.focus(); next.select(); } else inp.blur();
    };
  }
  row.querySelectorAll(".pz-btn").forEach(b=>{
    b.onclick = ()=>{
      PdmPazienti.toggleVerdict(pazState.cur, pazQi, i, b.getAttribute("data-v"));
      pazSave();
      pazRefreshLive();
    };
  });
  return row;
}

// Aggiorna esiti, percentuali e pulsanti SENZA ricostruire il pannello: così il campo in cui si sta scrivendo e il tocco in corso non si perdono.
function pazFillGroupLine(el, sum){
  el.textContent = "";
  el.appendChild(pzEl("b", { text:"Gruppo: " }));
  el.appendChild(document.createTextNode(sum.pct == null ? "ancora nessuna risposta." : `${sum.pct}% (${sum.ok} giuste su ${sum.ok + sum.ko} risposte, ${pazQuesiti(sum.questions)}).`));
}
function pazRefreshLive(){
  const host = document.getElementById("pazientiPanel");
  const cur = pazState && pazState.cur;
  if(!host || !cur) return;
  const q = cur.q[pazQi], sum = PdmPazienti.summary(cur);
  host.querySelectorAll(".pz-row").forEach((row, i)=>{
    const v = q.v[i];
    const ok = row.querySelector('.pz-btn[data-v="ok"]'), ko = row.querySelector('.pz-btn[data-v="ko"]');
    ok.classList.toggle("on-ok", v === "ok"); ok.setAttribute("aria-pressed", v === "ok" ? "true" : "false");
    ko.classList.toggle("on-ko", v === "ko"); ko.setAttribute("aria-pressed", v === "ko" ? "true" : "false");
    row.querySelector(".pz-tally").textContent = pazTally(sum.pts[i]);
    const inp = row.querySelector(".pz-val");   // un numero arrivato dal telefono compare subito (tranne nel campo in cui si sta scrivendo)
    if(inp && document.activeElement !== inp && inp.value !== q.x[i]) inp.value = q.x[i];
  });
  const cnt = document.getElementById("pazPhoneCount");
  if(cnt) cnt.textContent = `Risposte arrivate a questo quesito: ${PdmPazienti.answeredCount(cur, pazQi)} su ${cur.n}.`;
  const line = document.getElementById("pazGroupLine"); if(line) pazFillGroupLine(line, sum);
  const toProg = document.getElementById("pazToProg"); if(toProg) toProg.disabled = sum.pct == null;
  const lastQ = cur.q[cur.q.length - 1];
  const nw = document.getElementById("pazNew");
  if(nw) nw.disabled = !lastQ.v.some(Boolean) && !lastQ.x.some(Boolean) && pazQi === cur.q.length - 1;
}

function pazLogLine(e){
  const d = new Date(e.t);
  const when = isNaN(d) ? "" : d.toLocaleDateString("it-IT", { day:"numeric", month:"short" }) + " · ";
  const pts = e.pts.map((p,i)=>`${i+1}: ${p.ok+p.ko ? Math.round(100*p.ok/(p.ok+p.ko)) + "%" : "–"}`).join(" · ");
  return `${when}${e.exName || e.ex} liv. ${e.level} · gruppo ${e.pct == null ? "–" : e.pct + "%"} (${pazQuesiti(e.q)}) — ${pts}`;
}

function renderPazientiPanel(force){
  const host = document.getElementById("pazientiPanel");
  if(!host) return;
  if(state.exercise === "fascicolo"){ host.style.display = "none"; host.textContent = ""; return; }
  // mentre si digita in un campo del pannello non lo si ridisegna (un ridisegno farebbe perdere ciò che è scritto)
  if(!force && host.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
  pazEnsure();
  host.style.display = "block";
  host.textContent = "";
  host.appendChild(pzEl("h3", { text:"Risposte dei pazienti" }));
  host.appendChild(pzEl("div", { class:"level-note", style:"margin-top:0;", text:"Solo numeri, nessun nome. Le sedute restano salvate (in questo browser e su Firebase) finché non premi «Fine percorso»." }));
  host.appendChild(pzEl("div", { class:"level-note", id:"pazOnlineLine", style:"margin-top:4px;", text:typeof pazOnlineStatusText === "function" ? pazOnlineStatusText() : "" }));
  if(!pazGroup){
    host.appendChild(pzEl("div", { class:"level-note", style:"margin-top:8px;", text:"Inserisci il nome (o il numero) del gruppo qui sopra: le risposte si registrano per gruppo." }));
    return;
  }

  const st = pazState, cur = st.cur;
  const exName = (EXERCISES.find(e=>e.id === state.exercise) || {}).name || state.exercise;

  // numero di pazienti
  const sel = pzEl("select", { id:"pazN", "aria-label":"Numero di pazienti" });
  for(let n = PdmPazienti.MIN_N; n <= PdmPazienti.MAX_N; n++) sel.appendChild(pzEl("option", { value:String(n), selected:n === st.n, text:String(n) }));
  sel.onchange = ()=>{ PdmPazienti.setPatients(pazState, Number(sel.value)); pazSave(); renderPazientiPanel(true); };
  host.appendChild(pzEl("div", { class:"prog-row" }, [ "Pazienti nel gruppo:", sel ]));

  if(!cur){
    host.appendChild(pzEl("button", { class:"action", id:"pazStart", type:"button", style:"margin-top:10px;", text:`Inizia la seduta: ${exName}, livello ${state.level}`, onclick:()=>{
      pazState.cur = PdmPazienti.newSession(pazState.n, state.exercise, exName, state.level, Date.now());
      pazQi = 0; pazSave(); renderPazientiPanel(true);
    } }));
  } else {
    if(pazQi > cur.q.length - 1) pazQi = cur.q.length - 1;
    if(pazQi < 0) pazQi = 0;
    const q = cur.q[pazQi];
    const sameEx = pazSameScreen(cur);
    const expected = sameEx ? pazExpected() : null;
    pazSyncExpected(cur);
    if(typeof pazOnlineEnsureRunning === "function") pazOnlineEnsureRunning();

    host.appendChild(pzEl("div", { class:"level-note", style:"margin-top:8px;" }, [ pzEl("b", { text:"Seduta in corso: " }), `${cur.exName} · livello ${cur.level}` ]));
    if(!sameEx) host.appendChild(pzEl("div", { class:"level-note", style:"margin-top:4px;color:var(--warn);", text:`Ora a schermo c'è ${exName}, livello ${state.level}: le risposte vanno comunque alla seduta in corso.` }));

    const lastQ = cur.q[cur.q.length - 1];
    const lastEmpty = !lastQ.v.some(Boolean) && !lastQ.x.some(Boolean);
    host.appendChild(pzEl("div", { class:"pz-qbar" }, [
      pzEl("button", { class:"chip", id:"pazPrev", type:"button", "aria-label":"Quesito precedente", text:"◀", disabled:pazQi === 0, onclick:()=>{ pazQi--; pazOnlineGoto(); renderPazientiPanel(true); } }),
      pzEl("b", { text:`Quesito ${pazQi + 1} di ${cur.q.length}` }),
      pzEl("button", { class:"chip", id:"pazNext", type:"button", "aria-label":"Quesito successivo", text:"▶", disabled:pazQi >= cur.q.length - 1, onclick:()=>{ pazQi++; pazOnlineGoto(); renderPazientiPanel(true); } }),
      pzEl("button", { class:"chip", id:"pazNew", type:"button", text:"+ Nuovo quesito", disabled:lastEmpty && pazQi === cur.q.length - 1, onclick:()=>{ const r = PdmPazienti.addQuestion(cur); if(r >= 0){ pazQi = r; pazSave(); pazOnlineGoto(); renderPazientiPanel(true); } } })
    ]));

    const rows = pzEl("div", { class:"pz-rows" });
    for(let i = 0; i < cur.n; i++) rows.appendChild(pazRowFor(i, q, expected, cur));
    host.appendChild(rows);

    let hint;
    if(expected != null) hint = "Digita il numero detto dal paziente e premi Invio: l'app controlla da sola (puoi correggere con ✔/✘)." + (state.reveal ? ` Risposta attesa: ${expected}.` : "");
    else if(state.exercise === "griglie") hint = "Questa consegna non ha un solo numero come risposta (es. «3 e 5», «riga 2», confronti): l'esito si segna a mano con ✔/✘.";
    else hint = "Risposta a voce: segna a mano ✔ o ✘ per ciascun paziente.";
    host.appendChild(pzEl("div", { class:"prog-suggest", text:hint }));

    const sum = PdmPazienti.summary(cur);
    const groupLine = pzEl("div", { class:"prog-suggest", id:"pazGroupLine" });
    pazFillGroupLine(groupLine, sum);
    host.appendChild(groupLine);

    host.appendChild(pazPhoneSection(cur));

    const msg = pzEl("div", { class:"level-note", id:"pazMsg", style:"margin-top:6px;" });
    host.appendChild(pzEl("button", { class:"action ghost", id:"pazToProg", type:"button", style:"margin-top:10px;", disabled:sum.pct == null, text:"Riporta la % del gruppo nella progressione", onclick:()=>{
      const inp = document.getElementById("progPct");
      if(!sameEx){ msg.textContent = `La seduta è di ${cur.exName}, livello ${cur.level}: torna a quell'esercizio e livello per registrare la progressione.`; return; }
      if(!inp){ msg.textContent = "Il riquadro della progressione non c'è per questo esercizio."; return; }
      const now = PdmPazienti.summary(cur);
      if(now.pct == null) return;
      inp.value = String(now.pct);
      msg.textContent = `Scritto ${now.pct}% nel riquadro «Progressione del gruppo»: premi Registra lì per confermare.`;
    } }));
    host.appendChild(pzEl("button", { class:"action ghost", id:"pazClose", type:"button", style:"margin-top:8px;", text:"Chiudi la seduta e salva", onclick:()=>{
      const sess = cur;
      PdmPazienti.closeSession(pazState); pazQi = 0; pazPhoneOpen = false; pazSaveLocalOnly();
      if(typeof pazOnlineClose === "function") pazOnlineClose(sess).then(()=>{ pazSaveLocalOnly(); });
      renderPazientiPanel(true);
    } }));
    host.appendChild(pzEl("button", { class:"prog-undo", id:"pazDiscard", type:"button", text:"Butta via questa seduta", onclick:()=>{
      if(!confirm("Buttare via la seduta in corso? Le risposte registrate finora andranno perse.")) return;
      const sess = cur;
      pazState.cur = null; pazQi = 0; pazPhoneOpen = false; pazSaveLocalOnly();
      if(typeof pazOnlineStopListening === "function"){ pazOnlineStopListening(); if(sess.sid) pazOnlineDeleteSession(sess.sid); }
      renderPazientiPanel(true);
    } }));
    host.appendChild(msg);
  }

  if(st.log.length){
    host.appendChild(pzEl("div", { class:"level-note", style:"margin-top:10px;font-weight:600;", text:"Ultime sedute chiuse" }));
    const ul = pzEl("ul", { class:"prog-log", id:"pazLog" });
    st.log.slice(-5).reverse().forEach(e=>ul.appendChild(pzEl("li", { text:pazLogLine(e) })));
    host.appendChild(ul);
  }

  host.appendChild(pzEl("button", { class:"prog-undo", id:"pazEndPath", type:"button", style:"margin-top:12px;", text:"Fine percorso: cancella tutti i dati di questo gruppo", onclick:pazEndOfPath }));
  host.appendChild(pzEl("div", { class:"level-note", id:"pazEndMsg", style:"margin-top:6px;" }));
}

// Cambio di quesito: lo si dice subito ai telefoni (il quesito attuale sta nel documento pubblico della seduta).
function pazOnlineGoto(){
  if(typeof pazOnlineSchedule === "function") pazOnlineSchedule(true);
}

// ---- Risposte da smartphone: QR code ----
// QR code come immagine vettoriale costruita a mano (niente innerHTML): un quadratino nero per ogni modulo, margine di 4 moduli come da standard.
function pazQrSvg(text, size){
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), m = 4, NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${n + 2*m} ${n + 2*m}`);
  svg.setAttribute("width", String(size)); svg.setAttribute("height", String(size));
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "QR code per rispondere dal telefono");
  const bg = document.createElementNS(NS, "rect");
  bg.setAttribute("width", String(n + 2*m)); bg.setAttribute("height", String(n + 2*m)); bg.setAttribute("fill", "#fff");
  svg.appendChild(bg);
  let d = "";
  for(let r = 0; r < n; r++) for(let c = 0; c < n; c++) if(qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", d); path.setAttribute("fill", "#000");
  svg.appendChild(path);
  return svg;
}

// Pagina da cui si parte per costruire l'indirizzo del QR (in prova si può forzare con window.__pazBaseHref).
function pazJoinBase(){ return window.__pazBaseHref || location.href; }

function pazShowQrFullscreen(url){
  const old = document.getElementById("pazQrOverlay"); if(old) old.remove();
  const ov = pzEl("div", { id:"pazQrOverlay", role:"dialog", "aria-label":"QR code per rispondere dal telefono", onclick:()=>ov.remove() }, [
    pzEl("div", { class:"pz-qr-title", text:"Inquadra il QR code col telefono per rispondere" }),
    pazQrSvg(url, Math.floor(Math.min(window.innerWidth, window.innerHeight) * 0.7)),
    pzEl("div", { class:"pz-qr-hint", text:"Tocca per chiudere" })
  ]);
  document.body.appendChild(ov);
}

function pazPhoneSection(cur){
  const box = pzEl("div", { class:"pz-phone" });
  box.appendChild(pzEl("button", { class:"chip" + (pazPhoneOpen ? " active" : ""), id:"pazPhoneToggle", type:"button", "aria-expanded":pazPhoneOpen ? "true" : "false", text:"📱 Risposte da smartphone", onclick:async ()=>{
    pazPhoneOpen = !pazPhoneOpen;
    if(pazPhoneOpen && typeof pazOnlineOpenForPhones === "function"){
      const r = await pazOnlineOpenForPhones(cur);   // salva subito la seduta: il QR deve puntare a qualcosa che esiste
      if(!r.ok) pazPhoneError = r.error;
      else pazPhoneError = "";
      pazSaveLocalOnly();
    }
    renderPazientiPanel(true);
  } }));
  if(!pazPhoneOpen) return box;
  const body = pzEl("div", { class:"pz-phone-body" });
  const url = PdmPazienti.buildJoinUrl(pazJoinBase(), cur.sid);
  if(typeof pazOnlineReady !== "function" || !pazOnlineReady()){
    body.appendChild(pzEl("div", { class:"level-note", text:"Per le risposte dal telefono serve il collegamento a Firebase (cronologia condivisa attiva): ora non c'è." }));
  } else if(pazPhoneError){
    body.appendChild(pzEl("div", { class:"level-note", style:"color:var(--warn);", text:`Non riesco a preparare la seduta online (${pazPhoneError}). Controlla le regole di Firestore (docs/pazienti.md).` }));
  } else if(!url){
    body.appendChild(pzEl("div", { class:"level-note", text:"Questa pagina è aperta da un file del computer: il telefono non può raggiungerla. Apri l'app dall'indirizzo pubblicato (sito) e riprova." }));
  } else {
    body.appendChild(pzEl("div", { class:"pz-qr" }, [ pazQrSvg(url, 168) ]));
    body.appendChild(pzEl("button", { class:"chip", id:"pazQrBig", type:"button", text:"Mostra il QR a tutto schermo", onclick:()=>pazShowQrFullscreen(url) }));
    body.appendChild(pzEl("div", { class:"level-note pz-link", id:"pazPhoneUrl", text:url }));
    body.appendChild(pzEl("div", { class:"level-note", id:"pazPhoneCount", text:`Risposte arrivate a questo quesito: ${PdmPazienti.answeredCount(cur, pazQi)} su ${cur.n}.` }));
    body.appendChild(pzEl("div", { class:"level-note", text:"Ogni paziente sceglie il proprio numero sul telefono e digita la risposta. Le risposte compaiono qui da sole; con ✔/✘ puoi correggerle. Chi non ha il telefono usa un tablet con la stessa pagina." }));
  }
  box.appendChild(body);
  return box;
}
let pazPhoneError = "";

// ---- Fine percorso: cancella tutto del gruppo, qui e online ----
async function pazEndOfPath(){
  const say = t=>{ const m = document.getElementById("pazEndMsg"); if(m) m.textContent = t; };
  if(!pazGroup) return;
  if(!confirm(`Fine percorso del gruppo «${pazGroup}»: verranno CANCELLATE tutte le sedute e le risposte dei pazienti di questo gruppo, in questo browser e su Firebase. Non si può annullare. Continuare?`)) return;
  const word = prompt("Per confermare scrivi CANCELLA (in maiuscolo):");
  if(word !== "CANCELLA"){ say("Non cancellato: la parola non coincideva."); return; }
  const sids = [];
  if(pazState.cur && pazState.cur.sid) sids.push(pazState.cur.sid);
  (pazState.log || []).forEach(e=>{ if(e.sid) sids.push(e.sid); });
  let online = { online:0, errori:0 };
  if(typeof pazOnlineDeleteGroup === "function"){ pazOnlineStopListening(); online = await pazOnlineDeleteGroup(pazGroup, sids); }
  try{ localStorage.removeItem(PdmPazienti.key(pazGroup)); }catch(e){}
  pazState = PdmPazienti.blank(); pazQi = 0; pazPhoneOpen = false;
  renderPazientiPanel(true);
  say(`Fatto: dati di «${pazGroup}» cancellati da questo browser` + (online.online ? ` e ${online.online} sedute da Firebase.` : ".") + (online.errori ? ` Attenzione: ${online.errori} cancellazioni online non riuscite, controlla le regole o riprova.` : ""));
}
