'use strict';
/* Test con soli dati sintetici: nessun dato reale, nessun backup. */
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../preview-integration.js');

test('omogeneizzazione: varianti singolare/plurale e maiuscole', () => {
  const props = P.homogenizeProposals(['Regalo', 'regalo', 'regali', 'Latte', 'latte']);
  const regalo = props.find((p) => p.target === 'Regalo');
  assert.ok(regalo);
  assert.equal(regalo.variants.length, 3);
});

test('rinomina con annulla: importi e conti invariati', () => {
  const movs = [
    { id: '1', category: 'regali', amount: -10, accountId: 'a', date: '2026-01-01' },
    { id: '2', category: 'Regalo', amount: -5, accountId: 'a', date: '2026-01-02' },
  ];
  const { movements, undo } = P.applyRename(movs, 'category', ['regali'], 'Regalo');
  assert.equal(movements[0].category, 'Regalo');
  assert.equal(movements[0].amount, -10);
  const back = P.undoRename(movements, 'category', undo);
  assert.equal(back[0].category, 'regali');
});

test('dettaglio acquisti: sconto e reso sottratti, quadratura al centesimo', () => {
  const lines = [
    { name: 'Latte', category: 'Alimentari', qty: 2, fullPrice: 3.00, discount: 0.50 },
    { name: 'Pane', category: 'Alimentari', qty: 1, fullPrice: 2.00, discount: 0 },
    { name: 'Reso', category: 'Alimentari', qty: 1, fullPrice: 0, discount: 1.00 },
  ];
  const v = P.validatePurchaseDetail(3.50, lines);
  assert.equal(v.ok, true);
  assert.equal(P.validatePurchaseDetail(4.00, lines).difference, 0.50);
});

test('report acquisti per articolo e categoria', () => {
  const movs = [{ date: '2026-01-10', detailLines: [
    { name: 'Latte', category: 'Alimentari', qty: 2, fullPrice: 3, discount: 0 },
  ] }];
  const r = P.purchaseReport(movs, '2026-01-01', '2026-01-31');
  assert.equal(r.byItem[0].total, 3);
  assert.equal(r.byCategory.Alimentari, 3);
});

test('stato bollette', () => {
  assert.equal(P.billStatus({ paidAt: '2026-01-05', dueDate: '2026-01-01' }, '2026-01-10'), 'pagata');
  assert.equal(P.billStatus({ dueDate: '2026-02-01' }, '2026-01-10'), 'da pagare');
  assert.equal(P.billStatus({ dueDate: '2026-01-01' }, '2026-01-10'), 'da verificare');
});

test('investimento: prezzo unitario automatico', () => {
  const d = P.investmentDerived({ quantity: 10, totalAmount: 100, commission: 1.50 });
  assert.equal(d.unitPrice, 10);
  assert.equal(d.cashTotal, 101.50);
});

test('riconciliazione: gestione separata esclusa, giroconto neutro, futuri separati', () => {
  const checks = P.reconciliationChecks({
    accounts: [
      { id: 'cc', balance: 1000 },
      { id: 'carta', balance: -200 },
      { id: 'separata', balance: 500, separate: true },
    ],
    movements: [
      { id: 't1', transferId: 'g1', amount: -100, date: '2026-01-05' },
      { id: 't2', transferId: 'g1', amount: 100, date: '2026-01-05' },
      { id: 'f1', amount: -50, date: '2027-01-01' },
    ],
    asOf: '2026-06-01',
    netWorth: 800,
  });
  assert.ok(checks.every((c) => c.ok), JSON.stringify(checks));
});
