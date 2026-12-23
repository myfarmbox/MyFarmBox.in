  let map, driverLayer, orderLayer, myMarker;
  let mode = "";
  let driverToken = "";
  let driverName = "";
  let driverEmail = "";

  let pins = [];
  let rows = [];

  const REFRESH_MS = 15000;
  const INTERACTION_RESUME_MS = 30000;

  let isLoading = false;
  let pollTimer = null;

  let shareOn = false;
  let shareTimer = null;

  let pausePollingFlag = false;
  let strictPauseOrderId = "";
  let busyRefCount = 0;

  let deliveryTypeFilter = "ALL";

  let refreshPausedByInteraction = false;
  let refreshResumeTimer = null;

  let driverWatchId = null;
  let driverLat = null;
  let driverLng = null;
  let nearestOrderId = "";

  window.lastDrivers = [];
  window.lastPickedRows = [];
  window.pickedAction = Object.create(null);
  window.__lastPins = [];
  let currentViewMode = localStorage.getItem("mfb_view_mode") || "mobile";

  /* ================= UTILS ================= */

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }

  const escAttr = esc;
  const jsArg = value => escAttr(JSON.stringify(String(value ?? '')));

  /* ================= PICK-ORDER HANDLER ================= */

  // FIX #5: "Pick order" used to pass a bare `{}` literal inside an onclick
  // attribute, which the browser parsed as an empty block statement (not an
  // object), so `meta` arrived as undefined in updateDelivery().
  // We now call a dedicated named function that builds the meta object in JS,
  // completely avoiding inline object literals in HTML attributes.
  function pickOrder(orderId){
    updateDelivery('START', orderId, 'Picked by ' + driverName, '', { bagsGiven: 0, bagsTaken: 0, wasteStatus: '' }, true);
  }

  /* ================= UI HELPERS ================= */

  function toast(msg){
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(()=>t.classList.remove('show'), 1800);
  }

  function showBusy(title, desc){
    busyRefCount++;
    document.getElementById("busyTitle").textContent = title || "Working…";
    document.getElementById("busyDesc").textContent = desc || "Please wait…";
    document.getElementById("busyOverlay").style.display = "flex";
  }
  function hideBusy(){
    busyRefCount = Math.max(0, busyRefCount - 1);
    if(busyRefCount === 0) document.getElementById("busyOverlay").style.display = "none";
  }
  function forceHideBusy(){
    busyRefCount = 0;
    document.getElementById("busyOverlay").style.display = "none";
  }

  function showRefreshBar(text){
    document.getElementById("refreshText").textContent = text || "Refreshing…";
    document.getElementById("refreshBar").classList.add("show");
  }
  function hideRefreshBar(){
    document.getElementById("refreshBar").classList.remove("show");
  }

  function setLiveState(text, paused){
    const el = document.getElementById("liveStatePill");
    if(!el) return;
    el.textContent = text || "Live refresh ON";
    el.classList.toggle("paused", !!paused);
  }

  function pauseRefreshForInteraction(reason){
    refreshPausedByInteraction = true;
    setLiveState(reason || "Refresh paused while interacting", true);
    if(refreshResumeTimer) clearTimeout(refreshResumeTimer);
  }

  function scheduleRefreshResume(reason){
    if(refreshResumeTimer) clearTimeout(refreshResumeTimer);
    refreshResumeTimer = setTimeout(()=>{
      refreshPausedByInteraction = false;
      setLiveState(reason || "Live refresh ON", false);
      loadOnce(false, false);
    }, INTERACTION_RESUME_MS);
  }

  function attachMapInteractionPause(){
    if(!map) return;

    const pauseFn = ()=>pauseRefreshForInteraction("Refresh paused while interacting");
    const resumeFn = ()=>scheduleRefreshResume("Live refresh resumes after inactivity");

    map.on("mousedown", pauseFn);
    map.on("touchstart", pauseFn);
    map.on("dragstart", pauseFn);
    map.on("zoomstart", pauseFn);
    map.on("movestart", pauseFn);
    map.on("popupopen", pauseFn);

    map.on("mouseup", resumeFn);
    map.on("touchend", resumeFn);
    map.on("dragend", resumeFn);
    map.on("zoomend", resumeFn);
    map.on("moveend", resumeFn);
    map.on("popupclose", resumeFn);
  }

  function startDriverGPSWatch(){
    if(mode !== "PARTNER") return;
    if(!navigator.geolocation) return;
    if(driverWatchId !== null) return;

    driverWatchId = navigator.geolocation.watchPosition(pos=>{
      driverLat = pos.coords.latitude;
      driverLng = pos.coords.longitude;
      updateNearestSuggestion();
    }, _=>{}, {
      enableHighAccuracy:true,
      maximumAge:5000,
      timeout:10000
    });
  }

  function stopDriverGPSWatch(){
    if(driverWatchId !== null && navigator.geolocation){
      navigator.geolocation.clearWatch(driverWatchId);
    }
    driverWatchId = null;
    driverLat = null;
    driverLng = null;
    nearestOrderId = "";
  }

  function applyViewMode(view){
    currentViewMode = view === "desktop" ? "desktop" : "mobile";
    localStorage.setItem("mfb_view_mode", currentViewMode);

    const app = document.querySelector(".app");
    const btn = document.getElementById("viewToggleBtn");
    if(app){
      app.classList.remove("desktop-view", "mobile-view");
      app.classList.add(currentViewMode === "desktop" ? "desktop-view" : "mobile-view");
    }
    if(btn){
      btn.textContent = currentViewMode === "desktop" ? "Mobile View" : "Desktop View";
    }

    setTimeout(()=>{
      if(map) map.invalidateSize();
    }, 120);
  }

  function toggleViewMode(){
    applyViewMode(currentViewMode === "desktop" ? "mobile" : "desktop");
  }

  function openModeModal(){ document.getElementById("modeModal").style.display = "flex"; }
  function closeModeModal(){ document.getElementById("modeModal").style.display = "none"; }

  function openDriverModal(){
    document.getElementById("driverModal").style.display = "flex";
    loadDriversDropdown();
  }
  function closeDriverModal(){ document.getElementById("driverModal").style.display = "none"; }

  function resetToLogin(reason){
    try{
      if(pollTimer) clearInterval(pollTimer);
      pollTimer = null;
      shareOn = false;
      if(shareTimer) clearInterval(shareTimer);
      shareTimer = null;

      stopDriverGPSWatch();

      sessionStorage.removeItem("mfb_delivery_mode");
      sessionStorage.removeItem("mfb_delivery_driverToken");
      sessionStorage.removeItem("mfb_delivery_driverName");
      sessionStorage.removeItem("mfb_delivery_driverEmail");
      sessionStorage.removeItem("mfb_delivery_shareOn");

      driverToken = "";
      driverName = "";
      driverEmail = "";
      strictPauseOrderId = "";
      pausePolling(false);
      forceHideBusy();
      hideRefreshBar();
      setLiveState("Live refresh ON", false);
      setMode("");
      openModeModal();
      toast(reason || "Login required");
    }catch(e){}
  }

  function loadDriversDropdown(){
    showBusy("Loading partners…", "Fetching active partners list…");
    deliveryRunner()
      .withSuccessHandler(res=>{
        hideBusy();
        const sel = document.getElementById("driverSelect");
        const list = res?.drivers || [];
        if(!res?.ok || !list.length){
          sel.innerHTML = `<option value="">No active partners found</option>`;
          return;
        }
        sel.innerHTML = `<option value="">Select partner</option>` + list.map(d=>(
          `<option value="${esc(d.email)}">${esc(d.name)} (${esc(d.email)})</option>`
        )).join("");
      })
      .withFailureHandler(err=>{
        hideBusy();
        toast(err?.message || "Failed to load partners");
      })
      .api_getDriversForLogin();
  }

  function initMap(){
    map = L.map('map').setView([11.0168, 76.9558], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom:19 }).addTo(map);

    driverLayer = L.layerGroup().addTo(map);
    orderLayer = L.layerGroup().addTo(map);

    attachMapInteractionPause();
  }

  function setMode(newMode){
    mode = newMode || "";
    document.body.setAttribute("data-mode", mode || "");
    document.getElementById("modePill").textContent = mode || "—";
    document.getElementById("listTitle").textContent = (mode === "PARTNER") ? "Today's deliveries" : "Viewer list";
    document.getElementById("viewerTableSection").style.display = (mode === "VIEWER") ? "block" : "none";
    document.getElementById("shareWrap").style.display = (mode === "PARTNER") ? "flex" : "none";
  }

  function normStatus(st){
    st = String(st||"").toUpperCase();
    if(st === "DELIVERED") return "COMPLETED";
    return st;
  }

  function normOrderState(v){
    const s = String(v || "").trim().toUpperCase();
    if(s === "TM") return "TM";
    if(s === "PHONE") return "PHONE";
    return "MFB";
  }

  function passTypeFilter(r){
    const st = normOrderState(r?.orderState || r?.Order_State || r?.order_state || "");
    if(deliveryTypeFilter === "ALL") return true;
    if(deliveryTypeFilter === "MFB") return st === "MFB";
    if(deliveryTypeFilter === "PHONE") return st === "PHONE";
    if(deliveryTypeFilter === "TM") return st === "TM";
    return true;
  }

  function computeKpisFromRows(){
    const k = { total:0, pending:0, outForDelivery:0, completed:0, notDelivered:0 };
    (rows||[]).forEach(r=>{
      if(!passTypeFilter(r)) return;
      const st = normStatus(r.status);
      k.total++;
      if(st === "PENDING") k.pending++;
      else if(st === "OUT_FOR_DELIVERY") k.outForDelivery++;
      else if(st === "COMPLETED") k.completed++;
      else if(st === "NOT_DELIVERED") k.notDelivered++;
    });
    return k;
  }

  function renderKpis(k){
    const el = document.getElementById('kpis');
    const items = (mode === "VIEWER")
      ? [["Total", k.total], ["Delivered", k.completed], ["Delivering", k.outForDelivery], ["Not Delivered", k.notDelivered]]
      : [["Total", k.total], ["New", k.pending], ["Picked", k.outForDelivery], ["Delivered", k.completed]];

    const cls = (title)=>{
      const x = String(title||"").toLowerCase();
      if(x.includes("total")) return "k-total";
      if(x.includes("delivered") && !x.includes("not")) return "k-delivered";
      if(x.includes("delivering") || x.includes("picked")) return "k-delivering";
      if(x.includes("not delivered")) return "k-notdelivered";
      return "k-total";
    };

    el.innerHTML = items.map(([t,n])=>`
      <div class="kpi ${cls(t)}">
        <div class="n">${Number(n||0)}</div>
        <div class="t">${esc(t)}</div>
      </div>
    `).join('');
  }

  function shortTime(iso){ return iso ? String(iso).replace("T"," ").slice(0,16) : ""; }

  function badgeClass(status){
    const st = normStatus(status);
    if(st === "COMPLETED") return "b-green";
    if(st === "OUT_FOR_DELIVERY") return "b-red";
    if(st === "NOT_DELIVERED" || st === "ISSUE") return "b-orange";
    if(st === "PENDING") return "b-blue";
    return "b-grey";
  }

  function cleanPhone(phone){
    let p = String(phone || "").replace(/\D/g, "");
    if(!p) return "";

    if(p.startsWith("0") && p.length === 11){
      p = p.slice(1);
    }

    // Existing Indian 10-digit numbers remain supported.
    // International numbers must already include their country code.
    if(p.length === 10 && !p.startsWith("65")){
      p = "91" + p;
    }

    return p;
  }

  function localDialPhone(phone){
    const p = cleanPhone(phone);
    if(!p) return "";

    // Indian numbers can be shown locally for normal phone calls.
    if(p.startsWith("91") && p.length === 12){
      return p.slice(2);
    }

    // International calls should keep the full country code.
    return "+" + p;
  }

  function triangleIcon(){
    return L.divIcon({ className:'', html:`<div class="triMarker"></div>`, iconSize:[18,16], iconAnchor:[9,16] });
  }

  function slotPillHtml(slot){
    const s = String(slot || "").trim().toLowerCase();
    if(!s) return "";
    const isMorning = s.includes("morning") || s === "am";
    const label = isMorning ? "Morning" : "Evening";
    const icon  = isMorning ? "☀️" : "🌙";
    const cls = isMorning ? "slot-morning" : "slot-evening";
    return `<span class="slotPill ${cls}">${icon} ${label}</span>`;
  }

  function sourceTagHtml(orderState){
    const os = normOrderState(orderState);
    if(os === "TM") return `<span class="sourceTag tm">TM</span>`;
    if(os === "PHONE") return `<span class="sourceTag phone">PHONE</span>`;
    return `<span class="sourceTag mfb">MFB</span>`;
  }

  function createOrderIcon(p){
    const label = esc(String(p.name || ""));
    const st = normStatus(p.status);
    const os = normOrderState(p.orderState);

    let shape = "";

    if(st === "COMPLETED"){
      shape = `<div class="shapeWrap"><div class="orderShapeDone"></div></div>`;
    } else if(st === "OUT_FOR_DELIVERY"){
      shape = `<div class="shapeWrap"><div class="orderShapePicked"></div></div>`;
    } else if(os === "PHONE"){
      shape = `<div class="shapeWrap"><div class="orderShapeSquare"></div></div>`;
    } else if(os === "TM"){
      shape = `<div class="shapeWrap"><div class="orderShapeDiamond"></div></div>`;
    } else {
      shape = `<div class="shapeWrap"><div class="orderShapeCircle"></div></div>`;
    }

    return L.divIcon({
      className: "",
      html: `
        <div class="orderPinWrap">
          ${shape}
          <div class="map-name-pill"><span>${label}</span></div>
        </div>
      `,
      iconSize: [150, 24],
      iconAnchor: [10, 12]
    });
  }

  function renderDrivers(ds){
    driverLayer.clearLayers();
    (ds||[]).forEach(d=>{
      if(d.lat == null || d.lng == null) return;
      const t = d.updatedAtIST || d.updatedAt || d.updatedAtISO || "";
      const m = L.marker([d.lat,d.lng], { icon: triangleIcon() })
        .bindPopup(`<b>Partner: ${esc(d.driver||'Partner')}</b><br><span style="color:#64748b;font-size:12px">${esc(String(t))}</span>`)
        .addTo(driverLayer);

      m.bindTooltip(`${esc(d.driver||'Partner')}`, { permanent:true, direction:"top", offset:[0,-8], className:"partnerLabel", opacity:1 });
    });
  }

  function renderOrders(ps){
    window.__lastPins = ps || [];

    pins = (ps || []).filter(p=>{
      if(!passStatusFilter(p)) return false;
      const st = normOrderState(p?.orderState || p?.Order_State || p?.order_state || "");
      if(deliveryTypeFilter === "ALL") return true;
      if(deliveryTypeFilter === "MFB") return st === "MFB";
      if(deliveryTypeFilter === "PHONE") return st === "PHONE";
      if(deliveryTypeFilter === "TM") return st === "TM";
      return true;
    });

    orderLayer.clearLayers();
    const bounds = [];

    pins.forEach(p=>{
      if(p.lat == null || p.lng == null) return;

      const st = normStatus(p.status);
      const popupHtml = `
        <div style="min-width:180px">
          <b>${esc(p.name||"")}</b><br>
          ${esc(p.orderId||"")}<br>
          <span style="color:#64748b;font-size:12px">${esc(st)} • ${esc(normOrderState(p.orderState||"MFB"))}</span>
          ${
            mode === "PARTNER" && st === "PENDING"
              ? `<div style="margin-top:10px">
                   <button class="btn small red" onclick="pickOrder(${jsArg(p.orderId)})">Pick order</button>
                 </div>`
              : ``
          }
        </div>
      `;

      const marker = L.marker([p.lat, p.lng], { icon: createOrderIcon(p) }).bindPopup(popupHtml);
      marker.addTo(orderLayer);
      bounds.push([p.lat,p.lng]);
    });

    if(mode === "VIEWER") renderDrivers(window.lastDrivers || []);

    if(bounds.length>=2) map.fitBounds(bounds,{padding:[30,30]});
    else if(bounds.length===1) map.setView(bounds[0],15);
  }

  function renderViewerTable(){
    const tb = document.getElementById("viewerTableBody");
    const viewRows = [...rows].filter(passTypeFilter).filter(passStatusFilter).sort((a,b)=>{
      const ca = (normStatus(a.status) === "COMPLETED") ? 1 : 0;
      const cb = (normStatus(b.status) === "COMPLETED") ? 1 : 0;
      if(ca !== cb) return ca - cb;
      return String(a.orderId||"").localeCompare(String(b.orderId||""));
    });

    tb.innerHTML = viewRows.map(r=>`
      <tr>
        <td>${esc(r.orderId||"")}</td>
        <td>${esc(r.name||"")}</td>
        <td>${esc(normOrderState(r.orderState||""))}</td>
        <td>${esc(normStatus(r.status))}</td>
        <td>${esc(shortTime(r.pickedAt||""))}</td>
        <td>${esc(shortTime(r.deliveredAt||""))}</td>
        <td>${esc(shortTime(r.completedAt||""))}</td>
      </tr>
    `).join('') || `<tr><td colspan="7" class="muted">No data</td></tr>`;
  }

  function callMember(phone){
    const dial = localDialPhone(phone);
    if(!dial) return;
    window.location.href = "tel:" + dial;
  }

  function navigateTo(lat, lng){
    if(lat == null || lng == null) return;
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function waMessage(name, orderId, kind, proofUrl){
    if(kind === "IN_HAND"){
      return `Vanakkam ${name}

Your MyFarmBox order ${orderId} has been successfully delivered in hand.

Thank you for choosing 100% natural produce`;
    }
    if(kind === "LEFT_AT_DOOR"){
      return `Vanakkam ${name}

Your MyFarmBox order ${orderId} has been successfully delivered and left at your doorstep.

Photo proof: ${proofUrl || "Shared separately"}

Thank you for choosing 100% natural produce`;
    }
    if(kind === "NOT_DELIVERED"){
      return `Vanakkam ${name}

We attempted delivery of your MyFarmBox order ${orderId}, but it was unsuccessful.

Please contact us to reschedule.

Thank you 🌿`;
    }
    if(kind === "OUT_FOR_DELIVERY"){
      return `Vanakkam ${name}

MyFarmBox order ${orderId} is out for delivery

If possible, please keep the bag outside. Thank you`;
    }
    return `Vanakkam ${name}
Order ${orderId} status updated.`;
  }

  function openWhatsApp(name, phone, orderId, kind, proofUrl){
    const waNumber = cleanPhone(phone);
    if(!waNumber) return toast("Phone not available");

    const msg = waMessage(name, orderId, kind, proofUrl);
    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function bagBalanceFor(r){
    const v = r?.bagBalanceWithMember ?? r?.bagBalance ?? "";
    return (v === "" || v == null) ? "—" : String(v);
  }

  function getMembershipId(r){
    const id = (r?.membershipId ?? r?.Membership_ID ?? "").toString().trim();
    return id;
  }

  function isMemberById(r){
    const id = getMembershipId(r);
    return id && id.toUpperCase().startsWith("B");
  }

  function updateDelivery(action, orderId, note, proofUrl, meta, forceBusy){
    meta = meta || {};
    if(forceBusy) showBusy("Updating…", "Saving status to sheet…");
    else showRefreshBar("Updating…");

    deliveryRunner()
      .withSuccessHandler(res=>{
        if(forceBusy) hideBusy(); else hideRefreshBar();

        if(!res || !res.ok){
          const msg = res?.error || "Update failed";
          toast(msg);
          if(String(msg).toLowerCase().includes("session expired")) resetToLogin("Session expired. Login again.");
          return;
        }

        toast("Updated");
        strictPauseOrderId = "";
        pausePolling(false);
        loadOnce(true, true);
      })
      .withFailureHandler(err=>{
        if(forceBusy) hideBusy(); else hideRefreshBar();
        const msg = err?.message || "Update failed";
        toast(msg);
        if(String(msg).toLowerCase().includes("session expired")) resetToLogin("Session expired. Login again.");
      })
      .api_updateDelivery({
        action,
        orderId,
        note: note || "",
        proofUrl: proofUrl || "",
        driverName: driverName || "",
        bagsGiven: meta?.bagsGiven ?? "",
        bagsTaken: meta?.bagsTaken ?? "",
        wasteStatus: meta?.wasteStatus ?? ""
      }, driverToken);
  }

  function getRowByOrderId(orderId){
    return (rows||[]).find(r => String(r.orderId||"") === String(orderId||""));
  }

  function stageRank(st){
    st = normStatus(st);
    if(st === "OUT_FOR_DELIVERY") return 1;
    if(st === "PENDING") return 2;
    if(st === "ISSUE") return 3;
    if(st === "NOT_DELIVERED") return 4;
    if(st === "OTHER") return 5;
    if(st === "COMPLETED") return 9;
    return 99;
  }

  function haversineMeters(aLat,aLng,bLat,bLng){
    const toRad = (x)=> (x*Math.PI/180);
    const R = 6371000;
    const dLat = toRad(bLat-aLat);
    const dLng = toRad(bLng-aLng);
    const s1 = Math.sin(dLat/2);
    const s2 = Math.sin(dLng/2);
    const A = s1*s1 + Math.cos(toRad(aLat))*Math.cos(toRad(bLat))*s2*s2;
    const C = 2*Math.atan2(Math.sqrt(A), Math.sqrt(1-A));
    return R*C;
  }

  function clearFocusGlows(){
    document.querySelectorAll(".pickedCard.focusGlow").forEach(el=>el.classList.remove("focusGlow"));
  }

  function focusPicked(orderId){
    clearFocusGlows();
    const card = document.getElementById(`picked_card_${orderId}`);
    if(card){
      card.classList.add("focusGlow");
      card.scrollIntoView({behavior:"smooth", block:"start"});
      setTimeout(()=>card.classList.remove("focusGlow"), 3500);
    }
  }

  function updateNearestSuggestion(){
    if(mode !== "PARTNER") return;
    if(driverLat == null || driverLng == null) return;

    const list = (window.lastPickedRows || []).filter(r => r && r.lat != null && r.lng != null);
    let best = null;
    let bestD = Infinity;

    list.forEach(r=>{
      const d = haversineMeters(driverLat, driverLng, Number(r.lat), Number(r.lng));
      if(d < bestD){
        bestD = d;
        best = r;
      }
    });

    nearestOrderId = best ? String(best.orderId || "") : "";

    document.querySelectorAll(".nearestBadge").forEach(el=>{
      el.style.display = "none";
      el.textContent = "Nearest";
    });

    if(best && nearestOrderId){
      const badge = document.getElementById(`near_${nearestOrderId}`);
      if(badge){
        badge.style.display = "inline-flex";
        badge.textContent = `Nearest • ${Math.round(bestD)}m`;
      }
    }
  }

  function suggestNextPicked(){
    if(mode !== "PARTNER") return;
    const list = window.lastPickedRows || [];
    const eligible = list.filter(r => r && r.lat != null && r.lng != null);
    if(!eligible.length){ toast("No picked orders with location"); return; }

    if(driverLat != null && driverLng != null){
      let best = null;
      let bestD = Infinity;
      eligible.forEach(r=>{
        const d = haversineMeters(driverLat, driverLng, Number(r.lat), Number(r.lng));
        if(d < bestD){ bestD = d; best = r; }
      });
      if(!best){ toast("No nearest found"); return; }
      nearestOrderId = String(best.orderId || "");
      updateNearestSuggestion();
      map.setView([best.lat, best.lng], 16);
      focusPicked(best.orderId);
      toast(`Suggested: ${best.orderId} (${Math.round(bestD)}m)`);
      return;
    }

    if(!navigator.geolocation) return toast("Geolocation not supported");
    showBusy("Finding nearest…", "Using your current location…");

    navigator.geolocation.getCurrentPosition(pos=>{
      hideBusy();
      driverLat = pos.coords.latitude;
      driverLng = pos.coords.longitude;
      updateNearestSuggestion();

      let best = null;
      let bestD = Infinity;
      eligible.forEach(r=>{
        const d = haversineMeters(driverLat, driverLng, Number(r.lat), Number(r.lng));
        if(d < bestD){ bestD = d; best = r; }
      });

      if(!best){ toast("No nearest found"); return; }
      nearestOrderId = String(best.orderId || "");
      updateNearestSuggestion();
      map.setView([best.lat, best.lng], 16);
      focusPicked(best.orderId);
      toast(`Suggested: ${best.orderId} (${Math.round(bestD)}m)`);
    }, _=>{
      hideBusy();
      toast("Location denied");
    }, { enableHighAccuracy:true, timeout:8000 });
  }

  function pausePolling(v){ pausePollingFlag = !!v; }
  function beginStrictPause(orderId){
    strictPauseOrderId = String(orderId || "");
    pausePolling(true);
  }

  function readMandatoryMeta(orderId){
    const bg = document.getElementById(`mbg_${orderId}`);
    const bt = document.getElementById(`mbt_${orderId}`);
    const ws = document.getElementById(`mws_${orderId}`);

    const bagsGiven = (bg?.value ?? "").toString().trim();
    const bagsTaken = (bt?.value ?? "").toString().trim();
    const wasteStatus = (ws?.value ?? "").toString().trim();

    return {
      bagsGiven: (bagsGiven === "" ? "0" : bagsGiven),
      bagsTaken: (bagsTaken === "" ? "0" : bagsTaken),
      wasteStatus: (wasteStatus === "" ? "SKIPPED" : wasteStatus)
    };
  }

  function validateMandatoryMeta(orderId){
    const meta = readMandatoryMeta(orderId);
    const bgOk = meta.bagsGiven !== "" && !isNaN(Number(meta.bagsGiven));
    const btOk = meta.bagsTaken !== "" && !isNaN(Number(meta.bagsTaken));
    const wsOk = !!meta.wasteStatus;

    if(!bgOk || !btOk) return { ok:false, msg:"Enter Bags Given and Bags Taken (0 allowed)", meta:null };
    if(!wsOk) return { ok:false, msg:"Select Waste status", meta:null };
    return { ok:true, msg:"", meta };
  }

  // FIX #3 (clarity): stepBag now uses explicit 'GIVEN' / 'TAKEN' constants
  // and maps them clearly, making it impossible to silently mis-route on a typo.
  function stepBag(orderId, kind, delta){
    const id = (kind === "GIVEN") ? `mbg_${orderId}` : (kind === "TAKEN") ? `mbt_${orderId}` : null;
    if(!id){ console.warn("stepBag: unknown kind", kind); return; }
    const el = document.getElementById(id);
    if(!el) return;
    const cur = Number((el.value || "0").toString().trim());
    const next = (Number.isFinite(cur) ? cur : 0) + Number(delta || 0);
    const safe = (!Number.isFinite(next) || next < 0) ? 0 : Math.floor(next);
    el.value = String(safe);
    el.dispatchEvent(new Event("input", { bubbles:true }));
    el.dispatchEvent(new Event("change", { bubbles:true }));
    beginStrictPause(orderId);
    updateCompletedButton(orderId);
  }

  function setPickedAction(orderId, kind){
    window.pickedAction[orderId] = kind;
    beginStrictPause(orderId);

    const b1 = document.getElementById(`act_inhand_${orderId}`);
    const b2 = document.getElementById(`act_door_${orderId}`);
    const b3 = document.getElementById(`act_not_${orderId}`);
    [b1,b2,b3].forEach(b=>{
      if(!b) return;
      b.classList.remove("selected","sel-green","sel-orange","sel-red");
    });
    if(kind === "IN_HAND" && b1) b1.classList.add("selected","sel-green");
    if(kind === "LEFT_AT_DOOR" && b2) b2.classList.add("selected","sel-orange");
    if(kind === "NOT_DELIVERED" && b3) b3.classList.add("selected","sel-red");

    const statusBox = document.getElementById(`pstatus_${orderId}`);
    if(statusBox) statusBox.classList.add("activeAction");

    const det = document.getElementById(`pdet_${orderId}`);
    const comp = document.getElementById(`pcomp_${orderId}`);
    if(!det || !comp) return;

    let html = "";
    if(kind === "IN_HAND"){
      html = `<div class="detailStrip"><div class="miniT">NOTE (Optional)</div><textarea id="pnote_${escAttr(orderId)}" placeholder="Note (optional)"></textarea></div>`;
    } else if(kind === "LEFT_AT_DOOR"){
      html = `
        <div class="detailStrip">
          <div class="miniT">PHOTO PROOF (Required)</div>
          <input id="pproof_${escAttr(orderId)}" class="mandInput" placeholder="Photo proof URL (required)">
          <div style="height:10px"></div>
          <div class="miniT">NOTE (Optional)</div>
          <textarea id="pnote_${escAttr(orderId)}" placeholder="Note (optional)"></textarea>
        </div>
      `;
    } else if(kind === "NOT_DELIVERED"){
      html = `<div class="detailStrip"><div class="miniT">REASON (Required)</div><textarea id="preason_${escAttr(orderId)}" placeholder="Reason / note (required)"></textarea></div>`;
    }

    det.style.display = "block";
    det.innerHTML = html;

    comp.style.display = "block";
    comp.innerHTML = `
      <div class="miniActions">
        <button class="btn small green" type="button" onclick="waPicked(${jsArg(orderId)})">WhatsApp</button>
        <button class="btn small orange disabled" id="pdone_${escAttr(orderId)}" type="button" onclick="completePicked(${jsArg(orderId)})">Completed</button>
        <span class="mini">Refresh paused until Completed</span>
      </div>
    `;

    hookPickedInputs(orderId);
    updateCompletedButton(orderId);
  }

  function hookPickedInputs(orderId){
    const ids = [
      `mbg_${orderId}`,`mbt_${orderId}`,`mws_${orderId}`,
      `pproof_${orderId}`,`pnote_${orderId}`,`preason_${orderId}`
    ];
    ids.forEach(id=>{
      const el = document.getElementById(id);
      if(!el) return;
      el.addEventListener("focus", ()=>beginStrictPause(orderId), {passive:true});
      el.addEventListener("input", ()=>{ beginStrictPause(orderId); updateCompletedButton(orderId); }, {passive:true});
      el.addEventListener("change", ()=>{ beginStrictPause(orderId); updateCompletedButton(orderId); }, {passive:true});
    });
  }

  function updateCompletedButton(orderId){
    const btn = document.getElementById(`pdone_${orderId}`);
    if(!btn) return;

    const kind = window.pickedAction[orderId] || "";
    const v = validateMandatoryMeta(orderId);
    if(!v.ok){ btn.classList.add("disabled"); return; }

    if(kind === "LEFT_AT_DOOR"){
      const proof = (document.getElementById(`pproof_${orderId}`)?.value || "").trim();
      if(!proof){ btn.classList.add("disabled"); return; }
    }
    if(kind === "NOT_DELIVERED"){
      const reason = (document.getElementById(`preason_${orderId}`)?.value || "").trim();
      if(!reason){ btn.classList.add("disabled"); return; }
    }
    if(!kind){ btn.classList.add("disabled"); return; }

    btn.classList.remove("disabled");
  }

  function waPicked(orderId){
    const r = getRowByOrderId(orderId);
    if(!r) return toast("Order not found");
    const waPhone = cleanPhone(r.phone);
    if(!waPhone) return toast("Phone not available");

    const kind = window.pickedAction[orderId] || "OUT_FOR_DELIVERY";
    const proof = (document.getElementById(`pproof_${orderId}`)?.value || "").trim();

    const waKind =
      (kind === "IN_HAND") ? "IN_HAND" :
      (kind === "LEFT_AT_DOOR") ? "LEFT_AT_DOOR" :
      (kind === "NOT_DELIVERED") ? "NOT_DELIVERED" :
      "OUT_FOR_DELIVERY";

    openWhatsApp(r.name, waPhone, r.orderId, waKind, proof);
  }

  function waDelivered(orderId){
    const r = getRowByOrderId(orderId);
    if(!r) return toast("Order not found");
    const waPhone = cleanPhone(r.phone);
    if(!waPhone) return toast("Phone not available");

    const kind = window.pickedAction[orderId] || "IN_HAND";
    const proof = (document.getElementById(`pproof_${orderId}`)?.value || "").trim();

    const waKind =
      (kind === "IN_HAND") ? "IN_HAND" :
      (kind === "LEFT_AT_DOOR") ? "LEFT_AT_DOOR" :
      (kind === "NOT_DELIVERED") ? "NOT_DELIVERED" :
      "IN_HAND";

    openWhatsApp(r.name, waPhone, r.orderId, waKind, proof);
  }

  function completePicked(orderId){
    const doneBtn = document.getElementById(`pdone_${orderId}`);
    if(doneBtn && doneBtn.classList.contains("disabled")) return;

    const r = getRowByOrderId(orderId);
    if(!r) return toast("Order not found");

    const kind = window.pickedAction[orderId] || "";
    if(!kind) return toast("Choose an action");

    const v = validateMandatoryMeta(orderId);
    if(!v.ok) return toast(v.msg);

    const meta = v.meta;
    const bagLine = `Bags (+${meta.bagsGiven} / -${meta.bagsTaken})`;
    const wasteLine = `Waste: ${meta.wasteStatus}`;

    if(kind === "IN_HAND"){
      const note = (document.getElementById(`pnote_${orderId}`)?.value || "").trim();
      const extra = [bagLine, wasteLine, note].filter(Boolean).join(" | ");
      updateDelivery("DELIVERED", orderId, "Delivered in hand. " + extra, "", meta, true);
      return;
    }

    if(kind === "LEFT_AT_DOOR"){
      const proof = (document.getElementById(`pproof_${orderId}`)?.value || "").trim();
      if(!proof) return toast("Photo proof URL required");
      const note = (document.getElementById(`pnote_${orderId}`)?.value || "").trim();
      const extra = [bagLine, wasteLine, note].filter(Boolean).join(" | ");
      updateDelivery("DELIVERED", orderId, "Left at door. " + extra, proof, meta, true);
      return;
    }

    if(kind === "NOT_DELIVERED"){
      const reason = (document.getElementById(`preason_${orderId}`)?.value || "").trim();
      if(!reason) return toast("Reason required");
      const extra = [bagLine, wasteLine, reason].filter(Boolean).join(" | ");
      updateDelivery("NOT_DELIVERED", orderId, extra, "", meta, true);
      return;
    }
  }

  function renderPickedPremium(pickedRows){
    const host = document.getElementById("pickedPremium");
    if(!host) return;
    if(mode !== "PARTNER"){ host.innerHTML = ""; return; }

    const list = (pickedRows || []).filter(r=>{
      const hasUsefulContent =
        String(r?.name || "").trim() ||
        String(r?.orderId || "").trim() ||
        String(r?.address || "").trim();
      return hasUsefulContent && passTypeFilter(r);
    });
    window.lastPickedRows = list;

    if(!list.length){ host.innerHTML = ""; return; }

    host.innerHTML = `
      <div class="pickedWrap">
        <div class="pickedTitleRow">
          <div class="pickedTitle">Picked orders in progress</div>
          <div class="pickedTools">
            <button class="btn small blue" type="button" onclick="suggestNextPicked()">Next suggested</button>
            <div class="pickedChip">${list.length} active</div>
          </div>
        </div>
        ${list.map(r => renderPickedCard(r)).join("")}
      </div>
    `;

    setTimeout(()=>{
      list.forEach(r=>{
        if(!r || !r.orderId) return;
        const oid = String(r.orderId);
        hookPickedInputs(oid);
        updateCompletedButton(oid);
      });
      updateNearestSuggestion();
    }, 0);
  }

  function renderPickedCard(r){
    const st = normStatus(r.status);
    const waPhone = cleanPhone(r.phone);
    const balance = bagBalanceFor(r);
    const uid = escAttr(r.orderId);
    const member = isMemberById(r);
    const type = normOrderState(r?.orderState || "");

    return `
      <div class="pickedCard" id="picked_card_${escAttr(r.orderId)}">
        <div class="pickedHead">
          <div style="min-width:0;flex:1">
            <div class="pickedName">
              <span>${esc(r.name||"")}</span>
              ${slotPillHtml(r.slot)}
              ${member ? `<span class="memberTag">⭐ Member</span>` : ``}
              ${sourceTagHtml(type)}
              <span class="nearestBadge" id="near_${escAttr(r.orderId)}">Nearest</span>
            </div>
            <div class="pickedSub">
              <b>${esc(r.orderId||"")}</b><br>
              ${esc(r.address||"")}
              <div style="margin-top:8px">
                <span class="mini">Bag balance:</span> <b>${esc(balance)}</b>
              </div>
            </div>
          </div>
          <div><span class="badge ${badgeClass(st)}">${esc(st)}</span></div>
        </div>

        <div class="miniRow" style="padding-top:0">
          <div class="miniStrip tint2">
            <div class="miniT">CONTACT</div>
            <div class="miniActions">
              ${waPhone ? `<button class="btn small" onclick="callMember(${jsArg(waPhone)})">Call</button>` : ``}
              ${r.lat!=null && r.lng!=null ? `<button class="btn small" onclick="navigateTo(${jsArg(r.lat)},${jsArg(r.lng)})">Navigate</button>` : ``}
              ${waPhone ? `<button class="btn small green" onclick="openWhatsApp(${jsArg(r.name)},${jsArg(waPhone)},${jsArg(r.orderId)},'OUT_FOR_DELIVERY','')">WA: Out for delivery</button>` : ``}
              ${waPhone ? `<button class="btn small blue" onclick="waDelivered(${jsArg(r.orderId)})">WA: Delivered</button>` : ``}
            </div>
            <div class="muted" style="margin-top:6px">
              "Delivered" uses your selected action (In hand / Door+Proof / Not delivered).
            </div>
          </div>
        </div>

        <div class="mandStrip">
          <div class="mandBox">
            <div class="mandLabel">BAGS GIVEN (+) (Required)</div>
            <div class="stepper">
              <button class="stepBtn" type="button" onclick="stepBag(${jsArg(r.orderId)},'GIVEN',-1)">−</button>
              <input id="mbg_${uid}" class="mandInput stepInput" type="number" inputmode="numeric" min="0" value="0" placeholder="0">
              <button class="stepBtn" type="button" onclick="stepBag(${jsArg(r.orderId)},'GIVEN',+1)">+</button>
            </div>
            <div class="mandHint">0 allowed. Saved for every update.</div>
          </div>

          <div class="mandBox">
            <div class="mandLabel">BAGS TAKEN (-) (Required)</div>
            <div class="stepper">
              <button class="stepBtn" type="button" onclick="stepBag(${jsArg(r.orderId)},'TAKEN',-1)">−</button>
              <input id="mbt_${uid}" class="mandInput stepInput" type="number" inputmode="numeric" min="0" value="0" placeholder="0">
              <button class="stepBtn" type="button" onclick="stepBag(${jsArg(r.orderId)},'TAKEN',+1)">+</button>
            </div>
            <div class="mandHint">0 allowed. Saved for every update.</div>
          </div>

          <div class="mandBox">
            <div class="mandLabel">WASTE (Required)</div>
            <select id="mws_${uid}" class="mandInput">
              <option value="SKIPPED" selected>Skipped</option>
              <option value="COLLECTED">Collected</option>
              <option value="NOT_AVAILABLE">Not available</option>
              <option value="NO_BIN">No bin</option>
            </select>
            <div class="mandHint">Default is SKIPPED.</div>
          </div>
        </div>

        <div class="miniRow">
          <div class="miniStrip neutral" id="pstatus_${uid}">
            <div class="miniT">UPDATE STATUS</div>
            <div class="pickRow">
              <button class="pillBtn" id="act_inhand_${uid}" type="button" onclick="setPickedAction(${jsArg(r.orderId)},'IN_HAND')">✅ In hand</button>
              <button class="pillBtn" id="act_door_${uid}" type="button" onclick="setPickedAction(${jsArg(r.orderId)},'LEFT_AT_DOOR')">🚪 Door + Proof</button>
              <button class="pillBtn" id="act_not_${uid}" type="button" onclick="setPickedAction(${jsArg(r.orderId)},'NOT_DELIVERED')">❌ Not delivered</button>
            </div>
          </div>

          <div id="pdet_${uid}" style="display:none"></div>
          <div class="miniStrip soft" id="pcomp_${uid}" style="display:none"></div>
        </div>
      </div>
    `;
  }

  function passStatusFilter(row) {
    const selected = document.getElementById("statusFilter").value;
    const status = normStatus(row.status);
    return selected === "ALL" || (selected === "ACTIVE" ? status !== "COMPLETED" : status === selected);
  }

  function renderList(){
    const body = document.getElementById('listBody');
    const q = (document.getElementById('searchBox').value || "").trim().toLowerCase();

    let filtered = (rows||[]).filter(r=>{
      const hasUsefulContent =
        String(r?.name || "").trim() ||
        String(r?.orderId || "").trim() ||
        String(r?.address || "").trim();

      if(!hasUsefulContent) return false;

      if(!passTypeFilter(r)) return false;
      const st = normStatus(r.status);
      if(!passStatusFilter(r)) return false;
      if(!q) return true;
      return String(r.orderId||"").toLowerCase().includes(q) ||
             String(r.name||"").toLowerCase().includes(q) ||
             String(r.orderState||"").toLowerCase().includes(q);
    });

    filtered.sort((a,b)=>{
      const ra = stageRank(a.status);
      const rb = stageRank(b.status);
      if(ra !== rb) return ra - rb;
      return String(a.orderId||"").localeCompare(String(b.orderId||""));
    });

    const picked = (mode === "PARTNER") ? filtered.filter(r => normStatus(r.status) === "OUT_FOR_DELIVERY") : [];
    const others = (mode === "PARTNER") ? filtered.filter(r => normStatus(r.status) !== "OUT_FOR_DELIVERY") : filtered;

    renderPickedPremium(picked);

    body.innerHTML = others.map((r, idx)=>{
      const st = normStatus(r.status);
      const type = normOrderState(r?.orderState || "");
      const waPhone = cleanPhone(r.phone);
      const alt = (idx % 2 === 1) ? "alt" : "";
      const slotTag = slotPillHtml(r.slot);

      if(mode === "VIEWER"){
        return `
          <div class="item ${alt}">
            <div style="min-width:0;flex:1">
              <div class="iname">${esc(r.name||"")} ${slotTag} ${sourceTagHtml(type)}</div>
              <div class="meta"><b>${esc(r.orderId||"")}</b></div>
              <div class="meta">
                <b>${esc(st)}</b><br>
                Picked: ${esc(shortTime(r.pickedAt||""))}<br>
                Delivered: ${esc(shortTime(r.deliveredAt||""))}<br>
                Completed: ${esc(shortTime(r.completedAt||""))}
              </div>
            </div>
            <div><span class="badge ${badgeClass(st)}">${esc(st)}</span></div>
          </div>
        `;
      }

      const balance = bagBalanceFor(r);
      const baseMeta = `
        <div class="meta">
          ${esc(r.orderId||"")} • <b>${esc(st)}</b><br>
          ${esc(r.address||"")}
        </div>
        <div class="meta" style="margin-top:6px">
          <span class="mini">Bag balance with member:</span> <b>${esc(balance)}</b>
        </div>
      `;

      // FIX #5: "Pick order" button now calls pickOrder(orderId) — a named JS
      // function — instead of passing an inline `{}` object literal in the
      // onclick attribute (which the browser parsed as a block, not an object).
      let partnerBlock = "";
      if(st === "PENDING"){
        partnerBlock = `
          <div class="actions">
            ${waPhone ? `<button class="btn small" onclick="callMember(${jsArg(waPhone)})">Call</button>` : ``}
            ${r.lat!=null && r.lng!=null ? `<button class="btn small" onclick="navigateTo(${jsArg(r.lat)},${jsArg(r.lng)})">Navigate</button>` : ``}
            <button class="btn small red" onclick="pickOrder(${jsArg(r.orderId)})">Pick order</button>
            <span class="mini">Pick → moves to PICKED</span>
          </div>
        `;
      } else {
        partnerBlock = `
          <div class="actions">
            ${waPhone ? `<button class="btn small" onclick="callMember(${jsArg(waPhone)})">Call</button>` : ``}
            ${r.lat!=null && r.lng!=null ? `<button class="btn small" onclick="navigateTo(${jsArg(r.lat)},${jsArg(r.lng)})">Navigate</button>` : ``}
          </div>
        `;
      }

      return `
        <div class="item ${alt}">
          <div style="min-width:0;flex:1">
            <div class="iname">${esc(r.name||"")} ${slotTag} ${sourceTagHtml(type)}</div>
            ${baseMeta}
            ${partnerBlock}
          </div>
          <div><span class="badge ${badgeClass(st)}">${esc(st)}</span></div>
        </div>
      `;
    }).join('') || `<div class="item"><div class="muted">No orders found.</div></div>`;
  }

  function loadOnce(force, isManual){
    if(isLoading && !force) return;
    if(!mode){ openModeModal(); return; }
    if(!isManual && (pausePollingFlag || strictPauseOrderId || refreshPausedByInteraction)) return;

    isLoading = true;
    if(isManual) showBusy("Loading…", "Reading sheet data and populating dashboard…");
    else showRefreshBar("Refreshing…");

    const runner = deliveryRunner()
      .withSuccessHandler(res=>{
        if(isManual) hideBusy(); else hideRefreshBar();
        isLoading = false;

        if(!res || !res.ok){
          const msg = res?.error || "Load failed";
          toast(msg);
          if(String(msg).toLowerCase().includes("session expired")) resetToLogin("Session expired. Login again.");
          if(isManual && !String(msg).toLowerCase().includes("session expired")) openModeModal();
          return;
        }

        document.getElementById('genAt').textContent = (res.generatedAt||"").replace("T"," ").slice(0,19);
        rows = res.rows || [];
        window.lastDrivers = res.drivers || [];

        renderKpis(computeKpisFromRows());
        renderOrders(res.pins || []);
        renderList();

        if(mode === "VIEWER") renderViewerTable();
      })
      .withFailureHandler(err=>{
        if(isManual) hideBusy(); else hideRefreshBar();
        isLoading = false;
        const msg = err?.message || "Load failed";
        toast(msg);
        if(String(msg).toLowerCase().includes("session expired")) resetToLogin("Session expired. Login again.");
      });

    if(mode === "PARTNER") runner.api_getDriverData(driverToken);
    else runner.api_getViewerData();
  }

  function startPolling(){
    if(pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(()=>loadOnce(false, false), REFRESH_MS);
  }

  function doDriverLogin(){
    const email = (document.getElementById("driverSelect").value || "").trim();
    const pin = (document.getElementById("pin").value || "").trim();

    if(!email) return toast("Select partner");
    if(!pin) return toast("Enter PIN");

    showBusy("Logging in…", "Verifying PIN…");

    deliveryRunner()
      .withSuccessHandler(res=>{
        hideBusy();
        if(!res || !res.ok){ toast(res?.error || "Login failed"); return; }

        driverToken = res.token;
        driverName = res.driver?.name || "";
        driverEmail = res.driver?.email || email;

        sessionStorage.setItem("mfb_delivery_mode", "PARTNER");
        sessionStorage.setItem("mfb_delivery_driverToken", driverToken);
        sessionStorage.setItem("mfb_delivery_driverName", driverName);
        sessionStorage.setItem("mfb_delivery_driverEmail", driverEmail);

        closeDriverModal();
        closeModeModal();
        setMode("PARTNER");
        setLiveState("Live refresh ON", false);
        startDriverGPSWatch();
        loadOnce(true, true);
        startPolling();
        toast("Logged in");
      })
      .withFailureHandler(err=>{
        hideBusy();
        toast(err?.message || "Login failed");
      })
      .api_driverLoginByPin(email, pin, navigator.userAgent);
  }

  function setShareButtons(){
    document.getElementById("shareOffBtn").classList.toggle("active", !shareOn);
    document.getElementById("shareOnBtn").classList.toggle("active", shareOn);
  }

  function startShare(){
    if(!navigator.geolocation) return toast("Geolocation not supported");
    if(shareTimer) clearInterval(shareTimer);

    shareTimer = setInterval(()=>{
      navigator.geolocation.getCurrentPosition(pos=>{
        MFB.deliveryRequest("api_upsertDriverLocation", {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          device: navigator.userAgent
        }, driverToken).catch(error => toast(error.message));
      }, _=>{}, { enableHighAccuracy:true, timeout:8000 });
    }, 10000);

    toast("Sharing ON");
  }

  function stopShare(){
    if(shareTimer) clearInterval(shareTimer);
    shareTimer = null;
    toast("Sharing OFF");
  }

  function toggleShare(on){
    shareOn = !!on;
    sessionStorage.setItem("mfb_delivery_shareOn", shareOn ? "1" : "0");
    setShareButtons();
    if(shareOn) startShare(); else stopShare();
  }

  function useMyLocation(){
    if(!navigator.geolocation) return toast("Geolocation not supported");
    navigator.geolocation.getCurrentPosition(pos=>{
      const refPoint = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      driverLat = refPoint.lat;
      driverLng = refPoint.lng;
      updateNearestSuggestion();
      if(myMarker) map.removeLayer(myMarker);
      myMarker = L.marker([refPoint.lat, refPoint.lng]).addTo(map).bindPopup("You are here").openPopup();
      map.setView([refPoint.lat, refPoint.lng], 15);
      toast("Location set");
    }, _=>toast("Location denied"), { enableHighAccuracy:true, timeout:8000 });
  }

  function typeFilterSet(v){
    deliveryTypeFilter = v || "ALL";
    document.getElementById("typeAllBtn").classList.toggle("active", deliveryTypeFilter === "ALL");
    document.getElementById("typeMfbBtn").classList.toggle("active", deliveryTypeFilter === "MFB");
    document.getElementById("typePhoneBtn").classList.toggle("active", deliveryTypeFilter === "PHONE");
    document.getElementById("typeTmBtn").classList.toggle("active", deliveryTypeFilter === "TM");

    renderKpis(computeKpisFromRows());
    renderOrders(window.__lastPins || []);
    renderList();
    if(mode === "VIEWER") renderViewerTable();
  }

  function deliveryRunner() {
    let success;
    let failure;
    const runner = {
      withSuccessHandler(callback) { success = callback; return runner; },
      withFailureHandler(callback) { failure = callback; return runner; }
    };
    for (const action of [
      "api_getDriversForLogin", "api_updateDelivery", "api_getDriverData",
      "api_getViewerData", "api_driverLoginByPin"
    ]) {
      runner[action] = (...args) => MFB.deliveryRequest(action, ...args).then(success, failure);
    }
    return runner;
  }

  function startDeliveryConsole() {
    initMap();
    setLiveState("Live refresh ON", false);
    applyViewMode(currentViewMode);

    document.getElementById("refreshBtn").addEventListener("click", ()=>{
      refreshPausedByInteraction = false;
      setLiveState("Live refresh ON", false);
      loadOnce(true, true);
    });
    document.getElementById("myLocBtn").addEventListener("click", useMyLocation);
    document.getElementById("viewToggleBtn").addEventListener("click", toggleViewMode);

    document.getElementById("switchModeBtn").addEventListener("click", ()=>{
      resetToLogin("Switched mode");
    });

    document.getElementById("viewerBtn").addEventListener("click", ()=>{
      sessionStorage.setItem("mfb_delivery_mode", "VIEWER");
      closeModeModal();
      setMode("VIEWER");
      stopDriverGPSWatch();
      loadOnce(true, true);
      startPolling();
    });

    document.getElementById("driverBtn").addEventListener("click", ()=>openDriverModal());
    document.getElementById("driverCloseBtn").addEventListener("click", ()=>closeDriverModal());
    document.getElementById("driverLoginBtn").addEventListener("click", doDriverLogin);

    document.getElementById("statusFilter").addEventListener("change", ()=>{
      renderOrders(window.__lastPins || []);
      renderList();
      if(mode === "VIEWER") renderViewerTable();
    });
    document.getElementById("searchBox").addEventListener("input", renderList);

    document.getElementById("shareOffBtn").addEventListener("click", ()=>toggleShare(false));
    document.getElementById("shareOnBtn").addEventListener("click", ()=>toggleShare(true));

    document.getElementById("typeAllBtn").addEventListener("click", ()=>typeFilterSet("ALL"));
    document.getElementById("typeMfbBtn").addEventListener("click", ()=>typeFilterSet("MFB"));
    document.getElementById("typePhoneBtn").addEventListener("click", ()=>typeFilterSet("PHONE"));
    document.getElementById("typeTmBtn").addEventListener("click", ()=>typeFilterSet("TM"));

    const savedMode = sessionStorage.getItem("mfb_delivery_mode") || "";
    const savedShare = sessionStorage.getItem("mfb_delivery_shareOn") || "0";

    if(savedMode === "PARTNER"){
      driverToken = sessionStorage.getItem("mfb_delivery_driverToken") || "";
      driverName = sessionStorage.getItem("mfb_delivery_driverName") || "";
      driverEmail = sessionStorage.getItem("mfb_delivery_driverEmail") || "";
      if(driverToken){
        setMode("PARTNER");
        startDriverGPSWatch();
        loadOnce(true, true);
        startPolling();
        shareOn = (savedShare === "1");
        setShareButtons();
        if(shareOn) startShare();
        return;
      }
    }

    if(savedMode === "VIEWER"){
      setMode("VIEWER");
      stopDriverGPSWatch();
      loadOnce(true, true);
      startPolling();
      return;
    }

    setMode("");
    openModeModal();
  }

  document.addEventListener("DOMContentLoaded", () => {
    const work = document.getElementById("work");
    const signIn = document.getElementById("deliverySignIn");
    const status = document.getElementById("status");
    if (!window.MFB) return;
    let started = false;

    document.getElementById("deliverySignOut").addEventListener("click", async () => {
      try {
        if (driverToken) await MFB.deliveryRequest("api_logoutDriver", driverToken);
      } finally {
        resetToLogin("Signed out");
        await MFB.signout();
        location.reload();
      }
    });

    document.addEventListener("mfb:delivery-access-denied", () => {
      if (!started) return;
      resetToLogin("Your team session ended.");
      work.hidden = true;
      signIn.hidden = false;
      status.textContent = "Sign in with your authorised team Google account.";
      started = false;
      MFB.signout().finally(() => location.reload());
    });

    MFB.auth(async () => {
      try {
        const access = await MFB.deliveryRequest("deliveryAccess");
        if (!access.ok) throw new Error(access.error || "Delivery Console access could not be verified.");
        const preview = access.mode !== "live";
        document.getElementById("deliveryPilot").hidden = !preview;
        document.getElementById("driverBtn").hidden = preview;
        if (preview) sessionStorage.setItem("mfb_delivery_mode", "VIEWER");
        work.hidden = false;
        signIn.hidden = true;
        if (!started) {
          started = true;
          startDeliveryConsole();
        }
      } catch (error) {
        work.hidden = true;
        signIn.hidden = false;
        status.textContent = error.message;
      }
    }, () => {
      work.hidden = true;
      signIn.hidden = false;
      if (started) resetToLogin("Signed out");
    });
  });
