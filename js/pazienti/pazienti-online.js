// Risposte dei pazienti — salvataggio online (Firestore) e risposte dal telefono.
// Ogni seduta si salva su Firebase mentre si lavora e ci resta fino a quando l'operatore preme «Fine percorso» (cancella tutto del gruppo).
// Le risposte dai telefoni arrivano dalla pagina risposta.html (QR code) e finiscono nella stessa seduta dell'operatore.
//
// Tre posti su Firestore (regole in firestore.rules, spiegazione in docs/pazienti.md):
//   pazientiSedute/{sid}            PUBBLICO per chi ha il link (id lungo e casuale, non elencabile): n, quesito attuale, chiusa.
//   pazientiSedute/{sid}/risposte/{quesito_paziente}   scrive chi ha il link finché la seduta è aperta; legge solo il proprietario.
//   pazientiDati/{sid}              PRIVATO (solo il proprietario): la seduta intera con tutti gli esiti.
// «Proprietario» = l'accesso anonimo di questo browser (uid). Senza account dei terapisti i dati si rileggono solo da qui.
// Script classico: usa firestoreDb, sharedHistoryReady, firebaseConfig, remoteWriteOk/remoteWriteFailed e le variabili di pazienti-ui.js.

const PAZ_SEDUTE = "pazientiSedute";
const PAZ_DATI = "pazientiDati";
const PAZ_PUSH_DELAY = 700;        // attesa prima di salvare dopo una modifica (si raggruppano i tocchi ravvicinati)
const PAZ_BATCH_MAX = 400;         // cancellazioni per gruppo (Firestore ne accetta 500)

let pazOnlineSid = null;           // seduta di cui si stanno ascoltando le risposte
let pazOnlineUnsub = null;
let pazOnlineTimer = null;
let pazOnlineLast = "";            // ultima versione salvata, per non riscrivere ciò che non è cambiato
let pazOnlineStatus = { ok:null, msg:"" };   // ok: true/false/null (non tentato)

function pazOnlineReady(){
  return !!(typeof firebaseConfig !== "undefined" && firebaseConfig.apiKey && typeof sharedHistoryReady !== "undefined" && sharedHistoryReady && firestoreDb && !lastSharedHistoryError);
}
function pazOnlineUid(){
  try{ const u = firebase.auth().currentUser; return u ? u.uid : null; }catch(e){ return null; }
}
function pazOnlineSetStatus(ok, msg){
  pazOnlineStatus = { ok:ok, msg:msg || "" };
  const el = document.getElementById("pazOnlineLine");
  if(el) el.textContent = pazOnlineStatusText();
}
function pazOnlineStatusText(){
  if(!pazOnlineReady()) return "Salvataggio online non attivo: i dati restano solo su questo browser.";
  if(pazOnlineStatus.ok === false) return `Salvataggio online NON riuscito (${pazOnlineStatus.msg}): i dati restano su questo browser. Controlla le regole di Firestore (docs/pazienti.md).`;
  if(pazOnlineStatus.ok === true) return "Salvato online (Firebase).";
  return "Salvataggio online attivo.";
}

// Assegna alla seduta un identificativo online (quello automatico di Firestore: 20 caratteri casuali, impossibili da indovinare).
function pazOnlineEnsureSid(sess){
  if(PdmPazienti.validSid(sess.sid)) return sess.sid;
  const id = firestoreDb.collection(PAZ_SEDUTE).doc().id;
  sess.sid = PdmPazienti.validSid(id);
  return sess.sid;
}

// Salva ora la seduta (e il suo stato «aperta/chiusa»). `closed` = true alla chiusura: i telefoni smettono di poter rispondere.
async function pazOnlinePushNow(sess, closed){
  if(!sess || !pazGroup || !pazOnlineReady()) return false;
  const uid = pazOnlineUid();
  if(!uid) return false;
  const sid = pazOnlineEnsureSid(sess);
  if(!sid) return false;
  const q = closed ? 0 : Math.max(0, Math.min(pazQi, sess.q.length - 1));
  const version = JSON.stringify(sess) + "|" + q + "|" + (closed ? 1 : 0);
  if(version === pazOnlineLast) return true;
  const now = Date.now();
  try{
    const batch = firestoreDb.batch();
    batch.set(firestoreDb.collection(PAZ_SEDUTE).doc(sid), { owner:uid, gk:pazGroup, n:sess.n, q:q, closed:!!closed, createdAt:sess.t, updatedAt:now }, { merge:true });
    batch.set(firestoreDb.collection(PAZ_DATI).doc(sid), { owner:uid, gk:pazGroup, data:JSON.stringify(sess), updatedAt:now }, { merge:true });
    await batch.commit();
    pazOnlineLast = version;
    remoteWriteOk("pazienti");
    pazOnlineSetStatus(true);
    pazSaveLocalOnly(); // il sid appena assegnato va ricordato anche in locale
    return true;
  }catch(e){
    remoteWriteFailed("pazienti", e);
    pazOnlineSetStatus(false, remoteErrorCode(e));
    return false;
  }
}

// Salva fra poco (le modifiche ravvicinate si raggruppano); `immediate` = subito (cambio di quesito, che i telefoni devono vedere).
function pazOnlineSchedule(immediate){
  if(!pazOnlineReady() || !pazState || !pazState.cur) return;
  clearTimeout(pazOnlineTimer);
  pazOnlineTimer = setTimeout(()=>{ if(pazState && pazState.cur) pazOnlinePushNow(pazState.cur, false); }, immediate ? 0 : PAZ_PUSH_DELAY);
}

// Ascolta le risposte che arrivano dai telefoni per la seduta in corso.
function pazOnlineListen(sess){
  if(!pazOnlineReady() || !sess || !PdmPazienti.validSid(sess.sid)) return;
  if(pazOnlineSid === sess.sid && pazOnlineUnsub) return;
  pazOnlineStopListening();
  pazOnlineSid = sess.sid;
  try{
    pazOnlineUnsub = firestoreDb.collection(PAZ_SEDUTE).doc(sess.sid).collection("risposte").onSnapshot(
      snap=>pazOnlineApplySnapshot(sess.sid, snap),
      err=>{ remoteWriteFailed("pazienti", err); pazOnlineSetStatus(false, remoteErrorCode(err)); }
    );
  }catch(e){ remoteWriteFailed("pazienti", e); }
}
function pazOnlineStopListening(){
  if(pazOnlineUnsub){ try{ pazOnlineUnsub(); }catch(e){} }
  pazOnlineUnsub = null; pazOnlineSid = null;
}
function pazOnlineApplySnapshot(sid, snap){
  const cur = pazState && pazState.cur;
  if(!cur || cur.sid !== sid) return;
  let changed = false;
  snap.forEach(doc=>{
    const d = doc.data() || {};
    if(d.q === pazQi) pazSyncExpected(cur);   // la consegna a schermo può essere cambiata: la risposta giusta va aggiornata prima di giudicare
    if(PdmPazienti.applyAnswer(cur, d.q, d.p, d.x)) changed = true;
  });
  if(changed){ pazSave(); pazRefreshLive(); }
}

// Da chiamare a ogni ridisegno del pannello: se la connessione è arrivata dopo l'inizio della seduta, la si salva e si ascoltano i telefoni.
function pazOnlineEnsureRunning(){
  const cur = pazState && pazState.cur;
  if(!cur || !pazOnlineReady()) return;
  if(!PdmPazienti.validSid(cur.sid)) pazOnlineSchedule(true);
  else pazOnlineListen(cur);
}

// Prepara la seduta per i telefoni: la salva subito (così il QR punta a una seduta che esiste) e comincia ad ascoltare.
async function pazOnlineOpenForPhones(sess){
  if(!pazOnlineReady()) return { ok:false, error:"Firebase non è collegato." };
  const ok = await pazOnlinePushNow(sess, false);
  if(!ok) return { ok:false, error:pazOnlineStatus.msg || "salvataggio online non riuscito" };
  pazOnlineListen(sess);
  return { ok:true, sid:sess.sid };
}

// Chiude la seduta online (i telefoni non possono più rispondere) con lo stato finale.
async function pazOnlineClose(sess){
  pazOnlineStopListening();
  clearTimeout(pazOnlineTimer);
  if(!sess || !PdmPazienti.validSid(sess.sid)) return false;
  pazOnlineLast = "";
  return pazOnlinePushNow(sess, true);
}

// Cancella una seduta online: prima le risposte (a gruppi), poi i dati e il documento della seduta.
async function pazOnlineDeleteSession(sid){
  if(!PdmPazienti.validSid(sid) || !pazOnlineReady()) return false;
  const sed = firestoreDb.collection(PAZ_SEDUTE).doc(sid);
  try{
    const ans = await sed.collection("risposte").get();
    const refs = [];
    ans.forEach(d=>refs.push(d.ref));
    for(let i = 0; i < refs.length; i += PAZ_BATCH_MAX){
      const b = firestoreDb.batch();
      refs.slice(i, i + PAZ_BATCH_MAX).forEach(r=>b.delete(r));
      await b.commit();
    }
    const last = firestoreDb.batch();
    last.delete(firestoreDb.collection(PAZ_DATI).doc(sid));
    last.delete(sed);
    await last.commit();
    return true;
  }catch(e){
    return false; // seduta già cancellata o non nostra: non c'è altro da fare
  }
}

// Fine percorso: cancella online tutte le sedute del gruppo (quelle trovate per proprietario e gruppo, più quelle ricordate in locale).
// Restituisce { online: quante cancellate, errori: quante non è riuscito a cancellare }.
async function pazOnlineDeleteGroup(group, localSids){
  const out = { online:0, errori:0 };
  if(!pazOnlineReady()) return out;
  const uid = pazOnlineUid();
  const sids = new Set((localSids || []).filter(s=>PdmPazienti.validSid(s)));
  const found = new Set();   // sedute trovate online: se una di queste non si riesce a cancellare è un errore vero
  if(uid){
    try{
      const snap = await firestoreDb.collection(PAZ_SEDUTE).where("owner", "==", uid).where("gk", "==", group).get();
      snap.forEach(d=>{ if(PdmPazienti.validSid(d.id)){ sids.add(d.id); found.add(d.id); } });
    }catch(e){ out.errori++; }
  }
  for(const sid of sids){
    if(await pazOnlineDeleteSession(sid)) out.online++;
    else if(found.has(sid)) out.errori++;
  }
  pazOnlineLast = "";
  return out;
}
