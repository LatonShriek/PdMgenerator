// Pagina del telefono (risposta.html): il paziente sceglie il proprio numero e tocca la risposta (cifra 1–4).
// Si collega alla seduta con l'identificativo nell'indirizzo (#s=<sid>) tramite accesso anonimo di Firebase.
// Legge solo il documento pubblico della seduta (quesito attuale, chiusa sì/no) e scrive solo la propria risposta
// in pazientiSedute/<sid>/risposte/<quesito>_<paziente>. Non legge mai le risposte degli altri né i dati della seduta.
(function(){
  const COLORS = PdmPazienti.COLORS;
  const app = document.getElementById("app");
  const NS = "pdm_risposta_paziente::";
  let sid = null, db = null, sess = null, patient = null, lastSent = null, unsub = null;

  function el(tag, props, kids){
    const e = document.createElement(tag);
    Object.keys(props || {}).forEach(k=>{
      const v = props[k]; if(v == null || v === false) return;
      if(k === "text") e.textContent = v; else if(k === "class") e.className = v;
      else if(k.slice(0,2) === "on") e[k] = v; else e.setAttribute(k, v);
    });
    (kids || []).forEach(c=>{ if(c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function show(nodes){ app.textContent = ""; nodes.forEach(n=>app.appendChild(n)); }
  function say(title, text, cls){ show([ el("h1", { text:title }), el("p", { class:cls || "", text:text }) ]); }

  function parseSid(){
    const m = /[#&]s=([A-Za-z0-9]+)/.exec(location.hash || "");
    return m && PdmPazienti.validSid(m[1]) ? m[1] : null;
  }
  function memo(){ try{ return localStorage.getItem(NS + sid); }catch(e){ return null; } }
  function remember(p){ try{ if(p == null) localStorage.removeItem(NS + sid); else localStorage.setItem(NS + sid, String(p)); }catch(e){} }

  function render(){
    if(!sess) return;
    if(sess.closed){ say("Seduta terminata", "Grazie! Puoi chiudere questa pagina."); return; }
    if(patient == null){
      const buttons = [];
      for(let i = 0; i < sess.n; i++){
        buttons.push(el("button", { type:"button", style:"background:" + COLORS[i], "aria-label":"Sono il paziente " + (i+1), text:String(i+1), onclick:()=>{ patient = i; remember(i); lastSent = null; render(); } }));
      }
      show([ el("h1", { text:"Qual è il tuo numero?" }), el("p", { text:"Scegli il numero che ti ha dato l'operatore." }), el("div", { class:"pick" }, buttons) ]);
      return;
    }
    const pad = [];
    for(let d = 1; d <= 4; d++){
      pad.push(el("button", { type:"button", class:(lastSent && lastSent.q === sess.q && lastSent.x === String(d)) ? "sel" : "", "aria-label":"Rispondo " + d, text:String(d), onclick:()=>send(d) }));
    }
    const sent = lastSent && lastSent.q === sess.q;
    show([
      el("div", { class:"who" }, [ el("span", { class:"dot", style:"background:" + COLORS[patient], text:String(patient + 1) }), el("span", { text:"Paziente " + (patient + 1) }) ]),
      el("div", { class:"q", text:"Quesito " + (sess.q + 1) }),
      el("p", { text: sent ? "Risposta inviata: " + lastSent.x + ". Puoi cambiarla toccando un altro numero." : "Tocca la tua risposta." }),
      el("div", { class:"pad" }, pad),
      el("button", { class:"link", type:"button", text:"Non sono il paziente " + (patient + 1), onclick:()=>{ patient = null; remember(null); lastSent = null; render(); } })
    ]);
  }

  async function send(d){
    const q = sess.q, x = String(d);
    lastSent = { q:q, x:x }; render();
    try{
      await db.collection("pazientiSedute").doc(sid).collection("risposte").doc(PdmPazienti.answerDocId(q, patient)).set({ q:q, p:patient, x:x, t:Date.now() });
    }catch(e){
      lastSent = null;
      show([ el("h1", { text:"Risposta non inviata" }), el("p", { class:"err", text:"Non sono riuscito a inviare. Riprova fra un attimo." }), el("button", { class:"link", type:"button", text:"Riprova", onclick:render }) ]);
    }
  }

  async function start(){
    sid = parseSid();
    if(!sid){ say("Indirizzo non valido", "Inquadra di nuovo il QR code mostrato dall'operatore.", "err"); return; }
    if(!firebaseConfig.apiKey){ say("Non disponibile", "Il collegamento online non è attivo.", "err"); return; }
    try{
      firebase.initializeApp(firebaseConfig);
      await firebase.auth().signInAnonymously();
      db = firebase.firestore();
    }catch(e){ say("Non riesco a collegarmi", "Controlla la connessione e ricarica la pagina.", "err"); return; }
    const saved = memo();
    if(saved != null && /^\d+$/.test(saved)) patient = Number(saved);
    unsub = db.collection("pazientiSedute").doc(sid).onSnapshot(snap=>{
      if(!snap.exists){ say("Seduta non trovata", "Chiedi all'operatore di mostrare di nuovo il QR code.", "err"); return; }
      const d = snap.data() || {};
      sess = { n:Number(d.n) || 0, q:Number(d.q) || 0, closed:!!d.closed };
      if(patient != null && patient >= sess.n){ patient = null; remember(null); }
      render();
    }, ()=>{ say("Non riesco a leggere la seduta", "Chiedi all'operatore di controllare il collegamento.", "err"); });
  }
  start();
})();
