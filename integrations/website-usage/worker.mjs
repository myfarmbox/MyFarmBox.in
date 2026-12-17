const pages = new Set(['home', 'shop', 'cart', 'account', 'community']);
const events = new Set(['page_view', 'active_time', 'install_click', 'install_confirmed', 'first_home_screen', 'checkout_started', 'checkout_completed']);
const surfaces = new Set(['browser', 'home_screen']);
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const reference = /^[A-Za-z0-9_-]{1,100}$/;
const dayMs = 86_400_000;

function json(body, status = 200, origin) {
  const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  return Response.json(body, { status, headers });
}

async function authorized(request, expected) {
  const supplied = request.headers.get('Authorization');
  if (typeof expected !== 'string' || expected.length < 32 || !supplied?.startsWith('Bearer ')) return false;
  const compare = new TextEncoder();
  const [a, b] = await Promise.all([supplied.slice(7), expected].map(value =>
    crypto.subtle.digest('SHA-256', compare.encode(value))));
  let difference = 0;
  const left = new Uint8Array(a), right = new Uint8Array(b);
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}

async function readJson(request, limit = 8192) {
  if (!request.body) throw new RangeError();
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new RangeError();
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

export function validEvent(item) {
  return item && uuid.test(item.id ?? '') && uuid.test(item.session ?? '') && uuid.test(item.visit ?? '') &&
    pages.has(item.page) && events.has(item.event) && surfaces.has(item.surface) &&
    Number.isInteger(item.ms) && (item.event === 'active_time' ? item.ms >= 1000 && item.ms <= 60000 : item.ms === 0) &&
    (!item.event.startsWith('checkout_') || item.page === 'cart') &&
    (item.event !== 'first_home_screen' || item.surface === 'home_screen');
}

export function dayBounds(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) return null;
  const utc = Date.parse(day + 'T00:00:00Z');
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== day) return null;
  const from = utc - 330 * 60_000;
  return [from, from + dayMs];
}

async function dashboard(env, from, to) {
  const [pages, funnels, devices, logins] = await env.DB.batch([
    env.DB.prepare(`SELECT surface,page,
        SUM(event='page_view') AS views,
        COUNT(DISTINCT CASE WHEN event='active_time' THEN visit END) AS measured_visits,
        ROUND(SUM(active_ms)/1000.0) AS active_seconds
      FROM usage_events WHERE ts>=? AND ts<? GROUP BY surface,page ORDER BY surface,page`).bind(from, to),
    env.DB.prepare(`SELECT surface, event,
        COUNT(*) AS events, COUNT(DISTINCT session) AS sessions
      FROM usage_events WHERE ts>=? AND ts<? AND (event IN ('install_click','install_confirmed',
        'first_home_screen','checkout_started','checkout_completed') OR (event='page_view' AND page='cart'))
      GROUP BY surface,event ORDER BY surface,event`).bind(from, to),
    env.DB.prepare(`SELECT surface,COUNT(DISTINCT device) AS devices
      FROM usage_events WHERE ts>=? AND ts<? AND event='page_view' GROUP BY surface`).bind(from, to),
    env.DB.prepare(`SELECT id,ts,role,subject,kind FROM verified_signins WHERE ts>=? AND ts<? ORDER BY ts,id LIMIT 1001`).bind(from, to),
  ]);
  return { pages: pages.results, funnels: funnels.results, devices: devices.results,
    logins: logins.results.slice(0, 1000), signinsTruncated: logins.results.length > 1000 };
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const origin = request.headers.get('Origin');
    try {
      if (path === '/daily' && request.method === 'GET') {
        if (!await authorized(request, env.USAGE_REPORT_TOKEN)) return json({ error: 'Unauthorized' }, 401);
        const day = new URL(request.url).searchParams.get('day');
        const bounds = dayBounds(day);
        if (!bounds) return json({ error: 'Invalid report date' }, 400);
        return json({ day, ...await dashboard(env, ...bounds) });
      }
      if (path === '/verified-signin' && request.method === 'POST') {
        if (env.ENABLED !== 'true') return json({ error: 'Paused' }, 503);
        if (!await authorized(request, env.USAGE_SIGNIN_TOKEN)) return json({ error: 'Unauthorized' }, 401);
        const entry = await readJson(request, 1024);
        if (!entry || !reference.test(entry.id ?? '') || !reference.test(entry.subject ?? '') ||
            !['member', 'team'].includes(entry.role) || !['fresh', 'resumed'].includes(entry.kind)) {
          return json({ error: 'Invalid sign-in event' }, 400);
        }
        await env.DB.prepare(`INSERT OR IGNORE INTO verified_signins (id,ts,role,subject,kind) VALUES (?,?,?,?,?)`)
          .bind(entry.id, Date.now(), entry.role, entry.subject, entry.kind).run();
        return json({ ok: true });
      }
      if (path !== '/collect' || !origin || origin !== env.WEBSITE_ORIGIN) return json({ error: 'Not found' }, 404);
      if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin);
      if (env.ENABLED !== 'true') return json({ error: 'Paused' }, 503, origin);
      const rateKey = request.headers.get('CF-Connecting-IP');
      if (!rateKey || !env.USAGE_LIMITER) return json({ error: 'Rate limiter unavailable' }, 503, origin);
      const rate = await env.USAGE_LIMITER.limit({ key: rateKey });
      if (!rate.success) return json({ error: 'Rate limit exceeded' }, 429, origin);
      const batch = await readJson(request);
      if (!batch || !uuid.test(batch.device ?? '') || !Array.isArray(batch.events) ||
          batch.events.length < 1 || batch.events.length > 12 || !batch.events.every(validEvent)) {
        return json({ error: 'Invalid usage events' }, 400, origin);
      }
      const timestamp = Date.now();
      await env.DB.batch(batch.events.map(event => env.DB.prepare(
        `INSERT OR IGNORE INTO usage_events (id,ts,device,session,visit,surface,page,event,active_ms)
          VALUES (?,?,?,?,?,?,?,?,?)`
      ).bind(event.id, timestamp, batch.device, event.session, event.visit, event.surface, event.page, event.event, event.ms)));
      return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': origin, 'Cache-Control': 'no-store', Vary: 'Origin' } });
    } catch (error) {
      const allowedOrigin = origin === env.WEBSITE_ORIGIN ? origin : undefined;
      if (error instanceof SyntaxError) return json({ error: 'Invalid JSON' }, 400, allowedOrigin);
      if (error instanceof RangeError) return json({ error: 'Invalid request size' }, 413, allowedOrigin);
      return json({ error: 'Usage service unavailable' }, 503, allowedOrigin);
    }
  },

  async scheduled(controller, env) {
    const cutoff = controller.scheduledTime - 90 * dayMs;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM usage_events WHERE ts < ?').bind(cutoff),
      env.DB.prepare('DELETE FROM verified_signins WHERE ts < ?').bind(cutoff),
    ]);
  },
};
