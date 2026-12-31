'use strict';
(()=>{
 const $=id=>document.getElementById(id),{el,money}=MFB;if(!$('bankStatements'))return;
 const rupees=n=>'₹'+money(n);let refreshDesk=async()=>{},deskBusy=()=>false,lockDesk=()=>{},busy=false,version=0,rows=[],prepared=null,receipts=[],order=null,picked=new Set(),columns={},lastReview=null,summaryOrders=[],summarySequence=0,summarySuggestions=null,summaryQuick=null,finderReceipts=[],finderLoaded=false,finderSelected=null,finderSummary=null,activeRange='5',customRange='5',inlineRows=[];
 const fieldNames={date:'Transaction date',credit:'Credit / Deposit amount',debit:'Debit / Withdrawal amount (optional)',reference:'Transaction ID / Bank reference',payer:'Payer name (optional)',narration:'Narration / Description (optional)'};
 function pending(value){busy=value;lockDesk(value);for(const id of ['statementUploadDialog','statementMatchDialog'])$(id).querySelectorAll('input,select,button').forEach(n=>n.disabled=value||n.dataset.locked==='true');}
 function clear(){inlineRows=[];version++;summarySequence++;summaryOrders=[];summarySuggestions=null;summaryQuick=null;finderReceipts=[];finderLoaded=false;finderSelected=null;finderSummary=null;$('bankFinderAmount').value='';renderFinder();$('bankSummary').replaceChildren(el('p','Checking imported receipts…','bank-summary-note'));$('bankSummary').setAttribute('aria-busy','true');receipts=[];rows=[];prepared=null;order=null;picked.clear();lastReview=null;for(const id of ['statementUploadDialog','statementMatchDialog'])if($(id).open)$(id).close();$('statementReceiptList').replaceChildren();$('statementReceiptList').hidden=true;$('statementCandidates').replaceChildren();$('statementReviewText').replaceChildren();$('bankStatus').textContent='';$('statementFile').value='';$('statementAccount').value='';$('statementPreview').replaceChildren();$('statementColumns').replaceChildren();$('statementMapping').hidden=true;$('statementUploadStatus').textContent='';}
 const formatDate=d=>{if(!d)return '—';const v=new Date(d.length===10?d+'T00:00:00+05:30':d);return Number.isFinite(v.getTime())?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',...(d.length===10?{}:{timeStyle:'short'}),timeZone:'Asia/Kolkata'}).format(v):'—';};
 function applySuggestions(suggestions,quick=null){summarySuggestions=suggestions;summaryQuick=quick;renderInlineAll();for(const b of document.querySelectorAll('[data-bank-order]')){const n=suggestions?.get(b.dataset.bankOrder)||0;const ready=quick?.has(b.dataset.bankOrder);b.textContent=ready?'Review exact payment':n?'Match bank receipts · '+n+' possible':'Match bank receipts';b.dataset.suggested=String(n>0);}}
 function renderSummary(result){
  finderSummary=result;finderReceipts=result.receipts;finderLoaded=true;if(finderSelected&&!finderReceipts.some(r=>r.id===finderSelected&&MFBBankSummary.eligible(r)))finderSelected=null;renderFinder();const s=MFBBankSummary.summarize(result.receipts,summaryOrders,rangeCents()),meta=result.summary||{},box=$('bankSummary'),top=el('div',undefined,'bank-summary-meta'),grid=el('div',undefined,'bank-summary-grid');
  const last=meta.lastImport||meta.latestStored;const addMeta=(label,value)=>{const div=el('div');div.append(el('small',label),el('strong',value));top.append(div);};
  addMeta(meta.lastImport?'Last successful import batch':'Latest stored import',last?.at?formatDate(String(last.at)):'Not reported');
  addMeta('Statement',last?.filename||'—');addMeta('Stored transaction dates',s.first?formatDate(s.first)+' – '+formatDate(s.last):'No receipts');
  for(const [label,value,cls]of [['Imported receipts',s.total,''],['Matched to bills',s.captured,''],['Unmatched · available',s.available,''],['Needs review / conflict',s.review,'review']]){const card=el('div',undefined,'bank-summary-card '+cls);card.append(el('small',label),el('strong',String(value)));grid.append(card);}
  box.replaceChildren(top,grid);const parts=[s.suggestions.size+' outstanding bills have possible matches ('+(rangeCents()===null?'invalid range; identity matches only':'within ±'+rupees(rangeCents())+' or member identity')+'). '+s.quick.size+' ready for quick review. Verify payer and reference before capture.'];
  if(meta.lastImport)parts.push('Last batch: '+meta.lastImport.added+' new · '+meta.lastImport.duplicates+' duplicates / existing · '+meta.lastImport.conflicts+' new conflicts.');
  if(Number.isInteger(meta.conflictedReceipts))parts.push(meta.conflictedReceipts+' receipt identities flagged for conflict review.');
  else if(s.conflicts)parts.push(s.conflicts+' conflicting receipts.');
  if(!last?.at&&s.total)parts.push('Import timestamp not supplied by backend.');
  box.append(el('p',parts.join(' '),'bank-summary-note'));box.setAttribute('aria-busy','false');applySuggestions(s.suggestions,s.quick);
 }
 async function readStatement(){let result;try{result=await MFB.api('statementMatches');}catch(error){if(/Missing or invalid text field/.test(error.message))throw Error('The deployed Apps Script does not support statement matching.');throw error;}if(!Array.isArray(result?.receipts))throw Error('Statement matching backend needs an update.');return result;}
 async function fetchReceipts(){const at=version,seq=++summarySequence;const result=await readStatement();if(at!==version)return false;receipts=result.receipts;if(seq===summarySequence)renderSummary(result);return true;}
 async function refreshSummary(orders){if(orders)summaryOrders=orders;finderLoaded=false;finderReceipts=[];finderSummary=null;renderFinder();const at=version,seq=++summarySequence,box=$('bankSummary');box.setAttribute('aria-busy','true');box.replaceChildren(el('p','Checking imported receipts…','bank-summary-note'));applySuggestions(null);
  try{const result=await readStatement();if(at===version&&seq===summarySequence)renderSummary(result);}catch(e){if(at===version&&seq===summarySequence){box.replaceChildren(el('p','Unable to verify imported receipts: '+e.message+' Use Refresh to retry.','bank-summary-note error'));box.setAttribute('aria-busy','false');finderLoaded=false;renderFinder();renderInlineAll();}}
 }
 function receiptNode(r){const card=el('div',undefined,'bank-receipt');card.append(el('strong',rupees(r.amount)+' · '+r.status),el('p',(formatDate(MFBBankSummary.transactionDate(r.date)))+' · '+r.account),el('p','Reference: '+(r.reference||'Missing')),el('p','Payer: '+(r.payer||'Not supplied by bank')),el('small',r.narration||''));if(r.reason)card.append(el('small',r.reason,r.status==='Captured'?'linked':'blocked'));return card;}
 async function view(){if(busy||deskBusy())return;pending(true);$('bankStatus').textContent='Loading imported receipts…';const at=version;try{if(!await fetchReceipts())return;$('statementReceiptList').replaceChildren();for(const r of receipts.slice().reverse().slice(0,150))$('statementReceiptList').append(receiptNode(r));$('statementReceiptList').hidden=false;$('bankStatus').textContent=receipts.length+' imported receipts · showing latest '+Math.min(150,receipts.length)+'. Captured receipts keep their bill links.';}catch(e){if(at===version)$('bankStatus').textContent=e.message;}finally{pending(false);}}
 $('viewStatementReceipts').onclick=view;
 $('showStatementUpload').onclick=()=>{if(busy||deskBusy())return;$('statementUploadStatus').textContent='';$('statementUploadDialog').showModal();};
 $('closeStatementUpload').onclick=()=>{if(!busy)$('statementUploadDialog').close();};$('closeStatementMatch').onclick=()=>{if(!busy)$('statementMatchDialog').close();};
 for(const id of ['statementUploadDialog','statementMatchDialog'])$(id).addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 function invalidate(){prepared=null;$('importStatement').hidden=true;$('statementPreview').replaceChildren();}
 function mapColumns(){invalidate();const header=rows[Number($('statementHeader').value)]||[];$('statementColumns').replaceChildren();columns={};
  const aliases={date:/^(transaction date|txn date|value date|date|tran date)$/i,credit:/credit|deposit|paid in|cr amount/i,debit:/debit|withdraw|paid out|dr amount/i,reference:/utr|reference|ref no|transaction id|txn id|cheque/i,payer:/payer|remitter|sender|from name/i,narration:/narration|description|particulars|remarks/i};
  for(const [key,labelText]of Object.entries(fieldNames)){const label=el('label',labelText),select=el('select');select.append(new Option('Not mapped','-1'));header.forEach((name,i)=>select.append(new Option((i+1)+' · '+name,String(i))));const guessed=header.findIndex(name=>aliases[key].test(String(name).trim()));select.value=String(guessed);select.onchange=invalidate;columns[key]=select;label.append(select);$('statementColumns').append(label);}
 }
 $('statementHeader').onchange=mapColumns;$('statementDateFormat').onchange=invalidate;
 $('statementFile').onchange=async()=>{invalidate();$('statementMapping').hidden=true;const at=version,file=$('statementFile').files[0];if(!file)return;if(!/\.csv$/i.test(file.name)){$('statementUploadStatus').textContent='Choose a CSV file. Save Excel as CSV first.';return;}try{if(file.size>5000000)throw Error('Use a CSV smaller than 5 MB');const text=await file.text();if(at!==version)return;rows=MFBStatementCSV.parse(text);$('statementHeader').replaceChildren(...rows.slice(0,50).map((r,i)=>new Option('Row '+(i+1)+' · '+r.join(' | ').slice(0,130),String(i))));const guessed=rows.findIndex(r=>r.some(v=>/credit|deposit/i.test(v))&&r.some(v=>/date/i.test(v)));$('statementHeader').value=String(guessed>=0&&guessed<50?guessed:0);mapColumns();$('statementMapping').hidden=false;$('statementUploadStatus').textContent='Check the header row, columns and date format, then preview.';}catch(e){$('statementUploadStatus').textContent=e.message;}};
 $('previewStatement').onclick=()=>{try{prepared=MFBStatementCSV.map(rows,Number($('statementHeader').value),Object.fromEntries(Object.entries(columns).map(([k,n])=>[k,Number(n.value)])),$('statementDateFormat').value);$('statementPreview').replaceChildren(el('p',prepared.receipts.length+' credits · total '+rupees(prepared.receipts.reduce((n,r)=>n+Math.round(Number(r.amount)*100),0))+' · '+prepared.ignored+' non-credit rows ignored.'));const table=el('table'),heading=el('tr');for(const title of ['Date','Credit','Reference','Payer'])heading.append(el('th',title));table.append(heading);for(const r of prepared.receipts.slice(0,10)){const row=el('tr');for(const text of [r.date,rupees(Math.round(Number(r.amount)*100)),r.reference||'Missing',r.payer||'Not supplied'])row.append(el('td',text));table.append(row);}$('statementPreview').append(table);$('importStatement').hidden=false;$('statementUploadStatus').textContent='Preview shows the first 10 credits. Check dates, amounts and references before importing.';}catch(e){invalidate();$('statementUploadStatus').textContent=e.message;}};
 $('importStatement').onclick=async()=>{if(busy||deskBusy()||!prepared)return;const account=$('statementAccount').value.trim();if(!account){$('statementUploadStatus').textContent='Enter a consistent bank account label.';return;}const at=version;pending(true);let added=0,duplicates=0,conflicts=0;
  try{for(let i=0;i<prepared.receipts.length;i+=300){$('statementUploadStatus').textContent='Importing credits '+(i+1)+'–'+Math.min(i+300,prepared.receipts.length)+'…';const result=await MFB.mutate('importBankStatement',{account,filename:$('statementFile').files[0]?.name||'Statement',receipts:prepared.receipts.slice(i,i+300)});if(at!==version)return;if(![result?.added,result?.duplicates,result?.conflicts].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Import response could not be verified.');added+=result.added;duplicates+=result.duplicates;conflicts+=result.conflicts;}$('statementUploadStatus').textContent=added+' new · '+duplicates+' already present · '+conflicts+' new conflicts. Captures were retained.';$('bankStatus').textContent=$('statementUploadStatus').textContent;prepared=null;$('importStatement').hidden=true;receipts=[];await refreshSummary();}catch(e){if(at===version)$('statementUploadStatus').textContent=e.message+' Confirmed so far: '+added+' new · '+duplicates+' existing · '+conflicts+' conflicts. Completed batches remain saved. Re-uploading the same file is safe.';}finally{pending(false);}};
 const model=MFBBankSummary;
 function rangeCents(){return model.parseAmount(activeRange==='custom'?customRange:activeRange);}
 function syncRange(){for(const id of ['bankFinderRange','statementRange'])$(id).value=activeRange;for(const id of ['bankFinderCustom','statementCustomRange'])$(id).value=customRange;for(const id of ['bankFinderCustomLabel','statementCustomLabel'])$(id).hidden=activeRange!=='custom';}
 function rangeChanged(source,custom){if(custom)customRange=$(source).value;else activeRange=$(source).value;syncRange();if(finderLoaded&&finderSummary)renderSummary(finderSummary);else renderFinder();if($('statementMatchDialog').open)candidates();}
 function delta(value,target){const difference=value-target;return difference===0?'Exact amount':(difference>0?'+':'−')+rupees(Math.abs(difference))+' difference';}
 function renderFinder(){
  const target=model.parseAmount($('bankFinderAmount').value),tolerance=rangeCents(),box=$('bankFinderResults'),status=$('bankFinderStatus');
  $('bankFinderReceipts').replaceChildren();$('bankFinderBills').replaceChildren();box.hidden=true;
  if(target===null||target<=0){status.textContent='Enter an amount to find matching bank receipts and bills.';return;}if(tolerance===null){status.textContent='Enter a valid custom range in rupees.';return;}if(!finderLoaded){status.textContent='Waiting for imported receipts. Refresh Bill Payments if needed.';return;}
  const selected=finderReceipts.find(r=>r.id===finderSelected&&model.eligible(r));const basis=selected?'due':$('bankFinderBasis').value||'due';const result=model.findAmounts(finderReceipts,summaryOrders,target,tolerance,selected,basis);
  box.hidden=false;$('bankFinderReceiptCount').textContent='('+result.receipts.length+')';$('bankFinderBillCount').textContent='('+result.bills.length+')';
  status.textContent=selected?'Selected receipt '+rupees(selected.amount)+' · '+(selected.payer||'Payer not supplied')+' · '+(selected.reference||'No bank reference')+'. Choose a bill below to review this payment.':result.receipts.length+' bank receipts · '+result.bills.length+' bills · closest first. Verify payer and reference before recording.';
  for(const r of result.receipts.slice(0,100)){const card=el('div',undefined,'bank-finder-item'),head=el('div',undefined,'bank-finder-item-head'),b=el('button',r.id===finderSelected?'Selected receipt':'Find matching bills');b.type='button';b.disabled=r.id===finderSelected;b.dataset.locked=String(b.disabled);b.onclick=()=>{if(busy||deskBusy())return;finderSelected=r.id;$('bankFinderAmount').value=(r.amount/100).toFixed(2);$('bankFinderBasis').value='due';renderFinder();};head.append(el('strong',rupees(r.amount)),el('span',delta(r.amount,target),'bank-finder-delta'));card.append(head,el('small',(r.payer||'Payer not supplied')+' · '+formatDate(model.transactionDate(r.date))),el('small','Ref: '+(r.reference||'Missing')+' · '+r.status),b);$('bankFinderReceipts').append(card);}
  const getAmount=o=>basis==='total'?o.billTotal:o.payment.due;
  for(const o of result.bills.slice(0,100)){const card=el('div',undefined,'bank-finder-item'),head=el('div',undefined,'bank-finder-item-head'),b=el('button',selected?'Review match':'Find bank receipts');b.type='button';b.onclick=()=>{if(busy||deskBusy())return;void open(o,refreshDesk,deskBusy,lockDesk,{receiptId:selected?.id,target:selected?selected.amount:o.payment.due});};head.append(el('strong',rupees(getAmount(o))),el('span',delta(getAmount(o),target),'bank-finder-delta'));card.append(head,el('small',o.name+' · '+o.id),el('small','Bill '+rupees(o.billTotal)+' · Outstanding '+rupees(o.payment.due)),b);$('bankFinderBills').append(card);}
  if(!result.receipts.length)$('bankFinderReceipts').append(el('p','No unmatched receipts in this range.','bank-summary-note'));if(!result.bills.length)$('bankFinderBills').append(el('p','No eligible outstanding bills in this range.','bank-summary-note'));if(result.receipts.length>100||result.bills.length>100)status.textContent+=' Showing first 100 in each list.';
 }
 $('bankFinderAmount').oninput=()=>{finderSelected=null;renderFinder();};$('bankFinderBasis').onchange=()=>{finderSelected=null;renderFinder();};$('bankFinderClear').onclick=()=>{if(busy||deskBusy())return;finderSelected=null;$('bankFinderAmount').value='';renderFinder();};
 $('bankFinderRange').onchange=()=>rangeChanged('bankFinderRange',false);$('statementRange').onchange=()=>rangeChanged('statementRange',false);$('bankFinderCustom').oninput=()=>rangeChanged('bankFinderCustom',true);$('statementCustomRange').oninput=()=>rangeChanged('statementCustomRange',true);$('statementAmount').oninput=candidates;syncRange();
 function renderInlineAll(){for(const row of inlineRows)renderInline(row);}
 function mountInline(o,box,actions){inlineRows.push({o,box,actions});}
 function inlineMatches(o){
  const tolerance=rangeCents();
  return finderReceipts.filter(r=>model.suggested(r,o,summaryOrders,tolerance)).sort((a,b)=>model.identity(b,o,summaryOrders)-model.identity(a,o,summaryOrders)||Math.abs(a.amount-o.payment.due)-Math.abs(b.amount-o.payment.due)||String(b.date).localeCompare(String(a.date)));
 }
 function renderInline({o,box,actions}){
  box.replaceChildren();actions.replaceChildren();
  const more=el('button','Search all bank receipts','reconcile-more');more.type='button';more.disabled=busy||deskBusy();more.onclick=()=>{if(!busy&&!deskBusy())void open(o,refreshDesk,deskBusy,lockDesk);};
  if(!finderLoaded){box.append(el('p',$('bankSummary').getAttribute?.('aria-busy')==='false'?'Bank receipts not ready. Refresh to retry.':'Checking bank receipts…','reconcile-muted'));actions.append(more);return;}
  const list=inlineMatches(o),shown=list.slice(0,3),chosen=new Set();
  if(!list.length){box.append(el('p','No suggested bank payment','reconcile-muted'));actions.append(more);return;}
  const stack=el('div',undefined,'reconcile-options'),result=el('p',undefined,'reconcile-result'),confirm=el('button','Confirm payment','reconcile-confirm'),verify=el('input'),verification=el('label',undefined,'reconcile-verify'),verifyText=el('span'),note=el('p',undefined,'reconcile-note'),message=el('p',undefined,'payment-message');
  verify.type='checkbox';verification.append(verify,verifyText);verification.hidden=true;confirm.type='button';message.setAttribute('role','status');
  const selection=()=>shown.filter(r=>chosen.has(r.id)),manual=selected=>selected.some(r=>r.requiresManualConfirmation||r.status==='Confirm member'),weak=selected=>selected.some(r=>model.identity(r,o,summaryOrders)===0);
  function update(reset=false){
   const selected=selection(),p=model.paymentPreview(selected,o),needs=manual(selected)||weak(selected);
   if(reset)verify.checked=false;
   verification.hidden=!selected.length||!needs;verifyText.textContent=manual(selected)?'I verified these QR / unnamed receipts belong to this member, are not combined payments for other members, and have not already been credited.':'I verified the payer, bank reference and member for these receipts.';
   const ready=!!p&&(!needs||verify.checked);
   confirm.dataset.locked=String(!ready);confirm.disabled=busy||deskBusy()||!ready;
   confirm.textContent=p?'Confirm '+rupees(p.total):'Confirm payment';
   result.textContent=p?(p.remaining?rupees(p.remaining)+' remaining · Part paid':p.excess?rupees(p.excess)+' above bill · Paid in full':'Paid in full'):(selected.length?'Check selection for duplicate references.':'Select payment(s)');
   result.className='reconcile-result '+(p&&!p.remaining?'paid':p?'part':'');
   note.textContent=p?(p.credit===0?'Already credited · link only':p.credit!==p.total?'Only '+rupees(p.credit)+' is new Coins credit.':'Confirming verifies the selected bank receipt(s).'):'';
  }
  for(const r of shown){
   const row=el('label',undefined,'reconcile-option'),check=el('input'),body=el('div',undefined,'reconcile-option-body'),head=el('div',undefined,'reconcile-option-head'),info=el('div',undefined,'reconcile-option-info'),diff=r.amount-o.payment.due,id=model.identity(r,o,summaryOrders);
   check.type='checkbox';check.disabled=busy||deskBusy();check.setAttribute('aria-label','Select '+rupees(r.amount)+' from '+(r.payer||'unknown payer')+' for '+o.id);
   check.onchange=()=>{check.checked?chosen.add(r.id):chosen.delete(r.id);update(true);};
   head.append(el('strong',r.payer||'Payer not supplied'),el('strong',rupees(r.amount)));
   info.append(el('small',formatDate(model.transactionDate(r.date))+' · '+(r.account||'Bank')+' · Ref: '+(r.reference||'Missing')),el('span',(diff===0?'Exact amount':rupees(Math.abs(diff))+(diff<0?' short':' excess'))+(id===2?' · Member linked':id===1?' · Payer matches':' · Verify payer'),diff===0&&id?'reconcile-exact':'reconcile-difference'));
   if(r.linkedTransactionId)info.append(el('small','Already credited · link only'));if(r.requiresManualConfirmation||r.status==='Confirm member')info.append(el('small','Member verification required','reconcile-difference'));
   body.append(head,info);row.append(check,body);stack.append(row);
  }
  box.append(stack);if(list.length>shown.length)more.textContent='Search all ('+list.length+' suggested)';
  verify.onchange=()=>update();
  confirm.onclick=async()=>{
   if(busy||deskBusy()||confirm.disabled)return;
   const selected=selection(),p=model.paymentPreview(selected,o),needsManual=manual(selected);
   if(!p||(needsManual||weak(selected))&&!verify.checked)return;
   const at=version,manualConfirmed=needsManual&&verify.checked;
   pending(true);message.textContent='Checking & recording…';let saved=false;
   try{
    const fresh=await readStatement();if(at!==version)return;
    const current=selected.map(r=>fresh.receipts.find(f=>f.id===r.id));
    const keys=['id','amount','status','member','reference','payer','date','account','narration','linkedTransactionId','requiresManualConfirmation'];
    if(current.some((r,i)=>!r||keys.some(k=>r[k]!==selected[i][k]))||!model.paymentPreview(current,o))throw Error('A selected receipt changed. Refresh and select again.');
    const data={order:o.id,billVersion:o.billVersion,billTotal:o.billTotal,expectedCoins:o.currentCoins,receiptIds:selected.map(r=>r.id),confirmed:true,manualReceiptConfirmed:manualConfirmed};
    const captured=await MFB.mutate('captureStatementPayments',data);saved=true;if(at!==version)return;
    globalThis.MFBCoinsMessage?.show({name:o.name,amount:p.credit,coinsAfter:captured.coinsAfter,reference:o.id});
    finderLoaded=false;finderReceipts=[];finderSummary=null;receipts=[];renderInlineAll();
    await refreshDesk();$('bankStatus').textContent='Payment recorded for '+o.name+' · '+o.id+'. '+(p.remaining?rupees(p.remaining)+' remaining.':'Paid in full.');
   }catch(e){if(at===version){finderLoaded=false;finderReceipts=[];finderSummary=null;renderFinder();renderInlineAll();$('bankStatus').textContent=saved?'Payment saved. Refresh to see updated bills.':e.message+' Refresh Bill Payments before retrying.';}}
   finally{pending(false);}
  };
  actions.append(result,verification,confirm,note,message,more);update();
 }
 function candidates(){if(!order)return;const query=$('statementSearch').value.trim().toLowerCase(),all=$('statementSearchAll').checked,model=MFBBankSummary;
  const amount=model.parseAmount($('statementAmount').value),tolerance=rangeCents(),valid=amount!==null&&amount>0&&tolerance!==null;
  const result=receipts.filter(r=>model.usable(r,order)&&(all||valid&&model.within(r.amount,amount,tolerance))&&(!query||[r.payer,r.reference,r.narration,r.account,r.date].join(' ').toLowerCase().includes(query))).sort((a,b)=>Math.abs(a.amount-(amount??order.payment.due))-Math.abs(b.amount-(amount??order.payment.due))||model.identity(b,order,summaryOrders)-model.identity(a,order,summaryOrders)||String(b.date).localeCompare(String(a.date)));
  $('statementCandidates').replaceChildren();for(const r of result.slice(0,150)){const selectable=model.usable(r,order),card=receiptNode(r),label=el('label'),check=el('input');check.type='checkbox';check.checked=picked.has(r.id);check.disabled=!selectable;check.dataset.locked=String(!selectable);check.setAttribute('aria-label','Select receipt '+r.reference);check.onchange=()=>{check.checked?picked.add(r.id):picked.delete(r.id);selection();};const difference=r.amount-(amount??order.payment.due),identity=model.identity(r,order,summaryOrders);label.append(check,el('span',(identity===2?'Member linked · ':identity===1?'Payer name matches · ':'')+(difference===0?'Exact amount':(difference>0?'+':'−')+rupees(Math.abs(difference))+' from search amount')));if(amount!==null&&amount!==order.payment.due)card.append(el('small','Against outstanding bill: '+delta(r.amount,order.payment.due)));card.prepend(label);if(r.member&&r.member!==order.member)card.append(el('p','Already assigned to another member','blocked'));$('statementCandidates').append(card);}if(!result.length)$('statementCandidates').append(el('p','No eligible receipts in this range. Adjust the range or search all available amounts.'));selection();
 }
 function selection(){const selected=receipts.filter(r=>picked.has(r.id)),p=MFBBankSummary.paymentPreview(selected,order);$('statementSelection').textContent=p?selected.length+' selected · '+rupees(p.total)+' · '+p.status+' · Remaining '+rupees(p.remaining):selected.length?'Check the selected receipts for duplicates or unavailable payments.':'No receipts selected.';const b=$('reviewStatementCapture');b.dataset.locked=String(!p);b.disabled=busy||!p;}
 $('statementSearch').oninput=candidates;$('statementSearchAll').onchange=candidates;
 async function open(value,refresh,isBusy,lock,options={}){if(busy||isBusy())return;refreshDesk=refresh;deskBusy=isBusy;lockDesk=lock;order=value;picked.clear();lastReview=null;$('statementAmount').value=((options.target??order.payment.due)/100).toFixed(2);syncRange();$('statementSearch').value='';$('statementSearchAll').checked=false;$('statementChoose').hidden=false;$('statementReview').hidden=true;$('statementMatchTitle').textContent='Match bank receipts';$('statementMatchOrder').textContent=order.name+' · '+order.id+' · Outstanding '+rupees(order.payment.due);$('statementCandidates').replaceChildren();$('statementSelection').textContent='';$('statementMatchStatus').textContent='Loading receipts…';$('statementMatchDialog').showModal();pending(true);const at=version;try{if(!await fetchReceipts())return;candidates();if(options.receiptId){const selected=receipts.find(r=>r.id===options.receiptId&&model.usable(r,order));if(!selected){$('statementMatchStatus').textContent='The selected receipt is no longer available for this bill. Refresh and review.';return;}picked.add(selected.id);candidates();review([selected],false);return;}const r=MFBBankSummary.recommend(receipts,order,summaryOrders);if(r){picked.add(r.id);candidates();review([r],true);}else $('statementMatchStatus').textContent='Check payer and reference before selecting.';}catch(e){if(at===version)$('statementMatchStatus').textContent=e.message;}finally{pending(false);}}
 function reviewReceipt(r){
  const card=el('div',undefined,'bank-review-receipt'),top=el('div',undefined,'bank-review-receipt-top');
  top.append(el('strong',rupees(r.amount)),el('span',r.status,'bank-review-receipt-status'));
  card.append(top,el('p',(r.payer||'Payer not supplied')+' · '+formatDate(MFBBankSummary.transactionDate(r.date))),el('p',r.account+' · Ref: '+(r.reference||'Missing'),'bank-review-receipt-ref'));
  if(r.linkedTransactionId)card.append(el('p','Already credited to Coins · link only','bank-review-hint'));
  if(r.reason)card.append(el('p',r.reason,'bank-review-warning'));
  if(r.narration){const details=el('details',undefined,'bank-review-narration');details.append(el('summary','Bank narration'),el('p',r.narration));card.append(details);}
  return card;
 }
 function syncCaptureConfirmation(){
  const confirm=$('confirmStatementCapture'),ready=!!lastReview&&(lastReview.quick||$('statementCaptureConfirmed').checked)&&(!lastReview.manual||$('statementManualConfirmed').checked);
  confirm.dataset.locked=String(!ready);confirm.disabled=busy||!ready;
 }
 $('statementCaptureConfirmed').onchange=syncCaptureConfirmation;$('statementManualConfirmed').onchange=syncCaptureConfirmation;
 function review(selected,quick=false){
  const p=MFBBankSummary.paymentPreview(selected,order);if(!p){$('statementMatchStatus').textContent='Select 1–20 eligible receipts without duplicated references or credits.';return;}
  const manual=selected.some(r=>r.requiresManualConfirmation||r.status==='Confirm member');quick=quick&&!manual&&selected.length===1&&MFBBankSummary.recommend(receipts,order,summaryOrders)?.id===selected[0].id;
  lastReview={ids:selected.map(r=>r.id),credit:p.credit,manual,quick,preview:p};
  $('statementMatchTitle').textContent='Review payment';$('statementMatchOrder').textContent=order.name+' · '+order.id;
  const box=$('statementReviewText'),overview=el('div',undefined,'bank-review-overview'),outcome=el('div',undefined,'bank-review-outcome '+(p.remaining?'part':'paid'));
  outcome.append(el('strong',p.remaining?'Part payment':'Paid in full'),el('span',p.remaining?'Balance will remain due':'No balance remaining'));
  const grid=el('div',undefined,'bank-review-grid');
  for(const [label,value,cls]of [['Outstanding',rupees(order.payment.due),''],['Bank received',rupees(p.total),''],['Remaining due',rupees(p.remaining),p.remaining?'part':'paid']]){const item=el('div',undefined,cls);item.append(el('small',label),el('strong',value));grid.append(item);}
  overview.append(outcome,grid);
  if(p.excess)overview.append(el('p',rupees(p.applied)+' applied to this bill · '+rupees(p.excess)+' received above bill balance.','bank-review-warning'));
  const receiptGroup=el('div',undefined,'bank-review-receipts');receiptGroup.append(el('h3',selected.length===1?'Bank receipt':'Bank receipts ('+selected.length+')'));
  if(quick)receiptGroup.append(el('p','Suggested exact match · '+(MFBBankSummary.identity(selected[0],order,summaryOrders)===2?'Member linked':'Payer name matches'),'bank-review-hint'));
  for(const r of selected)receiptGroup.append(reviewReceipt(r));
  const coins=el('div',undefined,'bank-review-coins'),coinAmounts=el('div',undefined,'bank-review-coin-amounts');
  coinAmounts.append(el('span',money(order.currentCoins)+' → '),el('strong',money(p.coinsAfter)));
  coins.append(el('span','MFB Coins after payment'),coinAmounts,el('small',p.credit?money(p.credit)+' new Coins credit':'No new Coins credit'));
  box.replaceChildren(overview,receiptGroup,coins);
  $('statementCaptureConfirmed').checked=false;$('statementManualConfirm').hidden=!manual;$('statementManualConfirmed').checked=false;$('statementStandardConfirm').hidden=quick;$('statementQuickConfirm').hidden=!quick;$('statementChoose').hidden=true;$('statementReview').hidden=false;
  const confirm=$('confirmStatementCapture');confirm.textContent=p.remaining?'Confirm part payment':'Confirm & mark as paid';syncCaptureConfirmation();$('statementMatchStatus').textContent='';
 }
 $('reviewStatementCapture').onclick=()=>{if(busy||!order)return;review(receipts.filter(r=>picked.has(r.id)));};
 $('backStatementCapture').onclick=()=>{if(!busy){lastReview=null;$('statementMatchTitle').textContent='Match bank receipts';$('statementMatchOrder').textContent=order.name+' · '+order.id+' · Outstanding '+rupees(order.payment.due);$('statementChoose').hidden=false;$('statementReview').hidden=true;candidates();$('statementMatchStatus').textContent='';}};
 $('confirmStatementCapture').onclick=async()=>{if(busy||!lastReview||!order)return;if(!lastReview.quick&&!$('statementCaptureConfirmed').checked){$('statementMatchStatus').textContent='Confirm that you checked the receipts.';return;}if(lastReview.manual&&!$('statementManualConfirmed').checked){$('statementMatchStatus').textContent='Confirm the QR or unnamed receipts belong to this member and have not already been credited.';return;}const at=version,data={order:order.id,billVersion:order.billVersion,billTotal:order.billTotal,expectedCoins:order.currentCoins,receiptIds:lastReview.ids,confirmed:true,manualReceiptConfirmed:lastReview.manual&&$('statementManualConfirmed').checked};pending(true);let saved=false;try{const result=await MFB.mutate('captureStatementPayments',data);saved=true;if(at!==version)return;globalThis.MFBCoinsMessage?.show({name:order.name,amount:lastReview.credit,coinsAfter:result.coinsAfter,reference:order.id});$('statementMatchDialog').close();await refreshDesk();$('bankStatus').textContent=result.captured+' receipts captured. Current Coins: '+money(result.coinsAfter)+'. Bill status refreshed.';receipts=[];}catch(e){if(at===version){$('statementMatchStatus').textContent=saved?'Capture saved. Refresh Bill Payments to see updated balances.':e.message+' Close and refresh before trying again.';$('bankStatus').textContent=$('statementMatchStatus').textContent;lastReview=null;$('confirmStatementCapture').dataset.locked='true';}}finally{pending(false);}};
 window.MFBBankStatements={configure(refresh,isBusy,lock){refreshDesk=refresh;deskBusy=isBusy;lockDesk=lock;},open,clear,refreshSummary,beginInline(){inlineRows=[];},mountInline,decorate(){applySuggestions(summarySuggestions,summaryQuick);}};
})();
