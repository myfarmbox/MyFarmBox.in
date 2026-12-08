'use strict';
(()=>{
 const layouts={
  thermal58:{page:'auto',margin:'0',width:'48mm',font:'10pt',hint:'Select 58 mm paper in your printer settings. Compact 48 mm print area. Use 100% scale and turn browser headers and footers off.'},
  a5:{page:'A5 portrait',margin:'10mm',width:'128mm',font:'10pt',hint:'Select A5 portrait paper. Use 100% scale and turn browser headers and footers off.'},
  a4:{page:'A4 portrait',margin:'12mm',width:'186mm',font:'11pt',hint:'Select A4 portrait paper. Use 100% scale and turn browser headers and footers off.'}
 };
 function printCss(key){const l=layouts[key]||layouts.thermal58;return '@page{size:'+l.page+';margin:'+l.margin+'}@media print{body{font-size:'+l.font+'!important}main.harvest-page{width:'+l.width+'!important;max-width:'+l.width+'!important;margin:0!important;padding:'+(key==='thermal58'?'3mm 0 5mm 3mm':'0')+'!important;box-sizing:content-box!important}}';}
 if(typeof module!=='undefined')module.exports={printCss,layouts};
 if(typeof document==='undefined')return;
 const selector=document.getElementById('printLayout'),hint=document.getElementById('printHint'),style=document.createElement('style');style.id='warehouse-print-page';document.head.append(style);
 function apply(){const key=Object.hasOwn(layouts,selector.value)?selector.value:'thermal58';selector.value=key;document.body.dataset.printLayout=key;style.textContent=printCss(key);hint.textContent=layouts[key].hint;}
 selector.onchange=apply;window.addEventListener('beforeprint',apply);apply();
})();
