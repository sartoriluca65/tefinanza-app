'use strict';
/* Regressioni sintetiche anonime: consenso ancorato a una lettura,
   sezioni sovrapposte, nomi abbreviati, spinner. Nessun dato reale. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require(path.join(__dirname, '..', 'core.js'));

function scontrino(righe, totale) {
  return ['DESCRIZIONE IVA PREZZO', ...righe, `TOTALE COMPLESSIVO ${totale}`].join('\n');
}
const righeBase = [
  'LATTE UHT 4 0,85', 'PASSATA RUSTICA 4 0,79', 'PASSATA RUSTICA 4 0,79',
  'STUFFER PAS.SFOGLIA RET. 10 0,65', 'STUFFER PAS.SFOGLIA RET. 10 0,65',
  'POMODORO RAMATO 4 1,81', 'SACCHETTO ORTOFRUTTA 10 0,02',
  'POMPAD.INF.ZENZEROLIHONE 10 1,99', 'OLIO EVO 4 5,00',
]; // somma 12,55

test('consenso mai unione: lettura parziale duplicata non raddoppia le righe', () => {
  const completa = scontrino(righeBase, '12,55');
  // Seconda lettura: ripete le prime righe (overlap sezioni) e perde le ultime.
  const parziale = scontrino([...righeBase.slice(0, 6), ...righeBase.slice(0, 4)], '12,55');
  const v = C.compareReceiptReadings([completa, parziale]);
  assert.strictEqual(v.chosen.items.length, righeBase.length);
  assert.strictEqual(v.quadrature.itemsTotal, 12.55);
  assert.strictEqual(v.quadrature.difference, 0);
  assert.strictEqual(v.quadrature.ok, true);
});

test('righe ripetute identiche non vengono fuse: nessuna riga persa', () => {
  const completa = scontrino(righeBase, '12,55');
  const senzaUna = scontrino(righeBase.filter((_, i) => i !== 2), '12,55');
  const v = C.compareReceiptReadings([senzaUna, completa]);
  assert.strictEqual(v.chosen.items.length, righeBase.length);
  assert.strictEqual(v.quadrature.difference, 0);
  assert.strictEqual(v.chosen.items.filter(i => i.name === 'Passata rustica').length, 2);
  assert.strictEqual(v.chosen.items.filter(i => i.name === 'Pasta sfoglia').length, 2);
});

test('nessuna lettura quadra: consenso = lettura piu vicina, dubbio chiaro', () => {
  const a = scontrino(righeBase.slice(0, 5), '12,55');
  const b = scontrino(righeBase.slice(0, 8), '12,55');
  const v = C.compareReceiptReadings([a, b]);
  assert.strictEqual(v.verified, false);
  assert.strictEqual(v.chosen.items.length, 8);
  assert.ok(v.quadrature.difference > 0);
});

test('sezioni sovrapposte: overlap deduplicato una sola volta', () => {
  const sez1 = ['LATTE 4 0,85', 'PANE 4 2,00', 'PASSATA RUSTICA 4 0,79', 'PASSATA RUSTICA 4 0,79'].join('\n');
  const sez2 = ['PASSATA RUSTICA 4 0,79', 'PASSATA RUSTICA 4 0,79', 'OLIO EVO 4 5,00', 'TOTALE COMPLESSIVO 9,43'].join('\n');
  const unito = C.mergeOcrSectionTexts([sez1, sez2]);
  const r = C.parseReceipt(unito);
  assert.strictEqual(r.items.length, 5);
  assert.strictEqual(r.check.difference, 0);
});

test('nomi abbreviati e genere acquisto', () => {
  const casi = [
    ['STUFFER PAS.SFOGLIA RET.', 'Pasta sfoglia', 'Alimentari'],
    ['POMPAD.INF.ZENZEROLIHONE', 'Infuso zenzero e limone', 'Alimentari'],
    ['POMPAD INF ZENZERO LIMONE', 'Infuso zenzero e limone', 'Alimentari'],
    ['SACCHETTO ORTOFRUTTA BIO', 'Sacchetto ortofrutta', 'Altro'],
  ];
  for (const [orig, nome, cat] of casi) {
    assert.strictEqual(C.simplifyReceiptName(orig), nome, orig);
    assert.strictEqual(C.receiptItemCategory(nome, {}, orig), cat, orig);
  }
});

test('interfaccia: spinner rotante al posto della scritta lettura', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'preview-integration.css'), 'utf8');
  assert.ok(app.includes('setOcrSpinner(status)'));
  assert.ok(!app.includes("status.textContent='Lettura del documento…'"));
  assert.ok(app.includes('mergeOcrSectionTexts'));
  assert.ok(css.includes('.ocr-spinner'));
  assert.ok(css.includes('@keyframes ocr-spin'));
  assert.ok(css.includes('prefers-reduced-motion'));
});
