# Integrazione anteprima privata — stato e prossimi passi

Branch di prova, **non pubblicato**: main e app live restano intatti finché
Luca non dà un ulteriore OK esplicito alla pubblicazione.

## Cosa contiene questo branch

Modulo additivo e puro, senza toccare la logica saldi esistente
(`accounting.js`, `core.js`, `app.js`, `index.html` non modificati):

- `preview-integration.js` — funzioni dell'anteprima approvata in forma
  testabile: omogeneizzazione denominazioni (proposte, applicazione con
  conferma, annulla), dettaglio acquisti a righe con sconti/resi sottratti e
  quadratura al centesimo, report per articolo/categoria, stato bollette
  (pagata / da pagare / da verificare), calcoli derivati della schermata
  investimento snellita, controlli di riconciliazione (somma conti,
  gestioni separate escluse, giroconti neutri, movimenti futuri separati).
- `preview-integration.css` — veste avorio / verde-petrolio / rame / ottone,
  navigazione semplificata, pannello documenti, tabella righe, badge bollette.
- `tests/preview-integration.test.cjs` — test con soli dati sintetici.

## Cosa NON è ancora collegato (da fare con Luca, un passo alla volta)

1. Collegare CSS/JS in `index.html` e agganciare le funzioni alle schermate
   esistenti (inserimento operazione con «Scansiona o carica un documento»,
   «Altri dettagli facoltativi», omogeneizzazione in Controllo dati,
   schermata investimento). Richiede verifica visiva e funzionale
   sull'app vera con dati sintetici prima di qualsiasi pubblicazione.
2. OCR scontrini/PDF/Excel: il repository ha già vendor Tesseract/pdf.js;
   l'OCR esistente di Luca «era perfetto» e non va sostituito senza prova
   comparativa sugli stessi scontrini veri.
3. Prove con file veri di Luca (scontrino, PDF banca, Excel banca):
   nulla salvato senza sua conferma.

## Vincoli rispettati

- Backup e dati reali mai nel repository, nel codice o nei test.
- Nessuna modifica a conti, importi, date, collegamenti o logica saldi.
- Pubblicazione su main solo con OK esplicito di Luca, dopo i controlli.
