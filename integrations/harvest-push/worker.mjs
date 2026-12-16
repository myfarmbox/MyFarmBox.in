import webPush from 'web-push';
import { timingSafeEqual } from 'node:crypto';

const minute = 60_000;
const batchSize = 30;
const pilotHeader = 'X-MyFarmBox-Pilot';

function matches(provided, expected) {
  if (!provided || !expected || provided.length !== expected.length) return false;
  const encoder = new TextEncoder();
  const left = encoder.encode(provided);
  const right = encoder.encode(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function json(value, status = 200, origin) {
  const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return Response.json(value, { status, headers });
}

function configured(env) {
  return env.DB && /^[A-Za-z0-9_-]{87}$/.test(env.VAPID_PUBLIC_KEY ?? '') &&
    /^[A-Za-z0-9_-]{43}$/.test(env.VAPID_PRIVATE_KEY ?? '') &&
    env.VAPID_SUBJECT?.startsWith('mailto:');
}

export function allowedEndpoint(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  let url;
  try { url = new URL(value); } catch { return false; }
  const host = url.hostname;
  const provider = host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com' ||
    host === 'push.apple.com' || host.endsWith('.push.apple.com');
  return url.protocol === 'https:' && provider && !url.port && !url.username &&
    !url.password && !url.hash && url.pathname.length > 1;
}

async function readSubscription(request) {
  if (!request.body || !request.headers.get('Content-Type')?.startsWith('application/json')) return null;
  const reader = request.body.getReader();
  const data = new TextDecoder();
  let bytes = 0;
  let content = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 4096) {
      await reader.cancel();
      return null;
    }
    content += data.decode(value, { stream: true });
  }
  let input;
  try { input = JSON.parse(content + data.decode()); } catch { return null; }
  if (!allowedEndpoint(input?.endpoint) || typeof input?.keys?.p256dh !== 'string' ||
      !/^[A-Za-z0-9_-]{87}$/.test(input.keys.p256dh) || typeof input.keys.auth !== 'string' ||
      !/^[A-Za-z0-9_-]{22}$/.test(input.keys.auth)) return null;
  return input;
}

function bearer(request) {
  return request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]+)$/)?.[1];
}

async function deviceId(token) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(token ?? '')) return null;
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Buffer.from(hash).toString('hex');
}

async function send(env, device, payload, ttl, topic) {
  if (!allowedEndpoint(device.endpoint)) return 'remove';
  try {
    const outgoing = webPush.generateRequestDetails({
      endpoint: device.endpoint,
      keys: { p256dh: device.public_key, auth: device.auth },
    }, JSON.stringify(payload), {
      vapidDetails: {
        subject: env.VAPID_SUBJECT,
        publicKey: env.VAPID_PUBLIC_KEY,
        privateKey: env.VAPID_PRIVATE_KEY,
      },
      contentEncoding: 'aes128gcm',
      TTL: ttl,
      topic,
    });
    const response = await fetch(outgoing.endpoint, {
      method: outgoing.method,
      headers: outgoing.headers,
      body: outgoing.body,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    await response.body?.cancel();
    if (response.ok) return 'sent';
    return [404, 410].includes(response.status) ? 'remove' : 'retry';
  } catch {
    return 'retry';
  }
}

async function handleRequest(request, env) {
  const path = new URL(request.url).pathname;
  const origin = request.headers.get('Origin');
  if (path.startsWith('/test/') && request.method === 'POST') {
    if (!configured(env) || !matches(bearer(request), env.PUSH_ADMIN_TOKEN)) {
      return json({ error: 'Unauthorized' }, 401);
    }
    const id = path.slice(6);
    if (!/^[0-9a-f]{64}$/.test(id)) return json({ error: 'Invalid device code' }, 400);
    const device = await env.DB.prepare('SELECT * FROM devices WHERE id = ?').bind(id).first();
    if (!device) return json({ error: 'Device not found' }, 404);
    const result = await send(env, device, { type: 'test' }, 120, 'mfb-test');
    if (result === 'remove') {
      await env.DB.prepare('DELETE FROM devices WHERE id = ? AND endpoint = ?').bind(id, device.endpoint).run();
    }
    return json({ result }, result === 'sent' ? 200 : 502);
  }
  if (origin !== env.SITE_ORIGIN || !['/config', '/device'].includes(path)) {
    return json({ error: 'Not found' }, 404);
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: {
      'Access-Control-Allow-Origin': origin, Vary: 'Origin',
      'Access-Control-Allow-Methods': 'GET, PUT, DELETE',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, ' + pilotHeader,
    } });
  }
  const pilot = env.PUSH_MODE === 'pilot';
  const live = env.PUSH_MODE === 'live';
  const ready = configured(env) && (live || (pilot && matches(request.headers.get(pilotHeader), env.PUSH_PILOT_CODE)));
  if (path === '/config' && request.method === 'GET') {
    if (ready) await env.DB.prepare('SELECT id FROM devices LIMIT 1').first();
    return json({ mode: pilot ? 'pilot' : live ? 'live' : 'off', publicKey: ready ? env.VAPID_PUBLIC_KEY : null }, 200, origin);
  }
  if (path !== '/device') return json({ error: 'Not found' }, 404, origin);
  const id = await deviceId(bearer(request));
  if (!id) return json({ error: 'Device authorization required' }, 401, origin);
  if (request.method === 'DELETE' && configured(env)) {
    await env.DB.prepare('DELETE FROM devices WHERE id = ?').bind(id).run();
    return json({ removed: true }, 200, origin);
  }
  if (!ready) return json({ error: 'Reminders unavailable' }, 503, origin);
  if (request.method === 'GET') {
    const device = await env.DB.prepare('SELECT endpoint FROM devices WHERE id = ? AND pilot = ?').bind(id, Number(pilot)).first();
    return json({ endpoint: device?.endpoint ?? null, testCode: pilot && device ? id : null }, 200, origin);
  }
  if (request.method !== 'PUT') return json({ error: 'Method not allowed' }, 405, origin);
  const subscription = await readSubscription(request);
  if (!subscription) return json({ error: 'Invalid subscription' }, 400, origin);

  // The existing auth secret proves ownership if the browser lost its local device token.
  const owner = await env.DB.prepare('SELECT id, auth FROM devices WHERE endpoint = ?').bind(subscription.endpoint).first();
  if (owner && owner.id !== id && !matches(owner.auth, subscription.keys.auth)) {
    return json({ error: 'Subscription already registered' }, 409, origin);
  }
  const update = env.DB.prepare(`INSERT INTO devices (id, endpoint, public_key, auth, pilot, created_at)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET
    endpoint = excluded.endpoint, public_key = excluded.public_key, auth = excluded.auth, pilot = excluded.pilot`)
    .bind(id, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth, Number(pilot), Date.now());
  if (owner && owner.id !== id) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM devices WHERE id = ? AND endpoint = ? AND auth = ?')
        .bind(owner.id, subscription.endpoint, owner.auth),
      update,
    ]);
  } else {
    await update.run();
  }
  return json({ registered: true }, 200, origin);
}

export function reminderWindow(scheduledTime, now) {
  const india = new Date(scheduledTime + 330 * minute);
  const day = india.getUTCDay();
  const time = india.getUTCHours() * 60 + india.getUTCMinutes();
  if (![1, 4].includes(day) || time < 17 * 60 || time >= 18 * 60 + 45) return null;
  const cutoff = scheduledTime - (time - 17 * 60) * minute + 120 * minute;
  if (now < scheduledTime || now >= cutoff - 15 * minute) return null;
  return { cycle: india.toISOString().slice(0, 10), delivery: day === 1 ? 'Wednesday' : 'Sunday', cutoff };
}

async function scheduled(controller, env) {
  if (env.PUSH_MODE !== 'live' || !configured(env)) return;
  const now = Date.now();
  const window = reminderWindow(controller.scheduledTime, now);
  if (!window) return;
  const slot = Math.floor(controller.scheduledTime / (5 * minute));
  const { results: claims } = await env.DB.prepare(`INSERT INTO deliveries
    (cycle, device_id, attempts, last_slot)
    SELECT ?, devices.id, 1, ? FROM devices
    LEFT JOIN deliveries ON deliveries.device_id = devices.id AND deliveries.cycle = ?
    WHERE devices.pilot = 0 AND (deliveries.device_id IS NULL OR
      (deliveries.finished = 0 AND deliveries.attempts < 3 AND deliveries.last_slot < ?))
    ORDER BY COALESCE(deliveries.attempts, 0), devices.created_at, devices.id
    LIMIT ?
    ON CONFLICT(cycle, device_id) DO UPDATE SET attempts = attempts + 1, last_slot = excluded.last_slot
    RETURNING device_id`).bind(window.cycle, slot, window.cycle, slot, batchSize).all();
  if (claims.length) {
    const ids = claims.map(claim => claim.device_id);
    const placeholders = ids.map(() => '?').join(',');
    const { results: devices } = await env.DB.prepare(`SELECT * FROM devices WHERE id IN (${placeholders})`)
      .bind(...ids).all();
    const outcomes = [];
    // Keep concurrent outbound connections within the Workers limit.
    for (let offset = 0; offset < devices.length; offset += 5) {
      const batch = devices.slice(offset, offset + 5);
      outcomes.push(...await Promise.all(batch.map(async device => {
        const ttl = Math.floor((window.cutoff - Date.now()) / 1000);
        if (ttl < 1) return null;
        const result = await send(env, device, { type: 'cutoff', delivery: window.delivery }, ttl, 'mfb-' + window.cycle);
        if (result === 'sent') return env.DB.prepare('UPDATE deliveries SET finished = 1 WHERE cycle = ? AND device_id = ?')
          .bind(window.cycle, device.id);
        if (result === 'remove') return env.DB.prepare('DELETE FROM devices WHERE id = ? AND endpoint = ?')
          .bind(device.id, device.endpoint);
        return null;
      })));
    }
    const updates = outcomes.filter(Boolean);
    if (updates.length) await env.DB.batch(updates);
  }
  if (slot % 12 === 6) {
    const oldest = new Date(now - 28 * 24 * 60 * minute).toISOString().slice(0, 10);
    await env.DB.prepare('DELETE FROM deliveries WHERE cycle < ?').bind(oldest).run();
  }
}

export default {
  async fetch(request, env) {
    try { return await handleRequest(request, env); }
    catch {
      const origin = request.headers.get('Origin') === env.SITE_ORIGIN ? env.SITE_ORIGIN : undefined;
      return json({ error: 'Reminder service unavailable' }, 503, origin);
    }
  },
  scheduled,
};
