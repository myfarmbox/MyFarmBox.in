const assert=require('node:assert/strict');
const usbPrint=require('./warehouse-usb.js');
function device({printerClass=7,name='Aclas-Printer',partial=false,fail=false}={}){
 const calls=[],written=[];
 const config={configurationValue:2,interfaces:[{interfaceNumber:4,alternate:{alternateSetting:0},alternates:[{alternateSetting:2,interfaceClass:printerClass,endpoints:[{direction:'in',type:'bulk',endpointNumber:3},{direction:'out',type:'bulk',endpointNumber:5}]}]}]};
 const d={productName:name,vendorId:0x1234,productId:0x5678,configurations:[config],configuration:null,opened:false,
  async open(){calls.push('open');d.opened=true;},async selectConfiguration(n){calls.push(['configuration',n]);d.configuration=config;},
  async claimInterface(n){calls.push(['claim',n]);},async selectAlternateInterface(n,a){calls.push(['alternate',n,a]);},
  async releaseInterface(n){calls.push(['release',n]);},async close(){calls.push('close');d.opened=false;},
  async transferOut(endpoint,data){calls.push(['write',endpoint]);if(fail)return {status:'stall',bytesWritten:0};const bytesWritten=partial?Math.max(1,Math.floor(data.length/2)):data.length;written.push(Buffer.from(data.slice(0,bytesWritten)));return {status:'ok',bytesWritten};}
 };return {d,calls,written};
}
(async()=>{
 const fixture=device(),session=await usbPrint.connect({requestDevice:async()=>fixture.d});
 assert.equal(fixture.written.length,0,'Connecting must never print');
 assert.deepEqual(session.route,{configuration:2,interface:4,alternate:2,endpoint:5});
 assert(fixture.calls.some(c=>Array.isArray(c)&&c[0]==='alternate'&&c[2]===2));
 await usbPrint.cutTest(session);
 const expected=Buffer.concat(usbPrint.testPackets().map(p=>Buffer.from(p)));
 assert.deepEqual(Buffer.concat(fixture.written),expected);
 assert.equal(expected.toString('hex').split('1d564200').length-1,2,'One feed/cut command after each test section');
 assert(fixture.calls.filter(c=>Array.isArray(c)&&c[0]==='write').every(c=>c[1]===5));
 await usbPrint.close(session);assert.equal(fixture.d.opened,false);
 const partial=device({partial:true});await usbPrint.cutTest(await usbPrint.connect({requestDevice:async()=>partial.d}));
 assert.deepEqual(Buffer.concat(partial.written),expected,'Continue only the bytes not yet accepted');
 const stalled=device({fail:true});await assert.rejects(usbPrint.cutTest(await usbPrint.connect({requestDevice:async()=>stalled.d})),/did not accept/);
 assert.equal(stalled.calls.filter(c=>Array.isArray(c)&&c[0]==='write').length,1,'No automatic retry or second section after failure');
 const stopped=device();await assert.rejects(usbPrint.cutTest(await usbPrint.connect({requestDevice:async()=>stopped.d}),()=>false),/stopped/);assert.equal(stopped.written.length,0);
 const storage=device({printerClass:8,name:'USB drive'});await assert.rejects(usbPrint.connect({requestDevice:async()=>storage.d}),/supported USB printer/);assert.equal(storage.calls.length,0);
 const vendor=device({printerClass:255});assert.equal(usbPrint.printerEndpoint(vendor.d).endpoint,5);
 const unknown=device({printerClass:255,name:'Unknown USB device'});assert.throws(()=>usbPrint.printerEndpoint(unknown.d),/supported USB printer/);
 await assert.rejects(usbPrint.connect({}),/Chrome/);
 const cancel=Object.assign(Error('Cancelled'),{name:'NotFoundError'});await assert.rejects(usbPrint.connect({requestDevice:async()=>{throw cancel;}}),e=>e===cancel);
 console.log('USB printer tests passed: interface discovery, two cuts, partial writes, failure stop, cancellation and non-printer rejection.');
})();
