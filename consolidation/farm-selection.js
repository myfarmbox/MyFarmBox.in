(function(root){
 function select(data,ids){
  const orders=data.orders.filter(o=>ids.has(o.id)&&!/^(cancelled|canceled)$/i.test(o.status)),allowed=new Set(orders.map(o=>o.id));
  const items=data.items.map(item=>{const allocations=item.allocations.filter(a=>allowed.has(a.orderId));return {...item,quantity:allocations.reduce((s,a)=>s+Math.round(a.quantity*1e6),0)/1e6,orderCount:new Set(allocations.map(a=>a.orderId)).size};}).filter(i=>i.orderCount>0);
  return {...data,orders,orderCount:orders.length,items};
 }
 if(typeof module!=='undefined')module.exports={select};else root.MFBFarmSelection={select};
})(typeof window!=='undefined'?window:globalThis);
