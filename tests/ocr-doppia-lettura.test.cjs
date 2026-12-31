'use strict';
/* Doppia lettura OCR con verifica incrociata. Solo scontrini sintetici
   tipo Lidl/Tosano con sconto articolo, sconto negozio e reso:
   nessun dato reale, nessun backup. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require(path.join(__dirname, '..', 'core.js'));

const lidl = [
  'LIDL ITALIA',
  'Documento n. 1234',
  '29/12/2026',
  'LATTE INTERO 1,50',
  'PANE 2,00',
  'SCONTO ARTICOLO 0,50',
  'RESO BOTTIGLIE -0,50',
  'TOTALE 2,50',
].join('\n');

test('letture concordi e quadratura corretta: dati verificati', () => {
  const v = C.compareReceiptReadings([lidl, lidl]);
  assert.strictEqual(v.status, 'verified');
  assert.strictEqual(v.verified, true);
  assert.deepStrictEqual(v.conflicts, []);
  assert.strictEqual(v.quadrature.ok, true);
  assert.strictEqual(v.quadrature.difference, 0);
  assert.strictEqual(v.chosen.total, 2.5);
  assert.strictEqual(v.chosen.documentNumber, '1234');
  // Sconto articolo associato al pane e reso bottiglie sottratti:
  // 1,50 + (2,00 - 0,50) - 0,50 = 2,50, quadratura al centesimo.
  const pane = v.chosen.items.find(i => i.name === 'Pane');
  assert.strictEqual(pane.unitPrice, 2);
  assert.strictEqual(pane.discount, 0.5);
  assert.strictEqual(pane.total, 1.5);
  assert.strictEqual(v.chosen.items.filter(i => i.total < 0).length, 1);
  assert.strictEqual(v.chosen.items[0].discount, null);
});

test('totale discorde tra le due letture: dubbio con entrambi i valori', () => {
  const altra = lidl.replace('TOTALE 2,50', 'TOTALE 2,60');
  const v = C.compareReceiptReadings([lidl, altra]);
  assert.strictEqual(v.status, 'doubt');
  assert.strictEqual(v.verified, false);
  const totale = v.conflicts.find(c => c.field === 'total');
  assert.ok(totale, 'conflitto sul totale segnalato');
  assert.deepStrictEqual(totale.raw, [2.5, 2.6]);
});

test('quadratura rotta anche con letture concordi: dubbio, mai verificato', () => {
  const rotto = lidl.replace('TOTALE 2,50', 'TOTALE 9,99');
  const v = C.compareReceiptReadings([rotto, rotto]);
  assert.strictEqual(v.status, 'doubt');
  assert.strictEqual(v.quadrature.ok, false);
  assert.ok(v.conflicts.some(c => c.field === 'quadrature'));
});

test('sconto letto in una sola lettura: conflitto sulle singole righe', () => {
  const senzaSconto = lidl.replace('SCONTO ARTICOLO 0,50\n', '');
  const v = C.compareReceiptReadings([lidl, senzaSconto]);
  assert.strictEqual(v.status, 'doubt');
  assert.ok(v.conflicts.some(c => c.field.startsWith('item-')));
  assert.ok(!v.conflicts.some(c => c.field === 'items' || c.field === 'discounts'));
});

test('terza lettura mirata: la maggioranza risolve il dubbio', () => {
  const altra = lidl.replace('TOTALE 2,50', 'TOTALE 2,60');
  const v = C.compareReceiptReadings([lidl, altra, lidl]);
  assert.strictEqual(v.status, 'verified');
  assert.strictEqual(v.chosen.total, 2.5);
});

test('data o negozio discordi: dubbio segnalato campo per campo', () => {
  const altra = lidl.replace('29/12/2026', '28/12/2026');
  const v = C.compareReceiptReadings([lidl, altra]);
  assert.strictEqual(v.status, 'doubt');
  assert.ok(v.conflicts.some(c => c.field === 'date'));
});

test('una sola lettura non certifica mai: dubbio', () => {
  const v = C.compareReceiptReadings([lidl]);
  assert.strictEqual(v.status, 'doubt');
  assert.strictEqual(v.verified, false);
});

test('interfaccia: salvataggio bloccato finche il dubbio non e risolto', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  // Seconda lettura indipendente e terza mirata binarizzata.
  assert.ok(app.includes('compareReceiptReadings(passes.map'));
  assert.ok(app.includes('binarizeCanvas'));
  // Pannello di scelta con i valori delle letture.
  assert.ok(app.includes('ocrVerificationHTML'));
  assert.ok(app.includes('wireOcrChoices'));
  // Guardie: form operazione e conferma documento non salvano col dubbio aperto.
  assert.ok(app.includes('if(ocrDoubtPending.size)return invalid'));
  assert.ok(app.includes('if(docDraft.ocrPending?.size)return toast'));
  assert.ok(app.includes('nulla è stato salvato'));
});
