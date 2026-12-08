/* Money is integer paise. Chopped includes peeling; charges never stack. */
var MFBPreparation = (() => {
 function choice(input){
  if(input==null||input==='None')return {peeled:false,chopped:false};
  if(typeof input!=='object'||Array.isArray(input)||typeof input.peeled!=='boolean'||typeof input.chopped!=='boolean')throw Error('Invalid preparation choice');
  return {peeled:input.peeled||input.chopped,chopped:input.chopped};
 }
 function name(input){const s=choice(input);return s.chopped?'Chopped':s.peeled?'Skin Peeled':'None';}
 function key(input){return name(input);}
 function group(lines){const groups=new Map();for(const l of lines){const s=choice(l.preparation),id=l.variant+'|'+key(s),previous=groups.get(id);if(previous)previous.quantity+=l.quantity;else groups.set(id,{...l,preparation:s});}return [...groups.values()];}
 function weight(v){const unit=String(v.unit||'').toLowerCase(),net=Number(v.net);return net>0&&Number.isFinite(net)?unit==='kg'?net:unit==='g'?net/1000:null:null;}
 function rate(config,input){
  const s=choice(input);if(!s.peeled)return 0;
  if(!config||config.version!==1||config.error)throw Error('Preparation setup needs attention. Remove this preparation or refresh.');
  if(s.chopped?!config.chopped:!config.peeled)throw Error('This preparation is no longer available.');
  const value=s.chopped?config.chopRate:config.peelRate;
  if(!Number.isSafeInteger(value)||value<=0||value>10000000)throw Error('Invalid preparation rate');
  return value;
 }
 function quote(v,quantity,input,config){
  if(!Number.isInteger(quantity)||quantity<1||quantity>99||!Number.isSafeInteger(v.price)||v.price<0)throw Error('Choose whole pack quantities');
  const serviceRate=rate(config,input),kg=weight(v);
  if(serviceRate&&kg===null)throw Error('Preparation requires a pack weight in g or kg');
  const produce=v.price*quantity,preparation=Math.round((kg||0)*quantity*serviceRate),total=produce+preparation;
  if(!Number.isSafeInteger(total))throw Error('Amount is too large');
  return {produce,preparation,total,rate:serviceRate,choice:choice(input),name:name(input)};
 }
 function actual(line,quantity){
  if(!Number.isFinite(quantity)||quantity<0||!Number.isFinite(line.net)||line.net<=0)throw Error('Invalid actual quantity');
  const produce=Math.round(line.price*quantity/line.net),preparation=Math.round((line.preparationRate||0)*quantity);
  const value=produce+preparation;if(!Number.isSafeInteger(value))throw Error('Amount is too large');
  return {value,produceValue:produce,preparationValue:preparation};
 }
 function controls(v,config,input,onchange){
  const box=document.createElement('fieldset');box.className='preparation-options';const legend=document.createElement('legend');legend.textContent='Preparation (optional)';box.append(legend);
  let s;try{s=choice(input);}catch{s={peeled:false,chopped:false};}const peel=document.createElement('input'),chop=document.createElement('input');peel.type=chop.type='checkbox';
  const label=(check,text)=>{const l=document.createElement('label');const span=document.createElement('span');span.textContent=text;l.append(check,span);box.append(l);return l;};
  const money=n=>'₹'+(n/100).toFixed(2)+'/kg';
  const peelLabel=label(peel,'Skin Peeled'+(config?.peeled?' · '+money(config.peelRate):'')),chopLabel=label(chop,'Chopped'+(config?.peeled?' · includes peeling':'')+(config?.chopped?' · '+money(config.chopRate):''));peelLabel.hidden=!config?.peeled;chopLabel.hidden=!config?.chopped;
  const usable=weight(v)!==null&&config?.version===1&&!config.error;
  box.hidden=!s.peeled&&!(usable&&(config.peeled||config.chopped));
  function sync(){peel.checked=s.peeled;chop.checked=s.chopped;peel.disabled=!usable||!config.peeled||s.chopped;chop.disabled=!usable||!config.chopped;}
  peel.onchange=()=>{s={peeled:peel.checked,chopped:false};sync();onchange(s);};
  chop.onchange=()=>{s={peeled:chop.checked||Boolean(config?.peeled&&s.peeled),chopped:chop.checked};sync();onchange(s);};sync();
  return box;
 }
 return {choice,name,key,group,weight,rate,quote,actual,controls};
})();
if(typeof module!=='undefined')module.exports=MFBPreparation;
