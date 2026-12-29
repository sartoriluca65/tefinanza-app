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
console.log('preview-ui-slim: OK');
