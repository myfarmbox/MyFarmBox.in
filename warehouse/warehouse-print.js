'use strict';
(()=>{
 const layouts={thermal58:{page:'auto',margin:'0',width:'48mm',font:'10pt',hint:'Select 58 mm paper, 100% scale; turn browser headers and footers off. Work list: overview, three category slips and one Preparation slip. Enable cut after each page in your print service if supported.'},a5:{page:'A5 portrait',margin:'10mm',width:'128mm',font:'10pt',hint:'Select A5 portrait, 100% scale; turn browser headers and footers off.'},a4:{page:'A4 portrait',margin:'12mm',width:'186mm',font:'11pt',hint:'Select A4 portrait, 100% scale; turn browser headers and footers off.'}};
 const fonts={small:8,medium:10,large:12};
 function nextDelivery(day){const d=new Date(day+'T00:00:00Z');while(![0,3].includes(d.getUTCDay()))d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);}
 function warehouseRange(now=new Date()){
  const india=new Date(now.getTime()+330*60000),to=nextDelivery(india.toISOString().slice(0,10));
  for(let days=0;days<8;days++){const cutoff=new Date(india);cutoff.setUTCDate(cutoff.getUTCDate()-days);cutoff.setUTCHours(20,30,0,0);if([1,4].includes(cutoff.getUTCDay())&&cutoff<=india)return {from:cutoff.toISOString().slice(0,10),to,cutoffAt:new Date(cutoff.getTime()-330*60000).toISOString()};}
  throw Error('Unable to calculate warehouse cycle');
 }
 function printCss(key,font='medium'){const l=layouts[key]||layouts.thermal58,n=fonts[font]||fonts.medium;return '@page{size:'+l.page+';margin:'+l.margin+'}@media print{body{font-size:'+n+'pt!important;--warehouse-print-font:'+n+'pt}main.harvest-page{width:'+l.width+'!important;max-width:'+l.width+'!important;margin:0!important;padding:'+(key==='thermal58'?'3mm 0 5mm 3mm':'0')+'!important;box-sizing:content-box!important}}';}
 if(typeof module!=='undefined')module.exports={printCss,layouts,nextDelivery,warehouseRange};
 if(typeof document==='undefined')return;
 window.MFBWarehousePrint={nextDelivery,warehouseRange};
 const selector=document.getElementById('printLayout'),font=document.getElementById('printFont'),hint=document.getElementById('printHint'),style=document.createElement('style');style.id='warehouse-print-page';document.head.append(style);
 try{selector.value=localStorage.getItem('mfb-warehouse-paper')||'thermal58';font.value=localStorage.getItem('mfb-warehouse-font')||'medium';}catch{}
 function apply(){const key=Object.hasOwn(layouts,selector.value)?selector.value:'thermal58',size=Object.hasOwn(fonts,font.value)?font.value:'medium';selector.value=key;font.value=size;document.body.dataset.printLayout=key;style.textContent=printCss(key,size);hint.textContent=layouts[key].hint;try{localStorage.setItem('mfb-warehouse-paper',key);localStorage.setItem('mfb-warehouse-font',size);}catch{}}
 selector.onchange=font.onchange=apply;window.addEventListener('beforeprint',()=>{apply();const end=document.getElementById('reportEnd');end.hidden=false;end.textContent='— End of '+(document.body.dataset.warehouseTab==='stocks'?'stock audit':'warehouse work list')+' —\nPrinted on: '+new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}).format(new Date())+(document.body.dataset.reportActor?'\nBy: '+document.body.dataset.reportActor:'');});window.addEventListener('afterprint',()=>{document.getElementById('reportEnd').hidden=true;});apply();
})();
