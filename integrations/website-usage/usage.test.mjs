import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { activeMilliseconds } from '../../assets/website-usage.js';
import worker, { dayBounds, validEvent } from './worker.mjs';

test('engagement stops after one minute of idle time and bounds IST days', () => {
  assert.equal(activeMilliseconds(10_000, 180_000, 30_000), 80_000);
  assert.equal(activeMilliseconds(120_000, 180_000, 30_000), 0);
  assert.equal(new Date(dayBounds('2026-12-17')[0]).toISOString(), '2026-12-16T18:30:00.000Z');
  assert.equal(dayBounds('2026-02-31'), null);
});

test('the collector deduplicates events and keeps verified sign-ins separate', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const adapter = {
    prepare(sql) {
      const query = db.prepare(sql);
      return { bind: (...args) => ({
        run: async () => query.run(...args),
        execute: () => /^\s*SELECT/i.test(sql) ? { results: query.all(...args) } : query.run(...args),
      }) };
    },
    async batch(statements) { return statements.map(statement => statement.execute()); },
  };
  const WEBSITE_ORIGIN = 'https://myfarmbox.in';
  const env = { WEBSITE_ORIGIN, DB: adapter, ENABLED: 'true',
    USAGE_LIMITER: { limit: async () => ({ success: true }) }, USAGE_SIGNIN_TOKEN: 'a'.repeat(32), USAGE_REPORT_TOKEN: 'b'.repeat(32) };
  const day = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  const event = { event: 'page_view', id: randomUUID(), visit: randomUUID(), session: randomUUID(), page: 'shop', surface: 'home_screen', ms: 0 };
  assert.equal(validEvent({ ...event, event: 'active_time', ms: 60001 }), false);
  assert.equal(validEvent({ ...event, event: 'checkout_started' }), false);
  assert.equal(validEvent({ ...event, event: 'first_home_screen', surface: 'browser' }), false);
  const payload = { device: randomUUID(), events: [event, { ...event, id: randomUUID(), event: 'active_time', ms: 16000 }] };
  function request(path, body, authorization, origin = WEBSITE_ORIGIN) {
    return worker.fetch(new Request('https://myfarmbox-website-usage.myfarmbox.workers.dev' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Origin: origin, 'CF-Connecting-IP': '192.0.2.1', ...(authorization ? { Authorization: 'Bearer ' + authorization } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }), env);
  }
  try {
    assert.equal((await request('/collect', payload, null, 'https://example.test')).status, 404);
    assert.equal((await request('/collect', payload)).status, 204);
    assert.equal((await request('/collect', payload)).status, 204);
    env.USAGE_LIMITER.limit = async () => ({ success: false });
    assert.equal((await request('/collect', payload)).status, 429);
    env.USAGE_LIMITER.limit = async () => ({ success: true });
    const login = { id: randomUUID(), role: 'member', subject: 'MEMBER-TEST', kind: 'fresh' };
    assert.equal((await request('/verified-signin', login, env.USAGE_REPORT_TOKEN)).status, 401);
    assert.equal((await request('/verified-signin', login, env.USAGE_SIGNIN_TOKEN)).status, 200);
    assert.equal((await request('/daily?day=' + day)).status, 401);
    const report = await (await request('/daily?day=' + day, null, env.USAGE_REPORT_TOKEN)).json();
    assert.equal(report.pages[0].views, 1);
    assert.equal(report.pages[0].active_seconds, 16);
    assert.equal(report.pages[0].measured_visits, 1);
    assert.equal(report.devices[0].devices, 1);
    assert.equal(report.logins.length, 1);
    assert.equal(report.logins[0].subject, 'MEMBER-TEST');
    env.ENABLED = 'false';
    assert.equal((await request('/collect', payload)).status, 503);
  } finally { db.close(); }
});
