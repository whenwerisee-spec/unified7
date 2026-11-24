import assert from 'node:assert/strict';
import router from '../api/custom-api';

type MockResponse = {
  statusCode: number;
  body: any;
  status(code: number): MockResponse;
  json(value: any): MockResponse;
};

function invoke(method: string, path: string) {
  const stack = (router as any).stack as any[];
  const layer = stack.find((item) =>
    item.route?.path === path &&
    (item.route?.methods?.[method.toLowerCase()] || item.route?.methods?._all)
  );
  assert.ok(layer, `Expected route ${method} ${path} to exist`);
  const handler = layer.route.stack[layer.route.stack.length - 1].handle;
  const response: MockResponse = {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
  handler({ method, path, body: {}, query: {} }, response, (error?: unknown) => {
    if (error) throw error;
  });
  return response;
}

const unavailableRoutes = [
  ['/api/coinbase/send', 'post', 'COINBASE_SEND_ADAPTER_NOT_CONFIGURED'],
  ['/api/coinbase/trade', 'post', 'COINBASE_TRADE_ADAPTER_NOT_CONFIGURED'],
  ['/api/coinbase/withdraw', 'post', 'COINBASE_WITHDRAWAL_ADAPTER_NOT_CONFIGURED'],
  ['/api/coinbase/deposit', 'post', 'COINBASE_DEPOSIT_ADAPTER_NOT_CONFIGURED'],
  ['/api/coinbase/config', 'get', 'COINBASE_CONFIGURATION_NOT_VERIFIED'],
  ['/api/coinbase/balances', 'get', 'COINBASE_BALANCE_ADAPTER_NOT_CONFIGURED'],
  ['/api/coinbase/quiz', 'post', 'QUIZ_REWARD_ADAPTER_NOT_CONFIGURED'],
  ['/api/coinbase/test', 'get', 'COINBASE_CONNECTIVITY_NOT_VERIFIED'],
  ['/api/runtime/config', 'get', 'RUNTIME_CONFIGURATION_NOT_VERIFIED'],
  ['/api/dev/run-tests', 'post', 'TEST_RUNNER_NOT_CONNECTED'],
  ['/api/auth/reset-password', 'post', 'SECURE_PASSWORD_RECOVERY_NOT_CONFIGURED'],
  ['/api/withdraw/redirect', 'post', 'BANK_WITHDRAWAL_OAUTH_NOT_CONFIGURED'],
  ['/api/withdraw/callback', 'get', 'BANK_WITHDRAWAL_CALLBACK_NOT_CONFIGURED']
] as const;

for (const [path, method, error] of unavailableRoutes) {
  const result = invoke(method, path);
  assert.equal(result.statusCode, 503, `${method.toUpperCase()} ${path} must fail closed`);
  assert.equal(result.body.success, false);
  assert.equal(result.body.error, error);
  if (path.includes('/send') || path.includes('/withdraw/redirect') ||
      path.includes('/coinbase/deposit') || path.includes('/coinbase/trade')) {
    assert.equal(result.body.status, 'NOT_EXECUTED');
    assert.equal(result.body.ledgerChanged, false);
    assert.equal(result.body.externalExecution, false);
    assert.equal(result.body.txId, undefined, 'must not fabricate a transaction identifier');
  }
}

// Money-moving Coinbase compatibility routes must have requireAuth middleware
// before their terminal handler. This guards against accidentally re-exposing
// a disabled endpoint as an unauthenticated public route.
for (const path of ['/api/coinbase/send', '/api/coinbase/withdraw', '/api/coinbase/trade']) {
  const layer = (router as any).stack.find((item: any) => item.route?.path === path);
  assert.ok(layer, `Expected protected route ${path}`);
  assert.ok(layer.route.stack.length >= 2, `${path} must retain authentication middleware`);
}

console.log(`Financial compatibility route tests passed: ${unavailableRoutes.length} fail-closed routes and protected Coinbase money-movement routes verified.`);
