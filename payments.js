/* Bollette, riconciliazione e generi di acquisto. Nessuna connessione bancaria. */
(function(root){
'use strict';
const C=root.TF||(typeof require==='function'?require('./core.js'):null);
const base={migrate:C.migrate,validate:C.validate,mergeCopy:C.mergeCopy,dedupe:C.dedupe,reset:C.resetAccounts,clear:C.clearTrialData,spend:C.spendLines};
const utilityTypes=['Energia elettrica','Acquedotto','Gas metano','Linea telefonica fissa','Contratto cellulare','Telefonia / internet','Tassa rifiuti','Altra utenza'];
const purchaseMacros=['Alimentari','Abbigliamento','Servizi','Casa e utenze','Spese auto e trasporti','Salute','Ristorazione','Viaggi','Imposte e tasse','Altre spese'];
const compact=s=>C.normalized(s).replace(/ /g,''),day=s=>Date.parse(s+'T12:00:00Z')/86400000;
function providerInfo(text){const n=C.normalized(text),known=[['Octopus Energy','Energia elettrica',/octopus energy/],['Enel Energia','Energia e gas',/enel energia/],['Engie','Energia e gas',/\bengie\b/],['Plenitude','Energia e gas',/plenitude/],['Active Network','Linea telefonica fissa',/active network|beactive|bolletta vox/],['Vodafone','Telefonia / internet',/vodafone/],['WindTre','Telefonia / internet',/windtre|wind tre/],['TIM','Telefonia / internet',/\btelecom\b|\btim\b/],['Iliad','Contratto cellulare',/\biliad\b/]];let found=known.find(x=>x[2].test(n));if(found)return {provider:found[0],type:found[1]};if(/acquedotto|servizio idrico|fornitura idrica/.test(n))return{provider:String(text).split(/addebito|sdd|fattura/i)[0].trim().slice(0,100)||'Servizio idrico',type:'Acquedotto'};if(/\btari\b|tassa rifiuti|gestione ambiente/.test(n))return{provider:String(text).split(/addebito|sdd|fattura/i)[0].trim().slice(0,100)||'Tassa rifiuti',type:'Tassa rifiuti'};return null}
function upgradePayments(input){let s=structuredClone(input);if(s.utilities===undefined)s.utilities=[];if(s.bills===undefined)s.bills=[];
 if(!s.paymentsVersion){
  let fineco=s.accounts.find(a=>a.name==='Fineco CC')||s.accounts.find(a=>a.kind==='Conto corrente'&&C.normalized(a.bank)==='fineco');
  if(fineco&&!s.accounts.some(a=>C.normalized(a.name)==='telepass'))s.accounts.push({id:C.uid(),name:'Telepass',bank:'Telepass',kind:'Passività',opening:0,paymentProvider:true,paymentSourceId:fineco.id});
  if(fineco){let telepass=s.accounts.find(a=>C.normalized(a.name)==='telepass');if(telepass){telepass.paymentProvider=true;telepass.paymentSourceId=fineco.id;telepass.kind='Passività'}}
  if(Array.isArray(s.utilities))for(const m of s.movements){if(m.type!=='Spesa')continue;let info=providerInfo(m.description);if(!info)continue;let account=s.accounts.find(a=>a.name===m.account);if(!account)continue;if(!s.utilities.some(u=>C.normalized(u.provider)===C.normalized(info.provider)&&u.accountId===account.id))s.utilities.push({id:C.uid(),name:info.provider+' · '+info.type,provider:info.provider,type:info.type,accountId:account.id,reference:'',autoDebit:/addebito sdd|addebito diretto|domicilia/i.test(m.description),managedExternally:false,active:true,inferred:true})}
  s.paymentsVersion=1;
 }
 if((s.paymentsVersion||0)<2){let fineco=s.accounts.find(a=>a.name==='Fineco CC')||s.accounts.find(a=>a.kind==='Conto corrente'&&C.normalized(a.bank)==='fineco'),telepass=s.accounts.find(a=>C.normalized(a.name)==='telepass');if(fineco&&telepass){telepass.kind='Passività';telepass.paymentProvider=true;telepass.paymentSourceId=fineco.id} s.paymentsVersion=2}
 return s;
}

function consolidateUtilityContracts(input){
 const s=structuredClone(input);
 if((s.utilityConsolidationVersion||0)>=1)return s;
 const norm=v=>C.normalized(v||'').replace(/[^a-z0-9]/g,'');
 const isWaste=u=>/gestioneambiente/.test(norm(u.name))||/gestioneambiente/.test(norm(u.provider));
 const waste=s.utilities.filter(isWaste);
 if(waste.length){
  const target=waste.find(u=>u.inferred===false)||waste[0];
  const ids=new Set(waste.map(u=>u.id));
  target.name='Gestione Ambiente · Tassa rifiuti';target.provider='Gestione Ambiente';target.type='Tassa rifiuti';
  target.active=waste.some(u=>u.active!==false);
  for(const b of s.bills)if(ids.has(b.utilityId)){b.utilityId=target.id;b.provider='Gestione Ambiente';b.utilityType=b.utilityType||'Tassa rifiuti'}
  s.utilities=s.utilities.filter(u=>!ids.has(u.id)||u.id===target.id);
 }
 const engie=s.utilities.filter(u=>norm(u.provider)==='engie'||/^engie/.test(norm(u.name)));
 if(engie.length){
  const original=engie.find(u=>/elettrica/i.test(u.type))||engie[0];
  const gas=engie.find(u=>/gas metano/i.test(u.type)&&u.id!==original.id);
  const gasId=gas?.id||C.uid();
  const ids=new Set(engie.map(u=>u.id));
  const electricityId=original.id;
  original.name='Engie · Energia elettrica';original.provider='Engie';original.type='Energia elettrica';
  const gasContract=gas||{...original,id:gasId};
  gasContract.name='Engie · Gas metano';gasContract.provider='Engie';gasContract.type='Gas metano';
  for(const b of s.bills)if(ids.has(b.utilityId)){
   const t=b.utilityType||'';
   if(/^(metano|gas metano|gas naturale)$/i.test(t.trim())){b.utilityId=gasId;b.utilityType='Gas metano'}
   else if(/energia elettrica|luce/i.test(t)){b.utilityId=electricityId;b.utilityType='Energia elettrica'}
   else {b.utilityId=electricityId;b.utilityType='Da verificare · luce o gas'}
   b.provider='Engie';
  }
  s.utilities=s.utilities.filter(u=>!ids.has(u.id)||u.id===electricityId||u.id===gasId);
  if(!s.utilities.some(u=>u.id===gasId))s.utilities.push(gasContract);
 }
 s.utilityConsolidationVersion=1;
 return s;
}

function normalizeGasLabels(input){
 const s=structuredClone(input);
 if((s.gasLabelVersion||0)>=1)return s;
 const normalize=v=>/^metano$/i.test((v||'').trim())?'Gas metano':v;
 for(const u of s.utilities)u.type=normalize(u.type);
 for(const b of s.bills)b.utilityType=normalize(b.utilityType);
 s.gasLabelVersion=1;
 return s;
}
function migratePayments(old){return normalizeGasLabels(consolidateUtilityContracts(upgradePayments(base.migrate(old))))}
function billAccount(s,b){return s.accounts.find(a=>a.id===b.accountId)}
function validPayment(s,b){let m=s.movements.find(m=>m.id===b.paymentId),a=billAccount(s,b);return !!(m&&a&&m.account===a.name&&C.movementType(m)==='Spesa'&&C.round(-m.amount)===C.round(b.amount))}
function supplierMatches(s,b,m){let u=s.utilities.find(u=>u.id===b.utilityId),provider=b.provider||u?.provider||'',p=C.normalized(provider),text=C.normalized(m.description+' '+m.merchant);return p.length>=3&&(text.includes(p)||providerInfo(text)?.provider===providerInfo(p)?.provider&&!!providerInfo(p))}
function billCandidates(s,b,asOf){let a=billAccount(s,b);if(!a)return[];return s.movements.filter(m=>C.movementType(m)==='Spesa'&&m.account===a.name&&C.round(-m.amount)===C.round(b.amount)&&(!asOf||m.date<=asOf)&&day(m.date)>=day(b.issued)-7&&day(m.date)<=day(b.due)+45&&supplierMatches(s,b,m))}
function reconcileBills(input,asOf){let s=structuredClone(input);if(!Array.isArray(s.bills)||!Array.isArray(s.utilities))return s;let used=new Set();
 for(const b of s.bills){if(b.paymentId&&validPayment(s,b)&&!used.has(b.paymentId)){used.add(b.paymentId);continue}delete b.paymentId;delete b.paymentMode}
 let pending=s.bills.filter(b=>!b.paymentId&&!b.archived),lists=new Map();
 for(const b of pending){let candidates=billCandidates(s,b,asOf).filter(m=>!used.has(m.id));let ref=compact(b.invoiceNo);if(ref.length>=5){let exact=candidates.filter(m=>compact(m.description).includes(ref));if(exact.length)candidates=exact}lists.set(b.id,candidates)}
 for(const b of pending){let rows=lists.get(b.id);if(rows.length!==1)continue;let m=rows[0];if([...lists.values()].filter(r=>r.some(x=>x.id===m.id)).length!==1)continue;b.paymentId=m.id;b.paymentMode=m.manualPayment?'manual':'bank';used.add(m.id)}
 return s;
}
function billStatus(s,b,asOf){let u=s.utilities.find(u=>u.id===b.utilityId),paid=validPayment(s,b),automatic=!!(u?.autoDebit||u?.managedExternally);return{paid,automatic,label:paid?(b.paymentMode==='manual'?'Pagata · conferma manuale':'Pagata · addebito riconciliato'):b.due<asOf?'Scaduta · pagamento da verificare':day(b.due)-day(asOf)<=7?'In scadenza · da confermare':'In attesa di pagamento',red:!paid&&!automatic}}
function duplicateBill(s,b,checkOtherUtilities=true){
 const ref=compact(b.invoiceNo);
 return s.bills.find(other=>{
  if(other.id===b.id)return false;
  if(b.sourceSHA256&&b.sourceSHA256===other.sourceSHA256)return true;
  const sameUtility=other.utilityId===b.utilityId;
  if(ref&&compact(other.invoiceNo)===ref){
   return sameUtility||(checkOtherUtilities&&C.normalized(other.provider)===C.normalized(b.provider)&&
    other.issued===b.issued&&other.due===b.due&&C.round(other.amount)===C.round(b.amount)&&
    (!other.reference||!b.reference||compact(other.reference)===compact(b.reference)));
  }
  return sameUtility&&!ref&&!other.invoiceNo&&other.issued===b.issued&&other.due===b.due&&C.round(other.amount)===C.round(b.amount);
 });
}
function validBillPeriod(b){
 return (!b.periodStart&&!b.periodEnd)||(C.validDate(b.periodStart)&&C.validDate(b.periodEnd)&&b.periodStart<=b.periodEnd);
}
function registerBill(input,bill){
 const s=structuredClone(input),b=structuredClone(bill);
 const index=s.bills.findIndex(other=>other.id===b.id);
 const previous=s.bills[index];
 const identity=['utilityId','provider','invoiceNo','issued','due','amount','reference','sourceSHA256'];
 if((!previous||identity.some(key=>(previous[key]||'')!==(b[key]||'')))&&duplicateBill(s,b)){
  throw Error('Questa bolletta è già registrata: apri quella esistente.');
 }
 if(!validBillPeriod(b))throw Error('Indica un periodo di competenza valido.');
 if(index>=0)s.bills[index]=b;
 else s.bills.push(b);
 validatePayments(s);
 return s;
}
function confirmBillPayment(input,id,choice,asOf){let s=reconcileBills(input,asOf),b=s.bills.find(b=>b.id===id);if(!b)throw Error('Bolletta non trovata');if(validPayment(s,b))return s;let a=billAccount(s,b);if(!a)throw Error('Scegli il conto di addebito');let used=new Set(s.bills.filter(x=>x.id!==id).map(x=>x.paymentId).filter(Boolean));
 if(choice.movementId){let m=s.movements.find(m=>m.id===choice.movementId);if(!m||m.date>asOf||used.has(m.id)||m.account!==a.name||m.type!=='Spesa'||C.round(-m.amount)!==C.round(b.amount))throw Error('Addebito non valido o già associato');b.paymentId=m.id;b.paymentMode=m.manualPayment?'manual':'bank'}
 else{if(!choice.allowNew)throw Error('Conferma il pagamento prima di registrarlo');if(!C.validDate(choice.date)||choice.date>asOf)throw Error('Data del pagamento non valida o futura');if(billCandidates(s,b,asOf).some(m=>!used.has(m.id)))throw Error('Esiste un possibile addebito: collegalo senza creare una seconda spesa');let u=s.utilities.find(u=>u.id===b.utilityId),m={id:C.uid(),account:a.name,date:choice.date,description:'Bolletta '+b.provider+(b.invoiceNo?' · '+b.invoiceNo:''),amount:-b.amount,type:'Spesa',category:(b.utilityType||u.type)==='Tassa rifiuti'?'Tasse':'Bollette',merchant:b.provider,security:'',items:[],billId:b.id,manualPayment:true,paymentRef:b.invoiceNo||'',...(b.docId?{docId:b.docId}:{})};s.movements.push(m);b.paymentId=m.id;b.paymentMode='manual'}
 validatePayments(s);return s;
}
function dedupePayments(rows,existing){let fresh=base.dedupe(rows,existing),freshSet=new Set(fresh),available=existing.filter(m=>m.manualPayment);for(const m of rows.filter(m=>!freshSet.has(m))){let i=available.findIndex(x=>x.id===m.id||C.key(x)===C.key(m));if(i>=0)available.splice(i,1)}return fresh.filter(m=>{let matches=available.map((x,i)=>({x,i})).filter(({x})=>x.account===m.account&&C.round(x.amount)===C.round(m.amount)&&Math.abs(day(x.date)-day(m.date))<=3&&(compact(x.paymentRef).length>=5?compact(m.description).includes(compact(x.paymentRef)):C.normalized(x.merchant).length>=3&&C.normalized(m.description+' '+m.merchant).includes(C.normalized(x.merchant))));if(matches.length!==1)return true;available.splice(matches[0].i,1);return false})}
function parseBill(text,asOf){
 const lines=text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 const dateRE=/\b(?:20\d{2}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})\b/g;
 const dates=value=>(value.match(dateRE)||[]).map(date=>C.isoDate(date,Number(asOf.slice(0,4)))).filter(C.validDate);
 const dateNear=label=>{
  for(const [i,line] of lines.entries()){
   const match=line.match(label);
   if(!match)continue;
   const suffix=line.slice(match.index+match[0].length);
   const found=dates(suffix)[0]||dates(lines[i+1]?.match(/^\s*[:–-]?\s*\d[\d./-]*/)?.[0]||'')[0];
   if(found)return found;
  }
  return '';
 };
 const due=dateNear(/\b(?:scadenza|scade\s+il|pagare\s+entro)\b/i);
 const issued=dateNear(/\b(?:data\s+(?:di\s+)?(?:emissione|fattura|documento)|emessa\s+il)\b/i);
 const info=providerInfo(text);
 const issuer=lines.map(line=>line.match(/^(?:soggetto\s+emittente|emittente|emessa\s+da|fornitore)\s*[:–-]\s*(.+)/i)).find(Boolean)?.[1];
 const provider=issuer||info?.provider||lines.find(line=>/[A-Za-zÀ-ÿ]{3}/.test(line)&&!/^(fattura|bolletta|documento|data|totale|importo|cliente|codice|p\.?\s*iva|partita|iban)/i.test(line))||'';
 const invoice=text.match(/(?:fattura|bolletta|documento)\s*(?:n(?:umero)?\.?|nr\.?|numero)\s*[:#]?\s*([A-Z0-9][A-Z0-9/._-]{1,39})/i);
 const excluded=/\b(?:annu\w*|storic\w*|consum\w*|kwh|smc|accont\w*|riepilog\w*|imponibile|iva)\b/;
 const amounts=value=>Array.from(value.replace(dateRE,'').matchAll(/(?<![\d.,])[+-]?\d+(?:[.,\u00a0\u202f ]\d{3})*[.,]\d{2}(?![\d.,])/g),match=>C.money(match[0]));
 const totals=[];
 for(const [i,line] of lines.entries()){
  const label=C.normalized(line);
  if(excluded.test(label))continue;
  const rank=/\b(?:totale da pagare|importo da pagare|saldo da pagare|da pagare|pagare entro)\b/.test(label)?3:/\b(?:totale bolletta|totale fattura|totale documento)\b/.test(label)?2:0;
  if(!rank)continue;
  const values=amounts(line);
  const following=lines[i+1]||'';
  if(!values.length&&/^(?:EURO?\s*|€\s*)?[+-]?\d[\d.,\u00a0\u202f ]*(?:\s*(?:EURO?|€))?$/i.test(following))values.push(...amounts(following));
  if(values.length)totals.push({rank,values});
 }
 const highest=Math.max(0,...totals.map(total=>total.rank));
 const best=totals.filter(total=>total.rank===highest);
 const certain=highest===3&&best.every(total=>total.values.length===1&&total.values[0]>0&&total.values[0]===best[0].values[0]);
 const explicitPower=/vettore energetico\s*[:–-]?\s*energia elettrica/i.test(text);
 const explicitGas=/vettore energetico\s*[:–-]?\s*gas naturale/i.test(text);
 const pod=(text.match(/\bPOD\s*[:.]?\s*(IT\d{3}[A-Z0-9]+)/i)||[])[1];
 const pdr=(text.match(/\bPDR\s*[:.]?\s*(\d{10,15})\b/i)||[])[1];
 const power=explicitPower||(!explicitGas&&!!pod);
 const gas=explicitGas||(!explicitPower&&!!pdr);
 const typeUncertain=(power&&gas)||(!power&&!gas&&(!info||info.type==='Energia e gas'));
 const type=typeUncertain?'':power?'Energia elettrica':gas?'Gas metano':info.type;
 const periodLine=lines.find(line=>/periodo (?:di )?(?:competenza|fatturazion\w*|riferimento)|consumi dal/i.test(line));
 const followingPeriodLine=periodLine?lines[lines.indexOf(periodLine)+1]||'':'';
 const periodContinuation=/^(?:(?:dal|al)\s+)?\d/i.test(followingPeriodLine)?followingPeriodLine:'';
 const periodDates=periodLine?dates(periodLine+' '+periodContinuation):[];
 return{provider:provider.slice(0,120),type,typeUncertain,issued,due,
  periodStart:periodDates.length>=2?periodDates[0]:'',periodEnd:periodDates.length>=2?periodDates[1]:'',
  invoiceNo:invoice&&/\d/.test(invoice[1])?invoice[1]:'',
  amount:certain?best[0].values[0]:0,amountUncertain:!certain,
  autoDebit:/addebito diretto|addebito sdd|domiciliazione|domiciliata|sepa direct/i.test(text),
  reference:(power&&!gas?pod:gas&&!power?pdr:'')||(text.match(/\bcodice cliente\s*[:.]?\s*([A-Z0-9][A-Z0-9-]{5,30})/i)||[])[1]||''};
}
function billChoices(s,field){
 const labels=field==='provider'?s.utilities.filter(u=>u.active!==false).map(u=>u.provider):
  [...utilityTypes,...s.utilities.map(u=>u.type).filter(v=>!/^(metano|energia e gas)$/i.test(v||''))];
 const overrides=s.billChoiceLabels?.[field]||[];
 const hidden=new Set(overrides.filter(entry=>entry.hidden).map(entry=>C.normalized(entry.name)));
 const names=new Map();
 for(const name of [...labels,...overrides.filter(entry=>!entry.hidden).map(entry=>entry.name)]){
  if(name&&!hidden.has(C.normalized(name)))names.set(C.normalized(name),name);
 }
 return [...names.values()];
}
function saveBillChoice(s,field,previous,value){
 if(!['provider','type'].includes(field))throw Error('Elenco non valido.');
 const name=value.trim();
 if(!name||name.length>120)throw Error('Inserisci un nome valido.');
 const key=C.normalized(name),oldKey=C.normalized(previous||'');
 if(key!==oldKey&&billChoices(s,field).some(label=>C.normalized(label)===key))throw Error('Questa voce esiste già.');
 s.billChoiceLabels??={};
 const entries=(s.billChoiceLabels[field]||[]).filter(entry=>![key,oldKey].includes(C.normalized(entry.name)));
 if(previous&&oldKey!==key)entries.push({name:previous,hidden:true});
 entries.push({name,hidden:false});
 s.billChoiceLabels[field]=entries;
}
function billScheduledDate(b){return b.scheduledForDue?b.due:''}
function suggestBillUtility(utilities,read){
 if(!read.provider||!read.type||read.typeUncertain)return undefined;
 const providerKey=value=>C.normalized(providerInfo(value)?.provider||value);
 const compatible=utilities.filter(u=>u.active!==false&&providerKey(u.provider)===providerKey(read.provider)&&C.normalized(u.type)===C.normalized(read.type));
 if(!read.reference)return compatible.length===1?compatible[0]:undefined;
 const exact=compatible.filter(u=>compact(u.reference)===compact(read.reference));
 return exact.length===1?exact[0]:undefined;
}
function purchaseMacro(category,text=''){let n=C.normalized(category),t=C.normalized(text);if(n==='altro'||!n){n=C.normalized(C.categoryFor(text));let provider=providerInfo(text);if(provider)n=provider.type==='Tassa rifiuti'?'tasse':'bollette';else if(/servizio|commission[ei]|canone|abbonament|assicurazion/.test(t))n='servizi'}if(/alimentari/.test(n))return'Alimentari';if(/abbigliament/.test(n))return'Abbigliamento';if(/carburante|trasport|auto|multe/.test(n)||/telepass|pedaggio|parcheggio|carburante/.test(t))return'Spese auto e trasporti';if(/salute/.test(n))return'Salute';if(/ristorazione|ristoranti/.test(n))return'Ristorazione';if(/viaggi/.test(n))return'Viaggi';if(/tasse|tribut|impost/.test(n))return'Imposte e tasse';if(/bollette|casa|utenze/.test(n))return'Casa e utenze';if(/servizi|abbonament|bancar/.test(n))return'Servizi';return'Altre spese'}
function spendPurchases(rows,f={}){return base.spend(rows,f).map(line=>{let category=line.category==='Altro'?C.categoryFor([line.name,line.movement?.description,line.merchant].join(' ')):line.category;return{...line,category,macro:purchaseMacro(category,line.name+' '+(line.merchant||''))}}).filter(line=>!f.macro||line.macro===f.macro)}
function validatePayments(s){base.validate(s);if(s.billChoiceLabels!==undefined){const labels=s.billChoiceLabels;if(!labels||typeof labels!=='object'||Array.isArray(labels)||Object.entries(labels).some(([field,entries])=>!['provider','type'].includes(field)||!Array.isArray(entries)||entries.some(entry=>!entry||typeof entry.name!=='string'||!entry.name.trim()||entry.name.length>120||typeof entry.hidden!=='boolean')))throw Error('Elenchi bollette non validi');}if(!Array.isArray(s.utilities)||!Array.isArray(s.bills))throw Error('Archivio utenze e bollette non valido');let ids=new Set(),accounts=new Set(s.accounts.map(a=>a.id));for(const u of s.utilities){if(typeof u.id!=='string'||ids.has(u.id)||!u.name?.trim()||!u.provider?.trim()||(typeof u.type!=='string'||!u.type.trim()||u.type.length>120)||!accounts.has(u.accountId)||typeof u.autoDebit!=='boolean'||typeof u.managedExternally!=='boolean')throw Error('Utenza non valida o conto mancante');ids.add(u.id)}ids=new Set();let paymentIds=new Set();for(const b of s.bills){if(typeof b.id!=='string'||ids.has(b.id)||!s.utilities.some(u=>u.id===b.utilityId)||!accounts.has(b.accountId)||!b.provider?.trim()||(b.utilityType!==undefined&&(typeof b.utilityType!=='string'||!b.utilityType.trim()||b.utilityType.length>120))||!C.validDate(b.issued)||!C.validDate(b.due)||b.due<b.issued||!validBillPeriod(b)||!Number.isFinite(b.amount)||b.amount<=0)throw Error('Bolletta non valida: controlla utenza, conto, date e importo');ids.add(b.id);if(b.paymentId){if(paymentIds.has(b.paymentId)||!validPayment(s,b))throw Error('Pagamento di bolletta duplicato o non coerente');paymentIds.add(b.paymentId)}if(duplicateBill(s,b,false))throw Error('Bolletta duplicata')}return true}
function mergePayments(current,incoming){let cur=migratePayments(current),inc=migratePayments(incoming);validatePayments(inc);let s=base.mergeCopy(cur,inc),accountMap=new Map(inc.accounts.map(a=>[a.id,s.accounts.find(x=>x.name===a.name)?.id])),utilityMap=new Map();s.utilities=structuredClone(cur.utilities);s.bills=structuredClone(cur.bills);
 for(const field of ['provider','type']){
  const incomingEntries=inc.billChoiceLabels?.[field]||[];
  if(!incomingEntries.length)continue;
  s.billChoiceLabels??={};
  const currentEntries=s.billChoiceLabels[field]||[];
  const keys=new Set(currentEntries.map(entry=>C.normalized(entry.name)));
  s.billChoiceLabels[field]=[...currentEntries,...incomingEntries.filter(entry=>!keys.has(C.normalized(entry.name)))];
 }
 for(const u of inc.utilities){let mapped={...u,accountId:accountMap.get(u.accountId)},found=s.utilities.find(x=>x.id===u.id||(C.normalized(x.provider)===C.normalized(u.provider)&&x.type===u.type&&x.accountId===mapped.accountId));if(found)utilityMap.set(u.id,found.id);else{s.utilities.push(mapped);utilityMap.set(u.id,mapped.id)}}
 for(const b of inc.bills){let mapped={...b,accountId:accountMap.get(b.accountId),utilityId:utilityMap.get(b.utilityId)};if(s.bills.some(x=>x.id===b.id)||duplicateBill(s,mapped))continue;if(mapped.paymentId&&!s.movements.some(m=>m.id===mapped.paymentId))delete mapped.paymentId;s.bills.push(mapped)}s=reconcileBills(s);validatePayments(s);return s;
}
function resetPayments(input,names){let s=base.reset(input,names),ids=new Set(s.accounts.filter(a=>names.includes(a.name)).map(a=>a.id));s.bills=s.bills.filter(b=>!ids.has(b.accountId));return reconcileBills(s)}
Object.assign(C,{consolidateUtilityContracts,utilityTypes,purchaseMacros,providerInfo,upgradePayments,billAccount,validPayment,billCandidates,reconcileBills,billStatus,duplicateBill,registerBill,confirmBillPayment,parseBill,billScheduledDate,suggestBillUtility,billChoices,saveBillChoice,purchaseMacro,migrate:migratePayments,validate:validatePayments,mergeCopy:mergePayments,dedupe:dedupePayments,spendLines:spendPurchases,resetAccounts:resetPayments,clearTrialData:s=>{let next=base.clear(s);next.bills=[];next.utilities=[];return next}});
if(typeof module!=='undefined')module.exports=C;
})(globalThis);
