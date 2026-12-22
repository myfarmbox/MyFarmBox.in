"use strict";
window.createDeliveryEditor = (refreshAccount) => {
  const $ = id => document.getElementById(id);
  const settings = window.MFB_MAPS;
  const panel = $("deliveryProfile");
  const frame = $("deliveryMapFrame");
  const mapNode = $("deliveryMap");
  const form = $("deliveryForm");
  const status = $("deliveryStatus");
  const mapStatus = $("deliveryMapStatus");
  const defaultCenter = { lat: 11.0168, lng: 76.9558 };
  let profile;
  let pin;
  let editCenter;
  let map;
  let marker;
  let geocoder;
  let mapsScript;
  let loading;
  let saving = false;
  let view = 0;
  let lookup = 0;

  function point(value) {
    if (!value) return null;
    const lat = typeof value.lat === "function" ? value.lat() : value.lat;
    const lng = typeof value.lng === "function" ? value.lng() : value.lng;
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180 ? { lat, lng } : null;
  }

  function samePoint(a, b) {
    return a === b || Boolean(a && b &&
      Math.abs(a.lat - b.lat) < 0.0000005 && Math.abs(a.lng - b.lng) < 0.0000005);
  }

  function captureCenter() {
    if (form.hidden || saving || !map || !editCenter) return;
    const center = point(map.getCenter());
    if (!center || (!pin && samePoint(center, editCenter)) || samePoint(pin, center)) return;
    pin = center;
    $("addressSuggestion").textContent = "";
    $("deliveryPin").textContent = "Delivery pin selected.";
    $("lookupAddress").disabled = !geocoder;
  }

  function loadMapsScript() {
    if (window.google?.maps?.importLibrary) return Promise.resolve();
    mapsScript ||= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const fail = () => {
        clearTimeout(timeout);
        script.remove();
        delete window.mfbDeliveryMapsReady;
        reject(new Error("Delivery map could not load"));
      };
      const timeout = setTimeout(fail, 15000);
      window.mfbDeliveryMapsReady = () => {
        clearTimeout(timeout);
        delete window.mfbDeliveryMapsReady;
        resolve();
      };
      const query = new URLSearchParams({
        key: settings.apiKey, loading: "async", callback: "mfbDeliveryMapsReady",
      });
      script.src = "https://maps.googleapis.com/maps/api/js?" + query;
      script.onerror = fail;
      document.head.append(script);
    }).catch(error => { mapsScript = null; throw error; });
    return mapsScript;
  }

  async function initialize() {
    await loadMapsScript();
    const [{ Map }, { AdvancedMarkerElement }] = await Promise.all([
      google.maps.importLibrary("maps"),
      google.maps.importLibrary("marker"),
    ]);
    map = new Map(mapNode, {
      center: defaultCenter,
      zoom: 12,
      mapId: settings.mapId || "DEMO_MAP_ID",
      disableDefaultUI: true,
      clickableIcons: false,
      gestureHandling: "none",
      keyboardShortcuts: false,
    });
    marker = new AdvancedMarkerElement({ title: "Saved delivery pin" });
    map.addListener("idle", captureCenter);
    map.addListener("click", event => {
      if (!form.hidden && !saving && event.latLng) map.panTo(event.latLng);
    });
  }

  function setMapEditing(editing) {
    map?.setOptions({
      gestureHandling: editing ? "greedy" : "none",
      keyboardShortcuts: editing,
      zoomControl: editing,
    });
  }

  async function displayMap() {
    const version = view;
    const editing = !form.hidden;
    const saved = point(profile?.coordinates);
    if (!editing && !saved) return;
    if (!settings?.apiKey) {
      mapStatus.textContent = "The delivery map is unavailable.";
      return;
    }
    frame.hidden = false;
    if (!map) mapStatus.textContent = "Loading delivery map…";
    try {
      loading ||= initialize().catch(error => { loading = null; throw error; });
      await loading;
      if (version !== view) return;
      mapStatus.textContent = "";
      setMapEditing(editing && !saving);
      const center = editing ? pin || defaultCenter : saved;
      // Center the canvas before arming idle events to record an edit.
      editCenter = null;
      map.setCenter(center);
      map.setZoom((editing ? pin : saved) ? 17 : 12);
      editCenter = editing ? center : null;
      marker.map = editing ? null : map;
      if (!editing) marker.position = saved;
      $("deliveryCenterMarker").hidden = !editing;
      $("deliveryMapHelp").hidden = !editing;
      if (editing) {
        try {
          geocoder ||= new (await google.maps.importLibrary("geocoding")).Geocoder();
          if (version !== view) return;
          $("findDelivery").disabled = false;
          $("lookupAddress").disabled = !pin;
        } catch {
          if (version === view) mapStatus.textContent = "Map search is unavailable. You can still move the map to place the pin.";
        }
      }
    } catch {
      if (version !== view) return;
      frame.hidden = true;
      mapStatus.textContent = "The map could not load. You can still view or edit your address.";
    }
  }

  const observer = typeof IntersectionObserver === "function"
    ? new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || !profile || !form.hidden) return;
      observer.disconnect();
      displayMap();
    }, { rootMargin: "160px" })
    : null;

  function show(next) {
    if (next === profile) return;
    if (next && profile?.id === next.id && !form.hidden && !saving && next.canEditDelivery !== false) {
      profile = next;
      return;
    }
    profile = next;
    view++;
    lookup++;
    observer?.disconnect();
    pin = null;
    editCenter = null;
    form.hidden = true;
    panel.classList.remove("is-editing");
    frame.hidden = true;
    $("deliveryReadView").hidden = false;
    $("deliveryCenterMarker").hidden = true;
    if (marker) {
      marker.map = null;
      map.setCenter(defaultCenter);
      setMapEditing(false);
    }
    panel.hidden = !next;
    const saved = point(next?.coordinates);
    const edit = $("editDelivery");
    edit.hidden = !next || next.canEditDelivery === false;
    edit.textContent = saved ? "Edit delivery address" : "Set delivery pin";
    $("savedAddress").textContent = next?.address || "No delivery address saved.";
    $("savedLandmark").textContent = next?.landmark || "";
    const link = $("openDeliveryPin");
    link.hidden = !saved;
    if (saved) link.href = "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(saved.lat + "," + saved.lng);
    else link.removeAttribute("href");
    status.textContent = "";
    mapStatus.textContent = next && !saved ? "No delivery pin saved yet." : "";
    if (saved) {
      if (observer) observer.observe(panel);
      else displayMap();
    }
  }

  $("editDelivery").onclick = () => {
    if (!profile || profile.canEditDelivery === false) return;
    view++;
    lookup++;
    observer?.disconnect();
    $("deliveryCountry").value = "+" + String(profile.countryCode || "91").replace(/^\+/, "");
    $("deliveryPhone").value = profile.contactNumber || "";
    $("deliveryCountry").readOnly = profile.contactEditable === false;
    $("deliveryPhone").readOnly = profile.contactEditable === false;
    $("contactEditNote").hidden = profile.contactEditable !== false;
    $("deliveryAddress").value = profile.address || "";
    $("deliverySearch").value = profile.address || "";
    $("deliveryLandmark").value = profile.landmark || "";
    $("deliveryAlternate").value = profile.alternateNumber || "";
    pin = point(profile.coordinates);
    $("deliveryPin").textContent = pin ? "Saved pin selected." : "Move the map to choose a delivery point.";
    $("deliveryMapHelp").hidden = true;
    $("addressSuggestion").textContent = "";
    $("findDelivery").disabled = true;
    $("lookupAddress").disabled = true;
    form.hidden = false;
    $("deliveryReadView").hidden = true;
    panel.classList.add("is-editing");
    status.textContent = "";
    $("deliveryTitle").focus({ preventScroll: true });
    displayMap();
  };

  $("cancelDelivery").onclick = () => {
    const current = profile;
    profile = null;
    show(current);
    $("editDelivery").focus({ preventScroll: true });
  };

  $("findDelivery").onclick = async () => {
    const address = $("deliverySearch").value.trim();
    if (!address || saving || !geocoder || form.hidden) return;
    const version = view;
    const request = ++lookup;
    const previousPin = pin;
    const finish = MFBPending.start(status, $("findDelivery"));
    status.textContent = "Searching for the address…";
    try {
      const { results } = await geocoder.geocode({ address, region: "IN", bounds: map.getBounds() });
      if (version !== view || request !== lookup || saving || !samePoint(previousPin, pin)) return;
      const location = results[0]?.geometry?.location;
      if (!point(location)) throw new Error("Address not found");
      map.setCenter(location);
      map.setZoom(18);
      status.textContent = "Check the pin and adjust it to your delivery entrance.";
    } catch {
      if (version === view && request === lookup && !saving)
        status.textContent = "Address search failed. Try a street and locality, or move the map manually.";
    } finally {
      finish();
    }
  };

  $("deliverySearch").onkeydown = event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    $("findDelivery").click();
  };

  $("lookupAddress").onclick = async () => {
    if (!pin || saving || !geocoder || form.hidden) return;
    const selectedPin = pin;
    const version = view;
    const request = ++lookup;
    const finish = MFBPending.start(status, $("lookupAddress"));
    status.textContent = "Finding the address…";
    try {
      const { results } = await geocoder.geocode({ location: selectedPin });
      if (version !== view || request !== lookup || !samePoint(selectedPin, pin) || saving) return;
      if (!results[0]?.formatted_address) throw new Error("Address not found");
      $("addressSuggestion").textContent = "Near this pin: " + results[0].formatted_address;
      status.textContent = "Enter your full delivery address, including your door number.";
    } catch {
      if (version === view && request === lookup && samePoint(selectedPin, pin))
        status.textContent = "Address not found. You can enter it manually.";
    } finally {
      finish();
    }
  };

  form.onsubmit = async event => {
    event.preventDefault();
    if (saving || !profile || form.hidden) return;
    captureCenter();
    const version = view;
    const memberId = profile.id;
    const payload = {
      countryCode: $("deliveryCountry").value, phone: $("deliveryPhone").value,
      address: $("deliveryAddress").value, coordinates: pin,
      landmark: $("deliveryLandmark").value, alternateNumber: $("deliveryAlternate").value,
    };
    saving = true;
    lookup++;
    $("deliveryFields").disabled = true;
    setMapEditing(false);
    status.textContent = "Saving your delivery details…";
    const finish = MFBPending.start(status, $("saveDelivery"));
    try {
      await MFB.mutate("saveMemberDetails", payload);
      if (version !== view) return;
      await refreshAccount();
      if (profile?.id === memberId && form.hidden) status.textContent = "Delivery details saved.";
    } catch (error) {
      if (version === view) status.textContent = error.message;
    } finally {
      finish();
      saving = false;
      $("deliveryFields").disabled = false;
      if (version === view && !form.hidden) setMapEditing(true);
    }
  };
  return { show };
};
