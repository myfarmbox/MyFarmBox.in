const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {source,catalog}=require('./warehouse-slips.test.cjs');
const root=path.resolve(__dirname,'..');
const mime={'.css':'text/css','.js':'text/javascript','.webp':'image/webp','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/warehouse/'||pathname==='/warehouse/index.html'){
  const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
  res.setHeader('Content-Type','text/html');res.end(html);return;
 }
 const file=path.join(root,pathname);try{res.setHeader('Content-Type',mime[path.extname(file)]||'text/plain');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 try{
  const page=await browser.newPage({viewport:{width:412,height:900}}),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/warehouse/');
  await page.evaluate(({source,catalog})=>{
   window.MFB={el:(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;},api:async action=>action==='catalog'?catalog:source,auth:fn=>fn(),signout:()=>{}};
   window.printCalls=0;window.print=()=>{window.printCalls++;};window.MFBTeamPrint={print:()=>window.print()};
  },{source,catalog});
  for(const file of ['warehouse-share.js','warehouse-slips.js','warehouse-print.js','warehouse.js'])await page.addScriptTag({url:file});
  await page.waitForSelector('#print:enabled');
  assert.equal(await page.locator('.warehouse-slip').count(),5);
  assert.equal(await page.locator('#warehouseSlips').isVisible(),false);
  await page.locator('[data-order="B"] input').uncheck();
  assert.equal(await page.locator('#warehouseSlips .slip-checkbox').count(),7);
  assert(!(await page.locator('#warehouseSlips').textContent()).includes('Excluded member'));
  await page.locator('#print').click();await page.waitForFunction(()=>window.printCalls===1);
  await page.emulateMedia({media:'print'});
  await page.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.locator('#warehouseSlips').isVisible(),true);
  assert.equal(await page.locator('#work').isVisible(),false);
  assert.equal(await page.locator('#reportEnd').isVisible(),false);
  assert.deepEqual(await page.locator('.warehouse-slip').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).breakBefore)),['auto','page','page','page','page']);
  assert.equal(await page.locator('.slip-brand img').evaluateAll(nodes=>nodes.every(n=>n.complete&&n.naturalWidth>0)),true);
  const overflow=await page.locator('.warehouse-slip').evaluateAll(nodes=>nodes.some(n=>n.scrollWidth>n.clientWidth+1));
  assert.equal(overflow,false,'Thermal slips must fit their paper width');
  await page.selectOption('#printLayout','a4');
  assert.equal(await page.locator('#warehouseSlips').isVisible(),true);
  // Stock audit must retain the existing print view, with no work slips.
  await page.evaluate(()=>{document.body.dataset.warehouseTab='stocks';window.dispatchEvent(new Event('beforeprint'));});
  assert.equal(await page.locator('#warehouseSlips').isVisible(),false);
  assert.equal(await page.locator('#reportEnd').isVisible(),true);
  await page.emulateMedia({media:'screen'});
  await page.evaluate(()=>{document.body.dataset.warehouseTab='work';});
  await page.locator('#selectAllOrders').uncheck();
  assert.equal(await page.locator('.warehouse-slip').count(),0);
  assert.equal(await page.locator('#print').isDisabled(),true);
  assert.deepEqual(errors,[]);
  console.log('Warehouse browser checks: five slips, thermal width, page breaks, logos, order selection and stock printing passed.');
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
