'use strict';
/* Scontrino lungo su pagina A4 quasi vuota, colonna IVA, intestazione
   tagliata, confronto per riga, auto-crop, nomi semplificati e
   categorie. Solo dati sintetici anonimi: nessun dato reale. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require(path.join(__dirname, '..', 'core.js'));

const prodotti = [
  'LATTE UHT INTERO', 'PANE GR 250', 'PASTA SFOGLIA STUFFER',
  'HAMBURGER ANGUS BOVINO', 'PASTA ROSA CROIS ALBIC', 'LEMON SODA LATTINA',
  'PEPERONI', 'POMODORO', 'SACCHETTO ORTOFRUTTA', 'PASSATA RUSTICA',
  'OLIO EVO LT 1', 'UOVA X6', 'MOZZARELLA', 'PROSCIUTTO COTTO',
  'MORTADELLA', 'BISCOTTI INTEGRALI', 'ACQUA FRIZZANTE', 'SUCCO ARANCIA',
  'YOGURT GRECO', 'FARINA 00 GR 1000',
];
function scontrinoLungo(modifica) {
  const righe = [];
  let totaleCentesimi = 0;
  for (let i = 0; i < 45; i++) {
    const nome = prodotti[i % prodotti.length];
    const iva = [4, 10, 22][i % 3];
    const prezzo = 90 + ((i * 37) % 420);
    totaleCentesimi += prezzo;
    const euro = (prezzo / 100).toFixed(2).replace('.', ',');
    righe.push(`${nome} ${iva} ${euro}`);
  }
  const totale = (totaleCentesimi / 100).toFixed(2).replace('.', ',');
  let testo = [
    'P.IVA 01234567890',
    'DOCUMENTO COMMERCIALE',
    'DESCRIZIONE IVA PREZZO',
    ...righe,
    `TOTALE COMPLESSIVO ${totale}`,
  ].join('\n');
  if (modifica) testo = modifica(testo, righe);
  return testo;
}

test('scontrino lungo 45 righe colonna IVA, intestazione tagliata: merchant vuoto, quadratura ok', () => {
  const r = C.parseReceipt(scontrinoLungo());
  assert.strictEqual(r.merchant, '');
  assert.strictEqual(r.items.length, 45);
  assert.strictEqual(r.check.ok, true);
  assert.strictEqual(r.check.difference, 0);
  // Colonna IVA tolta, prezzo unitario = totale riga, sconto vuoto.
  assert.strictEqual(r.items[0].name, 'Latte');
  assert.strictEqual(r.items[0].qty, 1);
  assert.strictEqual(r.items[0].unitPrice, r.items[0].total);
  assert.strictEqual(r.items[0].discount, null);
  assert.ok(r.items.every(i => !/\b(?:4|10|22)$/.test(i.name)));
});

test('merchant vuoto in entrambe le letture non blocca: verificato se il conto torna', () => {
  const v = C.compareReceiptReadings([scontrinoLungo(), scontrinoLungo()]);
  assert.strictEqual(v.verified, true);
  assert.deepStrictEqual(v.conflicts, []);
  assert.strictEqual(v.chosen.merchant, '');
  assert.strictEqual(v.quadrature.ok, true);
  assert.strictEqual(v.quadrature.difference, 0);
});

test('una lettera diversa in un nome, importi identici: non blocca tutto', () => {
  const altra = scontrinoLungo(t => t.replace('MORTADELLA', 'HORTADELLA'));
  const v = C.compareReceiptReadings([scontrinoLungo(), altra]);
  assert.strictEqual(v.verified, true);
  assert.deepStrictEqual(v.conflicts, []);
  assert.ok(v.chosen.items.some(i => i.name === 'Mortadella'));
});

test('nome diverso ma vicino tra 2 letture: scelto il piu plausibile, niente blocco', () => {
  const a = 'P.IVA 01234567890\nDOCUMENTO COMMERCIALE\nDESCRIZIONE IVA PREZZO\nLATTE 4 1,50\nPANE 4 2,00\nTOTALE 3,50';
  const b = a.replace('LATTE', 'IATTE');
  const v = C.compareReceiptReadings([a, b]);
  assert.strictEqual(v.verified, true);
  assert.strictEqual(v.chosen.items[0].name, 'Latte');
});

test('tre letture: maggioranza nome per riga', () => {
  const base = 'NEGOZIO PROVA\nLATTE 1,50\nPANE 2,00\nTOTALE 3,50';
  const altra = base.replace('PANE', 'PANO');
  const v = C.compareReceiptReadings([base, altra, base]);
  assert.strictEqual(v.verified, true);
  assert.strictEqual(v.chosen.items[1].name, 'Pane');
});

test('riga con importo discorde: conflitto solo su quella riga, quadratura del consenso ok', () => {
  const altra = scontrinoLungo((t, righe) => t.replace(righe[10], righe[10].replace(/[\d,]+$/, '9,99')));
  const v = C.compareReceiptReadings([scontrinoLungo(), altra]);
  assert.strictEqual(v.verified, false);
  const righeConflitto = v.conflicts.filter(c => c.field.startsWith('item-'));
  assert.strictEqual(righeConflitto.length, 1);
  assert.strictEqual(righeConflitto[0].rowIndex, 10);
  assert.ok(!v.conflicts.some(c => c.field === 'items'));
  // La lettura che quadra fa da consenso: niente conflitto quadratura doppione.
  assert.strictEqual(v.quadrature.ok, true);
  assert.ok(!v.conflicts.some(c => c.field === 'quadrature'));
});

test('merchant presente in una sola lettura: si tiene quello letto, niente conflitto', () => {
  const conNegozio = scontrinoLungo(t => 'SUPERMERCATO PROVA\n' + t);
  const v = C.compareReceiptReadings([scontrinoLungo(), conNegozio]);
  assert.strictEqual(v.verified, true);
  assert.strictEqual(v.chosen.merchant, 'SUPERMERCATO PROVA');
});

test('merchant mai da riga articolo o documento commerciale', () => {
  const r = C.parseReceipt('DOCUMENTO COMMERCIALE\nP.IVA 01234567890\nLATTE 1,50\nTOTALE 1,50');
  assert.strictEqual(r.merchant, '');
  const intestazione = C.parseReceipt('SUPERMERCATO PROVA\nVia Roma 1\nLATTE 1,50\nTOTALE 1,50');
  assert.strictEqual(intestazione.merchant, 'SUPERMERCATO PROVA');
});

test('colonna IVA con tab e percentuale; pesi e formati non mangiati dall IVA', () => {
  const r = C.parseReceipt([
    'DESCRIZIONE\tIVA\tPREZZO',
    'LATTE\t4\t1,81',
    'PANE GR 250 4 2,00',
    'UOVA X6 10 2,50',
    'OLIO LT.1 4% 5,00',
    'FARINA 00 GR 1000 4 1,00',
    'TOTALE 12,31',
  ].join('\n'));
  assert.deepStrictEqual(r.items.map(i => [i.name, i.qty, i.unitPrice, i.total]), [
    ['Latte', 1, 1.81, 1.81],
    ['Pane', 1, 2, 2],
    ['Uova', 1, 2.5, 2.5],
    ['Olio', 1, 5, 5],
    ['Farina 00', 1, 1, 1],
  ]);
  assert.strictEqual(r.check.ok, true);
});

test('crop: fascia sinistra occupata su pagina bianca con filigrana chiara', () => {
  const w = 1000, h = 1400;
  const lum = new Uint8Array(w * h).fill(255);
  // Filigrana chiara su tutta la pagina: sopra soglia, ignorata.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x + y) % 7 === 0) lum[y * w + x] = 205;
  // Testo scontrino nella fascia sinistra (28% larghezza).
  for (let y = 80; y < 1320; y += 18) for (let x = 30; x < 280; x += 6) lum[y * w + x] = 40;
  // Macchia isolata a destra: densita troppo bassa, ignorata.
  lum[700 * w + 900] = 0; lum[701 * w + 901] = 0;
  const box = C.ocrContentBox(lum, w, h);
  assert.strictEqual(box.cropped, true);
  assert.ok(box.x <= 30 && box.width < w * 0.4, JSON.stringify(box));
  assert.ok(box.y <= 80 && box.height > h * 0.8, JSON.stringify(box));
});

test('crop: pagina piena resta intera (estratto conto)', () => {
  const w = 800, h = 1100;
  const lum = new Uint8Array(w * h).fill(255);
  for (let y = 30; y < h - 30; y += 16) for (let x = 30; x < w - 30; x += 6) lum[y * w + x] = 50;
  const box = C.ocrContentBox(lum, w, h);
  assert.strictEqual(box.cropped, false);
  assert.strictEqual(box.width, w);
  assert.strictEqual(box.height, h);
});

test('nomi semplificati senza marca: esempi richiesti', () => {
  const casi = [
    ['HAMBURGER ANGUS BOVINO', 'Hamburger', 'Alimentari'],
    ['PASTA ROSA CROIS ALBIC', "Croissant all'albicocca", 'Alimentari'],
    ['LEMON SODA LATTINA', 'Lemon soda', 'Alimentari'],
    ['PEPERONI', 'Peperoni', 'Alimentari'],
    ['SACCHETTO ORTOFRUTTA', 'Sacchetto ortofrutta', 'Altro'],
    ['POMODORO', 'Pomodoro', 'Alimentari'],
    ['PASTA SFOGLIA STUFFER', 'Pasta sfoglia', 'Alimentari'],
    ['LATTE UHT', 'Latte', 'Alimentari'],
    ['LATTE SOIA', 'Latte di soia', 'Alimentari'],
    ['PASSATA RUSTICA', 'Passata rustica', 'Alimentari'],
    ['PASSATA POMODORO', 'Passata di pomodoro', 'Alimentari'],
    ['BIBITA ARANCIA LATTINA SLEEK 33CL', "Bibita all'arancia", 'Alimentari'],
    ['CARTA IGIENICA', 'Carta igienica', 'Casa'],
    ['TOVAGLIOLI', 'Tovaglioli', 'Altro'],
    ['SHOPPERS BIO', 'Sacchetto', 'Altro'],
  ];
  for (const [originale, nome, categoria] of casi) {
    assert.strictEqual(C.simplifyReceiptName(originale), nome, originale);
    assert.strictEqual(C.receiptItemCategory(nome, {}, originale), categoria, originale);
  }
});

test('categorie esistenti soltanto, quasi niente Altro tra alimentari', () => {
  const r = C.parseReceipt(scontrinoLungo());
  const categorie = new Set(r.items.map(i => i.category));
  for (const c of categorie) assert.ok(C.categories.includes(c), c);
  const altro = r.items.filter(i => i.category === 'Altro');
  assert.ok(altro.every(i => i.name.startsWith('Sacchetto')), JSON.stringify(altro));
});

test('correzione nomi prudente: non corregge nomi gia giusti ne marchi', () => {
  assert.strictEqual(C.correctReceiptName('MORTADELLA'), 'MORTADELLA');
  assert.strictEqual(C.correctReceiptName('HORTADELLA'), 'MORTADELLA');
  assert.strictEqual(C.correctReceiptName('STUFFER'), 'STUFFER');
  assert.strictEqual(C.correctReceiptName('RESO BOTTIGLIE'), 'RESO BOTTIGLIE');
});

test('interfaccia: auto-crop, conto torna essenziale, scelta per riga', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(app.includes('C.ocrContentBox(luminance'));
  assert.ok(app.includes('ctx.drawImage(source,sx,sy,sw,sh'));
  assert.ok(app.includes('Conto torna: righe'));
  assert.ok(app.includes('differenza 0,00'));
  assert.ok(app.includes('applyOcrItemChoice'));
  assert.ok(app.includes("field.startsWith('item-')"));
  assert.ok(app.includes('verification?.chosen'));
  // Niente doppio riquadro mismatch nel pannello documento.
  assert.ok(!app.includes('receipt-mismatch'));
});
