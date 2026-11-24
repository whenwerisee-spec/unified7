import assert from 'node:assert/strict';
import { callBitcoinRpc, getBitcoinRpcConfig } from '../server/bitcoin-rpc-client';

const envNames = [
  'BTC_RPC_URL', 'BTC_RPC_USER', 'BTC_RPC_PASSWORD',
  'BITCOIN_RPC_URL', 'BITCOIN_RPC_USER', 'BITCOIN_RPC_PASSWORD'
] as const;
const originalEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
const originalFetch = globalThis.fetch;

function clearRpcEnv() {
  for (const name of envNames) delete process.env[name];
}

async function main() {
  try {
    clearRpcEnv();
    process.env.BTC_RPC_URL = 'http://127.0.0.1:18443';
    process.env.BTC_RPC_USER = 'test-user';
    process.env.BTC_RPC_PASSWORD = 'test-password';
    assert.deepEqual(getBitcoinRpcConfig(), {
      url: 'http://127.0.0.1:18443',
      rpcUser: 'test-user',
      rpcPassword: 'test-password'
    });

    let requestBody: any;
    let requestAuthorization = '';
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      requestBody = JSON.parse(String(init?.body));
      requestAuthorization = new Headers(init?.headers).get('Authorization') || '';
      return Response.json({ result: { chain: 'main', blocks: 100, headers: 100 }, error: null });
    }) as typeof fetch;

    const result = await callBitcoinRpc('getblockchaininfo');
    assert.equal(result.chain, 'main');
    assert.equal(requestBody.method, 'getblockchaininfo');
    assert.equal(requestAuthorization, `Basic ${Buffer.from('test-user:test-password').toString('base64')}`);

    process.env.BTC_RPC_URL = 'http://rpc.example.com:8332';
    await assert.rejects(
      () => callBitcoinRpc('getblockchaininfo'),
      /only be sent over HTTPS or to a loopback HTTP endpoint/
    );

    process.env.BTC_RPC_URL = 'https://rpc.example.com:8332';
    globalThis.fetch = (async () => Response.json({ result: { chain: 'main' }, error: null })) as typeof fetch;
    assert.equal((await callBitcoinRpc('getblockchaininfo')).chain, 'main');

    process.env.BTC_RPC_URL = 'http://127.0.0.1:18443';
    let broadcastAttempted = false;
    globalThis.fetch = (async () => {
      broadcastAttempted = true;
      return Response.json({ result: 'unexpected' });
    }) as typeof fetch;
    await assert.rejects(
      () => callBitcoinRpc('sendrawtransaction', ['deadbeef']),
      /not permitted by the read-only client/
    );
    assert.equal(broadcastAttempted, false, 'blocked methods must not issue an HTTP request');

    clearRpcEnv();
    process.env.BITCOIN_RPC_URL = 'http://127.0.0.1:18444';
    process.env.BITCOIN_RPC_USER = 'legacy-user';
    process.env.BITCOIN_RPC_PASSWORD = 'legacy-password';
    assert.equal(getBitcoinRpcConfig().url, 'http://127.0.0.1:18444');
    assert.equal(getBitcoinRpcConfig().rpcUser, 'legacy-user');

    clearRpcEnv();
    await assert.rejects(
      () => callBitcoinRpc('getblockchaininfo'),
      /must be explicitly configured/
    );

    console.log('Bitcoin RPC client tests passed: documented env names, legacy aliases, authenticated read-only request, HTTPS enforcement, loopback HTTP allowance, broadcast rejection, and missing-credential fail-closed behavior.');
  } finally {
    globalThis.fetch = originalFetch;
    for (const name of envNames) {
      if (originalEnv[name] === undefined) delete process.env[name];
      else process.env[name] = originalEnv[name];
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
