// Call this from the deployed authentication Worker after fresh or resumed
// member/team authentication has been verified. Never use request-supplied IDs.
export function reportVerifiedSignIn(ctx, env, { eventId, subject, role, kind }) {
  if (!env.USAGE_SIGNIN_TOKEN || !env.USAGE_SIGNIN_URL) return;
  ctx.waitUntil((async () => {
    const response = await fetch(env.USAGE_SIGNIN_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.USAGE_SIGNIN_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: eventId, subject, role, kind }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    await response.body?.cancel();
  })().catch(() => {}));
}
