// Adapter for the verified website product master. Country listing != availability.
function productMarketOn_(row,market){
 const value=row['Available_'+market];
 if(value!==''&&value!=null)return yes_(value);
 if(row.Available!==''&&row.Available!=null)return yes_(row.Available);
 return true;
}
function configureWebsiteProductSource(){
 const id='1rHJLwHNq7tnKM3IvJDS6WfWNhMkw4z2spekfkqxiBKE';
 const sheet=SpreadsheetApp.openById(id).getSheetByName('Products_3.0');
 if(!sheet||sheet.getSheetId()!==1928124795)throw new Error('Website Products_3.0 tab does not match');
 const headers=flowHeaders_(sheet);
 for(const key of ['Row_Type','handleId','Parent_Handle','name','collection','Active','India','Singapore','Available_IN','Available_SG','Price INR','Net_Qty','UOM'])if(!headers.includes(key))throw new Error('Missing product field '+key);
 const props=properties_(),old=props.getProperty('PRODUCT_SHEET_ID');
 if(old&&old!==id)props.setProperty('PREVIOUS_PRODUCT_SHEET_ID',old);
 props.setProperty('PRODUCT_SHEET_ID',id);
 Logger.log('Product source configured: website Products_3.0. No product cells changed. Refresh team pages and start fresh availability drafts.');
}
function catalogPrepImages_(row){
 const columns={peeled:'Image_Peeled_URL',chopped:'Image_Chopped_URL',shredded:'Image_Shredded_URL',diced:'Image_Diced_URL'};
 const images={};
 for(const [style,column] of Object.entries(columns)){
  const url=String(row[column]||'').trim();
  if(url.length<=2048&&(/^https:\/\/[^\s/?#@]+(?:[/?#][^\s]*)?$/i.test(url)||/^(?:\.\.\/|\.\/|\/)?product-photos\/[^\s]+$/i.test(url)))images[style]=url;
 }
 return Object.keys(images).length?{prepImages:images}:{};
}
function catalogProducts30_(includeInactive=false){
 const rows=rows_(productId_(),'Products_3.0');
 const parents=rows.filter(row=>row.Row_Type==='PRODUCT'&&yes_(row.India)&&(includeInactive===true||(yes_(row.Active)&&productMarketOn_(row,'IN'))));
 const variants=rows.filter(row=>row.Row_Type==='VARIANT'&&(includeInactive===true||(yes_(row.Active)&&productMarketOn_(row,'IN')))&&(row.India===''||row.India==null||yes_(row.India))&&row.handleId);
 const counts=new Map();
 for(const row of variants)counts.set(row.handleId,(counts.get(row.handleId)||0)+1);
 return parents.map(row=>({
 id:row.handleId,name:row.name,tamil:row.Tanglish||'',category:row.collection||'',groceryGroup:String(row.Grocery_Group||'').trim(),harvestType:String(row.Harvest_Group||'').trim(),imageTag:String(row.Image_Tag||'').trim().slice(0,48),image:String(row.Image_URL||'').trim(),additionalImages:catalogAdditionalImages_(row),imageVersion:String(row.Updated_At||''),description:row.Description||'',...catalogPrepImages_(row),preparation:prepConfigForMarket_(row,'IN'),preparationSG:prepConfigForMarket_(row,'SG'),
 variants:variants.filter(v=>v.Parent_Handle===row.handleId&&counts.get(v.handleId)===1&&Number(v['Price INR'])>=0.01&&Number(v['Price INR'])<=10000000&&Number(v.Net_Qty)>=0.001&&Number(v.Net_Qty)<=1000000&&['g','kg','ml','mL','L','pcs','bunch'].includes(v.UOM)).map(v=>({
 id:v.handleId,image:String(v.Image_URL||row.Image_URL||'').trim(),imageVersion:String((v.Image_URL?v.Updated_At:row.Updated_At)||''),label:[v.Option_1_Value,v.Option_2_Value].filter(Boolean).join(' / '),price:money_(v['Price INR']),net:number_(v.Net_Qty,0.001,1000000),unit:String(v.UOM).toLowerCase()==='ml'?'mL':v.UOM,min:Number(v.Min_Qty||1),max:Number(v.Max_Qty||99),
 ...(includeInactive===true?{status:!yes_(row.Active)||!yes_(v.Active)?'Inactive':!productMarketOn_(row,'IN')||!productMarketOn_(v,'IN')?'Unavailable':'Active'}:{})
 }))})).filter(product=>product.variants.length);
}
function catalogAdditionalImages_(row){
 const images=[];
 for(const value of String(row.Additional_Image_URLs||'').split(/\r?\n/)){
  const url=value.trim();
  if(url===String(row.Image_URL||'').trim()||images.includes(url)||url.length>2048)continue;
  if(/^https:\/\/[^\s/?#@]+(?:[/?#][^\s]*)?$/i.test(url)||/^(?:\.\.\/|\.\/|\/)?product-photos\/[^\s]+$/i.test(url))images.push(url);
  if(images.length===4)break;
 }
 return images;
}
