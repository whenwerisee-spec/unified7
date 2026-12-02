/**
 * Bitcoin Core JSON-RPC & Local Node Integration Client
 * For mlaframboisemm-dotcom/unified
 * Connects directly to local Bitcoin Core (bitcoind) via JSON-RPC.
 */

export interface BitcoinRpcConfig {
  url: string;
  rpcUser: string;
  rpcPassword: string;
}

export function getBitcoinRpcConfig(): BitcoinRpcConfig {
  return {
    url: String(process.env.BITCOIN_RPC_URL || '').trim(),
    rpcUser: String(process.env.BITCOIN_RPC_USER || '').trim(),
    rpcPassword: String(process.env.BITCOIN_RPC_PASSWORD || '').trim(),
  };
}

export async function callBitcoinRpc(method: string, params: any[] = []): Promise<any> {
  const config = getBitcoinRpcConfig();
  if (!config.url || !config.rpcUser || !config.rpcPassword) {
    throw new Error('Bitcoin Core RPC is not configured. Set BITCOIN_RPC_URL, BITCOIN_RPC_USER, and BITCOIN_RPC_PASSWORD in the server secret store.');
  }
  let rpcUrl: URL;
  try {
    rpcUrl = new URL(config.url);
  } catch {
    throw new Error('Bitcoin Core RPC URL is invalid.');
  }
  const isLoopback = ['localhost', '127.0.0.1', '::1'].includes(rpcUrl.hostname);
  if (rpcUrl.protocol !== 'https:' && !(rpcUrl.protocol === 'http:' && isLoopback)) {
    throw new Error('Bitcoin Core RPC must use HTTPS unless it is bound to loopback.');
  }
  if (rpcUrl.username || rpcUrl.password) {
    throw new Error('Do not embed Bitcoin RPC credentials in the URL; use the secret store.');
  }
  const credentials = Buffer.from(`${config.rpcUser}:${config.rpcPassword}`).toString('base64');

  const res = await fetch(rpcUrl.toString(), {
    signal: AbortSignal.timeout(8000),
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Basic ${credentials}`,
    },
    body: JSON.stringify({
      jsonrpc: '1.0',
      id: `unified-btc-${Date.now()}`,
      method,
      params,
    }),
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
      pruned: info.pruned,
    };
  } catch (e: any) {
    return {
      connected: false,
      error: e instanceof Error ? e.message : 'Bitcoin Core RPC connection failed.',
    };
  }
}
