'use strict';
(() => {
 // Direct USB is opt-in. Connecting never prints or changes printer settings.
 // WebUSB: https://developer.chrome.com/docs/capabilities/usb
 // Feed/cut: https://download4.epson.biz/sec_pubs/pos/reference_en/escpos/gs_cv.html
 function printerEndpoint(device){
  const namedPrinter=/aclas|printer|receipt|esc.?pos/i.test(device.productName||'');
  const configs=[...(device.configurations||[])].sort((a,b)=>Number(b.configurationValue===device.configuration?.configurationValue)-Number(a.configurationValue===device.configuration?.configurationValue));
  for(const config of configs)for(const iface of config.interfaces)for(const alt of iface.alternates){
   if(alt.interfaceClass!==7&&!(namedPrinter&&alt.interfaceClass===255))continue;
   const endpoint=alt.endpoints.find(e=>e.direction==='out'&&e.type==='bulk');
   if(endpoint)return {configuration:config.configurationValue,interface:iface.interfaceNumber,alternate:alt.alternateSetting,endpoint:endpoint.endpointNumber};
  }
  throw Error('This device does not expose a supported USB printer connection.');
 }
 async function limited(promise){
  let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('USB operation timed out.')),15000);})]);}finally{clearTimeout(timer);}
 }
 async function close(session){
  if(!session)return;
  try{await limited(session.device.releaseInterface(session.route.interface));}catch{}
  try{await limited(session.device.close());}catch{}
 }
 async function connect(usb){
  if(!usb?.requestDevice)throw Error('Open this page in Chrome on the Android tablet to test USB printing.');
  const device=await usb.requestDevice({filters:[]});
  // Inspect descriptors before opening; never claim storage, HID or other interfaces.
  const route=printerEndpoint(device),session={device,route};
  try{
   await limited(device.open());
   if(device.configuration?.configurationValue!==route.configuration)await limited(device.selectConfiguration(route.configuration));
   await limited(device.claimInterface(route.interface));
   const active=device.configuration.interfaces.find(i=>i.interfaceNumber===route.interface);
   if(active?.alternate?.alternateSetting!==route.alternate)await limited(device.selectAlternateInterface(route.interface,route.alternate));
   return session;
  }catch(error){await close(session);throw error;}
 }
 function testPackets(){
  const encoder=new TextEncoder();
  return [1,2].map(number=>{
   const text=encoder.encode('MYFARMBOX\nUSB CUT TEST '+number+' OF 2\nCut after this section.\n');
   // Default ESC/POS mode, three lines of top clearance, centred test text,
   // four lines of bottom clearance, then feed to the cutter and cut.
   return Uint8Array.from([27,64,27,100,3,27,97,1,...text,27,100,4,29,86,66,0]);
  });
 }
 async function cutTest(session,active=()=>true){
  if(!session?.device.opened)throw Error('Connect the USB printer first.');
  for(const packet of testPackets()){
   if(!active())throw Error('USB test stopped.');
   let offset=0;
   while(offset<packet.length){
    if(!active())throw Error('USB test stopped.');
    const chunk=packet.subarray(offset,Math.min(offset+64,packet.length));
    const result=await limited(session.device.transferOut(session.route.endpoint,chunk));
    if(result.status!=='ok'||!Number.isInteger(result.bytesWritten)||result.bytesWritten<=0||result.bytesWritten>chunk.length)throw Error('The USB printer did not accept the complete test.');
    offset+=result.bytesWritten;
   }
  }
 }
 const api={printerEndpoint,connect,close,cutTest,testPackets};
 if(typeof module!=='undefined')module.exports=api;
 if(typeof document==='undefined')return;
 const $=id=>document.getElementById(id),connectButton=$('usbConnect'),testButton=$('usbCutTest'),disconnectButton=$('usbDisconnect'),status=$('usbStatus');
 if(!connectButton)return;
 let session=null,busy=false,epoch=0;
 const supported=Boolean(navigator.usb?.requestDevice);
 function controls(){connectButton.disabled=busy||!supported||Boolean(session);testButton.disabled=busy||!session;disconnectButton.disabled=busy||!session;}
 async function disconnect(){epoch++;const previous=session;session=null;controls();await close(previous);}
 connectButton.onclick=async()=>{
  if(busy||session)return;
  const current=epoch;busy=true;controls();status.textContent='Choose Aclas-Printer and allow USB access.';
  try{
   const connected=await connect(navigator.usb);
   if(current!==epoch){await close(connected);return;}
   session=connected;
   const hex=n=>n.toString(16).padStart(4,'0').toUpperCase();
   status.textContent='Connected: '+(session.device.productName||'USB printer')+' · VID '+hex(session.device.vendorId)+' / PID '+hex(session.device.productId)+'. Ready for the two-section cut test.';
  }catch(error){if(current===epoch)status.textContent=error.name==='NotFoundError'?'No printer selected. Tap Connect USB printer to try again.':'Could not connect. Close the printer connection in PrintConnect, then try again. '+error.message;}
  finally{busy=false;controls();}
 };
 testButton.onclick=async()=>{
  if(busy||!session)return;
  const current=epoch,connected=session;busy=true;controls();status.textContent='Sending two small test sections, with a cut command after each…';
  try{
   await cutTest(connected,()=>current===epoch);
   if(current===epoch)status.textContent='Test sent. Check whether it printed two sections and cut after EACH one. Then tap Disconnect USB to return the printer to PrintConnect.';
  }catch(error){
   if(current===epoch){session=null;await close(connected);status.textContent='Test stopped. Some paper may have printed; check before reconnecting. '+error.message;}
  }finally{busy=false;controls();}
 };
 disconnectButton.onclick=async()=>{if(busy)return;busy=true;controls();await disconnect();busy=false;controls();status.textContent='USB released. You can use PrintConnect again.';};
 navigator.usb?.addEventListener('disconnect',event=>{if(session?.device===event.device){epoch++;session=null;status.textContent='USB printer disconnected.';controls();}});
 $('logout')?.addEventListener('click',()=>{void disconnect();status.textContent='USB released after sign-out.';});
 window.addEventListener('pagehide',()=>{void disconnect();});
 if(!supported)status.textContent='Direct USB is unavailable here. Open this page in Chrome on the Android tablet. PrintConnect remains available.';
 controls();
})();
