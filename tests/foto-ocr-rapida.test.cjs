const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');const path=require('node:path');
const C=require('../core.js');const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
test('canvas OCR mai enorme: screenshot Mac 3840x2160 entro tetti',()=>{
 const s=C.ocrCanvasScale(3840,2160);
 assert.ok(3840*s<=2200.5,'lato lungo '+3840*s);
 assert.ok(3840*s*2160*s<=3200000*1.01,'pixel '+3840*s*2160*s);
});
test('foto iPhone e screenshot telefono entro tetti, ricevuta piccola ingrandita',()=>{
 for(const [w,h] of [[3024,4032],[1170,2532],[2480,3508]]){
  const s=C.ocrCanvasScale(w,h);
  assert.ok(Math.max(w,h)*s<=2200.5,w+'x'+h);
  assert.ok(w*s*h*s<=3200000*1.01,w+'x'+h);
 }
 assert.ok(C.ocrCanvasScale(800,1200)>1,'piccola ingrandita');
 assert.ok(C.ocrCanvasScale(400,600)<=2.5);
});
test('estratto borsa da foto: uscita anticipata, niente passate scontrino extra',()=>{
 assert.match(app,/brokerDone\(first\)/);
 assert.match(app,/parseBrokerStatement\(r\.text\)/);
});
test('timeout e progresso: esito chiaro, mai attesa infinita in silenzio',()=>{
 assert.match(app,/withOcrTimeout\(w\.recognize/);
 assert.match(app,/troppo lenta/);
 assert.match(app,/ocrProgressEl=status/);
 assert.match(app,/logger:ocrProgress/);
});
test('worker azzerato dopo errore, riprova possibile',()=>{
 assert.match(app,/if\(worker===w\)worker=null/);
});
test('screenshot intero: ritaglio stretto sul documento centrale',()=>{
 const b=C.screenshotCropBox(3840,2160);
 assert.strictEqual(b.cropped,true);
 assert.ok(b.x>=3840*0.25&&b.width<=3840*0.5,'colonna centrale '+JSON.stringify(b));
 assert.ok(b.y>0&&b.y+b.height<2160,'via barra browser e dock');
 const s=C.ocrCanvasScale(b.width,b.height);
 assert.ok(b.width*s*b.height*s<=3200000*1.01);
});
test('mai rotellina infinita: timeout brevi, fasi visibili, warm-up',()=>{
 assert.match(app,/8000,'Caricamento motore di lettura'/);
 assert.match(app,/20000,'Avvio motore di lettura'/);
 assert.match(app,/8000,'Preparazione lettura'/);
 assert.match(app,/90000,'Lettura foto'/);
 assert.doesNotMatch(app,/90000,'Avvio lettura'|120000,'Lettura foto'|30000,'Caricamento motore/);
 assert.match(app,/Carico lingua/);
 assert.match(app,/errorHandler/);
 assert.match(app,/warmOcrWorker/);
 assert.match(app,/Date\.now\(\)-ocrStarted<50000/);
 assert.match(app,/vendor\/tesseract\.min\.js/);
 assert.doesNotMatch(app,/cdn[^'"]*tesseract|tesseract[^'"]*cdn/i);
});
