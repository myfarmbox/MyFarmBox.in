// Read-only member-facing detail for the existing staff-only Bill Payments response.
function billSharingDetails_(o){
 if(!o.bill||o.cancellation||o.state==='Cancelled')return null;
 const number=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
 return {
  orderTotal:number(o.total),billTotal:number(o.bill.total),version:o.bill.version||1,
  refundTotal:(o.refunds||[]).reduce((sum,r)=>sum+(number(r.amount)||0),0),
  items:(o.lines||[]).map(l=>{
   const packed=(o.packed||[]).find(p=>p.lineId===l.lineId),billed=(o.bill.lines||[]).find(p=>p.lineId===l.lineId);
   return {lineId:l.lineId,name:l.name,label:l.label||'',preparation:l.preparation||'None',unit:l.unit,
    ordered:number(l.ordered),received:null,packed:packed?number(packed.actual):null,billed:billed?number(billed.actual):null,
    value:billed?number(billed.value):null,skipped:Boolean(billed?.skipped),addOn:Boolean(packed?.addOn??l.addOn)};
  })
 };
}
