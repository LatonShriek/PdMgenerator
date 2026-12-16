// Costruttore del documento Word del fascicolo (docbuilder.js).
// Spostato da index.html al passo 8 del refactoring, SENZA cambiare il codice (script classico, stesse variabili globali di prima).
/* =========================================================
   FASCICOLO ESERCIZI A CASA — costruttore documento .docx (docbuilder.js)
   ========================================================= */
// ============================================================================
// Costruisce il Document (libreria "docx") a partire dai dati generati da
// engine.js. Isomorfo: buildFascicoloDocument(docx, data, rasterize) — dove
// `docx` è la libreria (require('docx') in Node, window.docx nel browser) e
// `rasterize` è una funzione async (svgString) => Uint8Array PNG.
//
// Ogni misura qui sotto (font, dimensioni cella, larghezza tabella, immagini)
// è stata estratta byte per byte da un fascicolo originale reale di Rodrigo
// (non stimata): pagina A4, margini 1440 twips, titolo Times New Roman 90pt,
// intestazioni Calibri 25pt/15pt, celle griglia Arial 12pt grassetto centrate,
// tabelle prompt/risposta Arial 25pt con righe alte almeno 0.83".
// ============================================================================
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DocBuilder = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const GRID_CELL_W = 752;      // DXA — una colonna della matrice di simboli (originale)
  const LEGEND_CELL_W = 3300;   // DXA — una colonna della legenda sequenze (3 per riga)
  const PROMPT_LABEL_W = 4350;  // DXA — colonna prompt (originale)
  const PROMPT_ANSWER_W = 4125; // DXA — colonna risposta (originale)
  const PROMPT_ROW_H = 1190;    // DXA — altezza minima riga tabella prompt (originale, ~0.83")
  // Altezza di riga delle 3 matrici a piena pagina (25 righe): 25 × 460 DXA + titolo lasciano margine nella pagina.
  const GRID_ROW_H = 460;
  const GRID_SMALL_ROW_H = 480; // DXA — righe delle griglie più piccole (mista, crucipuzzle): altezza fissa, come sopra

  // Frecce più spesse, solo nel documento Word: stessi versi, glifo pieno (il materiale generato non cambia).
  const HEAVY_ARROWS = { '↑': '⬆', '↓': '⬇', '←': '⬅', '→': '⮕', '↗': '⬈', '↖': '⬉', '↘': '⬊', '↙': '⬋', '↔': '⬌', '↕': '⬍' };
  const ARROW_FONT = 'Noto Sans Symbols 2';
  const heavy = (t) => String(t).replace(/[↑↓←→↗↖↘↙↔↕]/g, (a) => HEAVY_ARROWS[a]);
  // Spezza il testo in tratti: frecce, rune e sillabario col loro carattere (con Arial alcuni programmi mostrano
  // quadratini tutti uguali), il resto con quello indicato.
  const SPECIAL_FONTS = [[/[⬆⬇⬅⮕⬈⬉⬊⬋⬌⬍]/, ARROW_FONT], [/[\u16A0-\u16FF]/, 'Noto Sans Runic'], [/[\u1400-\u167F]/, 'Noto Sans Canadian Aboriginal']];
  function textRuns(docx, text, props, arrowSize) {
    return heavy(text).split(/([⬆⬇⬅⮕⬈⬉⬊⬋⬌⬍]+|[\u16A0-\u16FF]+|[\u1400-\u167F]+)/).filter(Boolean).map((part) => {
      const special = SPECIAL_FONTS.find(([re]) => re.test(part));
      const extra = special ? Object.assign({ font: special[1] }, special[1] === ARROW_FONT && arrowSize ? { size: arrowSize } : {}) : {};
      return new docx.TextRun(Object.assign({}, props, { text: part }, extra));
    });
  }

  function thinBorders(docx) {
    const { BorderStyle } = docx;
    const edge = { style: BorderStyle.SINGLE, size: 8, color: '000000' };
    return { top: edge, bottom: edge, left: edge, right: edge, insideHorizontal: edge, insideVertical: edge };
  }

  function symbolGridTable(docx, grid, opts = {}) {
    const { Table, TableRow, TableCell, Paragraph, TextRun, WidthType, VerticalAlign, AlignmentType } = docx;
    // opts.big: le 3 matrici a piena pagina. Restano tabelle modificabili: celle senza margini sopra e sotto e
    // righe da GRID_ROW_H, con margine nella pagina per i programmi (Google Documenti) che allargano le righe
    // quando ripiegano su un carattere più alto per rune, sillabario o frecce.
    const rowHeight = opts.big ? GRID_ROW_H : GRID_SMALL_ROW_H;
    const cellMarg = opts.big ? 0 : 100;
    // opts.highlight: Set di "riga,colonna" da evidenziare — SOLO nel fascicolo delle soluzioni.
    const highlight = opts.highlight || null;
    const rows = grid.map((rowArr, r) => new TableRow({
      height: { value: rowHeight, rule: 'exact' },
      cantSplit: true,
      children: rowArr.map((sym, c) => {
        const isHi = highlight && highlight.has(r + ',' + c);
        return new TableCell({
          width: { size: GRID_CELL_W, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: cellMarg, bottom: cellMarg, left: 60, right: 60 },
          shading: isHi ? { fill: 'FFE9A8' } : undefined,
          children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 0, line: 240, lineRule: 'auto' }, children: textRuns(docx, sym, { size: opts.big ? 28 : 24, bold: true, font: 'Arial', color: isHi ? '8A5A00' : undefined }, opts.big ? 34 : undefined) })],
        });
      }),
    }));
    return new Table({
      rows,
      alignment: AlignmentType.CENTER,
      width: { size: GRID_CELL_W * grid[0].length, type: WidthType.DXA },
      columnWidths: grid[0].map(() => GRID_CELL_W),
      borders: thinBorders(docx),
    });
  }

  // Costruisce l'insieme "riga,colonna" da evidenziare a partire da uno o più elenchi di
  // occorrenze nella forma [[r,c],[r,c],...] (una per match) — usata per le griglie 1-3
  // (un solo bersaglio, `occurrences`), per la griglia mista e per il crucipuzzle italiano
  // (più bersagli/parole, ciascuno con il proprio elenco di celle).
  function highlightSetFrom(occurrenceLists) {
    const set = new Set();
    occurrenceLists.forEach(cellsList => {
      cellsList.forEach(([r, c]) => set.add(r + ',' + c));
    });
    return set;
  }

  // Matrice di simboli come IMMAGINE di dimensioni fisse (SVG -> PNG, come il labirinto). Una tabella di testo
  // cambia altezza a seconda del programma che apre il file (Word, Google Documenti, LibreOffice) e del carattere
  // di ripiego per rune, sillabario e frecce, e le righe in più uscivano dalla pagina. Un'immagine ha sempre la
  // stessa altezza, quindi la matrice resta nella pagina. Il browser disegna comunque tutti i simboli.
  function gridImageSvg(grid, opts = {}) {
    const rows = grid.length, cols = grid[0].length;
    const cw = opts.cellW || 50, ch = opts.cellH || 33, W = cols * cw + 2, H = rows * ch + 2;
    const hi = opts.highlight || null;
    const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let body = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = 1 + c * cw, y = 1 + r * ch, on = hi && hi.has(r + ',' + c);
      body += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" fill="${on ? '#FFE9A8' : '#fff'}" stroke="#000" stroke-width="1"/>`;
      body += `<text x="${x + cw / 2}" y="${y + ch / 2}" text-anchor="middle" dominant-baseline="central" font-family="Arial, 'Noto Sans Symbols 2', 'Segoe UI Symbol', 'Noto Sans Runic', 'Segoe UI Historic', 'Noto Sans Symbols', 'DejaVu Sans', sans-serif" font-size="${Math.round(ch * 0.7)}" font-weight="bold" fill="${on ? '#8A5A00' : '#000'}">${esc(heavy(grid[r][c]))}</text>`;
    }
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`, w: W, h: H };
  }
  async function gridImageParagraph(docx, rasterize, grid, opts) {
    const g = gridImageSvg(grid, opts);
    return imageParagraph(docx, rasterize, g.svg, g.w, g.h);
  }

  function legendTable(docx, sequences, counts) {
    const { Table, TableRow, TableCell, Paragraph, TextRun, WidthType, AlignmentType } = docx;
    const perRow = 3; // 3 per riga: ogni sequenza resta su una sola riga con il carattere più grande possibile
    // Corpo massimo che fa stare la sequenza (ed eventuale conteggio) su UNA riga della cella: la larghezza dipende
    // dai simboli (le cifre sono strette, forme, frecce e sillabario larghi).
    const symEm = (ch) => /[0-9]/.test(ch) ? 0.57 : /[A-Z]/.test(ch) ? 0.75 : /[А-Я]/.test(ch) ? 0.9 : /[\u16A0-\u16FF]/.test(ch) ? 0.75 : /[\u1400-\u167F\u2190-\u21FF<>\u2282\u2283\u22C0-\u22C3]/.test(ch) ? 0.9 : 1.05;
    const ems = Math.max(...sequences.map(q => q.reduce((a, ch) => a + symEm(ch), 0) + (q.length - 1) * 0.29)) + (counts ? 2 : 0);
    const size = 2 * Math.floor(Math.min(32, (LEGEND_CELL_W / 20 - 14) / ems));
    const rowsData = [];
    const countsRowsData = [];
    for (let i = 0; i < sequences.length; i += perRow) {
      rowsData.push(sequences.slice(i, i + perRow));
      if (counts) countsRowsData.push(counts.slice(i, i + perRow));
    }
    const rows = rowsData.map((rowArr, ri) => {
      const cells = rowArr.map((seq, ci) => {
        // Nel fascicolo delle soluzioni il conteggio va accanto a ogni sequenza (stesso
        // dato già mostrato nell'anteprima a schermo con "Mostra risposta"), mai nel
        // fascicolo bianco destinato al paziente.
        const text = counts ? `${seq.join(' ')} (${countsRowsData[ri][ci]})` : seq.join(' ');
        return new TableCell({
          width: { size: LEGEND_CELL_W, type: WidthType.DXA },
          margins: { top: 100, bottom: 100, left: 40, right: 40 },
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: textRuns(docx, text, { bold: true, size, font: 'Arial' }) })],
        });
      });
      while (cells.length < perRow) cells.push(new TableCell({ width: { size: LEGEND_CELL_W, type: WidthType.DXA }, children: [new Paragraph({ children: [] })] }));
      return new TableRow({ children: cells });
    });
    return new Table({ rows, alignment: AlignmentType.CENTER, width: { size: LEGEND_CELL_W * perRow, type: WidthType.DXA }, columnWidths: Array(perRow).fill(LEGEND_CELL_W), borders: thinBorders(docx) });
  }

  function promptAnswerTable(docx, prompts, answers, opts = {}) {
    const { Table, TableRow, TableCell, Paragraph, TextRun, WidthType, AlignmentType, VerticalAlign } = docx;
    // opts (blocco lessicale): consegne lunghe ("seconda lettera «R», penultima «V»") con carattere più
    // piccolo, colonna del testo più larga e righe meno alte, così le 10 righe stanno in UNA pagina
    // (prima andavano a capo su 3 righe e le ultime finivano nella pagina successiva).
    const labelW = opts.labelW || PROMPT_LABEL_W, answerW = opts.answerW || PROMPT_ANSWER_W;
    const rowH = opts.rowH || PROMPT_ROW_H, promptSize = opts.fontSize || 50;
    const rows = prompts.map((pr, i) => new TableRow({
      height: { value: rowH, rule: 'atLeast' },
      cantSplit: true,
      children: [
        new TableCell({
          width: { size: labelW, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
          children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: String(pr), bold: true, size: promptSize, font: 'Arial' })] })],
        }),
        new TableCell({
          width: { size: answerW, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
          // Nel fascicolo bianco la cella resta vuota (spazio per la risposta del
          // paziente); nel fascicolo delle soluzioni riporta la risposta corretta,
          // quando ne esiste una univoca (anagrammi, calcolo — non i prompt aperti
          // come categorie o accesso lessicale, per cui non c'è un'unica risposta giusta).
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: (answers && answers[i] != null)
              ? [new TextRun({ text: String(answers[i]), bold: true, italics: true, size: 44, font: 'Arial', color: '2F6F63' })]
              : [new TextRun({ text: '' })]
          })],
        }),
      ],
    }));
    return new Table({ rows, alignment: AlignmentType.CENTER, width: { size: labelW + answerW, type: WidthType.DXA }, columnWidths: [labelW, answerW], borders: thinBorders(docx) });
  }

  // Larghezza (in em) stimata per eccesso di un testo in Arial grassetto.
  const textEms = (t) => [...String(t)].reduce((a, ch) => a + (ch === ' ' ? 0.29 : /[0-9]/.test(ch) ? 0.57 : /[A-ZÀ-Ü«»+]/.test(ch) ? 0.72 : /[il.,'’\-]/.test(ch) ? 0.34 : 0.62), 0);
  // Righe dell'accesso lessicale scritte in breve (la posizione è già detta nel titolo): così restano su una riga,
  // si leggono grandi e la colonna di destra è larga. Solo nel Word: il materiale generato non cambia.
  const shortPrompt = (t) => String(t)
    .replace(/^(Lettera iniziale|iniziale) /, '1ª ').replace(/^[Ss]econda lettera /, '2ª ').replace(/^[Tt]erza lettera /, '3ª ')
    .replace(', categoria: ', ' – ').replace(/, (\d+ lettere)$/, ' – $1');
  // Colonna del testo larga quanto basta perché ogni consegna resti su UNA riga, tutto il resto alla risposta.
  function oneLineLayout(prompts, { maxSize, maxLabelW, minLabelW, tableW }) {
    const ems = Math.max(...prompts.map(textEms));
    const size = Math.min(maxSize, Math.floor((maxLabelW - 260) / 20 / ems * 2));   // half-points
    const labelW = Math.max(minLabelW, Math.ceil(ems * size / 2 * 20 + 260));
    return { fontSize: size, labelW, answerW: tableW - labelW };
  }

  // Intestazione di sezione: un solo paragrafo centrato, titolo in Calibri 25pt
  // grassetto + un a-capo naturale (spazio finale forza il wrap) + eventuale
  // sottotitolo Calibri 15pt grassetto — fedele all'originale (due dimensioni
  // di font nello stesso paragrafo, non due paragrafi separati).
  // Larghezza utile della pagina A4 (11906 DXA totali − 1440 DXA di margine per lato).
  const PAGE_MARGIN = 1000;
  const PAGE_USABLE_W = 11906 - PAGE_MARGIN * 2;

  // Dimensione UNICA del titolo di sezione, uguale in ogni pagina del fascicolo.
  // Prima il titolo si restringeva (da 25pt fino a 13pt) in base alla lunghezza del testo
  // per restare su una riga sola, con il risultato che pagine diverse avevano titoli di
  // grandezza visibilmente diversa (segnalato da Rodrigo). Ora la dimensione è una sola
  // costante: 18pt, scelta perché il titolo più critico — quello delle 3 griglie a piena
  // pagina, con bersaglio di 4-6 caratteri anche cirillici/sillabici — sta su una riga
  // sola (verificato renderizzando il documento vero). I titoli lunghi delle altre pagine
  // (crucipuzzle, categorie) vanno a capo su due righe senza ridurre il carattere: lì la
  // pagina ha spazio a sufficienza.
  const HEADING_SIZE = 36; // half-points → 18pt

  // Intestazione di sezione: un solo paragrafo centrato, titolo in Calibri
  // grassetto (dimensione unica HEADING_SIZE, uguale in tutte le pagine) + un
  // a-capo naturale + eventuale sottotitolo Calibri 15pt grassetto.
  function heading(docx, text, subtitle) {
    const { Paragraph, TextRun, AlignmentType } = docx;
    const runs = textRuns(docx, text + ' ', { bold: true, size: HEADING_SIZE, font: 'Calibri' });
    if (subtitle) runs.push(new TextRun({ text: subtitle, bold: true, size: 26, font: 'Calibri', break: 1 }));
    // pageBreakBefore: true su OGNI intestazione — un esercizio per pagina, come
    // nell'originale (dove il titolo occupa la prima pagina da solo e ogni
    // "Cerchiare...", "Risolvere...", ecc. comincia sempre su una pagina nuova).
    return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 240, after: 160 }, pageBreakBefore: true, children: runs });
  }

  function pageBreak(docx) {
    const { Paragraph, PageBreak } = docx;
    return new Paragraph({ children: [new PageBreak()] });
  }

  async function imageParagraph(docx, rasterize, svgString, widthPx, heightPx) {
    const { Paragraph, ImageRun, AlignmentType } = docx;
    const png = await rasterize(svgString);
    return new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new ImageRun({ data: png, type: 'png', transformation: { width: widthPx, height: heightPx } })],
    });
  }

  async function buildFascicoloDocument(docx, data, rasterize, engine, withSolutions) {
    const { Document, Paragraph, TextRun, AlignmentType } = docx;
    const children = [];
    const p = data.params;

    // Paragrafo di soluzione: stessa informazione già mostrata nell'anteprima a schermo
    // con "Mostra risposta" (occorrenze, ordine corretto...), qui in corsivo/verde sotto
    // l'esercizio corrispondente — presente SOLO nel fascicolo gemello delle soluzioni,
    // mai in quello bianco per il paziente.
    function solutionParagraph(text, size) {
      return new Paragraph({ spacing: { before: 80 }, keepLines: true, children: [new TextRun({ text, italics: true, bold: true, size: size || 22, font: 'Calibri', color: '2F6F63' })] });
    }

    // Titolo: Times New Roman 90pt centrato, come nell'originale — occupa la
    // prima pagina quasi per intero, il primo esercizio comincia da solo.
    children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Fascicolo ${data.week}`, size: 180, font: 'Times New Roman' })] }));
    children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: `${data.week}°settimana${withSolutions ? ' — soluzioni' : ''}`, size: 180, font: 'Times New Roman' })] }));

    // 1-3: griglie ricerca-sequenza singola — 25 righe × 12 colonne come l'originale.
    // Nel fascicolo delle soluzioni le celle delle occorrenze sono evidenziate
    // direttamente nella griglia, non solo contate.
    for (const g of data.grids) {
      children.push(heading(docx, `Cerchiare e contare tutte le sequenze ${g.target.join('')}`, '(orizzontale: da sinistra a destra; verticale: dall’alto in basso)'));
      children.push(symbolGridTable(docx, g.grid, { big: true, highlight: withSolutions ? highlightSetFrom(g.occurrences) : null }));
      if (withSolutions) children.push(solutionParagraph(`Soluzione: ${g.count} occorrenze (${g.countH} orizzontali, ${g.countV} verticali) — evidenziate in griglia.`));
    }

    // 4: griglia multi-bersaglio (16 righe, volutamente più piccola) + legenda. Nelle
    // soluzioni, oltre al conteggio in legenda, le celle di ogni occorrenza sono
    // evidenziate direttamente in griglia (tutti i bersagli con lo stesso colore: la
    // legenda sotto dice già quale sequenza conta quanto).
    children.push(heading(docx, 'Cerchiare tutte le sequenze indicate', '(orizzontale: da sinistra a destra; verticale: dall’alto in basso; obliquo: dall’alto in basso, verso destra o verso sinistra. 12 sequenze da trovare)'));
    children.push(await gridImageParagraph(docx, rasterize, data.multi.grid, { highlight: withSolutions ? highlightSetFrom(data.multi.positions.flat()) : null }));
    children.push(new Paragraph({ spacing: { before: 160 }, children: [] }));
    children.push(legendTable(docx, data.multi.targets, withSolutions ? data.multi.counts : null));

    // 5: crucipuzzle italiano a ricerca libera — a differenza della griglia mista qui
    // NON c'è alcun elenco bersaglio nel fascicolo bianco: il paziente cerca da solo
    // parole italiane di senso compiuto, in tutte le direzioni e in entrambi i versi.
    // Nel fascicolo delle soluzioni si evidenziano TUTTE le parole realmente presenti
    // (quelle piazzate di proposito e le eventuali extra comparse per caso nel rumore
    // di fondo), non solo quelle piazzate — "tutte le potenziali", come richiesto — con
    // il relativo elenco sotto la griglia.
    children.push(heading(docx, 'Cerca nella griglia tutte le parole italiane di senso compiuto che riesci a trovare',
      `(almeno ${data.crucipuzzle.minWordsToFind}. Orizzontale: da sinistra a destra e da destra a sinistra; verticale: dall’alto in basso e dal basso in alto; obliquo: dall’alto in basso e dal basso in alto, verso destra e verso sinistra)`));
    children.push(symbolGridTable(docx, data.crucipuzzle.grid, { highlight: withSolutions ? highlightSetFrom(data.crucipuzzle.foundWords.map(f => f.cells)) : null }));
    if (withSolutions) {
      // Stesso trattamento dell'anteprima a schermo: una parola corta trovata due volte in
      // griglia (frequente, es. "ORO") compare una sola volta con il conteggio, non ripetuta.
      const wordCounts = {};
      data.crucipuzzle.foundWords.forEach(f => { wordCounts[f.word] = (wordCounts[f.word] || 0) + 1; });
      const wordList = Object.keys(wordCounts).sort().map(w => wordCounts[w] > 1 ? `${w} (×${wordCounts[w]})` : w).join(', ');
      children.push(solutionParagraph(`Parole presenti in griglia (${data.crucipuzzle.foundWords.length}): ${wordList}.`));
    }

    // 6: sequenziamento + immagine (quasi a piena pagina, come l'originale)
    const seqTitle = engine.sequencingInstructionText(data.sequencing.mode);
    children.push(heading(docx, seqTitle));
    const seqSvg = engine.renderSequencingSVG(data.sequencing);
    // Immagine ridotta di circa l'8% rispetto all'originale (586×845 → 540×779): il titolo di
    // questa pagina può occupare 3 righe e, alla dimensione unica dei titoli, con l'immagine a
    // piena pagina l'ultima riga di cerchi finiva su una pagina a parte (verificato con
    // LibreOffice su tutte le 12 settimane).
    // Nel fascicolo delle soluzioni l'immagine è più piccola (78%): sotto c'è l'ordine corretto e deve
    // restare nella stessa pagina.
    children.push(await imageParagraph(docx, rasterize, seqSvg, withSolutions ? 421 : 540, withSolutions ? 608 : 779));
    if (withSolutions) children.push(solutionParagraph(`Ordine corretto: ${data.sequencing.order.join(' → ')}`, 20));

    // 7: labirinto + immagine (dimensione di stampa come l'originale; la
    // difficoltà reale è nel numero di celle, deciso da weekParams). Nel fascicolo
    // delle soluzioni il percorso risolto è disegnato direttamente nell'immagine
    // (stesso motore SVG usato dall'anteprima a schermo con "Mostra risposta").
    children.push(heading(docx, 'Risolvere il labirinto'));
    const mazeSvg = engine.renderMazeSVG(data.maze, 24, !!withSolutions);
    const mazeAspect = (data.maze.cols * 24 + 80) / (data.maze.rows * 24 + 140);
    const mazeWidth = 602;
    children.push(await imageParagraph(docx, rasterize, mazeSvg, mazeWidth, Math.round(mazeWidth / mazeAspect)));

    // 8: accesso lessicale — un solo blocco unificato, qualunque sia lo schema di
    // questa settimana (iniziale, posizione, congiunte/disgiunte, o combinazione a due
    // vincoli lettera+categoria / lettera+lunghezza / categoria+lunghezza). Prompt
    // aperto, senza un'unica risposta corretta: nessuna soluzione da riportare, in
    // nessuno dei due fascicoli — come nell'anteprima a schermo.
    children.push(heading(docx, data.lexicalBlock.label));
    const lexical = data.lexicalBlock.prompts.map(shortPrompt);
    children.push(promptAnswerTable(docx, lexical, null, Object.assign(oneLineLayout(lexical, { maxSize: data.lexicalBlock.prompts.length > 8 ? 32 : 50, maxLabelW: 5200, minLabelW: 2000, tableW: PAGE_USABLE_W }),
      data.lexicalBlock.prompts.length > 8 ? { rowH: 900 } : {})));

    // 9: accesso lessicale per categoria — prompt aperto, stesso discorso di sopra. Se
    // questa parte è stata rigenerata singolarmente a un livello diverso da quello globale
    // del fascicolo, "almeno N parole" segue quel livello (data.categoriesMinWords),
    // non quello globale (p.categoryMinWords) — stessa logica dell'anteprima a schermo.
    children.push(heading(docx, `Scrivere parole che appartengano alle categorie (almeno ${data.categoriesMinWords ?? p.categoryMinWords})`));
    children.push(promptAnswerTable(docx, data.categories));

    // 11: anagrammi — la soluzione va SOLO nel fascicolo gemello delle soluzioni,
    // mai in quello bianco.
    children.push(heading(docx, 'Risolvere i seguenti anagrammi'));
    children.push(promptAnswerTable(docx, data.anagrams.map(a => a.scrambled), withSolutions ? data.anagrams.map(a => a.solution) : null));

    // 12: calcolo — stessa logica.
    children.push(heading(docx, 'Calcolare il risultato'));
    children.push(promptAnswerTable(docx, data.calc.map(c => c.expression), withSolutions ? data.calc.map(c => String(c.result)) : null,
      oneLineLayout(data.calc.map(c => c.expression), { maxSize: 50, maxLabelW: 7900, minLabelW: 7900, tableW: PAGE_USABLE_W })));

    return new Document({
      sections: [{
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN } } },
        children,
      }],
    });
  }

  return { buildFascicoloDocument };
});

