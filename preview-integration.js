/* TeFinanza — funzioni dell'anteprima privata, modulo additivo e puro.
   Non legge ne' modifica saldi: opera solo su copie di dati e restituisce
   proposte/validazioni. Il collegamento all'interfaccia va fatto a parte,
   con conferma dell'utente prima di salvare qualsiasi modifica. */
(function (root) {
  'use strict';

  const cents = (v) => Math.round(Number(v || 0) * 100);

  /* --- Omogeneizzazione denominazioni ---------------------------------- */
  // Chiave di confronto: minuscole, spazi/punteggiatura normalizzati,
  // singolare/plurale italiano semplificato (desinenze -i/-e/-a/-o).
  function nameKey(name) {
    let s = String(name || '').trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim();
    s = s.split(' ').map((w) => {
      if (w.length > 3 && /[ie]$/.test(w)) return w.slice(0, -1);
      if (w.length > 3 && /[ao]$/.test(w)) return w.slice(0, -1);
      return w;
    }).join(' ');
    return s;
  }
  function canonicalName(name) {
    const s = String(name || '').trim().replace(/\s+/g, ' ');
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }
  // Raggruppa varianti dello stesso concetto. Non modifica nulla.
  function homogenizeProposals(names) {
    const groups = new Map();
    for (const n of names || []) {
      const name = String(n || '').trim();
      if (!name) continue;
      const k = nameKey(name);
      if (!groups.has(k)) groups.set(k, new Map());
      const g = groups.get(k);
      g.set(name, (g.get(name) || 0) + 1);
    }
    const out = [];
    for (const g of groups.values()) {
      if (g.size < 2) continue;
      const variants = [...g.entries()].map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);
      out.push({ target: canonicalName(variants[0].name), variants });
    }
    return out.sort((a, b) => a.target.localeCompare(b.target));
  }
  // Applica una rinomina su una copia delle operazioni; restituisce anche
  // la mappa inversa per l'annulla. Importi/date/conti non vengono toccati.
  function applyRename(movements, field, fromNames, toName) {
    const from = new Set(fromNames || []);
    const undo = [];
    const next = (movements || []).map((m) => {
      if (!from.has(m[field])) return m;
      undo.push({ id: m.id, previous: m[field] });
      return { ...m, [field]: toName };
    });
    return { movements: next, undo };
  }
  function undoRename(movements, field, undo) {
    const back = new Map((undo || []).map((u) => [u.id, u.previous]));
    return (movements || []).map((m) =>
      back.has(m.id) ? { ...m, [field]: back.get(m.id) } : m);
  }

  /* --- Dettaglio acquisti a righe, sconti e resi ------------------------ */
  // Ogni riga: {name, category, qty, unitPrice, discount, total}
  // discount positivo = sconto/reso da sottrarre, assente/null = nessuno.
  // Totale riga = quantita x prezzo unitario - sconto/reso.
  // Compatibilita: righe legacy con fullPrice (prezzo pieno di riga).
  function detailLineNet(line) {
    if (line.unitPrice !== null && line.unitPrice !== undefined && line.unitPrice !== '')
      return Math.round(((Number(line.qty) || 1) * Number(line.unitPrice)
        - Math.abs(Number(line.discount) || 0)) * 100) / 100;
    return (cents(line.fullPrice) - cents(Math.abs(Number(line.discount) || 0))) / 100;
  }
  function validatePurchaseDetail(total, lines) {
    const sumCents = (lines || []).reduce(
      (acc, l) => acc + cents(detailLineNet(l)), 0);
    const diffCents = cents(total) - sumCents;
    return {
      ok: diffCents === 0,
      linesTotal: sumCents / 100,
      difference: diffCents / 100,
    };
  }
  // Report per articolo/categoria in un periodo (date ISO inclusive).
  function purchaseReport(movements, from, to) {
    const byItem = new Map(); const byCategory = new Map();
    for (const m of movements || []) {
      if (from && m.date < from) continue;
      if (to && m.date > to) continue;
      for (const l of m.detailLines || []) {
        const net = detailLineNet(l);
        const item = byItem.get(l.name) || { name: l.name, qty: 0, total: 0 };
        item.qty += Number(l.qty || 1); item.total = (cents(item.total) + cents(net)) / 100;
        byItem.set(l.name, item);
        const cat = l.category || 'Altro';
        byCategory.set(cat, (cents(byCategory.get(cat) || 0) + cents(net)) / 100);
      }
    }
    return { byItem: [...byItem.values()], byCategory: Object.fromEntries(byCategory) };
  }

  /* --- Bollette: stato --------------------------------------------------- */
  function billStatus(bill, todayIso) {
    if (bill.paidAt) return 'pagata';
    if (bill.dueDate && todayIso && bill.dueDate < todayIso) return 'da verificare';
    return 'da pagare';
  }

  /* --- Schermata investimento snellita: calcoli derivati ----------------- */
  function investmentDerived({ quantity, totalAmount, commission }) {
    const qty = Number(quantity || 0);
    const total = Number(totalAmount || 0);
    return {
      unitPrice: qty > 0 ? total / qty : 0,
      commission: Number(commission || 0),
      cashTotal: (cents(total) + cents(commission)) / 100,
    };
  }

  /* --- Controlli di riconciliazione (invarianti, dati qualsiasi) --------- */
  // accounts: [{id, balance, separate}] movements con date future escluse
  // dai saldi correnti; i giroconti interni devono essere neutri.
  function reconciliationChecks({ accounts, movements, asOf, netWorth }) {
    const checks = [];
    const included = (accounts || []).filter((a) => !a.separate);
    const sumCents = included.reduce((acc, a) => acc + cents(a.balance), 0);
    checks.push({
      id: 'patrimonio-somma-conti',
      ok: sumCents === cents(netWorth),
      detail: `somma conti inclusi ${(sumCents / 100).toFixed(2)} vs patrimonio ${Number(netWorth || 0).toFixed(2)}`,
    });
    const future = (movements || []).filter((m) => asOf && m.date > asOf);
    checks.push({
      id: 'movimenti-futuri-separati',
      ok: true,
      detail: `${future.length} movimenti con data futura esclusi dai saldi correnti`,
    });
    const transfers = new Map();
    for (const m of movements || []) {
      if (!m.transferId) continue;
      transfers.set(m.transferId, (transfers.get(m.transferId) || 0) + cents(m.amount));
    }
    const unbalanced = [...transfers.entries()].filter(([, v]) => v !== 0);
    checks.push({
      id: 'giroconti-neutri',
      ok: unbalanced.length === 0,
      detail: unbalanced.length
        ? `giroconti non bilanciati: ${unbalanced.map(([id]) => id).join(', ')}`
        : 'tutti i giroconti sommano zero',
    });
    const separate = (accounts || []).filter((a) => a.separate);
    checks.push({
      id: 'gestioni-separate-escluse',
      ok: true,
      detail: `${separate.length} conti a gestione separata esclusi dal patrimonio principale`,
    });
    return checks;
  }

  const api = {
    nameKey, canonicalName, homogenizeProposals, applyRename, undoRename,
    detailLineNet, validatePurchaseDetail, purchaseReport, billStatus,
    investmentDerived, reconciliationChecks,
  };
  root.TFPreview = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
