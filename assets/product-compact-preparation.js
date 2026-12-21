/* Storefront-only compact controls; the same preparation rules and prices as checkout. */
(function(root,factory){if(typeof module!=='undefined')module.exports=factory;else root.createCompactProductPreparationPicker=factory;})(typeof window!=='undefined'?window:globalThis,function(doc,P,cutPicker){
 function control(v,config,input,onchange,productName,packLabel){
  if(cutPicker&&P.cutStyles(config).length&&P.weight(v)!==null)return cutPicker.control(v,config,input,onchange,productName,packLabel);
  const usable=P.weight(v)!==null&&config?.version===1&&!config.error&&(config.peeled||config.chopped);
  if(!usable){const empty=doc.createElement('span');empty.className='preparation-unavailable';empty.textContent='No preparation available';return empty;}
  const box=P.controls(v,config,input,onchange);box.setAttribute('aria-label','Preparation for '+productName);
  box.children[0].textContent='Preparation';
  const labels=[...box.children].slice(1);
  labels.forEach((label,i)=>{const checkbox=label.children[0],span=label.children[1],full=i?'Chopped (includes peeling)':'Skin peeled',fee=i?config.chopRate:config.peelRate;
   span.textContent=i?'Chop':'Peel';
   if(!label.hidden){const rate=doc.createElement('small');rate.className='prep-pack-fee';rate.textContent='+₹'+new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(Math.round(P.weight(v)*fee)/100);span.append(rate);}
   label.title=full+'; fee shown per pack'+(i?'. Chopped includes peeling; charges do not stack.':'');checkbox.setAttribute('aria-label',full+' for '+productName);
  });
  return box;
 }
 return {control,close(){cutPicker?.close();}};
});
