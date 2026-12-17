"use strict";
(() => {
  const section=document.getElementById('whatsappPreference');
  const dashboard=document.getElementById('profileDashboard');
  const check=document.getElementById('whatsappConsentCheck');
  const status=document.getElementById('whatsappConsentStatus');
  const save=document.getElementById('whatsappConsentSave');
  const preference=document.getElementById('whatsappPreferenceState');
  function setConsent(enabled){
    check.checked=enabled===true;
    preference.textContent=check.checked?'On':'Off';
  }
  let version=0;
  async function load(){
    const request=++version;section.hidden=true;check.checked=false;preference.textContent='';status.textContent='';
    if(dashboard.hidden)return;
    try{
      const state=await MFB.api('memberWhatsAppConsent',{});
      if(request!==version||dashboard.hidden)return;
      setConsent(state.enabled);
      document.getElementById('whatsappConsentPhone').textContent='For your saved contact number: '+state.phone;
      section.hidden=false;
    }catch(error){if(request===version&&!dashboard.hidden){section.hidden=false;preference.textContent='Unavailable';status.textContent=error.message;save.disabled=true;}}
  }
  new MutationObserver(()=>{save.disabled=false;load();}).observe(dashboard,{attributes:true,attributeFilter:['hidden']});
  document.getElementById('whatsappConsentForm').onsubmit=async event=>{
    event.preventDefault();const request=version;save.disabled=true;check.disabled=true;status.textContent='Saving your preference…';
    const finish=MFBPending.start(status,save);
    try{const state=await MFB.mutate('memberWhatsAppConsent',{save:true,enabled:check.checked});
      if(request!==version)return;setConsent(state.enabled);status.textContent=state.enabled?'WhatsApp updates enabled.':'WhatsApp updates turned off.';
    }catch(error){if(request===version)status.textContent=error.message;}
    finally{finish();save.disabled=false;check.disabled=false;}
  };
  load();
})();
