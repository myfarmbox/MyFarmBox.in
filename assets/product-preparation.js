/* Keep card geometry stable; preparation controls live in an accessible dialog. */
(function(root,factory){if(typeof module!=='undefined')module.exports=factory;else root.createProductPreparationPicker=factory;})(typeof window!=='undefined'?window:globalThis,function(doc,P){
 let dialog,title,pack,slot,total;
 const make=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 function init(){if(dialog)return;dialog=make('dialog',undefined,'product-preparation-dialog');dialog.id='productPreparationDialog';dialog.setAttribute('aria-labelledby','productPreparationTitle');title=make('h2');title.id='productPreparationTitle';pack=make('p',undefined,'preparation-pack');slot=make('div');total=make('p',undefined,'preparation-dialog-total');const done=make('button','Done','preparation-done');done.type='button';done.onclick=()=>dialog.close();dialog.append(title,pack,slot,total,done);doc.body.append(dialog);}
 function control(v,config,input,onchange,productName,packLabel){
  const usable=P.weight(v)!==null&&config?.version===1&&!config.error&&(config.peeled||config.chopped);
  if(!usable)return make('span','No preparation options','preparation-unavailable');
  const button=make('button',undefined,'preparation-trigger');button.type='button';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','productPreparationDialog');button.setAttribute('aria-label','Choose preparation for '+productName);
  let selected=P.choice(input);function label(){const name=P.name(selected);button.textContent=(name==='None'?'Preparation':name)+' ▾';}label();
  button.onclick=()=>{init();title.textContent=productName;pack.textContent=packLabel+' · Preparation is optional.'+(config.peeled&&config.chopped?' Chopped includes skin peeling.':'');
   const update=()=>{try{const q=P.quote(v,1,selected,config);total.textContent='Produce '+(q.produce/100).toFixed(2)+' + Preparation '+(q.preparation/100).toFixed(2)+' = '+(q.total/100).toFixed(2)+' MFB Coins (₹'+(q.total/100).toFixed(2)+')';}catch(error){total.textContent=error.message;}};
   slot.replaceChildren(P.controls(v,config,selected,value=>{selected=P.choice(value);label();onchange(selected);update();}));update();dialog.showModal();
  };return button;
 }
 return {control,close(){if(dialog?.open)dialog.close();}};
});
