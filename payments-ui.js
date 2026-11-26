'use strict';
let purchaseGenre='';
function utilityChoices(){return C.billChoices(state,'type')}
function supplierChoices(){return C.billChoices(state,'provider')}
function editBillChoices(){
 modal(`<form id="billChoicesForm"><h2>Fornitori e generi di utenza</h2>
 <label>Elenco<select name="field"><option value="provider">Fornitori</option><option value="type">Generi di utenza</option></select></label>
 <label>Voce da rinominare<select name="previous"></select></label>
 <label>Nuovo nome<input name="name" required maxlength="120"></label>
 <p class="small">Il nome sarà disponibile nelle prossime selezioni. Per cambiare un contratto esistente, usa Modifica utenza.</p>
 <div class="dialog-actions"><button type="button" class="btn" data-close>Chiudi</button><button class="btn primary">Salva voce</button></div></form>`);
 const form=$('#billChoicesForm');
 const refresh=()=>{
  form.elements.previous.innerHTML='<option value="">＋ Aggiungi voce</option>'+C.billChoices(state,form.elements.field.value).map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');
  form.elements.name.value='';
 };
 refresh();
 form.elements.field.onchange=refresh;
 form.elements.previous.onchange=()=>{form.elements.name.value=form.elements.previous.value};
 form.onsubmit=async event=>{
  event.preventDefault();
  const f=formValue(form);
  if(await change(s=>C.saveBillChoice(s,f.field,f.previous,f.name)))refresh();
 };
}
function utilityLabel(u){return u?u.name+' · '+u.provider+(u.active===false?' (cessata)':''):'Utenza non disponibile'}
function renderPayments(){
 if(!ready)return;
 const active=state.bills.filter(b=>!b.archived),paid=active.filter(b=>C.billStatus(state,b,today()).paid),pending=active.filter(b=>!C.billStatus(state,b,today()).paid),filter=$('#billStatusFilter').value,account=$('#billAccountFilter').value;
 $('#billAccountFilter').innerHTML=options(state.accounts.filter(a=>!a.paymentProvider).map(a=>a.name),account);
 $('#billSummary').innerHTML=`<div class="kpis"><div class="card"><small>Da pagare / confermare</small><strong>${pending.length}</strong><small>${euro(pending.reduce((v,b)=>v+b.amount,0))} · promemoria, esclusi dalle spese</small></div><div class="card"><small>Pagamenti riconciliati o confermati</small><strong>${euro(paid.reduce((v,b)=>v+b.amount,0))}</strong><small>${paid.length} bollette · già comprese nei movimenti</small></div><div class="card"><small>Utenze attive</small><strong>${state.utilities.filter(u=>u.active!==false).length}</strong></div></div>`;
 const type=$('#utilityTypeFilter').value;
 $('#utilityTypeFilter').innerHTML=options([...new Set([...utilityChoices(),...state.utilities.map(u=>u.type),...state.bills.map(b=>b.utilityType).filter(Boolean)])],type,'Tutte le utenze');
 const rows=state.bills.filter(b=>{let status=C.billStatus(state,b,today()),u=state.utilities.find(u=>u.id===b.utilityId),a=C.billAccount(state,b);return (filter==='archived'?b.archived:!b.archived)&&(filter!=='scheduled'||!status.paid&&C.billScheduledDate(b))&&(filter!=='paid'||status.paid)&&(filter!=='pending'||!status.paid)&&(filter!=='overdue'||!status.paid&&b.due<today())&&(!account||a?.name===account)&&(!type||(b.utilityType||u?.type)===type)}).sort((a,b)=>a.due.localeCompare(b.due));
 $('#billRows').innerHTML=rows.length?rows.map(b=>{let u=state.utilities.find(u=>u.id===b.utilityId),a=C.billAccount(state,b),status=C.billStatus(state,b,today());return `<article class="bill-card ${status.paid?'bill-paid':status.red?'bill-reminder':'bill-automatic'}"><div class="section-head"><h3>${esc(b.provider)} · ${euro(b.amount)}</h3><span class="badge">${esc(status.label)}</span></div><p>${esc(b.utilityType||u?.type||'')} · ${esc(a?.name||'Conto mancante')}<br>Fattura ${esc(b.invoiceNo||'senza numero')} · Emessa ${esc(b.issued)} · Scadenza <b>${esc(b.due)}</b>${b.periodStart&&b.periodEnd?`<br>Competenza ${esc(C.formatDate(b.periodStart))} – ${esc(C.formatDate(b.periodEnd))}`: ''}${C.billScheduledDate(b)?`<br>Registrazione programmata per il <b>${esc(C.formatDate(C.billScheduledDate(b)))}</b>`: ''}</p>${!status.paid&&status.automatic?'<p class="small">'+(u?.autoDebit?'Addebito automatico previsto':'Pagamento gestito altrove')+' · Non ancora confermato. L’app non esegue pagamenti.</p>':''}<div class="toolbar"><button class="btn" data-bill-edit="${esc(b.id)}">Apri / modifica</button>${!status.paid&&!b.archived?`<button class="btn primary" data-bill-pay="${esc(b.id)}">Verifica / conferma pagamento</button>`:''}${b.paymentId?`<button class="btn" data-edit="${esc(b.paymentId)}">Apri addebito</button>`:''}${b.docId?`<button class="btn" data-view-doc="${esc(b.docId)}">Documento</button>`:''}<button class="btn" data-bill-archive="${esc(b.id)}">${b.archived?'Ripristina promemoria':'Archivia'}</button></div></article>`}).join(''):'<p class="empty">Nessuna bolletta per questa ricerca. Registra una bolletta o acquisisci il suo PDF / foto.</p>';
 $('#utilityList').innerHTML=state.utilities.map(u=>`<div class="row" style="border-left:4px solid ${u.active===false?'#dc2626':'#2563eb'};padding-left:12px"><div class="row-text"><b style="color:${u.active===false?'#b91c1c':'#1d4ed8'}">${esc(u.name)}</b><span style="display:inline-block;margin-left:8px;color:${u.active===false?'#b91c1c':'#1d4ed8'};font-weight:600">${u.active===false?'● Cessato':'● Attivo'}</span><small>${esc(u.type)} · ${esc(u.provider)} · Addebito: ${esc(state.accounts.find(a=>a.id===u.accountId)?.name||'conto mancante')}${u.autoDebit?' · Domiciliazione prevista':''}${u.managedExternally?' · Gestita altrove':''}${u.active===false?' · Non attiva':''}${u.inferred?' · Rilevata dalle causali, verifica il contratto':''}</small></div><button class="btn" data-utility-edit="${esc(u.id)}">Modifica utenza</button><button class="btn" data-utility-retire="${esc(u.id)}">${u.active===false?'Riattiva contratto':'Cessa contratto'}</button><button class="btn" data-utility-delete="${esc(u.id)}">Elimina utenza</button><button class="btn" data-bill-new="${esc(u.id)}">＋ Bolletta</button></div>`).join('')||'<p class="empty">Aggiungi un’utenza e scegli il conto di addebito. I fornitori riconosciuti nei movimenti esistenti vengono proposti al primo aggiornamento.</p>';
 let used=new Set(state.bills.map(b=>b.paymentId).filter(Boolean)),debits=state.movements.filter(m=>m.type==='Spesa'&&!used.has(m.id)&&(C.providerInfo(m.description)||m.category==='Bollette')&&(!account||m.account===account));
 $('#billUnmatched').innerHTML=debits.length?`<p class="small">${debits.length} addebiti già presenti nei conti, senza bolletta associata. Sono già conteggiati nelle spese: aggiungi il documento per riconciliarli.</p><div class="table-wrap"><table><thead><tr><th>Data</th><th>Causale</th><th>Conto</th><th>Importo</th><th></th></tr></thead><tbody>${debits.map(m=>`<tr><td>${esc(C.formatDate(m.date))}</td><td>${esc(m.description)}</td><td>${esc(m.account)}</td><td>${euro(-m.amount)}</td><td><button class="btn" data-bill-from="${esc(m.id)}">Associa bolletta</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="small">Nessun addebito di utenza non associato per il conto selezionato.</p>';
 renderPurchaseGenres();
}
function renderPurchaseGenres(){renderPurchaseGenreChoices()}

function editUtility(id){if(!requiredAccounts())return;let old=state.utilities.find(u=>u.id===id),base=old||{name:'',provider:'',type:'Energia elettrica',accountId:state.accounts.find(a=>a.name==='Fineco CC')?.id||state.accounts[0].id,reference:'',autoDebit:false,managedExternally:false,active:true};modal(`<form id="utilityForm"><h2>${old?'Modifica':'Nuova'} utenza</h2><label>Nome dell’utenza<input name="name" value="${esc(base.name)}" required maxlength="120" placeholder="Es. Luce di casa"></label><label>Fornitore<input name="provider" list="utilitySuppliers" value="${esc(base.provider)}" required maxlength="120"></label><datalist id="utilitySuppliers">${supplierChoices().map(v=>`<option value="${esc(v)}">`).join("")}</datalist><label>Genere di utenza<input name="type" list="utilityKinds" value="${esc(base.type)}" required maxlength="120" placeholder="Scegli o scrivi un nuovo genere"></label><datalist id="utilityKinds">${utilityChoices().map(v=>`<option value="${esc(v)}">`).join("")}</datalist><label>Conto di addebito<select name="accountId">${state.accounts.filter(a=>!a.paymentProvider).map(a=>`<option value="${esc(a.id)}" ${a.id===base.accountId?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label><label>Codice cliente / POD / PDR, facoltativo<input name="reference" value="${esc(base.reference)}"></label><label class="check"><input name="autoDebit" type="checkbox" ${base.autoDebit?'checked':''}> Domiciliazione già attiva presso il fornitore / banca</label><label class="check"><input name="managedExternally" type="checkbox" ${base.managedExternally?'checked':''}> Pagamento gestito altrove: non evidenziare promemoria rossi</label><label class="check"><input name="active" type="checkbox" ${base.active!==false?'checked':''}> Utenza attiva</label><p class="small">Queste impostazioni descrivono il contratto: non attivano addebiti e non confermano il pagamento. Le bollette già registrate conservano il proprio conto di addebito.</p><div class="dialog-actions"><button type="button" class="btn" data-close>Annulla</button><button class="btn primary">Salva utenza</button></div></form>`);$('#utilityForm').onsubmit=async e=>{e.preventDefault();let f=formValue(e.target),u={...base,...f,id:old?.id||C.uid(),name:f.name.trim(),provider:f.provider.trim(),type:f.type.trim(),autoDebit:!!f.autoDebit,managedExternally:!!f.managedExternally,active:!!f.active,inferred:false};if(await change(s=>{if(old){for(const bill of s.bills.filter(b=>b.utilityId===old.id&&!b.utilityType))bill.utilityType=old.type;s.utilities[s.utilities.findIndex(x=>x.id===old.id)]=u}else s.utilities.push(u)}))$('#modal').close()}}
function startBillDocument(){if(!requiredAccounts())return;startDocument();$('#docKind').value='Bolletta / fattura';docDraft.kind='Bolletta / fattura'}
function editBill(id='',utilityId='',movementId='',fromDocument=false){
 if(!requiredAccounts())return;
 const old=state.bills.find(b=>b.id===id),m=state.movements.find(m=>m.id===movementId);
 const read=fromDocument?C.parseBill(docDraft.text,today()):{};
 const suggested=C.providerInfo(m?.description||'');
 const explicit=state.utilities.find(u=>u.id===(old?.utilityId||utilityId));
 const u=explicit||C.suggestBillUtility(state.utilities,fromDocument?read:suggested||{});
 const accounts=state.accounts.filter(a=>!a.paymentProvider);
 const account=accounts.find(a=>a.id===old?.accountId)||accounts.find(a=>a.name===m?.account)||
  accounts.find(a=>a.id===u?.accountId)||accounts.find(a=>a.name===docDraft?.account)||accounts[0];
 if(!account)return toast('Aggiungi un conto di addebito prima di registrare una bolletta.');
 const b=old||{id:C.uid(),utilityId:u?.id||'new',provider:read.provider||u?.provider||suggested?.provider||'',
  invoiceNo:read.invoiceNo||'',issued:read.issued||(fromDocument?'':m?.date||today()),due:read.due||'',
  amount:read.amount||(m?-m.amount:0),accountId:account?.id,periodStart:read.periodStart,periodEnd:read.periodEnd};
 const billType=old?.utilityType||(fromDocument?read.type:u?.type||suggested?.type)||'';
 const html=`<form id="billForm"><h2>${fromDocument?'Controlla la bolletta letta':old?'Modifica bolletta':'Registra bolletta'}</h2><p class="small">La bolletta entra nei pagamenti solo quando è collegata a un addebito effettivo o dopo conferma manuale. La registrazione non crea una spesa.</p><div class="form-grid"><label>Utenza<select id="billUtility" name="utilityId"><option value="new" ${b.utilityId==='new'?'selected':''}>＋ Nuova utenza con questi dati</option>${state.utilities.filter(u=>u.active!==false||u.id===b.utilityId).map(u=>`<option value="${esc(u.id)}" ${u.id===b.utilityId?'selected':''}>${esc(utilityLabel(u))}</option>`).join('')}</select></label><label id="billNewUtilityNameLabel" ${b.utilityId!=='new'?'hidden':''}>Nome nuova utenza<input name="newUtilityName" maxlength="120" placeholder="Es. Luce abitazione, Gas casa" value=""></label><label>Fornitore<input name="provider" list="billSuppliers" required maxlength="120" value="${esc(b.provider)}"></label><datalist id="billSuppliers">${supplierChoices().map(v=>`<option value="${esc(v)}">`).join("")}</datalist><label>Genere di utenza<input name="utilityType" list="billUtilityKinds" required maxlength="120" value="${esc(billType)}" placeholder="Scegli «Altra utenza» o digita un genere personalizzato"></label><datalist id="billUtilityKinds">${utilityChoices().map(v=>`<option value="${esc(v)}">`).join("")}</datalist><label>Numero fattura / bolletta<input name="invoiceNo" maxlength="80" value="${esc(b.invoiceNo)}"></label><label>Data emissione<input name="issued" type="date" lang="it-IT" required value="${b.issued}"></label><label>Competenza dal<input name="periodStart" type="date" value="${esc(b.periodStart||'')}"></label><label>Competenza al<input name="periodEnd" type="date" value="${esc(b.periodEnd||'')}"></label><label>Scadenza<input name="due" type="date" lang="it-IT" required value="${b.due}"></label><label>Totale da pagare EUR<input name="amount" type="number" min=".01" step=".01" required value="${b.amount||''}"></label><label>Conto di addebito<select name="accountId">${state.accounts.filter(a=>!a.paymentProvider).map(a=>`<option value="${esc(a.id)}" ${a.id===b.accountId?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label><label>Codice cliente / POD / PDR<input name="reference" value="${esc(b.reference||read.reference||u?.reference||'')}"></label></div><label class="check"><input name="scheduleDue" type="checkbox" ${b.scheduledForDue?'checked':''}> Inserisci al giorno della scadenza (senza confermare il pagamento)</label><p id="billSchedulePreview" class="small" aria-live="polite"></p><p class="small">La scadenza resta distinta dalla data di pagamento. La bolletta rimane da pagare finché non viene verificato un addebito.</p><div id="newUtilityFlags" ${b.utilityId!=='new'?'hidden':''}><label class="check"><input name="autoDebit" type="checkbox" ${read.autoDebit?'checked':''}> Domiciliazione già attiva: attendi l’addebito, senza promemoria rosso</label><label class="check"><input name="managedExternally" type="checkbox"> Pagamento gestito altrove: senza promemoria rosso</label></div>${fromDocument&&read.amountUncertain?'<p class="inline-error" role="status">Importo da verificare. Inserisci il totale effettivamente da pagare indicato sulla fattura.</p>':''}${fromDocument&&read.typeUncertain?'<p class="small">Genere da verificare. Seleziona il servizio indicato sulla fattura.</p>':''}${fromDocument?'<label class="check"><input id="billVerified" type="checkbox" required> Ho confrontato fornitore, numero, date, importo e conto con il documento originale.</label>':''}<p id="billFormError" class="inline-error" role="status"></p><div class="dialog-actions"><button type="button" class="btn" ${fromDocument?'id="cancelBillReview"':'data-close'}>Annulla</button><button class="btn primary" id="saveBill">${fromDocument?'Conferma bolletta e archivia documento':'Salva bolletta e verifica addebiti'}</button></div></form>`;
 if(fromDocument){$('#docReview').innerHTML=html;$('#cancelBillReview').onclick=()=>$('#docReview').innerHTML=''}else modal(html,true);
 const form=$('#billForm');
 const edited=new Set();
 for(const name of ['provider','accountId','utilityType','reference']){
  form.elements[name].addEventListener('input',()=>edited.add(name));
 }
 const updateSchedule=()=>{
  const due=form.elements.due.value;
  $('#billSchedulePreview').textContent=form.elements.scheduleDue.checked&&due?
   'Registrazione programmata per il '+C.formatDate(due):'';
 };
 form.elements.scheduleDue.onchange=updateSchedule;
 form.elements.due.oninput=updateSchedule;
 updateSchedule();
 $('#billUtility').onchange=e=>{
  const current=state.utilities.find(u=>u.id===e.target.value);
  $('#newUtilityFlags').hidden=!!current;
  $('#billNewUtilityNameLabel').hidden=!!current;
  if(current&&!old&&!fromDocument&&!m){
   for(const [field,value] of Object.entries({provider:current.provider,accountId:current.accountId,utilityType:current.type,reference:current.reference||''})){
    if(!edited.has(field))form.elements[field].value=value;
   }
  }
 };
 form.onsubmit=async e=>{
  e.preventDefault();
  const button=$('#saveBill');
  button.disabled=true;
  try{
   const f=formValue(form),next=structuredClone(state),provider=f.provider.trim(),utilityType=f.utilityType.trim();
   if(fromDocument&&!$('#billVerified').checked)throw Error('Confronta i dati con il documento prima di confermare');
   if(!provider||!utilityType)throw Error('Inserisci fornitore e genere di utenza.');
   let utility=next.utilities.find(u=>u.id===f.utilityId);
   if(!utility){
    utility={id:C.uid(),name:f.newUtilityName.trim()||provider+' · '+utilityType,provider,type:utilityType,
     accountId:f.accountId,reference:f.reference.trim(),autoDebit:!!f.autoDebit,managedExternally:!!f.managedExternally,active:true};
    next.utilities.push(utility);
   }
   for(const [field,value] of [['provider',provider],['type',utilityType]]){
    const stored=next.billChoiceLabels?.[field]?.some(entry=>C.normalized(entry.name)===C.normalized(value));
    if(!stored&&!C.billChoices(next,field).some(name=>C.normalized(name)===C.normalized(value)))C.saveBillChoice(next,field,'',value);
   }
   const record={...b,utilityId:utility.id,utilityType,provider,invoiceNo:f.invoiceNo.trim(),
    issued:f.issued,due:f.due,amount:C.round(Number(f.amount)),accountId:f.accountId,
    reference:f.reference.trim(),periodStart:f.periodStart,periodEnd:f.periodEnd,scheduledForDue:!!f.scheduleDue};
   const files=[];
 if(fromDocument){let hash=docDraft.file?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await docDraft.file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join(''):'';record.sourceSHA256=hash;if(C.duplicateBill(next,record))throw Error('Questo documento o numero di bolletta è già registrato');let doc={id:C.uid(),name:docDraft.file?.name||provider+'-'+record.invoiceNo+'.txt',kind:'Bolletta / fattura',date:record.issued,account:next.accounts.find(a=>a.id===record.accountId).name,merchant:provider,total:record.amount,text:docDraft.text,method:docDraft.method,sourceSHA256:hash};record.docId=doc.id;next.documents.push(doc);if(docDraft.file)files.push({id:doc.id,name:doc.name,blob:docDraft.file})}
 if(m){let used=next.bills.some(x=>x.id!==record.id&&x.paymentId===m.id);if(used||C.round(-m.amount)!==record.amount||next.accounts.find(a=>a.id===record.accountId)?.name!==m.account)throw Error('L’addebito scelto non coincide con conto e importo della bolletta');record.paymentId=m.id;record.paymentMode=m.manualPayment?'manual':'bank'}
 if(record.paymentId&&!C.validPayment({...next,bills:[record]},record)){delete record.paymentId;delete record.paymentMode}
 await commit(C.registerBill(next,record),files);if(fromDocument)$('#docModal').close();else $('#modal').close();showPage('bills');toast(C.validPayment(state,state.bills.find(x=>x.id===record.id))?'Bolletta registrata e addebito riconciliato. Nessuna spesa duplicata.':'Bolletta registrata: pagamento in attesa di verifica.')
 }catch(error){$('#billFormError').textContent=error.message;button.disabled=false}};
}
function reviewBillDocument(){editBill('','','',true)}
function payBill(id){let b=state.bills.find(b=>b.id===id),a=C.billAccount(state,b),used=new Set(state.bills.filter(x=>x.id!==id).map(x=>x.paymentId)),candidates=state.movements.filter(m=>m.account===a?.name&&m.type==='Spesa'&&C.round(-m.amount)===C.round(b.amount)&&!used.has(m.id)&&m.date<=today()).sort((a,b)=>b.date.localeCompare(a.date));modal(`<form id="payBillForm"><h2>Verifica il pagamento</h2><p><b>${esc(b.provider)} · ${euro(b.amount)}</b><br>Conto di addebito: ${esc(a?.name)}</p><label>Registrazione<select name="movementId"><option value="">Conferma un pagamento non ancora registrato</option>${candidates.map(m=>`<option value="${esc(m.id)}">Collega a ${esc(C.formatDate(m.date))} · ${esc(m.description)} · ${euro(-m.amount)}</option>`).join('')}</select></label><label>Data effettiva, solo per un nuovo pagamento<input name="date" type="date" lang="it-IT" value="${today()}" max="${today()}" required></label><label class="check"><input name="verified" type="checkbox" required> Confermo di aver pagato oppure verificato l’addebito selezionato.</label><p class="small">Collegare un addebito esistente non crea un’altra spesa. La conferma manuale senza addebito registra una sola uscita; una successiva importazione riconosce il pagamento se coincidono conto, importo, data entro 3 giorni e numero fattura o fornitore.</p><p id="payBillError" class="inline-error" role="status"></p><div class="dialog-actions"><button type="button" class="btn" data-close>Annulla</button><button class="btn primary" id="confirmBillPayment">Conferma pagamento</button></div></form>` ,true);$('#payBillForm').onsubmit=async e=>{e.preventDefault();let f=formValue(e.target);if(!f.verified)return;$('#confirmBillPayment').disabled=true;try{await commit(C.confirmBillPayment(state,id,{movementId:f.movementId,date:f.date,allowNew:true},today()));$('#modal').close();toast('Pagamento confermato una sola volta.')}catch(error){$('#payBillError').textContent=error.message;$('#confirmBillPayment').disabled=false}}}
$('#manageBillChoices').onclick=editBillChoices;$('#newUtility').onclick=()=>editUtility();$('#newBill').onclick=()=>editBill();$('#scanBill').onclick=startBillDocument;
for(const id of ['billStatusFilter','billAccountFilter','utilityTypeFilter'])$('#'+id).onchange=renderPayments;
$('#purchaseMacro').onchange=e=>{purchaseGenre=e.target.value;markPurchaseDraft()};
document.addEventListener('click',async e=>{let b=e.target.closest('button');if(!b)return;try{if(b.dataset.utilityEdit)editUtility(b.dataset.utilityEdit);if(b.dataset.utilityRetire){const id=b.dataset.utilityRetire,u=state.utilities.find(x=>x.id===id);if(u&&confirm(u.active===false?'Riattivare il contratto '+u.name+'?':'Cessare il contratto '+u.name+'? Le bollette storiche resteranno archiviate.'))await change(s=>{const v=s.utilities.find(x=>x.id===id);v.active=v.active===false})}if(b.dataset.utilityDelete){const id=b.dataset.utilityDelete,u=state.utilities.find(x=>x.id===id);if(state.bills.some(x=>x.utilityId===id))throw Error('Questa utenza ha bollette registrate: usa Cessa contratto per conservarne lo storico.');if(u&&confirm('Eliminare l’utenza '+u.name+'?'))await change(s=>{s.utilities=s.utilities.filter(x=>x.id!==id)})}if(b.dataset.billNew)editBill('',b.dataset.billNew);if(b.hasAttribute('data-purchase-genre')){purchaseGenre=b.dataset.purchaseGenre;$('#purchaseMacro').value=purchaseGenre;markPurchaseDraft()}if(b.dataset.billEdit)editBill(b.dataset.billEdit);if(b.dataset.billPay)payBill(b.dataset.billPay);if(b.dataset.billFrom)editBill('','',b.dataset.billFrom);if(b.dataset.billArchive)await change(s=>{let bill=s.bills.find(x=>x.id===b.dataset.billArchive);bill.archived=!bill.archived})}catch(error){toast(error.message)}});
