// Append-only physical inventory. Orders/bills/Coins are never mutated here.
const STOCK_HEADERS=['Event_ID','Request_ID','Recorded_At','Actor','Date','Product_ID','Name_JSON','Unit','Type','Quantity','Reference_JSON','Reason_JSON'];
const STOCK_TYPES=['Opening','Farm order','Received','Dispatched','Wastage','Adjustment','Count','Billed','Sort','Usable used','Sent to soil','Reclassify'];
function stockDay_(v){if(Object.prototype.toString.call(v)==='[object Date]')return stockDateIST_(v);const s=String(v||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)throw Error('Choose a valid date');return s;}
function stockMicro_(v){if(v===''||v===null||v===undefined||typeof v==='boolean')throw Error('Enter a quantity');const n=Number(v),m=Math.round(n*1e6);if(!Number.isFinite(n)||!Number.isSafeInteger(m)||Math.abs(n-m/1e6)>1e-9||Math.abs(n)>1000000)throw Error('Quantity must have at most six decimal places and be within 1000000');return m;}
function stockRows_(){const s=flowBook_().getSheetByName('Warehouse_Stock_Ledger');if(!s)return [];if(flowHeaders_(s).join('|')!==STOCK_HEADERS.join('|'))throw Error('Warehouse stock ledger headers need owner attention');return rows_(properties_().getProperty('MEMBER_PROFILE_SHEET_ID'),'Warehouse_Stock_Ledger').map(r=>({id:String(r.Event_ID),key:String(r.Request_ID),at:Object.prototype.toString.call(r.Recorded_At)==='[object Date]'?r.Recorded_At.toISOString():String(r.Recorded_At),actor:String(r.Actor),date:stockDay_(r.Date),product:String(r.Product_ID),name:JSON.parse(r.Name_JSON),unit:String(r.Unit),type:String(r.Type),quantity:Number(r.Quantity),...stockReference_(JSON.parse(r.Reference_JSON)),reason:JSON.parse(r.Reason_JSON)}));}
function stockKey_(r){return JSON.stringify([r.product,r.unit]);}
function stockDelta_(r){const q=stockMicro_(r.quantity);return ['Opening','Received','Adjustment'].includes(r.type)?q:['Dispatched','Wastage','Billed','Usable used','Sent to soil'].includes(r.type)?-q:0;}
function stockPlan_(events,orders,catalog,from,to){
 stockDay_(from);stockDay_(to);if(from>to)throw Error('From must be before To');
 const products=new Map(),items=new Map(),seen=new Set();
 function ensure(product,name,unit){const k=JSON.stringify([String(product),unit]);if(!items.has(k))items.set(k,{key:k,product:String(product),name:String(name),unit,customerOrdered:0,farmOrdered:0,opening:0,received:0,dispatched:0,wastage:0,adjustments:0,inStock:null,physicalCount:null,countDate:'',difference:null,established:false,review:[],balance:0,countIndex:-1,lastMove:-1});return items.get(k);}
 for(const p of catalog)for(const v of p.variants||[]){const n=normalize_(1,v.unit);if(['kg','L','pcs','bunch'].includes(n.unit)){const i=ensure(p.id,p.name,n.unit);products.set(i.key,{key:i.key,product:i.product,name:i.name,unit:i.unit});}}
 const sorted=events.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.at.localeCompare(b.at)||a.id.localeCompare(b.id));
 for(const [index,e]of sorted.entries()){
  if(seen.has(e.id))throw Error('Duplicate stock event ID; owner review needed');seen.add(e.id);if(!STOCK_TYPES.includes(e.type)||!['kg','L','pcs','bunch'].includes(e.unit))throw Error('Invalid stock ledger row');stockMicro_(e.quantity);
  const r=ensure(e.product,e.name,e.unit);products.set(r.key,{key:r.key,product:r.product,name:r.name,unit:r.unit});if(e.date>to)continue;
  if(e.type==='Opening'){if(r.established)throw Error('Duplicate stock opening; owner review needed');r.established=true;}
  const delta=stockDelta_(e);r.balance+=delta;
  if(e.type==='Opening'||['Received','Dispatched','Wastage','Adjustment','Billed','Usable used','Sent to soil'].includes(e.type))r.lastMove=index;
  if(e.date<from){r.opening+=delta;continue;}
  if(e.type==='Opening')r.opening+=delta;
  if(e.type==='Farm order')r.farmOrdered+=stockMicro_(e.quantity);
  if(e.type==='Received')r.received+=delta;
  if(['Dispatched','Billed'].includes(e.type))r.dispatched-=delta;
  if(e.type==='Wastage')r.wastage-=delta;
  if(e.type==='Adjustment')r.adjustments+=delta;
  if(e.type==='Count'){r.physicalCount=stockMicro_(e.quantity);r.countDate=e.date;r.countIndex=index;}
 }
 for(const o of orders){if(!['Confirmed','Opened','Packed','Delivered'].includes(o.state)||o.deliveryDate<from||o.deliveryDate>to)continue;for(const l of o.lines){if(o.draft?.find(d=>d.lineId===l.lineId)?.skipped)continue;const n=normalize_(l.ordered,l.unit);ensure(l.product,l.name,n.unit).customerOrdered+=stockMicro_(n.quantity);}}
 for(const r of items.values()){
  products.set(r.key,{key:r.key,product:r.product,name:r.name,unit:r.unit});
  if(r.established){r.inStock=r.balance;if(r.balance<0)r.review.push('Negative stock');}else r.review.push('Opening not established');
  if(r.physicalCount!==null&&r.established&&r.countIndex>r.lastMove)r.difference=r.physicalCount-r.balance;
  else if(r.physicalCount!==null)r.review.push('Count predates a later movement, or opening missing');
  if(r.difference)r.review.push('Physical difference');
  for(const k of ['opening','received','dispatched','wastage','adjustments','farmOrdered','customerOrdered','inStock','physicalCount','difference'])if(r[k]!==null)r[k]/=1e6;
  delete r.balance;delete r.countIndex;delete r.lastMove;
 }
 return {from,to,products:[...products.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.unit.localeCompare(b.unit)),items:[...items.values()].filter(r=>r.established||r.customerOrdered||r.farmOrdered||r.physicalCount!==null||r.received||r.dispatched||r.wastage||r.adjustments).sort((a,b)=>a.name.localeCompare(b.name)||a.unit.localeCompare(b.unit)),history:sorted.filter(e=>e.date>=from&&e.date<=to)};
}
function stockRecordPlan_(d,events,products,today,email,sortingEvents=events){
 const metadata=stockSortingInput_(d);if(metadata.sorting)d={...d,quantity:Object.values(metadata.sorting).reduce((sum,q)=>sum+stockMicro_(q),0)/1e6};
 const e={key:text_(d.requestId,100),date:stockDay_(d.date),product:text_(d.product,160),unit:text_(d.unit,10),type:text_(d.type,30),quantity:stockMicro_(d.quantity)/1e6,reference:String(d.reference||'').trim(),reason:text_(d.reason,500),actor:email,...metadata};
 if(!/^[A-Za-z0-9_-]{8,100}$/.test(e.key)||/^[=+@-]/.test(e.product)||(!STOCK_TYPES.includes(e.type)||e.type==='Billed')||!products.some(p=>p.product===e.product&&p.unit===e.unit)||e.reference.length>160)throw Error('Invalid product, movement or request');
 if(['pcs','bunch'].includes(e.unit)&&['Sort','Reclassify','Usable used','Sent to soil'].includes(e.type)&&(e.quantity%1||e.sorting&&Object.values(e.sorting).some(q=>q%1)))throw Error('Use whole pieces or bunches when sorting or moving count products');
 if(e.date>today&&e.type!=='Farm order')throw Error('Stock dates cannot be in the future');
 if(e.quantity<0&&e.type!=='Adjustment'||e.quantity===0&&!['Opening','Count'].includes(e.type))throw Error('Use positive quantities; only adjustments may be negative');
 if(e.type==='Received'&&!e.reference)throw Error('Enter a unique receipt or delivery-note reference');
 if(e.type==='Dispatched'&&!e.reference)throw Error('Enter a delivery order or dispatch ticket reference');
 e.name=products.find(p=>p.product===e.product&&p.unit===e.unit).name;
 if(d.farmOrder)e.farmOrder=String(d.farmOrder);
 const prior=events.find(x=>x.key===e.key);if(prior){for(const k of ['actor','date','product','unit','type','quantity','reference','reason','farmOrder','sorting','bucket','fromBucket','toBucket'])if(JSON.stringify(prior[k])!==JSON.stringify(e[k]))throw Error('This request was already saved with different details');return {prior};}
 if(e.type==='Dispatched'&&/^BILL-|^MFB-#/i.test(e.reference))throw Error('Final bills deduct stock automatically. Use a separate non-bill dispatch reference.');
 if(d.farmOrder){const source=events.find(x=>x.id===d.farmOrder&&x.type==='Farm order'&&x.product===e.product&&x.unit===e.unit);if(e.type!=='Received'||!source)throw Error('Choose a valid saved farm order line');e.farmOrder=source.id;if(e.reference===source.reference||e.reference===source.reference+' /')throw Error('Add the receipt or delivery-note number after the farm order reference');const received=events.filter(x=>x.type==='Received'&&x.farmOrder===source.id).reduce((sum,x)=>sum+stockMicro_(x.quantity),0);if(received+stockMicro_(e.quantity)>stockMicro_(source.quantity))throw Error('Received quantity exceeds the remaining farm order. Record excess as a separate receipt with a reason.');}
 stockSortingValidate_(e,sortingEvents);
 const same=events.filter(x=>stockKey_(x)===stockKey_(e)),opening=same.find(x=>x.type==='Opening');
 if(e.type==='Opening'){if(opening)throw Error('Opening already exists; use an adjustment with a reason');if(same.some(x=>x.type!=='Farm order'&&x.date<e.date))throw Error('Opening cannot follow earlier inventory entries');}
 else if(e.type!=='Farm order'&&(!opening||e.date<opening.date))throw Error('Record the opening balance on or before this movement first');
 if(e.reference&&events.some(x=>stockKey_(x)===stockKey_(e)&&x.type===e.type&&x.reference===e.reference))throw Error('This product and movement reference already exists; check history before adding it again');
 return {event:e};
}
function warehouseStockAction_(action,d,email){
 requireStaff_(email);const access=teamAccessFor_(email);if(!access.owner&&!access.menus.includes('warehouse'))throw Error('Warehouse access required');
 const from=stockDay_(d.from),to=stockDay_(d.to);if(from>to)throw Error('Choose a valid date range');
 const read=()=>{const events=stockRows_(),orders=flowOrders_(flowEvents_()),all=events.concat(stockSales_(orders,events)),report=stockPlan_(all,orders,catalog_(),from,to);return {...stockSortingReport_(report,all),farmOrders:stockFarmOrders_(events,from,to),weekly:stockWeekly_(all,to),stockVersion:3};};
 if(action==='warehouseStocks')return {...read(),preparedBy:email};
 const lock=LockService.getScriptLock();lock.waitLock(20000);try{
  requestClearRows_();const events=stockRows_(),all=events.concat(stockSales_(flowOrders_(flowEvents_()),events)),plan=stockRecordPlan_(d,events,read().products,Utilities.formatDate(new Date(),'Asia/Kolkata','yyyy-MM-dd'),email,all);
  if(plan.prior)return {saved:true,event:plan.prior};
  const e={...plan.event,id:Utilities.getUuid(),at:new Date().toISOString()};let s=flowBook_().getSheetByName('Warehouse_Stock_Ledger');
  if(!s){s=flowBook_().insertSheet('Warehouse_Stock_Ledger');s.getRange(1,1,1,STOCK_HEADERS.length).setValues([STOCK_HEADERS]);s.setFrozenRows(1);}
  const row=s.getLastRow()+1;if(row>s.getMaxRows())s.insertRowsAfter(s.getMaxRows(),100);
  s.getRange(row,1,1,STOCK_HEADERS.length).setValues([stockEventRow_(e)]);SpreadsheetApp.flush();requestClearRows_();return {saved:true,event:e};
 }finally{lock.releaseLock();}
}

function stockReference_(v){if(typeof v==='string')return {reference:v};const result={reference:String(v.text||'')};for(const key of ['farmOrder','sorting','bucket','fromBucket','toBucket'])if(v[key]!==undefined&&v[key]!=='')result[key]=v[key];return result;}
function stockEventRow_(e){const ref={text:e.reference};for(const key of ['farmOrder','sorting','bucket','fromBucket','toBucket'])if(e[key]!==undefined)ref[key]=e[key];return [e.id,e.key,e.at,e.actor,e.date,e.product,JSON.stringify(e.name),e.unit,e.type,e.quantity,JSON.stringify(Object.keys(ref).length>1?ref:e.reference),JSON.stringify(e.reason)];}
function stockDateIST_(at){const d=new Date(at);if(!Number.isFinite(d.getTime()))throw Error('Invalid bill timestamp');return Utilities.formatDate(d,'Asia/Kolkata','yyyy-MM-dd');}
// Derived from final bills, never written back to billing, Coins or the stock ledger.
function stockSales_(orders,events){
 const result=[];
 for(const o of orders){if(!o.bill)continue;const versions=[o.originalBill||o.bill,...(o.billCorrections||[])];let previous=new Map();
  versions.forEach((bill,version)=>{const current=new Map(),date=stockDateIST_(bill.at);
   for(const l of bill.lines){const line=o.lines.find(x=>x.lineId===l.lineId);if(!line)throw Error('Billed product missing in '+o.id);const n=normalize_(l.skipped?0:l.actual,line.unit),quantity=stockMicro_(n.quantity);current.set(l.lineId,{line,unit:n.unit,quantity});}
   const keys=new Set([...previous.keys(),...current.keys()]);for(const key of keys){const row=current.get(key)||previous.get(key),delta=(current.get(key)?.quantity||0)-(previous.get(key)?.quantity||0);if(!delta)continue;
    const opening=events.find(x=>x.type==='Opening'&&String(x.product)===String(row.line.product)&&x.unit===row.unit);
    if(opening&&(date<opening.date||(date===opening.date&&bill.at<=opening.at)))continue;
    result.push({id:'AUTO:'+o.id+':'+version+':'+key,key:'AUTO:'+o.id+':'+version+':'+key,at:bill.at,actor:bill.actor||'Final billing',date,product:String(row.line.product),name:row.line.name,unit:row.unit,type:'Billed',quantity:delta/1e6,reference:o.bill.id||'BILL-'+o.id,reason:version?'Final bill quantity correction':'Actual quantity in final bill',automatic:true});
   }previous=current;
  });
 }return result;
}
function stockFarmOrders_(events,from,to){return events.filter(e=>e.type==='Farm order').map(e=>{const received=events.filter(r=>r.type==='Received'&&r.farmOrder===e.id&&r.date<=to).reduce((sum,r)=>sum+stockMicro_(r.quantity),0)/1e6;return {...e,received,remaining:(stockMicro_(e.quantity)-stockMicro_(received))/1e6};}).filter(e=>e.date<=to&&(e.date>=from||e.remaining>0));}
function stockFarmOrderPlan_(d,events,products,email,now){
 const key=text_(d.requestId,100);if(!/^[A-Za-z0-9_-]{8,100}$/.test(key))throw Error('Invalid request ID');const farm=text_(d.farm,120),date=stockDay_(d.pickupDate),time=String(d.pickupTime||'');if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Choose pickup time');
 if(!Array.isArray(d.items)||!d.items.length||d.items.length>150)throw Error('Select 1–150 farm order items');
 const reference='FO-'+key,seen=new Set(),rows=d.items.map((item,i)=>{const product=String(item.product),unit=String(item.unit),p=products.find(p=>p.product===product&&p.unit===unit),quantity=stockMicro_(item.quantity)/1e6,k=JSON.stringify([product,unit]);if(!p||/^[=+@-]/.test(product)||seen.has(k)||quantity<=0)throw Error('Check farm order products, units and quantities');seen.add(k);return {id:reference+':'+i,key:key+':'+i,at:now,actor:email,date,product,name:p.name,unit,type:'Farm order',quantity,reference,reason:'Farm: '+farm+' · Pickup '+date+' '+time};});
 const prior=events.filter(e=>e.reference===reference);if(prior.length){if(prior.length!==rows.length||prior.some((e,i)=>['actor','date','product','unit','quantity','reason','key'].some(k=>e[k]!==rows[i][k])))throw Error('This farm order request was saved with different details');return {prior,reference};}
 return {rows,reference};
}
function stockSaveFarmOrder_(d,email){
 requireStaff_(email);const access=teamAccessFor_(email);if(!access.owner&&!access.menus.includes('consolidation'))throw Error('Farm consolidation access required');
 const lock=LockService.getScriptLock();lock.waitLock(20000);try{requestClearRows_();const events=stockRows_(),products=stockPlan_([],[],catalog_(),'2000-01-01','2100-01-01').products,plan=stockFarmOrderPlan_(d,events,products,email,new Date().toISOString());if(plan.prior)return {saved:true,reference:plan.reference};
  let s=flowBook_().getSheetByName('Warehouse_Stock_Ledger');if(!s){s=flowBook_().insertSheet('Warehouse_Stock_Ledger');s.getRange(1,1,1,STOCK_HEADERS.length).setValues([STOCK_HEADERS]);s.setFrozenRows(1);}const start=s.getLastRow()+1,extra=start+plan.rows.length-1-s.getMaxRows();if(extra>0)s.insertRowsAfter(s.getMaxRows(),extra);s.getRange(start,1,plan.rows.length,STOCK_HEADERS.length).setValues(plan.rows.map(stockEventRow_));SpreadsheetApp.flush();requestClearRows_();return {saved:true,reference:plan.reference};
 }finally{lock.releaseLock();}
}

const STOCK_BUCKETS=['unsorted','sellable','usable','recycle'];
function stockSortingInput_(d){
 const out={};if(d.type==='Sort'){const parts=d.sorting||{};out.sorting={};for(const key of ['sellable','usable','recycle']){const micro=stockMicro_(parts[key]);if(micro<0)throw Error('Sorting quantities cannot be negative');out.sorting[key]=micro/1e6;}const total=Object.values(out.sorting).reduce((sum,q)=>sum+stockMicro_(q),0);if(total<=0||total>1e12)throw Error('Enter a positive sorting total within 1000000');}
 if(d.type==='Reclassify'){out.fromBucket=String(d.fromBucket||'');out.toBucket=String(d.toBucket||'');if(!STOCK_BUCKETS.includes(out.fromBucket)||!STOCK_BUCKETS.includes(out.toBucket)||out.fromBucket===out.toBucket)throw Error('Choose two different stock categories');}
 if(d.type==='Adjustment'&&d.bucket){out.bucket=String(d.bucket);if(!STOCK_BUCKETS.includes(out.bucket))throw Error('Choose an adjustment category');}
 return out;
}
function stockBucketPlan_(events,to){
 const items=new Map();for(const e of events.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.at.localeCompare(b.at)||a.id.localeCompare(b.id))){if(e.date>to)continue;const key=stockKey_(e);if(!items.has(key))items.set(key,{unsorted:0,sellable:0,usable:0,recycle:0,established:false});const b=items.get(key),q=stockMicro_(e.quantity);
  if(e.type==='Opening'){b.established=true;b.unsorted+=q;}
  else if(e.type==='Received')b.unsorted+=q;
  else if(e.type==='Adjustment')b[e.bucket||'unsorted']+=q;
  else if(['Billed','Dispatched','Wastage'].includes(e.type))b.sellable-=q;
  else if(e.type==='Sort'){const meta=stockSortingInput_(e).sorting,total=Object.values(meta).reduce((sum,n)=>sum+stockMicro_(n),0);if(total!==q)throw Error('Sorting ledger quantities conflict');b.unsorted-=q;for(const bucket of ['sellable','usable','recycle'])b[bucket]+=stockMicro_(meta[bucket]);}
  else if(e.type==='Reclassify'){stockSortingInput_(e);b[e.fromBucket]-=q;b[e.toBucket]+=q;}
  else if(e.type==='Usable used')b.usable-=q;
  else if(e.type==='Sent to soil')b.recycle-=q;
 }return items;
}
function stockSortingValidate_(e,events){
 if(!['Sort','Reclassify','Usable used','Sent to soil'].includes(e.type))return;if(!e.reference)throw Error('Enter a sorting batch, use record or soil-transfer reference');
 // Check the balance on the movement date AND all later dates: a backdated entry must not spend stock already used later.
 const same=events.filter(x=>stockKey_(x)===stockKey_(e)),q=stockMicro_(e.quantity),key=stockKey_(e),source=e.type==='Sort'?'unsorted':e.type==='Usable used'?'usable':e.type==='Sent to soil'?'recycle':e.fromBucket;
 const dates=[...new Set([e.date,...same.filter(x=>x.date>=e.date).map(x=>x.date)])].sort();for(const date of dates){const b=stockBucketPlan_(same,date).get(key);if(!b?.established)throw Error('Record an opening balance before sorting or moving stock');if(b[source]<q)throw Error('Quantity exceeds available '+source+' stock on '+date+'. Check history, dates and earlier movements.');}
}
function stockSortingReport_(report,events){
 const buckets=stockBucketPlan_(events,report.to),period=events.filter(e=>e.date>=report.from&&e.date<=report.to);
 return {...report,items:report.items.map(row=>{const b=buckets.get(row.key)||{unsorted:0,sellable:0,usable:0,recycle:0},flow={sortedSellable:0,sortedUsable:0,sortedRecycle:0,billed:0,usableUsed:0,sentToSoil:0,otherDispatch:0};for(const e of period.filter(e=>stockKey_(e)===row.key)){if(e.type==='Sort'){for(const key of ['sellable','usable','recycle'])flow['sorted'+key[0].toUpperCase()+key.slice(1)]+=stockMicro_(e.sorting[key]);}if(e.type==='Billed')flow.billed+=stockMicro_(e.quantity);if(e.type==='Dispatched')flow.otherDispatch+=stockMicro_(e.quantity);if(e.type==='Usable used')flow.usableUsed+=stockMicro_(e.quantity);if(e.type==='Sent to soil')flow.sentToSoil+=stockMicro_(e.quantity);}
  const review=row.review.slice();if(row.established){if(b.unsorted>0)review.push('Received/opening stock not fully sorted');if(b.sellable<0)review.push('Billed/removed sellable quantity exceeds classification; finish sorting or review bills');if(b.usable<0||b.recycle<0||b.unsorted<0)review.push('Category balance needs review');const sum=(b.unsorted+b.sellable+b.usable+b.recycle)/1e6;if(Math.abs(sum-row.inStock)>1e-6)throw Error('Stock category totals do not match inventory');}
  for(const key of Object.keys(flow))flow[key]/=1e6;
  return {...row,...flow,sortingPending:row.established?b.unsorted/1e6:null,sellableRemaining:row.established?b.sellable/1e6:null,usableRemaining:row.established?b.usable/1e6:null,recycleRemaining:row.established?b.recycle/1e6:null,review};})};
}
function stockWeekly_(events,to){
 const end=new Date(stockDay_(to)+'T00:00:00Z'),monday=new Date(end);monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));const weeks=[];
 for(let w=3;w>=0;w--){const start=new Date(monday);start.setUTCDate(start.getUTCDate()-w*7);const finish=new Date(start);finish.setUTCDate(finish.getUTCDate()+6);const from=start.toISOString().slice(0,10),until=finish.toISOString().slice(0,10),units=new Map();for(const e of events){if(e.date<from||e.date>until||e.date>to||!['Received','Billed','Usable used','Sent to soil'].includes(e.type))continue;if(!units.has(e.unit))units.set(e.unit,{unit:e.unit,received:0,billed:0,usableUsed:0,sentToSoil:0});const r=units.get(e.unit),field={'Received':'received','Billed':'billed','Usable used':'usableUsed','Sent to soil':'sentToSoil'}[e.type];r[field]+=stockMicro_(e.quantity);}for(const r of units.values())for(const f of ['received','billed','usableUsed','sentToSoil'])r[f]/=1e6;weeks.push({from,to:until,through:until>to?to:until,units:[...units.values()]});}return weeks;
}
