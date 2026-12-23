// DOM regression checks; requires the development-only linkedom package.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
const {source}=require('./warehouse-slips.test.cjs');
const {warehouseRange}=require('./warehouse-print.js');
async function setup(){
 const {window}=parseHTML(fs.readFileSync(__dirname+'/index.html','utf8'));
 let ready,printCalls=0,resolveCatalog;const printJobs=[];
 const pendingCatalog=new Promise(resolve=>{resolveCatalog=resolve;});
 const {document}=window;
 const MFB={el:(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;},
  api:action=>action==='catalog'?pendingCatalog:Promise.resolve(structuredClone(source)),
  auth:fn=>{ready=fn();},signout(){}};
 const context=vm.createContext({window,document,MFB,MFBWarehousePrint:{warehouseRange},Intl,Date,Set,Map,Promise,setTimeout,structuredClone,navigator:{}});
 window.MFB=MFB;window.print=()=>{printCalls++;printJobs.push([...document.querySelectorAll('#warehouseSlips [data-slip]')].filter(n=>!n.hidden).map(n=>n.dataset.slip));};
 for(const file of ['warehouse-share.js','warehouse-slips.js']){
  vm.runInContext(fs.readFileSync(__dirname+'/'+file,'utf8'),context);
  context[file==='warehouse-share.js'?'MFBWarehouseShare':'MFBWarehouseSlips']=window[file==='warehouse-share.js'?'MFBWarehouseShare':'MFBWarehouseSlips'];
 }
 vm.runInContext(fs.readFileSync(__dirname+'/warehouse.js','utf8'),context);
 await ready;
 return {window,document,context,resolveCatalog,printJobs,printCalls:()=>printCalls};
}
(async()=>{
 const app=await setup(),button=app.document.getElementById('print');
 // Catalog never resolves: the work list and print button must already be ready.
 assert.equal(button.disabled,false);
 assert.equal(app.document.querySelectorAll('.warehouse-slip').length,5);
 assert.equal(app.document.body.dataset.slipPrintReady,'true');
 assert(app.document.getElementById('warehouseSlips').textContent.includes('Category to review'));
 // Image decoding failures must not block the Android print dialog.
 app.document.querySelectorAll('#warehouseSlips img').forEach(img=>{img.decode=()=>Promise.reject(Error('Logo unavailable'));});
 await button.onclick();assert.equal(app.printCalls(),1);assert.equal(button.disabled,false);
 assert.deepEqual(app.printJobs[0],['overview','greens','produce','pantry','preparation']);
 const selector=app.document.getElementById('printSection');
 for(const id of ['overview','greens','produce','pantry','preparation']){
  for(const option of selector.querySelectorAll('option'))option.removeAttribute('selected');
  selector.querySelector('option[value="'+id+'"]').setAttribute('selected','');
  selector.onchange();
  assert.equal(app.document.querySelectorAll('.slip-single').length,5);
  await button.onclick();
  assert.deepEqual(app.printJobs.at(-1),[id],'Each section must be sent in its own print job');
 }
 for(const option of selector.querySelectorAll('option'))option.removeAttribute('selected');selector.querySelector('option[value="all"]').setAttribute('selected','');selector.onchange();

 // An unexpected slip rendering error must leave the standard print view usable.
 app.context.MFBWarehouseSlips.html=()=>{throw Error('Simulated template failure');};
 app.document.getElementById('dates').onsubmit({preventDefault(){}});await new Promise(setImmediate);
 assert.equal(button.disabled,false);assert.equal(app.document.body.dataset.slipPrintReady,'false');
 assert(app.document.getElementById('status').textContent.includes('standard layout'));
 await button.onclick();assert.equal(app.printCalls(),7);
 // No selected orders is still a valid reason to disable printing.
 const all=app.document.getElementById('selectAllOrders');all.checked=false;all.onchange();
 assert.equal(button.disabled,true);assert.equal(app.document.querySelectorAll('.warehouse-slip').length,0);
 console.log('Print button regression checks passed: pending catalog, missing category, logo failure, five separate group jobs, template fallback and empty selection.');
})().catch(error=>{console.error(error);process.exitCode=1;});
