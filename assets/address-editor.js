"use strict";
window.createDeliveryEditor = (refreshAccount) => {
  const $ = id => document.getElementById(id);
  const settings = window.MFB_MAPS;
  const mapNode = $("deliveryMap");
  const form = $("deliveryForm");
  const status = $("deliveryStatus");
  let profile;
  let pin;
  let map;
  let marker;
  let geocoder;
  let loading;
  let saving = false;
  let editVersion = 0;

  function location(point) {
    return { lat: typeof point.lat === "function" ? point.lat() : point.lat,
      lng: typeof point.lng === "function" ? point.lng() : point.lng };
  }

  function place(point) {
    pin = point ? location(point) : null;
    $("addressSuggestion").textContent = "";
    if (marker) marker.map = pin ? map : null;
    if (pin && marker) marker.position = pin;
    $("deliveryPin").textContent = pin
      ? `${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)}`
      : "Choose a delivery point on the map.";
    $("lookupAddress").disabled = !pin;
  }

  async function initialize() {
    if (!window.google?.maps?.importLibrary) {
      await new Promise((resolve, reject) => {
        window.mfbDeliveryMapsReady = resolve;
        const script = document.createElement("script");
        const query = new URLSearchParams({
          key: settings.apiKey, loading: "async", callback: "mfbDeliveryMapsReady",
        });
        script.src = "https://maps.googleapis.com/maps/api/js?" + query;
        script.onerror = () => { script.remove(); reject(new Error("Map could not load")); };
        document.head.append(script);
      });
    }
    const [{ Map }, { AdvancedMarkerElement }, { Geocoder }] = await Promise.all([
      google.maps.importLibrary("maps"),
      google.maps.importLibrary("marker"),
      google.maps.importLibrary("geocoding"),
    ]);
    geocoder = new Geocoder();
    map = new Map(mapNode, {
      center: profile?.coordinates || { lat: 11.0168, lng: 76.9558 },
      zoom: profile?.coordinates ? 17 : 12,
      mapId: settings.mapId || "DEMO_MAP_ID",
      streetViewControl: false,
    });
    marker = new AdvancedMarkerElement({ title: "Delivery pin" });
    marker.addListener("dragend", () => {
      if (!form.hidden && !saving) place(marker.position);
    });
    map.addListener("click", event => {
      if (!form.hidden && !saving && event.latLng) place(event.latLng);
    });
  }

  async function displayMap(expected) {
    mapNode.hidden = false;
    const message = "Loading delivery map…";
    const pending = !map && !status.textContent;
    if (pending) status.textContent = message;
    const finish = MFBPending.start(pending ? status : null);
    try {
      loading ||= initialize().catch(error => { loading = null; throw error; });
      await loading;
      if (profile !== expected) return;
      place(form.hidden ? expected.coordinates : pin);
      marker.gmpDraggable = !form.hidden && !saving;
      if (pin && map) map.panTo(pin);
      $("editDelivery").hidden = !form.hidden || expected.canEditDelivery === false;
    } catch {
      if (profile === expected) status.textContent = "Map unavailable. Check the Google Maps setup.";
    } finally {
      finish();
      if (pending && profile === expected && status.textContent === message) status.textContent = "";
    }
  }

  function show(next) {
    if (next && next === profile) return;
    profile = next;
    editVersion++;
    form.hidden = true;
    mapNode.hidden = true;
    if (marker) marker.gmpDraggable = false;
    $("editDelivery").hidden = !next || next.canEditDelivery === false;
    $("deliveryProfile").hidden = !next;
    $("savedAddress").textContent = next?.address || "No delivery address saved.";
    $("savedPin").textContent = next?.coordinates ? "Delivery pin saved" : "No delivery pin saved.";
    const mapLink = $("openDeliveryPin");
    mapLink.hidden = !next?.coordinates;
    if (next?.coordinates) mapLink.href = "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(next.coordinates.lat + "," + next.coordinates.lng);
    $("savedContact").textContent = next?.contactNumber ? "+" + next.countryCode + " " + next.contactNumber : "";
    $("savedLandmark").textContent = next?.landmark || "";
    $("savedAlternateNumber").textContent = next?.alternateNumber ? "Alternate phone " + next.alternateNumber : "";
    status.textContent = "";
    if (!next) return;
    if (!settings?.apiKey) {
      status.textContent = "The address map is awaiting setup.";
      return;
    }
    displayMap(next);
  }

  $("editDelivery").onclick = () => {
    if (profile?.canEditDelivery === false) return;
    editVersion++;
    $("deliveryCountry").value = "+" + (profile.countryCode || "91");
    $("deliveryPhone").value = profile.contactNumber || "";
    $("deliveryCountry").readOnly = profile.contactEditable === false;
    $("deliveryPhone").readOnly = profile.contactEditable === false;
    $("contactEditNote").hidden = profile.contactEditable !== false;
    $("deliveryAddress").value = profile.address || "";
    pin = profile.coordinates || null;
    $("deliverySearch").value = profile.address || "";
    $("deliveryLandmark").value = profile.landmark || "";
    $("deliveryAlternate").value = profile.alternateNumber || "";
    form.hidden = false;
    $("editDelivery").hidden = true;
    if (marker) marker.gmpDraggable = true;
    $("deliveryAddress").focus();
  };
  $("cancelDelivery").onclick = () => {
    editVersion++;
    form.hidden = true;
    $("editDelivery").hidden = false;
    if (marker) marker.gmpDraggable = false;
    place(profile.coordinates);
    if (pin && map) map.panTo(pin);
    status.textContent = "";
  };
  $("centrePin").onclick = () => { if (!saving && map) place(map.getCenter()); };
  $("findDelivery").onclick = async () => {
    const address = $("deliverySearch").value.trim();
    if (!address || saving || !geocoder) return;
    const version = ++editVersion;
    const previousPin = pin;
    status.textContent = "Searching for the address…";
    const finish = MFBPending.start(status, $("findDelivery"));
    try {
      const { results } = await geocoder.geocode({ address, region: "IN", bounds: map.getBounds() });
      if (version !== editVersion || previousPin !== pin || saving) return;
      const point = results[0]?.geometry?.location;
      if (!point) throw new Error("Address not found");
      // Centre the map on the search result. The member chooses the precise pin.
      map.setCenter(point);
      map.setZoom(18);
      status.textContent = "Check the location, then click the map or set the pin at the map centre.";
    } catch {
      if (version === editVersion && previousPin === pin && !saving)
        status.textContent = "Address search failed. Try a street and locality, or place the pin manually.";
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
    if (!pin || saving || !geocoder) return;
    const selectedPin = pin;
    const version = editVersion;
    status.textContent = "Finding the address…";
    const finish = MFBPending.start(status, $("lookupAddress"));
    try {
      const { results } = await geocoder.geocode({ location: selectedPin });
      if (version !== editVersion || selectedPin !== pin || saving) return;
      if (!results[0]?.formatted_address) throw new Error("Address not found");
      $("addressSuggestion").textContent = "Near this pin: " + results[0].formatted_address;
      status.textContent = "Enter your full delivery address, including your door number.";
    } catch {
      if (version === editVersion && selectedPin === pin)
        status.textContent = "Address not found. Enter it manually and keep the selected pin.";
    } finally {
      finish();
    }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (saving) return;
    const version = editVersion;
    saving = true;
    $("saveDelivery").disabled = true;
    $("cancelDelivery").disabled = true;
    if (marker) marker.gmpDraggable = false;
    status.textContent = "Saving your delivery details…";
    const finish = MFBPending.start(status, $("saveDelivery"));
    try {
      await MFB.mutate("saveMemberDetails", {
        countryCode: $("deliveryCountry").value, phone: $("deliveryPhone").value,
        address: $("deliveryAddress").value, coordinates: pin,
        landmark: $("deliveryLandmark").value,
        alternateNumber: $("deliveryAlternate").value,
      });
      if (version !== editVersion) return;
      await refreshAccount();
      if (profile) status.textContent = "Your details have been saved.";
    } catch (error) {
      if (version === editVersion) status.textContent = error.message;
    } finally {
      finish();
      saving = false;
      $("saveDelivery").disabled = false;
      $("cancelDelivery").disabled = false;
      if (version === editVersion && marker) marker.gmpDraggable = true;
    }
  };
  return { show };
};
