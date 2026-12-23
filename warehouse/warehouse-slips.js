'use strict';
(() => {
 const share=typeof module!=='undefined'?require('./warehouse-share.js'):window.MFBWarehouseShare;
 const qty=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:6}).format(n);
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const total=items=>share.groupTotal({items});
 function category(value){
  const name=String(value||'').toLowerCase();
  if(/green|cleaning/.test(name))return 'greens';
  if(/vegetable|fruit|peel|chop|shred|dic(?:e|ed|ing)/.test(name))return 'produce';
  if(/grocer|pantry|snack|staple|grain|pulse|spice|oil|dry good/.test(name))return 'pantry';
  return '';
 }
 function build(data,catalog=[]){
  const categories=new Map(catalog.map(p=>[String(p.id),p.category]));
  const sections=[{id:'greens',name:'Greens',taskTitle:'Packing',products:new Map()},
   {id:'produce',name:'Vegetables & Fruits',taskTitle:'Packing',products:new Map()},
   {id:'pantry',name:'Grocery & Pantry',taskTitle:'Packing',products:new Map()},
   {id:'review',name:'Category to review',taskTitle:'Preparation & packing',products:new Map()}];
  for(const group of data.groups){
   for(const item of group.items){
    // Keep every item printable even when its catalogue category is missing.
    const kind=category(item.category)||category(categories.get(String(item.product)))||category(group.name)||'review';
    const products=sections.find(s=>s.id===kind).products,key=String(item.product||item.name);
    if(!products.has(key))products.set(key,{id:key,name:item.name,quantities:new Map(),tasks:[],orderIds:new Set()});
    const product=products.get(key);
    product.quantities.set(item.unit,(product.quantities.get(item.unit)||0)+Math.round(item.quantity*1000000));
    item.orderIds.forEach(id=>product.orderIds.add(id));
    for(const pack of item.breakdown)product.tasks.push({...pack,task:group.name});
   }
  }
  return sections.filter(s=>s.id!=='review'||s.products.size).map(s=>{
   const products=[...s.products.values()].map(p=>({...p,quantities:[...p.quantities].map(([unit,micro])=>({unit,quantity:micro/1000000})),orderIds:[...p.orderIds].sort()})).sort((a,b)=>a.name.localeCompare(b.name));
   const quantities=products.flatMap(p=>p.quantities),tasks=products.flatMap(p=>p.tasks);
   const taskTotals=new Map();
   for(const task of tasks){if(!taskTotals.has(task.task))taskTotals.set(task.task,[]);taskTotals.get(task.task).push(task);}
   return {...s,products,total:total(quantities),packs:tasks.reduce((sum,p)=>sum+p.packs,0),taskTotals:[...taskTotals].map(([name,items])=>({name,total:total(items)}))};
  });
 }
 function preparation(sections){
  return [{id:'cleaning',name:'Cleaning'},{id:'peeling',name:'Skin peeling'},{id:'chopping',name:'Chopping'}].map(section=>{
   const products=[];
   for(const group of sections)for(const product of group.products){
    const tasks=product.tasks.filter(task=>{
     const name=String(task.task||'').toLowerCase();
     // Chopping includes peeling: classify each source task once.
     const kind=/chop|shred|dic(?:e|ed|ing)/.test(name)?'chopping':/peel/.test(name)?'peeling':(task.cleaning||(/clean/.test(name)&&!/no cleaning|without cleaning/.test(name)))?'cleaning':'';
     return kind===section.id;
    });
    if(!tasks.length)continue;
    const units=new Map();for(const task of tasks)units.set(task.unit,(units.get(task.unit)||0)+Math.round(task.quantity*1000000));
    products.push({...product,tasks,quantities:[...units].map(([unit,micro])=>({unit,quantity:micro/1000000})),orderIds:[...new Set(tasks.flatMap(t=>t.orderIds))].sort()});
   }
   return {...section,products,total:total(products.flatMap(p=>p.quantities)),packs:products.flatMap(p=>p.tasks).reduce((sum,t)=>sum+t.packs,0)};
  });
 }
 function html(data,catalog=[],includeDelivered=false){
  const sections=build(data,catalog),stamp=share.timestamp(data.generatedAt),days=[...new Set(data.orders.map(o=>o.deliveryDate))].sort();
  const line=(name,value)=>'<div class="slip-line"><span>'+escape(name)+'</span><strong>'+escape(value)+'</strong></div>';
  const brand=title=>'<div class="slip-brand"><img src="../assets/myfarmbox-logo.webp" alt="MyFarmBox"><h2>'+escape(title)+'</h2><p>Delivery: '+escape(days.map(share.day).join('; ')||'No orders selected')+'</p><p>Consolidated: '+escape(stamp)+'</p></div>';
  const footer=lines=>'<div class="slip-footer">'+lines+'<p>'+escape(data.preparedBy?'Prepared by: '+data.preparedBy:'MyFarmBox')+'</p><p>100% Natural Produce</p></div>';
  const taskHtml=(product,packing=false)=>'<div class="slip-task"><div class="slip-task-title"><span class="slip-checkbox" aria-label="Task complete"></span><strong>'+escape(product.name)+'</strong></div>'+
   '<strong>'+escape(total(product.quantities))+'</strong>'+
   product.tasks.map(task=>'<p>'+escape(packing?'Packing':task.task)+' · '+escape(share.packLine(task))+' · '+escape(qty(task.quantity)+' '+task.unit)+'</p>').join('')+
   '<small>Orders: '+escape(product.orderIds.join(', '))+'</small></div>';
  const overall=total(sections.flatMap(s=>s.products.flatMap(p=>p.quantities)));
  const productCount=new Set(sections.flatMap(s=>s.products.map(p=>p.id))).size;
  const summary=line('Selected orders',data.orderCount)+line('Products',productCount)+sections.map(s=>line(s.name,s.total)).join('');
  let output='<section class="warehouse-slip" data-slip="overview">'+brand('Consolidation overview')+
   '<p>Consolidation: '+escape(share.day(data.from))+' to '+escape(share.day(data.to))+'</p>'+
   (includeDelivered?'<p>Includes delivered orders</p>':'')+'<h3>Orders list</h3>'+
   data.orders.map(o=>'<div class="slip-order"><strong>'+escape(o.id)+' · '+escape(o.name)+'</strong><div>'+escape(share.day(o.deliveryDate))+'</div></div>').join('')+
   '<h3>Summary</h3>'+summary;
  const review=sections.find(s=>s.id==='review');
  if(review)output+='<h3>Category to review</h3><p>These products are included in the totals. Confirm their work area before preparation.</p>'+review.products.map(p=>taskHtml(p,true)).join('');
  output+=footer(line('Total quantity',overall)+line('Total packs',qty(sections.reduce((sum,s)=>sum+s.packs,0))))+'</section>';
  for(const section of sections.filter(s=>s.id!=='review')){
   output+='<section class="warehouse-slip" data-slip="'+section.id+'">'+brand(section.name)+'<h3>Total · '+escape(section.total)+'</h3>'+
    section.products.map(p=>line(p.name,total(p.quantities))).join('')+'<h3>'+escape(section.taskTitle)+'</h3>'+
    '<p>Tick once packing for this product is complete. Cleaning, peeling and chopping are on the Preparation slip.</p>';
   if(!section.products.length)output+='<p>No work for this section.</p>';
   output+=section.products.map(p=>taskHtml(p,true)).join('');
   output+=footer(line('Products',section.products.length)+line('Total quantity',section.total)+line('Total packs',qty(section.packs)))+'</section>';
  }
  const prep=preparation(sections);
  output+='<section class="warehouse-slip" data-slip="preparation">'+brand('Preparation')+'<p>Tick once this preparation task is complete for the product. Chopping includes peeling; do not peel it again.</p>';
  for(const section of prep){
   output+='<div class="slip-preparation-section"><h3>'+escape(section.name)+' · '+escape(section.total)+'</h3>';
   output+=section.products.length?section.products.map(p=>taskHtml(p)).join(''):'<p>No work for this task.</p>';
   output+=line(section.name+' total',section.total)+'</div>';
  }
  output+=footer(prep.map(s=>line(s.name,s.total)).join('')+line('Preparation packs',qty(prep.reduce((sum,s)=>sum+s.packs,0))))+'</section>';
  return output;
 }
 const api={build,preparation,html};
 if(typeof module!=='undefined')module.exports=api;
 if(typeof window!=='undefined')window.MFBWarehouseSlips=api;
})();
