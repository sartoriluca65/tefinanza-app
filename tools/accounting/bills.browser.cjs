/* Real bill forms and IndexedDB with synthetic documents and an isolated browser. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {PDFDocument,StandardFonts}=require('../../vendor/pdf-lib.min.js');
const origin=process.env.TEFINANZA_TEST_ORIGIN||'http://127.0.0.1:8772';
if(!['127.0.0.1','localhost'].includes(new URL(origin).hostname))throw Error('Only loopback allowed');

async function billPDF(text){
 const pdf=await PDFDocument.create();
 const sheet=pdf.addPage();
 const font=await pdf.embedFont(StandardFonts.Helvetica);
 for(const [index,line] of text.split('\n').entries()){
  sheet.drawText(line,{x:40,y:sheet.getHeight()-40-index*24,size:14,font});
 }
 return {name:'Engie-gas.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())};
}

async function verifyBills(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const context=await browser.newContext();
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('dialog',dialog=>dialog.accept());
  await page.clock.setFixedTime(new Date('2026-11-26T12:00:00Z'));
  await page.goto(origin);
  const ready=()=>page.waitForFunction(()=>window.tefinanzaIsReady);
  await ready();
  const account=await page.evaluate(()=>state.accounts.find(a=>!a.paymentProvider));
  await page.evaluate(async accountId=>{
   document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
   await change(data=>{
    data.movements=[];
    data.bills=[];
    data.utilities=[
     {id:'luce',name:'Luce casa',type:'Energia elettrica',reference:'IT001E12345678'},
     {id:'gas',name:'Gas casa',type:'Gas metano',reference:'12345678901234'}
    ].map(utility=>({...utility,provider:'Engie',accountId,autoDebit:false,managedExternally:false,active:true}));
   });
   showPage('bills');
  },account.id);

  const form=page.locator('#billForm');
  const field=name=>form.locator('[name="'+name+'"]');
  const restoreInput=page.locator('#restoreFile');
  const counts=()=>page.evaluate(()=>[state.bills.length,state.movements.length,state.documents.length]);
  const initial=await counts();
  async function scan(text){
   await page.locator('#scanBill').click();
   await page.locator('#ocrText').fill(text);
   await page.locator('#reviewDocument').click();
  }
  const gasText='Engie\nFattura n. TEST-001\nVettore energetico: gas naturale\nPDR: 12345678901234\nData emissione 01/11/2026\nScadenza 25/12/2026\nPeriodo di competenza dal 01/09/2026 al 31/10/2026\n';
  await scan(gasText+'Totale da pagare\nStorico 4.000,00 EUR');
  assert.equal(await field('amount').inputValue(),'');
  assert.match(await form.innerText(),/Importo da verificare/);
  assert.deepEqual(await counts(),initial);
  await page.locator('#cancelBillReview').click();
  await page.locator('#closeDoc').click();
  assert.deepEqual(await counts(),initial);

  const confirmed=gasText+'Consumi annui 4.000,00 EUR\nTotale da pagare 83,24 EUR';
  await page.locator('#scanBill').click();
  await page.locator('#docFile').setInputFiles(await billPDF(confirmed));
  await page.waitForFunction(()=>document.querySelector('#ocrStatus').textContent.includes('PDF testuale'));
  await page.locator('#reviewDocument').click();
  assert.equal(await field('utilityId').inputValue(),'gas');
  assert.equal(await field('utilityType').inputValue(),'Gas metano');
  assert.equal(await field('amount').inputValue(),'83.24');
  assert.equal(await field('periodStart').inputValue(),'2026-09-01');
  assert.equal(await field('periodEnd').inputValue(),'2026-10-31');
  await field('provider').fill('Engie Italia');
  await field('utilityType').fill('Gas domestico');
  await field('scheduleDue').check();
  await form.locator('#billVerified').check();
  await form.locator('#saveBill').click();
  try{await page.waitForFunction(()=>state.bills.length===1)}catch(error){
   throw Error(JSON.stringify(await form.evaluate(node=>({error:node.querySelector('#billFormError').textContent,invalid:[...node.querySelectorAll(':invalid')].map(input=>[input.name,input.value,input.validationMessage])}))),{cause:error});
  }
  await page.reload();
  await ready();
  await page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close()));
  await page.locator('[data-page="bills"]').click();
  const saved=await page.evaluate(()=>({bill:state.bills[0],utility:state.utilities.find(u=>u.id==='gas'),paid:C.validPayment(state,state.bills[0])}));
  assert.equal(saved.bill.provider,'Engie Italia');
  assert.equal(saved.bill.utilityType,'Gas domestico');
  assert.equal(saved.utility.provider,'Engie');
  assert.equal(saved.utility.type,'Gas metano');
  assert.equal(saved.paid,false);
  assert.equal((await counts())[1],initial[1]);
  await page.locator('#billStatusFilter').selectOption('scheduled');
  assert.match(await page.locator('.bill-card').innerText(),/Registrazione programmata/);
  await page.locator('[data-bill-edit]').click();
  assert.equal(await field('scheduleDue').isChecked(),true);
  await field('scheduleDue').uncheck();
  await form.locator('#saveBill').click();
  await page.waitForFunction(()=>!state.bills[0].scheduledForDue);
  assert.equal((await counts())[0],1);
  await page.locator('#billStatusFilter').selectOption('');
  await page.locator('[data-bill-edit]').click();
  await field('scheduleDue').check();
  await form.locator('#saveBill').click();
  await page.waitForFunction(()=>state.bills[0].scheduledForDue);

  await page.locator('#manageBillChoices').click();
  await page.locator('#billChoicesForm [name="field"]').selectOption('type');
  await page.locator('#billChoicesForm [name="previous"]').selectOption('Gas domestico');
  await page.locator('#billChoicesForm [name="name"]').fill('Riscaldamento casa');
  await page.locator('#billChoicesForm button.primary').click();
  await page.waitForFunction(()=>C.billChoices(state,'type').includes('Riscaldamento casa'));
  await page.locator('#billChoicesForm [data-close]').click();
  await page.locator('[data-utility-edit="gas"]').click();
  await page.locator('#utilityForm [name="name"]').fill('Gas abitazione');
  await page.locator('#utilityForm button.primary').click();
  await page.waitForFunction(()=>state.utilities.find(u=>u.id==='gas').name==='Gas abitazione');

  const backup=await page.evaluate(async()=>JSON.stringify(await TFBackupIntegrity.create(state,await dbAllFiles())));
  await restoreInput.setInputFiles({name:'bollette.json',mimeType:'application/json',buffer:Buffer.from(backup)});
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Ripristino completato'));
  await page.reload();
  await ready();
  assert.deepEqual(await page.evaluate(()=>({
   billType:state.bills[0].utilityType,
   due:C.billScheduledDate(state.bills[0]),
   newType:C.billChoices(state,'type').includes('Riscaldamento casa'),
   oldType:C.billChoices(state,'type').includes('Gas domestico'),
   renamedUtility:state.utilities.find(u=>u.id==='gas').name
  })),{billType:'Gas domestico',due:'2026-12-25',newType:true,oldType:false,renamedUtility:'Gas abitazione'});
  assert.equal((await counts())[1],initial[1]);
  assert.equal(await page.evaluate(async()=>(await dbAllFiles()).length),1);
  await page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close()));
  await page.locator('[data-page="bills"]').click();
  await page.locator('#newBill').click();
  await field('newUtilityName').fill('Acqua garage');
  await field('provider').fill('Acqua locale');
  await field('utilityType').fill('Acquedotto');
  await field('due').fill('2026-12-20');
  await field('amount').fill('24.60');
  await field('scheduleDue').check();
  await form.locator('#saveBill').click();
  await page.waitForFunction(()=>state.bills.length===2);
  assert.deepEqual(await page.evaluate(()=>{
   const bill=state.bills.find(b=>b.provider==='Acqua locale');
   return {due:C.billScheduledDate(bill),name:state.utilities.find(u=>u.id===bill.utilityId).name,paid:C.validPayment(state,bill)};
  }),{due:'2026-12-20',name:'Acqua garage',paid:false});
  assert.equal((await counts())[1],initial[1]);
  console.log('PASS: bill OCR review, independent edits, due scheduling, catalog and contract rename, IndexedDB reload, JSON restore.');
 }finally{
  await browser.close();
 }
}
verifyBills().catch(error=>{console.error(error);process.exitCode=1});
