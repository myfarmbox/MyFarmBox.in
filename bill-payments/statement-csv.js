'use strict';
window.MFBStatementCSV=(()=>{
 function parse(text){
  text=String(text).replace(/^\uFEFF/,'');if(text.length>5000000)throw Error('Use a CSV smaller than 5 MB');
  const first=text.split(/\r?\n/,1)[0],delimiter=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';
  const rows=[];let row=[],value='',quoted=false,afterQuote=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;afterQuote=true;}}else value+=c;}
   else if(c==='"'){if(value&&value!=='=')throw Error('Unexpected quote in CSV');quoted=true;}
   else if(c===delimiter){row.push(value);value='';afterQuote=false;}
   else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(v=>v.trim()))rows.push(row);row=[];value='';afterQuote=false;}
   else{if(afterQuote&&!/\s/.test(c))throw Error('Unexpected text after CSV quote');if(!afterQuote)value+=c;}
  }
  if(quoted)throw Error('Unclosed CSV quote');row.push(value);if(row.some(v=>v.trim()))rows.push(row);if(rows.length>10000)throw Error('Use a statement with fewer than 10,000 rows');return rows;
 }
 function literal(value){
  let s=String(value??'').trim();
  // Bank exports sometimes encode text as =123 or ="123". Treat these as text only.
  if(s.startsWith('='))s=s.slice(1).trim();
  if(s.startsWith('"')&&s.endsWith('"'))s=s.slice(1,-1).replace(/""/g,'"');
  return s;
 }
 function amount(value){
  let s=literal(value).replace(/[₹,\s]/g,'').replace(/^INR/i,'');if(!s||s==='-')return 0;
  if(!/^\d{1,8}(\.\d{1,2})?$/.test(s))throw Error('Invalid credit/debit amount: '+value);return Math.round(Number(s)*100);
 }
 function date(value,format){
  let s=literal(value);
  const named=s.match(/^(\d{1,2})[ -]([A-Za-z]{3,9})[ -](\d{4})$/);
  if(named){const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'],m=months.indexOf(named[2].slice(0,3).toLowerCase())+1;if(!m)throw Error('Invalid month: '+s);s=named[1]+'/'+m+'/'+named[3];format='DMY';}
  s=s.replace(/(?:[T ]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)$/,'');
  const parts=s.split(/[\/.-]/);if(parts.length!==3)throw Error('Choose a date column with a supported date format: '+s);
  let y,m,d;if(format==='YMD')[y,m,d]=parts;else if(format==='MDY')[m,d,y]=parts;else[d,m,y]=parts;
  if(!/^\d{4}$/.test(y))throw Error('Dates need a four-digit year: '+s);
  const out=y+'-'+String(Number(m)).padStart(2,'0')+'-'+String(Number(d)).padStart(2,'0'),at=new Date(out+'T00:00:00Z');
  if(!Number.isFinite(at.getTime())||at.toISOString().slice(0,10)!==out)throw Error('Invalid date: '+s);return out;
 }
 function map(rows,headerRow,columns,format){
  if(!Number.isInteger(headerRow)||headerRow<0||headerRow>=rows.length)throw Error('Select the header row');
  if(columns.date<0||columns.credit<0)throw Error('Map the date and credit columns');
  const receipts=[];let ignored=0;
  for(let i=headerRow+1;i<rows.length;i++){
   const row=rows[i];if(!row.some(v=>String(v).trim()))continue;
   try{const credit=amount(row[columns.credit]),debit=columns.debit>=0?amount(row[columns.debit]):0;if(credit<=0){ignored++;continue;}if(debit>0)throw Error('Row has both a debit and a credit');
    receipts.push({date:date(row[columns.date],format),amount:(credit/100).toFixed(2),reference:columns.reference>=0?literal(row[columns.reference]):'',payer:columns.payer>=0?literal(row[columns.payer]):(literal(row[columns.narration]).match(/^UPI\/CR\/[^/]+\/([^/]+)\//i)?.[1]||'').trim(),narration:columns.narration>=0?literal(row[columns.narration]):''});
   }catch(error){throw Error('CSV row '+(i+1)+': '+error.message);}
  }
  if(!receipts.length)throw Error('No positive credit transactions found. Check the mapped columns.');return {receipts,ignored};
 }
 return {parse,map,date,amount,literal};
})();
