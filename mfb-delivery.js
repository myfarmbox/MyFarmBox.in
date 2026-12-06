(() => {
  const coverageMap = document.querySelector('#coverage-map');
  const coverageStatus = document.querySelector('#coverage-status');
  const dialog = document.querySelector('#delivery-check');

  const postcode = document.querySelector('#delivery-postcode');
  const mapNode = document.querySelector('#delivery-map');
  const status = document.querySelector('#delivery-map-status');
  const coordinates = document.querySelector('#delivery-coordinates');
  const name = document.querySelector('#delivery-name');
  const family = document.querySelector('#delivery-family');
  const send = document.querySelector('#delivery-send');
  const fallback = document.querySelector('#delivery-fallback');
  let map, marker, geocoder, location, mapsPromise, whatsapp, searchVersion = 0;
  let mapsScriptPromise, mapsAuthorizationFailed = false;

  function clearLocation() {
    location = null;
    coordinates.textContent = '';
    send.disabled = true;
    if (marker) marker.map = null;
  }

  function placePin(point) {
    const lat = typeof point.lat === 'function' ? point.lat() : point.lat;
    const lng = typeof point.lng === 'function' ? point.lng() : point.lng;
    location = { lat, lng };
    marker.position = location;
    marker.map = map;
    coordinates.textContent = `Selected pin: ${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    status.textContent = '';
    send.disabled = false;
  }

  function loadMaps() {
    const key = window.MFB_MAPS?.apiKey;
    if (!key || mapsAuthorizationFailed) return Promise.reject(new Error('The delivery map is unavailable.'));
    if (window.google?.maps?.importLibrary) return Promise.resolve();
    mapsScriptPromise ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const callback = 'mfbDeliveryMapsReady';
      const timer = setTimeout(fail, 15000);
      function fail() {
        clearTimeout(timer);
        delete window[callback];
        script.remove();
        reject(new Error('The delivery map couldn’t load.'));
      }
      window[callback] = () => {
        clearTimeout(timer);
        delete window[callback];
        resolve();
      };
      script.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({
        key, loading: 'async', callback, region: 'IN'
      });
      script.onerror = fail;
      document.head.append(script);
    }).catch(error => {
      mapsScriptPromise = null;
      throw error;
    });
    return mapsScriptPromise;
  }

  function showMapFailure() {
    ++searchVersion;
    clearLocation();
    mapNode.hidden = true;
    fallback.hidden = false;
    status.textContent = 'The delivery map is unavailable. You can still ask us on WhatsApp.';
  }

  function showCoverageFailure() {
    coverageMap.hidden = true;
    coverageStatus.hidden = false;
    coverageStatus.textContent = 'The coverage map is unavailable. Use Check delivery in your area to ask us.';
  }

  window.gm_authFailure = () => {
    mapsAuthorizationFailed = true;
    if (coverageMap) showCoverageFailure();
    if (dialog?.open) showMapFailure();
  };

  async function initCoverageMap() {
    const finish = MFBPending.start(coverageStatus);
    try {
      const response = await fetch('data/delivery-coverage.json');
      if (!response.ok) throw new Error('Coverage areas unavailable.');
      const points = await response.json();
      if (!points.length) throw new Error('No coverage areas available.');
      await loadMaps();
      const [{ Map }, { AdvancedMarkerElement, PinElement }] = await Promise.all([
        google.maps.importLibrary('maps'),
        google.maps.importLibrary('marker')
      ]);
      if (mapsAuthorizationFailed) return;
      const deliveryAreas = new Map(coverageMap, {
        center: points[0],
        zoom: 12,
        minZoom: 9,
        maxZoom: 14,
        mapId: window.MFB_MAPS.mapId || 'DEMO_MAP_ID',
        disableDefaultUI: true,
        zoomControl: true,
        clickableIcons: false,
        gestureHandling: 'cooperative',
        backgroundColor: '#eaf0e6'
      });
      const bounds = new google.maps.LatLngBounds();
      for (const position of points) {
        const pin = new PinElement({ background: '#245339', borderColor: '#163b29', glyphColor: '#f7f7ef' });
        const marker = new AdvancedMarkerElement({ map: deliveryAreas, position });
        marker.append(pin);
        bounds.extend(position);
      }
      if (points.length > 1) deliveryAreas.fitBounds(bounds, 42);
      coverageStatus.hidden = true;
    } catch {
      showCoverageFailure();
    } finally {
      finish();
    }
  }

  if (coverageMap && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      initCoverageMap();
    }, { rootMargin: '150px' });
    observer.observe(coverageMap);
  } else if (coverageMap) {
    initCoverageMap();
  }

  if (typeof dialog?.showModal !== 'function') return;

  async function initMap() {
    await loadMaps();
    const [{ Map }, { AdvancedMarkerElement }, { Geocoder }] = await Promise.all([
      google.maps.importLibrary('maps'),
      google.maps.importLibrary('marker'),
      google.maps.importLibrary('geocoding')
    ]);
    if (mapsAuthorizationFailed) throw new Error('The delivery map is unavailable.');
    map = new Map(mapNode, {
      center: { lat: 11.0168, lng: 76.9558 },
      zoom: 12,
      mapId: window.MFB_MAPS.mapId || 'DEMO_MAP_ID',
      streetViewControl: false,
      mapTypeControl: false,
      gestureHandling: 'cooperative'
    });
    marker = new AdvancedMarkerElement({ title: 'Your delivery location', gmpDraggable: true });
    geocoder = new Geocoder();
    map.addListener('click', event => {
      if (!dialog.open || mapNode.hidden || !event.latLng) return;
      ++searchVersion;
      placePin(event.latLng);
    });
    marker.addListener('dragend', () => {
      if (!dialog.open || mapNode.hidden) return;
      ++searchVersion;
      placePin(marker.position);
    });
  }

  function ensureMap() {
    mapsPromise ??= initMap().catch(error => {
      mapsPromise = null;
      throw error;
    });
    return mapsPromise;
  }

  document.querySelectorAll('[data-delivery-check]').forEach(link => {
    link.addEventListener('click', async event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!dialog.open) {
        event.preventDefault();
        whatsapp = new URL(link.href);
        dialog.showModal();
      }
      const request = searchVersion;
      const finish = MFBPending.start(map ? null : status);
      if (!map) {
        mapNode.hidden = false;
        fallback.hidden = true;
        status.textContent = 'Loading map…';
      }
      try {
        await ensureMap();
        if (dialog.open && searchVersion === request && !mapNode.hidden) status.textContent = '';
      } catch {
        if (dialog.open) showMapFailure();
      } finally {
        finish();
      }
    });
  });

  dialog.addEventListener('close', () => {
    ++searchVersion;
    if (!mapNode.hidden) status.textContent = '';
  });

  postcode.addEventListener('input', () => {
    ++searchVersion;
    clearLocation();
    if (!mapNode.hidden) status.textContent = '';
  });

  document.querySelector('#delivery-search').addEventListener('submit', async event => {
    event.preventDefault();
    const pinCode = postcode.value;
    const request = ++searchVersion;
    clearLocation();
    if (!map) mapNode.hidden = false;
    status.textContent = 'Searching for your PIN code…';
    const finish = MFBPending.start(status);
    try {
      await ensureMap();
      if (!dialog.open || searchVersion !== request || mapNode.hidden) return;
      const { results } = await geocoder.geocode({
        componentRestrictions: { country: 'IN', postalCode: pinCode }
      });
      if (!dialog.open || searchVersion !== request || mapNode.hidden) return;
      if (!results.length) {
        status.textContent = 'PIN code not found. Check the number or tap your location on the map.';
        return;
      }
      placePin(results[0].geometry.location);
      map.setCenter(location);
      map.setZoom(16);
      status.textContent = 'Move the pin to your exact delivery location.';
    } catch (error) {
      if (!dialog.open || searchVersion !== request) return;
      if (!map) {
        showMapFailure();
      } else {
        status.textContent = String(error).includes('ZERO_RESULTS')
          ? 'PIN code not found. Check the number or tap your location on the map.'
          : 'PIN code search is unavailable. Try again or tap your location on the map.';
      }
    } finally {
      finish();
    }
  });

  name.addEventListener('input', () => name.setCustomValidity(''));
  document.querySelector('#delivery-details').addEventListener('submit', event => {
    event.preventDefault();
    if (!location || !whatsapp || !Number.isSafeInteger(family.valueAsNumber)) return;
    if (!name.value.trim()) {
      name.setCustomValidity('Enter your name.');
      name.reportValidity();
      return;
    }
    const point = `${location.lat.toFixed(6)},${location.lng.toFixed(6)}`;
    const mapLink = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(point);
    whatsapp.searchParams.set('text', [
      'Hi MyFarmBox, could you confirm delivery to my location?',
      `Name: ${name.value.trim()}`,
      `Family size: ${family.valueAsNumber}`,
      `Latitude, longitude: ${point}`,
      `Location: ${mapLink}`
    ].join('\n'));
    dialog.close();
    window.location.assign(whatsapp.href);
  });
})();
