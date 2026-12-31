'use strict';
/* Regressioni sintetiche anonime: riga anomala IVA fusa col prezzo,
   totale/IVA mai articoli, nomi prodotto, spinner centrato a destra. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require(path.join(__dirname, '..', 'core.js'));

const righe = [
  'LATTE UHT 4 0,85', 'PASSATA RUSTICA 4 0,79', 'STUFFER PAS.SFOGLIA RET. 10 0,65',
  'POMODORO RAMATO 4 1,81', 'SACCHETTO ORTOFRUTTA 10 0,02',
  'POMPAD.INF.ZENZEROLIMONE 10 1,99', 'OLIO EVO 4 5,00', 'PANE 4 2,00',
]; // somma 13,11
const scontrino = (rows, totale) => ['DESCRIZIONE IVA PREZZO', ...rows, `TOTALE COMPLESSIVO ${totale}`, 'di cui IVA 1,20'].join('\n');

test('IVA fusa col prezzo: 102,45 separato in 10 + 2,45 se quadra', () => {
  const rows = [...righe, 'PAVESI GOCCIOLE 102,45']; // 13,11 + 2,45 = 15,56
  const r = C.parseReceipt(scontrino(rows, '15,56'));
  assert.strictEqual(r.suspects.length, 0);
  assert.strictEqual(r.items.at(-1).total, 2.45);
  assert.strictEqual(r.check.difference, 0);
});

test('riga anomala non riparabile: esclusa dalla somma, dubbio singolo', () => {
  const rows = [...righe, 'POMODORO 102,45'];
  const text = scontrino(rows, '13,11');
  const r = C.parseReceipt(text);
  assert.strictEqual(r.suspects.length, 1);
  assert.strictEqual(r.suspects[0].total, 102.45);
  assert.strictEqual(r.check.difference, 0);
  const v = C.compareReceiptReadings([text, text]);
  assert.strictEqual(v.quadrature.itemsTotal, 13.11);
  assert.strictEqual(v.quadrature.difference, 0);
  assert.strictEqual(v.verified, false);
  const outlier = v.conflicts.filter(c => c.field.startsWith('item-outlier'));
  assert.strictEqual(outlier.length, 1);
  assert.strictEqual(outlier[0].raw[1], null);
  assert.strictEqual(outlier[0].rowIndex, v.chosen.items.length);
});

test('totale, imponibile e di cui IVA mai articoli', () => {
  const text = [...righe, 'TOTALE IMPONIBILE 102,45', 'di cui IVA 11,92', 'TOTALE COMPLESSIVO 13,11'].join('\n');
  const r = C.parseReceipt(['DESCRIZIONE IVA PREZZO', text].join('\n'));
  assert.strictEqual(r.items.length, righe.length);
  assert.strictEqual(r.suspects.length, 0);
  assert.strictEqual(r.total, 13.11);
  assert.strictEqual(r.check.difference, 0);
});

test('articolo grande legittimo su poche righe non e anomalo', () => {
  const r = C.parseReceipt(scontrino(['TELEVISORE 22 299,00', 'CAVO HDMI 22 9,99'], '308,99'));
  assert.strictEqual(r.suspects.length, 0);
  assert.strictEqual(r.check.difference, 0);
});

test('nomi prodotto pattern scontrino lungo', () => {
  const casi = [
    ['LEMONSODA LATTINA SLEEK', 'Lemon soda', 'Alimentari'],
    ['MOJITO SODA SLEEK CL.33', 'Mojito soda', 'Alimentari'],
    ['PIZZA IDEA BASE POMODORO', 'Pizza', 'Alimentari'],
    ['PODERE SFOGLIA GIALLA X6', 'Pasta sfoglia', 'Alimentari'],
    ['POMPAD.INF.FR.BOSCO', 'Infuso ai frutti di bosco', 'Alimentari'],
    ['HEINZ MAIONESE LT.1', 'Maionese', 'Alimentari'],
    ['KUOKO VASSOIO GRANDE X1', 'Vassoio', 'Altro'],
    ['STUFFER PAS.SFOGLIA RET.', 'Pasta sfoglia', 'Alimentari'],
    ['POMPAD.INF.ZENZEROLIMONE', 'Infuso zenzero e limone', 'Alimentari'],
  ];
  for (const [orig, nome, cat] of casi) {
    assert.strictEqual(C.simplifyReceiptName(orig), nome, orig);
    assert.strictEqual(C.receiptItemCategory(nome, {}, orig), cat, orig);
  }
});

test('rotellina di fianco a Carica estratto CSV, centrata nello spazio vuoto', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'preview-integration.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'preview-ui.js'), 'utf8');
  // Il pulsante CSV sta prima dello stato: durante la lettura il pannello
  // e una riga flessibile e lo stato, con flex:1, centra la rotellina
  // nello spazio vuoto alla destra del pulsante, non sotto.
  assert.ok(ui.includes('status.before(sheet)'));
  assert.ok(css.includes('#movementFileStatus[aria-busy="true"]'));
  assert.ok(css.includes('justify-content:center'));
  assert.ok(css.includes('#movementReceiptBox:has(>#movementFileStatus[aria-busy="true"])'));
  assert.ok(css.includes('flex:1 1 120px'));
  assert.ok(css.includes('align-items:center'));
  assert.ok(!css.includes('padding-right:32%'));
  assert.ok(css.includes('.ocr-spinner'));
  // A fine lettura la rotellina sparisce: aria-busy rimosso nel finally.
  assert.ok(app.includes("status.removeAttribute('aria-busy')"));
});
