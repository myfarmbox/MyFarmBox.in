// Include ...catalogPrepImages_(row) on each PRODUCT returned by catalogProducts30_.
function catalogPrepImages_(row){
 const columns={peeled:'Image_Peeled_URL',chopped:'Image_Chopped_URL',shredded:'Image_Shredded_URL',diced:'Image_Diced_URL'};
 const images={};
 for(const [style,column] of Object.entries(columns)){
  const url=String(row[column]||'').trim();
  if(url.length<=2048&&/^https:\/\/[^\s/?#@]+(?:[/?#][^\s]*)?$/i.test(url))images[style]=url;
 }
 return Object.keys(images).length?{prepImages:images}:{};
}
