'use strict';
/* Inserimento snello: un solo pulsante creazione (quello fisso in alto),
   modulo investimento compatto con titolo una volta sola.
   Dati sintetici; verifica che i dati salvati restino identici. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'preview-ui.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'preview-integration.css'), 'utf8');

/* 1. Nessun pulsante flottante in basso aggiunto dall'integrazione. */
assert.ok(!ui.includes('tf-quick-add'), 'pulsante + in basso rimosso');
assert.ok(!ui.includes("fab.className"), 'nessun FAB creato');

/* 2. Titolo una volta sola, propagato a causale e negozio. */
assert.ok(ui.includes("desc.value = (side?.value === 'sell' ? 'Vendita ' : 'Acquisto ') + title"));
assert.ok(ui.includes('merchant.value = title'));
assert.ok(ui.includes("category.value = 'Investimenti'"));
assert.ok(ui.includes('account.value = cash.value'));

/* 3. Campi duplicati nascosti solo in modalita investimento. */
for (const sel of ['#accountField', '#descriptionField', '#merchantField',
  '#relatedField', '#settlementField', '#movementDetails'])
  assert.ok(css.includes('#movementForm.tf-invest-slim ' + sel), sel + ' nascosto');
assert.ok(css.includes('label:has([name="category"])'));

/* 4. Ordine compatto: totale subito sotto la quantita, prezzo automatico. */
assert.ok(ui.includes('qtyLabel.after(amountLabel)'));
assert.ok(ui.includes('unit.readOnly = true'));
assert.ok(ui.includes('tf-invest-more'), 'campi secondari collassati');

/* 5. Dati salvati identici: stesso calcolo trade e regolamento conto. */
const W = require(path.join(root, 'workflows.js'));
const state = { accounts: [
  { id: 'cash1', name: 'Conto Sintetico', kind: 'Conto corrente', bank: 'Banca Finta' },
  { id: 'doss1', name: 'Dossier Sintetico', kind: 'Titoli', bank: 'Banca Finta' },
], movements: [], positions: [] };
const trade = W.trade({ qty: 35, unitPrice: '', total: 2275, commission: 5,
  side: 'buy', changed: 'total', amountBasis: 'gross' });
assert.strictEqual(trade.qty, 35);
assert.strictEqual(trade.unitPrice, 65);
assert.strictEqual(trade.amount, -2275);
const movement = { account: 'Conto Sintetico', type: 'Investimento',
  category: 'Investimenti', description: 'Acquisto TITOLO FINTO',
  merchant: 'TITOLO FINTO', security: 'TITOLO FINTO', securityQty: trade.qty,
  securityUnitPrice: trade.unitPrice, tradeCommission: 5,
  commissionAccount: 'Conto Sintetico', tradeSide: 'buy', amount: trade.amount };
const settled = W.settleTrade(state, movement, 'Conto Sintetico');
assert.strictEqual(settled.account, 'Conto Sintetico');
assert.strictEqual(settled.relatedAccountId, 'doss1');
assert.strictEqual(settled.amount, -2275);
assert.strictEqual(settled.securityQty, 35);

/* 6. Un solo pannello documento in Nuova operazione: resta il riquadro
   originale OCR, via il pannello aggiunto che lo duplicava; l'ingresso
   CSV dell'estratto e integrato nello stesso riquadro. */
assert.ok(!ui.includes('Scansiona o carica un documento'),
  'pannello documento aggiunto rimosso');
assert.ok(!ui.includes('data-tf-doc="scan"'), 'niente pulsante scan duplicato');
assert.ok(!ui.includes('data-tf-doc="file"'), 'niente pulsante PDF/foto duplicato');
assert.ok(ui.includes("$('#movementReceiptBox', form)"),
  'pannello tenuto: riquadro originale movementReceiptBox');
assert.ok(ui.includes("sheet.textContent = 'Carica estratto CSV'"),
  'ingresso CSV integrato nel pannello tenuto');
assert.ok(ui.includes("$('#csvFile')"), 'CSV delega all importazione esistente');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
assert.ok(app.includes('id="movementReceiptBox"'), 'riquadro originale presente');
assert.ok(app.includes('Aggiungi PDF, foto o screenshot · Leggi con OCR'),
  'pulsante OCR originale presente');
assert.ok(app.includes('accept="application/pdf,image/*,.png,.jpg,.jpeg,.webp,.heic,.heif,text/plain,.txt,.csv"'),
  'tipi file OCR: PDF, foto/screenshot, testo, CSV');
assert.ok(app.includes('readDocument(file,0,true)'),
  'lettura OCR esistente invariata');


/* 7. Pulsante Esci in alto a destra leggibile: fondo avorio pieno e testo
   petrolio profondo in tutti gli stati, niente avorio su bianco legacy. */
assert.ok(css.includes('body.tf-preview .app-topbar .exit-top-button'),
  'regola dedicata pulsante Esci');
assert.ok(css.includes('background: var(--tf-ivory) !important; background-color: var(--tf-ivory) !important;'),
  'Esci fondo avorio pieno');
assert.ok(css.includes('.exit-top-button:hover'), 'Esci hover leggibile');
assert.ok(css.includes('.exit-top-button:focus-visible'), 'Esci focus leggibile');
assert.ok(css.includes('.exit-top-button:active'), 'Esci attivo leggibile');
assert.ok(css.includes('body.tf-preview .app-topbar .profile-button > span:first-child'),
  'vicini intestazione in palette');

console.log('preview-ui-slim: OK');
