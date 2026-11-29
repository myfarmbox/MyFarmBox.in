'use strict';

const products = [
  { id: 'Product-15', name: 'Tomato', tamil: 'தக்காளி', unit: 'kg', opening: 12000, code: 'MFB-TOMATO' },
  { id: 'sample-chilli', name: 'Green Chilli', tamil: 'பச்சை மிளகாய்', unit: 'kg', opening: 2750, code: 'MFB-CHILLI' },
  { id: 'Product-1', name: 'Okra', tamil: 'வெண்டை', unit: 'kg', opening: 4000, code: 'MFB-OKRA' },
  { id: 'sample-coconut', name: 'Coconut', tamil: 'தேங்காய்', unit: 'pcs', opening: 8, code: 'MFB-COCONUT' },
  { id: 'Product-170', name: 'Groundnut Oil', tamil: 'கடலை எண்ணெய்', unit: 'L', opening: 3500, code: 'MFB-OIL' }
];
const units = { kg: [['kg', 1000], ['g', 1]], L: [['L', 1000], ['mL', 1]], pcs: [['pcs', 1]] };
const productById = id => products.find(product => product.id === id);
const storageKey = 'mfb-stock-inward-pilot-v1';
const farmsKey = 'mfb-stock-inward-farms-v1';
const weightService = 0x181d;
const weightMeasurement = 0x2a9d;
const $ = id => document.getElementById(id);
const entry = $('entry');
const packing = $('packing');
const productSelect = $('product');
const supplier = $('supplier');
const quantity = $('quantity');
const unit = $('unit');
let view = 'stock';
let source = 'manual';
let scaleDevice;
let scaleReady = false;
let allowScale = false;
let cameraStream;
let cameraActive = false;
let receiving = false;

function ledger() {
  return JSON.parse(localStorage.getItem(storageKey) || '[]');
}

function withStorageLock(key, commit) {
  return navigator.locks ? navigator.locks.request(key, commit) : Promise.resolve().then(commit);
}

function storeMovement(createMovement) {
  return withStorageLock(storageKey, () => {
    const rows = ledger();
    const movement = createMovement(rows);
    localStorage.setItem(storageKey, JSON.stringify([...rows, movement]));
    return movement;
  });
}

function farmName(value) {
  return value.trim().replace(/\s+/g, ' ');
}

function farmKey(value) {
  return farmName(value).normalize('NFC').toLowerCase();
}

function farmDirectory() {
  const saved = JSON.parse(localStorage.getItem(farmsKey) || '[]');
  const previous = ledger().map(row => row.supplier).filter(Boolean);
  const farms = new Map();
  for (const name of ['Demo Farm', ...saved, ...previous]) {
    const key = farmKey(name);
    if (key && !farms.has(key)) farms.set(key, farmName(name));
  }
  return farms;
}

function renderFarms(selected = supplier.value) {
  const names = [...farmDirectory().values()].sort((a, b) => a.localeCompare(b));
  supplier.replaceChildren(new Option('Choose a farm or supplier', ''));
  for (const name of names) supplier.add(new Option(name, name));
  supplier.value = names.includes(selected) ? selected : '';
  updateConfirm();
}

async function saveFarms() {
  const button = $('saveFarms');
  const input = $('farmNames');
  const status = $('farmFeedback');
  const names = input.value.split(/\r?\n/).map(farmName).filter(Boolean);
  if (!names.length || names.some(name => name.length > 80)) {
    feedback(status, 'Enter a farm name of 80 characters or fewer on each line.', true);
    return;
  }
  button.disabled = true;
  try {
    const result = await withStorageLock(farmsKey, () => {
      const farms = farmDirectory();
      const before = farms.size;
      for (const name of names) {
        const key = farmKey(name);
        if (!farms.has(key)) farms.set(key, name);
      }
      localStorage.setItem(farmsKey, JSON.stringify([...farms.values()]));
      return { added: farms.size - before, selected: farms.get(farmKey(names[0])) };
    });
    renderFarms(names.length === 1 ? result.selected : supplier.value);
    $('farmEditor').open = false;
    input.value = '';
    feedback(status, result.added ? result.added + (result.added === 1 ? ' farm saved.' : ' farms saved.') : 'These farm names are already saved.');
    supplier.focus();
  } catch {
    feedback(status, 'Could not save the farm list. Please retry.', true);
  } finally {
    button.disabled = false;
  }
}

function balance(product, rows = ledger()) {
  return rows.reduce((total, row) => row.product === product.id ? total + row.amount : total, product.opening);
}

function display(amount, unitName) {
  const value = unitName === 'pcs' ? amount : amount / 1000;
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(value) + ' ' + unitName;
}

function feedback(element, message, error = false) {
  element.textContent = message;
  element.classList.toggle('error', error);
}

function setUnits(select, product) {
  select.replaceChildren(new Option('Choose unit', ''));
  for (const [value] of units[product?.unit] || []) select.add(new Option(value, value));
}

function readAmount(product, input, select) {
  const factor = units[product.unit].find(([value]) => value === select.value)?.[1];
  const scaled = Number(input.value) * factor;
  const amount = Math.round(scaled);
  if (!Number.isFinite(scaled) || amount < 1 || Math.abs(amount - scaled) > 1e-6) {
    throw new Error('Enter a positive quantity in whole grams, millilitres or pieces.');
  }
  return amount;
}

function renderStock() {
  const rows = ledger();
  const today = new Date().toDateString();
  const list = $('stock');
  list.replaceChildren();
  for (const product of products) {
    const relevant = rows.filter(row => row.product === product.id && row.amount > 0 && new Date(row.at).toDateString() === today);
    const amount = view === 'stock' ? balance(product, rows) : relevant.reduce((sum, row) => sum + row.amount, 0);
    if (view === 'today' && amount === 0) continue;
    const li = document.createElement('li');
    const label = document.createElement('div');
    const name = document.createElement('b');
    const tamil = document.createElement('small');
    const value = document.createElement('strong');
    name.textContent = product.name;
    tamil.textContent = product.tamil;
    value.textContent = display(amount, product.unit);
    label.append(name, tamil);
    li.append(label, value);
    list.append(li);
  }
  if (!list.children.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No pilot stock received today.';
    list.append(li);
  }
}

function updateConfirm() {
  $('confirm').disabled = receiving || !productSelect.value || !unit.value || !quantity.value || !quantity.validity.valid || !supplier.value;
}

function selectProduct(id) {
  const product = productById(id);
  productSelect.value = product?.id || '';
  setUnits(unit, product);
  quantity.value = product ? '1' : '';
  source = 'manual';
  allowScale = product?.unit === 'kg';
  $('productHint').textContent = product ? display(balance(product), product.unit) + ' currently in stock' : 'Choose from the sample product list.';
  $('weightSource').textContent = allowScale && scaleReady ? 'Waiting for a new scale reading.' : 'Enter the net weight after taring the crate.';
  updateConfirm();
}

function applyWeight(kg, simulated = false) {
  if (productById(productSelect.value)?.unit !== 'kg' || (!allowScale && !simulated)) return;
  const grams = Math.round(kg * 1000);
  if (!Number.isFinite(grams) || grams <= 0) return;
  quantity.value = (grams / 1000).toFixed(3);
  unit.value = 'kg';
  source = simulated ? 'simulation' : 'bluetooth';
  $('weightSource').textContent = simulated ? 'Simulated reading · 6.500 kg' : 'From scale · ' + quantity.value + ' kg';
  updateConfirm();
}

function decodeWeight(packet) {
  if (packet.byteLength < 3) return null;
  const raw = packet.getUint16(1, true);
  if (raw === 0xffff) return null;
  const pounds = (packet.getUint8(0) & 1) !== 0;
  return pounds ? raw * 0.01 * 0.45359237 : raw * 0.005;
}

async function connectScale() {
  if (scaleDevice?.gatt?.connected) {
    scaleDevice.gatt.disconnect();
    return;
  }
  if (!navigator.bluetooth) {
    $('scaleStatus').textContent = 'Bluetooth is unavailable here';
    $('weightSource').textContent = 'Open the HTTPS pilot link directly in Chrome on Android, or enter weight manually.';
    return;
  }
  const connect = $('connect');
  connect.disabled = true;
  $('scaleStatus').textContent = 'Choose your Bluetooth scale';
  try {
    scaleDevice = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [weightService] });
    const connectedDevice = scaleDevice;
    const server = await connectedDevice.gatt.connect();
    const service = await server.getPrimaryService(weightService);
    const reading = await service.getCharacteristic(weightMeasurement);
    reading.addEventListener('characteristicvaluechanged', event => {
      const weight = decodeWeight(event.target.value);
      if (weight !== null) applyWeight(weight);
    });
    await reading.startNotifications();
    scaleReady = true;
    $('scaleStatus').textContent = connectedDevice.name || 'Bluetooth scale connected';
    $('weightSource').textContent = 'Tare the crate, then weigh the selected product.';
    connect.textContent = 'Disconnect';
    connectedDevice.addEventListener('gattserverdisconnected', () => {
      scaleReady = false;
      $('scaleStatus').textContent = 'Scale disconnected';
      $('weightSource').textContent = 'Reconnect or enter the net weight manually.';
      connect.textContent = 'Connect scale';
    }, { once: true });
  } catch (error) {
    scaleDevice?.gatt?.disconnect();
    scaleReady = false;
    $('scaleStatus').textContent = 'Scale not connected';
    $('weightSource').textContent = error.name === 'NotFoundError'
      ? 'No device selected or standard weight service found. Try again or enter weight manually.'
      : 'Could not read the standard Bluetooth weight service. Enter weight manually.';
  } finally {
    connect.disabled = false;
  }
}

function stopCamera() {
  cameraActive = false;
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = undefined;
  $('video').srcObject = null;
  $('video').hidden = true;
  $('camera').textContent = 'Open camera';
}

async function openCamera() {
  if (cameraActive) {
    stopCamera();
    return;
  }
  const hint = $('cameraHint');
  const button = $('camera');
  button.disabled = true;
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
    const video = $('video');
    video.srcObject = cameraStream;
    await video.play();
    video.hidden = false;
    cameraActive = true;
    button.textContent = 'Close camera';
    if (!window.BarcodeDetector) {
      hint.textContent = 'Live preview is on. This browser cannot read labels. Choose the product manually.';
      return;
    }
    const supported = await BarcodeDetector.getSupportedFormats();
    const formats = ['qr_code', 'ean_13', 'ean_8', 'code_128'].filter(format => supported.includes(format));
    if (!formats.length) {
      hint.textContent = 'Live preview is on. Label scanning is unavailable here.';
      return;
    }
    const detector = new BarcodeDetector({ formats });
    hint.textContent = 'Point the camera at a product label.';
    const scan = async () => {
      if (!cameraActive) return;
      try {
        const codes = await detector.detect(video);
        if (!cameraActive) return;
        const product = products.find(item => codes.some(code => [item.code, item.id].includes(code.rawValue.trim())));
        if (product) {
          selectProduct(product.id);
          hint.textContent = 'Matched label · ' + product.name;
          stopCamera();
          return;
        }
        if (codes.length) hint.textContent = 'This label is outside the sample catalogue. Select the product manually.';
      } catch {
        hint.textContent = 'Label scan unavailable. Select the product manually.';
        return;
      }
      setTimeout(scan, 300);
    };
    void scan();
  } catch {
    stopCamera();
    hint.textContent = 'Camera unavailable. Check permissions or select the product manually.';
  } finally {
    button.disabled = false;
  }
}

for (const product of products) {
  for (const select of [productSelect, $('packProduct')]) {
    select.add(new Option(product.name + ' · ' + product.tamil, product.id));
  }
}
setUnits($('packUnit'));
renderFarms();
selectProduct('');
renderStock();
productSelect.addEventListener('change', () => selectProduct(productSelect.value));
$('packProduct').addEventListener('change', () => setUnits($('packUnit'), productById($('packProduct').value)));
$('sampleScan').addEventListener('click', () => {
  selectProduct('Product-15');
  $('cameraHint').textContent = 'Sample match · Tomato';
});
$('sampleWeight').addEventListener('click', () => {
  if (!productSelect.value) selectProduct('Product-15');
  if (productById(productSelect.value).unit !== 'kg') {
    $('weightSource').textContent = 'Select a product measured by weight to simulate a reading.';
    return;
  }
  applyWeight(6.5, true);
});
$('camera').addEventListener('click', openCamera);
$('connect').addEventListener('click', connectScale);
for (const element of [quantity, unit]) element.addEventListener('input', () => {
  source = 'manual';
  allowScale = false;
  $('weightSource').textContent = 'Manual entry.';
  updateConfirm();
});
supplier.addEventListener('change', updateConfirm);
$('saveFarms').addEventListener('click', saveFarms);
window.addEventListener('pagehide', stopCamera);
window.addEventListener('storage', event => {
  if (event.key === storageKey) renderStock();
  if (event.key === farmsKey || event.key === storageKey) renderFarms();
});

entry.addEventListener('submit', async event => {
  event.preventDefault();
  const button = $('confirm');
  if (button.disabled) return;
  receiving = true;
  updateConfirm();
  try {
    const product = productById(productSelect.value);
    const receipt = {
      product: product.id, amount: readAmount(product, quantity, unit),
      source, supplier: supplier.value, at: new Date().toISOString()
    };
    const movement = await storeMovement(() => receipt);
    feedback($('feedback'), display(movement.amount, product.unit) + ' ' + product.name + ' added · ' + display(balance(product), product.unit) + ' now in stock.');
    selectProduct('');
    renderStock();
  } catch (error) {
    feedback($('feedback'), error.message || 'Could not save this entry. Please retry.', true);
  } finally {
    receiving = false;
    updateConfirm();
  }
});

packing.addEventListener('submit', async event => {
  event.preventDefault();
  const button = packing.querySelector('button[type=submit]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const product = productById($('packProduct').value);
    const order = $('order').value.trim().toUpperCase();
    if (!order) throw new Error('Enter an order reference.');
    const amount = readAmount(product, $('packQuantity'), $('packUnit'));
    await storeMovement(rows => {
      if (rows.some(row => row.order === order && row.product === product.id)) throw new Error('This product was already deducted for the order.');
      if (amount > balance(product, rows)) throw new Error('Insufficient stock for this quantity.');
      return { product: product.id, amount: -amount, order, at: new Date().toISOString() };
    });
    feedback($('packFeedback'), display(amount, product.unit) + ' packed · ' + display(balance(product), product.unit) + ' left in stock.');
    renderStock();
  } catch (error) {
    feedback($('packFeedback'), error.message || 'Could not save this order. Please retry.', true);
  } finally {
    button.disabled = false;
  }
});

for (const [id, target] of [['balance', 'stock'], ['today', 'today']]) {
  $(id).addEventListener('click', () => {
    view = target;
    $('balance').setAttribute('aria-pressed', String(view === 'stock'));
    $('today').setAttribute('aria-pressed', String(view === 'today'));
    renderStock();
  });
}
