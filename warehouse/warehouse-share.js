'use strict';
(()=>{
 const clean=value=>String(value??'').replace(/[\r\n]+/g,' ').trim();
 const qty=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:6}).format(n);
 function day(value){const at=new Date(String(value)+'T12:00:00+05:30');return Number.isFinite(at.getTime())?new Intl.DateTimeFormat('en-IN',{weekday:'long',day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(at):clean(value);}
 function timestamp(value){const at=new Date(value);return Number.isFinite(at.getTime())?new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true,timeZone:'Asia/Kolkata'}).format(at)+' IST':'';}
 function select(data,selectedIds){
  const orders=data.orders.filter(o=>selectedIds.has(o.id)),allowed=new Set(orders.map(o=>o.id));
  const groups=data.groups.map(group=>{const products=new Map();
   for(const item of group.items){const allocations=item.allocations.filter(a=>allowed.has(a.orderId));if(!allocations.length)continue;
    const key=JSON.stringify([item.product,item.unit]);
    if(!products.has(key))products.set(key,{name:item.name,product:item.product,category:item.category||item.collection||'',unit:item.unit,micro:0,breakdown:[],orders:new Set()});
    const product=products.get(key),micro=allocations.reduce((sum,a)=>sum+Math.round(a.quantity*1000000),0),packs=allocations.reduce((sum,a)=>sum+a.packs,0),ids=[...new Set(allocations.map(a=>a.orderId))];
    product.micro+=micro;ids.forEach(id=>product.orders.add(id));product.breakdown.push({label:item.label||'Standard pack',cleaning:group.name==='Cleaning',quantity:micro/1000000,unit:item.unit,packs,orderCount:ids.length,orderIds:ids});
   }
   return {name:group.name,items:[...products.values()].map(p=>({name:p.name,product:p.product,category:p.category,unit:p.unit,quantity:p.micro/1000000,breakdown:p.breakdown,orderIds:[...p.orders].sort(),orderCount:p.orders.size}))};
  });return {...data,orders,orderCount:orders.length,groups};
 }
 function groupTotal(group){
  const units=new Map();for(const item of group.items||[]){const unit=clean(item.unit);units.set(unit,(units.get(unit)||0)+Math.round(item.quantity*1000000));}
  const priority=['kg','L','pcs','bunch'];return [...units].sort(([a],[b])=>{const x=priority.indexOf(a),y=priority.indexOf(b);return (x<0?99:x)-(y<0?99:y)||a.localeCompare(b);}).map(([unit,micro])=>qty(micro/1000000)+(unit?' '+unit:'')).join(' + ')||'0';
 }
 function cleaningLabel(label){const value=clean(label);if(/^(?:cleaned[\s–—-]*)?with\s+stem$/i.test(value))return 'Cleaned with stem';if(/^(?:cleaned[\s–—-]*)?without\s+stem$/i.test(value))return 'Cleaned without stem';return value;}
 function packLine(pack){return (pack.cleaning?cleaningLabel(pack.label):clean(pack.label))+' × '+qty(pack.packs)+' '+(pack.packs===1?'pack':'packs')+' in '+pack.orderCount+' '+(pack.orderCount===1?'order':'orders');}
 function message(data,includeDelivered=false){
  const lines=['*MyFarmBox | Warehouse*','Consolidation from: '+day(data.from),'To: '+day(data.to),'Total orders: '+data.orderCount+(includeDelivered?' · Includes delivered orders':''),''];
  if(data.generatedAt)lines.splice(1,0,'Consolidated on: '+timestamp(data.generatedAt));
  lines.push('*Orders included*');for(const order of data.orders)lines.push(clean(order.id)+' | '+clean(order.name)+' | '+day(order.deliveryDate));lines.push('');
  lines.push('*Group totals*');for(const group of data.groups)lines.push(clean(group.name)+' | '+groupTotal(group));lines.push('');
  for(const group of data.groups){if(!group.items.length)continue;lines.push('------------------------','*'+clean(group.name)+' | '+groupTotal(group)+'*');for(const item of group.items){lines.push('*'+clean(item.name)+' | '+qty(item.quantity)+' '+clean(item.unit)+'*');for(const pack of item.breakdown)lines.push(packLine(pack));lines.push('Orders: '+item.orderIds.map(clean).join(', '),'');}}
  lines.push('Ordered demand; unchecked orders and skipped items excluded.','Chopped includes peeling; do not count it again.');return lines.join('\n');
 }
 if(typeof module!=='undefined')module.exports={message,day,select,packLine,cleaningLabel,groupTotal,timestamp};
 if(typeof window!=='undefined')window.MFBWarehouseShare={message,day,select,packLine,cleaningLabel,groupTotal,timestamp};
})();
