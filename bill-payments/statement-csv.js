'use strict';
window.MFBStatementCSV=(()=>{
 function parse(text){
  text=String(text).replace(/^\uFEFF/,'');if(text.length>5000000)throw Error('Use a CSV smaller than 5 MB');
  const first=text.split(/\r?\n/,1)[0],delimiter=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';
  const rows=[];let row=[],value='',quoted=false,afterQuote=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;afterQuote=true;}}else value+=c;}
   else if(c==='"'){if(value)throw Error('Unexpected quote in CSV');quoted=true;}
   else if(c===delimiter){row.push(value);value='';afterQuote=false;}
   else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);if(row.some(v=>v.trim()))rows.push(row);row=[];value='';afterQuote=false;}
   else{if(afterQuote&&!/\s/.test(c))throw Error('Unexpected text after CSV quote');if(!afterQuote)value+=c;}
  }
  if(quoted)throw Error('Unclosed CSV quote');row.push(value);if(row.some(v=>v.trim()))rows.push(row);if(rows.length>10000)throw Error('Use a statement with fewer than 10,000 rows');return rows;
 }
 function amount(value){
  let s=String(value??'').trim().replace(/[₹,\s]/g,'').replace(/^INR/i,'');if(!s||s==='-')return 0;
  if(!/^\d{1,8}(\.\d{1,2})?$/.test(s))throw Error('Invalid credit/debit amount: '+value);return Math.round(Number(s)*100);
 }
 function date(value,format){
  const s=String(value||'').trim(),parts=s.split(/[\/.-]/);if(parts.length!==3)throw Error('Use numeric dates matching the selected date format: '+s);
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
    receipts.push({date:date(row[columns.date],format),amount:(credit/100).toFixed(2),reference:columns.reference>=0?String(row[columns.reference]||'').trim():'',payer:columns.payer>=0?String(row[columns.payer]||'').trim():'',narration:columns.narration>=0?String(row[columns.narration]||'').trim():''});
   }catch(error){throw Error('CSV row '+(i+1)+': '+error.message);}
  }
  if(!receipts.length)throw Error('No positive credit transactions found. Check the mapped columns.');return {receipts,ignored};
 }
 return {parse,map,date,amount};
})();
