/* Decimal arithmetic and accounting invariants. No storage, network or migration. */
(function(root){'use strict';
const pow=n=>10n**BigInt(n);
function decimal(value){if(typeof value==='number'&&!Number.isFinite(value))throw Error('Importo non finito');const m=String(value).trim().match(/^([+-]?)(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/i);if(!m)throw Error('Numero decimale non valido');let scale=(m[3]||'').length-Number(m[4]||0);if(Math.abs(scale)>100)throw Error('Precisione fuori limite');let n=BigInt(m[2]+(m[3]||''))*(m[1]==='-'?-1n:1n);if(scale<0){n*=pow(-scale);scale=0}return {n,scale}}
function quantize({n,scale},digits=2){if(scale<=digits)return n*pow(digits-scale);const d=pow(scale-digits),sign=n<0n?-1n:1n,a=n<0n?-n:n;return sign*(a/d+(a%d*2n>=d?1n:0n))}
function number(n,scale=2){const value=Number(n)/10**scale;if(!Number.isFinite(value)||(n<0n?-n:n)>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Valore oltre la precisione sicura');return value===0?0:value}
function cents(value){const d=decimal(value),n=quantize(d);if(d.scale>2&&d.n%pow(d.scale-2)!==0n)throw Error('Gli importi monetari devono avere centesimi esatti');number(n);return n}
function round(value){return number(quantize(decimal(value)))}
function sum(values){const ds=values.map(decimal),scale=Math.max(0,...ds.map(d=>d.scale));return number(quantize({n:ds.reduce((n,d)=>n+d.n*pow(scale-d.scale),0n),scale}))}
function exactSum(values){return number(values.reduce((n,v)=>n+cents(v),0n))}
function combine(a,b,subtract=false){a=decimal(a);b=decimal(b);const scale=Math.max(a.scale,b.scale),n=a.n*pow(scale-a.scale)+(subtract?-1n:1n)*b.n*pow(scale-b.scale);return {n,scale}}
function add(a,b){const d=combine(a,b);return Number(d.n)/10**d.scale}
function sub(a,b){const d=combine(a,b,true);return Number(d.n)/10**d.scale}
function compare(a,b){const d=combine(a,b,true);return d.n<0n?-1:d.n>0n?1:0}
function multiply(a,b){a=decimal(a);b=decimal(b);return number(quantize({n:a.n*b.n,scale:a.scale+b.scale}))}
function allocate(total,part,whole){const t=cents(total),p=decimal(part),w=decimal(whole);if(w.n<=0n||p.n<0n||compare(part,whole)>0)throw Error('Ripartizione non valida');const numerator=t*p.n*pow(w.scale),denominator=w.n*pow(p.scale),sign=numerator<0n?-1n:1n,a=numerator<0n?-numerator:numerator;return number(sign*(a/denominator+(a%denominator*2n>=denominator?1n:0n)))}
function validate(s){for(const a of s.accounts)cents(a.opening);for(const p of s.positions||[])if(p.bookCost!==undefined){cents(p.bookCost);if(p.bookCost<0)throw Error('Costo residuo titoli negativo');}const byId=new Map(s.movements.map(m=>[m.id,m])),groups=new Map();for(const m of s.movements){cents(m.amount);if(m.securityQty!==undefined&&m.securityQty!==''&&(!Number.isFinite(m.securityQty)||m.securityQty<=0))throw Error('Quantità titoli non valida');if(m.securityUnitPrice!==undefined&&m.securityUnitPrice!==''&&(!Number.isFinite(m.securityUnitPrice)||m.securityUnitPrice<0))throw Error('Prezzo titoli non valido');if(m.tradeCommission!==undefined){cents(m.tradeCommission);if(m.tradeCommission<0)throw Error('Commissione negativa');}if(m.refundFor){const original=byId.get(m.refundFor);if(!original||original.type!=='Spesa'||original.commissionFor||original.transferFeeFor||original.category==='Investimenti'||m.date<original.date||m.type!=='Entrata'||m.amount<=0||m.category!==original.category)throw Error('Rimborso non collegato alla spesa originale');const refunded=s.movements.filter(x=>x.refundFor===original.id).reduce((n,x)=>n+cents(x.amount),0n);if(refunded>-cents(original.amount))throw Error('I rimborsi superano la spesa originale');}if(m.transferId){if(m.type!=='Giroconto')throw Error('Una gamba di giroconto deve essere classificata Giroconto');if(!groups.has(m.transferId))groups.set(m.transferId,[]);groups.get(m.transferId).push(m)}if(m.commissionFor){const parent=byId.get(m.commissionFor);if(!parent||parent.type!=='Investimento'||m.type!=='Spesa'||m.amount>=0||cents(-m.amount)!==cents(parent.tradeCommission||0)||m.account!==(parent.commissionAccount||parent.account)||m.date!==parent.date)throw Error('Commissione non collegata correttamente alla compravendita')}}for(const rows of groups.values())if(rows.some(m=>m.transferAllocated)){if(rows.length<2||rows.some(m=>m.transferAllocated!==true||m.date!==rows[0].date||m.amount===0)||new Set(rows.map(m=>m.account)).size!==rows.length||rows.filter(m=>m.amount<0).length!==1||rows.reduce((sum,m)=>sum+cents(m.amount),0n)!==0n)throw Error('Giroconto ripartito incompleto o non bilanciato');}else if(rows.length!==2||rows[0].account===rows[1].account||rows[0].date!==rows[1].date||rows.some(m=>m.amount===0)||cents(rows[0].amount)+cents(rows[1].amount)!==0n)throw Error('Giroconto incompleto o non bilanciato: servono due contropartite uguali e opposte');for(const [id,rows] of groups){const declared=rows.find(m=>m.transferFee!==undefined)?.transferFee;if(declared!==undefined){cents(declared);const fees=s.movements.filter(m=>m.transferFeeFor===id);if(declared<0||rows.some(m=>m.transferFee!==declared)||fees.length!==(declared>0?1:0)||fees.some(m=>cents(-m.amount)!==cents(declared)||m.account!==rows.find(r=>r.amount<0).account||m.date!==rows[0].date))throw Error('Commissione di giroconto mancante o duplicata')}}for(const m of s.movements)if(m.transferFeeFor&&(!groups.has(m.transferFeeFor)||m.type!=='Spesa'||m.amount>=0))throw Error('Commissione di giroconto senza trasferimento valido');for(const m of s.movements)if(m.type==='Investimento'&&m.tradeCommission>0){const fees=s.movements.filter(f=>f.commissionFor===m.id);if(fees.length!==1)throw Error('La commissione deve essere registrata una sola volta e collegata alla compravendita')}validateSecurityTransfers(s);for(const m of s.movements)if(m.costAdjustment!==undefined){
 if(m.type!=='Investimento'||m.amount!==0||!m.positionApplied||!m.positionBefore||(m.positionQtyAfter===undefined&&m.positionBefore.qty<=0)||
    (m.positionQtyAfter!==undefined&&(!Number.isFinite(m.positionQtyAfter)||m.positionQtyAfter<0||(m.positionQtyAfter===0&&m.costAdjustment!==0)))||
    m.account!==m.positionAccount||m.positionBefore.account!==m.account||m.positionBefore.symbol!==m.positionSymbol||
    m.securityTransferId||cents(m.costAdjustment)<0)throw Error('Rettifica del costo non valida');
 }return true}
function validateSecurityTransfers(s){
 const groups=new Map();
 for(const row of s.movements){
  if(!row.securityTransferId)continue;
  if(!groups.has(row.securityTransferId))groups.set(row.securityTransferId,[]);
  groups.get(row.securityTransferId).push(row);
 }
 for(const rows of groups.values()){
  const out=rows.find(m=>m.tradeSide==='sell'),incoming=rows.find(m=>m.tradeSide==='buy');
  if(rows.length!==2||!out||!incoming||out.account===incoming.account||out.date!==incoming.date||
    out.security!==incoming.security||rows.some(m=>m.type!=='Investimento'||!m.positionApplied||m.amount!==0||m.positionAccount!==m.account)||
    compare(out.securityQty,add(incoming.securityQty,out.securityFeeQty||0))!==0||
    out.securityTransferCost!==incoming.securityTransferCost||incoming.tradeCommission!==0)
   throw Error('Trasferimento titoli incompleto o non bilanciato');
  const before=out.positionBefore;
  if(!before||compare(out.securityQty,before.qty)>0||compare(out.securityFeeQty||0,0)<0||
    (out.securityFeeQty>0&&out.tradeCommission>0))throw Error('Quantità o commissione del trasferimento non valida');
  if(before.costKnown===false){
   if(out.securityTransferCost!==null)throw Error('Costo del trasferimento non documentato');
  }else{
   const removed=allocate(before.bookCost??multiply(before.qty,before.cost),out.securityQty,before.qty);
   if(cents(removed)!==cents(out.positionCostRemoved)||cents(allocate(removed,incoming.securityQty,out.securityQty))!==cents(out.securityTransferCost))
    throw Error('Costo del trasferimento titoli non quadrato');
  }
 }
}
function positionIntegrity(previous,next,all=false){
 const key=m=>m.positionAccount+'|'+(m.positionBefore?.symbol||m.positionSymbol||m.security),old=new Map((previous?.movements||[]).map(m=>[m.id,m])),current=new Map(next.movements.map(m=>[m.id,m])),affected=new Set();
 for(const m of [...(previous?.movements||[]),...next.movements])if(m.positionApplied&&(all||JSON.stringify(old.get(m.id))!==JSON.stringify(current.get(m.id))))affected.add(key(m));
 for(const k of affected){const prior=(previous?.movements||[]).filter(m=>m.positionApplied&&key(m)===k).sort((a,b)=>String(a.positionAppliedAt).localeCompare(String(b.positionAppliedAt))),rows=next.movements.filter(m=>m.positionApplied&&key(m)===k).sort((a,b)=>String(a.positionAppliedAt).localeCompare(String(b.positionAppliedAt)));const first=rows[0]||prior[0],initial=first?.positionBefore;let qty=initial?.qty||0,known=!initial?.qty||initial.costKnown!==false,book=qty?(initial.bookCost??multiply(qty,initial.cost)):0;
  for(const m of rows){if(compare(m.positionBefore?.qty||0,qty)!==0)throw Error('La sequenza delle posizioni non coincide con gli snapshot delle operazioni');if(m.costAdjustment!==undefined){qty=m.positionQtyAfter??qty;book=m.costAdjustment;known=true;}else if(m.tradeSide==='buy'){if(m.securityTransferId&&m.securityTransferCost===null)known=false;book=known?exactSum([book,m.securityTransferId?m.securityTransferCost:Math.abs(m.amount),m.tradeCommission||0]):book;qty=add(qty,m.securityQty);}else if(m.tradeSide==='sell'){if(compare(m.securityQty,qty)>0)throw Error('Quantità venduta superiore a quella disponibile');if(known){const cost=compare(qty,m.securityQty)===0?book:allocate(book,m.securityQty,qty);if(m.positionCostRemoved!==undefined&&cents(cost)!==cents(m.positionCostRemoved))throw Error('Costo della vendita non quadrato');book=exactSum([book,-cost])}qty=sub(qty,m.securityQty);}else throw Error('Tipo compravendita mancante');if(qty===0){book=0;known=true}}
  const position=next.positions.find(p=>p.account+'|'+p.symbol===k);if(compare(position?.qty||0,qty)!==0)throw Error('Quantità corrente diversa dalla sequenza delle compravendite');if(known&&qty&&cents(position.bookCost??multiply(position.qty,position.cost))!==cents(book))throw Error('Costo corrente diverso dal costo delle compravendite');
 }
 if(previous&&!all){for(const p of previous.positions){if(affected.has(p.account+'|'+p.symbol))continue;if(!(previous.movements||[]).some(m=>m.positionApplied&&m.positionAccount===p.account&&(m.positionBefore?.symbol||m.positionSymbol)===p.symbol))continue;const updated=next.positions.find(n=>n.id===p.id);if(!updated||updated.account!==p.account||updated.symbol!==p.symbol||compare(updated.qty,p.qty)!==0||compare(updated.cost,p.cost)!==0||cents(updated.bookCost??multiply(updated.qty,updated.cost))!==cents(p.bookCost??multiply(p.qty,p.cost)))throw Error('Modifica le operazioni collegate: quantità e costo della posizione non si possono sovrascrivere direttamente')}}return true;
}

function issues(s){const result=[];try{positionIntegrity(s,s,true)}catch(error){result.push({code:'POSITION_ROLLFORWARD_MISMATCH',message:error.message})}for(const p of s.positions||[])if(p.qty>0&&p.priceSource!=='manual'&&!p.quoteUpdatedAt&&!costReference(p))result.push({code:'UNVERIFIED_VALUATION',id:p.id||p.symbol});for(const m of s.movements){if(m.type==='Giroconto'&&!m.transferId)result.push({code:'UNPAIRED_TRANSFER',id:m.id});if(m.type==='Investimento'&&!m.commissionFor&&m.costAdjustment===undefined&&(!m.security||!m.securityQty||m.securityUnitPrice===undefined||m.tradeCommission===undefined||!m.positionApplied||!['buy','sell'].includes(m.tradeSide)))result.push({code:'INCOMPLETE_TRADE',id:m.id})}return result}
function validateChanges(previous,next){validate(next);const old=new Map((previous?.movements||[]).map(m=>[m.id,m]));for(const m of next.movements){if(JSON.stringify(old.get(m.id))===JSON.stringify(m))continue;if(m.type==='Giroconto'&&!m.transferId)throw Error('Completa il giroconto con entrambe le contropartite prima di salvarlo');if(m.type==='Investimento'&&!m.commissionFor&&m.costAdjustment===undefined&&(!m.security||!m.securityQty||m.securityUnitPrice===undefined||m.tradeCommission===undefined||!m.positionApplied||!['buy','sell'].includes(m.tradeSide)))throw Error('Completa titolo, quantità, prezzo e commissione e applica la compravendita al dossier prima di salvarla')}positionIntegrity(previous,next);return true}
function journal(s,asOf){
 const pending=issues(s);if(pending.length)throw Error('Contabilità incompleta: riconciliare prima di costruire il giornale');validate(s);
 const lines=[],events=new Map(),holdings=new Map(),byId=new Map(s.movements.map(m=>[m.id,m]));
 const line=(event,account,amount)=>{const value=cents(amount);lines.push({event,account,amount:number(value)});events.set(event,(events.get(event)||0n)+value)};
 for(const a of s.accounts){line('opening:'+a.id,'cash:'+a.name,a.opening);line('opening:'+a.id,'equity:opening',-a.opening)}
 const rows=s.movements.filter(m=>m.date<=asOf).sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.positionAppliedAt||'').localeCompare(String(b.positionAppliedAt||'')));
 for(const m of rows.filter(m=>m.type==='Investimento'&&m.positionApplied)){
  const symbol=m.positionBefore?.symbol||m.positionSymbol||m.security,key=m.positionAccount+'|'+symbol;
  if(!holdings.has(key)){const before=m.positionBefore;holdings.set(key,{account:m.positionAccount,symbol,qty:before?.qty||0});const book=before?.qty?(before.bookCost??multiply(before.qty,before.cost)):0;if(before?.qty&&before.costKnown===false)throw Error('Costo iniziale del titolo non documentato');line('opening-position:'+key,'asset:'+key,book);line('opening-position:'+key,'equity:opening',-book)}
 }
 for(const p of s.positions){const key=p.account+'|'+p.symbol;if(!holdings.has(key)){holdings.set(key,{account:p.account,symbol:p.symbol,qty:p.qty});const book=p.qty?(p.bookCost??multiply(p.qty,p.cost)):0;if(p.qty&&p.costKnown===false)throw Error('Costo del titolo non documentato');line('opening-position:'+key,'asset:'+key,book);line('opening-position:'+key,'equity:opening',-book)}}
 for(const m of rows){const securityTransfer=m.securityTransferId||byId.get(m.commissionFor)?.securityTransferId;const event=securityTransfer?'security-transfer:'+securityTransfer:m.transferId?'transfer:'+m.transferId:m.commissionFor?'trade:'+m.commissionFor:m.transferFeeFor?'transfer:'+m.transferFeeFor:m.type==='Investimento'?'trade:'+m.id:'movement:'+m.id;line(event,'cash:'+m.account,m.amount);
  if(m.transferId)continue;
  if(m.commissionFor){const parent=byId.get(m.commissionFor),key=parent.positionAccount+'|'+(parent.positionBefore?.symbol||parent.positionSymbol||parent.security);line(event,parent.tradeSide==='buy'?'asset:'+key:'expense:investment-fees',-m.amount);continue}
  if(m.type==='Investimento'){
   if(!m.positionApplied)throw Error('Compravendita non applicata alla posizione');const key=m.positionAccount+'|'+(m.positionBefore?.symbol||m.positionSymbol||m.security),holding=holdings.get(key);if(!holding)throw Error('Posizione della compravendita assente');
   if(m.costAdjustment!==undefined){
    const before=m.positionBefore;
    holding.qty=m.positionQtyAfter??holding.qty;
    const delta=exactSum([m.costAdjustment,-(before.bookCost??multiply(before.qty,before.cost))]);
    line(event,'asset:'+key,delta);
    line(event,'equity:cost-adjustment',-delta);
    continue;
   }
   if(m.securityTransferId){
    if(m.securityTransferCost===null)throw Error('Costo del trasferimento titoli non documentato');
    if(m.tradeSide==='buy'){
     holding.qty=add(holding.qty,m.securityQty);
     line(event,'asset:'+key,m.securityTransferCost);
    }else{
     holding.qty=sub(holding.qty,m.securityQty);
     line(event,'asset:'+key,-m.positionCostRemoved);
     line(event,'expense:investment-fees',exactSum([m.positionCostRemoved,-m.securityTransferCost]));
    }
    continue;
   }
   if(m.tradeSide==='buy'){holding.qty=add(holding.qty,m.securityQty);line(event,'asset:'+key,-m.amount)}else{if(m.positionCostRemoved===undefined)throw Error('Costo della vendita non determinabile');holding.qty=sub(holding.qty,m.securityQty);line(event,'asset:'+key,-m.positionCostRemoved);line(event,'income:realized',-exactSum([m.amount,-m.positionCostRemoved]))}continue;
  }
  line(event,m.refundFor?'expense:'+(byId.get(m.refundFor)?.category||m.category):m.type==='Entrata'?'income:'+m.category:'expense:'+m.category,-m.amount);
 }
 for(const [key,holding] of holdings){const p=s.positions.find(p=>p.account===holding.account&&p.symbol===holding.symbol);if(compare(holding.qty,p?.qty||0)!==0)throw Error('Quantità del giornale diversa dalla posizione corrente');if(!p)continue;if(p.qty&&p.asOf>asOf)throw Error('Valorizzazione storica non disponibile');const book=exactSum(lines.filter(l=>l.account==='asset:'+key).map(l=>l.amount)),expected=p.qty?(p.bookCost??multiply(p.qty,p.cost)):0;if(cents(book)!==cents(expected))throw Error('Costo residuo non quadrato');const market=positionValue(p),delta=exactSum([market,-book]);line('valuation:'+key,'asset:'+key,delta);line('valuation:'+key,'income:valuation',-delta)}
 for(const [id,balance] of events)if(balance!==0n)throw Error('Evento non bilanciato: '+id);
 const trialBalance=exactSum(lines.map(l=>l.amount));if(trialBalance!==0)throw Error('Bilancio di verifica non quadrato');
 const assets=exactSum(lines.filter(l=>l.account.startsWith('cash:')||l.account.startsWith('asset:')).map(l=>l.amount));return{lines,trialBalance,netWorth:assets,eventCount:events.size};
}

function costReference(p){return p.qty>0&&p.priceSource==='execution'&&typeof p.executionPriceFor==='string'&&!p.quoteProvider&&!p.quoteUpdatedAt&&p.costKnown!==false}
function positionValue(p){return costReference(p)?(p.bookCost??multiply(p.qty,p.cost)):multiply(p.qty,p.price)}
const api={costReference,positionValue,journal,decimal,cents,round,sum,exactSum,add,sub,compare,multiply,allocate,validate,issues,validateChanges};root.TFAccounting=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
