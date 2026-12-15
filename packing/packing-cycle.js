'use strict';
// Packing positions are separate from permanent order/bill IDs and reset per delivery date.
((root)=>{
 function numbered(orders){
  const positions=new Map(),counters=new Map();
  const sorted=orders.filter(o=>o.orderChannel!=='Manual'&&/^\d{4}-\d{2}-\d{2}$/.test(o.deliveryDate||'')).slice().sort((a,b)=>String(a.at||'').localeCompare(String(b.at||''))||a.id.localeCompare(b.id,undefined,{numeric:true}));
  // Keep delivered/cancelled positions reserved so completing an order never renumbers others.
  for(const o of sorted){const n=(counters.get(o.deliveryDate)||0)+1;counters.set(o.deliveryDate,n);positions.set(o.id,n);}
  return orders.map(o=>({...o,packingNumber:positions.get(o.id)||null}));
 }
 function defaultDate(dates,now=new Date()){
  const india=new Date(now.getTime()+330*60000),today=india.toISOString().slice(0,10),delivery=new Date(india);delivery.setUTCHours(0,0,0,0);while(![0,3].includes(delivery.getUTCDay()))delivery.setUTCDate(delivery.getUTCDate()+1);
  const target=delivery.toISOString().slice(0,10),sorted=dates.slice().sort();return sorted.includes(target)?target:sorted.find(d=>d>=today)||sorted.at(-1)||'';
 }
 function visibleOrders(orders,{date='',state='',query=''}={}){const q=query.trim().toLowerCase();return orders.filter(o=>!/^cancelled$|^canceled$/i.test(o.state)&&(!date||o.deliveryDate===date)&&(!state||o.state===state)&&(!q||(o.id+' '+o.name).toLowerCase().includes(q)));}
 const api={numbered,defaultDate,visibleOrders};if(typeof module!=='undefined')module.exports=api;root.MFBPackingCycle=api;
})(globalThis);
