// Requires development-only linkedom. Uses mocked API responses; no live members.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
function setup({bootError=false,save,storage=new Map()}={}){
 const {window}=parseHTML(fs.readFileSync(__dirname+'/index.html','utf8')),document=window.document,calls=[];
 const $=id=>document.getElementById(id),dialog=$('memberCreateDialog'),form=$('memberCreateForm');
 dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;};form.reportValidity=()=>true;
 form.reset=()=>{for(const node of form.querySelectorAll('input,textarea'))node.value='';$('memberCreateCountry').value='+91';$('memberCreateWaste').querySelector('option[value="no"]').selected=true;};
 const MFB={el:(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;},api:async(action,data)=>{
  calls.push({action,data:data?structuredClone(data):null});if(action==='staffMemberCreateBoot'){if(bootError)throw Error('Unknown action');return {enabled:true,actor:'staff@gmail.com',active:true,openingCoins:0};}
  return save?save(data):{created:true,id:'MFBIN-000300',name:data.name,active:true,coins:0};
 }};
 let uuid=0;
 vm.runInNewContext(fs.readFileSync(__dirname+'/member-create.js','utf8'),{window,document,MFB,sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},crypto:{randomUUID:()=> '00000000-1111-4222-8333-'+String(++uuid).padStart(12,'0')},CustomEvent:window.CustomEvent});
 function fill(){for(const [id,value]of [['memberCreateName','New family'],['memberCreateEmail','NEW@gmail.com'],['memberCreatePhone','9000000002'],['memberCreateAddress','Example delivery address'],['memberCreateCoordinates','11, 77']])$(id).value=value;}
 return {$,dialog,form,calls,storage,fill,open:()=>$('addMember').onclick(),submit:()=>form.onsubmit({preventDefault(){}})};
}
(async()=>{
 const app=setup();await app.open();app.fill();await app.submit();
 const created=app.calls.find(c=>c.action==='staffMemberCreate');assert.equal(created.data.name,'New family');assert.equal(created.data.email,'new@gmail.com');assert.equal(created.data.countryCode,'+91');assert.equal(created.data.coordinates.lat,11);assert.equal(created.data.wasteCollection,false);
 assert.equal(app.storage.size,0);assert(app.$('memberCreateStatus').textContent.includes('Active'));assert.equal(app.$('memberCreateSave').disabled,true);
 const unsupported=setup({bootError:true});await unsupported.open();assert.equal(unsupported.$('memberCreateSave').disabled,true);assert.equal(unsupported.$('memberCreateFields').disabled,true);
 let release;const duplicateTap=setup({save:()=>new Promise(resolve=>{release=resolve;})});await duplicateTap.open();duplicateTap.fill();const first=duplicateTap.submit(),second=duplicateTap.submit();
 assert.equal(duplicateTap.calls.filter(c=>c.action==='staffMemberCreate').length,1);release({created:true,id:'MFBIN-000301',name:'New family',active:true,coins:0});await Promise.all([first,second]);
 let fail=true;const retry=setup({save:data=>{if(fail)throw Error('Network interrupted');return {created:true,id:'MFBIN-000302',name:data.name,active:true,coins:0};}});
 await retry.open();retry.fill();await retry.submit();assert.equal(retry.$('memberCreateFields').disabled,true);assert(retry.$('memberCreateSave').textContent.includes('Retry'));
 const request=retry.calls.find(c=>c.action==='staffMemberCreate').data.requestId;retry.$('memberCreateClose').onclick();await retry.open();assert.equal(retry.$('memberCreateName').value,'New family');fail=false;await retry.submit();
 assert.equal(retry.calls.filter(c=>c.action==='staffMemberCreate').at(-1).data.requestId,request);assert.equal(retry.storage.size,0);
 const validation=setup({save:()=>({created:false,retryRequired:false,error:'A member already uses this phone.'})});await validation.open();validation.fill();await validation.submit();assert.equal(validation.$('memberCreateFields').disabled,false);assert.equal(validation.storage.size,0);assert(validation.$('memberCreateStatus').textContent.includes('already uses'));
 const badPin=setup();await badPin.open();badPin.fill();badPin.$('memberCreateCoordinates').value='hello';await badPin.submit();assert.equal(badPin.calls.filter(c=>c.action==='staffMemberCreate').length,0);
 console.log('Member creation UI checks passed: form fields, active zero-Coins result, unavailable service, duplicate taps, exact-request recovery, validation and pin parsing.');
})().catch(error=>{console.error(error);process.exitCode=1;});
