'use strict';
(() => {
 const offset=330*60000;
 function nextCycle(now=new Date()){
  const india=new Date(now.getTime()+offset);
  for(let day=0;day<8;day++){
   const cutoff=new Date(india);cutoff.setUTCDate(cutoff.getUTCDate()+day);cutoff.setUTCHours(20,30,0,0);
   const weekday=cutoff.getUTCDay();
   if((weekday===1||weekday===4)&&cutoff>india){const delivery=new Date(cutoff);delivery.setUTCDate(delivery.getUTCDate()+(weekday===1?2:3));return {deliveryDate:delivery.toISOString().slice(0,10),cutoffDate:cutoff.toISOString().slice(0,10)};}
  }
  throw Error('Unable to calculate delivery');
 }
 function formatDeliveryDate(value){return new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',weekday:'long',day:'numeric',month:'short'}).format(new Date(value+'T12:00:00+05:30'));}
 if(typeof module!=='undefined')module.exports={nextCycle,formatDeliveryDate};
 if(typeof window!=='undefined')window.MFBDeliverySchedule={nextCycle,formatDeliveryDate};
 if(typeof document==='undefined')return;
 function update(){const cycle=nextCycle();for(const notice of document.querySelectorAll('[data-delivery-notice]')){
  notice.querySelector('[data-delivery-date]').textContent=(notice.dataset.deliveryNotice==='cart'?'Your delivery: ':'Next delivery: ')+formatDeliveryDate(cycle.deliveryDate);
  notice.querySelector('[data-delivery-cutoff]').textContent='Order before '+formatDeliveryDate(cycle.cutoffDate)+', 7 PM IST';
 }}
 update();setInterval(update,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
})();

