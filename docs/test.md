# Test e controlli "prima e dopo"

*Parte della documentazione di PdM CDCD: indice in [README.md](../README.md). Spostato dal README al passo 6 del refactoring, senza cambiare il testo.*

## Test

I test verificano che l'app produca **sempre lo stesso materiale a parità di seme**, così dopo ogni passo di riordino si può dimostrare che nulla è cambiato.

```
node --test tests/*.test.js
```

Serve solo Node (versione 20 o successiva); non c'è niente da installare. Il risultato atteso è `fail 0` (115 test alla data di questo aggiornamento).

Cosa controllano:
- **Determinismo**: stesso seme e settimana → fascicolo identico; semi diversi → fascicoli diversi.
- **Impronte (snapshot)**: gli hash del fascicolo per le settimane 1–12 e 3 semi sono in `tests/snapshots.json`. Se un'impronta cambia, il test fallisce e indica quale settimana. Se la modifica è voluta, si rigenerano con `UPDATE_SNAPSHOTS=1 node --test tests/*.test.js`.
- **Struttura e regole di qualità** per ogni settimana: 3 griglie 25×12 con 8 sequenze orizzontali e 8 verticali, 12 bersagli distinti, anagrammi corretti e senza doppioni, 10 calcoli esatti e mai negativi, categorie distinte, consegne lessicali senza doppioni.
- **Anti-ripetizione**: parole, categorie e chiavi lessicali già usate non riappaiono; se il materiale finisce l'app lo segnala in `notices`, non ripesca in silenzio.
- **Banche e dati**: struttura delle banche di parole e categorie, validità e conteggi dei file in `data/`.
- **Moduli di ragionamento verbale** (`classificazioni.test.js`, `intruso-concettuale.test.js`, `analogie.test.js`): risposta ricalcolata in modo indipendente dal generatore (albero completo / banca), cancelli di livello, risposta aperta di default (scelta solo con `scelta:true`), anti-ripetizione, determinismo, integrità delle banche.
- **4 cicli senza ripetizioni** (`tests/cicli.test.js`): simula 4 cicli (32 livelli × 8 quesiti) con le cronologie e i tetti veri di `js/registry.js`, su 3 semi, per Classificazioni, Analogie e Intruso concettuale (0 quesiti identici, 0 sedute incomplete), controlla che i tetti bastino e stiano sotto le 5000 voci della copia di sicurezza, e che il Fascicolo settimana 1 non finisca le consegne in 4 cicli. Gli altri esercizi (Accesso, Categorizzazione, Griglie, Intruso, Inversione, Serie) si verificano in browser con `tools/audit-browser.js` (`ACCESSO_WORDS=10` per le sedute da 10 parole).
- **Copia di sicurezza** (`tests/backup.test.js`): andata e ritorno (salva, svuota, ripristina = stessi dati), unione senza doppioni e senza cancellare, ripristino ripetuto che non cambia più nulla, unione reale delle progressioni (usa il vero `progressMerge` estratto da `index.html`), nome gruppo non sovrascritto, file sbagliato o ostile rifiutato o ignorato.

**Controllo "prima e dopo" in browser** (`tests/golden-browser.js`): apre `index.html` in Chromium senza rete, fissa il generatore casuale con un seme, genera ogni esercizio a 11 livelli e 2 semi (più le opzioni dei controlli e le 12 settimane del fascicolo, 249 casi) e confronta le impronte del materiale e di ciò che l'app disegna con `tests/golden-browser.json`. Serve a dimostrare che spostare il codice non cambia l'output. Richiede Playwright con Chromium (si lancia a mano; non serve per usare l'app): `node tests/golden-browser.js` confronta, con `--update` riscrive le impronte (solo se il cambiamento è voluto). Nella categorizzazione le immagini arrivano in ritardo, quindi si confronta solo ciò che viene disegnato.

**Controllo dell'aspetto** (`tests/style-browser.js`): per ogni elemento della pagina calcola gli stili che il browser applica davvero e confronta l'impronta con `tests/style-browser.json` (avvio e 10 esercizi, schermo da computer e da telefono: 22 stati). Si è scelto questo invece delle schermate a pixel perché queste ultime cambiano a caso di qualche pixel per il disegno dei caratteri. Non copre le regole di stampa. Dal 28 nov 2026 le proprietà sono lette in ordine alfabetico: prima l'ordine delle variabili CSS poteva cambiare da un lancio all'altro e il test dava esiti diversi sullo stesso codice (ora 6 lanci su 6 identici).

**Controllo del layout tablet/telefono** (`tests/menu-browser.js`): a 1400, 1024, 820 e 390px verifica che il pulsante Menu compaia solo sugli schermi stretti, che il cassetto si apra e si chiuda (pulsante, sfondo, Esc, scelta di un esercizio) e che nessun esercizio faccia scorrere la pagina di lato.

**Avviso sul salvataggio online** (`tests/online-browser.js`): con un Firestore finto che rifiuta una raccolta, verifica che il pulsante "Verifica il salvataggio online" e l'avviso rosso lo dicano, e che spariscano quando le regole sono a posto.

**Controllo delle esportazioni** (`tests/export-browser.js`): per 6 esercizi a 3 livelli e per 2 settimane del fascicolo preme il pulsante di esportazione, intercetta i file scaricati (PowerPoint e Word) e confronta l'impronta di ogni parte interna con `tests/export-browser.json` (escluse le date di creazione). Stesso modo d'uso di `golden-browser.js` (`--update` per riscrivere le impronte).

Limiti noti (da dichiarare con onestà):
- I test Node coprono il Fascicolo, i dati e la copia di sicurezza. Gli altri esercizi sono coperti dal controllo "prima e dopo" in browser (`tests/golden-browser.js`, vedi sotto): confronta le impronte, non verifica le regole cliniche di ciascuno.
- La regola "12 parole valide, ≥ 6 frequenti (Zipf ≥ 3.0)" richiede il lessico `wordfreq`/Hunspell, che non è nel repository: non è verificata dai test.
- Il crucipuzzle può piazzare meno parole di quelle scelte (piazzamento greedy); il test fissa il comportamento attuale (minimo 8) senza modificarlo.

- `tests/profili-browser.js`: le impostazioni di un gruppo non passano a un altro gruppo (`CHROMIUM_PATH=/usr/bin/google-chrome node tests/profili-browser.js`).
- `tests/impostazioni-online-browser.js`: le opzioni del gruppo finiscono nel documento online del gruppo e tornano su un altro dispositivo (Firestore finto, `node tests/impostazioni-online-browser.js`).
- `tests/pazienti.test.js` (Node, 26 test): logica del pannello «Risposte dei pazienti» (esiti, controllo del numero, riepilogo, chiusura, dati rovinati). `tests/pazienti-browser.js`: il pannello in un browser vero, computer e telefono (`CHROMIUM_PATH=/usr/bin/google-chrome node tests/pazienti-browser.js`).
- `tests/pazienti-online-browser.js` (Firestore finto): salvataggio online della seduta, QR code, risposte dal telefono (`risposta.html`), cambio quesito, chiusura e «Fine percorso». Le regole `firestore.rules` NON si possono provare qui.
- `tests/passaggio-browser.js`: il pannello «Passaggio livelli con Traccia-N» costruisce il codice dei livelli del gruppo e applica quello arrivato da Traccia-N (`node tests/passaggio-browser.js`).
- `tests/griglie-player-browser.js`: il lettore delle Griglie nei due modi (tocco e numero), con l'aiuto a tocco dopo un conteggio sbagliato e col cambio di modo: due tentativi, soluzione, doppio conteggio, riepilogo, numeri di riga e colonna, griglia che resta intera quando messaggi e caselle si allungano, 96 griglie vere per totali e sostituzioni, file scaricato e usato a tocco senza rete su tre misure di tablet (circa 5 minuti).
- `tests/intruso-player-browser.js`: il lettore a tocco dell'Intruso (errore segnalato, riga isolata dopo N errori, riepilogo, tutti i livelli su schermo largo e verticale senza uscire dalle celle).
- `tests/intruso-player-app-browser.js`: dall'app con schermo a tocco simulato (tablet verticale e orizzontale, telefono): campo soglia, «Scarica come pagina» (nome e contenuto del file), «Avvia il lettore a tocco» (nuova finestra) e una serie intera con tocchi veri. WebKit non c'è in questo ambiente: `BROWSER=webkit` lo prova dove è installato.
- `tests/serie-player-browser.js`: il lettore autonomo della Serie parte da solo, si ferma e riprende con un tocco, mostra lo schermo vuoto tra due stimoli uguali e include il blocco dello spegnimento schermo.
- `tests/profili-export-browser.js`: il pulsante «Esporta profili attivi» con profili inventati e Firestore finto (nessuna scrittura, nessun nome nel file, computer e telefono). La logica è in `tests/profili-export.test.js`.
