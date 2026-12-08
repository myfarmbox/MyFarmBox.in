'use strict';
(()=>{
 const clean=value=>String(value??'').replace(/[\r\n]+/g,' ').trim();
 const qty=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:6}).format(n);
 function day(value){const at=new Date(String(value)+'T12:00:00+05:30');return Number.isFinite(at.getTime())?new Intl.DateTimeFormat('en-IN',{weekday:'long',day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(at):clean(value);}
 function message(data,includeDelivered=false){
  const lines=['*MyFarmBox | Warehouse*','Consolidation from: '+day(data.from),'To: '+day(data.to),'Total orders: '+data.orderCount+(includeDelivered?' · Includes delivered orders':''),''];
  if(Array.isArray(data.orders)){lines.push('*Orders included*');for(const order of data.orders)lines.push(clean(order.id)+' | '+clean(order.name)+' | '+day(order.deliveryDate));lines.push('');}else lines.push('Order names unavailable: update Warehouse backend.','');
  for(const group of data.groups||[]){if(!group.items?.length)continue;lines.push('------------------------','*'+clean(group.name)+'*');for(const item of group.items){lines.push('- '+clean(item.name)+(item.label?' ('+clean(item.label)+')':'')+': '+qty(item.quantity)+' '+clean(item.unit)+' | '+qty(item.packs)+' packs | '+item.orderCount+' orders');if(item.orderIds?.length)lines.push('  Orders: '+item.orderIds.map(clean).join(', '));}lines.push('');}
  lines.push('Ordered demand; skipped items excluded.','Chopped includes peeling; do not count it again.');
  return lines.join('\n');
 }
 if(typeof module!=='undefined')module.exports={message,day};
 if(typeof window!=='undefined')window.MFBWarehouseShare={message,day};
})();
