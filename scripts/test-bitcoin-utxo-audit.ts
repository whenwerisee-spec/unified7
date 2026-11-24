import assert from 'node:assert/strict';
import { auditBitcoinAddressUtxos } from '../src/lib/bitcoin-utxo-audit';

const address = '1P5ZEDWTKTFGxQjZphgWPQUpe554WKDfHQ';
const txidA = 'a'.repeat(64);
const txidB = 'b'.repeat(64);
const tipHash = 'c'.repeat(64);

function mockFetcher(overrides: {
  utxos?: unknown;
  funded?: number;
  spent?: number;
  height?: string;
  hash?: string;
} = {}): typeof fetch {
  const utxos = overrides.utxos ?? [
    { txid: txidA, vout: 0, value: 2_000_000, status: { confirmed: true, block_height: 900_000 } },
    { txid: txidB, vout: 1, value: 1_557_311, status: { confirmed: true, block_height: 900_001 } },
    { txid: 'd'.repeat(64), vout: 0, value: 50_000, status: { confirmed: false } }
  ];
  return (async (input: RequestInfo | URL): Promise<Response> => {
    const url = String(input);
    if (url.endsWith('/blocks/tip/height')) return new Response(overrides.height ?? '977397', { status: 200 });
    if (url.endsWith('/blocks/tip/hash')) return new Response(overrides.hash ?? tipHash, { status: 200 });
    if (url.endsWith('/utxo')) return Response.json(utxos);
    if (url.endsWith('/address/' + address)) {
      return Response.json({
        chain_stats: {
          funded_txo_sum: overrides.funded ?? 3_557_311,
          spent_txo_sum: overrides.spent ?? 0,
          tx_count: 892
        }
      });
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
}

async function main() {
  const matched = await auditBitcoinAddressUtxos({
    address,
    expectedLedgerSats: 3_557_311,
    fetcher: mockFetcher()
  });
  assert.equal(matched.status, 'MATCHED');
  assert.equal(matched.confirmedUtxoCount, 2);
  assert.equal(matched.unconfirmedUtxoCount, 1);
  assert.equal(matched.confirmedBalanceSats, 3_557_311);
  assert.equal(matched.varianceSats, 0);
  assert.equal(matched.tipHeight, 977397);

  const ledgerMismatch = await auditBitcoinAddressUtxos({
    address,
    expectedLedgerSats: 3_557_312,
    fetcher: mockFetcher()
  });
  assert.equal(ledgerMismatch.status, 'DISCREPANCY');
  assert.equal(ledgerMismatch.varianceSats, -1);

  const providerMismatch = await auditBitcoinAddressUtxos({
    address,
    expectedLedgerSats: 3_557_311,
    fetcher: mockFetcher({ funded: 3_600_000 })
  });
  assert.equal(providerMismatch.status, 'DISCREPANCY');
  assert.match(providerMismatch.errors.join(' '), /UTXO sum does not equal Esplora/);

  const malformed = await auditBitcoinAddressUtxos({
    address,
    expectedLedgerSats: 3_557_311,
    fetcher: mockFetcher({ utxos: [{ txid: 'not-a-txid', vout: 0, value: 1, status: { confirmed: true, block_height: 1 } }] })
  });
  assert.equal(malformed.status, 'UNVERIFIED');
  assert.match(malformed.errors.join(' '), /invalid transaction ID/);

  const duplicate = await auditBitcoinAddressUtxos({
    address,
    expectedLedgerSats: 3_557_311,
    fetcher: mockFetcher({ utxos: [
      { txid: txidA, vout: 0, value: 2_000_000, status: { confirmed: true, block_height: 900_000 } },
      { txid: txidA, vout: 0, value: 1_557_311, status: { confirmed: true, block_height: 900_001 } }
    ] })
  });
  assert.equal(duplicate.status, 'UNVERIFIED');
  assert.match(duplicate.errors.join(' '), /Duplicate outpoint/);

  console.log('Bitcoin UTXO audit tests passed: MATCHED, ledger discrepancy, provider discrepancy, malformed outpoint, duplicate outpoint.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
