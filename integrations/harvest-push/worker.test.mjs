import assert from 'node:assert/strict';
import { createECDH, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import webPush from 'web-push';
import worker, { allowedEndpoint, reminderWindow } from './worker.mjs';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const bindings = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return {
      bind(...args) {
        return {
          first: async () => statement.get(...args),
          all: async () => ({ results: statement.all(...args) }),
          run: async () => statement.run(...args),
        };
      },
      first: async () => statement.get(),
    };
  },
  async batch(statements) {
    return Promise.all(statements.map(statement => statement.run()));
  },
};
const keys = webPush.generateVAPIDKeys();
const env = {
  DB: bindings,
  SITE_ORIGIN: 'https://myfarmbox.in',
  PUSH_MODE: 'pilot',
  VAPID_PUBLIC_KEY: keys.publicKey,
  VAPID_PRIVATE_KEY: keys.privateKey,
  VAPID_SUBJECT: 'mailto:push@example.test',
  PUSH_PILOT_CODE: randomUUID(),
  PUSH_ADMIN_TOKEN: randomUUID(),
};

function call(path, { method = 'GET', body, token, pilot, origin = env.SITE_ORIGIN } = {}) {
  const headers = { Origin: origin };
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  if (pilot) headers['X-MyFarmBox-Pilot'] = pilot;
  return worker.fetch(new Request('https://push.myfarmbox.in' + path, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  }), env);
}

function subscription(endpoint) {
  return {
    endpoint,
    keys: {
      p256dh: createECDH('prime256v1').generateKeys().toString('base64url'),
      auth: randomBytes(16).toString('base64url'),
    },
  };
}

const phone = subscription('https://web.push.apple.com/test-phone');
const otherPhone = subscription('https://fcm.googleapis.com/fcm/send/other-phone');
const pilot = env.PUSH_PILOT_CODE;
const pilotToken = randomUUID();
const liveToken = randomUUID();
const monday = Date.parse('2026-12-21T11:30:00Z');
const thursday = Date.parse('2026-12-24T11:30:00Z');

assert.equal(reminderWindow(monday, monday).delivery, 'Wednesday');
assert.equal(reminderWindow(thursday, thursday).delivery, 'Sunday');
assert.equal(reminderWindow(monday - 60_000, monday), null);
assert.equal(reminderWindow(monday, monday + 120 * 60_000), null);
assert.equal(allowedEndpoint('https://apple.push.apple.com.example.com/test'), false);
assert.equal(allowedEndpoint('https://fcm.googleapis.com@another.example/test'), false);
assert.equal(allowedEndpoint('https://127.0.0.1/test'), false);
assert.equal((await call('/config', { origin: 'https://another.example' })).status, 404);
assert.equal((await (await call('/config')).json()).publicKey, null);
assert.equal((await (await call('/config', { pilot })).json()).publicKey, keys.publicKey);
assert.equal((await call('/device', { method: 'PUT', token: pilotToken, body: phone })).status, 503);
assert.equal((await call('/device', { method: 'PUT', token: pilotToken, body: phone, pilot })).status, 200);
const status = await (await call('/device', { token: pilotToken, pilot })).json();
assert.equal(status.endpoint, phone.endpoint);
assert.equal((await call('/test/' + status.testCode, { method: 'POST' })).status, 401);

const fetchOriginal = globalThis.fetch;
const nowOriginal = Date.now;
const sent = [];
let resultStatus = 201;
try {
  globalThis.fetch = async (endpoint, options) => {
    sent.push({ endpoint, options });
    return new Response(null, { status: resultStatus });
  };
  Date.now = () => monday;
  await worker.scheduled({ scheduledTime: monday }, env);
  assert.equal(sent.length, 0);
  assert.equal((await call('/test/' + status.testCode, { method: 'POST', token: env.PUSH_ADMIN_TOKEN })).status, 200);
  assert.equal(sent[0].endpoint, phone.endpoint);
  assert.equal(sent[0].options.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(sent[0].options.redirect, 'error');

  env.PUSH_MODE = 'live';
  assert.equal((await (await call('/device', { token: pilotToken })).json()).endpoint, null);
  assert.equal((await call('/device', { method: 'PUT', token: liveToken, body: otherPhone })).status, 200);
  await worker.scheduled({ scheduledTime: monday }, env);
  await worker.scheduled({ scheduledTime: monday }, env);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].endpoint, otherPhone.endpoint);
  assert.equal(Number(sent[1].options.headers.TTL), 7200);

  Date.now = () => thursday;
  resultStatus = 410;
  await worker.scheduled({ scheduledTime: thursday }, env);
  assert.equal(sent.length, 3);
  assert.equal((await (await call('/device', { token: liveToken })).json()).endpoint, null);
  assert.equal((await call('/device', { method: 'DELETE', token: pilotToken })).status, 200);
  assert.equal((await call('/test/' + status.testCode, { method: 'POST', token: env.PUSH_ADMIN_TOKEN })).status, 404);
} finally {
  globalThis.fetch = fetchOriginal;
  Date.now = nowOriginal;
  db.close();
}

console.log('PASS pilot isolation, device consent and removal, encrypted test request, cutoff scheduling and duplicate suppression');
