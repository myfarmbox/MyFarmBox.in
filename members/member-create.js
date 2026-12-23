'use strict';
(() => {
 const $=id=>document.getElementById(id),dialog=$('memberCreateDialog'),form=$('memberCreateForm'),fields=$('memberCreateFields'),save=$('memberCreateSave'),status=$('memberCreateStatus');
 let actor='',pending=null,busy=false,version=0;
 const storageKey=()=> 'mfb-staff-member-create:'+actor;
 function persist(){try{if(pending)sessionStorage.setItem(storageKey(),JSON.stringify(pending));else sessionStorage.removeItem(storageKey());}catch{}}
 function controls(){fields.disabled=busy||Boolean(pending)||!actor;save.disabled=busy||!actor;save.textContent=pending?'Retry same member':'Create active member';$('memberCreateClose').disabled=busy;}
 function fill(data){
  for(const [id,key] of [['memberCreateName','name'],['memberCreateEmail','email'],['memberCreateCountry','countryCode'],['memberCreatePhone','phone'],['memberCreateAlternate','alternateNumber'],['memberCreateAddress','address'],['memberCreateNote','deliveryNote'],['memberCreateMap','mapLink'],['memberCreateNotes','notes']])$(id).value=data[key]||'';
  $('memberCreateWaste').value=data.wasteCollection?'yes':'no';
  $('memberCreateCoordinates').value=data.coordinates?data.coordinates.lat+', '+data.coordinates.lng:'';
 }
 function payload(){
  const pin=$('memberCreateCoordinates').value.trim();let coordinates=null;
  if(pin){const parts=pin.split(',').map(s=>s.trim());if(parts.length!==2||parts.some(s=>!s||!Number.isFinite(Number(s))))throw Error('Use latitude, longitude for the delivery pin.');coordinates={lat:Number(parts[0]),lng:Number(parts[1])};if(Math.abs(coordinates.lat)>90||Math.abs(coordinates.lng)>180)throw Error('Check the delivery pin.');}
  return {name:$('memberCreateName').value.trim(),email:$('memberCreateEmail').value.trim().toLowerCase(),countryCode:$('memberCreateCountry').value.trim(),phone:$('memberCreatePhone').value.trim(),alternateNumber:$('memberCreateAlternate').value.trim(),address:$('memberCreateAddress').value.trim(),deliveryNote:$('memberCreateNote').value.trim(),mapLink:$('memberCreateMap').value.trim(),coordinates,wasteCollection:$('memberCreateWaste').value==='yes',notes:$('memberCreateNotes').value.trim()};
 }
 $('addMember').onclick=async()=>{
  if(busy||dialog.open)return;
  const current=++version;actor='';pending=null;form.reset();fields.disabled=true;save.disabled=true;status.textContent='Checking member creation access…';dialog.showModal();
  try{
   const boot=await MFB.api('staffMemberCreateBoot');if(current!==version)return;
   if(!boot.enabled||!boot.actor||boot.active!==true||boot.openingCoins!==0)throw Error('Manual member creation is awaiting setup.');
   actor=boot.actor;
   try{const stored=JSON.parse(sessionStorage.getItem(storageKey())||'null');if(stored&&typeof stored.requestId==='string')pending=stored;}catch{}
   if(pending){fill(pending);status.textContent='An earlier creation needs checking. Retry uses the same member request.';}else status.textContent='Member ID is generated automatically. The account starts active with 0 MFB Coins.';
   controls();
  }catch(error){if(current===version){status.textContent='Member addition is not available yet. '+error.message;save.disabled=true;}}
 };
 form.onsubmit=async event=>{
  event.preventDefault();if(busy||!actor)return;
  if(!pending){
   if(!form.reportValidity())return;
   try{pending={...payload(),requestId:crypto.randomUUID()};}catch(error){status.textContent=error.message;return;}
   persist();
  }
  const current=version;busy=true;controls();status.textContent='Creating member and opening the Coins account…';
  try{
   const result=await MFB.api('staffMemberCreate',pending);if(current!==version)return;
   if(!result.created){
    if(!result.retryRequired){pending=null;persist();}
    status.textContent=result.error||'Member could not be created.';return;
   }
   if(!result.id||result.active!==true||result.coins!==0)throw Error('The creation result needs checking. Retry this request.');
   pending=null;persist();actor='';form.reset();fields.disabled=true;save.disabled=true;
   status.replaceChildren(MFB.el('strong','Created '+result.name+' · '+result.id),MFB.el('p','Active · Starting balance: 0 MFB Coins'));
   const view=MFB.el('button','View member');view.type='button';view.onclick=()=>{dialog.close();document.dispatchEvent(new CustomEvent('mfb:member-created',{detail:{id:result.id}}));};status.append(view);
  }catch(error){if(current===version)status.textContent=error.message+' The request is saved. Retry the same member to avoid duplicate records.';}
  finally{busy=false;if(current===version)controls();}
 };
 $('memberCreateClose').onclick=()=>{if(!busy){version++;dialog.close();}};
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();else version++;});
 $('logout').addEventListener('click',()=>{version++;actor='';pending=null;dialog.close();});
})();
