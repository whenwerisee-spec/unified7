import assert from 'node:assert/strict';

async function run() {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '4021';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'abcdefghijklmnopqrstuvwxyzABCDEF012345';

  await import('../server.ts');
  await new Promise((resolve) => setTimeout(resolve, 1500));

  const state = `test_state_${Date.now()}`;
  const callbackRes = await fetch(
    `http://localhost:4021/api/withdraw/callback?state=${encodeURIComponent(state)}`,
    { redirect: 'manual' }
  );

  assert.equal(callbackRes.status, 302, `callback did not redirect: ${callbackRes.status}`);
  const location = String(callbackRes.headers.get('location') || '');
  assert.ok(location, 'callback redirect location missing');

  const callbackUrl = new URL(location, 'https://www.pay.sovereigns.ca');
  assert.equal(callbackUrl.searchParams.has('code'), false, 'callback must not manufacture an authorization code');
  assert.equal(
    callbackUrl.searchParams.get('warning'),
    'BANK_AUTHORIZATION_CODE_MISSING',
    'callback should explicitly report missing bank authorization'
  );

  const finalizeRes = await fetch('http://localhost:4021/api/v1/interac/finalize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transfer_id: state,
      selected_bank_key: 'tangerine',
      oauth_authorization_token: 'synthetic-test-token'
    })
  });
  assert.equal(finalizeRes.status, 401, 'unauthenticated finalization must be rejected before processing');

  console.log('callback_status', callbackRes.status);
  console.log('callback_has_authorization_code', callbackUrl.searchParams.has('code'));
  console.log('callback_warning', callbackUrl.searchParams.get('warning'));
  console.log('unauthenticated_finalize_status', finalizeRes.status);
  console.log('Interac callback synthetic-authorization regression check passed.');
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err?.stack || String(err));
    process.exit(1);
  });
