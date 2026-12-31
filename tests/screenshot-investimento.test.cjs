const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');const path=require('node:path');
const C=require('../core.js');const app=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
test('screenshot riconosciuto anche con MIME vuoto',()=>{
 assert.strictEqual(C.isImageFile('Screenshot 2026-12-31.png',''),true);
 assert.strictEqual(C.isImageFile('foto.HEIC',''),true);
 assert.strictEqual(C.isImageFile('x','image/png'),true);
 assert.strictEqual(C.isImageFile('doc.pdf','application/pdf'),false);
});
test('ritaglio screenshot largo esclude barra browser e margini',()=>{
 const b=C.screenshotCropBox(2560,1440);assert.strictEqual(b.cropped,true);
 assert.ok(b.y>0&&b.x>0&&b.width<2560);
 assert.strictEqual(C.screenshotCropBox(800,1200).cropped,false);
});
test('pannello documento anche in Investimento, tipo non forzato a Spesa',()=>{
 assert.match(app,/supportsDocument=\['Spesa','Entrata','Investimento'\]/);
 assert.match(app,/keepInvest/);
 assert.match(app,/Aggiungi PDF, foto o screenshot/);
 assert.match(app,/accept="application\/pdf,image\/\*/);
});
test('estratto borsa compila prima operazione investimento con conferma',()=>{
 assert.match(app,/Ho compilato la prima operazione/);
 assert.match(app,/tradeSide/);assert.match(app,/securityQty/);
});
test('lettura vuota mai in silenzio',()=>{
 assert.match(app,/non ho riconosciuto importi, data o negozio/);
 assert.match(app,/Foto\/screenshot non decodificabile/);
});
