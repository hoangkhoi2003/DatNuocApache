// Optional real OCR check: npm install --prefix .sites-runtime/ocr-check --no-save --ignore-scripts tesseract.js@6.0.1 @napi-rs/canvas@0.1.80
// Generate fixtures with tests/make-menu-fixture.py; run scripts/test.mjs first.
const {createWorker}=require("../.sites-runtime/ocr-check/node_modules/tesseract.js");
const {mkdirSync,writeFileSync}=require("node:fs");
const {createCanvas,loadImage}=require("../.sites-runtime/ocr-check/node_modules/@napi-rs/canvas");
const assert=require("node:assert/strict");
const {linesFromTSV,prepareOCRImage,fullCrop,restoreOCRSpaces,ocrLanguage,ocrModelOptions}=require("../.sites-runtime/tests/menu-ocr.js");
const {parseMenuLines}=require("../.sites-runtime/tests/menu-parser.js");
const {normalize}=require("../.sites-runtime/tests/model.js");
async function main(){
  global.document={createElement:()=>createCanvas(1,1)};
  global.createImageBitmap=async file=>{const image=await loadImage(file);image.close=()=>{};return image;};
  mkdirSync(".sites-runtime/ocr-check/best-cache",{recursive:true});
  const worker=await createWorker(ocrLanguage,1,{...ocrModelOptions,cachePath:".sites-runtime/ocr-check/best-cache"});
  try{
    for(const [file,mode,expected,toppingOnly] of [
      ["public/menu-mau.png","3",[["ca phe sua da",35000],["bac xiu",39000],["tra sua o long",42000],["matcha latte",49000],["tra dao cam sa",45000],["tran chau den",5000],["pudding trung",8000],["kem cheese",10000]],false],
      [".sites-runtime/ocr-fixtures/two-columns.png","3",[["o long",35000],["tra sua 3q",42000],["tra sua nhai",39000],["tran chau den",5000],["pudding trung",8000],["kem cheese",10000]],false],
      [".sites-runtime/ocr-fixtures/right-toppings.png","6",[["tran chau den",5000],["pudding trung",8000],["kem cheese",10000]],true],
    ]){
      await worker.setParameters({tessedit_pageseg_mode:mode,preserve_interword_spaces:"1",user_defined_dpi:"300"});
      const canvas=await prepareOCRImage(file,fullCrop,true);
      const {data}=await worker.recognize(canvas.toBuffer("image/png"),{}, {text:true,tsv:true,blocks:true});
      writeFileSync(".sites-runtime/ocr-check/last-result.json",JSON.stringify(data));
      const lines=linesFromTSV(restoreOCRSpaces(data,canvas),data.text), result=parseMenuLines(lines,{toppingOnly});
      console.log(JSON.stringify({file,rows:result.rows.map(r=>({name:r.name,prices:r.variants.map(v=>v.price),category:r.category,review:r.needsReview})),unparsed:result.unparsed}));
      for(const [name,price] of expected){
        const item=result.rows.find(r=>normalize(r.name)===name);
        assert.ok(item,"Missing "+name+" in "+file);assert.equal(item.variants[0].price,price);
        if(["tran chau den","pudding trung","kem cheese"].includes(name))assert.equal(item.category,"Topping",name);
      }
      assert.equal(result.rows.length,expected.length);
    }
    console.log("Real OCR checks passed: sample, two columns and topping crop.");
  }finally{await worker.terminate();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
