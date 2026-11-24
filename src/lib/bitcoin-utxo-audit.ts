import * as bitcoin from 'bitcoinjs-lib';

export type BitcoinAuditStatus = 'MATCHED' | 'DISCREPANCY' | 'UNVERIFIED';
export type BitcoinAuditNetwork = 'mainnet' | 'testnet';

export interface BitcoinUtxoAuditOptions {
  address: string;
  expectedLedgerSats: number;
  network?: BitcoinAuditNetwork;
  baseUrl?: string;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
}

export interface BitcoinUtxoAuditOutput {
  txid: string;
  vout: number;
  valueSats: number;
  confirmed: true;
  blockHeight: number;
}

export interface BitcoinUtxoAuditResult {
  status: BitcoinAuditStatus;
  network: BitcoinAuditNetwork;
  address: string;
  provider: 'mempool.space Esplora';
  checkedAt: string;
  tipHeight: number | null;
  tipHash: string | null;
  confirmedUtxoCount: number;
  unconfirmedUtxoCount: number;
  confirmedBalanceSats: number | null;
  expectedLedgerSats: number;
  varianceSats: number | null;
  chainStatsBalanceSats: number | null;
  utxos: BitcoinUtxoAuditOutput[];
  errors: string[];
}

interface EsploraUtxo {
  txid?: unknown;
  vout?: unknown;
  value?: unknown;
  status?: {
    confirmed?: unknown;
    block_height?: unknown;
  };
}

interface EsploraAddress {
  chain_stats?: {
    funded_txo_sum?: unknown;
    spent_txo_sum?: unknown;
    tx_count?: unknown;
  };
}

function safeSats(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid ${label}: expected a non-negative safe integer in satoshis.`);
  }
  return value;
}

function safeFetch(fetcher: typeof fetch, url: string, signal?: AbortSignal): Promise<Response> {
  return fetcher(url, {
    method: 'GET',
    headers: { accept: 'application/json, text/plain' },
    ...(signal ? { signal } : {})
  });
}

/**
 * Read-only Bitcoin address audit. It never signs, reserves, or broadcasts transactions.
 * MATCHED is emitted only when the confirmed Esplora UTXO sum, Esplora confirmed
 * address statistics, and caller-supplied ledger amount all agree exactly.
 */
export async function auditBitcoinAddressUtxos(
  options: BitcoinUtxoAuditOptions
): Promise<BitcoinUtxoAuditResult> {
  const network = options.network ?? 'mainnet';
  const baseUrl = (options.baseUrl ?? (
    network === 'testnet'
      ? 'https://mempool.space/testnet/api'
      : 'https://mempool.space/api'
  )).replace(/\/$/, '');
  const fetcher = options.fetcher ?? fetch;
  const errors: string[] = [];
  const result: BitcoinUtxoAuditResult = {
    status: 'UNVERIFIED',
    network,
    address: options.address,
    provider: 'mempool.space Esplora',
    checkedAt: new Date().toISOString(),
    tipHeight: null,
    tipHash: null,
    confirmedUtxoCount: 0,
    unconfirmedUtxoCount: 0,
    confirmedBalanceSats: null,
    expectedLedgerSats: options.expectedLedgerSats,
    varianceSats: null,
    chainStatsBalanceSats: null,
    utxos: [],
    errors
  };

  try {
    if (!Number.isSafeInteger(options.expectedLedgerSats) || options.expectedLedgerSats < 0) {
      throw new Error('expectedLedgerSats must be a non-negative safe integer.');
    }
    const bitcoinNetwork = network === 'testnet' ? bitcoin.networks.testnet : bitcoin.networks.bitcoin;
    // Address parsing checks the actual network and checksum, not just a prefix regex.
    bitcoin.address.toOutputScript(options.address, bitcoinNetwork);

    const [heightResponse, hashResponse, utxoResponse, addressResponse] = await Promise.all([
      safeFetch(fetcher, `${baseUrl}/blocks/tip/height`, options.signal),
      safeFetch(fetcher, `${baseUrl}/blocks/tip/hash`, options.signal),
      safeFetch(fetcher, `${baseUrl}/address/${encodeURIComponent(options.address)}/utxo`, options.signal),
      safeFetch(fetcher, `${baseUrl}/address/${encodeURIComponent(options.address)}`, options.signal)
    ]);

    const responses = [
      ['tip height', heightResponse],
      ['tip hash', hashResponse],
      ['UTXO set', utxoResponse],
      ['address statistics', addressResponse]
    ] as const;
    for (const [label, response] of responses) {
      if (!response.ok) throw new Error(`Esplora ${label} request failed (HTTP ${response.status}).`);
    }

    const [heightText, hashText, utxoPayload, addressPayload] = await Promise.all([
      heightResponse.text(),
      hashResponse.text(),
      utxoResponse.json() as Promise<EsploraUtxo[]>,
      addressResponse.json() as Promise<EsploraAddress>
    ]);

    const tipHeight = Number(heightText.trim());
    const tipHash = hashText.trim().toLowerCase();
    if (!Number.isSafeInteger(tipHeight) || tipHeight <= 0) throw new Error('Esplora returned an invalid tip height.');
    if (!/^[a-f0-9]{64}$/.test(tipHash)) throw new Error('Esplora returned an invalid tip block hash.');
    if (!Array.isArray(utxoPayload)) throw new Error('Esplora UTXO response was not an array.');
    if (!addressPayload || typeof addressPayload !== 'object' || !addressPayload.chain_stats) {
      throw new Error('Esplora address statistics are missing chain_stats.');
    }

    const fundedSats = safeSats(addressPayload.chain_stats.funded_txo_sum, 'confirmed funded total');
    const spentSats = safeSats(addressPayload.chain_stats.spent_txo_sum, 'confirmed spent total');
    if (spentSats > fundedSats) throw new Error('Esplora confirmed spent total exceeds funded total.');
    const chainStatsBalanceSats = fundedSats - spentSats;

    const seen = new Set<string>();
    const confirmed: BitcoinUtxoAuditOutput[] = [];
    let unconfirmedCount = 0;
    for (const entry of utxoPayload) {
      if (!entry || typeof entry !== 'object') throw new Error('Esplora returned a malformed UTXO entry.');
      const txid = typeof entry.txid === 'string' ? entry.txid.toLowerCase() : '';
      if (!/^[a-f0-9]{64}$/.test(txid)) throw new Error('Esplora returned a UTXO with an invalid transaction ID.');
      if (!Number.isSafeInteger(entry.vout) || (entry.vout as number) < 0) throw new Error(`Invalid vout for UTXO ${txid}.`);
      const outpoint = `${txid}:${entry.vout}`;
      if (seen.has(outpoint)) throw new Error(`Duplicate outpoint returned by Esplora: ${outpoint}.`);
      seen.add(outpoint);
      const valueSats = safeSats(entry.value, `UTXO value for ${outpoint}`);
      if (valueSats === 0) throw new Error(`Zero-value UTXO returned for ${outpoint}.`);
      if (entry.status?.confirmed !== true) {
        unconfirmedCount++;
        continue;
      }
      const blockHeight = entry.status.block_height;
      if (!Number.isSafeInteger(blockHeight) || (blockHeight as number) <= 0 || (blockHeight as number) > tipHeight) {
        throw new Error(`Invalid confirmation height for UTXO ${outpoint}.`);
      }
      confirmed.push({ txid, vout: entry.vout as number, valueSats, confirmed: true, blockHeight: blockHeight as number });
    }

    const confirmedBalanceSats = confirmed.reduce((sum, utxo) => {
      const next = sum + utxo.valueSats;
      if (!Number.isSafeInteger(next)) throw new Error('Confirmed UTXO total exceeds safe integer range.');
      return next;
    }, 0);

    result.tipHeight = tipHeight;
    result.tipHash = tipHash;
    result.confirmedUtxoCount = confirmed.length;
    result.unconfirmedUtxoCount = unconfirmedCount;
    result.confirmedBalanceSats = confirmedBalanceSats;
    result.chainStatsBalanceSats = chainStatsBalanceSats;
    result.varianceSats = confirmedBalanceSats - options.expectedLedgerSats;
    result.utxos = confirmed;

    if (confirmedBalanceSats !== chainStatsBalanceSats) {
      errors.push('Confirmed UTXO sum does not equal Esplora confirmed address statistics.');
      result.status = 'DISCREPANCY';
    } else if (confirmedBalanceSats !== options.expectedLedgerSats) {
      errors.push('Confirmed blockchain UTXO sum does not equal the supplied ledger balance.');
      result.status = 'DISCREPANCY';
    } else {
      result.status = 'MATCHED';
    }
    return result;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : 'Unknown Bitcoin UTXO audit failure.');
    result.status = 'UNVERIFIED';
    return result;
  }
}
