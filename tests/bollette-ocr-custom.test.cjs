const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../payments.js');
const date='2026-11-10';
test('OCR non scambia consumi annui con totale bimestrale',()=>{
 const b=C.parseBill('ENGIE Energia\nVettore energetico: energia elettrica\nConsumi annui 4.000,00 EUR\nTotale da pagare 78,45 EUR\nScadenza 25/11/2026',date);
 assert.equal(b.amount,78.45);assert.equal(b.type,'Energia elettrica');assert.equal(b.due,'2026-11-25');
});
test('OCR distingue gas naturale dal fornitore',()=>{
 const b=C.parseBill('ENGIE Energia\nVettore energetico: gas naturale\nTotale da pagare 92,15',date);
 assert.equal(b.type,'Gas metano');assert.equal(b.amount,92.15);
});
test('Genere di utenza personalizzato resta valido nel backup',()=>{
 let s=C.migrate({movements:[]});const a=s.accounts[0];s.utilities.push({id:'personalizzata',name:'Servizio condominiale',provider:'Fornitore prova',type:'Riscaldamento centralizzato',accountId:a.id,autoDebit:false,managedExternally:false});
 assert.doesNotThrow(()=>C.validate(s));assert.equal(C.migrate(JSON.parse(JSON.stringify(s))).utilities[0].type,'Riscaldamento centralizzato');
});
test('Promemoria con scadenza futura non genera una spesa o pagamento',()=>{
 let s=C.migrate({movements:[]});const a=s.accounts[0];s.utilities.push({id:'u',name:'Gas',provider:'Engie',type:'Gas metano',accountId:a.id,autoDebit:false,managedExternally:false});
 s=C.registerBill(s,{id:'b',utilityId:'u',provider:'Engie',invoiceNo:'nov26',issued:'2026-11-01',due:'2026-11-25',amount:92.15,accountId:a.id,scheduledForDue:true});
 assert.equal(s.movements.length,0);assert.equal(C.billStatus(s,s.bills[0],date).paid,false);
});

test('Il genere modificato resta nella singola bolletta dopo backup e riapertura',()=>{
 let state=C.migrate({movements:[]});const a=state.accounts[0];state.utilities.push({id:'u',name:'Contratto luce e gas',provider:'Engie',type:'Energia e gas',accountId:a.id,autoDebit:false,managedExternally:false});
 state=C.registerBill(state,{id:'b',utilityId:'u',provider:'Engie',utilityType:'Energia elettrica',invoiceNo:'n-1',issued:'2026-11-01',due:'2026-11-25',amount:52.35,accountId:a.id});
 assert.equal(state.bills[0].utilityType,'Energia elettrica');const restored=C.migrate(JSON.parse(JSON.stringify(state)));assert.equal(restored.bills[0].utilityType,'Energia elettrica');assert.equal(restored.utilities[0].type,'Energia e gas');
});
test('Contratto cessato mantiene bollette e non cancella lo storico',()=>{
 let state=C.migrate({movements:[]});const a=state.accounts[0];state.utilities.push({id:'old',name:'Vecchio contratto',provider:'Octopus Energy',type:'Energia elettrica',accountId:a.id,autoDebit:false,managedExternally:false,active:false});
 state=C.registerBill(state,{id:'b',utilityId:'old',provider:'Octopus Energy',utilityType:'Energia elettrica',invoiceNo:'oct-1',issued:'2026-10-01',due:'2026-10-20',amount:47.20,accountId:a.id});
 const restored=C.migrate(JSON.parse(JSON.stringify(state)));assert.equal(restored.utilities[0].active,false);assert.equal(restored.bills.length,1);assert.doesNotThrow(()=>C.validate(restored));
});

test('OCR Engie distingue POD elettricità senza vettore energetico',()=>{
 const b=C.parseBill('ENGIE Energia\nPOD: IT001E12345678\nConsumi annui 1.850,00 EUR\nTotale da pagare 242,16 EUR\nScadenza 25/11/2026',date);
 assert.equal(b.type,'Energia elettrica');assert.equal(b.amount,242.16);
});
test('OCR Engie distingue PDR gas senza vettore energetico',()=>{
 const b=C.parseBill('ENGIE Energia\nPDR: 12345678901234\nConsumi annui 1.850,00 EUR\nTotale da pagare 83,24 EUR',date);
 assert.equal(b.type,'Gas metano');assert.equal(b.amount,83.24);
});

test('Consolidamento tre Gestione Ambiente e scissione Engie conserva movimenti e bollette',()=>{
 let s=C.migrate({movements:[]});const a=s.accounts[0];s.utilities=[
 {id:'ga1',name:'Gestione Ambiente S.c.a.r.l.',provider:'Gestione Ambiente',type:'Tassa rifiuti',accountId:a.id,active:true},
 {id:'ga2',name:'Gestione Ambiente Scar',provider:'Gestione Ambiente Scar Este It',type:'Tassa rifiuti',accountId:a.id,active:true},
 {id:'ga3',name:'Gestione Ambiente Scar Este It',provider:'Beneficiario: Gestione Ambiente S.c.a.r.l.',type:'Tassa rifiuti',accountId:a.id,active:true},
 {id:'en',name:'Engie · Energia e gas',provider:'Engie',type:'Energia e gas',accountId:a.id,active:true}
 ];s.bills=[
 {id:'w',utilityId:'ga3',provider:'Gestione Ambiente',amount:70,accountId:a.id},
 {id:'e',utilityId:'en',provider:'Engie',utilityType:'Energia elettrica',amount:242.16,accountId:a.id},
 {id:'g',utilityId:'en',provider:'Engie',utilityType:'Gas metano',amount:83.24,accountId:a.id},
 {id:'unknown',utilityId:'en',provider:'Engie',amount:30,accountId:a.id}
 ];s.movements=[{id:'payment',account:a.name,amount:-70,type:'Spesa'}];
 s.utilityConsolidationVersion=0;
 const next=C.consolidateUtilityContracts(s);
 assert.equal(next.utilities.filter(u=>/Gestione Ambiente/.test(u.name)).length,1);
 assert.equal(next.utilities.filter(u=>u.provider==='Engie').length,2);
 assert.equal(next.bills.find(b=>b.id==='w').utilityId,next.utilities.find(u=>u.provider==='Gestione Ambiente').id);
 assert.equal(next.bills.find(b=>b.id==='g').utilityId,next.utilities.find(u=>u.type==='Gas metano').id);
 assert.match(next.bills.find(b=>b.id==='unknown').utilityType,/Da verificare/);
 assert.deepEqual(next.movements,s.movements);
 assert.deepEqual(C.consolidateUtilityContracts(next),next);
});

test('Un importo sospetto lascia il totale vuoto e richiede verifica',()=>{
 for(const text of [
  'Totale acconti 4.000,00 EUR',
  'Totale riepilogo 4.000,00 EUR',
  'Totale da pagare\nStorico 4.000,00 EUR',
  'Totale da pagare\n4.000,25 Smc',
  'Totale da pagare 83,24 EUR 4.000,00 EUR',
  'Totale da pagare 83,24 EUR\nImporto da pagare 92,15 EUR'
 ]){
  const bill=C.parseBill(text,date);
  assert.equal(bill.amount,0,text);
  assert.equal(bill.amountUncertain,true,text);
 }
 const bill=C.parseBill('Totale da pagare\n83,24 EUR',date);
 assert.equal(bill.amount,83.24);
 assert.equal(bill.amountUncertain,false);
 assert.equal(C.parseBill('Totale da pagare\n1 083,24 euro',date).amount,1083.24);
});

test('Scadenza, emissione e periodo di competenza restano distinti',()=>{
 const bill=C.parseBill('Data pagamento 12/11/2026\nData di emissione 01/11/2026\nScadenza 25/11/2026\nPeriodo di competenza dal 01/09/2026 al 31/10/2026',date);
 assert.equal(bill.issued,'2026-11-01');
 assert.equal(bill.due,'2026-11-25');
 assert.equal(bill.periodStart,'2026-09-01');
 assert.equal(bill.periodEnd,'2026-10-31');
 assert.equal(C.parseBill('Data pagamento 12/11/2026',date).due,'');
});

test('Contratto proposto per fornitore, servizio e riferimento',()=>{
 const gas=C.parseBill('Engie\nVettore energetico: gas naturale\nPOD: IT001E12345678\nPDR: 12345678901234',date);
 const power=C.parseBill('Engie\nVettore energetico: energia elettrica\nPOD: IT001E12345678',date);
 const contracts=[
  {id:'e',provider:'Engie',type:'Energia elettrica',reference:'IT001E12345678'},
  {id:'g',provider:'Engie',type:'Gas metano',reference:'12345678901234'}
 ];
 assert.equal(C.suggestBillUtility(contracts,gas).id,'g');
 assert.equal(C.suggestBillUtility(contracts.slice().reverse(),power).id,'e');
 assert.equal(C.suggestBillUtility(contracts,{...gas,reference:'99999999999'}),undefined);
 const mixed=C.parseBill('Engie\nVettore energetico: gas naturale\nVettore energetico: energia elettrica',date);
 assert.equal(mixed.typeUncertain,true);
 assert.equal(C.suggestBillUtility(contracts,mixed),undefined);
});

test('Elenchi personalizzati e rinomine sopravvivono a ripristino e fusione',()=>{
 const state=C.migrate({});
 const accountId=state.accounts[0].id;
 state.utilities.push({id:'u',name:'Casa',provider:'Fornitore storico',type:'Altra utenza',accountId,autoDebit:false,managedExternally:false});
 C.saveBillChoice(state,'provider','Fornitore storico','Fornitore corretto');
 C.saveBillChoice(state,'type','Altra utenza','Riscaldamento condominiale');
 const imported=C.migrate(JSON.parse(JSON.stringify(state)));
 for(const restored of [imported,C.mergeCopy(C.migrate({}),imported)]){
  assert.ok(C.billChoices(restored,'provider').includes('Fornitore corretto'));
  assert.ok(!C.billChoices(restored,'provider').includes('Fornitore storico'));
  assert.ok(C.billChoices(restored,'type').includes('Riscaldamento condominiale'));
  assert.equal(restored.utilities.find(u=>u.id==='u').provider,'Fornitore storico');
  assert.equal(restored.utilities.find(u=>u.id==='u').type,'Altra utenza');
 }
});

test('Programmazione modificabile, doppioni tra contratti e pagamento effettivo',()=>{
 let s=C.migrate({});
 const a=s.accounts[0],due='2026-11-25';
 s.utilities=['g','e'].map(id=>({id,name:id,provider:'Engie',type:'Gas metano',accountId:a.id,autoDebit:false,managedExternally:false}));
 const bill={id:'b',utilityId:'g',provider:'Engie',utilityType:'Gas metano',invoiceNo:'2026-123',issued:'2026-11-01',due,amount:83.24,accountId:a.id};
 s=C.registerBill(s,bill);
 const before=s.movements.length;
 assert.equal(C.billScheduledDate(s.bills[0]),'');
 s=C.registerBill(s,{...bill,scheduledForDue:true});
 assert.equal(C.billScheduledDate(s.bills[0]),due);
 assert.equal(s.bills.length,1);
 assert.equal(C.billStatus(s,s.bills[0],due).paid,false);
 assert.equal(s.movements.length,before);
 assert.throws(()=>C.registerBill(s,{...bill,id:'dup',utilityId:'e'}),/già registrata/);
 assert.throws(()=>C.registerBill(s,{...bill,periodStart:due,periodEnd:date}),/periodo/);
 s=C.confirmBillPayment(s,'b',{allowNew:true,date:'2026-11-26'},'2026-11-26');
 assert.equal(s.movements.length,before+1);
 assert.equal(s.movements.at(-1).date,'2026-11-26');
 assert.equal(C.billScheduledDate(s.bills[0]),due);
 assert.equal(C.confirmBillPayment(s,'b',{allowNew:true,date:'2026-11-26'},'2026-11-26').movements.length,before+1);
});
