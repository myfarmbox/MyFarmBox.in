'use strict';
(() => {
 const offset=330*60000;
 function nextCycle(now=new Date()){
  const india=new Date(now.getTime()+offset);
  for(let day=0;day<8;day++){
   const cutoff=new Date(india);cutoff.setUTCDate(cutoff.getUTCDate()+day);cutoff.setUTCHours(23,59,59,999);
   const weekday=cutoff.getUTCDay();
   if((weekday===0||weekday===3)&&cutoff>=india){const delivery=new Date(cutoff);delivery.setUTCDate(delivery.getUTCDate()+(weekday===3?4:3));return {deliveryDate:delivery.toISOString().slice(0,10),cutoffDate:cutoff.toISOString().slice(0,10)};}
  }
  throw Error('Unable to calculate delivery');
 }
 function formatDeliveryDate(value){return new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',weekday:'long',day:'numeric',month:'short'}).format(new Date(value+'T12:00:00+05:30'));}
 if(typeof module!=='undefined')module.exports={nextCycle,formatDeliveryDate};
 if(typeof window!=='undefined')window.MFBDeliverySchedule={nextCycle,formatDeliveryDate};
 if(typeof document==='undefined')return;
 function update(){const cycle=nextCycle();for(const notice of document.querySelectorAll('[data-delivery-notice]')){
  notice.querySelector('[data-delivery-date]').textContent=(notice.dataset.deliveryNotice==='cart'?'Your delivery: ':'Next delivery: ')+formatDeliveryDate(cycle.deliveryDate);
  notice.querySelector('[data-delivery-cutoff]').textContent='Order by '+formatDeliveryDate(cycle.cutoffDate)+', 11:59 PM IST';
 }}
 update();setInterval(update,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
})();
