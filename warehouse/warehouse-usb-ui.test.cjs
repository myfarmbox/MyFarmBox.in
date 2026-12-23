// Requires development-only linkedom; no real USB device is accessed.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
function setup(supported=true){
 const {window}=parseHTML(fs.readFileSync(__dirname+'/index.html','utf8')),written=[];
 const config={configurationValue:1,interfaces:[{interfaceNumber:0,alternate:{alternateSetting:0},alternates:[{alternateSetting:0,interfaceClass:7,endpoints:[{direction:'out',type:'bulk',endpointNumber:2}]}]}]};
 const device={productName:'Aclas-Printer',vendorId:1,productId:2,opened:false,configurations:[config],configuration:config,
  async open(){device.opened=true;},async claimInterface(){},async releaseInterface(){},async close(){device.opened=false;},
  async transferOut(endpoint,bytes){written.push(Buffer.from(bytes));return {status:'ok',bytesWritten:bytes.length};}};
 const usb={requestDevice:async()=>device,addEventListener(){}};
 const context=vm.createContext({window,document:window.document,navigator:supported?{usb}:{},TextEncoder,Uint8Array,setTimeout,clearTimeout,Promise});
 vm.runInContext(fs.readFileSync(__dirname+'/warehouse-usb.js','utf8'),context);
 return {window,document:window.document,device,usb,written};
}
(async()=>{
 const app=setup(),button=id=>app.document.getElementById(id);
 assert.equal(button('usbCutTest').disabled,true);
 await button('usbConnect').onclick();
 assert.equal(app.written.length,0);assert.equal(button('usbCutTest').disabled,false);
 assert(button('usbStatus').textContent.includes('VID 0001 / PID 0002'));
 const first=button('usbCutTest').onclick();const duplicate=button('usbCutTest').onclick();await Promise.all([first,duplicate]);
 assert.equal(Buffer.concat(app.written).toString('hex').split('1d564200').length-1,2,'Repeated taps must not print a second test');
 assert(button('usbStatus').textContent.includes('Check whether'));
 await button('usbDisconnect').onclick();assert.equal(app.device.opened,false);assert.equal(button('usbCutTest').disabled,true);
 assert.equal(button('usbConnect').disabled,false);
 await button('usbConnect').onclick();
 app.device.transferOut=async()=>{throw Error('Lost connection');};
 await button('usbCutTest').onclick();
 assert.equal(app.device.opened,false);assert.equal(button('usbCutTest').disabled,true);
 assert(button('usbStatus').textContent.includes('Some paper may have printed'));
 const unavailable=setup(false);
 assert.equal(unavailable.document.getElementById('usbConnect').disabled,true);
 assert(unavailable.document.getElementById('usbStatus').textContent.includes('Chrome'));
 console.log('USB UI checks passed: connect without printing, two cuts on explicit test, duplicate tap prevention, disconnect, failure cleanup and unavailable browsers.');
})().catch(error=>{console.error(error);process.exitCode=1;});
