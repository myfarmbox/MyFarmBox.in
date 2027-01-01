// Only the unauthenticated display catalogue is cached. Checkout always calls catalog_ fresh.
function publicCatalogKey_(){return 'MFB_PUBLIC_CATALOG_IN_V2:'+productId_();}
function invalidatePublicCatalog_(){try{if(typeof CacheService!=='undefined')CacheService.getScriptCache().remove(publicCatalogKey_());}catch{}}
function publicCatalog_(){
 let cache,key;try{
  if(typeof CacheService!=='undefined'){
   cache=CacheService.getScriptCache();key=publicCatalogKey_();const manifest=JSON.parse(cache.get(key)||'null');
   if(manifest&&Number.isInteger(manifest.parts)&&manifest.parts>0&&manifest.parts<=40){
    const keys=Array.from({length:manifest.parts},(_,i)=>key+':'+manifest.id+':'+i),parts=cache.getAll(keys);
    if(keys.every(k=>typeof parts[k]==='string')){const result=JSON.parse(keys.map(k=>parts[k]).join(''));if(Array.isArray(result))return result;}
   }
  }
 }catch{}
 const result=catalog_();
 try{if(cache&&key){
  const characters=Array.from(JSON.stringify(result)),count=Math.ceil(characters.length/12000);
  if(count>0&&count<=40){const id=Utilities.getUuid(),values={};for(let i=0;i<count;i++)values[key+':'+id+':'+i]=characters.slice(i*12000,(i+1)*12000).join('');
   cache.putAll(values,5);cache.put(key,JSON.stringify({id,parts:count}),5);
  }
 }}catch{}
 return result;
}

// Direct edits to the product master invalidate the display cache. Image edits also
// mark the affected rows so same-path replacements get a new browser cache key.
function catalogMasterImageEdited(e){
 if(!e||!e.range||!e.source||e.source.getId()!==productId_())return;
 const range=e.range,sheet=range.getSheet();
 if(sheet.getName()!=='Products_3.0')return;
 try{
  const headers=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
  const stamp=headers.indexOf('Updated_At')+1;
  const images=['Image_URL','Image_Peeled_URL','Image_Chopped_URL','Image_Shredded_URL','Image_Diced_URL','Additional_Image_URLs'].map(name=>headers.indexOf(name)+1).filter(Boolean);
  if(stamp&&images.some(c=>c>=range.getColumn()&&c<=range.getLastColumn())){
   const first=Math.max(2,range.getRow()),last=Math.min(range.getLastRow(),sheet.getLastRow());
   if(last>=first){const now=new Date();sheet.getRange(first,stamp,last-first+1,1).setValues(Array.from({length:last-first+1},()=>[now]));SpreadsheetApp.flush();}
  }
 }finally{invalidatePublicCatalog_();}
}
function installCatalogMasterImageEdit(){
 const id=productId_();
 if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='catalogMasterImageEdited'&&t.getTriggerSourceId()===id))ScriptApp.newTrigger('catalogMasterImageEdited').forSpreadsheet(id).onEdit().create();
 invalidatePublicCatalog_();
 Logger.log('Product master image refresh trigger installed.');
}
