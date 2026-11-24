/**
 * Read-only Bitcoin mainnet address query.
 * Requires an explicitly configured address; never uses a sample balance or local ledger fallback.
 */
const address = String(
  process.env.MARSHALL_BTC_ADDRESS ||
  process.env.BTC_WALLET_ADDRESS ||
  process.env.VITE_MARSHALL_BTC_ADDRESS ||
  ''
).trim();

const valid = /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/i.test(address);
if (!valid) {
  throw new Error('BITCOIN_ADDRESS_NOT_CONFIGURED_OR_INVALID');
}

const providers = [
  `https://mempool.space/api/address/${encodeURIComponent(address)}`,
  `https://blockstream.info/api/address/${encodeURIComponent(address)}`
];

let lastError: unknown = null;
for (const url of providers) {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error(`HTTP_${response.status}`);
    const data: any = await response.json();
    const chain = data?.chain_stats;
    const mempool = data?.mempool_stats || {};
    if (!chain) throw new Error('INVALID_ADDRESS_RESPONSE');

    const confirmedSats = BigInt(String(chain.funded_txo_sum)) - BigInt(String(chain.spent_txo_sum));
    const pendingSats = BigInt(String(mempool.funded_txo_sum || 0)) - BigInt(String(mempool.spent_txo_sum || 0));
    if (confirmedSats < 0n) throw new Error('NEGATIVE_BALANCE');

    const result = {
      source: url.includes('mempool.space') ? 'mempool.space' : 'blockstream.info',
      network: 'Bitcoin Mainnet',
      address,
      confirmedBalanceSats: confirmedSats.toString(),
      confirmedBalanceBtc: (Number(confirmedSats) / 1e8).toFixed(8),
      pendingBalanceSats: pendingSats.toString(),
      pendingBalanceBtc: (Number(pendingSats) / 1e8).toFixed(8),
      confirmedTxCount: Number(chain.tx_count || 0),
      pendingTxCount: Number(mempool.tx_count || 0),
      queriedAt: new Date().toISOString()
    };
    process.stdout.write(JSON.stringify(result, null, 2) + '\\n');
    process.exit(0);
  } catch (error) {
    lastError = error;
  }
}
throw new Error(`BITCOIN_ADDRESS_QUERY_FAILED: ${String(lastError)}`);
