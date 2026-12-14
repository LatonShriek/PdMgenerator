// Lettore autonomo (pagina HTML) — Griglie-Conteggio per l'uso individuale su tablet, con due modi di risposta:
//   «tocco»  — il paziente tocca le celle richieste (un secondo tocco le toglie) e preme «Conferma». Al primo errore le
//              celle sbagliate vengono segnalate e tolte; se ne mancano compare «Ne manca qualcuna», senza dire quante
//              o quali. Al secondo errore si mostra la soluzione (trovate, dimenticate, sbagliate).
//   «numero» — il paziente conta e scrive il totale su una tastiera a schermo (due caselle nel doppio conteggio). Al
//              primo errore compare solo «Non è corretto, ricontrolla» (niente «di più / di meno»; nel doppio conteggio
//              il totale giusto resta segnato). Al secondo errore si vedono i totali giusti e le celle evidenziate.
// Prima di «Conferma» non c'è nessun riscontro; si va avanti solo con «Avanti». Il modo di partenza si sceglie nel
// generatore; nel lettore un pulsante in alto lo cambia: vale subito se la consegna non ha ancora tentativi, altrimenti
// dalla successiva, così il modo non cambia mai a consegna iniziata.
//   Aiuto a tocco: dopo un conteggio sbagliato il paziente sceglie. Al primo errore «Riprova a contare» o «Prova toccando
//   le celle»; al secondo «Prova toccando le celle» o «Mostra la soluzione». L'aiuto resta sulla stessa griglia e con la
//   stessa regola, con due tentativi propri (nel doppio conteggio solo per i totali sbagliati). Finché non si sceglie la
//   soluzione, totali giusti e celle restano coperti. Non c'è dove la domanda a tocco sarebbe diversa («in quante
//   righe/colonne»). Per la % di riuscita conta il conteggio; l'aiuto è riportato a parte.
// La cornice (avvio, schermo intero, riepilogo, download) è in player-base.js.

// Consegne a cui non si risponde toccando le celle: confronto fra due gruppi, «in quante righe/colonne» e
// «quale riga/colonna», e la differenza fra due conteggi. Nel lettore vengono sostituite con altre consegne sulla STESSA griglia.
const GRID_TOUCH_EXCLUDED = ["compare","rows","whichrow","diff"];

// Candidate sulla stessa griglia, ricostruite dalle celle (simboli, colori e attributi presenti).
function griglieTouchCandidates(s, level){
  const uniq = k => [...new Set(s.cells.map(c=>c[k]).filter(Boolean))];
  const colors = names => names.map(n=>COLORS.find(x=>x.name===n)).filter(Boolean);
  const symbols = uniq("sym"), F = colors(uniq("fill")), B = colors(uniq("border")), I = colors(uniq("symColor"));
  const effLevel = tierEffectiveLevel(level, GRID_CATEGORY_BY_LEVEL[level] || "shapes");
  const sizes = uniq("size"), bStyles = uniq("bStyle");
  const feat = {
    sizes: sizes.length ? sizes : null,
    bStyles: bStyles.length ? bStyles : null,
    fillVoid: s.cells.some(c=>!c.fill),
    posOptions: buildPosOptions(s.rows, s.cols).filter(o => o.w===1 || effLevel>=GRID_POS_W2_FROM)
  };
  const famPreds = familyPredicates(symbols);
  const seen = new Set(), out = [];
  const push = r => {
    if(!r || seen.has(r.text) || GRID_TOUCH_EXCLUDED.includes(r.vk)) return;
    seen.add(r.text);
    if(r.complete && !r.complete(s.cells)) return;
    const n = s.cells.filter(r.matches).length;
    if(r.vk!=="double") r.count = n;
    if(r.count>=4 && r.count<=14) out.push(r);
  };
  symbols.forEach(sym=> push(specToRule({ syms:[sym] })));
  famPreds.forEach(p=> push(specToRule({ pred:p })));
  for(let i=0; i<1600; i++) push(specToRule(sampleSpec(symbols, famPreds, F, B, I, feat)));
  for(let i=0; i<900; i++) push(gridVarRules(s.cells, s.rows, s.cols, symbols, F, B, I, feat, effLevel));
  return { list: out, amax: gridAbstractionMax(effLevel) };
}

// Le consegne usate dal lettore, a coppie {tap, num}: la consegna in modo «tocco» e quella in modo «numero» (di norma la
// stessa). Quelle non adatte al tocco sono sostituite da consegne di punteggio il più possibile vicino (entro
// l'astrazione ammessa dal livello, senza quasi-doppioni): il numero di consegne resta lo stesso. Fanno eccezione «in quante
// righe/colonne» e la differenza, che hanno per risposta un numero: in modo «numero» resta com'è e la sostituta vale solo per il tocco.
// La scelta si ricorda, così «Avvia» e «Scarica» producono le stesse consegne.
const griglieTouchCache = new WeakMap();
function griglieTaskCache(s, level){
  const hit = griglieTouchCache.get(s);
  if(hit && hit.level===level) return hit;
  const kept = s.rules.filter(r=>!GRID_TOUCH_EXCLUDED.includes(r.vk));
  const pairs = kept.map(r=>({ tap:r, num:r }));
  const dropped = s.rules.filter(r=>GRID_TOUCH_EXCLUDED.includes(r.vk));
  if(dropped.length){
    const { list, amax } = griglieTouchCandidates(s, level);
    dropped.forEach(old=>{
      let best = null, bc = Infinity;
      // primo giro: tutti i vincoli; se non resta niente si allentano, per non perdere consegne
      for(const strict of [true,false]){
        for(const r of list){
          if(kept.some(x=>x.text===r.text)) continue;
          if(strict && (r.parts.A>amax+1e-9 || kept.some(x=>gridRulesConflict(r,x)))) continue;
          const c = Math.abs(r.score-old.score) + (r.vk && kept.some(x=>x.vk===r.vk) ? 2 : 0)
                  + 0.3*kept.filter(x=>x.count===r.count).length + 0.4*kept.filter(x=>x.base===r.base).length + Math.random()*0.2;
          if(c<bc){ bc=c; best=r; }
        }
        if(best) break;
      }
      if(best){ kept.push(best); pairs.push({ tap:best, num: old.vk==="rows" || old.vk==="diff" ? old : best }); }
    });
  }
  pairs.sort((a,b)=>a.tap.score-b.tap.score);
  const out = { level, pairs, rules: pairs.map(p=>p.tap) };
  griglieTouchCache.set(s, out);
  return out;
}
function griglieTaskPairs(s, level){ return griglieTaskCache(s, level).pairs; }
function griglieTouchRules(s, level){ return griglieTaskCache(s, level).rules; }

function griglieTouchText(t){
  return t.replace(/^Conta /, "Tocca ").replace("ognuno una volta sola", "ognuno una volta sola");
}
// Una consegna → uno o due passaggi, ciascuno con il proprio insieme di celle giuste.
function griglieTouchTask(r, cells){
  const indices = f => cells.map((c,i)=>f(c)?i:-1).filter(i=>i>=0);
  if(r.vk==="double"){
    return { steps: r.groups.map((g,n)=>({ text:`Passaggio ${n+1} di 2: tocca ${g.label}.`, set:indices(g.f) })) };
  }
  return { steps: [{ text: r.touchText || griglieTouchText(r.text), set: indices(r.matches) }] };
}

// La stessa consegna in modo «numero»: testo e una o due caselle, ciascuna con il totale giusto e le celle da
// evidenziare nella soluzione. Per «in quante righe/colonne» il totale è il numero di righe (o colonne), non di celle.
function griglieNumberTask(r, cells){
  const indices = f => cells.map((c,i)=>f(c)?i:-1).filter(i=>i>=0);
  if(r.vk==="double"){
    return { text:r.text, fields: r.groups.map(g=>{ const set = indices(g.f); return { label:g.label, n:set.length, set }; }) };
  }
  const set = indices(r.matches);
  if(r.vk==="sum" || r.vk==="diff"){
    return { text:r.text, calc:true, fields:[{ label: r.vk==="sum" ? "somma" : "differenza", n:r.result, set }] };
  }
  if(r.vk==="rows"){
    const byRow = /^In quante righe/.test(r.text);
    return { text:r.text, lines:true, fields:[{ label: byRow ? "numero di righe" : "numero di colonne",
      n: new Set(set.map(i=> byRow ? cells[i].row : cells[i].col)).size, set }] };
  }
  return { text:r.text, fields:[{ label:"quanti", n:set.length, set }] };
}

// Simboli più spessi nel lettore, perché il colore si veda anche in quelli piccoli (a schermo e in PowerPoint restano
// come prima). Le frecce sono disegnate (asta e punta piene): come carattere di testo risultano sottili.
const GRID_PLAYER_ARROWS = { "↑":0, "↗":45, "→":90, "↘":135, "↓":180, "↙":225, "←":270, "↖":315 };
function griglieThickSvg(sym, color){
  if(sym in GRID_PLAYER_ARROWS)
    return `<svg viewBox="0 0 100 100" width="1.5em" height="1.5em" style="display:block"><polygon fill="${color}" points="50,5 82,44 62,44 62,95 38,95 38,44 18,44" transform="rotate(${GRID_PLAYER_ARROWS[sym]} 50 50)"/></svg>`;
  const svg = gridShapeSvg(sym, color);
  if(!svg) return null;
  // contorno delle forme vuote da 14 a 18; la stella resta com'è, altrimenti il centro si chiude e sembra piena
  return sym==="☆" ? svg : svg.replace('stroke-width="14"', 'stroke-width="18"');
}
// Quanto ingrossare un carattere (in frazione del corpo). Poco per ideogrammi e ge'ez: i loro segni si distinguono
// per dettagli minuti (土/士, 己/已/巳), che un tratto troppo grosso cancellerebbe.
function griglieStroke(sym){
  const u = sym.codePointAt(0);
  return u>=0x2E80 ? 0.015 : u>=0x1200 && u<0x1400 ? 0.02 : 0.055;
}

// Dati per il lettore: le celle disegnate come a schermo (stesse forme e colori) e le consegne.
function griglieTouchData(deck, level){
  const esc = t => String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;");
  return deck.slides.map(s=>({
    rows: s.rows, cols: s.cols,
    cells: s.cells.map(c=>{
      const ink = colorHex(c.symColor) || "#101010";
      const svg = griglieThickSvg(c.sym, ink);
      return {
        h: svg || esc(c.sym), svg: !!svg, sw: svg ? 0 : griglieStroke(c.sym),
        bg: colorHex(c.fill) || "#FFFFFF", bd: colorHex(c.border) || "#000000",
        bs: ({continuo:"solid", tratteggiato:"dashed", puntinato:"dotted"})[c.bStyle] || "solid",
        ink, k: c.size==="piccolo" ? 0.42 : 1
      };
    }),
    // noHelp: il tocco porrebbe una domanda diversa dal conteggio, quindi non può fare da aiuto
    tasks: griglieTaskPairs(s, level).map(p=>Object.assign(griglieTouchTask(p.tap, s.cells), { num: griglieNumberTask(p.num, s.cells) },
      p.num!==p.tap ? { noHelp:true } : {}))
  }));
}

// Modi di risposta del lettore e coda del nome del file scaricato.
// Quando usare il layout per tablet in orizzontale (esclude i telefoni coricati, troppo bassi).
const GRID_WIDE_QUERY = "(orientation:landscape) and (min-width:700px) and (min-height:430px)";
const GRID_ANSWER_MODES = { tocco:" a tocco", numero:" col numero", contatocca:" conta e tocca" };
// «entrambi» è la scelta «prima conta, poi tocca», durata poco: chi l'aveva salvata passa al numero con aiuto a tocco
function griglieRispostaMode(v){ return v==="numero"||v==="entrambi"||v==="contatocca" ? "numero" : "tocco"; }
// valore completo: «contatocca» = prima si scrive il numero, poi si toccano comunque le celle
function griglieRispostaValore(v){ return v==="contatocca" ? "contatocca" : griglieRispostaMode(v); }

// Opzioni di partenza (modificabili dalla schermata di avvio): aiuto a tocco dopo un errore, consegna sempre visibile o nascosta,
// numero di riletture (vuoto = quante se ne vuole)
function griglieOpzioniPartenza(o){
  o = o || {};
  const st = (typeof state!=="undefined" && state) || {};
  const nasc = (o.istruzione || st.griglieIstruzione) === "nascosta";
  const re = o.rileggi!==undefined ? o.rileggi : st.griglieRileggi;
  return { aiuto: (o.aiuto!==undefined ? o.aiuto : st.griglieAiuto)!==false, nascosta:nasc,
    cambio: (o.cambio!==undefined ? o.cambio : st.griglieCambio)!==false,
    rileggi: re===""||re===null||re===undefined||isNaN(Number(re)) ? "" : String(Math.max(0, Math.round(Number(re)))) };
}
function griglieBuildPlayerHtml(deck, level, risposta, opzioni){
  const valore = griglieRispostaValore(risposta || state.griglieRisposta), mode = griglieRispostaMode(valore), ct = valore==="contatocca";
  const op = griglieOpzioniPartenza(opzioni);
  const data = JSON.stringify(griglieTouchData(deck, level)).replace(/</g, "\\u003c");
  return touchPlayerPage({
    title: `Griglie — livello ${level}`,
    intro: (mode==="numero"
      ? "Conta quello che chiede la consegna, scrivi il numero, poi premi <b>Conferma</b>.<br>Hai due tentativi."
      : "Tocca <b>tutte</b> le celle richieste, poi premi <b>Conferma</b>.<br>Se tocchi di nuovo una cella la togli.") +
      `<div id="opt" style="margin-top:14px;font-size:max(15px,2.2vh);color:#1e2a26;display:flex;flex-direction:column;gap:8px;align-items:center">
<label>Si risponde <select id="oMode"><option value="tocco"${mode==="tocco"?" selected":""}>toccando le celle</option><option value="numero"${valore==="numero"?" selected":""}>scrivendo il numero</option><option value="contatocca"${ct?" selected":""}>prima il numero, poi toccando le celle</option></select></label>
<label><input type="checkbox" id="oSw"${op.cambio?" checked":""}> Si può passare da tocco a numero (pulsante in basso)</label>
<label><input type="checkbox" id="oHelp"${op.aiuto?" checked":""}> Dopo un errore di conteggio si può passare al tocco</label>
<label>Consegna <select id="oIstr"><option value="sempre"${op.nascosta?"":" selected"}>sempre visibile</option><option value="nascosta"${op.nascosta?" selected":""}>nascosta appena si risponde</option></select></label>
<label id="oReL">Riletture per consegna <input type="number" id="oRe" min="0" max="99" value="${op.rileggi}" placeholder="libere" style="width:5em;font:inherit"></label></div>`,
    tools: `<button id="br" type="button" style="display:none"></button> <button id="bm" type="button"></button> `,
    css: `#play{position:fixed;left:8px;right:8px;top:44px;bottom:8px;display:flex;flex-direction:column;gap:8px}
#task{flex:none;text-align:center;font-size:clamp(18px,3.2vh,30px);font-weight:700;line-height:1.25;padding:2px 6px}
#mid{flex:1;min-height:0;display:flex;gap:10px}
#area{flex:1;min-height:0;min-width:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
#grid{display:grid}
.n{display:flex;align-items:center;justify-content:center;font-weight:700;color:#4a5751;line-height:1}
.s{position:relative;display:flex;align-items:center;justify-content:center;border:3px solid transparent;border-radius:10px;box-sizing:border-box;cursor:pointer}
.o{display:flex;align-items:center;justify-content:center;border-radius:50%;box-sizing:border-box;font-weight:800;line-height:1}
.o svg{width:1.5em;height:1.5em}
.b{position:absolute;right:-2px;top:-2px;display:none;align-items:center;justify-content:center;border-radius:999px;color:#fff;font-weight:700;line-height:1;z-index:2;white-space:nowrap}
.s.sel{border-color:#1e2a26;background:#cfd8d4}
.s.sel .b,.s.err .b,.s.found .b,.s.missed .b,.s.wrong .b{display:flex}
.s.sel .b{background:#1e2a26}
.s.err{border:3px dashed #7d8782;background:#eceeed;cursor:default}
.s.err .o{opacity:.4}
.s.err .b{background:#6b746f}
.s.found{border-color:#1d7a45;background:#bfe8cd}
.s.found .b{background:#1d7a45}
.s.missed{border:3px dashed #b35c00;background:#ffe2bd}
.s.missed .b{background:#b35c00}
.s.wrong{border-color:#a3001c;background:#f6c9d0}
.s.wrong .b{background:#a3001c}
.s.dim .o{opacity:.3}
.done .s,.num .s{cursor:default}
#pad{display:none;flex:none;flex-direction:column;justify-content:center;gap:10px;width:clamp(220px,26vw,320px);min-height:0}
.num #pad{display:flex}
#boxes{display:flex;flex-direction:column;gap:8px}
.box{font:inherit;display:flex;flex-direction:column;align-items:center;gap:2px;width:100%;padding:6px 8px;border:3px solid #c9d1cd;border-radius:12px;background:#fff;color:#1e2a26;cursor:pointer}
.box.on{border-color:#4f7a68;background:#eef6f2}
.box.good{border-color:#1d7a45;background:#bfe8cd}
.box.sol{border-color:#b35c00;background:#ffe2bd}
.box small{font-size:clamp(13px,1.9vh,17px);line-height:1.2}
.box b{font-size:clamp(28px,5vh,44px);line-height:1.1;min-height:1.1em}
#keys{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#keys button{font:inherit;font-size:clamp(24px,3.6vh,34px);font-weight:700;min-height:56px;border:1px solid #b9c4be;border-radius:12px;background:#f4f6f5;color:#1e2a26;cursor:pointer}
#keys button:active{background:#cfd8d4}
#keys button:disabled{color:#b5bdb9;cursor:default}
#keys .del{grid-column:span 2;font-size:clamp(18px,2.6vh,24px)}
@media (orientation:portrait){
#mid{flex-direction:column}
#pad{width:100%;max-width:640px;align-self:center}
#boxes{flex-direction:row;justify-content:center}
.box{max-width:360px}
#keys{grid-template-columns:repeat(6,1fr)}
#keys .k0{order:2}
#keys .del{grid-column:auto;order:1}
#keys .k6,#keys .k7,#keys .k8,#keys .k9{order:2}
}
#bar{flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:64px}
#fb{flex:1;font-size:clamp(16px,2.6vh,24px);line-height:1.3}
#ok{flex:none;font:inherit;font-size:clamp(20px,3vh,28px);min-width:180px;min-height:60px;padding:8px 24px;border:0;border-radius:12px;background:#4f7a68;color:#fff;cursor:pointer}
#ok:disabled{background:#c9d1cd;cursor:default}
#scelta{display:none;flex:none;flex-wrap:wrap;justify-content:flex-end;gap:12px}
#scelta button{font:inherit;font-size:clamp(18px,2.7vh,25px);min-width:180px;min-height:60px;padding:8px 18px;border:2px solid #4f7a68;border-radius:12px;background:#fff;color:#274a3c;cursor:pointer}
.choose #ok{display:none}
.choose #scelta{display:flex}
.choose #bar{flex-wrap:wrap}
#msg{overflow:auto;justify-content:safe center}
#top button{white-space:nowrap}
@media (max-width:520px){
#top{font-size:13px;padding:0 6px}
#top button{font-size:13px;padding:0 8px}
#task{font-size:16px}
#keys{gap:6px}
#keys button{min-height:46px}
.box small{font-size:12px}
.box b{font-size:24px}
#fb{font-size:14px}
.choose #fb{flex-basis:100%}
#scelta{width:100%;gap:8px}
#scelta button{flex:1;min-width:0;font-size:16px;padding:6px}
#ok{min-width:120px;font-size:19px}
}
/* Tablet in orizzontale: contatore, consegna, tastiera e pulsanti vanno in una colonna stretta a destra, così la
   griglia usa tutta l'altezza e quasi tutta la larghezza. La soglia di altezza è bassa perché sui tablet le barre
   del browser tolgono molto spazio. */
@media ${GRID_WIDE_QUERY}{
:root{--side:clamp(132px,13vw,190px)}
:root:has(#play.num){--side:clamp(168px,17vw,230px)}
#top{left:auto;right:4px;width:var(--side);top:2px;height:auto;padding:0;flex-direction:column;gap:3px;font-size:13px}
#top span:last-child{display:flex;flex-wrap:wrap;gap:3px;width:100%}
#top button{flex:1 1 64px;font-size:12px;min-height:34px;padding:0 3px;white-space:normal;line-height:1.1}
#play{left:2px;right:4px;top:3px;bottom:3px;display:grid;grid-template-columns:minmax(0,1fr) var(--side);grid-template-rows:auto minmax(0,1fr) auto;column-gap:6px;row-gap:4px}
#mid{display:contents}
#area{grid-column:1;grid-row:1/-1}
#task{grid-column:2;grid-row:1;margin-top:clamp(54px,11vh,92px);font-size:clamp(15px,min(calc(var(--side) / 8.5),3.6vh),26px);line-height:1.2;padding:0;overflow-wrap:break-word}
#pad{grid-column:2;grid-row:2;width:100%;gap:4px;justify-content:safe center;overflow:auto}
#boxes{flex-direction:row;gap:4px}
.box{padding:1px 3px;border-width:2px;min-width:0}
.box small{font-size:11px;line-height:1.1}
.box b{font-size:clamp(20px,3.6vh,34px)}
#keys{gap:4px}
#keys button{min-height:clamp(36px,7vh,56px);font-size:clamp(20px,3.2vh,28px);padding:0}
#keys .del{font-size:14px}
#bar{grid-column:2;grid-row:3;flex-direction:column;align-items:stretch;justify-content:flex-end;gap:5px;min-height:0}
#fb{flex:none;text-align:center;font-size:clamp(13px,2.1vh,18px);line-height:1.2}
#ok{min-width:0;width:100%;min-height:clamp(44px,8vh,60px);font-size:clamp(17px,2.8vh,24px);padding:4px}
.choose #bar{flex-wrap:nowrap}
#scelta{flex-direction:column;flex-wrap:nowrap;gap:6px}
.choose #keys{display:none}
#scelta button{min-width:0;min-height:48px;font-size:clamp(14px,2.2vh,19px);padding:3px 6px}
}`,
    body: `<div id="play"><div id="task"></div><div id="mid"><div id="area"><div id="grid"></div></div><div id="pad"><div id="boxes"></div><div id="keys"></div></div></div><div id="bar"><div id="fb" aria-live="polite"></div><button id="ok" type="button">Conferma</button><div id="scelta"><button id="s1" type="button"></button><button id="s2" type="button"></button></div></div></div>`,
    script: `var GRID_BSTYLE_SAMPLE=${JSON.stringify(GRID_BSTYLE_SAMPLE)};
${gridBorderSampleHtml.toString()}
var SL=${data}, START="${mode}", WIDE="${GRID_WIDE_QUERY}", HELPOK=${op.aiuto}, CT=${ct}, SW=${op.cambio}, HIDE=${op.nascosta}, RELIM=${op.rileggi===""?-1:op.rileggi};
var TASKS=[]; SL.forEach(function(s,g){ s.tasks.forEach(function(t){ TASKS.push({g:g, steps:t.steps, num:t.num, noHelp:t.noHelp}); }); });
var grid=document.getElementById("grid"), area=document.getElementById("area"), taskEl=document.getElementById("task"), fb=document.getElementById("fb"), okBtn=document.getElementById("ok"), play=document.getElementById("play");
var boxes=document.getElementById("boxes"), keys=document.getElementById("keys"), modeBtn=document.getElementById("bm"), s1=document.getElementById("s1"), s2=document.getElementById("s2");
// mode = modo della consegna in corso; want = modo scelto col pulsante (vale dalla prima consegna senza tentativi)
var ti=0, si=0, attempt=1, sel=[], flagged=[], phase="answer", tS=0, res=[], stepRes=[], tapSt=null, helpSt=null, numSt=null, locked=false;
// help = aiuto a tocco in corso dopo un conteggio sbagliato: passaggi da fare e casella a cui si riferisce ciascuno
var rereadBtn=document.getElementById("br"), txtOn=true, rrTask=0, rrTot=0, rrTasks=0;
var mode=START, want=START, typed=[], good=[], last=[], fi=0, help=null, ctNum=0;
function cur(){ return help ? "tocco" : mode; }   // come si risponde adesso
function steps(){ return help ? help.steps : TASKS[ti].steps; }
function step(){ return steps()[si]; }
function numTask(){ return TASKS[ti].num; }
function fields(){ return numTask().fields; }
function has(a,k){ return a.indexOf(k)>=0; }
function over(){ return phase==="solved"||phase==="shown"; }
function untouched(){ return phase==="answer"&&attempt===1&&si===0&&!stepRes.length&&!help; }
function canHelp(){ return HELPOK && !TASKS[ti].noHelp; }
function rrLeft(){ return RELIM<0 ? 99 : Math.max(0, RELIM-rrTask); }
// consegna nascosta: dopo la prima azione sparisce; «Rileggi» la rimostra (e la conta)
function hideText(){ if(HIDE&&txtOn){ txtOn=false; build(); } }

// celle quadrate, della misura più grande che sta nello spazio disponibile; attorno i numeri di righe e colonne
function build(){
  var s=SL[TASKS[ti].g];
  play.classList.toggle("num", cur()==="numero");
  taskEl.innerHTML=gridBorderSampleHtml(String(cur()==="numero" ? numTask().text : step().text).replace(/&/g,"&amp;").replace(/</g,"&lt;"));
  grid.innerHTML="";
  paintPad();   // le caselle occupano spazio: vanno disegnate prima di misurare quello che resta alla griglia
  var wide=window.matchMedia(WIDE).matches;
  var base=0;
  if(wide){ var nm=cur()==="numero"; base=Math.round(Math.max(nm?168:132, Math.min(nm?230:190, innerWidth*(nm?0.17:0.13)))); document.documentElement.style.setProperty("--side", base+"px"); }
  var gap=wide?2:4, NW=wide?18:26, NH=wide?18:24, W=area.clientWidth, H=area.clientHeight;
  var T=Math.floor(Math.min((W-NW-gap*s.cols)/s.cols, (H-NH-gap*s.rows)/s.rows));
  // tablet in orizzontale: lo spazio che la griglia (limitata dall'altezza) lascia libero va alla colonna delle consegne,
  // che così ha scritte più grandi
  if(wide){ var room=Math.floor(W+base-(NW+s.cols*(T+gap))-12); var side=Math.max(base, Math.min(room, cur()==="numero" ? 300 : 280)); document.documentElement.style.setProperty("--side", side+"px"); }
  var D=Math.max(16, T-6), NF=Math.max(13,Math.min(22,Math.round(T*0.22)));
  grid.style.gap=gap+"px";
  grid.style.gridTemplateColumns=NW+"px repeat("+s.cols+","+T+"px)";
  grid.style.gridTemplateRows=NH+"px repeat("+s.rows+","+T+"px)";
  function numero(n,cls){ var d=document.createElement("div"); d.className="n "+cls; d.style.fontSize=NF+"px"; d.textContent=n; d.setAttribute("aria-hidden","true"); grid.appendChild(d); }
  grid.appendChild(document.createElement("div"));
  for(var q=1;q<=s.cols;q++) numero(q,"nc");
  s.cells.forEach(function(c,k){
    if(k%s.cols===0) numero(k/s.cols+1,"nr");
    var d=document.createElement("div"); d.className="s"; d.setAttribute("data-k",k);
    var o=document.createElement("div"); o.className="o";
    o.style.cssText="width:"+D+"px;height:"+D+"px;background:"+c.bg+";color:"+c.ink+";border:"+Math.max(3,Math.round(D*0.07))+"px "+c.bs+" "+c.bd;
    var g=document.createElement("span"); g.style.display="block"; g.style.fontSize=Math.round(D*(c.svg?0.42:0.56)*c.k)+"px"; g.innerHTML=c.h; if(c.sw) g.style.webkitTextStroke=Math.max(0.3,parseFloat(g.style.fontSize)*c.sw).toFixed(2)+"px "+c.ink;
    o.appendChild(g); d.appendChild(o);
    var b=document.createElement("span"); b.className="b"; var bz=Math.max(14,Math.round(T*0.28)); b.style.cssText="min-width:"+bz+"px;height:"+bz+"px;font-size:"+Math.round(bz*0.72)+"px";
    d.appendChild(b); grid.appendChild(d);
  });
  paint();
}
// messaggi e caselle più lunghi tolgono spazio: se la griglia non ci sta più, si ridisegna più piccola
function refit(){ if(grid.offsetHeight>area.clientHeight+1||grid.offsetWidth>area.clientWidth+1) build(); }
function cellMark(k){
  if(cur()==="numero"){
    if(phase!=="shown") return ["",""];
    var f=fields(), hit=[]; f.forEach(function(x,n){ if(has(x.set,k)) hit.push(n+1); });
    if(!hit.length) return ["dim",""];
    return ["found", f.length>1 ? hit.join("·") : "✓"];
  }
  var set=step().set;
  if(over()){
    if(has(set,k)&&has(sel,k)) return ["found","✓"];
    if(has(set,k)) return ["missed","!"];
    if(has(sel,k)||has(flagged,k)) return ["wrong","✕"];
    return ["dim",""];
  }
  if(has(flagged,k)) return ["err","✕"];
  if(has(sel,k)) return ["sel","✓"];
  return ["",""];
}
function paintPad(){
  if(cur()!=="numero") return;
  var f=fields(); boxes.innerHTML="";
  f.forEach(function(x,n){
    var b=document.createElement("button"); b.type="button"; b.className="box";
    var title=(f.length>1 ? (n+1)+") " : "")+x.label, value=typed[n], note="";
    if(good[n]){ b.className+=" good"; note=" ✓"; value=String(x.n); }
    else if(phase==="choice"){ value=last[n]; note=" ✕"; }
    else if(phase==="shown"){ b.className+=" sol"; value=String(x.n); note=" (avevi scritto "+last[n]+")"; }
    else { if(f.length===1||n===fi) b.className+=" on"; if(attempt===2&&!typed[n]) note=" (✕ "+last[n]+")"; }
    var t=document.createElement("small"); t.textContent=title+note;
    var v=document.createElement("b"); v.textContent=value||"…";
    b.appendChild(t); b.appendChild(v);
    b.addEventListener("click",function(){ if(phase==="answer"&&!good[n]){ fi=n; paintPad(); } });
    boxes.appendChild(b);
  });
  [].forEach.call(keys.children,function(k){ k.disabled=phase!=="answer"; });
}
function paint(){
  play.classList.toggle("done", over());
  play.classList.toggle("choose", phase==="choice");
  s1.textContent = attempt===1 ? "Riprova a contare" : "Prova toccando le celle";
  s2.textContent = attempt===1 ? "Prova toccando le celle" : "Mostra la soluzione";
  [].forEach.call(grid.querySelectorAll(".s"),function(d){
    var k=+d.getAttribute("data-k"), m=cellMark(k);
    d.className="s"+(m[0] ? " "+m[0] : ""); d.lastChild.textContent=m[1];
    if(cur()==="tocco") d.setAttribute("aria-pressed", has(sel,k)?"true":"false");
  });
  paintPad();
  prog.textContent="Consegna "+(ti+1)+" di "+TASKS.length+(help ? " · aiuto a tocco" : "");
  taskEl.style.visibility = (HIDE && !txtOn && !over()) ? "hidden" : "visible";
  rereadBtn.style.display = HIDE ? "" : "none";
  rereadBtn.textContent = "Rileggi" + (RELIM<0 ? "" : " ("+rrLeft()+")");
  rereadBtn.disabled = txtOn || over() || rrLeft()===0;
  okBtn.textContent = over() ? "Avanti" : "Conferma";
  var vuota = cur()==="numero" ? fields().some(function(x,n){ return !good[n]&&!typed[n]; }) : sel.length===0;
  okBtn.disabled = !over() && vuota;
  modeBtn.textContent = want!==mode ? "Dalla prossima: "+modeName(want)+" (annulla)" : switchLabel(mode);
}
function otherMode(m){ return m==="tocco" ? "numero" : "tocco"; }
function modeName(m){ return m; }
function switchLabel(m){ return m==="tocco" ? "Passa al numero" : "Passa al tocco"; }
function newStep(){ txtOn=true; attempt=1; sel=[]; flagged=[]; phase="answer"; fb.textContent=""; typed=fields().map(function(){ return ""; }); good=fields().map(function(){ return false; }); last=typed.slice(); fi=0; build(); }
function newTask(){ rrTask=0; si=0; stepRes=[]; help=null; mode=want; newStep(); }
function outcome(){ return stepRes.indexOf(0)>=0 ? 0 : Math.max.apply(null,stepRes); }
// il tocco di aiuto riparte da due tentativi; i totali scritti restano memorizzati
function newHelpStep(){ txtOn=true; attempt=1; sel=[]; flagged=[]; phase="answer"; fb.textContent="Ora tocca le celle."; build(); }
function startHelp(all){
  var t=TASKS[ti], idx=[];
  if(all) idx=t.steps.map(function(x,n){ return n; });
  else if(t.steps.length>1) good.forEach(function(ok,n){ if(!ok) idx.push(n); }); else idx=[0];
  help={ dopo:attempt, idx:idx, steps:idx.map(function(n){
    var x=t.steps[n];
    return { set:x.set, text: idx.length<t.steps.length ? x.text.replace(/^Passaggio \\d di \\d: t/,"T") : x.text };
  }) };
  if(all){ help.ct=true; help.dopo=0; }
  stepRes=[]; si=0; newHelpStep(); refit();
}
// dopo il tocco di aiuto si dice il totale, rimasto coperto finora
function totalNote(){ return help ? "  Il totale era "+fields()[help.idx[si]].n+"." : ""; }
function begin(){ ti=0; res=[]; rrTot=0; rrTasks=0; want=mode=START; tapSt=[{om:0,fp:0,n:0},{om:0,fp:0,n:0}]; helpSt=[{om:0,fp:0,n:0},{om:0,fp:0,n:0}]; numSt=[{piu:0,diPiu:0,meno:0,diMeno:0,n:0},{piu:0,diPiu:0,meno:0,diMeno:0,n:0}]; tS=Date.now(); newTask(); }
function confirmTouch(){
  var set=step().set;
  var extra=sel.filter(function(k){ return !has(set,k); });
  var miss=set.filter(function(k){ return !has(sel,k); });
  var st=(help ? helpSt : tapSt)[attempt-1]; st.n++; st.om+=miss.length; st.fp+=extra.length;
  if(!extra.length&&!miss.length){
    phase="solved"; stepRes.push(attempt); fb.textContent="Giusto!"+totalNote();
  } else if(attempt===1){
    attempt=2; flagged=extra; sel=sel.filter(function(k){ return has(set,k); });
    var m=[];
    if(extra.length) m.push("Quelle con ✕ non vanno bene.");
    if(miss.length) m.push("Ne manca qualcuna.");
    m.push("Riprova e premi Conferma.");
    fb.textContent=m.join(" ");
  } else {
    phase="shown"; stepRes.push(0);
    fb.textContent="Ecco la soluzione:  ✓ trovate"+(miss.length?"   ! dimenticate":"")+((extra.length||flagged.length)?"   ✕ sbagliate":"")+totalNote();
  }
}
function confirmNumber(){
  var f=fields(), st=numSt[attempt-1], wrong=0;
  f.forEach(function(x,n){
    if(good[n]) return;
    var d=Number(typed[n])-x.n; st.n++;
    if(d>0){ st.piu++; st.diPiu+=d; } else if(d<0){ st.meno++; st.diMeno-=d; }
    if(d===0) good[n]=true; else { wrong++; last[n]=typed[n]; }
  });
  if(!wrong){
    phase="solved"; stepRes.push(attempt); fb.textContent="Giusto!";
    return;
  }
  var parte = wrong<f.length ? "Il totale con ✓ è giusto. L'altro non è corretto" : "Non è corretto";
  if(canHelp()){ phase="choice"; fb.textContent=parte+". Cosa vuoi fare?"; }
  else if(attempt===1) retry(parte+", ricontrolla.");
  else showSolution();
}
function retry(msg){
  attempt=2; phase="answer"; typed=typed.map(function(v,n){ return good[n] ? v : ""; });
  for(var n=0;n<good.length;n++){ if(!good[n]){ fi=n; break; } }
  fb.textContent=msg;
}
function showSolution(){
  var f=fields();
  phase="shown"; stepRes.push(0);
  fb.textContent = f.length>1 ? "Ecco i totali giusti. Nelle celle evidenziate: 1 = primo totale, 2 = secondo."
    : "La risposta giusta è "+f[0].n+". Sono evidenziate le celle "+(numTask().lines ? "cercate." : "da contare.");
}
function choose(n){
  if(phase!=="choice") return;
  if(attempt===1&&n===1) retry("Ricontrolla e premi Conferma.");
  else if(attempt===2&&n===2) showSolution();
  else return startHelp();
  paint(); refit();
}
function advance(){
  if(cur()==="tocco"&&si+1<steps().length){ si++; if(help){ newHelpStep(); return refit(); } return newStep(); }
  // «prima conta, poi tocca»: finito il numero si passa comunque al tocco delle celle
  if(CT && mode==="numero" && !help && !TASKS[ti].noHelp && TASKS[ti].steps && TASKS[ti].steps.length){ ctNum=outcome(); return startHelp(true); }
  // con l'aiuto il conteggio resta non risolto; h = esito del tocco, dopo = errori di conteggio fatti prima di sceglierlo
  if(rrTask) rrTasks++;
  res.push(help&&help.ct ? { m:mode, r:ctNum, h:outcome(), ct:1 } : help ? { m:mode, r:0, h:outcome(), dopo:help.dopo } : { m:mode, r:outcome() });
  ti++;
  if(ti>=TASKS.length) return finish();
  newTask();
}
function finish(){
  var n=function(list,v,k){ return list.filter(function(x){ return x[k||"r"]===v; }).length; };
  var T=res.filter(function(x){ return x.m==="tocco"; }), N=res.filter(function(x){ return x.m==="numero"; });
  var H=res.filter(function(x){ return x.dopo; });
  var rows=[
    ["Risolte al primo tentativo", n(res,1)+" / "+TASKS.length+" ("+Math.round(100*n(res,1)/TASKS.length)+"%)"],
    ["Risolte al secondo tentativo", n(res,2)],
    ["Non risolte", n(res,0)],
    ["Consegne a tocco / col numero", T.length+" / "+N.length]].concat(res.some(function(r){ return r.ct; }) ? [["Tocco dopo il numero: giusto al 1° tentativo", n(res.filter(function(r){ return r.ct; }),1,"h")+" / "+res.filter(function(r){ return r.ct; }).length]] : []);
  var tre=function(l,k){ return n(l,1,k)+" · "+n(l,2,k)+" · "+n(l,0,k); };
  if(T.length&&N.length) rows.push(["A tocco: 1° · 2° · non risolte", tre(T)], ["Col numero: 1° · 2° · non risolte", tre(N)]);
  if(H.length) rows.push(
    ["Aiuto a tocco scelto dopo 1 / 2 errori", n(H,1,"dopo")+" / "+n(H,2,"dopo")],
    ["Aiuto a tocco: 1° · 2° · non risolte", tre(H,"h")],
    ["Aiuto a tocco: omissioni (1° / 2° tentativo)", helpSt[0].om+" / "+helpSt[1].om],
    ["Aiuto a tocco: falsi positivi (1° / 2° tentativo)", helpSt[0].fp+" / "+helpSt[1].fp]);
  if(T.length) rows.push(["1° tentativo: omissioni", tapSt[0].om], ["1° tentativo: falsi positivi", tapSt[0].fp],
    ["2° tentativo: omissioni", tapSt[1].om], ["2° tentativo: falsi positivi", tapSt[1].fp]);
  if(N.length){
    var q=function(k,tot,segno){ return k ? k+" ("+segno+tot+" in tutto)" : 0; };
    [0,1].forEach(function(a){ var c=numSt[a]; rows.push([(a+1)+"° tentativo: totali in eccesso", q(c.piu,c.diPiu,"+")], [(a+1)+"° tentativo: totali in difetto", q(c.meno,c.diMeno,"−")]); });
  }
  if(HIDE) rows.push(["Riletture della consegna", rrTot+" (in "+rrTasks+" consegne su "+TASKS.length+")"]);
  rows.push(["Tempo", clock(Date.now()-tS)]);
  grid.innerHTML=""; taskEl.textContent=""; fb.textContent=""; play.classList.remove("num"); play.classList.remove("choose");
  showEnd(rows, "Livello ${level}. "+(H.length ? "Una consegna risolta con l'aiuto a tocco conta tra le «non risolte»: l'esito dell'aiuto è a parte. " : "")+"Il riepilogo resta solo su questo schermo.", begin);
}
grid.addEventListener("click",function(ev){
  if(!started||cur()!=="tocco"||phase!=="answer") return;
  var d=ev.target.closest&&ev.target.closest(".s"); if(!d) return;
  var k=+d.getAttribute("data-k"); if(has(flagged,k)) return;
  hideText();
  var p=sel.indexOf(k); if(p>=0) sel.splice(p,1); else sel.push(k);
  paint();
});
// tastiera a schermo (al massimo due cifre); nel doppio conteggio si tocca la casella per scegliere quale scrivere
function digit(ch){
  if(!started||cur()!=="numero"||phase!=="answer"||good[fi]) return;
  hideText();
  var v=typed[fi];
  if(ch==="del") typed[fi]=v.slice(0,-1);
  else if(v.length<2) typed[fi]=(v==="0"?"":v)+ch;
  paint();
}
["1","2","3","4","5","6","7","8","9","0","del"].forEach(function(ch){
  var b=document.createElement("button"); b.type="button"; b.className= ch==="del" ? "del" : "k"+ch;
  b.setAttribute("data-d",ch); b.textContent= ch==="del" ? "⌫ Cancella" : ch;
  b.addEventListener("click",function(){ digit(ch); refit(); });
  keys.appendChild(b);
});
document.addEventListener("keydown",function(e){ if(/^[0-9]$/.test(e.key)) digit(e.key); else if(e.key==="Backspace") digit("del"); });
modeBtn.addEventListener("click",function(){
  if(!started) return;
  want = otherMode(want);
  if(untouched()&&want!==mode){ mode=want; newStep(); } else paint();
});
// breve pausa dopo ogni pressione: un doppio tocco sul pulsante non deve confermare e saltare avanti insieme
okBtn.addEventListener("click",function(){
  if(locked||okBtn.disabled) return;
  locked=true; setTimeout(function(){ locked=false; },450);
  if(phase!=="answer") return advance();
  if(cur()==="numero") confirmNumber(); else confirmTouch();
  paint(); refit();
});
// la stessa pausa vale per i due pulsanti di scelta, che compaiono dove c'era «Conferma»
[s1,s2].forEach(function(b,n){ b.addEventListener("click",function(){
  if(locked) return;
  locked=true; setTimeout(function(){ locked=false; },450);
  choose(n+1);
}); });
rereadBtn.addEventListener("click",function(){
  if(!started||txtOn||over()||rrLeft()===0) return;
  txtOn=true; rrTask++; rrTot++; build(); refit();
});
modeBtn.textContent = switchLabel(START);
modeBtn.style.display = SW ? "" : "none";
// le scelte della schermata di avvio valgono per tutta la sessione, anche dopo «Ricomincia»
onStart(function(){
  var g=function(id){ return document.getElementById(id); };
  if(g("oMode")){ CT=g("oMode").value==="contatocca"; START=CT?"numero":g("oMode").value; SW=g("oSw").checked; modeBtn.style.display=SW?"":"none"; HELPOK=g("oHelp").checked; HIDE=g("oIstr").value==="nascosta"; var r=g("oRe").value; RELIM= r==="" ? -1 : Math.max(0,Math.round(Number(r))); }
  begin();
});
onRedraw(build);`
  });
}

function griglieOpenPlayer(){
  if(!state.deck || state.deck.type!=="griglie") return;
  touchPlayerOpen(griglieBuildPlayerHtml(state.deck, state.level));
}
function griglieDownloadPlayer(){
  if(!state.deck || state.deck.type!=="griglie") return;
  touchPlayerDownload(griglieBuildPlayerHtml(state.deck, state.level), "griglie", state.level, GRID_ANSWER_MODES[griglieRispostaValore(state.griglieRisposta)]);
}
