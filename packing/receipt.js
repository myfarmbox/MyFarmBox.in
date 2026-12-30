'use strict';
window.MFBReceipt = (() => {
  const number = value => new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value/100);
  const signed = value => (value>0?'+':value<0?'−':'')+number(Math.abs(value));
  const qty = (value,unit) => new Intl.NumberFormat('en-IN',{maximumFractionDigits:6}).format(value)+' '+unit;
  function lineDetails(line){
    const rawVariant=String(line.label||line.variantLabel||'').trim(),legacy=rawVariant.match(/^(?:cleaned\s+)?(with|without)\s+stem$/i),variant=legacy?'Cleaned '+legacy[1].toLowerCase()+' stem':rawVariant,prep=typeof line.preparation==='string'?line.preparation.trim():'';
    const result=[];if(variant)result.push(variant);
    if(prep&&prep!=='None'&&!variant.toLowerCase().includes(prep.toLowerCase()))result.push(prep+(['Chopped','Shredded','Diced (Cubes)'].includes(prep)?' (includes peeling)':''));
    return result;
  }
  const css = `
@page { size:auto; margin:3mm; }
* { box-sizing:border-box; }
body { width:48mm; margin:0 auto; color:#000; background:#fff; font:11px/1.2 Arial,sans-serif; }
header,footer { text-align:center; }
.logo { width:14mm; height:14mm; object-fit:contain; display:block; margin:0 auto 3px; filter:grayscale(1) contrast(2); }
h1 { font-size:20px; line-height:1.1; margin:0 0 4px; }
h2 { font-size:12px; margin:0 0 4px; text-transform:uppercase; letter-spacing:.8px; }
p { margin:2px 0; overflow-wrap:anywhere; }
.order-identity { border-top:2px solid #000; border-bottom:2px solid #000; padding:4px 0; margin:4px 0; break-inside:avoid; }
.order-id { font-size:19px; line-height:1.2; font-weight:700; margin:0 0 4px; }
.member-name { font-size:18px; line-height:1.2; font-weight:700; margin:0; }
.delivery-date { border-top:1px solid #000; padding-top:3px; margin-top:3px; font-size:12px; font-weight:700; }
.delivery-address { text-align:left; padding:0; margin:4px 0; break-inside:avoid; }
.delivery-address p { font-size:12px; line-height:1.2; white-space:pre-line; margin:2px 0; }
.delivery-address .delivery-date { border-top:1px solid #000; padding-top:3px; margin-top:3px; font-weight:700; }
.date { font-size:9px; margin-bottom:4px; }
.item-detail { display:block; font-size:10px; font-weight:700; margin-top:0; }
table { border-collapse:collapse; width:100%; table-layout:fixed; margin-top:4px; }
th { font-size:9px; text-align:right; vertical-align:bottom; padding:3px 1px; border-top:1px solid #000; border-bottom:1px solid #000; }
th:first-child,td:first-child { text-align:left; }
td { font-size:10px; padding:3px 1px; text-align:right; vertical-align:top; border-bottom:1px dashed #000; overflow-wrap:anywhere; }
td:first-child { font-weight:700; font-size:11px; padding-right:4px; }
.packing-section td { text-align:left; border-top:2px solid #000; border-bottom:1px solid #000; padding:5px 1px 3px; text-transform:uppercase; font-size:10px; }
.skipped { display:block; font-size:9px; font-weight:400; }
.totals { margin:5px 0; }
.total-row { display:table; table-layout:fixed; width:100%; padding:2px 0; }
.total-row span { display:table-cell; vertical-align:top; }
.total-row span:first-child { width:68%; padding-right:4px; }
.total-row span:last-child { width:32%; text-align:right; font-weight:700; }
.total-final { font-weight:700; border-top:1px solid #000; padding-top:4px; margin-top:2px; }
.balance { font-weight:700; font-size:12px; border-block:1px solid #000; padding-block:4px; margin-top:3px; }
.balance-note { font-size:9px; text-align:right; margin-top:0; }
.payment-section { text-align:center; border-top:1px dashed #000; padding-top:4px; margin-top:5px; break-inside:avoid; }
.payment-qr { display:block; width:40mm; height:40mm; padding:3mm; background:#fff; margin:4px auto; image-rendering:pixelated; }
.payment-note { font-size:9px; }
footer { border-top:1px dashed #000; padding-top:4px; margin-top:5px; font-size:10px; break-inside:avoid; }
.receipt-end { height:5mm; display:block; }
.tagline { font-weight:700; }
.contact { font-size:8px; white-space:nowrap; margin-top:3px; }
@media print { body { -webkit-print-color-adjust:exact; print-color-adjust:exact; } tr { break-inside:avoid; } }
`;
  function paymentLink(order,config) {
    if(!order.bill||!Number.isSafeInteger(order.bill.total)||order.bill.total<=0)throw new Error('A positive final bill is required for payment QR');
    if(!config||!/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/.test(config.upiId)||!config.payee)throw new Error('The bill payment UPI details are unavailable. Refresh the desk after updating Apps Script.');
    const due=order.payment?order.payment.due:order.bill.total;
    if(!Number.isSafeInteger(due)||due<=0)throw Error('This bill has no remaining payment amount');
    const params={pa:config.upiId,pn:config.payee,am:(due/100).toFixed(2),cu:'INR',tn:'MFB bill '+order.id,tr:'BILL-'+order.id};
    return 'upi://pay?'+Object.entries(params).map(([key,value])=>key+'='+encodeURIComponent(value)).join('&');
  }
  function render(doc,order,{bill=true,logoUrl,paymentQr}={}) {
    doc.title=(bill?'Bill ':'Packing slip ')+order.id;
    const make=(tag,text,className)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
    const style=make('style',css);doc.head.append(style);doc.body.replaceChildren();
    const header=make('header');let logo=null;
    if(logoUrl){logo=make('img',undefined,'logo');logo.alt='MyFarmBox logo';logo.src=logoUrl;header.append(logo);}
    header.append(make('h1','MyFarmBox'),make('h2',bill?'Final bill':'Packing slip'));
    const identity=make('section',undefined,'order-identity');
    identity.append(make('p',order.id,'order-id'),make('p',order.name,'member-name'));header.append(identity);
    const delivery=make('section',undefined,'delivery-address');
    delivery.append(make('p',String(order.address||'').trim()||'Address not recorded'));
    if(order.phone)delivery.append(make('p',String(order.phone)));
    if(order.deliveryDate)delivery.append(make('p','Delivery '+order.deliveryDate,'delivery-date'));
    header.append(delivery);
    if(bill&&(order.bill?.version||1)>1)header.append(make('p','Corrected bill · Revision '+order.bill.version,'date'));
    if(order.bill?.at&&bill)header.append(make('p',new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(order.bill.at)),'date'));
    doc.body.append(header);
    const table=make('table'),colgroup=make('colgroup');
    for(const width of bill?['39%','20%','21%','20%']:['50%','25%','25%']){const col=make('col');col.style.width=width;colgroup.append(col);}table.append(colgroup);
    const thead=make('thead'),tr=make('tr');for(const label of bill?['Item','Order qty','Billed qty','Coins']:['Item','Order qty','Packed qty'])tr.append(make('th',label));thead.append(tr);table.append(thead);
    const tbody=make('tbody');
    const isAddOn=line=>Boolean((order.packed||[]).find(p=>p.lineId===line.lineId)?.addOn??(order.draft||[]).find(p=>p.lineId===line.lineId)?.addOn??line.addOn??false);
    const addOns=bill?[]:order.lines.filter(isAddOn),basket=bill?order.lines:order.lines.filter(line=>!isAddOn(line));
    const lines=addOns.length?[...addOns,...basket]:basket;
    for(const [index,line] of lines.entries()){
      if(addOns.length&&(index===0||index===addOns.length)){
        const section=make('tr',undefined,'packing-section'),cell=make('td',index===0?'Add-on items':'Basket items');cell.colSpan=3;section.append(cell);tbody.append(section);
      }
      const actual=(order.bill?.lines||order.packed||order.draft||[]).find(p=>p.lineId===line.lineId),row=make('tr'),name=make('td',line.name);
      for(const detail of lineDetails(line))name.append(make('small',detail,'item-detail'));
      if(bill&&actual?.preparationValue)name.append(make('small','Produce '+number(actual.produceValue)+' + Prep '+number(actual.preparationValue),'skipped'));
      if(actual?.skipped)name.append(make('small','Skipped','skipped'));
      row.append(name,make('td',qty(line.ordered,line.unit)),make('td',actual?qty(actual.actual,line.unit):'—'));
      if(bill)row.append(make('td',actual&&Number.isSafeInteger(actual.value)?number(actual.value):'—'));
      tbody.append(row);
    }
    table.append(tbody);doc.body.append(table);
    if(bill){
      const totals=make('div',undefined,'totals');
      const add=(label,value,cls='')=>{const r=make('div',undefined,'total-row '+cls);r.append(make('span',label),make('span',value));totals.append(r);};
      const adjustment=order.total-order.bill.total;
      add('Coins paid at checkout',number(order.total));
      add(adjustment>0?'Adjusted Coins (refund)':adjustment<0?'Adjusted Coins (extra debit)':'Adjusted Coins',signed(adjustment));
      add('Total Coins paid',number(order.bill.total),'total-final');
      add('Balance Coins',Number.isSafeInteger(order.bill.coinsAfter)?signed(order.bill.coinsAfter):'—','balance');
      totals.append(make('p',Number.isSafeInteger(order.bill.coinsAfter)?'Balance at billing':'Historical balance not recorded','balance-note'));
      if(order.payment?.paid>0){add('Payment received (₹)',number(order.payment.paid));add('Bill payment remaining (₹)',number(order.payment.due));totals.append(make('p',order.payment.status,'payment-note'));}
      doc.body.append(totals);
    }
    if(bill&&paymentQr&&order.bill.total>0) {
      const section=make('section',undefined,'payment-section');
      section.append(make('p','Scan to pay ₹'+number(order.payment?order.payment.due:order.bill.total)));
      const qr=make('img',undefined,'payment-qr');qr.src=paymentQr;qr.alt='UPI payment QR for the final billed amount';section.append(qr);
      section.append(make('p','Order '+order.id,'payment-note'),make('p','Payment subject to verification','payment-note'));doc.body.append(section);
    }
    const footer=make('footer');footer.append(make('p','We Harvest For Families.','tagline'),make('p','Not For Shelves.','tagline'),make('p','100% Natural Produce'),make('p','myfarmbox.in | +91 94296 93559','contact'));doc.body.append(footer,make('div',undefined,'receipt-end'));
    return logo;
  }
  return {render,css,number,signed,paymentLink,lineDetails};
})();


