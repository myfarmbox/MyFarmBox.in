/* Storefront-only inline controls. Shared cart preparation and pricing stay unchanged. */
(function(root,factory){if(typeof module!=='undefined')module.exports=factory;else root.createCompactProductPreparationPicker=factory;})(typeof window!=='undefined'?window:globalThis,function(doc,P){
 function control(v,config,input,onchange,productName){
  const usable=P.weight(v)!==null&&config?.version===1&&!config.error&&(config.peeled||config.chopped);
  if(!usable){const empty=doc.createElement('span');empty.className='preparation-unavailable';empty.hidden=true;return empty;}
  const box=P.controls(v,config,input,onchange);box.setAttribute('aria-label','Preparation for '+productName);
  // Keep the existing names, rates and the rule that chopped includes peeling.
  return box;
 }
 return {control,close(){}};
});
