/* TeFinanza — collegamento additivo delle funzioni anteprima alle schermate
   esistenti. Non modifica logica saldi, OCR o salvataggio: inietta pannelli
   che delegano ai controlli già presenti e validazioni in sola lettura.
   L'unica scrittura è l'omogeneizzazione confermata dall'utente, con
   istantanea di annullamento in localStorage prima di applicarla. */
(function () {
  'use strict';
  if (!window.TFPreview) return;
  const P = window.TFPreview;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  document.body.classList.add('tf-preview');

  function readState() {
    try { return JSON.parse(localStorage.getItem('tefinanza-family-v1') || 'null'); }
    catch { return null; }
  }

  /* --- Inserimento operazione: un solo pannello documento ---------------
     Resta il riquadro originale dell'app (#movementReceiptBox): e quello
     specifico e corretto, con il pulsante OCR esistente, lo stato di
     lettura, l'allegato dell'originale e la compilazione dei campi.
     Il pannello aggiunto in alto dall'integrazione anteprima duplicava
     gli stessi percorsi (scan e PDF/foto cliccavano lo stesso pulsante)
     ed e stato rimosso. La sua unica funzione non presente nel riquadro
     originale, l'ingresso all'importazione CSV dell'estratto, e integrata
     qui sotto come secondo pulsante dello stesso pannello. */
  function enhanceMovementForm(form) {
    if (!form || form.dataset.tfPreview) return;
    form.dataset.tfPreview = '1';
    const box = $('#movementReceiptBox', form);
    if (box && !box.dataset.tfDocSingle) {
      box.dataset.tfDocSingle = '1';
      const sheet = document.createElement('button');
      sheet.type = 'button'; sheet.className = 'btn';
      sheet.dataset.tfDoc = 'sheet';
      sheet.textContent = 'Carica estratto CSV';
      sheet.title = 'Estratto bancario in CSV (da Excel: Salva con nome, CSV)';
      sheet.addEventListener('click', () => {
        const c = $('#csvFile'); if (c) c.click();
      });
      const status = $('#movementFileStatus', box);
      if (status) status.before(sheet); else box.append(sheet);
    }
    enhanceDetailLines(form);
    enhanceInvestment(form);
  }

  /* --- Altri dettagli: prezzo pieno, sconto/reso, netto ---------------- */
  function enhanceDetailLines(form) {
    const box = $('#itemInputs', form); if (!box) return;
    const details = box.closest('details');
    if (details) {
      const summary = details.querySelector('summary');
      if (summary && !/altri dettagli/i.test(summary.textContent))
        summary.textContent = 'Altri dettagli facoltativi — ' + summary.textContent;
    }
    const wireRow = (row) => {
      if (row.dataset.tfDetail) return; row.dataset.tfDetail = '1';
      const total = row.querySelector('[data-item="total"]'); if (!total) return;
      const full = document.createElement('input');
      full.type = 'number'; full.step = '.01'; full.placeholder = 'Prezzo pieno';
      full.setAttribute('aria-label', 'Prezzo pieno riga EUR'); full.dataset.tfFull = '';
      const disc = document.createElement('input');
      disc.type = 'number'; disc.step = '.01'; disc.placeholder = 'Sconto/reso';
      disc.setAttribute('aria-label', 'Sconto o reso riga EUR da sottrarre'); disc.dataset.tfDisc = '';
      total.before(full, disc);
      const recalc = () => {
        if (full.value === '' && disc.value === '') return;
        total.value = P.detailLineNet({
          fullPrice: Number(full.value || 0), discount: Number(disc.value || 0),
        }).toFixed(2);
        total.dispatchEvent(new Event('input', { bubbles: true }));
      };
      full.addEventListener('input', recalc);
      disc.addEventListener('input', recalc);
    };
    $$('.receipt-item', box).forEach(wireRow);
    new MutationObserver(() => $$('.receipt-item', box).forEach(wireRow))
      .observe(box, { childList: true });
  }

  /* --- Investimento snello: un unico percorso compatto -----------------
     Titolo una volta sola, propagato a causale e negozio; conto generico,
     categoria, causale, negozio e collegamento nascosti e compilati in
     automatico. Restano visibili: data, acquisto/vendita, titolo,
     dossier, conto di regolamento, quantita, importo totale subito
     sotto, prezzo per titolo automatico, commissione con specifica.
     Dati salvati e calcoli invariati: si riordinano solo i campi
     esistenti, nessun campo di registrazione viene eliminato. */
  function enhanceInvestment(form) {
    const qty = form.elements.namedItem('securityQty');
    const amount = $('#movementAmount', form);
    const type = form.elements.namedItem('type');
    if (!qty || !amount || !type || form.dataset.tfInvest) return;
    form.dataset.tfInvest = '1';
    const el = (name) => form.elements.namedItem(name);
    const labelOf = (field) => field && field.closest('label');
    const security = el('security'), side = el('tradeSide');
    const box = $('#tradeCalculation', form);
    /* Titolo e importo totale dentro il riquadro titoli, in ordine:
       acquisto/vendita, titolo, dossier, regolamento, quantita,
       totale, prezzo automatico, commissione. */
    const securityHome = labelOf(security)?.parentElement;
    const amountHome = labelOf(amount)?.parentElement;
    const amountNext = labelOf(amount)?.nextElementSibling;
    if (box && security && labelOf(security)) {
      const sideLabel = labelOf(side);
      if (sideLabel) sideLabel.after(labelOf(security));
      const qtyLabel = labelOf(qty), amountLabel = labelOf(amount);
      if (qtyLabel && amountLabel) qtyLabel.after(amountLabel);
      const legend = box.querySelector('legend');
      if (legend) legend.textContent = 'Investimento';
    }
    const unit = el('securityUnitPrice');
    if (unit) { unit.readOnly = true; unit.tabIndex = -1;
      const l = labelOf(unit);
      if (l) l.firstChild.textContent = 'Prezzo per titolo (automatico) EUR'; }
    /* Campi secondari collassati: base importo e conto commissione. */
    const basis = el('tradeAmountBasis'), commAccount = el('commissionAccount');
    if (box && basis && commAccount && !$('.tf-invest-more', box)) {
      const more = document.createElement('details');
      more.className = 'tf-invest-more';
      more.innerHTML = '<summary>Altri campi (facoltativi)</summary>';
      box.append(more);
      if (labelOf(basis)) more.append(labelOf(basis));
      if (labelOf(commAccount)) more.append(labelOf(commAccount));
    }
    const out = document.createElement('p');
    out.className = 'small'; out.dataset.tfUnitPrice = '';
    labelOf(qty)?.after(out);
    const syncAuto = () => {
      if (type.value !== 'Investimento') return;
      const title = (security?.value || '').trim();
      const desc = el('description'), merchant = el('merchant');
      const category = el('category'), account = el('account');
      const cash = el('tradeCashAccount');
      if (category && !category.value) category.value = 'Investimenti';
      if (category) category.value = 'Investimenti';
      if (desc) desc.value = (side?.value === 'sell' ? 'Vendita ' : 'Acquisto ') + title;
      if (merchant) merchant.value = title;
      if (account && cash && cash.value) account.value = cash.value;
      if (commAccount && cash && !commAccount.dataset.userChoice)
        commAccount.value = cash.value;
    };
    const applySlim = () => {
      const slim = type.value === 'Investimento';
      form.classList.toggle('tf-invest-slim', slim);
      if (slim) { const sl = labelOf(side);
        if (sl && labelOf(security) && labelOf(security).parentElement !== sl.parentElement)
          sl.after(labelOf(security));
        const ql = labelOf(qty);
        if (ql && labelOf(amount) && labelOf(amount).parentElement !== ql.parentElement)
          ql.after(labelOf(amount));
        syncAuto(); }
      else { if (securityHome && labelOf(security) &&
               labelOf(security).parentElement !== securityHome)
          securityHome.append(labelOf(security));
        /* Importo di nuovo al suo posto: fuori dal riquadro titoli
           nascosto, visibile per spesa/entrata/giroconto. */
        if (amountHome && labelOf(amount) &&
            labelOf(amount).parentElement !== amountHome) {
          if (amountNext && amountNext.parentElement === amountHome)
            amountNext.before(labelOf(amount));
          else amountHome.append(labelOf(amount));
        } }
    };
    const update = () => {
      syncAuto();
      const d = P.investmentDerived({
        quantity: Number(qty.value || 0),
        totalAmount: Math.abs(Number(amount.value || 0)),
        commission: Number(el('tradeCommission')?.value || 0),
      });
      out.textContent = d.unitPrice
        ? 'Prezzo per titolo automatico: ' + d.unitPrice.toLocaleString('it-IT',
            { style: 'currency', currency: 'EUR', maximumFractionDigits: 6 }) +
          ' · Totale cassa con commissione: ' +
          d.cashTotal.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
        : '';
    };
    form.addEventListener('input', update);
    form.addEventListener('change', () => { applySlim(); update(); });
    form.addEventListener('submit', syncAuto, { capture: true });
    applySlim(); update();
  }

  /* --- Categorie: omogeneizzazione + controlli di riconciliazione ------ */
  function enhanceCategories() {
    const page = $('#categories');
    if (!page || page.dataset.tfPreview) return;
    page.dataset.tfPreview = '1';
    const host = document.createElement('section');
    host.className = 'tf-document-panel'; host.id = 'tfHomogenize';
    page.append(host);
    renderHomogenize(host);
  }
  function renderHomogenize(host) {
    const state = readState();
    if (!state || !Array.isArray(state.movements)) {
      host.innerHTML = '<b>Controllo dati</b><p class="small">Nessun archivio caricato.</p>';
      return;
    }
    const fields = [['category', 'Categorie'], ['description', 'Causali'], ['merchant', 'Esercizi']];
    let html = '<b>Controllo dati — omogeneizza denominazioni</b>' +
      '<p class="small">Varianti dello stesso concetto (singolare/plurale, maiuscole). ' +
      'Niente cambia senza la tua conferma; ogni applicazione è annullabile. ' +
      'Importi, date e conti non vengono toccati.</p>';
    let any = false;
    for (const [field, label] of fields) {
      const props = P.homogenizeProposals(state.movements.map((m) => m[field]));
      if (!props.length) continue; any = true;
      html += '<h3>' + label + '</h3>';
      for (const p of props) {
        const from = p.variants.map((v) => v.name).filter((n) => n !== p.target);
        html += '<div class="tf-homog-row"><span>' +
          p.variants.map((v) => esc(v.name) + ' (' + v.count + ')').join(' · ') +
          ' → <b>' + esc(p.target) + '</b></span> ' +
          '<button type="button" class="btn" data-tf-apply data-field="' + field +
          '" data-from="' + esc(JSON.stringify(from)) + '" data-to="' + esc(p.target) +
          '">Applica</button></div>';
      }
    }
    if (!any) html += '<p class="small">Nessuna variante da omogeneizzare.</p>';
    if (localStorage.getItem('tefinanza-preview-undo'))
      html += '<button type="button" class="btn" data-tf-undo>Annulla ultima omogeneizzazione</button>';
    const today = new Date().toISOString().slice(0, 10);
    const future = state.movements.filter((m) => m.date > today).length;
    const separate = (state.accounts || []).filter((a) => a.separateManagement).length;
    html += '<h3>Controlli di riconciliazione</h3><ul class="small">' +
      '<li>Movimenti con data futura separati dai saldi correnti: ' + future + '</li>' +
      '<li>Conti a gestione separata esclusi dal patrimonio principale: ' + separate + '</li>' +
      '<li>Operazioni totali: ' + state.movements.length + ' · Conti: ' +
      (state.accounts || []).length + '</li></ul>';
    host.innerHTML = html;
    host.querySelectorAll('[data-tf-apply]').forEach((b) => b.addEventListener('click', () => {
      const field = b.dataset.field, to = b.dataset.to;
      const from = JSON.parse(b.dataset.from);
      if (!confirm('Unificare ' + from.join(', ') + ' in «' + to + '»?')) return;
      const current = readState(); if (!current) return;
      localStorage.setItem('tefinanza-preview-undo',
        localStorage.getItem('tefinanza-family-v1'));
      const { movements } = P.applyRename(current.movements, field, from, to);
      current.movements = movements;
      localStorage.setItem('tefinanza-family-v1', JSON.stringify(current));
      location.reload();
    }));
    const undo = host.querySelector('[data-tf-undo]');
    if (undo) undo.addEventListener('click', () => {
      const snap = localStorage.getItem('tefinanza-preview-undo'); if (!snap) return;
      localStorage.setItem('tefinanza-family-v1', snap);
      localStorage.removeItem('tefinanza-preview-undo');
      location.reload();
    });
  }

  /* --- Bollette: riepilogo stati --------------------------------------- */
  function enhanceBills() {
    const page = $('#bills');
    if (!page || page.dataset.tfPreview) return;
    page.dataset.tfPreview = '1';
    const state = readState();
    if (!state || !Array.isArray(state.bills)) return;
    const today = new Date().toISOString().slice(0, 10);
    const counts = { 'pagata': 0, 'da pagare': 0, 'da verificare': 0 };
    for (const b of state.bills) counts[P.billStatus(b, today)]++;
    const bar = document.createElement('p');
    bar.innerHTML = Object.entries(counts).map(([s, n]) =>
      '<span class="tf-bill-status" data-status="' + s + '">' + s + ': ' + n + '</span>'
    ).join(' ');
    const summary = $('#billSummary', page);
    if (summary) summary.after(bar); else page.prepend(bar);
  }

  /* --- Struttura anteprima: navigazione 5 voci, inserimento rapido,
         panoramica riorganizzata. Solo presentazione/navigazione: ogni
         voce delega ai pulsanti esistenti, nessuna funzione rimossa. --- */
  const TF_PRIMARY = ['home', 'accounts', 'movements', 'bills'];
  function gotoPage(page) {
    const b = document.querySelector('#nav button[data-page="' + page + '"]');
    if (b) b.click();
  }
  function enhanceStructure() {
    if (document.body.dataset.tfStructure) return;
    const nav = $('#nav'); if (!nav) return;
    document.body.dataset.tfStructure = '1';
    /* Sidebar: 5 voci principali (Panoramica, Conti, Operazioni, Bollette,
       Altro); Altro espande tutte le altre sezioni esistenti. */
    $$('#nav button[data-page]').forEach((b) => {
      if (TF_PRIMARY.includes(b.dataset.page)) b.classList.add('tf-primary-nav');
      else b.classList.add('tf-secondary-nav');
    });
    const billsBtn = $('#nav button[data-page="bills"]');
    const altro = document.createElement('button');
    altro.type = 'button'; altro.className = 'tf-primary-nav tf-altro-nav';
    altro.textContent = '☰ Altro';
    altro.setAttribute('aria-expanded', 'false');
    if (billsBtn) billsBtn.after(altro);
    const sidebar = $('#appSidebar');
    altro.addEventListener('click', () => {
      const open = sidebar.classList.toggle('tf-show-all');
      altro.setAttribute('aria-expanded', String(open));
      altro.textContent = open ? '☰ Altro (chiudi)' : '☰ Altro';
    });
    /* Se la pagina attiva è secondaria, mostra tutte le voci. */
    const syncAltro = () => {
      const active = $('#nav button.active');
      if (active && !TF_PRIMARY.includes(active.dataset.page))
        sidebar.classList.add('tf-show-all');
      $$('.tf-bottom-nav button[data-tf-page]').forEach((b) =>
        b.classList.toggle('active', !!active && b.dataset.tfPage === active.dataset.page));
    };
    new MutationObserver(syncAltro).observe(nav,
      { attributes: true, subtree: true, attributeFilter: ['class'] });
    /* Barra inferiore (telefono): 5 voci come anteprima. */
    const bar = document.createElement('nav');
    bar.className = 'tf-bottom-nav'; bar.setAttribute('aria-label', 'Navigazione principale');
    bar.innerHTML =
      '<button type="button" data-tf-page="home">◫<span>Panoramica</span></button>' +
      '<button type="button" data-tf-page="accounts">▣<span>Conti</span></button>' +
      '<button type="button" data-tf-page="movements">⇄<span>Operazioni</span></button>' +
      '<button type="button" data-tf-page="bills">▤<span>Bollette</span></button>' +
      '<button type="button" data-tf-altro>☰<span>Altro</span></button>';
    document.body.append(bar);
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tfPage) gotoPage(b.dataset.tfPage);
      else { sidebar.classList.add('tf-show-all'); $('#menuToggle')?.click(); }
    });
    /* Panoramica come anteprima: patrimonio, scorciatoie, conti in
       evidenza subito dopo, poi indicatori e grafici esistenti. */
    const home = $('#home');
    if (home && !$('.tf-home-shortcuts', home)) {
      const strip = document.createElement('div');
      strip.className = 'tf-home-shortcuts';
      strip.innerHTML =
        '<button type="button" class="btn primary" data-tf-short="new">+ Nuova operazione</button>' +
        '<button type="button" class="btn" data-tf-short="documents">Scansiona documento</button>' +
        '<button type="button" class="btn" data-tf-short="bills">Bollette</button>' +
        '<button type="button" class="btn" data-tf-short="categories">Controllo dati</button>';
      const cash = $('.cash-summary', home);
      if (cash) cash.after(strip); else home.prepend(strip);
      strip.addEventListener('click', (e) => {
        const b = e.target.closest('[data-tf-short]'); if (!b) return;
        if (b.dataset.tfShort === 'new') { const n = $('#newMovement'); if (n) n.click(); }
        else gotoPage(b.dataset.tfShort);
      });
      const accHead = $('.account-section-head', home);
      const accCards = $('#homeAccounts', home);
      if (accHead && accCards) { strip.after(accHead); accHead.after(accCards); }
    }
    syncAltro();
  }

  function scan() {
    enhanceStructure();
    enhanceMovementForm($('#movementForm'));
    const mf = $('#movementForm'); if (mf) enhanceInvestment(mf);
    enhanceCategories();
    enhanceBills();
  }
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  scan();
})();
