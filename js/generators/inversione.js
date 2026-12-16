// Generatore — Inversione e riordino (comprende le funzioni di supporto shuffleInPlace, markChars, withMarks, non-parole).
// Spostato da index.html al passo 4 del refactoring, SENZA cambiare il codice.
// Script classico: si carica da index.html prima dello script principale e usa le stesse
// variabili globali (state, rnd, pick, ...), come quando stava dentro index.html.
// Provato con tests/golden-browser.js (materiale prima e dopo identico).

// ---------- INVERSIONE E RIORDINO ----------
// Contrassegni (scala anticipata di nuovo il 16 dic 2026, richiesta di Rodrigo). Colori: rosso, verde dal 3, blu dal 7, viola dal 13; 1 carattere colorato
// fino al 4, 1 o 2 dal 5, fino a 3 dal 12. Caratteri GRANDI e PICCOLI dal 5, maiuscole e minuscole miste (lettere) dal 6, SOTTOLINEATI dal 7: partono già
// frequenti (25-30% delle stringhe). Per non accumulare troppo presto, in una stessa stringa le caratteristiche (colore compreso) sono al massimo
// 1 ai livelli 1-4, 2 ai 5-10, 3 agli 11-18, tutte dal 19. Le consegne (cosa chiedere a voce) le sceglie il terapista: qui cambia solo il materiale.
const INV_MARK_HEX = { red:"#D64545", green:"#3E9B4F", blue:"#2F6FD0", violet:"#8E44AD" };
function invMarkPalette(level){ return level>=13 ? ["red","green","blue","violet"] : level>=7 ? ["red","green","blue"] : level>=3 ? ["red","green"] : ["red"]; }
// Rampa di frequenza: 0 prima di `from`, poi da `start` a `mid` (al livello `midAt`), poi fino al 100% (al livello `full`).
function invRamp(level, from, start, midAt, mid, full){
  if(level<from) return 0;
  if(level<=midAt) return start + (mid-start)*(level-from)/(midAt-from);
  return Math.min(1, mid + (1-mid)*(level-midAt)/(full-midAt));
}
function markChars(text, level){
  const positions = [...text].map((_,i)=>i);
  const pal = invMarkPalette(level);
  let n = (level>=5 && Math.random() < Math.min(1,(level-4)/12)) ? 2 : 1;
  if(level>=12 && text.length>=4 && Math.random() < Math.min(1,(level-11)/12)) n = 3;
  n = Math.min(n, text.length);
  const chosen=[];
  while(chosen.length<n){ const i=pick(positions); if(!chosen.includes(i)) chosen.push(i); }
  chosen.sort((a,b)=>a-b);
  let names;
  if(n===1 || pal.length===1) names = chosen.map(()=>pick(pal));
  else if(Math.random()<0.5){ const c = pick(pal); names = chosen.map(()=>c); }                       // colori uguali
  else { const sh = shuffle([...pal]); names = chosen.map((_,k)=>sh[k % sh.length]); }                  // colori diversi
  return chosen.map((idx,k)=>({index:idx, color:INV_MARK_HEX[names[k]]}));
}
// Quota di stringhe con caratteri GRANDI e PICCOLI insieme: dal 5 (30%), 80% al 16, 100% al 26.
function invSizeProb(level){ return invRamp(level, 5, 0.3, 16, 0.8, 26); }
function sizeChars(text, level){
  const n = [...text].length;
  if(n<2 || Math.random() >= invSizeProb(level)) return null;
  for(let tries=0; tries<50; tries++){
    const s = Array.from({length:n}, ()=> Math.random()<0.5 ? "big" : "small");
    if(s.includes("big") && s.includes("small")) return s;
  }
  return null;
}
// Caratteri SOTTOLINEATI (dal 7: 25%, 60% al 18, 100% al 28): 1 o 2 caratteri, mai tutti.
function invUnderlineProb(level){ return invRamp(level, 7, 0.25, 18, 0.6, 28); }
function underlineChars(text, level){
  const n = [...text].length;
  if(n<3 || Math.random() >= invUnderlineProb(level)) return null;
  const k = Math.min(n-1, Math.random()<0.5 ? 1 : 2);
  return shuffle([...Array(n).keys()]).slice(0,k).sort((a,b)=>a-b);
}
function invMaxFeatures(level){ return level<=4 ? 1 : level<=10 ? 2 : level<=18 ? 3 : 4; }
// Maiuscole e minuscole nella stessa stringa (almeno una e una).
function mixCase(text){
  for(let tries=0; tries<50; tries++){
    const t = randCase(text);
    const letters = t.replace(/[^A-Za-z]/g, "");
    if(/[a-z]/.test(letters) && /[A-Z]/.test(letters)) return t;
  }
  return text;
}
// kind: "letters" | "digits" | "alnum". Il colore c'è sempre; fra le altre caratteristiche estratte se ne tengono al massimo quante ne consente il livello.
function withMarks(text, level, kind){
  const plain = text.toUpperCase();
  const found = {
    size: sizeChars(plain, level),
    mixed: kind!=="digits" && plain.replace(/[^A-Z]/g, "").length>=2 && Math.random() < invMixedCaseProb(level),
    under: underlineChars(plain, level)
  };
  const keep = shuffle(Object.keys(found).filter(k=>found[k])).slice(0, invMaxFeatures(level)-1);
  return {text: keep.includes("mixed") ? mixCase(plain) : plain, marks: markChars(plain, level),
          sizes: keep.includes("size") ? found.size : null, under: keep.includes("under") ? found.under : null};
}

// Non-parole pronunciabili: sillabe aperte italiane (consonante+vocale, oppure gruppo
// consonantico+vocale come BR, TR, SP, GN), mai due vocali di fila e mai finali in consonante.
// Prima si concatenavano onset+vocale e si tagliava alla lunghezza voluta, con esiti a volte
// impronunciabili e non-parole che coincidevano per caso con parole vere (PANE, LUNA...): ora la
// struttura è esatta per ogni lunghezza e le parole vere sono escluse con INV_REAL_BLOCK.
const IT_ONSETS_SIMPLE = ["B","C","D","F","G","L","M","N","P","R","S","T","V","Z"];
const IT_ONSETS_CLUSTER = ["BR","CR","DR","FR","GR","PR","TR","VR","BL","CL","FL","GL","PL","ST","SP","SC","GN"];
const IT_VOWELS = ["A","E","I","O","U"];
function _cv(){ return pick(IT_ONSETS_SIMPLE) + pick(IT_VOWELS); }
function _ccv(){ return pick(IT_ONSETS_CLUSTER) + pick(IT_VOWELS); }
function pronounceableNonword(len){
  const patterns = {
    3: [()=>_ccv(), ()=>_ccv(), ()=>pick(IT_VOWELS)+_cv(), ()=>_cv()+pick(["L","M","N","R","S","T"])],
    4: [()=>_cv()+_cv(), ()=>_cv()+_cv(), ()=>pick(IT_VOWELS)+_ccv()],
    5: [()=>_cv()+_ccv(), ()=>_ccv()+_cv(), ()=>pick(IT_VOWELS)+_cv()+_cv()]
  };
  const list = patterns[len];
  if(!list){ let t = ""; while(t.length < len) t += _cv(); return t.slice(0, len); }
  return pick(list)();
}
function nonwordFor(len, level){
  // livelli bassi (non-parole "iniziali"): sempre pronunciabile.
  // livelli alti: introduce gradualmente combinazioni meno pronunciabili (in linea col
  // gradiente generale "riduzione del supporto fonologico"), ma mai al livello 1.
  // In ogni caso: mai una lettera ripetuta nella stessa stringa e mai una parola vera.
  const isReal = w => INV_REAL_BLOCK.has(w.toUpperCase());
  const pronounceProb = invPronounceProb(level);
  if(Math.random()<pronounceProb){
    for(let tries=0; tries<80; tries++){
      const w = pronounceableNonword(len);
      if(!hasDuplicateChars(w) && !isReal(w)) return w;
    }
  }
  for(let tries=0; tries<40; tries++){
    const w = randLetters(len);
    if(!isReal(w)) return w;
  }
  return randLetters(len);
}

// Numero totale di elementi nell'intera sessione (somma di tutti i blocchi/consegne), non
// più un numero fisso di elementi per blocco: 20 nei livelli 1-8, 30 dal livello 9 in poi,
// distribuiti in modo il più possibile uniforme tra le consegne effettivamente presenti in
// quella sessione (auto o override che sia).
// Totale elementi di sessione: 20 fino al livello 14, 30 dal 15.
function inversioneSessionTotal(level){
  return level>=15 ? 30 : 20;
}
// Lunghezze dei blocchi (32 livelli, finestra scorrevole per non moltiplicare i blocchi):
// 1-3: solo 3 caratteri; 4-14: 3-4; 15-22: 3-5; 23-28: 4-5; 29-32: 4-6.
function inversioneLens(level){
  if(level<=3) return [3];
  if(level<=14) return [3,4];
  if(level<=22) return [3,4,5];
  if(level<=28) return [4,5];
  return [4,5,6];
}
const INV_ALNUM_FROM = 11, INV_LEXICAL_UNTIL = 8;
// Quota di non-parole PRONUNCIABILI (il resto sono sequenze di lettere casuali): 100% fino al livello 9,
// poi scende in modo lineare fino al 20% del livello 32.
function invPronounceProb(level){ return level<=9 ? 1 : Math.max(0.2, 1 - 0.8*(level-9)/23); }
// Quota di stringhe a maiuscole/minuscole MISTE: dal 6 (30%), 80% al 17, 100% al 26.
function invMixedCaseProb(level){ return invRamp(level, 6, 0.3, 17, 0.8, 26); }
// Numero medio di blocchi in modalità automatica a un dato livello, usato solo per mostrare
// un valore di default sensato nello slider "Numero di stimoli per blocco" (il conteggio
// reale per blocco viene poi ricalcolato in genInversione in base alle consegne presenti).
function inversioneAutoBlockCount(level){
  const lens = inversioneLens(level);
  let n = lens.length*2; // lettere + numeri
  if(level>=INV_ALNUM_FROM) n += lens.filter(l=>l>=4).length;
  return n || 1;
}
function defaultItemsPerInversione(level){
  return Math.round(inversioneSessionTotal(level) / inversioneAutoBlockCount(level));
}

// Scelta manuale (spunte nella barra laterale) di TIPO di elementi e NUMERO di elementi per stringa. Si salvano come testo breve:
// state.inversioneTipi = null (automatico) oppure lettere L / N / A (lettere, numeri, alfanumerico misto), es. "LN";
// state.inversioneLunghezze = null (automatico) oppure cifre 3-6, es. "345". La complessità (maiuscole, colori, ...) resta legata al livello.
const INV_MANUAL_LENS = [3,4,5,6];
function inversioneEffectiveTypes(level){
  if(state.inversioneTipi){
    const t = ["L","N","A"].filter(c=>state.inversioneTipi.includes(c));
    if(t.length) return t;
  }
  const ov = state.materialOverride.inversione;
  if(ov==="letters") return ["L"];
  if(ov==="digits") return ["N"];
  if(ov==="mixed") return ["A"];
  return level>=INV_ALNUM_FROM || state.inversioneForceAlnum ? ["L","N","A"] : ["L","N"];
}
function inversioneEffectiveLens(level){
  if(state.inversioneLunghezze){
    const l = INV_MANUAL_LENS.filter(n=>state.inversioneLunghezze.includes(String(n)));
    if(l.length) return l;
  }
  return inversioneLens(level);
}

// PROGRESSIONE del numero di stimoli per TIPO di codice (proposta di dicembre 2026, da validare sul campo). Totale per tipo, diviso fra le
// lunghezze presenti; il totale di sessione resta 20 (fino al livello 14) o 30 (dal 15), come prima. Il peso dell'alfanumerico (il più difficile)
// è il più basso; ai livelli 29-32 i numeri scendono un po' perché le stringhe arrivano a 6 caratteri. Se si spuntano solo alcuni tipi, i
// loro numeri vengono riportati in proporzione al totale di sessione (cioè «solo lettere» fa comunque 20 o 30 stimoli).
//   livelli   lettere  numeri  alfanum.   (alfanumerico presente dal 11, o con la spunta)
//   1-3          8        8       6
//   4-10        10       10      10
//   11-14        8        8       4
//   15-22       12       12       6
//   23-28       10       10      10
//   29-32       12        9       9
const INV_TYPE_TOTALS = [
  {upTo:3,  letters:8,  digits:8,  alnum:6},
  {upTo:10, letters:10, digits:10, alnum:10},
  {upTo:14, letters:8,  digits:8,  alnum:4},
  {upTo:22, letters:12, digits:12, alnum:6},
  {upTo:28, letters:10, digits:10, alnum:10},
  {upTo:99, letters:12, digits:9,  alnum:9},
];
function inversioneAutoTypeTotals(level, kinds){
  const row = INV_TYPE_TOTALS.find(r=>level<=r.upTo);
  const target = inversioneSessionTotal(level);
  const out = {};
  const sum = kinds.reduce((a,k)=>a+row[k],0) || 1;
  let given = 0;
  kinds.forEach(k=>{ out[k] = Math.max(1, Math.round(row[k]*target/sum)); given += out[k]; });
  // resto di arrotondamento sul tipo con più stimoli
  if(kinds.length && given!==target){ const big = kinds.slice().sort((a,b)=>out[b]-out[a])[0]; out[big] = Math.max(1, out[big] + target - given); }
  return out;
}

function genInversione(level, excludeKeys){
  // excludeKeys: cronologia del gruppo (elementi già proposti, anche a livelli diversi).
  const ctx = makeAvoidCtx(excludeKeys);
  const lexical = level<=INV_LEXICAL_UNTIL;
  const alnum = level>=INV_ALNUM_FROM || state.inversioneForceAlnum; // la spunta anticipa il blocco alfanumerico, la complessità (lunghezza, maiuscole) resta comunque legata al livello vero
  const manualTypes = !!(state.inversioneTipi && ["L","N","A"].some(c=>state.inversioneTipi.includes(c)));
  const manualLens = !!(state.inversioneLunghezze && INV_MANUAL_LENS.some(n=>state.inversioneLunghezze.includes(String(n))));
  const lens = inversioneEffectiveLens(level);
  const ov = state.materialOverride.inversione;
  const longLens = lens.filter(l=>l>=4);
  const alnumLens = manualLens || ov==="mixed" || !longLens.length ? lens : longLens; // ai livelli 1-3 le stringhe sono solo da 3: senza questo ripiego la spunta «aggiungi alfanumerico» non produceva nessun blocco

  // Prima si stabilisce l'elenco delle consegne (blocchi) che verranno effettivamente
  // generate, poi si distribuisce il totale di sessione in modo uniforme tra queste — così
  // la somma resta 20 (livelli 1-8) o 30 (dal 9° in poi) qualunque sia il materiale attivo.
  const blockSpecs = [];
  if(manualTypes){
    const t = inversioneEffectiveTypes(level);
    if(t.includes("L")) lens.forEach(len=> blockSpecs.push({kind:"letters", len}));
    if(t.includes("N")) lens.forEach(len=> blockSpecs.push({kind:"digits", len}));
    if(t.includes("A")) alnumLens.forEach(len=> blockSpecs.push({kind:"alnum", len}));
  } else {
    if(!ov || ov==="auto" || ov==="letters"){
      lens.forEach(len=> blockSpecs.push({kind:"letters", len}));
    }
    if(!ov || ov==="auto" || ov==="digits"){
      lens.forEach(len=> blockSpecs.push({kind:"digits", len}));
    }
    if(ov==="mixed" || (alnum && (!ov || ov==="auto"))){
      alnumLens.forEach(len=> blockSpecs.push({kind:"alnum", len}));
    }
  }

  // Numero di stimoli PER TIPO di codice (state.inversioneNL / NN / NA = lettere / numeri / alfanumerico, null = come prima): se impostato, quel
  // totale viene diviso fra le lunghezze scelte di quel tipo, indipendentemente dagli altri tipi.
  const typeCountKey = { letters:"inversioneNL", digits:"inversioneNN", alnum:"inversioneNA" };
  const typeCount = kind => { const v = state[typeCountKey[kind]]; return Number.isInteger(v) && v>0 ? v : null; };
  const nBlocks = blockSpecs.length || 1;
  let itemsForBlock;
  if(state.inversioneItemsOverride){
    // Controllo manuale "Numero di stimoli per blocco": resta un valore fisso per blocco,
    // scelto in seduta dal terapista — non entra nella distribuzione automatica del totale.
    itemsForBlock = new Array(nBlocks).fill(state.inversioneItemsOverride);
  } else {
    // Automatico: totale per tipo dalla progressione INV_TYPE_TOTALS, diviso fra le lunghezze di quel tipo.
    const kinds = [...new Set(blockSpecs.map(sp=>sp.kind))];
    const totals = inversioneAutoTypeTotals(level, kinds);
    itemsForBlock = new Array(nBlocks).fill(1);
    kinds.forEach(kind=>{
      const idx = blockSpecs.map((sp,i)=>sp.kind===kind ? i : -1).filter(i=>i>=0);
      const base = Math.floor(totals[kind]/idx.length), rem = totals[kind]%idx.length;
      idx.forEach(i=>{ itemsForBlock[i] = Math.max(1, base); });
      shuffle(idx).slice(0,rem).forEach(i=>{ itemsForBlock[i]++; });
    });
  }

  Object.keys(typeCountKey).forEach(kind=>{
    const n = typeCount(kind); if(!n) return;
    const idx = blockSpecs.map((sp,i)=>sp.kind===kind ? i : -1).filter(i=>i>=0);
    if(!idx.length) return;
    const base = Math.floor(n/idx.length), rem = n%idx.length;
    idx.forEach(i=>{ itemsForBlock[i] = base; });
    shuffle(idx).slice(0,rem).forEach(i=>{ itemsForBlock[i]++; });
  });

  const notTrivial = str => !isTrivialOrder(str);
  const blocks = [];
  blockSpecs.forEach((spec,i)=>{
    const itemsPer = itemsForBlock[i];
    const len = spec.len;
    if(spec.kind==="letters"){
      let raw;
      if(lexical && REAL_WORDS[len]){
        // Mai una lettera ripetuta nella stessa parola (già garantito dal pool), mai una
        // parola già proposta a questo gruppo finché ne restano di nuove.
        // Si escludono le parole già in ordine alfabetico (o al contrario), che renderebbero banale
        // il riordino — ma solo se il pool resta ampio: le parole da 3 lettere sono poche e le
        // teniamo tutte, piuttosto che ripetere spesso le stesse.
        const allWords = REAL_WORDS[len].filter(w=>!hasDuplicateChars(w));
        const nonTrivial = allWords.filter(w=>!isTrivialOrder(w));
        const pool = nonTrivial.length>=60 ? nonTrivial : allWords;
        raw = pickFreshFromPool(pool, Math.min(itemsPer, pool.length), w=>invKey("L", w), ctx);
      } else {
        // In uno stesso blocco, iniziali tutte diverse finché possibile (niente serie tipo FRE FRI FRO).
        const firsts = new Set();
        raw = Array.from({length:itemsPer}, ()=>{
          const w = genFresh(
            ()=> nonwordFor(len, level),
            t=>invKey("L", t), ctx, t=>notTrivial(t) && !firsts.has(t[0].toUpperCase()));
          firsts.add(w[0].toUpperCase());
          return w;
        });
      }
      const items = raw.map(t=>withMarks(t, level, "letters"));
      blocks.push({label:`Lettere — ${len} caratteri`, items, kind:"letters"});
    } else if(spec.kind==="digits"){
      const firstDigits = new Set(); // prime cifre tutte diverse nello stesso blocco, finché possibile
      const items = Array.from({length:itemsPer}, ()=>{
        const d = genFresh(()=>randDigits(len), x=>invKey("D", x), ctx, x=>notTrivial(x) && !firstDigits.has(x[0]));
        firstDigits.add(d[0]);
        return withMarks(d, level, "digits");
      });
      blocks.push({label:`Numeri — ${len} cifre`, items, kind:"digits"});
    } else if(spec.kind==="alnum"){
      const items = Array.from({length:itemsPer}, ()=> withMarks(
        genFresh(()=>randAlnum(len), a=>invKey("A", a), ctx, notTrivial), level, "alnum"));
      blocks.push({label:`Alfanumerico misto — ${len} caratteri`, items, kind:"alnum"});
    }
  });
  return {type:"inversione", blocks, slides:[{blocks}], historyKeys: ctx.newKeys};
}
