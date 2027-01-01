/* TeFinanza: modello e calcoli indipendenti dall'interfaccia. */
(function(root){
'use strict';
const categories=['Alimentari','Bollette','Tasse','Multe','Carburante','Assicurazione auto','Abbigliamento','Casa','Salute','Ristorazione','Abbonamenti','Reddito','Interessi','Viaggi','Investimenti','Spese bancarie','Altro'];
const Accounting=root.TFAccounting||(typeof require==='function'?require('./accounting.js'):null);
const uid=()=>crypto.randomUUID(),round=Accounting.round;
function money(s){if(typeof s==='number')return s;let t=String(s).trim().replace(/[€\s]/g,'').replace(/EUR/ig,'');let comma=t.lastIndexOf(','),dot=t.lastIndexOf('.');if(comma>=0&&dot>=0){if(comma>dot)t=t.replace(/\./g,'').replace(',','.');else t=t.replace(/,/g,'')}else if(comma>=0)t=t.replace(',','.');return Number(t)}
function isoDate(s,year=new Date().getFullYear()){if(/^\d{4}-\d{2}-\d{2}$/.test(s))return validDate(s)?s:'';let m=String(s).match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{2,4}))?$/);if(!m)return '';let y=m[3]?Number(m[3]):year;if(y<100)y+=2000;let out=`${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return validDate(out)?out:''}
function validDate(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s}
function formatDate(s){if(!validDate(s))return String(s||'');let [y,m,d]=s.split('-').map(Number);return new Intl.DateTimeFormat('it-IT',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,d,12)))}
function normalized(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
function isSeparateAccount(s,account){const a=account&&typeof account==='object'?account:s.accounts.find(x=>x.name===account);return !!a&&(a.separateManagement===true||normalized(a.name).includes('cassa agricola'))}
function generalRows(s,rows){return rows.filter(m=>!isSeparateAccount(s,m.account))}
function categoryFor(text,rules={}){const n=normalized(text);if(rules[n])return rules[n];const plain=withoutNumbers(n),learned=Object.entries(rules||{}).filter(([key,value])=>key&&value&&(key===n||key.length>=3&&(n.includes(key)||plain.includes(key)))).sort((a,b)=>b[0].length-a[0].length)[0];if(learned)return learned[1];const groups=[['Alimentari',/latte|pane|\bolio\b|uov|acqua|pasta|riso|frutta|verdura|carne|formaggio|supermerc|conad|coop|lidl|aldi|eurospin|aliment|despar/],['Abbonamenti',/wind(?:tre)?|tim\b|vodafone|iliad|fastweb|chatgpt|openai|netflix|spotify|abbonament|canone mensile/],['Bollette',/bollett|energia|elettric|luce|gas\b|idric|acquedotto|enel|eni plenitude|telefono/],['Tasse',/tassa|tasse|tribut|f24|imu\b|tari\b|agenzia entrate|bollo/],['Multe',/multa|sanzion|verbale/],['Assicurazione auto',/rc auto|assicurazion.{0,20}(?:auto|veicol|bmw)|polizza.{0,20}(?:auto|veicol|bmw)/],['Carburante',/gasolio|benzina|diesel|carburant|riforniment|stazione di servizio|distributore carburante/],['Abbigliamento',/vestit|mutand|abbigli|magli|pantalon|calz|scarpe/],['Casa',/carta igien|rotol.{0,12}igien|detersiv|detergent|pulizia casa/],['Salute',/farmac|medic|dentist|visita|sanitar|esam.{0,12}ematic|analisi.{0,12}(?:sangue|laboratorio)|ulss|laboratorio analisi/],['Ristorazione',/ristorant|pizzeria|bar\b|caffe/],['Viaggi',/viaggi|hotel|albergo|booking|airbnb|ryanair|trenitalia|ita airways|volo|traghetto|noleggio auto/],['Interessi',/interess[ei]|cedol[ae]|dividend[oi]/],['Investimenti',/compravendita titoli|acquisto titoli|vendita titoli|investimento|acquisto azioni|vendita azioni/],['Spese bancarie',/commission[ei].*(?:titoli|bancari)|spese bancarie|costi di negoziazione/],['Reddito',/pensione|stipendio|salario/]];return groups.find(g=>g[1].test(n))?.[0]||'Altro'}
// Learning from manual corrections: a stable key (merchant, or description without numbers and generic banking words).
const genericWords=new Set('pagamento pagam pag pos carta addebito acquisto acq sdd bonifico op operazione presso del della dei di da il lo la le i gli a in per con su e ed n nr num data ore eur euro contactless online web it srl spa snc sas'.split(' '));
function withoutNumbers(n){return String(n||'').split(' ').filter(w=>w&&!/\d/.test(w)).join(' ')}
function ruleKey(merchant,description){let m=withoutNumbers(normalized(merchant));if(m.length>=3)return m;let words=withoutNumbers(normalized(description)).split(' ').filter(w=>w.length>1&&!genericWords.has(w)).slice(0,4).join(' ');return words.length>=3?words:''}
function learnRule(rules,{merchant='',description='',category=''}={},predicted){if(!rules||!category||category==='Altro')return '';let key=ruleKey(merchant,description);if(!key)return '';let guess=predicted??categoryFor([description,merchant].join(' '),rules);if(guess===category&&rules[key]===undefined)return '';rules[key]=category;return key}
function allCategories(s){return [...new Set([...categories,...((s&&Array.isArray(s.customCategories))?s.customCategories:[])])]}
function cleanCategoryName(name){return String(name||'').replace(/\s+/g,' ').trim().slice(0,70)}
function addCategory(s,name){let n=cleanCategoryName(name);if(!n)throw Error('Inserisci il nome della categoria.');if(allCategories(s).some(c=>normalized(c)===normalized(n)))throw Error('La categoria "'+n+'" esiste già.');s.customCategories=[...(s.customCategories||[]),n];return n}
function renameCategory(s,from,to){let n=cleanCategoryName(to);if(!(s.customCategories||[]).includes(from))throw Error('Si possono rinominare solo le categorie personalizzate.');if(!n)throw Error('Inserisci il nuovo nome.');if(n!==from&&allCategories(s).some(c=>c!==from&&normalized(c)===normalized(n)))throw Error('La categoria "'+n+'" esiste già.');s.customCategories=s.customCategories.map(c=>c===from?n:c);for(const m of s.movements){if(m.category===from)m.category=n;for(const i of m.items||[])if(i.category===from)i.category=n}for(const k of Object.keys(s.rules||{}))if(s.rules[k]===from)s.rules[k]=n;if(s.categoryBudgets&&from in s.categoryBudgets){s.categoryBudgets[n]=s.categoryBudgets[from];if(n!==from)delete s.categoryBudgets[from]}return n}
// Spending per category for one month against the optional per-category limits.
function categoryBudgetStatus(s,month){let limits=s.categoryBudgets||{},lines=spendLines(generalRows(s,s.movements.filter(m=>m.date.startsWith(month))));return Object.entries(limits).filter(([,v])=>Number.isFinite(v)&&v>0).map(([category,limit])=>{let spent=round(lines.filter(l=>l.category===category).reduce((v,l)=>v+l.amount,0)),ratio=spent/limit*100;return{category,limit,spent,ratio,remaining:round(limit-spent),status:ratio>=100?'over':ratio>=80?'warning':'ok'}}).sort((a,b)=>b.ratio-a.ratio)}
function receiptCheck(items,total){if(total===undefined||total===null)return{itemsTotal:Accounting.exactSum(items.map(i=>i.total)),total:null,difference:null,ok:false,status:'incomplete'};let itemsTotal=round(items.reduce((v,i)=>v+(Number(i.total)||0),0)),difference=round((Number(total)||0)-itemsTotal);return{itemsTotal,total:round(Number(total)||0),difference,ok:!items.length||difference===0}}
function movementType(m){if(m?.refundFor)return 'Spesa';return m?.type==='Spesa'&&m?.category==='Investimenti'?'Investimento':m?.type}
function sum(rows){let income=0,expense=0,investment=0,transfer=0;for(const m of rows){let type=movementType(m);if(type==='Entrata')income=Accounting.sum([income,m.amount]);else if(type==='Spesa')expense=Accounting.sum([expense,-m.amount]);else if(type==='Investimento')investment=Accounting.sum([investment,-m.amount]);else transfer=Accounting.sum([transfer,m.amount])}return{income:round(income),expense:round(expense),saving:Accounting.exactSum([income,-expense]),investmentFees:Accounting.exactSum(rows.filter(m=>m.commissionFor).map(m=>-m.amount)),operatingExpense:Accounting.exactSum([expense,-Accounting.exactSum(rows.filter(m=>m.commissionFor).map(m=>-m.amount))]),realizedPnL:Accounting.exactSum(rows.map(m=>m.realizedPnL||0)),investment:round(investment),transfer:round(transfer),cashflow:Accounting.exactSum(rows.map(m=>m.amount))}}
function filter(rows,f={},accounts=[]){return rows.filter(m=>{const a=accounts.find(a=>a.name===m.account)||{},query=normalized(f.q),hay=normalized([m.description,m.merchant,m.category,m.security,m.account,a.bank,...(m.items||[]).map(i=>i.name)].join(' ')),inferred=m.category==='Altro'?categoryFor([m.description,m.merchant].join(' ')):m.category,type=movementType(m);return(!f.from||m.date>=f.from)&&(!f.to||m.date<=f.to)&&(!f.account||m.account===f.account)&&(!f.bank||a.bank===f.bank)&&(!f.type||type===f.type)&&(!f.category||m.category===f.category||inferred===f.category||(m.items||[]).some(i=>i.category===f.category))&&(!f.asset||a.kind===f.asset)&&(!f.security||normalized(m.security)===normalized(f.security))&&(!query||hay.includes(query))&&(!f.hideTransfers||type!=='Giroconto')})}
function spendLines(rows,f={}){return rows.filter(m=>movementType(m)==='Spesa').flatMap(m=>{let lines=m.items?.length?m.items.map((i,itemIndex)=>({...i,itemIndex,amount:round(i.total),movement:m,merchant:m.merchant,account:m.account,category:i.category==='Altro'?categoryFor([i.name,m.merchant].join(' ')):i.category})): [{name:m.description,category:m.category==='Altro'?categoryFor([m.description,m.merchant].join(' ')):m.category,amount:-m.amount,movement:m,merchant:m.merchant,account:m.account}];let expected=f.product?categoryFor(f.product):'';return lines.filter(i=>(!f.category||i.category===f.category)&&(!f.product||normalized([i.name,m.description,m.merchant].join(' ')).includes(normalized(f.product))||i.category===expected))})}
function key(m){return [m.date,m.account,round(m.amount),normalized(m.description)].join('|')}
// Match occurrences, not just values: two equal real payments remain two rows.
function dedupe(rows,existing){let counts=new Map(),ids=new Map(),usedIds=new Set();for(const m of existing){let k=key(m);counts.set(k,(counts.get(k)||0)+1);if(m.id)ids.set(m.id,m)}let exact=new Set();for(const m of rows){if(m.id&&ids.has(m.id)&&!exact.has(m.id)){exact.add(m.id);let k=key(ids.get(m.id));counts.set(k,Math.max(0,(counts.get(k)||0)-1))}}return rows.filter(m=>{if(m.id){if(usedIds.has(m.id))return false;usedIds.add(m.id);if(exact.has(m.id))return false}let k=key(m),n=counts.get(k)||0;if(n){counts.set(k,n-1);return false}return true})}

function forecast(rows,accounts,f={},months=6){
 let now=new Date(),samples=[],cashSamples=[];
 for(let i=3;i>=1;i--){let d=new Date(now.getFullYear(),now.getMonth()-i,1),ym=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),monthRows=filter(rows,{...f,from:ym+'-01',to:ym+'-31'},accounts);if(monthRows.length)samples.push(sum(monthRows));let liquidNames=new Set(accounts.filter(a=>(!f.account||a.name===f.account)&&(!f.bank||a.bank===f.bank)&&(!f.asset||a.kind===f.asset)&&!['Carta','Passività'].includes(a.kind)&&!a.paymentProvider&&!isSeparateAccount({accounts},a)).map(a=>a.name)),cashRows=monthRows.filter(m=>liquidNames.has(m.account)&&movementType(m)!=='Giroconto');if(monthRows.length)cashSamples.push(round(cashRows.reduce((v,m)=>v+m.amount,0)))}
 let n=samples.length,income=n?samples.reduce((s,t)=>s+t.income,0)/n:0,expense=n?samples.reduce((s,t)=>s+t.expense,0)/n:0,investment=n?samples.reduce((s,t)=>s+t.investment,0)/n:0,cashChange=cashSamples.length?cashSamples.reduce((s,v)=>s+v,0)/cashSamples.length:0;
 let selected=accounts.filter(a=>(!f.account||a.name===f.account)&&(!f.bank||a.bank===f.bank)&&(!f.asset||a.kind===f.asset)&&!['Carta','Passività'].includes(a.kind)&&!a.paymentProvider&&!isSeparateAccount({accounts},a)),names=new Set(selected.map(a=>a.name)),asOf=new Date().toISOString().slice(0,10),start=selected.reduce((s,a)=>s+a.opening,0)+rows.filter(m=>names.has(m.account)&&m.date<=asOf).reduce((s,m)=>s+m.amount,0);
 return{samples:n,income:round(income),expense:round(expense),investment:round(investment),cashChange:round(cashChange),start:round(start),rows:Array.from({length:months},(_,i)=>{let d=new Date(now.getFullYear(),now.getMonth()+i+1,1);return{month:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),income:round(income),expense:round(expense),balance:round(start+cashChange*(i+1))}})}
}
function overviewPeriod(rows,asOf,selection='auto'){
  const current=asOf.slice(0,7),available=[...new Set([current,...rows.map(m=>m.date.slice(0,7))])].sort().reverse();
  const automatic=rows.some(m=>m.date.startsWith(current))?current:available.find(month=>month<current)||current;
  const chosen=selection==='all'?'all':selection!=='auto'&&validDate(selection+'-01')?selection:automatic;
  if(chosen!=='all'&&!available.includes(chosen))available.push(chosen);
  return {value:chosen,current,automatic,availableMonths:available.sort().reverse(),automaticFallback:selection==='auto'&&automatic!==current,rows:chosen==='all'?rows:rows.filter(m=>m.date.startsWith(chosen))};
}
function productFor(name){let n=normalized(name);return [['Latte',/\blatte\b/],['Carta igienica',/carta\s*igien|rotol.*igien/],['Carne',/carne|pollo|manzo|maiale|vitell|suin|tacchino|bovino/],['Pane',/\bpane\b|panini|panino/],['Abbigliamento',/magli|pantalon|mutand|vestit|scarpe|calzin/]].find(x=>x[1].test(n))?.[0]||name.trim()}
function pdfText(items){let rows=[];for(const item of items.filter(x=>x.str?.trim())){let y=item.transform[5],row=rows.find(r=>Math.abs(r.y-y)<2.5);if(!row){row={y,items:[]};rows.push(row)}row.items.push(item)}let anchors=null;return rows.sort((a,b)=>b.y-a.y).map(r=>{let sorted=r.items.sort((a,b)=>a.transform[4]-b.transform[4]);let labels=sorted.map(t=>normalized(t.str));if(labels.some(x=>/^data/.test(x))&&labels.some(x=>/causale|descrizione|operazione/.test(x))&&labels.filter(x=>/^(dare|avere|uscite|entrate|addebiti|accrediti|saldo|importo)/.test(x)).length>=2){anchors=sorted.map(t=>t.transform[4]);return sorted.map(t=>t.str).join('\t')}if(anchors&&/^\d{1,4}[/.\-]\d{1,2}/.test(sorted[0]?.str||'')){let cells=anchors.map(()=>[]);for(const t of sorted){let x=t.transform[4],index=0;anchors.forEach((pos,i)=>{if(x>=pos-6)index=i});cells[index].push(t.str)}return cells.map(c=>c.join(' ')).join('\t')}let prev=null;return sorted.map(t=>{let gap=prev?t.transform[4]-(prev.transform[4]+(prev.width||0)):0;let sep=prev?(gap>12?'\t':' '):'';prev=t;return sep+t.str}).join('')}).join('\n')}
/* Dettaglio acquisti: totale riga = quantita x prezzo unitario - sconto/reso.
   Lo sconto e presente solo se letto o inserito: assente = null (campo
   vuoto), mai uno zero inventato. Il dettaglio non cambia mai da solo
   importo del movimento o saldo: deve quadrare con il documento. */
function detailDiscountValue(value){return value===null||value===undefined||value===''||Number(value)===0?null:round(Math.abs(Number(value)))}
function detailItemTotal(item={}){let qty=Number(item.qty),unit=Number(item.unitPrice),discount=detailDiscountValue(item.discount)||0;if(!Number.isFinite(qty)||!Number.isFinite(unit)||!Number.isFinite(discount))return NaN;return round(qty*unit-discount)}
function detailUnitPrice(item={}){let qty=Number(item.qty),total=Number(item.total),discount=detailDiscountValue(item.discount)||0;if(!(qty>0)||!Number.isFinite(total)||!Number.isFinite(discount))return NaN;return Math.round((total+discount)/qty*1e6)/1e6}
function normalizeDetailItem(item={}){let qty=Number(item.qty)>0?Number(item.qty):1,discount=detailDiscountValue(item.discount),hasTotal=item.total!==null&&item.total!==undefined&&item.total!==''&&Number.isFinite(Number(item.total)),total=hasTotal?round(Number(item.total)):detailItemTotal({qty,unitPrice:item.unitPrice,discount}),hasUnit=item.unitPrice!==null&&item.unitPrice!==undefined&&item.unitPrice!==''&&Number.isFinite(Number(item.unitPrice)),unitPrice=hasUnit?Math.round(Number(item.unitPrice)*1e6)/1e6:detailUnitPrice({qty,total,discount});return{...item,qty,unitPrice,discount,total}}

/* Correzione prudente dei nomi articolo: dizionario minimo di parole
   italiane alimentari/comuni. Un token viene corretto solo se non e gia
   nel dizionario e ha esattamente un candidato a distanza di edit 1
   (es. HORTADELLA -> MORTADELLA, IATTE -> LATTE). Marchi e nomi gia
   giusti non vengono toccati; in caso di ambiguita resta l'originale. */
const receiptWordDictionary=new Set(('latte pane pasta riso olio formaggio prosciutto mortadella salame pollo tacchino manzo maiale pesce merluzzo tonno salmone uova burro yogurt farina zucchero sale pepe caffe biscotti crackers grissini pizza focaccia pomodori pomodoro insalata patate cipolle aglio carote zucchine melanzane peperoni mele mela pere pera banane arance limoni fragole acqua vino birra succo detersivo sapone shampoo carta igienica tovaglioli piatti bicchieri intero parzialmente scremato fresco fresca biologico biologica integrale integrali naturale naturali affettato affettati cotto crudo stagionato grattugiato mozzarella parmigiano pecorino ricotta stracchino gorgonzola scamorza provolone fontina emmental groviera asiago taleggio crescenza mascarpone panna crema gelato cioccolato cacao miele marmellata nutella cereali avena mais piselli fagioli ceci lenticchie spinaci broccoli cavolfiore finocchi sedano prezzemolo basilico rosmarino origano cannella vaniglia limone arancia mandarino kiwi ananas pesca albicocca ciliegie uva melone anguria prugne noci nocciole mandorle arachidi olive capperi acciughe sardine sgombro gamberi calamari cozze vongole orata branzino trota salsiccia pancetta guanciale speck bresaola coppa culatello porchetta arrosto hamburger polpette cotoletta bistecca filetto costata spalla coscia petto ali fegato trippa pane bauletto baguette ciabatta rosetta filone panino focaccina piadina tortilla wraps sfoglia brise frolla panettone pandoro colomba uovo pasqua natale detergente ammorbidente candeggina sgrassatore anticalcare spugne sacchi spazzatura alluminio pellicola forno tovaglia fazzoletti cotone assorbenti pannolini dentifricio spazzolino bagnoschiuma deodorante crema solare').split(' '));
function editDistance(a,b){
  a=String(a||'');b=String(b||'');
  if(Math.abs(a.length-b.length)>2)return 99;
  let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    let cur=[i];
    for(let j=1;j<=b.length;j++)cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
    prev=cur;
  }
  return prev[b.length];
}
function correctReceiptName(name){
  return String(name||'').replace(/[A-Za-zÀ-ÿ]{4,}/g,token=>{
    const key=normalized(token);
    if(receiptWordDictionary.has(key)||/^(?:sconto|sconti|reso|rimborso|restituzione|totale|subtotale|articolo|negozio|promozione|buono|coupon|abbuono|riduzione|pagamento|contanti|resto)$/.test(key))return token;
    let candidates=[];
    for(const w of receiptWordDictionary){if(Math.abs(w.length-key.length)<=1&&editDistance(key,w)===1){candidates.push(w);if(candidates.length>1)break}}
    if(candidates.length!==1)return token;
    const fixed=candidates[0];
    if(token===token.toUpperCase())return fixed.toUpperCase();
    if(token[0]===token[0].toUpperCase())return fixed[0].toUpperCase()+fixed.slice(1);
    return fixed;
  });
}
/* Bounding box del contenuto scuro su griglia di luminanza (array piatto
   o righe). Soglia 160: la filigrana chiara resta fuori. Densita minima
   per riga/colonna: macchie isolate ignorate; righe/colonne quasi tutte
   scure (bordi scanner) ignorate. Margine 2% del riquadro. cropped=true
   solo se il ritaglio riduce l'area in modo significativo (<=85%):
   pagine piene ed estratti conto restano interi. Funzione pura, usata
   da cleanCanvas in app.js su una sonda ridotta dell'immagine. */

/* Screenshot/foto: riconoscimento anche con MIME vuoto (Safari) da estensione,
   e ritaglio dedicato per screenshot larghi da computer: via barra browser
   in alto e margini laterali, il documento centrale resta grande per OCR. */
function isImageFile(name='',type=''){return /^image\//i.test(type||'')||/\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i.test(name||'')}
/* Scala canvas OCR: mai megapixel enormi. Uno screenshot Mac 3840x2160
   diventava un canvas da 8 MP e ogni passata Tesseract in Safari durava
   minuti o si bloccava senza esito: la foto "non produceva lettura".
   Tetto 2200 px sul lato lungo e circa 3,2 MP totali; le foto piccole
   vengono ingrandite fino a 2,5x entro gli stessi tetti. */
function ocrCanvasScale(width,height){
  const w=Math.max(1,Number(width)||1),h=Math.max(1,Number(height)||1);
  return Math.min(2.5,2200/Math.max(w,h),Math.sqrt(3200000/(w*h)));
}
function screenshotCropBox(width,height){
  if(!width||!height||width/height<1.3)return{x:0,y:0,width:width||0,height:height||0,cropped:false};
  /* Documento centrale piccolo in screenshot intero (barra browser sopra,
     dock sotto, margini laterali vuoti): ritaglio stretto sulla colonna
     centrale, cosi il testo resta grande. La pagina intera resta la
     seconda lettura di verifica. */
  const y=Math.round(height*0.10),x=Math.round(width*0.27);
  return{x,y,width:width-2*x,height:Math.round(height*0.82),cropped:true};
}
function ocrContentBox(luminance,width,height,options={}){
  const threshold=options.threshold??160;
  let w=width,h=height,data=luminance;
  if(Array.isArray(luminance)&&Array.isArray(luminance[0])){h=luminance.length;w=luminance[0].length;data=luminance.flat()}
  w=Math.floor(w)||0;h=Math.floor(h)||0;
  const full={x:0,y:0,width:w,height:h,cropped:false,areaRatio:1};
  if(!data||!w||!h||data.length<w*h)return full;
  const rowDark=new Uint32Array(h),colDark=new Uint32Array(w);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[y*w+x]<threshold){rowDark[y]++;colDark[x]++}
  const minRow=Math.max(3,Math.round(w*0.002)),minCol=Math.max(3,Math.round(h*0.002));
  let top=-1,bottom=-1,left=-1,right=-1;
  for(let y=0;y<h;y++)if(rowDark[y]>=minRow&&rowDark[y]<w*0.95){if(top<0)top=y;bottom=y}
  for(let x=0;x<w;x++)if(colDark[x]>=minCol&&colDark[x]<h*0.95){if(left<0)left=x;right=x}
  if(top<0||left<0)return full;
  const boxW=right-left+1,boxH=bottom-top+1;
  const marginX=Math.max(2,Math.round(boxW*0.02)),marginY=Math.max(2,Math.round(boxH*0.02));
  const x=Math.max(0,left-marginX),y=Math.max(0,top-marginY);
  const x2=Math.min(w,right+marginX+1),y2=Math.min(h,bottom+marginY+1);
  const areaRatio=((x2-x)*(y2-y))/(w*h);
  if(areaRatio>0.85)return full;
  return{x,y,width:x2-x,height:y2-y,cropped:true,areaRatio};
}
/* Nome prodotto semplificato: tipologia leggibile senza marca, pesi,
   formati e confezioni. Le distinzioni utili restano (latte di soia,
   passata di pomodoro vs pomodoro, acqua frizzante). Categoria secondo
   quelle esistenti: Alimentari per cibo e bibite (non esiste Bibite ne
   Verdura), Casa per pulizia/igiene, Altro solo per non alimentari
   come sacchetto e shoppers. */
const receiptBrands=new Set(('stuffer barilla dececco rummo garofalo divella voiello granarolo parmalat milbona combino alesto marlene melinda valfrutta rio callipo star knorr maggi heinz mutti cirio buitoni cameo findus orogel bonduelle aia wuber beretta negromi rigamonti levoni fiorucci montorsi ambrosoli rigoni zuegg hero pfanner santal yoga dole chiquita levissima ferrarelle uliveto rocchetta guizza sangemini lilia ferrero kinder plasmon mellin hipp pampers huggies dash dixan ace vanish finish pril svelto nelsen napisan lysoform colgate nivea garnier dove palmolive galbani philadelphia danone yomo activia mulino bianco panestelle pompad rodolfi stuffer heinz caputo potere prealpi de cecco philadelphia kellogg pavesi copes raffo andreas keller kuoko morato sottilette brazzale insalata eldorada anica').split(' '));
const receiptAbbreviations={crois:'croissant',croiss:'croissant',albic:'albicocca',mozz:'mozzarella',parm:'parmigiano',prosciut:'prosciutto',mortad:'mortadella',pomod:'pomodoro',peper:'peperoni',bib:'bibita',bev:'bevanda',deters:'detersivo',igien:'igienica',surgel:'surgelato',integr:'integrale',biolog:'biologico',extraverg:'extravergine',evo:'extravergine',pass:'passata',form:'formaggio',sal:'salame',bres:'bresaola',panc:'pancetta',salsicc:'salsiccia',hamb:'hamburger',polp:'polpette',cotol:'cotoletta',merl:'merluzzo',salm:'salmone',gamb:'gamberi',spin:'spinaci',zucch:'zucchine',melanz:'melanzane',carot:'carote',cipol:'cipolle',pat:'patate',insal:'insalata',frag:'fragole',ban:'banane',aran:'arance',lim:'limoni',yog:'yogurt',bisc:'biscotti',crack:'crackers',griss:'grissini',focacc:'focaccia',piad:'piadina',tortell:'tortellini',rav:'ravioli',gnoc:'gnocchi',spagh:'spaghetti',tagliat:'tagliatelle',fettucc:'fettuccine',lasagn:'lasagne',ton:'tonno',acc:'acciughe',sard:'sardine',caf:'caffe',ciocc:'cioccolato',marmell:'marmellata',crem:'crema',pas:'pasta',inf:'infuso',zenz:'zenzero',lihone:'limone',blihone:'limone',ret:'',aff:'affettato',gastronom:'gastronomia',spuntin:'spuntinelle',lemonsoda:'lemon soda',mojitosoda:'mojito soda',bisc:'biscotti',prosc:'prosciutto',tov:'tovaglioli',scan:'',fr:'frutti',mez:'mezze',dita:'dite',rigati:'rigate',gocc:'gocce',liet:'liete',ex:'',dry:'',affett:'affettato',champ:'champignon',norv:'norvegese',pole:'',sta:'',genov:'genovese',crodino:'crodino'};
const receiptFormatWords=new Set(('gr g kg mg lt l cl ml dl pz pezzi conf confezione pacco pacchetto vaschetta vasetto barattolo bottiglia lattina sleek brick tetrapak cartone scatola bustina busta sacco rotoli rotolo fogli pezzo formato maxi mini family risparmio convenienza offerta promo shoppers shopper bio biologico biologica premium selezione speciale tradizionale classico classica originale uht ps parzialmente scremato intero intera angus bovino bovina suino suina vitello manzo').split(' '));
function simplifyReceiptName(rawName){
  let corrected=correctReceiptName(String(rawName||'').trim());
  let tokens=normalized(corrected).split(' ').filter(Boolean).map(t=>receiptAbbreviations[t]||t);
  const joined=tokens.join(' ');
  const has=(...words)=>words.some(w=>tokens.includes(w));
  const phrase=(re,value)=>re.test(joined)?value:null;
  let specific=
    phrase(/\bhamburger\b/,'hamburger')||
    phrase(/\bcroissant\b.*\balbicocca\b|\balbicocca\b.*\bcroissant\b/,'croissant all\'albicocca')||
    phrase(/\bcroissant\b.*\bcioccolato\b/,'croissant al cioccolato')||
    phrase(/\bcroissant\b.*\bcrema\b/,'croissant alla crema')||
    phrase(/\bcroissant\b/,'croissant')||
    phrase(/\blemon soda\b|\bsoda lemon\b/,'lemon soda')||
    phrase(/\bzenzero\b|\bzenzer\w*\b/,'infuso zenzero e limone')||
    phrase(/\binfuso\b.*\bbosco\b/,'infuso ai frutti di bosco')||
    phrase(/\binfuso\b.*\blimone\b/,'infuso al limone')||
    phrase(/\binfuso\b/,'infuso')||
    phrase(/\bpasta sfoglia\b|\bsfoglia\b.*\bpasta\b/,'pasta sfoglia')||
    phrase(/\bpassata rustica\b/,'passata rustica')||
    phrase(/\bpassata\b/,'passata di pomodoro')||
    phrase(/\blatte\b.*\bsoia\b/,'latte di soia')||
    phrase(/\blatte\b.*\bavena\b/,'latte di avena')||
    phrase(/\blatte\b.*\bmandorla\b/,'latte di mandorla')||
    phrase(/\blatte\b.*\bcocco\b/,'latte di cocco')||
    phrase(/\blatte senza lattosio\b/,'latte senza lattosio')||
    phrase(/\blatte\b/,'latte')||
    phrase(/\bsacchetto\b.*\bortofrutta\b/,'sacchetto ortofrutta')||
    phrase(/\bshoppers?\b|\bsacchetto\b|\bborsa spesa\b/,'sacchetto')||
    phrase(/\bcarta igienica\b/,'carta igienica')||
    phrase(/\bolio\b.*\bextravergine\b|\bolio\b.*\bextra vergine\b/,'olio extravergine')||
    phrase(/\bolio\b.*\bgirasole\b/,'olio di girasole')||
    phrase(/\bolio\b.*\bsemi\b/,'olio di semi')||
    phrase(/\bacqua\b.*\bfrizzante\b|\bacqua\b.*\bgassata\b/,'acqua frizzante')||
    phrase(/\bacqua\b.*\bnaturale\b/,'acqua naturale')||
    phrase(/\bacqua\b/,'acqua')||
    phrase(/\bpizza\b/,'pizza')||
    phrase(/\bpomodoro\b|\bpomodori\b/,'pomodoro')||
    phrase(/\bpeperoni\b|\bpeperone\b/,'peperoni')||
    phrase(/\btonno\b.*\bolio\b/,'tonno all\'olio')||
    phrase(/\btonno\b.*\bnaturale\b/,'tonno al naturale')||
    phrase(/\bprosciutto cotto\b/,'prosciutto cotto')||
    phrase(/\bprosciutto crudo\b/,'prosciutto crudo')||
    phrase(/\bsucco\b.*\barancia\b/,'succo d\'arancia')||
    phrase(/\bsucco\b.*\balbicocca\b/,'succo all\'albicocca')||
    phrase(/\bsucco\b.*\bpera\b/,'succo alla pera')||
    phrase(/\bsucco\b.*\bpesca\b/,'succo alla pesca')||
    phrase(/\bbibita\b.*\barancia\b|\baranciata\b/,'bibita all\'arancia')||
    phrase(/\bbibita\b.*\blimone\b|\blimonata\b/,'bibita al limone')||
    phrase(/\bbibita\b.*\bcola\b|\bcoca cola\b/,'bibita cola')||
    phrase(/\bbibita\b/,'bibita')||
    phrase(/\bpizza\b/,'pizza')||
    phrase(/\bmojito soda\b/,'mojito soda')||
    phrase(/\bsfoglia\b/,'pasta sfoglia')||
    phrase(/\bgrana padano\b/,'grana padano')||
    phrase(/\bsalame\b/,'salame')||
    phrase(/\binsalata russa\b/,'insalata russa')||
    phrase(/\bmozzarella\b/,'mozzarella')||
    phrase(/\bspaghettoni\b/,'spaghettoni')||
    phrase(/\bsalatini\b/,'salatini')||
    phrase(/\binfuso\b.*\bbosco\b/,'infuso ai frutti di bosco')||
    phrase(/\baperitivo\b/,'aperitivo')||
    phrase(/\bphiladelphia\b/,'formaggio spalmabile')||
    phrase(/\bchips\b|\bpatatine\b/,'patatine')||
    phrase(/\bcorn flakes\b|\bcereali\b/,'cereali')||
    phrase(/\bbiscotti\b.*\bgocce\b/,'biscotti con gocce')||
    phrase(/\bbiscotti\b|\bgocciole\b/,'biscotti')||
    phrase(/\bfunghi\b/,'funghi')||
    phrase(/\bsalmone\b/,'salmone')||
    phrase(/\bpesto\b/,'pesto')||
    phrase(/\bmaionese\b/,'maionese')||
    phrase(/\bsottilette\b/,'sottilette')||
    phrase(/\bspuntinelle\b/,'spuntinelle')||
    phrase(/\bvassoio\b/,'vassoio')||
    phrase(/\btovaglioli\b/,'tovaglioli')||
    phrase(/\bdetersivo\b.*\bpiatti\b/,'detersivo piatti')||
    phrase(/\bdetersivo\b.*\blavatrice\b/,'detersivo lavatrice')||
    phrase(/\bdetersivo\b/,'detersivo')||
    null;
  if(specific)return specific[0].toUpperCase()+specific.slice(1);
  /* Generico: via marche, formati, numeri e riempitivi; restano le
     prime parole di tipologia (max 4), distinzioni incluse. */
  let kept=tokens.filter(t=>{
    if(receiptBrands.has(t)||receiptFormatWords.has(t))return false;
    if(/^\d+$/.test(t)&&t!=='00')return false;
    if(/^\d+(?:g|kg|mg|lt|l|cl|ml|pz)$/.test(t))return false;
    if(/^x\d+$/.test(t)||/^\d+x$/.test(t))return false;
    if(['di','del','della','dei','delle','da','a','ai','alle','il','lo','la','le','i','gli','un','una','con','e'].includes(t))return false;
    return true;
  });
  if(has('pasta')&&!has('fresca'))kept=kept.filter(t=>t!=='rosa');
  if(!kept.length)kept=tokens.filter(t=>!/^\d+$/.test(t));
  if(!kept.length)return corrected;
  let name=kept.slice(0,4).join(' ');
  return name[0].toUpperCase()+name.slice(1);
}
const receiptFoodWords=new Set(('infuso zenzero hamburger croissant lemon soda bibita peperoni pomodoro passata sfoglia latte pane pasta riso olio formaggio prosciutto mortadella salame pollo tacchino manzo maiale pesce merluzzo tonno salmone uova burro yogurt farina zucchero sale pepe caffe biscotti crackers grissini pizza focaccia pomodori insalata patate cipolle aglio carote zucchine melanzane peperone mele mela pere pera banane arance limoni fragole acqua vino birra succo mozzarella parmigiano pecorino ricotta stracchino gorgonzola scamorza provolone fontina emmental asiago taleggio mascarpone panna gelato cioccolato cacao miele marmellata nutella cereali avena mais piselli fagioli ceci lenticchie spinaci broccoli cavolfiore finocchi sedano prezzemolo basilico rosmarino origano cannella vaniglia limone arancia kiwi ananas pesca albicocca ciliegie uva melone anguria prugne noci nocciole mandorle arachidi olive capperi acciughe sardine sgombro gamberi calamari cozze vongole orata branzino trota salsiccia pancetta guanciale speck bresaola coppa porchetta arrosto polpette cotoletta bistecca filetto costata spalla coscia petto baguette ciabatta panino piadina tortilla lasagne tortellini ravioli gnocchi spaghetti penne fusilli rigatoni farfalle bucatini linguine tagliatelle fettuccine pappardelle pastina minestra zuppa brodo dado aceto maionese ketchup senape spezie the tisana camomilla orzo farro quinoa couscous polenta semolino tapioca lievito bicarbonato amido fecola pangrattato grissini taralli friselle crostini snack patatine popcorn arachidi pistacchi anacardi datteri fichi albicocche pesche susine mirtilli lamponi more ribes avocado mango papaya cocco castagne zucca carciofi asparagi fagiolini taccole bietole cicoria radicchio rucola lattuga valeriana indivia scarola verza cavolo cavolini porri scalogno ravanelli barbabietole topinambur sedano finocchio funghi champignon porcini tartufo spuntinelle pizza sottilette maionese grana salatini aperitivo mojito spaghettoni gocciole pesto').split(' '));
function receiptItemCategory(name,rules={},originalName=''){
  const learned=rules[normalized(originalName)]||rules[normalized(name)];
  if(learned)return learned;
  const n=normalized(name),tokens=n.split(' ');
  if(/\b(?:sacchetto|shoppers?|vassoio|tovaglioli|piatti|bicchieri|posate)\b/.test(n)&&!/\b(?:pane|pasta|latte)\b/.test(n))return 'Altro';
  if(/carta igienica|detersivo|detergente|sapone|shampoo|bagnoschiuma|dentifricio|spazzolino|deodorante|ammorbidente|candeggina|sgrassatore|anticalcare|spugne|assorbenti|pannolini|cotone/.test(n))return 'Casa';
  if(/maglietta|maglia|pantaloni|mutande|calzini|scarpe|vestito|giacca|camicia/.test(n))return 'Abbigliamento';
  if(tokens.some(t=>receiptFoodWords.has(t)||receiptWordDictionary.has(t)))return 'Alimentari';
  const fallback=categoryFor(name,rules);
  return fallback==='Ristorazione'?'Alimentari':fallback;
}

/* Estratto conto bancario/borsa (es. Trade Republic): colonne DATA TIPO
   DESCRIZIONE IN ENTRATA IN USCITA SALDO con righe Commercio Buy/Sell
   trade. Non e uno scontrino: il saldo e solo un controllo, mai un
   importo articolo, e il dettaglio acquisti non va compilato. */
function detectBrokerStatement(text){
  const t=String(text||'');
  const n=normalized(t);
  const header=/\bdata\b/.test(n)&&/\btipo\b/.test(n)&&/\bdescrizione\b/.test(n)
    &&/\bentrata\b/.test(n)&&/\buscita\b/.test(n)&&/\bsaldo\b/.test(n);
  const trades=(t.match(/\b(?:buy|sell)\s+trade\b/gi)||[]).length;
  const broker=/trade\s*republic|traderepublic/i.test(t)?'Trade Republic':'';
  return{isStatement:header||trades>=2||(trades>=1&&!!broker),broker,header,trades};
}
function parseBrokerStatement(text,year=new Date().getFullYear()){
  const det=detectBrokerStatement(text);
  if(!det.isStatement)return{...det,rows:[]};
  const months={gen:1,feb:2,mar:3,apr:4,mag:5,giu:6,lug:7,ago:8,set:9,ott:10,nov:11,dic:12};
  const rows=[];
  /* OCR da screenshot/foto: anno e quantita spesso cadono sulla riga
     sotto ("29 dic Commercio Buy trade ... quantity: 6.501,00 11.911,18"
     / "2026 5000"). Ricomponi prima di cercare data e importi. */
  const rawLines=String(text||'').replace(/[−–]/g,'-').split(/\r?\n/);
  const mergedLines=[];
  for(const raw of rawLines){
    const line=raw.replace(/\t+/g,' ').replace(/\s+/g,' ').trim();
    if(!line)continue;
    const prev=mergedLines[mergedLines.length-1];
    if(prev&&/^(?:20\d{2})\b/.test(line)&&/\b(?:buy|sell)\s+trade\b/i.test(prev)){
      mergedLines[mergedLines.length-1]=prev+' '+line;continue;
    }
    if(prev&&/^\d[\d.,]*$/.test(line)&&/(?:quantity|quantita|qty)\s*[:=]?\s*$/i.test(prev)){
      mergedLines[mergedLines.length-1]=prev+' '+line;continue;
    }
    mergedLines.push(line);
  }
  for(let rawLine of mergedLines){
    const splitYear=rawLine.match(/^(\d{1,2})\s+(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\.?\s+(.*?)\s+(20\d{2})\s+([\d.,]+)\s*$/i);
    if(splitYear)rawLine=splitYear[1]+' '+splitYear[2]+' '+splitYear[4]+' '+splitYear[3]+' '+splitYear[5];
    const line=rawLine.replace(/\t+/g,' ').replace(/\s+/g,' ').trim();
    if(!line||/^(?:data|tipo|descrizione)\b/i.test(line))continue;
    let date='',rest=line;
    let dm=line.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})\b\s*/);
    if(dm){date=isoDate(dm[1]+'/'+dm[2]+'/'+dm[3],year);rest=line.slice(dm[0].length)}
    else{dm=line.match(/^(\d{1,2})\s+(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\.?\s+(\d{4})\b\s*/i);
      if(dm){date=isoDate(dm[1]+'/'+months[dm[2].toLowerCase().slice(0,3)]+'/'+dm[3],year);rest=line.slice(dm[0].length)}}
    if(!date)continue;
    const side=/\bbuy\s+trade\b/i.test(rest)?'buy':/\bsell\s+trade\b/i.test(rest)?'sell':'';
    const amounts=[...rest.matchAll(/-?\d{1,3}(?:\.\d{3})*[.,]\d{2}\b|-?\d+[.,]\d{2}\b/g)]
      .map(m=>({value:money(m[0]),index:m.index}));
    if(amounts.length<2)continue;
    /* Ultime colonne: [entrata, uscita, saldo] oppure [importo, saldo]
       quando una delle due colonne e vuota. Il saldo resta controllo. */
    const balance=amounts[amounts.length-1].value;
    let amount;
    if(amounts.length>=3){
      const entrata=Math.abs(amounts[amounts.length-3].value);
      const uscita=Math.abs(amounts[amounts.length-2].value);
      amount=side==='buy'?-uscita:side==='sell'?entrata:(entrata?entrata:-uscita);
    }else{
      const v=Math.abs(amounts[amounts.length-2].value);
      amount=side==='buy'?-v:side==='sell'?v:amounts[amounts.length-2].value;
    }
    if(!amount)continue;
    const descEnd=amounts.length>=3?amounts[amounts.length-3].index:amounts[amounts.length-2].index;
    let description=rest.slice(0,descEnd).trim()
      .replace(/^(?:commercio|trade|operazione)\s+/i,'').trim();
    const isin=(description.match(/\b[A-Z]{2}[A-Z0-9]{9}\d\b/)||[])[0]||'';
    const qtyMatch=rest.match(/(?:quantity|quantit[aà]|qty)\s*[:=]?\s*(?:-?[\d.]+[.,]\d{2}\s*€?\s*){0,3}([\d.,]+)\s*$/i)
      ||description.match(/(?:quantity|quantit[aà]|qty)\s*[:=]?\s*([\d.,]+)/i)
      ||description.match(/\b([\d.,]+)\s*(?:x|pezzi|titoli)\b/i);
    const quantity=qtyMatch?money(qtyMatch[1]):null;
    const title=description
      .replace(/\b(?:buy|sell)\s+trade\b/i,'')
      .replace(isin,'')
      .replace(/(?:quantity|quantit[aà]|qty)\s*[:=]?\s*[\d.,]+/i,'')
      .replace(/\s+/g,' ').replace(/^[\s,;:\-]+|[\s,;:\-]+$/g,'').trim();
    rows.push({id:uid(),date,
      type:side?'Investimento':(amount<0?'Spesa':'Entrata'),
      tradeSide:side,description:description||title,
      merchant:det.broker,category:side?'Investimenti':categoryFor(description),
      security:isin||title,securityName:title,quantity,
      amount:round(amount),balance:round(balance),ambiguous:false});
  }
  return{...det,rows};
}
function parseReceipt(text,rules={}){
  const brokerStatement=detectBrokerStatement(text);
  if(brokerStatement.isStatement)return{merchant:brokerStatement.broker,date:'',total:0,items:[],isStatement:true,broker:brokerStatement.broker,check:receiptCheck([],0)};
  const allLines=String(text||'').replace(/[−–]/g,'-').split(/\r?\n/)
    .map(s=>s.replace(/\t+/g,' ').replace(/(\d)\s*([.,])\s*(\d{2})\b/g,'$1$2$3').replace(/\s+/g,' ').trim())
    .filter(Boolean);
  const cut=allLines.findIndex(l=>/^(?:dettaglio\s+forme\s+di\s+pagamento|coupon\s+riscattati|punti\s+ottenuti|acquisto\s+effettuato\s+in|transazione\s+autorizzata|importo\s+eur)\b/i.test(l));
  const lines=cut>=0?allLines.slice(0,cut):allLines;
  /* Negozio: solo catena nota o riga di intestazione senza importo prima
     della tabella articoli. Se l'intestazione e tagliata fuori pagina
     (restano P.IVA e DOCUMENTO COMMERCIALE) il negozio resta vuoto da
     compilare a mano: mai indovinarlo da una riga articolo o documento,
     altrimenti cambia a ogni lettura e crea un falso conflitto. */
  let merchant='';
  const chainLine=lines.find(l=>/\b(?:lidl|tosano)\b/i.test(l)&&!/sconto|promo|offerta/i.test(l));
  if(chainLine)merchant=/\blidl\b/i.test(chainLine)?'Lidl':'Tosano';
  else{
    const headerEnd=lines.findIndex(l=>/^(?:descrizione\b.*\b(?:iva|prezzo)\b|articolo\b.*\bprezzo\b)/i.test(l)||/-?\d{1,7}(?:[.,]\d{3})*[.,]\d{2}\s*(?:€|EUR)?$/i.test(l));
    const headerLines=(headerEnd>=0?lines.slice(0,headerEnd):lines.slice(0,6)).slice(0,8);
    merchant=headerLines.find(l=>{
      const n=normalized(l);
      return /[A-Za-zÀ-ÿ]{3}/.test(l)&&l.length<=70
        &&!/-?\d+[.,]\d{2}\b/.test(l)
        &&!/\b(?:api\.|https?:|www\.)/i.test(l)
        &&!/^(?:documento|scontrino|ricevuta|partita|p\.?\s*iva|codice fiscale|c\.f\.|tel|telefono|fax|descrizione|prezzo|quantita|importo|totale|subtotale|riepilogo|pagamento|punti|saldo|grazie|arrivederci|operatore|cassa|via|viale|piazza|corso|strada|www\.|http|iva\b)/i.test(n)
        &&!/\b(?:documento commerciale|p\.?\s*iva|partita iva|codice fiscale)\b/i.test(n)
        &&!/\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}/.test(l)
        &&(l.match(/\d/g)||[]).length<5;
    })||'';
  }
  let date='',total=0;const items=[];
  let pendingQty=null,pendingUnit=null,pendingName='';
  const clearPending=()=>{pendingQty=null;pendingUnit=null;pendingName=''};
  const categoryOf=(name,original)=>receiptItemCategory(name,rules,original||name);
  const pushItem=(name,qty,totalValue,unitPrice,discount=null)=>{
    const simpleName=simplifyReceiptName(String(name).trim());
    const item=normalizeDetailItem({id:uid(),name:simpleName,qty:qty||1,total:totalValue,unitPrice:unitPrice===undefined?null:unitPrice,discount,category:categoryOf(simpleName,name)});
    items.push(item);return item;
  };
  /* Sconto/reso: associato all'articolo nominato se la riga lo nomina,
     altrimenti all'articolo immediatamente precedente (sconto articolo).
     Sconto negozio/buono e reso con descrizione propria restano righe
     separate con prezzo unitario 0 e sconto da sottrarre, cosi il totale
     riga resta quantita x prezzo unitario - sconto/reso. */
  const genericDiscountWords=new Set('sconto sconti scontoarticolo articolo negozio promo promozione riduzione abbuono buono coupon reso rimborso restituzione di del della dei delle per lidl tosano fedelta carta totale'.split(' '));
  const attachDiscount=(amount,rawName)=>{
    amount=round(Math.abs(amount));if(!(amount>0))return;
    const n=normalized(rawName);
    /* "Sconto totale" che ripete la somma degli sconti gia associati e un
       riepilogo, non un secondo sconto da sottrarre. */
    if(/^sconto totale\b/.test(n)&&Math.abs(items.reduce((s,i)=>s+(i.discount||0),0)-amount)<=0.01&&items.some(i=>i.discount))return;
    const tokens=n.split(' ').filter(w=>w.length>=3&&!genericDiscountWords.has(w));
    let target=null;
    if(tokens.length)target=[...items].reverse().find(i=>tokens.some(w=>normalized(i.name).includes(w)));
    const isShop=/\b(?:negozio|lidl|tosano|fedelta|coupon|buono)\b/.test(n)&&!/articolo/.test(n);
    const isReturn=/^(?:reso|rimborso|restituzione)\b/.test(n);
    if(!target&&!isShop&&!(isReturn&&tokens.length))target=items[items.length-1]||null;
    if(target){target.discount=round((target.discount||0)+amount);target.total=round(target.total-amount);return}
    pushItem(rawName,1,-amount,0,amount);
  };
  const moneyRe='-?\\d{1,7}(?:[.,]\\d{3})*[.,]\\d{2}';
  const qtyUnitRe=new RegExp('^(\\d+(?:[.,]\\d+)?)\\s*(?:kg|g|l|ml|pz|pezzi)?\\s*[x×*]\\s*(?:€|EUR)?\\s*('+moneyRe+')\\s*(?:€|EUR)?(?:\\s*=\\s*(?:€|EUR)?\\s*('+moneyRe+')\\s*(?:€|EUR)?)?$','i');
  for(const line of lines){
    let d=line.match(/\b(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})\b/);
    if(d&&!date)date=isoDate(d[1]);
    const nLine=normalized(line);
    /* Punti, fedelta e simili non sono articoli ne sconti in euro. */
    if(/^(?:punti|saldo punti|punti ottenuti|punti accumulati|carta fedelta|fedelta)\b/.test(nLine)){continue}
    /* Riga "quantita x prezzo singolo" da sola: articolo nella riga
       precedente (nome senza prezzo) o in quella successiva. Il prezzo
       singolo non viene piu scartato. */
    let qm=line.match(qtyUnitRe);
    if(qm){
      const qty=money(qm[1]),unit=money(qm[2]),lineTotal=qm[3]!==undefined?money(qm[3]):round(qty*unit);
      if(pendingName){pushItem(pendingName,qty,lineTotal,unit);clearPending()}
      else{pendingQty=qty;pendingUnit=unit}
      continue;
    }
    /* Prezzo da solo: articolo nella riga precedente. */
    let only=line.match(new RegExp('^(?:€|EUR)?\\s*\\(?('+moneyRe+')\\)?\\s*(?:€|EUR|[A-D])?$','i'));
    if(only){
      if(pendingName){
        const value=money(only[1]),qty=pendingQty||1;
        pushItem(pendingName,qty,value,pendingUnit===null?null:pendingUnit);
        clearPending();
      }
      continue;
    }
    let match=line.match(new RegExp('(?:€|EUR)?\\s*\\(?('+moneyRe+')\\)?\\s*(?:€|EUR|[A-D]|\\d{1,2}%?)?\\s*$','i'));
    if(!match){
      /* Nome articolo senza prezzo: tenuto per la riga prezzo/quantita
         successiva, scartato se segue una normale riga articolo. */
      if(/[A-Za-zÀ-ÿ]{2}/.test(line)&&line.length<=90&&!/\b(?:lidl|tosano)\b/i.test(line)&&!/^(?:documento|scontrino|ricevuta|partita|p\.?iva|iva|tel|telefono|descrizione|prezzo|quantita|importo|totale|subtotale|riepilogo|pagamento|punti|saldo|grazie|arrivederci|operatore|cassa|via|viale|piazza|corso|www\.|http)/i.test(nLine)&&!/^\d{5,}/.test(line))pendingName=line.replace(/[:\-]+$/,'').trim();
      continue;
    }
    let value=money(match[1]);if(/\(\s*-?\d/.test(line.slice(match.index))&&value>0)value=-value;
    let name=line.slice(0,match.index).replace(/(?:€|EUR)\s*$/i,'').trim();
    /* Colonna IVA tra descrizione e prezzo: "LATTE 4 1,81" / tab / "4%".
       Si toglie solo l'aliquota 4/10/22 in coda al nome; quantita e pesi
       veri restano (GR 250, X6, LT.1) e "UOVA X 4" non viene mangiato. */
    name=name.replace(/^(.+?[A-Za-zÀ-ÿ].*?)\s+(?:iva\s*)?(?:4|10|22)%?$/i,(whole,base)=>{
      return /(?:^|\s)(?:x|×|gr|g|kg|lt|l|ml|pz|conf|n\.?)$/i.test(base.trim())?whole:base.trim();
    });
    const paymentLabel=normalized(name).replace(/[^a-z0-9]+/g,' ').trim();
    if(/^(?:pagat[oaie]|pagamento|pagamenti|pagto|pagam|pag\s*to|importo\s+pagat[oaie]|totale\s+pagat[oaie]|somma\s+pagat[oaie]|somma\s+incassata|transazione|operazione\s+pos|pos\b|carta(?:\s+(?:di\s+)?(?:credito|debito))?$|bancomat\b|contanti\b|resto\b|sub\s*totale\b|valore\s+sconti\b|totale\s+sconti\b|riepilogo\b|dettaglio\s+pagamenti\b|buono\s+pasto\b|ticket\b|punti\b|saldo\s+punti\b)/i.test(paymentLabel)){
      if(!total&&value>0&&/^(?:importo|totale|somma)\s+pagat[oaie]\b/.test(paymentLabel))total=value;
      clearPending();continue;
    }
    /* Prezzo attuale / totale articolo: conferma del netto dell'articolo
       precedente o prezzo dell'articolo nominato nella riga prima. Non e
       il totale dello scontrino. */
    if(/^(?:prezzo\s+attuale|totale\s+articolo|totale\s+riga|importo\s+articolo)\b/i.test(paymentLabel)){
      if(pendingName){pushItem(pendingName,pendingQty||1,value,pendingUnit);clearPending()}
      else if(items.length&&Math.abs(items[items.length-1].total-value)>0.01&&pendingQty===null){
        /* Netto diverso dall'ultima riga: potrebbe essere il prezzo
           attuale gia scontato; senza articolo nominato non si inventa
           una riga e non si tocca la quadratura. */
      }
      continue;
    }
    const summaryName=normalized(name).replace(/\s+\d{1,2}\s*%\s*$/,'').trim();
    if(/^(?:sub\s*totale|subtotale|valore\s+sconti|totale\s+sconti|sconti\s+totali|pagamento\s+elettronico|pagamento\s+(?:con\s+)?(?:carta|bancomat|pos)|importo\s+(?:pagato|eur|euro|totale)|totale\s+(?:documento|complessivo|pagato|euro|eur|imponibile|iva)|imponibile|di\s+cui\s+iva|iva\s+(?:totale|dovuta)|totale|da\s+pagare|resto|contanti|bancomat|carta\s+(?:di\s+)?(?:credito|debito))\b/.test(summaryName)){
      if(/^(?:importo\s+(?:pagato|eur|euro|totale)|totale|da\s+pagare)\b/.test(summaryName)&&value>0)total=value;
      clearPending();continue;
    }
    if(/^(?:totale(?:\s+(?:euro|eur|documento|da pagare|complessivo|pagato))?|importo(?:\s+(?:totale|pagato|in\s+euro|eur))?|da pagare|pagamento\s+(?:elettronico|effettuato|carta))\s*[:€]?$/i.test(name)){
      if(!total||/^(?:totale|importo\s+pagato|da pagare)/i.test(name))total=value;
      clearPending();continue;
    }
    if(/^(?:cad\b|prezzo\s+unitario\b|iva|imponib|contanti|bancomat|carta\s+(?:credito|debito)|resto|pagament|subtot|numero|p\.?iva|tel|totale|di cui|importo|pagato|euro|riepilogo|transazione|operazione\s+pos|punti)\b/i.test(name)||!/[A-Za-zÀ-ÿ]{2}/.test(name))continue;
    /* Sconto/reso in riga propria, con importo positivo o negativo. */
    if(/^(?:scont(?:o|i)?|promo(?:zione)?|riduzione|buono\s+sconto|coupon|abbuono|reso|rimborso|restituzione)\b/i.test(name)){
      attachDiscount(value,name);clearPending();continue;
    }
    /* Quantita x prezzo singolo dentro la riga articolo, nelle forme:
       "OLIO 2 x 5,00 10,00", "2 x 5,00 OLIO 10,00", "OLIO 2 x 5,00"
       (senza totale separato: totale = quantita x prezzo singolo),
       "2 x OLIO 10,00" (totale in fondo, prezzo singolo derivato). */
    let qty=pendingQty,unit=pendingUnit,totalValue=value;
    let inner=name.match(new RegExp('^(.*?)\\s+(\\d+(?:[.,]\\d+)?)\\s*(?:kg|g|l|ml|pz|pezzi)?\\s*[x×*]\\s*(?:€|EUR)?\\s*('+moneyRe+')\\s*(?:€|EUR)?$','i'));
    let leading=name.match(new RegExp('^(\\d+(?:[.,]\\d+)?)\\s*(?:kg|g|l|ml|pz|pezzi)?\\s*[x×*]\\s*(?:€|EUR)?\\s*('+moneyRe+')\\s*(?:€|EUR)?\\s+(.+)$','i'));
    let qtyOnly=name.match(/^(\d+(?:[.,]\d+)?)\s*[x×*]\s*(.+)$/i);
    let trailingQty=name.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)\s*[x×*]\s*$/i);
    if(inner&&inner[1].trim()){name=inner[1].trim();qty=money(inner[2]);unit=money(inner[3])}
    else if(leading){qty=money(leading[1]);unit=money(leading[2]);name=leading[3].trim()}
    else if(trailingQty&&/[A-Za-zÀ-ÿ]{2}/.test(trailingQty[1])){
      /* "OLIO 2 x 5,00": l'importo in fondo e il prezzo singolo. */
      name=trailingQty[1].trim();qty=money(trailingQty[2]);unit=value;totalValue=round(qty*unit);
    }
    else if(qtyOnly){qty=money(qtyOnly[1]);name=qtyOnly[2].trim()}
    name=name.replace(/\s+\d+[.,]\d{2}\s*[x×*]?\s*$/,'').trim();
    if(!name&&pendingName)name=pendingName;
    if(!/[A-Za-zÀ-ÿ]{2}/.test(name)){clearPending();continue}
    pushItem(name,qty||1,totalValue,unit===null||unit===undefined?null:unit);
    clearPending();
  }
  /* Plausibilita importi: una riga articolo non puo superare il totale
     documento ne esserne una quota anomala su uno scontrino con molte
     righe. Caso tipico: colonna IVA fusa col prezzo senza spazio
     ("10" + "2,45" letto "102,45" e attribuito all'articolo vicino).
     Se separare l'aliquota IVA dal prezzo fa quadrare il conto al
     centesimo, si corregge; altrimenti la riga anomala esce dalla
     somma e resta un dubbio singolo da scegliere (suspects), mai
     sommata in silenzio. */
  const suspects=[];
  if(total>0&&items.length>=3){
    const sumCents=items.reduce((sum,i)=>sum+Math.round(i.total*100),0),totalCents=Math.round(total*100);
    for(let idx=items.length-1;idx>=0;idx--){
      const item=items[idx],valueCents=Math.round(item.total*100);
      const anomalous=valueCents>totalCents||(items.length>=8&&valueCents>totalCents*0.4);
      if(!anomalous)continue;
      const digits=String(Math.floor(Math.abs(item.total)));
      let repaired=null;
      for(const vat of ['10','22','4']){
        if(!digits.startsWith(vat)||digits.length<=vat.length)continue;
        const rest=digits.slice(vat.length).replace(/^0+(?=\d)/,'');
        const candidate=Math.round((Number(rest)+ (Math.abs(item.total)%1))*100);
        if(candidate>0&&candidate<=totalCents*0.4&&Math.abs(sumCents-valueCents+candidate-totalCents)<=1){repaired=candidate/100;break}
      }
      if(repaired!==null){
        item.total=repaired;
        if(item.unitPrice===null||item.unitPrice===undefined||Math.round(item.unitPrice*100)===valueCents)item.unitPrice=round(repaired/(item.qty||1));
        continue;
      }
      suspects.unshift(items.splice(idx,1)[0]);
    }
  }
  return{merchant,date,total,items,suspects,check:receiptCheck(items,total||undefined)};
}
function receiptDocumentNumber(text){let m=String(text||'').match(/(?:documento|scontrino|ricevuta|fattura|doc\.?)\s*(?:n\.?|nr\.?|numero|#)?\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9\/-]{2,})/i);return m?m[1].toUpperCase():''}

/* Unione testi di sezioni OCR sovrapposte dello stesso scontrino lungo:
   la coda della sezione precedente e la testa della successiva si
   sovrappongono; le righe duplicate dell'overlap vengono tolte una
   sola volta (confronto normalizzato, tollerata 1 riga diversa).
   Senza overlap riconoscibile i testi si concatenano. */
function mergeOcrSectionTexts(texts){
  const normLine=l=>normalized(l).replace(/\s+/g,' ').trim();
  let lines=[];
  for(const text of texts||[]){
    const part=String(text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    if(!part.length)continue;
    if(!lines.length){lines=part;continue}
    let best=0;
    const maxK=Math.min(18,lines.length,part.length);
    for(let k=maxK;k>=2;k--){
      const tail=lines.slice(-k).map(normLine),head=part.slice(0,k).map(normLine);
      let same=0;for(let i=0;i<k;i++)if(tail[i]===head[i])same++;
      if(same>=k-1&&same>=Math.ceil(k*0.7)){best=k;break}
    }
    lines=lines.concat(part.slice(best));
  }
  return lines.join('\n');
}
/* Doppia lettura OCR: confronta due (o tre) letture indipendenti dello
   stesso documento riusando il parser su ognuna.
   - Negozio vuoto in una lettura e presente nell'altra non e un conflitto
     (intestazione tagliata/illeggibile in una passata): si tiene quello
     letto. Vuoto in tutte: nessun conflitto, campo da compilare a mano.
   - Righe allineate per sequenza di importi (quantita, unitario, sconto,
     totale), non come chiave unica dell'intero scontrino: una lettera
     diversa in un nome su 75 righe non blocca tutto.
   - Importi concordi (o maggioranza con 3 letture) e nomi diversi solo
     per poche lettere: nome scelto per maggioranza per-riga; con 2
     letture criterio deterministico: prima il nome ripetuto in altre
     righe dello stesso scontrino (articoli ripetuti = maggioranza
     interna), poi il nome piu plausibile (parole italiane note, meno
     caratteri strani), a parita la prima lettura. Nomi del tutto
     diversi e irrisolvibili restano conflitto sulla singola riga.
   - Solo righe con importi discordi, assenti in una lettura o nomi
     irrisolvibili sono conflitti, elencati riga per riga.
   - Quadratura sul consenso migliore: se una lettura quadra 0,00 e il
     totale concorda, la quadratura e ok anche se un'altra lettura ha una
     riga errata, purche le righe di consenso quadrino. Il conflitto sulla
     riga resta comunque da scegliere: niente salvato in silenzio. */
function compareReceiptReadings(texts,rules={}){
  const readings=(texts||[]).filter(t=>String(t||'').trim()).map(t=>{let r=parseReceipt(t,rules);return{...r,documentNumber:receiptDocumentNumber(t)}});
  if(readings.length<2)return{status:'doubt',verified:false,readings,conflicts:[{field:'readings',label:'Letture disponibili',values:[String(readings.length)]}],quadrature:null,chosen:readings[0]||null};
  const n=readings.length,cents=v=>Math.round((Number(v)||0)*100);
  const moneyLabel=v=>(Number(v)||0).toFixed(2).replace('.',',');
  const conflicts=[],chosen={...readings[0]};
  const majorityOf=values=>{
    const groups=new Map();
    values.forEach((v,idx)=>{if(!groups.has(v))groups.set(v,[]);groups.get(v).push(idx)});
    return [...groups.entries()].find(([,g])=>g.length>n/2)||null;
  };
  /* Campi scalari: data, totale, numero documento. */
  const scalarFields=[
    {field:'date',label:'Data',key:r=>r.date||'',show:r=>r.date||'(non letta)'},
    {field:'total',label:'Totale',key:r=>String(cents(r.total)),show:r=>r.total?moneyLabel(r.total)+' €':'(non letto)'},
    {field:'documentNumber',label:'Numero documento',key:r=>r.documentNumber||'',show:r=>r.documentNumber||'(non letto)'}
  ];
  for(const f of scalarFields){
    const majority=majorityOf(readings.map(f.key));
    if(majority){chosen[f.field]=readings[majority[1][0]][f.field];continue}
    conflicts.push({field:f.field,label:f.label,values:readings.map(r=>f.show(r)),raw:readings.map(r=>r[f.field])});
    const firstPresent=readings.find(r=>f.key(r)&&f.key(r)!=='0');
    if(firstPresent)chosen[f.field]=firstPresent[f.field];
  }
  /* Negozio: vuoto non e un valore in conflitto. */
  {
    const present=readings.map((r,idx)=>({idx,key:normalized(r.merchant||''),value:r.merchant||''})).filter(x=>x.key);
    const distinct=[...new Set(present.map(x=>x.key))];
    if(!present.length)chosen.merchant='';
    else if(distinct.length===1)chosen.merchant=present[0].value;
    else{
      const majority=majorityOf(readings.map(r=>normalized(r.merchant||'')));
      if(majority&&majority[0])chosen.merchant=readings[majority[1][0]].merchant;
      else{
        conflicts.push({field:'merchant',label:'Negozio',values:readings.map(r=>r.merchant||'(non letto)'),raw:readings.map(r=>r.merchant||'')});
        chosen.merchant=present[0].value;
      }
    }
  }
  /* Allineamento righe per sequenza importi (programmazione dinamica):
     colonne = stessa riga nelle varie letture; righe assenti o in piu
     diventano colonne con un solo ingresso. */
  const amountKey=i=>[Number(i.qty)||1,Math.round((Number(i.unitPrice)||0)*100),i.discount===null||i.discount===undefined?'':cents(i.discount),cents(i.total)].join('|');
  const nameSimilarity=(a,b)=>{
    const x=normalized(a),y=normalized(b);
    if(!x||!y)return 0;
    if(x===y)return 1;
    return Math.max(0,1-editDistance(x,y)/Math.max(x.length,y.length));
  };
  const matchScore=(column,item)=>{
    let best=-Infinity;
    for(const other of column.entries.values()){
      let score=0;
      if(amountKey(other)===amountKey(item))score+=12;
      else{
        if(cents(other.total)===cents(item.total))score+=5;
        if((Number(other.qty)||1)===(Number(item.qty)||1))score+=2;
        if(Math.round((Number(other.unitPrice)||0)*100)===Math.round((Number(item.unitPrice)||0)*100))score+=2;
        if((other.discount||0)===(item.discount||0))score+=1;
      }
      const sim=nameSimilarity(other.name,item.name);
      if(cents(other.total)!==cents(item.total)&&sim<0.4)return -9;
      score+=sim*8;
      best=Math.max(best,score);
    }
    return best;
  };
  let columns=readings[0].items.map(item=>({entries:new Map([[0,item]])}));
  for(let r=1;r<n;r++){
    const items=readings[r].items,gap=-4;
    const dp=Array.from({length:columns.length+1},()=>new Array(items.length+1).fill(0));
    for(let i=1;i<=columns.length;i++)dp[i][0]=dp[i-1][0]+gap;
    for(let j=1;j<=items.length;j++)dp[0][j]=dp[0][j-1]+gap;
    for(let i=1;i<=columns.length;i++)for(let j=1;j<=items.length;j++){
      dp[i][j]=Math.max(dp[i-1][j-1]+matchScore(columns[i-1],items[j-1]),dp[i-1][j]+gap,dp[i][j-1]+gap);
    }
    const aligned=[];let i=columns.length,j=items.length;
    while(i>0||j>0){
      if(i>0&&j>0&&dp[i][j]===dp[i-1][j-1]+matchScore(columns[i-1],items[j-1])){
        const column=columns[i-1];column.entries.set(r,items[j-1]);aligned.unshift(column);i--;j--;
      }else if(j>0&&(i===0||dp[i][j]===dp[i][j-1]+gap)){
        aligned.unshift({entries:new Map([[r,items[j-1]]])});j--;
      }else{aligned.unshift(columns[i-1]);i--}
    }
    columns=aligned;
  }
  /* Plausibilita nome: parole note, vocali, caratteri strani. */
  const nameScore=name=>{
    let score=0;
    for(const token of normalized(name).split(' ').filter(Boolean)){
      if(receiptWordDictionary.has(token))score+=3;
      else if(token.length>=4){for(const w of receiptWordDictionary)if(Math.abs(w.length-token.length)<=1&&editDistance(token,w)===1){score+=1;break}}
      if(token.length>=3&&!/[aeiou]/.test(token))score-=2;
      score-=(token.match(/[^a-z0-9]/g)||[]).length*2;
    }
    score-=(String(name).match(/[^\p{L}\p{N}\s.,'’\/-]/gu)||[]).length*2;
    return score;
  };
  const nameCounts=new Map();
  readings.forEach(r=>r.items.forEach(i=>{const k=normalized(i.name);nameCounts.set(k,(nameCounts.get(k)||0)+1)}));
  const itemLabel=i=>i?i.name+' '+(Number(i.qty)||1)+' x '+moneyLabel(i.unitPrice)+(i.discount?' - sconto/reso '+moneyLabel(i.discount):'')+' = '+moneyLabel(i.total):'(riga assente)';
  const totalCents=cents(chosen.total);
  const readingQuadrates=readings.map(r=>totalCents>0&&r.items.length>0&&Math.abs(cents(r.total)-r.items.reduce((s,i)=>s+cents(i.total),0))<=1&&cents(r.total)===totalCents);
  const bestReading=readingQuadrates.findIndex(Boolean);
  /* Consenso ancorato a UNA lettura base: quella che quadra col totale
     concordato, altrimenti la piu vicina al totale. Mai l'unione delle
     colonne di tutte le letture: righe presenti in una sola lettura o
     allineate male sommavano due volte (223,37 invece di 134,72) o
     fondevano righe ripetute perdendone altre (124,08). Le altre
     letture servono a verificare importi e nomi riga per riga. */
  const readingSums=readings.map(r=>r.items.reduce((sum,i)=>sum+cents(i.total),0));
  let baseIdx=0,bestBaseScore=-Infinity;
  readings.forEach((r,idx)=>{
    let score=0;
    if(readingQuadrates[idx])score+=1000000;
    if(totalCents>0)score-=Math.abs(readingSums[idx]-totalCents);
    score+=Math.min(r.items.length,200)-(r.suspects?r.suspects.length*50000:0);
    if(score>bestBaseScore){bestBaseScore=score;baseIdx=idx}
  });
  const baseQuadrates=!!readingQuadrates[baseIdx];
  const consensusItems=[];
  const baseColumns=new Map();
  columns.forEach(column=>{if(column.entries.has(baseIdx))baseColumns.set(column.entries.get(baseIdx),column)});
  readings[baseIdx].items.forEach((baseItem,rowIndex)=>{
    const column=baseColumns.get(baseItem);
    const present=column?[...column.entries.entries()].sort((a,b)=>a[0]-b[0]):[[baseIdx,baseItem]];
    const amountGroups=new Map();
    present.forEach(([idx,item])=>{const k=amountKey(item);if(!amountGroups.has(k))amountGroups.set(k,[]);amountGroups.get(k).push(idx)});
    const amountMajority=[...amountGroups.values()].find(g=>g.length>n/2);
    const amountsAgree=amountGroups.size===1;
    const nameGroups=new Map();
    present.forEach(([idx,item])=>{const k=normalized(item.name);if(!nameGroups.has(k))nameGroups.set(k,[]);nameGroups.get(k).push(idx)});
    const nameMajority=[...nameGroups.values()].find(g=>g.length>n/2);
    let chosenName=baseItem.name,chosenCategory=baseItem.category,rowConflict=null;
    if(nameMajority){const e=column.entries.get(nameMajority[0]);chosenName=e.name;chosenCategory=e.category}
    else if(present.length>1){
      const candidates=present.map(([idx,item])=>({idx,item,repeat:(nameCounts.get(normalized(item.name))||0)-present.filter(([,o])=>normalized(o.name)===normalized(item.name)).length,score:nameScore(item.name)}));
      const close=candidates.every((c,k)=>k===0||nameSimilarity(candidates[0].item.name,c.item.name)>=0.7||editDistance(normalized(candidates[0].item.name),normalized(c.item.name))<=2);
      const repeated=candidates.filter(c=>c.repeat>0).sort((a,b)=>b.repeat-a.repeat||b.score-a.score||a.idx-b.idx);
      if(repeated.length&&repeated[0].repeat>(candidates.find(c=>c!==repeated[0])?.repeat||0)){chosenName=repeated[0].item.name;chosenCategory=repeated[0].item.category}
      else if(close){const ranked=[...candidates].sort((a,b)=>b.score-a.score||a.idx-b.idx);chosenName=ranked[0].item.name;chosenCategory=ranked[0].item.category}
      else if(amountsAgree||amountMajority)rowConflict='nome articolo diverso tra le letture';
    }
    consensusItems.push({...baseItem,name:chosenName,category:chosenCategory});
    if(!amountsAgree&&!amountMajority)rowConflict='importi riga diversi tra le letture';
    else if(amountMajority&&!amountMajority.includes(baseIdx))rowConflict='importi riga diversi tra le letture';
    if(rowConflict){
      conflicts.push({
        field:'item-'+rowIndex,
        label:'Riga '+(rowIndex+1)+' ('+rowConflict+')',
        rowIndex,
        values:readings.map((r,idx)=>itemLabel(column?column.entries.get(idx)||null:null)),
        raw:readings.map((r,idx)=>column?column.entries.get(idx)||null:null)
      });
    }
  });
  /* Righe viste solo in altre letture: se la base quadra sono duplicati
     o spurie e si scartano in silenzio; se la base non quadra restano
     un dubbio singolo per riga, da aggiungere o scartare a scelta. */
  if(!baseQuadrates){
    let extra=0;
    columns.forEach(column=>{
      if(column.entries.has(baseIdx))return;
      const present=[...column.entries.entries()];
      if(n>=3&&present.length<n/2)return;
      conflicts.push({
        field:'item-extra-'+extra,
        label:'Riga vista in una sola lettura: aggiungerla?',
        rowIndex:100000+extra,
        values:readings.map((r,idx)=>itemLabel(column.entries.get(idx)||null)),
        raw:readings.map((r,idx)=>column.entries.get(idx)||null)
      });
      extra++;
    });
  }
  /* Righe anomale escluse dalla somma (es. IVA fusa col prezzo):
     dubbio singolo esplicito, scelta tra tenerla o lasciarla fuori. */
  (readings[baseIdx].suspects||[]).forEach((suspect,k)=>{
    conflicts.push({
      field:'item-outlier-'+k,
      label:'Riga anomala esclusa dalla somma: tenerla?',
      rowIndex:consensusItems.length,
      values:[itemLabel(suspect)+' €','(riga assente: esclusa)'],
      raw:[suspect,null]
    });
  });
  chosen.items=consensusItems;
  chosen.check=receiptCheck(consensusItems,chosen.total||undefined);
  const itemsTotalCents=consensusItems.reduce((sum,i)=>sum+cents(i.total),0);
  const quadrature={itemsTotal:itemsTotalCents/100,total:totalCents/100,difference:(totalCents-itemsTotalCents)/100,ok:totalCents>0&&consensusItems.length>0&&Math.abs(totalCents-itemsTotalCents)<=1};
  /* Quadratura come conflitto a se solo se nessun conflitto di riga o
     totale la spiega gia: altrimenti sarebbe un doppione da scegliere. */
  if(!quadrature.ok&&!conflicts.some(c=>c.field==='total'||c.field.startsWith('item-'))){
    conflicts.push({field:'quadrature',label:'Quadratura righe = totale',values:['Totale letto '+moneyLabel(totalCents/100)+' €','Somma righe '+moneyLabel(itemsTotalCents/100)+' €'],raw:[chosen.total,itemsTotalCents/100]});
  }
  const verified=conflicts.length===0&&quadrature.ok;
  return{status:verified?'verified':'doubt',verified,readings,conflicts,quadrature,chosen};
}
function parseStatement(text,year,rules={}){const broker=parseBrokerStatement(text,year);if(broker.rows.length)return broker.rows;let lines=text.replace(/[−–]/g,'-').split(/\r?\n/).map(l=>l.replace(/^ +| +$/g,'')).filter(l=>l.trim()),out=[],last=null,header=null,ledgerClosed=false;let period=text.match(/\b(?:20\d{2})\b/);year=period?Number(period[0]):year;const dateRE=/^(\d{4}-\d{2}-\d{2}|\d{1,2}[/.\-]\d{1,2}(?:[/.\-]\d{2,4})?)\s+/;for(const line of lines){if(!dateRE.test(line)&&/\bsaldo finale(?: in euro)?\b/i.test(line)){last=null;header=null;ledgerClosed=true;continue}let cols=line.split('\t'),labels=cols.map(normalized);if(labels.some(x=>/^data/.test(x))&&labels.some(x=>/^(dare|uscite|addebiti|avere|entrate|accrediti|importo|saldo)/.test(x))&&!dateRE.test(line)){header=labels;ledgerClosed=false;last=null;continue}if(ledgerClosed)continue;let d=line.match(dateRE);if(d){let date=isoDate(d[1],year),body=line.slice(d[0].length).replace(dateRE,''),amounts=[...body.matchAll(/([+\-]?\d{1,7}(?:[.,]\d{3})*[.,]\d{2})(?:\s*(EUR|€|CR|DR|D|A))?(?!\d)/gi)];if(!amounts.length||!date){last=null;continue}let first=amounts[0],description=body.slice(0,first.index).trim();if(/^(saldo|totale|riporto|giacenza)\b/i.test(description)){last=null;continue}let a=first,amount=money(a[1]),signed=/^[+\-]/.test(a[1])||/^(DR|CR|D|A)$/i.test(a[2]||''),ambiguous=!signed||amounts.length>1;if(/^(DR|D)$/i.test(a[2]||''))amount=-Math.abs(amount);if(header&&cols.length===header.length){let di=header.findIndex(h=>/causale|descrizione|operazione/.test(h)&&!/^data/.test(h));if(di>=0)description=cols[di].trim();let candidates=[];cols.forEach((c,i)=>{if(!/^(dare|uscite|addebiti|avere|entrate|accrediti|importo)/.test(header[i]))return;let v=c.match(/^[+\-]?\d[\d.,]*[.,]\d{2}(?:\s*(?:€|EUR|D|A|DR|CR))?$/i);if(v){let val=money(c.replace(/\s*(?:D|A|DR|CR)$/i,''));if(/^(dare|uscite|addebiti)/.test(header[i]))val=-Math.abs(val);else if(/^(avere|entrate|accrediti)/.test(header[i]))val=Math.abs(val);candidates.push({val,clear:!/^importo/.test(header[i])||/^[+-]/.test(c)})}});if(candidates.length===1){amount=candidates[0].val;ambiguous=!candidates[0].clear}}
let transfer=/giroconto|ricarica satispay|addebito.*(?:amex|american express|advanzia|carta you|satispay|paypal)/i.test(description);last={id:uid(),date,description,amount,category:categoryFor(description,rules),type:/compravendita titoli/i.test(description)?'Investimento':transfer?'Giroconto':amount<0?'Spesa':'Entrata',ambiguous};out.push(last)}else if(last&&!/saldo|pagina|totale|data operaz|valuta|dare|avere|intestatario|iban|bic/i.test(line)&&line.length<200&&!/^\d{6}/.test(line)&&!/^estratto conto|^segue a pagina|^finecobank|^pec:|^codice fiscale|^interamente sottoscritto/i.test(line)){last.description+=' '+line;last.category=categoryFor(last.description,rules)}}return out}
function statementBalances(text){const get=label=>{let r=new RegExp('([+\\-]?\\d[\\d.,]*[.,]\\d{2})\\s+Saldo '+label+' in euro','i'),m=text.match(r);return m?money(m[1]):null};return {opening:get('iniziale'),closing:get('finale')}}
function resetAccounts(s,names){let next=structuredClone(s),set=new Set(names),links=relatedLinks(s);next.accounts.forEach(a=>{if(set.has(a.name))a.hiddenLinkIds=[...new Set([...(a.hiddenLinkIds||[]),...links.filter(l=>l.targetAccount===a.name).map(l=>l.sourceId)])]});next.accounts.forEach(a=>{if(set.has(a.name))a.opening=0});next.movements=next.movements.filter(m=>!set.has(m.account));let remaining=new Set(next.movements.map(m=>m.transferId).filter(Boolean));next.movements.forEach(m=>{if(m.transferId&&remaining.has(m.transferId)&&!next.movements.some(o=>o.id!==m.id&&o.transferId===m.transferId))delete m.transferId});next.positions=next.positions.filter(p=>!set.has(p.account));return next}
function documentScore(text,kind,confidence=0){let letters=(text.match(/[A-Za-zÀ-ÿ]/g)||[]).length,moneyCount=(text.match(/\d+[.,]\d{2}\b/g)||[]).length,noise=(text.match(/[�□|]{2,}/g)||[]).length;let score=Math.min(letters/30,15)+Math.min(moneyCount,30)*2+Math.max(0,confidence)/4-noise*4;if(kind==='Estratto conto'){let rows=parseStatement(text,new Date().getFullYear());score+=rows.length*5-rows.filter(r=>!r.description).length*10}else{let r=parseReceipt(text);score+=Math.min(r.items.length,30)*3;if(r.total>0){score+=8;if(r.items.length&&receiptCheck(r.items,r.total).ok)score+=20}}return score}
function ocrLayout(tsv){if(!tsv)return '';let words=tsv.split(/\r?\n/).slice(1).map(row=>{let c=row.split('\t');return{level:+c[0],x:+c[6],y:+c[7],w:+c[8],h:+c[9],text:c.slice(11).join('\t').trim()}}).filter(w=>w.level===5&&w.text&&w.h>0);let rows=[];for(const w of words.sort((a,b)=>a.y-b.y||a.x-b.x)){let cy=w.y+w.h/2,row=rows.find(r=>Math.abs(r.cy-cy)<Math.max(r.h,w.h)*.45);if(!row){row={cy,h:w.h,words:[]};rows.push(row)}row.words.push(w)}return rows.sort((a,b)=>a.cy-b.cy).map(row=>{let prev=null;return row.words.sort((a,b)=>a.x-b.x).map(w=>{let sep=prev?(w.x-prev.x-prev.w>Math.max(24,row.h*1.5)?'\t':' '):'';prev=w;return sep+w.text}).join('')}).join('\n')}
function mergeCopy(current,incoming){validate(incoming);let next=structuredClone(current);for(const a of incoming.accounts){let found=next.accounts.find(x=>x.name===a.name);if(!found){next.accounts.push(structuredClone(a));continue}if(found.opening!==a.opening){if(next.movements.some(m=>m.account===a.name))throw Error('Saldo iniziale diverso per il conto '+a.name+': verifica prima di unire le copie');found.opening=a.opening}}next.movements.push(...dedupe(incoming.movements,next.movements).map(m=>structuredClone(m)));for(const key of ['documents','positions']){let seen=new Map(next[key].map(x=>[x.id,x]));for(const record of incoming[key]){if(seen.has(record.id))continue;next[key].push(structuredClone(record));seen.set(record.id,record)}}next.rules={...incoming.rules,...next.rules};next.customCategories=[...new Set([...(next.customCategories||[]),...(incoming.customCategories||[])])];next.categoryBudgets={...(incoming.categoryBudgets||{}),...(next.categoryBudgets||{})};validate(next);return next}
function clearTrialData(s){let next=resetAccounts(s,s.accounts.map(a=>a.name));next.documents=[];next.rules={};next.demoMode=false;return next}
const quoteFields=['price','asOf','priceSource','quoteProvider','quoteUpdatedAt','executionPriceFor'];
function executionReference(position,m,repair=false){const previous=Object.fromEntries(quoteFields.filter(k=>position[k]!==undefined).map(k=>[k,position[k]]));position.price=Number(m.securityUnitPrice);position.asOf=m.date;position.priceSource='execution';position.executionPriceFor=m.id;for(const k of ['quoteProvider','quoteUpdatedAt','lastQuoteError'])delete position[k];if(repair)position.valuationRepair={reason:'reopened-position-inherited-quote',tradeId:m.id,previous};return position}
function repairReopenedValuations(s){for(const p of s.positions||[]){if(!(p.qty>0))continue;const candidates=(s.movements||[]).filter(m=>m.positionApplied&&m.tradeSide==='buy'&&m.positionAccount===p.account&&normalized(m.positionSymbol||m.positionBefore?.symbol)===normalized(p.symbol)&&m.positionBefore&&Number(m.positionBefore.qty)===0&&Number.isFinite(Number(m.securityUnitPrice))&&Number(m.securityUnitPrice)>=0).sort((a,b)=>String(a.positionAppliedAt||a.date).localeCompare(String(b.positionAppliedAt||b.date)));const latest=candidates.at(-1);if(!latest||p.executionPriceFor===latest.id)continue;const before=latest.positionBefore;if(quoteFields.every(k=>p[k]===before[k])&&Number(p.price)!==Number(latest.securityUnitPrice))executionReference(p,latest,true)}return s}
function migrate(old){let s=old&&typeof old==='object'?structuredClone(old):{};s.version=3;s.budget=Number.isFinite(s.budget)&&s.budget>0?s.budget:2500;s.movements=Array.isArray(s.movements)?s.movements:[];s.accounts=Array.isArray(s.accounts)?s.accounts:[['Fineco CC',0,'Fineco','Conto corrente'],['Fineco Titoli',0,'Fineco','Titoli'],['Trade Republic',0,'Trade Republic','Titoli'],['Amex Blu',0,'American Express','Carta'],['Advanzia',0,'Advanzia','Carta'],['Satispay',0,'Satispay','Wallet'],['PayPal',0,'PayPal','Wallet']].map(([name,opening,bank,kind])=>({id:uid(),name,opening,bank,kind}));let accountIds=new Set;s.accounts.forEach(a=>{if(typeof a.id!=='string'||!a.id||accountIds.has(a.id))a.id=uid();accountIds.add(a.id);if(typeof a.bank!=='string')a.bank=''});s.documents=Array.isArray(s.documents)?s.documents:[];s.positions=Array.isArray(s.positions)?s.positions:[];s.rules=s.rules&&typeof s.rules==='object'?s.rules:{};s.customCategories=Array.isArray(s.customCategories)?[...new Set(s.customCategories.map(cleanCategoryName).filter(c=>c&&!categories.includes(c)))]:[];s.categoryBudgets=Object.fromEntries(Object.entries(s.categoryBudgets&&typeof s.categoryBudgets==='object'?s.categoryBudgets:{}).map(([k,v])=>[cleanCategoryName(k),Number(v)]).filter(([k,v])=>k&&Number.isFinite(v)&&v>0));s.movements.forEach(m=>{if(m.category==='Supermercati')m.category='Alimentari';if(m.category==='Casa e utenze')m.category='Bollette';if(m.category==='Auto e carburante')m.category='Carburante';if(m.category==='Ristoranti')m.category='Ristorazione';m.items=m.items||[];m.merchant=m.merchant||'';m.security=m.security||''});return repairReopenedValuations(s)}
function validate(s){if(!s||!Array.isArray(s.accounts)||!Array.isArray(s.movements)||!Array.isArray(s.documents)||!Array.isArray(s.positions)||!Number.isFinite(s.budget)||s.budget<=0)throw Error('Struttura della copia non valida');if(s.customCategories!==undefined&&(!Array.isArray(s.customCategories)||s.customCategories.some(c=>typeof c!=='string'||!c.trim())))throw Error('Categorie personalizzate non valide');if(s.categoryBudgets!==undefined&&(!s.categoryBudgets||typeof s.categoryBudgets!=='object'||Object.values(s.categoryBudgets).some(v=>!Number.isFinite(v)||v<=0)))throw Error('Budget per categoria non validi');let names=new Set,ids=new Set;for(const a of s.accounts){if(typeof a.name!=='string'||!a.name.trim()||names.has(a.name)||typeof a.bank!=='string'||!Number.isFinite(a.opening)||!['Conto corrente','Carta','Wallet','Titoli','Cripto','Altro','Passività'].includes(a.kind))throw Error('Conti non validi');names.add(a.name)}for(const m of s.movements){if(typeof m.id!=='string'||ids.has(m.id)||!validDate(m.date)||!names.has(m.account)||typeof m.description!=='string'||!Number.isFinite(m.amount)||!['Spesa','Entrata','Giroconto','Investimento'].includes(m.type)||typeof m.category!=='string'||(m.type==='Spesa'&&m.amount>0)||(m.type==='Entrata'&&m.amount<0)||m.settlementDate!==undefined&&m.settlementDate!==''&&!validDate(m.settlementDate))throw Error('Movimenti non validi');ids.add(m.id);if(m.items?.length&&Accounting.exactSum(m.items.map(i=>i.total).concat(m.amount))!==0)throw Error('Articoli non coerenti con il movimento');for(const i of m.items||[])if(typeof i.name!=='string'||typeof i.category!=='string'||!Number.isFinite(i.total)||!Number.isFinite(i.qty)||i.qty<=0||(i.unitPrice!==undefined&&i.unitPrice!==null&&!Number.isFinite(i.unitPrice))||(i.discount!==undefined&&i.discount!==null&&(!Number.isFinite(i.discount)||i.discount<0)))throw Error('Articoli non validi')}for(const p of s.positions)if(!names.has(p.account)||!p.symbol||![p.qty,p.cost,p.price].every(Number.isFinite)||p.qty<0||p.cost<0||p.price<0)throw Error('Posizioni non valide');for(const d of s.documents)if(!d.id||typeof d.name!=='string'||typeof d.text!=='string')throw Error('Documento non valido');Accounting.validate(s);return true}
// One stored transaction, also visible in its related account. No duplicate cash entry.
function relatedLinks(s){
  const accounts=s.accounts,byName=new Map(accounts.map(a=>[a.name,a])),byAccount=new Map();
  for(const m of s.movements){if(!byAccount.has(m.account))byAccount.set(m.account,[]);byAccount.get(m.account).push(m)}
  const links=[],used=new Set(),brands=[
    {re:/\bamerican express\b|\bamex\b/,kind:'settlement'},
    {re:/\badvanzia\b|\bcarta you(?=\b|\d)/,kind:'settlement'},
    {re:/\bsatispay\b/,kind:'settlement'},
    {re:/\bpaypal\b/,kind:'settlement'},
    {re:/\btelepass\b/,kind:'service'},
    {re:/\btrade republic\b/,kind:'settlement'}
  ];
  for(const m of s.movements){
    const source=byName.get(m.account);if(!source||m.relatedAccountId==='none'||m.transferAllocated)continue;
    let target=null,kind='settlement',text=normalized(m.description);
    if(m.relatedAccountId&&m.relatedAccountId!=='auto'){
      target=accounts.find(a=>a.id===m.relatedAccountId&&a.name!==source.name);
      if(!target)continue;
      if(target.paymentProvider&&movementType(m)!=='Giroconto')kind='service';
      if(['Titoli','Cripto'].includes(target.kind)&&movementType(m)==='Investimento')kind='investment';
    }else if(source.kind==='Conto corrente'){
      if(movementType(m)==='Investimento'||/compravendita titoli|cedol[ae]|dividend[oi]|commission[ei].*titoli|custodia titoli/.test(text)){
        let matches=accounts.filter(a=>a.kind==='Titoli'&&normalized(a.bank)===normalized(source.bank));
        if(matches.length===1){target=matches[0];kind='investment'}
      }else if(movementType(m)==='Giroconto'||/addebito|sdd|ricarica|regolamento|pagamento|rimborso|bonifico|accredito/.test(text)){
        const brand=brands.find(b=>b.re.test(text));
        if(brand){let matches=accounts.filter(a=>a.name!==source.name&&(!a.paymentSourceId||a.paymentSourceId===source.id)&&brand.re.test(normalized(a.name+' '+a.bank)));if(matches.length===1){target=matches[0];kind=brand.kind==='service'&&m.type==='Giroconto'?'settlement':brand.kind}}
      }
    }
    if(!target||target.hiddenLinkIds?.includes(m.id))continue;
    const amount=round(kind!=='settlement'?m.amount:-m.amount),expectedType=kind!=='settlement'?movementType(m):'Giroconto';
    const matches=(byAccount.get(target.name)||[]).filter(row=>{
      if(used.has(row.id)||movementType(row)!==expectedType||round(row.amount)!==amount)return false;
      if(m.transferId&&row.transferId===m.transferId)return true;
      let days=Math.abs(Date.parse(row.date)-Date.parse(m.date))/86400000;
      if(days>3)return false;
      let rt=normalized(row.description);
      if(kind==='service')return row.date===m.date&&rt===text;
      if(kind==='investment')return row.date===m.date&&(rt===text||!!(m.security&&row.security&&normalized(m.security)===normalized(row.security)));
      return rt.includes(normalized(source.bank))||rt.includes(normalized(source.name))||/pagamento ricevuto|pagamento carta|regolamento carta|rimborso carta|saldo carta|ricarica/.test(rt)||(source.kind==='Conto corrente'&&target.kind==='Carta'&&rt==='addebito in c c salvo buon fine');
    });
    const ambiguous=matches.length>1;let match=matches.length===1?matches[0]:null;if(match)used.add(match.id);
    links.push({sourceId:m.id,sourceAccount:m.account,targetId:target.id,targetAccount:target.name,kind,amount,matchedId:match?.id||'',ambiguous,candidateIds:ambiguous?matches.map(m=>m.id):[]});
  }
  return links;
}
function relatedView(m,link){return {...m,account:link.targetAccount,amount:link.amount,type:link.kind!=='settlement'?movementType(m):'Giroconto',items:[],linkedView:true,originAccount:m.account,linkKind:link.kind}}
function ledgerRows(s,f={},links=relatedLinks(s)){
  const scoped=!!(f.account||f.bank||f.asset),bySource=new Map(links.filter(l=>!l.matchedId&&!l.ambiguous).map(l=>[l.sourceId,l]));
  let out=[];for(const m of s.movements){
    if(filter([m],f,s.accounts).length){out.push(m);continue}
    if(!scoped)continue;
    let link=bySource.get(m.id);if(!link)continue;
    let view=relatedView(m,link);if(filter([view],f,s.accounts).length)out.push(view);
  }
  return out;
}

function transact(s,fn){const next=structuredClone(s);fn(next);validate(next);Accounting.validateChanges(s,next);return next}
function transfer(s,{id=uid(),from,to,date,amount,fee=0,description='Giroconto'}){Accounting.cents(amount);Accounting.cents(fee);if(amount<=0||fee<0||from===to||!validDate(date))throw Error('Dati del giroconto non validi');if(![from,to].every(name=>s.accounts.some(a=>a.name===name&&!a.closed)))throw Error('Scegli due conti aperti');return transact(s,next=>{const previous=next.movements.filter(m=>m.transferId===id);const out=previous.find(m=>m.amount<0)?.id||uid(),incoming=previous.find(m=>m.amount>0)?.id||uid(),oldFee=next.movements.find(m=>m.transferFeeFor===id)?.id;next.movements=next.movements.filter(m=>m.transferId!==id&&m.transferFeeFor!==id);const base={date,description,type:'Giroconto',category:'Altro',transferId:id,transferAllocated:false,transferFee:fee,merchant:'',security:'',items:[]};next.movements.push({...previous.find(m=>m.amount<0),...base,id:out,account:from,amount:-amount},{...previous.find(m=>m.amount>0),...base,id:incoming,account:to,amount});if(fee)next.movements.push({...s.movements.find(m=>m.transferFeeFor===id),id:oldFee||uid(),date,account:from,amount:-fee,type:'Spesa',category:'Spese bancarie',description:'Commissione giroconto',transferFeeFor:id,items:[]})})}
function linkTransfer(s,firstId,secondId){return transact(s,next=>{const a=next.movements.find(m=>m.id===firstId),b=next.movements.find(m=>m.id===secondId);if(!a||!b||a.id===b.id||a.type!=='Giroconto'||b.type!=='Giroconto'||a.transferId||b.transferId||a.account===b.account||a.date!==b.date||Accounting.cents(a.amount)+Accounting.cents(b.amount)!==0n)throw Error('Le contropartite selezionate non formano un giroconto valido');const id=uid();a.transferId=id;b.transferId=id})}
function removeTransfer(s,id){return transact(s,next=>{next.movements=next.movements.filter(m=>m.transferId!==id&&m.transferFeeFor!==id)})}
function positionValue(p){return Accounting.positionValue(p)}
function positionCost(p){return p.bookCost??Accounting.multiply(p.qty,p.cost)}
const api={executionReference,repairReopenedValuations,positionValue,positionCost,transact,transfer,linkTransfer,removeTransfer,accounting:Accounting,validateAccountingChanges:Accounting.validateChanges,accountingIssues:Accounting.issues,accountingJournal:Accounting.journal,allCategories,addCategory,renameCategory,ruleKey,learnRule,categoryBudgetStatus,receiptCheck,overviewPeriod,relatedLinks,relatedView,ledgerRows,statementBalances,mergeCopy,documentScore,ocrLayout,clearTrialData,productFor,pdfText,resetAccounts,categories,uid,round,money,isoDate,validDate,formatDate,normalized,isSeparateAccount,generalRows,categoryFor,movementType,sum,filter,spendLines,key,dedupe,forecast,parseReceipt,compareReceiptReadings,mergeOcrSectionTexts,ocrContentBox,isImageFile,screenshotCropBox,ocrCanvasScale,correctReceiptName,simplifyReceiptName,receiptItemCategory,detailItemTotal,detailUnitPrice,normalizeDetailItem,receiptDocumentNumber,parseStatement,detectBrokerStatement,parseBrokerStatement,migrate,validate};root.TF=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
