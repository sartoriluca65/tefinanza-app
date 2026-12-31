const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../core.js');

/* Pattern sintetico anonimo tipo estratto Trade Republic: nessun dato reale. */
const ESTRATTO = [
  'Trade Republic Bank GmbH api.traderepublic.com',
  'Estratto conto',
  'DATA TIPO DESCRIZIONE IN ENTRATA IN USCITA SALDO',
  '02/12/2026 Commercio Buy trade DE000XXXXXX1 Turbo NVIDIA quantity 5000 0,00 1.234,56 18.412,00',
  '03/12/2026 Commercio Sell trade DE000XXXXXX1 Turbo NVIDIA quantity 5000 1.500,00 0,00 19.912,00',
  '04/12/2026 Commercio Buy trade US000YYYYYY2 ETF Mondo quantity: 10 250,00 19.662,00',
].join('\n');

test('estratto borsa riconosciuto, mai scontrino', () => {
  const det = C.detectBrokerStatement(ESTRATTO);
  assert.strictEqual(det.isStatement, true);
  assert.strictEqual(det.broker, 'Trade Republic');
  const receipt = C.parseReceipt(ESTRATTO);
  assert.strictEqual(receipt.isStatement, true);
  assert.deepStrictEqual(receipt.items, []);
  assert.strictEqual(receipt.total, 0);
  assert.strictEqual(receipt.merchant, 'Trade Republic');
});

test('Buy uscita, Sell entrata, saldo solo controllo mai importo', () => {
  const { rows } = C.parseBrokerStatement(ESTRATTO);
  assert.strictEqual(rows.length, 3);
  assert.strictEqual(rows[0].tradeSide, 'buy');
  assert.strictEqual(rows[0].amount, -1234.56);
  assert.strictEqual(rows[0].balance, 18412);
  assert.strictEqual(rows[0].quantity, 5000);
  assert.strictEqual(rows[0].security, 'DE000XXXXXX1');
  assert.strictEqual(rows[0].securityName, 'Turbo NVIDIA');
  assert.strictEqual(rows[0].type, 'Investimento');
  assert.strictEqual(rows[1].tradeSide, 'sell');
  assert.strictEqual(rows[1].amount, 1500);
  assert.strictEqual(rows[1].balance, 19912);
  // Colonna vuota: [importo, saldo], il saldo non diventa importo.
  assert.strictEqual(rows[2].amount, -250);
  assert.strictEqual(rows[2].balance, 19662);
  assert.ok(rows.every(r => Math.abs(r.amount) !== Math.abs(r.balance)));
  assert.ok(rows.every(r => r.merchant === 'Trade Republic'));
});

test('parseStatement instrada le righe borsa all importazione esistente', () => {
  const rows = C.parseStatement(ESTRATTO, 2026);
  assert.strictEqual(rows.length, 3);
  assert.ok(rows.every(r => r.type === 'Investimento'));
});

test('scontrino normale non viene scambiato per estratto', () => {
  const receipt = 'LIDL\nPANE 1,20\nLATTE 0,85\nTOTALE 2,05';
  assert.strictEqual(C.detectBrokerStatement(receipt).isStatement, false);
  assert.ok(C.parseReceipt(receipt).items.length >= 2);
});

test('modulo operazione: blocco chiaro e instradamento, niente dettaglio acquisti', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(app.includes('Questo è un estratto conto'));
  assert.ok(app.includes('non uno scontrino'));
  assert.ok(app.includes('openStatementImport'));
  assert.ok(app.includes('Apri importazione estratto conto'));
});
