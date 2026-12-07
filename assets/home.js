'use strict';
(()=>{
 const form=document.getElementById('areaCheck');
 if(form)form.addEventListener('submit',event=>{event.preventDefault();if(!form.reportValidity())return;const area=document.getElementById('areaName').value.trim(),pin=document.getElementById('areaPin').value.trim();if(!area)return;const message=`Hello MyFarmBox, please confirm delivery coverage for ${area}, PIN ${pin}. What are the delivery arrangements for my cluster?`;location.href='https://wa.me/919429693559?text='+encodeURIComponent(message);});
 const concern=document.getElementById('communityConcern');
 if(concern)concern.addEventListener('submit',event=>{event.preventDefault();if(!concern.reportValidity())return;const field=id=>document.getElementById(id).value.trim();const message=`MyFarmBox ${field('feedbackType')}\nOrder: ${field('feedbackOrder')||'Not provided'}\n${field('feedbackMessage')}\n\nI can attach supporting photos in this WhatsApp chat.`;location.href='https://wa.me/919429693559?text='+encodeURIComponent(message);});
})();
