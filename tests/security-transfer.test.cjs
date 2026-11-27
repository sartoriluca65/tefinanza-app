const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../core.js'),W=require('../workflows.js');
const date='2026-11-27';
function fixture(kind='Cripto'){
 const s=C.migrate({accounts:['Broker A','Broker B','Banca'].map((name,i)=>({
  id:'account-'+i,name,bank:name,kind:i===2?'Conto corrente':kind,opening:i===2?100:0
 }))});
 s.positions.push({id:'lot',account:'Broker A',symbol:'ADA',name:'Cardano',qty:10,cost:5,bookCost:50,price:6,priceSource:'manual',asOf:date});
 return s;
}
test('Trasferimento con commissione in cripto conserva il costo, il giornale quadra e si può annullare',()=>{
 const before=fixture(),s=structuredClone(before);
 W.transferSecurities(s,{positionId:'lot',date,to:'Broker B',qty:3.25,feeQty:.25});
 C.validate(s);
 C.validateAccountingChanges(before,s);
 assert.deepEqual(s.positions.map(p=>[p.qty,p.bookCost]),[[6.5,32.5],[3.25,16.25]]);
 assert.equal(C.accounting.journal(s,date).netWorth,158.5);
 const saved=C.migrate(JSON.parse(JSON.stringify(s)));
 C.validate(saved);
 assert.equal(C.accounting.journal(saved,date).trialBalance,0);
 assert.throws(()=>C.validate({...s,movements:s.movements.slice(0,1)}),/incompleto/);
 for(const row of s.movements)assert.equal(W.undoTradePosition(s,row).ok,true);
 s.movements=[];
 assert.deepEqual(s,before);
 C.validateAccountingChanges(saved,s);
});
test('Una commissione in euro si addebita una volta sola e una quantità insufficiente viene rifiutata',()=>{
 const before=fixture('Titoli'),s=structuredClone(before),args={positionId:'lot',date,to:'Broker B',fee:3.5,feeAccount:'Banca'};
 assert.throws(()=>W.transferSecurities(s,{...args,qty:11}),/insufficiente/);
 assert.deepEqual(s,before);
 W.transferSecurities(s,{...args,qty:4});
 C.validateAccountingChanges(before,s);
 assert.deepEqual(s.movements.map(m=>m.amount),[0,0,-3.5]);
 assert.equal(C.accounting.journal(s,date).netWorth,156.5);
});
test('La causale esplicita resta nell’elenco anche se coincide con un negozio',()=>{
 const s=fixture();
 W.rememberChoice(s,'merchants','Farmacia Rossi');
 W.rememberChoice(s,'descriptions','Farmacia Rossi');
 W.remember(s);
 const restored=C.migrate(JSON.parse(JSON.stringify(s)));
 assert.ok(W.choices(restored).descriptions.includes('Farmacia Rossi'));
 assert.ok(W.choices(restored).merchants.includes('Farmacia Rossi'));
});
test('Trasferisce l’intero saldo ADA con sei decimali e aggiunge al saldo di arrivo senza arrotondare',()=>{
 const before=fixture(),source=before.positions[0];
 source.qty=558.418711;
 before.positions.push({...source,id:'existing',account:'Broker B',qty:.000019,bookCost:0,cost:0});
 const s=structuredClone(before);
 W.transferSecurities(s,{positionId:'lot',date,to:'Broker B',qty:555.418711,feeQty:3});
 assert.deepEqual(s.positions.map(p=>p.qty),[0,555.41873]);
 assert.deepEqual(s.movements.map(m=>m.securityQty),[558.418711,555.418711]);
 C.validate(s);
 C.validateAccountingChanges(before,s);
 assert.equal(C.accounting.journal(s,date).trialBalance,0);
});
test('Rettifica del costo datata anche dopo un trasferimento, senza cambiare quantità, prezzo o cassa',()=>{
 const s=fixture();
 W.transferSecurities(s,{positionId:'lot',date,to:'Broker B',qty:3});
 const before=structuredClone(s),received=s.positions[1],nextDate='2026-11-28';
 W.updatePositionCost(s,received.id,4.125,nextDate);
 assert.deepEqual([received.qty,received.cost,received.bookCost,received.price,received.costAsOf],[3,4.125,12.38,6,nextDate]);
 C.validateAccountingChanges(before,s);
 assert.equal(C.accounting.journal(s,nextDate).netWorth,160);
 const restored=C.migrate(JSON.parse(JSON.stringify(s)));
 const row=restored.movements.at(-1);
 assert.equal(row.date,nextDate);
 assert.equal(W.undoTradePosition(restored,row).ok,true);
 restored.movements.pop();
 assert.deepEqual(restored.positions,before.positions);
});
test('Costo di acquisto 112,70 e valore attuale 77,76 danno una perdita di 34,94',()=>{
 const s=fixture();
 W.transferSecurities(s,{positionId:'lot',date,to:'Broker B',qty:3});
 const received=s.positions[1],before=structuredClone(s);
 W.updatePositionCost(s,received.id,112.70,date,'total');
 W.updatePositionValue(s,received.id,25.92,date);
 C.validateAccountingChanges(before,s);
 assert.equal(C.positionCost(received),112.70);
 assert.equal(C.positionValue(received),77.76);
 assert.equal(C.accounting.exactSum([C.positionValue(received),-C.positionCost(received)]),-34.94);
 assert.equal(received.qty,3);
});
test('Una posizione Binance già collegata può essere riconciliata e trasferita con il costo verificato',()=>{
 const s=fixture();
 W.updatePositionCost(s,'lot',5,date);
 const previous=structuredClone(s);
 W.updatePositionCost(s,'lot',.373205,date,'unit',562.69318);
 C.validateAccountingChanges(previous,s);
 assert.equal(s.positions[0].qty,562.69318);
 assert.equal(C.positionCost(s.positions[0]),210);
 const reconciled=structuredClone(s);
 W.transferSecurities(s,{positionId:'lot',date,to:'Broker B',qty:559.69318,feeQty:3});
 C.validateAccountingChanges(reconciled,s);
 assert.equal(s.positions[0].qty,0);
 assert.equal(s.positions[1].qty,559.69318);
 assert.equal(C.accounting.journal(s,date).trialBalance,0);
});
test('Registra molte compravendite nello stesso giorno e ricalcola uno storico con operazioni successive',()=>{
 const s=fixture('Titoli'),account=s.accounts[0].name;
 const trade=(id,day,amount,qty,side='buy')=>({id,date:day,account,description:id,amount,type:'Investimento',
  category:'Investimenti',security:'ADA',items:[],tradeSide:side,securityQty:qty,securityUnitPrice:Math.abs(amount)/qty,tradeCommission:0});
 for(let i=0;i<200;i++){
  const row=trade('same-day-'+i,date,-5,1);
  assert.equal(W.applyTradeInOrder(s,row).ok,true);
  s.movements.push(row);
 }
 const later=trade('later','2026-11-28',100,10,'sell');
 assert.equal(W.applyTradeInOrder(s,later).ok,true);
 s.movements.push(later);
 const prior=structuredClone(s);
 const earlier=trade('earlier',date,-20,2);
 assert.equal(W.applyTradeInOrder(s,earlier).ok,true);
 s.movements.push(earlier);
 C.validateAccountingChanges(prior,s);
 assert.equal(s.positions[0].qty,202);
 assert.equal(s.movements.find(m=>m.id==='later').positionBefore.qty,212);
 assert.equal(C.accounting.journal(s,'2026-11-28').trialBalance,0);
 const beforeEdit=structuredClone(s);
 const original=s.movements[0],edit={...original,amount:-7,securityUnitPrice:7};
 assert.equal(W.applyTradeInOrder(s,edit,original).ok,true);
 s.movements[0]=edit;
 C.validateAccountingChanges(beforeEdit,s);
 assert.equal(s.positions[0].qty,202);
 assert.equal(C.accounting.journal(s,'2026-11-28').trialBalance,0);
});
