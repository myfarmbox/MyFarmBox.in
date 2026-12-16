const apiOrigin = 'https://push.myfarmbox.in';
const deviceKey = 'mfb.cutoff-reminder-device.v1';
const tokenPattern = /^[0-9a-f-]{36}$/;
let config;
let pilotCode = '';
let deviceToken;
let registration;
let subscription;

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  if (pilotCode) headers['X-MyFarmBox-Pilot'] = pilotCode;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(apiOrigin + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal,
    });
    if (!response.ok) throw Error('Reminder service unavailable');
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function decodeKey(key) {
  const base64 = key.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0));
}

function supportsPush(worker) {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = supported => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(supported);
    };
    const timer = setTimeout(() => finish(false), 700);
    channel.port1.onmessage = event => finish(event.data === 'mfb-cutoff-push-v1');
    worker.postMessage('mfb-cutoff-push-ready', [channel.port2]);
  });
}

const service = {
  async isReady(code = '') {
    pilotCode = code;
    config = await request('/config');
    if (!config.publicKey) return false;
    deviceToken = localStorage.getItem(deviceKey);
    if (!tokenPattern.test(deviceToken ?? '')) {
      deviceToken = crypto.randomUUID();
      localStorage.setItem(deviceKey, deviceToken);
    }
    // Require the member worker that can display a push, with a bounded readiness check.
    for (let attempt = 0; attempt < 5; attempt++) {
      registration = await navigator.serviceWorker.getRegistration('/');
      if (registration?.active?.scriptURL === location.origin + '/member-app-sw.js') {
        return supportsPush(registration.active);
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    return false;
  },

  get pilotAvailable() { return config?.mode === 'pilot'; },
  get pilot() { return Boolean(pilotCode); },
  testCode: '',

  async isSubscribed() {
    subscription = await registration.pushManager.getSubscription();
    if (!subscription) return false;
    const state = await request('/device', { token: deviceToken });
    const active = state.endpoint === subscription.endpoint;
    this.testCode = active && this.pilot ? state.testCode : '';
    return active;
  },

  async enable() {
    const key = decodeKey(config.publicKey);
    const existingKey = new Uint8Array(subscription?.options.applicationServerKey ?? []);
    if (existingKey.length &&
        (existingKey.length !== key.length || !key.every((byte, index) => byte === existingKey[index]))) {
      throw Error('The reminder signing key has changed');
    }
    subscription ??= await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
    await request('/device', { method: 'PUT', token: deviceToken, body: subscription.toJSON() });
  },

  async disable() {
    const subscription = await registration.pushManager.getSubscription();
    await request('/device', { method: 'DELETE', token: deviceToken });
    if (subscription && !await subscription.unsubscribe() &&
        await registration.pushManager.getSubscription()) {
      throw Error('Device unsubscribe failed');
    }
  },
};

export default service;
