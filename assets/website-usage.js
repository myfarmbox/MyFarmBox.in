const visitorKey = 'mfb.usage-device.v1';
const sessionKey = 'mfb.usage-session.v1';
const pauseAfter = 60_000;
const sessionTimeout = 30 * 60_000;
const deviceLifetime = 90 * 24 * 60 * 60_000;
const pageNames = { '': 'home', products: 'shop', cart: 'cart', account: 'account', community: 'community' };

export function activeMilliseconds(start, now, interaction) {
  return Math.max(0, Math.round(Math.min(now, interaction + pauseAfter) - start));
}

export function startUsage(endpoint, bufferedEvents = []) {
  const name = location.pathname.replace(/^\/|\/?(?:index\.html)?$/g, '');
  const page = pageNames[name];
  if (!page || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  let device;
  try {
    if (localStorage.getItem('mfb.usage-opt-out') === '1') return;
    device = JSON.parse(localStorage.getItem(visitorKey) || 'null');
    if (!device?.id || Date.now() - device.created >= deviceLifetime) {
      device = { id: crypto.randomUUID(), created: Date.now() };
      localStorage.setItem(visitorKey, JSON.stringify(device));
    }
  } catch { return; }
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const surface = standalone ? 'home_screen' : 'browser';
  const visit = crypto.randomUUID();
  let queue = [];
  let sending = false;
  let lastInteraction = performance.now();
  let started = document.visibilityState === 'visible' ? lastInteraction : null;

  function session() {
    const now = Date.now();
    try {
      let saved = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
      if (!saved?.id || now - saved.seen >= sessionTimeout) {
        saved = { id: crypto.randomUUID(), seen: now };
      }
      saved.seen = now;
      sessionStorage.setItem(sessionKey, JSON.stringify(saved));
      return saved.id;
    } catch { return visit; }
  }

  function record(event, ms = 0) {
    if (queue.length >= 48) return;
    queue.push({ id: crypto.randomUUID(), event, page, surface, session: session(), visit, ms });
  }

  async function flush() {
    if (sending || !queue.length || !navigator.onLine) return;
    sending = true;
    const batch = queue.slice(0, 12);
    try {
      const result = await fetch(endpoint, {
        method: 'POST', body: JSON.stringify({ device: device.id, events: batch }),
        keepalive: true, credentials: 'omit', mode: 'cors', referrerPolicy: 'no-referrer',
        signal: globalThis.AbortSignal?.timeout?.(9000),
      });
      if (result.ok || [400, 403, 413].includes(result.status)) queue = queue.slice(batch.length);
    } catch {
      // Analytics never gates a member action. The next available flush can retry.
    } finally {
      sending = false;
    }
  }

  function checkpoint(now = performance.now()) {
    if (started === null) return;
    const elapsed = activeMilliseconds(started, now, lastInteraction);
    if (elapsed >= 1000) record('active_time', Math.min(elapsed, pauseAfter));
    started = null;
  }

  function interaction() {
    const now = performance.now();
    if (started === null || now - lastInteraction >= pauseAfter) {
      checkpoint(now);
      started = document.visibilityState === 'visible' ? now : null;
    }
    lastInteraction = now;
  }

  function visibility() {
    const now = performance.now();
    if (document.visibilityState === 'hidden') {
      checkpoint(now);
      void flush();
    } else {
      lastInteraction = now;
      started = now;
    }
  }

  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', () => { checkpoint(); void flush(); });
  window.addEventListener('pageshow', event => { if (event.persisted) visibility(); });
  window.addEventListener('online', () => void flush());
  for (const type of ['pointerdown', 'keydown', 'scroll']) {
    window.addEventListener(type, interaction, { passive: true });
  }
  window.addEventListener('mfb-usage-action', ({ detail }) => {
    if (['install_click', 'install_confirmed', 'checkout_started', 'checkout_completed'].includes(detail)) record(detail);
  });
  record('page_view');
  if (standalone && !device.openedHomeScreen) {
    try {
      device.openedHomeScreen = true;
      localStorage.setItem(visitorKey, JSON.stringify(device));
      record('first_home_screen');
    } catch {}
  }
  for (const event of bufferedEvents) record(event);
  const timer = setInterval(() => {
    const now = performance.now();
    if (started !== null) {
      checkpoint(now);
      if (now - lastInteraction < pauseAfter) started = now;
    }
    void flush();
  }, 20_000);
  window.addEventListener('pagehide', event => { if (!event.persisted) clearInterval(timer); });
  void flush();
}
