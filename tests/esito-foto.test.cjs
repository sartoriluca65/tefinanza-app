const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');const path=require('node:path');
const C=require('../core.js');const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','preview-integration.css'),'utf8');
test('ogni fine lettura lascia esito visibile permanente, mai rotellina',()=>{
 assert.match(app,/finishOcrStatus\(status,message,kind\)/);
 assert.match(app,/if\(!ocrOutcome\|\|status\.querySelector\('\.ocr-spinner'\)\)finishOcrStatus\(status,'Lettura terminata senza esito/);
 assert.match(app,/dataset\.ocrOutcome/);
 assert.match(css,/data-ocr-outcome/);
});
test('errore senza messaggio non rompe la scrittura esito',()=>{
 assert.match(app,/function ocrErrorMessage\(e\)/);
 assert.match(app,/errore sconosciuto del motore di lettura/);
 assert.doesNotMatch(app,/status\.textContent='Lettura non completata: '\+error\.message/);
});
test('logger tardivo ed errorHandler non sovrascrivono esito finale',()=>{
 assert.match(app,/if\(!ocrReadingActive\)return/);
 assert.match(app,/errorHandler:e=>\{ocrWorkerError=e\}/);
});
test('watchdog intera lettura e timeout riconoscitore coerenti',()=>{
 assert.match(app,/withOcrTimeout\(readDocument\(file,0,true\),150000,'Lettura documento'\)/);
 assert.match(app,/90000,'Lettura foto'/);
});
test('estratto da screenshot: anno e quantita riga sotto ricomposti',()=>{
 const text='TRADE REPUBLIC\nDATA TIPO DESCRIZIONE IN ENTRATA IN USCITA SALDO\n'+
 '29 dic Commercio Buy trade DE000BE8UVU7 Turbo NVIDIA, quantity: 6.501,00 € 11.911,18 €\n2026 5000\n'+
 '29 dic Commercio Sell trade DE000BE8UVU7 Turbo NVIDIA, quantity: 6.749,00 € 18.660,18 €\n2026 5000';
 const r=C.parseBrokerStatement(text);
 assert.strictEqual(r.rows.length,2);
 assert.strictEqual(r.rows[0].amount,-6501);assert.strictEqual(r.rows[0].quantity,5000);
 assert.strictEqual(r.rows[1].amount,6749);assert.strictEqual(r.rows[1].balance,18660.18);
});
