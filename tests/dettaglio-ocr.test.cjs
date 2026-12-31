'use strict';
/* Dettaglio acquisti e parser scontrino/PDF: soli dati sintetici
   tipo Lidl/Tosano, nessun dato reale, nessun backup.
   Totale riga = quantita x prezzo unitario - sconto/reso.
   Sconto assente = null/campo vuoto, mai zero inventato. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const C = require(path.join(__dirname, '..', 'core.js'));
const P = require(path.join(__dirname, '..', 'preview-integration.js'));

test('olio 5 euro: quantita 1 -> 2 -> 3, totale riga automatico 5/10/15', () => {
  assert.equal(C.detailItemTotal({ qty: 1, unitPrice: 5, discount: null }), 5);
  assert.equal(C.detailItemTotal({ qty: 2, unitPrice: 5, discount: null }), 10);
  assert.equal(C.detailItemTotal({ qty: 3, unitPrice: 5, discount: null }), 15);
  // Modificando il totale riga si ricalcola il prezzo unitario.
  assert.equal(C.detailUnitPrice({ qty: 3, total: 12, discount: null }), 4);
  assert.equal(C.detailUnitPrice({ qty: 2, total: 9, discount: 1 }), 5);
  // Sconto sottratto una sola volta; nessuno sconto resta null.
  assert.equal(C.detailItemTotal({ qty: 2, unitPrice: 5, discount: 1 }), 9);
  assert.equal(C.normalizeDetailItem({ name: 'Olio', qty: 1, unitPrice: 5, total: 5 }).discount, null);
  assert.equal(C.normalizeDetailItem({ name: 'Olio', qty: 1, unitPrice: 5, discount: 0, total: 5 }).discount, null);
  assert.equal(P.detailLineNet({ qty: 3, unitPrice: 5, discount: null }), 15);
  assert.equal(P.detailLineNet({ qty: 3, unitPrice: 5, discount: 1.5 }), 13.5);
});

test('parser Lidl: quantita x prezzo singolo prima dell articolo, sconto articolo associato', () => {
  const r = C.parseReceipt([
    'LIDL ITALIA', '31/12/2026',
    '2 x 5,00', 'OLIO EVO 10,00',
    'PANE 2,00', 'SCONTO ARTICOLO -0,50',
    'TOTALE 11,50', 'CONTANTI 20,00', 'RESTO 8,50', 'PUNTI 115',
  ].join('\n'));
  assert.equal(r.merchant, 'Lidl');
  assert.equal(r.total, 11.5);
  assert.equal(r.items.length, 2);
  assert.deepEqual(
    r.items.map((i) => [i.name, i.qty, i.unitPrice, i.discount, i.total]),
    [['Olio extravergine', 2, 5, null, 10], ['Pane', 1, 2, 0.5, 1.5]]);
  assert.equal(r.check.ok, true);
  assert.equal(r.check.difference, 0);
});

test('parser Tosano: sconto negozio separato, reso, pagamento e punti esclusi', () => {
  const r = C.parseReceipt([
    'TOSANO', '31/12/2026',
    'OLIO EVO 5.00', 'PANE 2.00',
    'SCONTO NEGOZIO -1.00', 'RESO BOTTIGLIE -0.50',
    'TOTALE 5.50', 'PAGAMENTO CARTA 5.50', 'SALDO PUNTI 120',
  ].join('\n'));
  assert.equal(r.merchant, 'Tosano');
  assert.equal(r.total, 5.5);
  assert.deepEqual(
    r.items.map((i) => [i.name, i.qty, i.unitPrice, i.discount, i.total]),
    [['Olio extravergine', 1, 5, null, 5], ['Pane', 1, 2, null, 2],
     ['Sconto negozio', 1, 0, 1, -1], ['Reso bottiglie', 1, 0, 0.5, -0.5]]);
  assert.equal(r.check.ok, true);
});

test('parser: sconto nominato va all articolo giusto, non all ultimo', () => {
  const r = C.parseReceipt('LIDL\nOLIO EVO 5,00\nPANE 2,00\nSCONTO OLIO -1,00\nTOTALE 6,00');
  assert.equal(r.items[0].discount, 1);
  assert.equal(r.items[0].total, 4);
  assert.equal(r.items[1].discount, null);
  assert.equal(r.check.difference, 0);
});

test('parser: forme quantita x prezzo in riga, articolo riga precedente, virgola e punto', () => {
  const inline = C.parseReceipt('LIDL\nOLIO EVO 2 x 5.00 10.00\nTOTALE 10.00');
  assert.deepEqual(inline.items.map((i) => [i.qty, i.unitPrice, i.total]), [[2, 5, 10]]);
  const noTotal = C.parseReceipt('LIDL\nOLIO EVO 2 x 5,00\nTOTALE 10,00');
  assert.deepEqual(noTotal.items.map((i) => [i.name, i.qty, i.unitPrice, i.total]),
    [['Olio extravergine', 2, 5, 10]]);
  const previous = C.parseReceipt('LIDL\nOLIO EVO\n5,00\nPANE\n2 x 1,50\nTOTALE 8,00');
  assert.deepEqual(previous.items.map((i) => [i.name, i.qty, i.unitPrice, i.total]),
    [['Olio extravergine', 1, 5, 5], ['Pane', 2, 1.5, 3]]);
  assert.equal(previous.check.ok, true);
  // Prezzo unitario derivato dal totale riga quando non e letto a parte.
  const derived = C.parseReceipt('LIDL\n3 x LATTE 4,50\nTOTALE 4,50');
  assert.equal(derived.items[0].qty, 3);
  assert.equal(derived.items[0].unitPrice, 1.5);
  assert.equal(derived.items[0].discount, null);
});

test('parser PDF testuale: stesso parser su colonne tabulate', () => {
  const text = C.pdfText([
    { str: 'TOSANO', transform: [1, 0, 0, 1, 10, 120], width: 40 },
    { str: 'OLIO EVO', transform: [1, 0, 0, 1, 10, 100], width: 50 },
    { str: '2 x 5,00', transform: [1, 0, 0, 1, 120, 100], width: 45 },
    { str: '10,00', transform: [1, 0, 0, 1, 220, 100], width: 30 },
    { str: 'TOTALE', transform: [1, 0, 0, 1, 10, 80], width: 40 },
    { str: '10,00', transform: [1, 0, 0, 1, 220, 80], width: 30 },
  ]);
  const r = C.parseReceipt(text);
  assert.equal(r.items.length, 1);
  assert.deepEqual([r.items[0].qty, r.items[0].unitPrice, r.items[0].discount, r.items[0].total],
    [2, 5, null, 10]);
  assert.equal(r.total, 10);
  assert.equal(r.check.ok, true);
});

test('quadratura al centesimo con sconti e quantita decimali', () => {
  const r = C.parseReceipt([
    'LIDL', 'MELE 0,500 kg x 4,00 2,00', 'LATTE 0,10', '3 x 0,10',
    'PANE 0,30', 'SCONTO ARTICOLO 0,05', 'TOTALE 2,35',
  ].join('\n'));
  assert.equal(r.items.reduce((s, i) => s + Math.round(i.total * 100), 0), 235);
  assert.equal(r.check.ok, true);
  assert.equal(r.check.difference, 0);
});

test('doppia lettura: prezzo unitario e sconto fanno parte del confronto', () => {
  const a = 'LIDL\nOLIO 2 x 5,00 10,00\nTOTALE 10,00';
  const b = 'LIDL\nOLIO 10,00\nTOTALE 10,00';
  const v = C.compareReceiptReadings([a, b]);
  assert.equal(v.status, 'doubt');
  assert.ok(v.conflicts.some((c) => c.field.startsWith('item-')));
  const sconto = 'LIDL\nPANE 2,00\nSCONTO ARTICOLO -0,50\nTOTALE 1,50';
  const senza = 'LIDL\nPANE 2,00\nTOTALE 2,00';
  const v2 = C.compareReceiptReadings([sconto, sconto]);
  assert.equal(v2.verified, true);
  const v3 = C.compareReceiptReadings([sconto, senza]);
  assert.equal(v3.status, 'doubt');
  assert.ok(v3.conflicts.some((c) => c.field.startsWith('item-')));
});

/* Interfaccia tabella dettaglio: funzioni reali estratte da app.js. */
function loadItemUi(rows) {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const start = app.indexOf('function itemInputs');
  const end = app.indexOf('\nfunction editMovement');
  assert.ok(start > 0 && end > start);
  const context = {
    C,
    esc: (v) => String(v == null ? '' : v),
    categoryInput: (category, attrs) => `<input ${attrs} value="${category}">`,
    $$: () => rows || [],
    $: () => null,
  };
  vm.createContext(context);
  vm.runInContext(app.slice(start, end), context);
  return context;
}

test('tabella dettaglio: campi nativi popolati, sconto vuoto se assente, nessun doppione', () => {
  const ui = loadItemUi();
  const html = ui.itemRow({ name: 'Olio', qty: 1, unitPrice: 5, discount: null, total: 5, category: 'Alimentari' });
  assert.match(html, /data-item="unitPrice"[^>]*value="5"/);
  assert.match(html, /data-item="discount"[^>]*value=""/);
  assert.match(html, /data-item="total"[^>]*value="5"/);
  assert.doesNotMatch(html, /data-tf-full|data-tf-disc|Prezzo pieno/);
  const withDiscount = ui.itemRow({ name: 'Pane', qty: 1, unitPrice: 2, discount: 0.5, total: 1.5, category: 'Alimentari' });
  assert.match(withDiscount, /data-item="discount"[^>]*value="0\.5"/);
  const previewUi = fs.readFileSync(path.join(__dirname, '..', 'preview-ui.js'), 'utf8');
  assert.doesNotMatch(previewUi, /placeholder = 'Prezzo pieno'/);
  assert.match(previewUi, /data-tf-full.*remove|remove\(\).*data-tf/);
});

test('tabella dettaglio: edit quantita/prezzo aggiorna totale, edit totale ricalcola unitario', () => {
  const ui = loadItemUi();
  const inputs = {
    qty: { value: '1' }, unitPrice: { value: '5' },
    discount: { value: '' }, total: { value: '5' },
  };
  const row = { querySelector: (sel) => inputs[sel.match(/data-item="(\w+)"/)[1]] };
  inputs.qty.value = '2'; ui.recalcDetailRow(row, 'qty');
  assert.equal(inputs.total.value, '10.00');
  assert.equal(inputs.discount.value, '');
  inputs.qty.value = '3'; ui.recalcDetailRow(row, 'qty');
  assert.equal(inputs.total.value, '15.00');
  inputs.unitPrice.value = '6'; ui.recalcDetailRow(row, 'unitPrice');
  assert.equal(inputs.total.value, '18.00');
  inputs.discount.value = '1.50'; ui.recalcDetailRow(row, 'discount');
  assert.equal(inputs.total.value, '16.50');
  inputs.total.value = '12'; ui.recalcDetailRow(row, 'total');
  assert.equal(Number(inputs.unitPrice.value), 4.5);
});

test('readItems: sconto vuoto resta null e non cambia il totale documento da solo', () => {
  const fields = [
    ['name', 'Olio'], ['qty', '2'], ['unitPrice', '5'],
    ['discount', ''], ['total', '10'], ['category', 'Alimentari'],
  ].map(([item, value]) => ({ dataset: { item }, value }));
  const ui = loadItemUi([{ querySelectorAll: () => fields }]);
  const items = ui.readItems();
  assert.equal(items.length, 1);
  assert.equal(items[0].discount, null);
  assert.equal(items[0].unitPrice, 5);
  assert.equal(items[0].total, 10);
  // Il dettaglio quadra o segnala la differenza: non riscrive l'importo.
  assert.equal(C.receiptCheck(items, 10).ok, true);
  assert.equal(C.receiptCheck(items, 5).difference, -5);
});
