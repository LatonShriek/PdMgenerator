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
- Le sedute si salvano **nel browser** (`localStorage`, chiave `pdm_pazienti::<gruppo>`) e, se Firebase è collegato, **anche online** su Firestore (fase 2, vedi sotto). Restano lì **finché l'operatore preme «Fine percorso»**, che cancella tutto del gruppo (browser e Firebase). **Non entrano nella copia di sicurezza** (scelta voluta: sono dati clinici individuali).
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

## Fase 2: risposte dal telefono (QR code) e salvataggio online

**Come si usa**: nel pannello, «📱 Risposte da smartphone» mostra un QR code (anche a tutto schermo). Ogni paziente lo inquadra, sceglie il proprio numero sul telefono e tocca la risposta (cifra da 1 a 4). Le risposte compaiono da sole nelle righe dei pazienti e vengono giudicate come quelle digitate (✔/✘ correggibili). Chi non ha il telefono usa un tablet con lo stesso indirizzo. Cambiando quesito (◀ ▶ / «+ Nuovo quesito») il telefono segue da solo; alla chiusura della seduta mostra «Seduta terminata».

**Fine percorso**: il pulsante in fondo al pannello cancella **tutte** le sedute e risposte del gruppo, dal browser e da Firebase, dopo una doppia conferma (si scrive CANCELLA). Fino ad allora i dati restano salvati.

**Dove stanno i dati su Firestore** (regole in `firestore.rules`):

| Raccolta | Contenuto | Chi legge | Chi scrive |
|---|---|---|---|
| `pazientiSedute/{sid}` | numero pazienti, quesito attuale, aperta/chiusa, proprietario, gruppo | chiunque abbia il link (`get`); l'elenco solo il proprietario | il proprietario |
| `pazientiSedute/{sid}/risposte/{quesito_paziente}` | la cifra data da un paziente | solo il proprietario | chiunque abbia il link, solo finché la seduta è aperta, solo cifre 1–4 |
| `pazientiDati/{sid}` | la seduta intera con tutti gli esiti | solo il proprietario | il proprietario |

`sid` è un identificativo casuale di 20 caratteri (impossibile da indovinare): è il «segreto» contenuto nel QR. Nessun nome di paziente, mai.

**Limiti e cose da sapere**
- Il «proprietario» è l'accesso anonimo di **quel browser**: i dati si rileggono solo dallo stesso browser/dispositivo. Per leggerli da più dispositivi servono gli **account dei terapisti** (Firebase Auth, già previsto) – da fare prima di usarlo sul serio.
- **Le regole in `firestore.rules` NON sono state provate col Firebase vero** (l'emulatore non era raggiungibile da qui). Vanno aggiunte nella console (Firestore → Regole, nuovi blocchi sotto `match /documents`, senza toccare quelli esistenti) e provate col «Simulatore di regole». Se le regole rifiutano, il pannello lo dice nella riga di stato.
- Chi ha il link può **scrivere risposte** nella seduta aperta (non leggerle); un paziente può inviare come un altro numero: l'operatore può correggere con ✔/✘.
- **Serve pubblicare anche `risposta.html`, `css/risposta.css`, `js/pazienti/risposta.js` e `vendor/qrcode-generator-2.0.4.js`** sul sito: da un file locale (`file://`) il QR non si può costruire.
- Inversione e riordino resta a ✔/✘ dell'operatore; Serie alternate: un dato per paziente a fine serie (a mano per ora).
- Non provato su telefoni/tablet veri né su Safari.

| File fase 2 | Cosa contiene |
|---|---|
| `js/pazienti/pazienti-online.js` | Salvataggio su Firestore, ascolto delle risposte, chiusura, cancellazione |
| `risposta.html`, `css/risposta.css`, `js/pazienti/risposta.js` | Pagina del telefono |
| `vendor/qrcode-generator-2.0.4.js` | Libreria QR (MIT, vedi `vendor/README.md`) |
| `firestore.rules` | Regole da aggiungere in console |
| `tests/pazienti-online-browser.js` | Prova con Firestore finto: seduta, QR, telefono, chiusura, Fine percorso |
