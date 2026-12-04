# Risposte dei pazienti (modalità operatore)

*Parte della documentazione di PdM CDCD: indice in [README.md](../README.md). Aggiunto al passo 20 (2 dic 2026), richiesta di Rodrigo.*

## A cosa serve

Nei gruppi da 6-8 pazienti il terapista vuole sapere **chi ha risposto bene e chi no**, senza trascrivere a mano alla fine. Il pannello «Risposte dei pazienti» (barra laterale, sotto la Progressione) è la **modalità operatore**: l'operatore segna l'esito di ogni paziente, quesito per quesito.

È la prima di due fasi. La seconda (risposta dallo smartphone con QR code, e tablet per chi non ha il telefono) **non è ancora fatta**: userà lo stesso pannello come punto di arrivo delle risposte.

## Come si usa

1. Inserire il nome (o il numero) del gruppo: le risposte si registrano per gruppo.
2. Scegliere quanti sono i pazienti (1-12, predefinito 6) e premere **Inizia la seduta**. La seduta è legata all'esercizio e al livello a schermo in quel momento.
3. Per ogni quesito, per ciascun paziente: **✔** (giusto) o **✘** (sbagliato). Un secondo tocco sullo stesso pulsante toglie l'esito.
4. Nelle **Griglie**, quando la consegna attiva ha come risposta un numero solo (conteggio semplice), compare anche un campo: si digita il numero detto dal paziente e si preme Invio. L'app confronta con la risposta giusta, mette ✔ o ✘ da sola e passa al paziente successivo. Si può sempre correggere coi pulsanti. Se «Mostra risposta» è attivo, il pannello scrive anche la risposta attesa.
5. **+ Nuovo quesito** (attivo solo quando l'ultimo non è vuoto) aggiunge un quesito; ◀ ▶ permettono di tornare a correggere i precedenti.
6. Il riepilogo (✔ ✘ e % per paziente, % di gruppo) si aggiorna da solo.
7. **Riporta la % del gruppo nella progressione** scrive la % nel campo del riquadro «Progressione del gruppo» (poi si preme *Registra* lì). Funziona solo se a schermo c'è lo stesso esercizio e livello della seduta, altrimenti avvisa.
8. **Chiudi la seduta e salva** mette la seduta nel registro (ultime 5 visibili, 60 ricordate). Una seduta senza nessun esito non lascia tracce. **Butta via questa seduta** la cancella (chiede conferma).

Esercizi a risposta a voce (Inversione e riordino, Categorie, Analogie, Accesso lessicale…): nessun campo numero, solo ✔/✘ a mano. Serie alternate: per ora un solo dato a fine serie (vedi sotto). Nel Fascicolo il pannello non compare.

## Cosa non fa (ancora)

- **Serie attentive alternate**: gli stimoli passano troppo in fretta per segnarli a mano con più pazienti. Per ora si segna un esito per paziente a fine serie (es. giusto/sbagliato complessivo). Una versione con due tasti sul telefono è un'idea per la fase 2, solo per le regole compatibili.
- **Inversione e riordino**: risposta a voce, quindi solo ✔/✘ dell'operatore (di proposito: far toccare le sillabe sul telefono cambierebbe ciò che l'esercizio misura).

## Privacy e dove stanno i dati

- Ogni paziente è solo un **numero** (1, 2, 3…, con un colore per riconoscerlo): nessun nome, in nessun punto. La corrispondenza numero ↔ persona la tiene l'operatore fuori dall'app.
- I dati stanno **solo nel browser di questo dispositivo** (`localStorage`, chiave `pdm_pazienti::<gruppo>`). **Non vanno online** (niente Firestore) e **non entrano nella copia di sicurezza**: scelta voluta, perché sono dati clinici individuali. Conseguenza: cancellare i dati del browser li cancella, e non si leggono da un altro computer. Se servirà, si decide con calma (copia nel file di sicurezza o online) prima di farlo.
- Il pannello legge e scrive solo questa chiave; il file importato o salvato è trattato come dato non fidato (`PdmPazienti.sanitize`).

## Dove sta il codice

| File | Cosa contiene |
|---|---|
| `js/pazienti/pazienti.js` | Logica pura (UMD, niente pagina): sedute, esiti, controllo del numero, riepilogo, chiusura, lettura/scrittura ripulita. Provata da `tests/pazienti.test.js` |
| `js/pazienti/pazienti-ui.js` | Il pannello (script classico). Si ridisegna dal gancio in `renderProgressPanel` (`js/progression.js`, come il pannello del Passaggio livelli) |
| `css/style.css` (in coda) | Stile del pannello, solo a schermo; pulsanti più grandi su telefono e schermi a tocco |
| `index.html` | `#pazientiPanel` e i due tag script; la banda rossa controlla `PdmPazienti` e `renderPazientiPanel` |
| `tests/pazienti-browser.js` | Prova in browser: seduta, controllo automatico, correzioni, persistenza, riporto della %, esercizi a voce, Fascicolo, privacy, telefono |

**Perché gli esiti si aggiornano «sul posto»**: toccando ✔ subito dopo aver scritto in un campo, un ridisegno del pannello tra la pressione e il rilascio farebbe perdere il tocco (succede soprattutto su iPad/Safari). Il pannello quindi ricostruisce tutto solo quando cambia la struttura (nuovo quesito, inizio/chiusura seduta) e per il resto aggiorna i pulsanti già presenti (`pazRefreshLive`).

## Limiti noti

- **Non provato su un tablet vero né su Safari**, solo Chromium (computer e telefono simulato). Da guardare su iPad.
- Il controllo automatico del numero vale solo per le Griglie con consegna di conteggio semplice; le altre consegne (es. «3 e 5», «riga 2», confronti) si segnano a mano.
- La seduta è legata a un esercizio e a un livello: per un altro esercizio si chiude e se ne inizia un'altra.
