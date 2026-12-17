// Read-only harvest demand from website and phone order journal. No wallet/order mutations.
function farmConsolidation_(data,email) {
  requireStaff_(email);
  if (data.productPicker === true) {
    const access = teamAccessFor_(email);
    if (!access.owner && !access.menus.includes('consolidation')) throw Error('Farm consolidation access required');
    return farmOrderProducts_();
  }
  const dates = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
  const allOrders=flowOrders_(flowEvents_());
  const pending=allOrders.filter(o=>o.orderChannel!=='Manual'&&(['Confirmed','Opened','Packed'].includes(o.state)||(data.includeDelivered===true&&o.state==='Delivered')));
  const deliveryDates=[...new Set(pending.map(o=>o.deliveryDate).filter(dates))].sort();
  let from=String(data.from||''),to=String(data.to||'');
  // Include overdue pending deliveries too; never silently hide unfinished orders.
  if(data.autoDate===true&&deliveryDates.length)from=to=deliveryDates[0];
  if(!dates(from)||!dates(to)||from>to)throw new Error('Select a valid delivery date range');
  const orders=pending.filter(o=>o.deliveryDate>=from&&o.deliveryDate<=to);
  const roster=allOrders.filter(o=>o.orderChannel!=='Manual'&&o.deliveryDate>=from&&o.deliveryDate<=to&&(orders.some(a=>a.id===o.id)||/^(cancelled|canceled)$/i.test(o.state)));
  const totals=new Map();
  for(const order of orders)for(const line of order.lines) {
    if(order.draft?.find(d=>d.lineId===line.lineId)?.skipped)continue;
    const normalized=normalize_(line.ordered,line.unit),qty=normalized.quantity;
    if(!Number.isFinite(qty)||qty<=0)throw new Error('Invalid ordered quantity in '+order.id);
    const key=JSON.stringify([line.product,normalized.unit]);
    if(!totals.has(key))totals.set(key,{key,product:line.product,name:line.name,unit:normalized.unit,micro:0,orders:new Set(),allocations:new Map()});
    const row=totals.get(key);row.micro+=Math.round(qty*1000000);row.orders.add(order.id);row.allocations.set(order.id,(row.allocations.get(order.id)||0)+Math.round(qty*1000000));
  }
  let farms=[],farmWarning='';
  try {farms=farms_();}catch(error){farmWarning='Farm list unavailable. Enter the farm name manually or check the FARM master sheet.';}
  return {selectionVersion:1,orders:roster.map(o=>({id:o.id,name:o.name||'Name not recorded',deliveryDate:o.deliveryDate,status:o.state,at:o.at||''})),from,to,deliveryDates,orderCount:orders.length,farms,farmWarning,items:[...totals.values()].map(row=>({key:row.key,product:row.product,name:row.name,unit:row.unit,quantity:row.micro/1000000,orderCount:row.orders.size,allocations:[...row.allocations].map(([orderId,micro])=>({orderId,quantity:micro/1000000}))})).sort((a,b)=>a.name.localeCompare(b.name)||a.unit.localeCompare(b.unit))};
}

function farmOrderProducts_() {
  const rows = rows_(productId_(), 'Products_3.0');
  const products = new Map();
  for (const row of rows) {
    if (row.Row_Type !== 'PRODUCT' || !yes_(row.India) || !row.handleId || !row.name) continue;
    const product = String(row.handleId);
    products.set(product, {product, name: String(row.name), tamil: String(row.Tanglish || ''), active: yes_(row.Active)});
  }
  const items = new Map();
  for (const row of rows) {
    if (row.Row_Type !== 'VARIANT' || (row.India !== '' && row.India != null && !yes_(row.India))) continue;
    const product = products.get(String(row.Parent_Handle));
    if (!product) continue;
    const unit = normalize_(1, String(row.UOM).toLowerCase() === 'ml' ? 'mL' : row.UOM).unit;
    if (!['kg', 'L', 'pcs', 'bunch'].includes(unit)) continue;
    items.set(JSON.stringify([product.product, unit]), {...product, unit});
  }
  return [...items.values()].sort((a, b) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit));
}
