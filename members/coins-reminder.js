'use strict';
(()=>{
 const $=id=>document.getElementById(id),format=n=>new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Math.abs(n)/100);
 let generation=0;
 function phone(m){const p=String(m.whatsapp?.phone||m.phone||'').replace(/[\s()-]/g,'');return /^\+[1-9]\d{9,14}$/.test(p)?p.slice(1):'';}
 function reason(m){if(!m.active)return 'Reminders are available for active members.';if(!m.openingReady||!Number.isSafeInteger(m.coins))return 'Establish the opening Coins balance before sending a reminder.';if(m.coins>=30000)return 'The balance is above the existing low-Coins threshold of 300 Coins.';if(!m.whatsapp?.enabled)return 'The member needs to enable WhatsApp updates for their saved contact number in My Account.';if(!phone(m))return 'Save a valid mobile number with country code first.';return '';}
 function message(m){const balance=(m.coins<0?'−':'')+format(m.coins),name=String(m.name||'Member');return 'Hi '+name+',\n\n'+(m.coins<0?'Your MyFarmBox balance is '+balance+' Coins. Please load Coins to clear the ₹'+format(m.coins)+' outstanding and cover your upcoming orders.':'Your MyFarmBox balance is '+balance+' Coins. Please load Coins for your upcoming orders.')+'\n\nCheck your balance and load Coins here:\nhttps://myfarmbox.in/account/\n\nIf you have already paid, please share the payment reference so our team can update it.\n\nThank you,\nMyFarmBox';}
 function close(){generation++;$('coinsReminderDialog').close();$('coinsReminderText').value='';$('coinsReminderText').oninput=null;$('coinsReminderText').disabled=true;$('coinsReminderMember').textContent='';$('coinsReminderOpen').removeAttribute('href');$('coinsReminderOpen').hidden=true;}
 function render(root,m,isCurrent){const box=MFB.el('section',undefined,'coins-reminder-tools'),b=MFB.el('button','WhatsApp reminder','button'),note=MFB.el('p',reason(m)||'Review a message with the latest balance, then send it in WhatsApp.','history-note');b.type='button';b.disabled=Boolean(reason(m));box.append(b,note);root.append(box);
  b.onclick=async()=>{if(!isCurrent())return;close();const v=generation;$('coinsReminderTitle').textContent='Low Coins reminder';$('coinsReminderMember').textContent=m.name+' · '+m.id;$('coinsReminderStatus').textContent='Checking the latest balance and WhatsApp preference…';$('coinsReminderText').value='';$('coinsReminderDialog').showModal();b.disabled=true;
   try{const fresh=await MFB.api('staffMemberProfile',{memberId:m.id});if(v!==generation||!isCurrent())return;if(fresh.id!==m.id)throw Error('Member changed. Reopen the correct account.');const blocked=reason(fresh);if(blocked){$('coinsReminderStatus').textContent=blocked;return;}
    $('coinsReminderMember').textContent=fresh.name+' · '+fresh.id+' · '+(fresh.coins<0?'−':'')+format(fresh.coins)+' Coins · +'+phone(fresh);$('coinsReminderText').value=message(fresh);$('coinsReminderText').disabled=false;
    const update=()=>{const text=$('coinsReminderText').value.trim(),a=$('coinsReminderOpen');if(text){a.href='https://wa.me/'+phone(fresh)+'?text='+encodeURIComponent(text);a.hidden=false;}else{a.removeAttribute('href');a.hidden=true;}};
    $('coinsReminderText').oninput=update;update();$('coinsReminderStatus').textContent='The message is ready. Review it, then open WhatsApp and tap Send. Opening WhatsApp does not confirm delivery.';
   }catch(e){if(v===generation&&isCurrent())$('coinsReminderStatus').textContent=e.message;}finally{b.disabled=Boolean(reason(m));}
  };
 }
 $('coinsReminderClose').onclick=close;$('coinsReminderDialog').oncancel=close;
 window.MFBCoinsReminder={render,close,reason,message,phone};
})();
