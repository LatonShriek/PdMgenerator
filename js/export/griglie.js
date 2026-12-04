// Esportazione PowerPoint — Griglie-Conteggio.
// Spostato da index.html al passo 5 del refactoring, SENZA cambiare il codice.
// Script classico: si carica da index.html e usa le stesse variabili globali di prima.
// Provato con tests/golden-browser.js (materiale e schermata prima e dopo identici) e con la prova in browser della copia di sicurezza.

function exportGriglie(deck, level){
  const p = new PptxGenJS();
  p.layout = "LAYOUT_4x3"; // 10x7.5in — come gli originali, non widescreen (causa della distorsione)
  const SLIDE_W=10, SLIDE_H=7.5;
  // Modalità «una slide per regola»: per ogni regola, istruzione da sola → griglia completa (senza istruzione, il paziente deve ricordarla)
  // → soluzione (celle corrette lasciate in evidenza, le altre sbiadite, risposta numerica in basso). Di norma spenta: si attiva dalla barra laterale.
  const perRule = state.griglieSlidePerRegola === true;
  const BAND = 1.0; // fascia in basso riservata alla risposta (sempre lasciata libera in questa modalità, così le due griglie sono identiche)
  deck.slides.forEach((s)=>{
    if(perRule){ exportGriglieRules(p, s, SLIDE_W, SLIDE_H, BAND); return; }
    // Una sola slide, una sola griglia — le regole valide (fino a una decina) vanno
    // tutte nel commento, in forma essenziale, esattamente come nei file originali.
    const slide = p.addSlide();
    slide.background = {color:"FFFFFF"};
    // Regole raggruppate 3 per riga invece di una per riga: da fino a 10 righe
    // a non più di 4, per essere leggibili a colpo d'occhio durante la seduta
    // invece che come un lungo elenco verticale (richiesta di Rodrigo).
    const items = s.rules.map((x,i)=>`${i+1}) ${gridRuleLabel(x).replace(/\.$/,"")}`);
    const perLine = 2;
    const groupedLines = [];
    for(let i=0;i<items.length;i+=perLine) groupedLines.push(items.slice(i,i+perLine).join("   |   "));
    slide.addNotes(`Regole valide su questa griglia (semplice → complessa):\n${groupedLines.join("\n")}`);

    // Cerchi (non rettangoli) dimensionati per riempire la slide 10x7.5" quasi per intero:
    // il passo è il massimo che entra su entrambi gli assi (dimensione EFFETTIVA di questa
    // griglia, s.rows×s.cols — cresce col livello, vedi gridRowsForLevel/gridColsForLevel),
    // il diametro è il 96% del passo (margine minimo, cerchi quasi a contatto).
    const cols = s.cols, rows = s.rows;
    const L = GRID_PPT_NUM;
    const PITCH = Math.min((SLIDE_W-L)/cols, (SLIDE_H-L)/rows);
    const CIRCLE = PITCH*0.96;
    const gridW = (cols-1)*PITCH + CIRCLE, gridH = (rows-1)*PITCH + CIRCLE;
    const marginX = L + (SLIDE_W - L - gridW)/2, marginY = L + (SLIDE_H - L - gridH)/2;
    drawGriglieNumbers(slide, rows, cols, marginX, marginY, PITCH, CIRCLE);
    const fontSize = Math.round(CIRCLE*46);
    const lineWidth = Math.max(4, Math.round(CIRCLE*5.45));
    s.cells.forEach(c=>{
      const bgHex = c.fill ? hexNoHash(colorHex(c.fill)) : "FFFFFF";
      const borderHex = c.border ? hexNoHash(colorHex(c.border)) : "000000";
      const symHex = c.symColor ? hexNoHash(colorHex(c.symColor)) : "101010";
      const shapeDef = GRID_SHAPES[c.sym];
      if(shapeDef){
        // Forme geometriche: cerchio della cella (senza testo) + forma vera disegnata sopra, non un carattere.
        // Il rombo è un rombo vero (largo 0,62 dell'altezza), non un quadrato ruotato; le forme vuote hanno il
        // contorno spesso, così il loro colore si vede bene. Misure: stessa logica del testo (piccolo = 0,42×).
        const cx = marginX + c.col*PITCH + CIRCLE/2, cy = marginY + c.row*PITCH + CIRCLE/2;
        slide.addShape(p.ShapeType.ellipse, {
          x: cx - CIRCLE/2, y: cy - CIRCLE/2, w:CIRCLE, h:CIRCLE,
          fill:{color:bgHex}, line:{color:borderHex, width:lineWidth, dashType:({tratteggiato:"dash", puntinato:"sysDot"})[c.bStyle] || "solid"}
        });
        const B = CIRCLE * 0.66 * (c.size==="piccolo" ? 0.42 : 1);   // lato della scatola che contiene la forma
        const strokePt = Math.max(2, Math.round(B*72*0.15));
        const g = { circle:{w:B*0.86,h:B*0.86}, square:{w:B*0.8,h:B*0.8}, triUp:{w:B*0.9,h:B*0.8}, triDown:{w:B*0.9,h:B*0.8},
                    rhombus:{w:B*0.62,h:B*0.9}, star:{w:B*1.0,h:B*1.0} }[shapeDef.geo];
        const type = { circle:p.ShapeType.ellipse, square:p.ShapeType.rect, triUp:p.ShapeType.triangle, triDown:p.ShapeType.triangle,
                       rhombus:p.ShapeType.diamond, star:p.ShapeType.star5 }[shapeDef.geo];
        const opts = { x: cx - g.w/2, y: cy - g.h/2 + (shapeDef.geo==="star" ? B*0.03 : 0), w:g.w, h:g.h,
                       line:{color:symHex, width: shapeDef.filled ? 1 : strokePt} };
        if(shapeDef.filled) opts.fill = {color:symHex};
        if(shapeDef.geo==="triDown") opts.rotate = 180;
        slide.addShape(type, opts);
        return;
      }
      slide.addText(c.sym, {
        shape: "ellipse",
        x: marginX + c.col*PITCH, y: marginY + c.row*PITCH, w:CIRCLE, h:CIRCLE,
        align:"center", valign:"middle", fontSize: c.size==="piccolo" ? Math.round(fontSize*0.42) : fontSize, bold:true, // grande = misura piena, piccolo = 0,42× (era 0,6×: differenza poco evidente)
        color:symHex,
        fill:{color:bgHex}, line:{color:borderHex, width:lineWidth, dashType:({tratteggiato:"dash", puntinato:"sysDot"})[c.bStyle] || "solid"},
        isTextBox:true
      });
    });
  });
  return p.writeFile({fileName:exportFileName("griglie", level, "pptx")});
}

// Numeri di colonna (sopra) e di riga (a sinistra): sono quelli citati nelle consegne. `L` = spazio riservato ai numeri.
const GRID_PPT_NUM = 0.34;
function drawGriglieNumbers(slide, rows, cols, marginX, marginY, PITCH, CIRCLE){
  const L = GRID_PPT_NUM, opts = { align:"center", valign:"middle", fontSize:16, bold:true, color:"5A6B65", margin:0 };
  for(let c=0;c<cols;c++) slide.addText(String(c+1), Object.assign({ x:marginX + c*PITCH, y:marginY-L, w:CIRCLE, h:L }, opts));
  for(let r=0;r<rows;r++) slide.addText(String(r+1), Object.assign({ x:marginX-L, y:marginY + r*PITCH, w:L, h:CIRCLE }, opts));
}

// Disegna la griglia di una slide. `solution` = regola di cui evidenziare le celle corrette (le altre vengono sbiadite), oppure null.
function drawGriglieGrid(p, slide, s, SLIDE_W, areaH, solution){
  const cols = s.cols, rows = s.rows;
  const L = GRID_PPT_NUM;
  const PITCH = Math.min((SLIDE_W-L)/cols, (areaH-L)/rows);
  const CIRCLE = PITCH*0.96;
  const gridW = (cols-1)*PITCH + CIRCLE, gridH = (rows-1)*PITCH + CIRCLE;
  const marginX = L + (SLIDE_W - L - gridW)/2, marginY = L + (areaH - L - gridH)/2;
  drawGriglieNumbers(slide, rows, cols, marginX, marginY, PITCH, CIRCLE);
  const fontSize = Math.round(CIRCLE*46);
  const lineWidth = Math.max(4, Math.round(CIRCLE*5.45));
  s.cells.forEach(c=>{
    const bgHex = c.fill ? hexNoHash(colorHex(c.fill)) : "FFFFFF";
    const borderHex = c.border ? hexNoHash(colorHex(c.border)) : "000000";
    const symHex = c.symColor ? hexNoHash(colorHex(c.symColor)) : "101010";
    const dash = ({tratteggiato:"dash", puntinato:"sysDot"})[c.bStyle] || "solid";
    const cx = marginX + c.col*PITCH + CIRCLE/2, cy = marginY + c.row*PITCH + CIRCLE/2;
    const shapeDef = GRID_SHAPES[c.sym];
    if(shapeDef){
      slide.addShape(p.ShapeType.ellipse, { x:cx-CIRCLE/2, y:cy-CIRCLE/2, w:CIRCLE, h:CIRCLE, fill:{color:bgHex}, line:{color:borderHex, width:lineWidth, dashType:dash} });
      const B = CIRCLE * 0.66 * (c.size==="piccolo" ? 0.42 : 1);
      const strokePt = Math.max(2, Math.round(B*72*0.15));
      const g = { circle:{w:B*0.86,h:B*0.86}, square:{w:B*0.8,h:B*0.8}, triUp:{w:B*0.9,h:B*0.8}, triDown:{w:B*0.9,h:B*0.8},
                  rhombus:{w:B*0.62,h:B*0.9}, star:{w:B*1.0,h:B*1.0} }[shapeDef.geo];
      const type = { circle:p.ShapeType.ellipse, square:p.ShapeType.rect, triUp:p.ShapeType.triangle, triDown:p.ShapeType.triangle,
                     rhombus:p.ShapeType.diamond, star:p.ShapeType.star5 }[shapeDef.geo];
      const opts = { x:cx-g.w/2, y:cy-g.h/2 + (shapeDef.geo==="star" ? B*0.03 : 0), w:g.w, h:g.h, line:{color:symHex, width: shapeDef.filled ? 1 : strokePt} };
      if(shapeDef.filled) opts.fill = {color:symHex};
      if(shapeDef.geo==="triDown") opts.rotate = 180;
      slide.addShape(type, opts);
    } else {
      slide.addText(c.sym, {
        shape:"ellipse", x:cx-CIRCLE/2, y:cy-CIRCLE/2, w:CIRCLE, h:CIRCLE, align:"center", valign:"middle",
        fontSize: c.size==="piccolo" ? Math.round(fontSize*0.42) : fontSize, bold:true, color:symHex,
        fill:{color:bgHex}, line:{color:borderHex, width:lineWidth, dashType:dash}, isTextBox:true
      });
    }
    // Soluzione: nessun anello (le griglie hanno già bordi colorati, anche rossi, che si confonderebbero): le celle corrette restano
    // esattamente com'erano, tutte le altre sono coperte da un velo bianco quasi opaco e si intravedono appena (si capisce dove stavano).
    if(solution && !solution.matches(c)){
      slide.addShape(p.ShapeType.ellipse, { x:cx-CIRCLE/2-0.04, y:cy-CIRCLE/2-0.04, w:CIRCLE+0.08, h:CIRCLE+0.08, fill:{color:"FFFFFF", transparency:6}, line:{color:"FFFFFF", width:2} });
    }
  });
}

function exportGriglieRules(p, s, SLIDE_W, SLIDE_H, BAND){
  const areaH = SLIDE_H - BAND;
  s.rules.forEach((r,i)=>{
    const tot = s.rules.length;
    // 1) istruzione da sola
    const a = p.addSlide(); a.background = {color:"FFFFFF"};
    a.addNotes(`Regola ${i+1}/${tot} (istruzione). Poi: griglia completa, poi soluzione.`);
    a.addText(r.text, { x:0.6, y:1.2, w:SLIDE_W-1.2, h:SLIDE_H-2.4, align:"center", valign:"middle", fontSize:40, bold:true, color:"101010" });
    // campione dello stile del bordo nominato nella consegna (stesso tratto delle celle della griglia)
    const samples = [["a trattini","dash"],["a puntini","sysDot"]].filter(x=>r.text.includes(x[0]));
    samples.forEach(([label,dash],k)=>{
      const x = SLIDE_W/2 - samples.length*1.25 + k*2.5, y = SLIDE_H-1.6;
      a.addShape(p.ShapeType.ellipse, { x:x+0.15, y, w:0.7, h:0.7, fill:{color:"FFFFFF"}, line:{color:"101010", width:5, dashType:dash} });
      a.addText(label, { x:x+0.95, y, w:1.5, h:0.7, valign:"middle", fontSize:18, color:"101010", margin:0 });
    });
    a.addText(`${i+1} / ${tot}`, { x:SLIDE_W-1.8, y:SLIDE_H-0.8, w:1.5, h:0.5, align:"right", fontSize:16, color:"888888" });
    // 2) griglia completa, senza istruzione né indicazioni
    const b = p.addSlide(); b.background = {color:"FFFFFF"};
    b.addNotes(`Regola ${i+1}/${tot}: ${r.text}\n(il paziente deve ricordare l'istruzione: non è sulla slide)`);
    drawGriglieGrid(p, b, s, SLIDE_W, areaH, null);
    // 3) soluzione: celle corrette lasciate in evidenza + risposta numerica
    const c = p.addSlide(); c.background = {color:"FFFFFF"};
    const ans = r.answer || (r.count + " elementi");
    c.addNotes(`Regola ${i+1}/${tot}: ${r.text}\nRisposta: ${ans}`);
    drawGriglieGrid(p, c, s, SLIDE_W, areaH, r);
    c.addText(`Risposta: ${ans}`, { x:0.3, y:SLIDE_H-BAND, w:SLIDE_W-0.6, h:BAND-0.1, align:"center", valign:"middle", fontSize:32, bold:true, color:"B01212" });
  });
}