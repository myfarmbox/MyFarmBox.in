const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class DeliveryMap {
  constructor(node, options) {
    this.center = options.center;
    this.options = options;
    this.listeners = new Map();
  }
  setCenter(center) { this.center = center; }
  panTo(center) { this.setCenter(center); }
  getCenter() { return this.center; }
  setZoom(zoom) { this.zoom = zoom; }
  setOptions(options) { Object.assign(this.options, options); }
  addListener(event, callback) { this.listeners.set(event, callback); }
}

(async () => {
  const root = path.resolve(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "account/index.html"), "utf8");
  const nodes = Object.fromEntries([...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => [id, {
    hidden: true, textContent: "", value: "",
    focus() {},
    classList: { add() {}, remove() {} },
    removeAttribute(name) { delete this[name]; },
  }]));
  const requests = [];
  let map, marker, observe;
  let profile = {
    id: "test-member", address: "17 Example Street", coordinates: { lat: 11, lng: 77 },
    contactNumber: "9000000000", alternateNumber: "9000000001", countryCode: "91",
  };
  const google = { maps: { importLibrary: async library => ({
    maps: { Map: class extends DeliveryMap { constructor(...args) { super(...args); map = this; } } },
    marker: { AdvancedMarkerElement: class { constructor() { marker = this; } } },
    geocoding: { Geocoder: class {} },
  })[library] } };
  const window = { MFB_MAPS: { apiKey: "test" }, google };
  const context = vm.createContext({
    window, google, document: { getElementById: id => nodes[id] },
    IntersectionObserver: class {
      constructor(callback) { observe = callback; }
      observe() {}
      disconnect() {}
    },
    MFBPending: { start: () => () => {} },
    MFB: { mutate: async (action, data) => {
      requests.push([action, JSON.parse(JSON.stringify(data))]);
      profile = { ...profile, ...data };
    } },
  });
  vm.runInContext(fs.readFileSync(path.join(root, "assets/address-editor.js"), "utf8"), context);
  const editor = window.createDeliveryEditor(async () => editor.show(profile));
  const settle = () => new Promise(setImmediate);

  editor.show(profile);
  assert.equal(map, undefined, "Preview waits until the address card is in view");
  observe([{ isIntersecting: true }]);
  await settle();
  assert.equal(marker.position.lat, 11);
  assert.equal(map.options.gestureHandling, "none");
  assert.equal(nodes.deliveryCenterMarker.hidden, true);

  nodes.editDelivery.onclick();
  await settle();
  assert.equal(nodes.deliveryCenterMarker.hidden, false);
  assert.equal(map.options.gestureHandling, "greedy");
  assert.equal(marker.map, null);
  map.setCenter({ lat: 11.123456, lng: 76.654321 });
  map.listeners.get("idle")();
  assert.equal(requests.length, 0, "Moving the map updates the draft only");
  nodes.cancelDelivery.onclick();
  observe([{ isIntersecting: true }]);
  await settle();
  assert.equal(marker.position.lat, 11, "Cancel restores the saved location");

  nodes.editDelivery.onclick();
  await settle();
  map.setCenter({ lat: 11.777777, lng: 76.555555 });
  nodes.deliveryLandmark.value = "Blue gate";
  await nodes.deliveryForm.onsubmit({ preventDefault() {} });
  assert.deepEqual(requests.at(-1), ["saveMemberDetails", {
    countryCode: "+91", phone: "9000000000", address: "17 Example Street",
    coordinates: { lat: 11.777777, lng: 76.555555 },
    landmark: "Blue gate", alternateNumber: "9000000001",
  }]);
  assert.equal(nodes.deliveryForm.hidden, true);
  observe([{ isIntersecting: true }]);
  await settle();
  assert.equal(marker.position.lat, 11.777777);

  profile = { ...profile, coordinates: null };
  editor.show(profile);
  assert.equal(nodes.deliveryMapFrame.hidden, true);
  nodes.editDelivery.onclick();
  await settle();
  await nodes.deliveryForm.onsubmit({ preventDefault() {} });
  assert.equal(requests.at(-1)[1].coordinates, null, "The default map center is never saved implicitly");
  editor.show(null);
  assert.equal(nodes.deliveryProfile.hidden, true);
  assert.equal(marker.map, null, "Sign-out clears the saved pin from the map");
  console.log("PASS lazy preview, fixed-pin editing, cancel, save, absent pin and sign-out");
})().catch(error => { console.error(error); process.exitCode = 1; });
