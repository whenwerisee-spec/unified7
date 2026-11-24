/**
 * Bitcoin Core JSON-RPC read-only client.
 * Never embeds credentials and never exposes transaction broadcast methods.
 */

export interface BitcoinRpcConfig {
  url: string;
  rpcUser: string;
  rpcPassword: string;
}

const READ_ONLY_METHODS = new Set([
  'getblockchaininfo',
  'getblockcount',
  'getbestblockhash',
  'getnetworkinfo',
  'getmempoolinfo',
  'getblockhash',
  'getblockheader',
  'getrawtransaction',
  'gettxout',
  'gettxoutsetinfo',
  'scantxoutset',
  'listunspent'
]);

// BTC_RPC_* matches config/bitcoin.config.json. BITCOIN_RPC_* remains a
// compatibility alias for deployments that already use the older names.
export function getBitcoinRpcConfig(): BitcoinRpcConfig {
  return {
    url: String(process.env.BTC_RPC_URL || process.env.BITCOIN_RPC_URL || '').trim(),
    rpcUser: String(process.env.BTC_RPC_USER || process.env.BITCOIN_RPC_USER || '').trim(),
    rpcPassword: String(process.env.BTC_RPC_PASSWORD || process.env.BITCOIN_RPC_PASSWORD || '')
  };
}

function assertSecureRpcUrl(rawUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Bitcoin RPC URL must be a valid HTTPS URL or a loopback HTTP URL.');
  }
  const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopbackHosts.has(parsed.hostname))) {
    throw new Error('Bitcoin RPC credentials may only be sent over HTTPS or to a loopback HTTP endpoint.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Bitcoin RPC credentials must be supplied through the dedicated environment variables, not embedded in the URL.');
  }
}

export async function callBitcoinRpc(method: string, params: any[] = []): Promise<any> {
  if (!READ_ONLY_METHODS.has(method)) {
    throw new Error(`Bitcoin RPC method "${method}" is not permitted by the read-only client.`);
  }

  const config = getBitcoinRpcConfig();
  if (!config.url || !config.rpcUser || !config.rpcPassword) {
    throw new Error('BTC_RPC_URL, BTC_RPC_USER, and BTC_RPC_PASSWORD (or legacy BITCOIN_RPC_* aliases) must be explicitly configured.');
  }

  assertSecureRpcUrl(config.url);

  const credentials = Buffer.from(`${config.rpcUser}:${config.rpcPassword}`).toString('base64');
  const res = await fetch(config.url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Basic ${credentials}`
    },
    body: JSON.stringify({
      jsonrpc: '1.0',
      id: `unified-btc-${Date.now()}`,
      method,
      params
    })
  });

  if (!res.ok) {
    throw new Error(`Bitcoin RPC HTTP error! status: ${res.status} ${res.statusText}`);
  }

  const json = await res.json() as any;
  if (json.error) {
    throw new Error(`Bitcoin RPC Error: ${json.error.message} (code ${json.error.code})`);
  }

  return json.result;
}

export async function getLocalBitcoinBlockchainInfo() {
  try {
    const info = await callBitcoinRpc('getblockchaininfo', []);
    return {
      connected: true,
      chain: info.chain,
      blocks: info.blocks,
      headers: info.headers,
      verificationprogress: info.verificationprogress,
      pruned: info.pruned
    };
  } catch (e: any) {
    return {
      connected: false,
      error: e.message
    };
  }
}
