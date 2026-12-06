'use strict';
window.createMemberSignup = refreshAccount => {
  const $=id=>document.getElementById(id),form=$('signup'),status=$('signupStatus');
  let active=false,saving=false,version=0,pin=null,map,marker,geocoder,loading,identity='';
  function place(point){
    pin={lat:typeof point.lat==='function'?point.lat():point.lat,lng:typeof point.lng==='function'?point.lng():point.lng};
    marker.position=pin;marker.map=map;$('signupCoordinates').textContent=pin.lat.toFixed(6)+', '+pin.lng.toFixed(6);
  }
  async function init(){
    const settings=window.MFB_MAPS;
    if(!settings?.apiKey)throw Error('Delivery map is awaiting setup.');
    if(!window.google?.maps?.importLibrary)await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Map is taking too long to load. Please refresh.')),20000);
      window.mfbSignupMapsReady=()=>{clearTimeout(timer);resolve();};
      const script=document.createElement('script');script.src='https://maps.googleapis.com/maps/api/js?'+new URLSearchParams({key:settings.apiKey,loading:'async',callback:'mfbSignupMapsReady'});
      script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('Map could not load. Please refresh.'));};document.head.append(script);
    });
    const [{Map},{AdvancedMarkerElement},{Geocoder}]=await Promise.all([google.maps.importLibrary('maps'),google.maps.importLibrary('marker'),google.maps.importLibrary('geocoding')]);
    map=new Map($('signupMap'),{center:{lat:11.0168,lng:76.9558},zoom:12,mapId:settings.mapId||'DEMO_MAP_ID',streetViewControl:false});
    marker=new AdvancedMarkerElement({title:'Your delivery location',gmpDraggable:true});geocoder=new Geocoder();
    map.addListener('click',e=>{if(active&&!saving&&e.latLng){version++;place(e.latLng);}});
    marker.addListener('dragend',()=>{if(active&&!saving){version++;place(marker.position);}});
  }
  async function ensureMap(){
    const request=version;
    if(!map)status.textContent="Loading delivery map…";
    const finish=MFBPending.start(map?null:status);
    try{loading=loading||init().catch(e=>{loading=null;throw e;});await loading;if(active&&version===request)status.textContent='Search your address, then move the pin to your doorstep.';}
    catch(e){if(active&&version===request)status.textContent=e.message;}
    finally{finish();}
  }
  $('signupFind').onclick=async()=>{
    if(saving)return;const text=$('signupSearch').value.trim();if(!text)return;
    const request=++version;status.textContent='Searching for your address…';
    const finish=MFBPending.start(status,$('signupFind'));
    try{await loading;if(!geocoder)throw Error('Map is not ready. Please refresh.');const {results}=await geocoder.geocode({address:text,region:'IN'});
      if(!active||request!==version)return;if(!results[0])throw Error('Address not found. Try a street and locality.');
      place(results[0].geometry.location);map.setCenter(pin);map.setZoom(18);status.textContent='Move the pin to your doorstep and enter your full address below.';
    }catch(e){if(active&&request===version)status.textContent=e.message;}
    finally{finish();}
  };
  $('signupSearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('signupFind').click();}};
  form.onsubmit=async event=>{
    event.preventDefault();if(saving||!active)return;if(!pin){status.textContent='Select your delivery pin on the map.';return;}
    const request=++version;saving=true;$('signupSubmit').disabled=true;if(marker)marker.gmpDraggable=false;status.textContent='Creating your membership…';
    const finish=MFBPending.start(status,$('signupSubmit'));
    try{await MFB.mutate('registerMember',{name:$('signupName').value.trim(),countryCode:$('signupCountry').value.trim(),phone:$('signupPhone').value.trim(),address:$('signupAddress').value.trim(),coordinates:pin,whatsappOptIn:document.getElementById('signupWhatsApp')?.checked===true});
      if(active&&request===version){status.textContent='Membership created.';await refreshAccount();}
    }catch(e){if(active&&request===version)status.textContent=e.message;}
    finally{finish();saving=false;$('signupSubmit').disabled=false;if(marker)marker.gmpDraggable=active;}
  };
  return {show(profile){
    const next=Boolean(profile?.signupRequired&&profile.signupEnabled),nextIdentity=profile?.email||profile?.phone||'';
    if(!next){active=false;version++;form.hidden=true;identity='';pin=null;if(marker)marker.map=null;return;}
    if(!active||identity!==nextIdentity){version++;pin=null;form.reset();$('signupCoordinates').textContent='Choose your delivery pin.';if(marker)marker.map=null;}
    active=true;identity=nextIdentity;form.hidden=false;
    // Phone sign-in already supplies the verified full number; preserve it on country-code selection.
    if(profile.phone&&profile.phone.startsWith('+91')){$('signupCountry').value='+91';$('signupPhone').value=profile.phone.slice(3);}
    ensureMap();
  }};
};
