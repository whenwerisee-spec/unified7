type BitcoinNetworkName = 'mainnet' | 'testnet';

export interface BitcoinSendRequest {
  amountBtc: number;
  recipientAddress: string;
  requestId: string;
}

export interface BitcoinSendResult {
  txid: string;
  sourceAddress: string;
  recipientAddress: string;
  amountBtc: number;
  feeSats: number;
  network: BitcoinNetworkName;
}

export interface BitcoinTransactionStatus {
  confirmed: boolean;
  blockHeight?: number;
  blockHash?: string;
  blockTime?: number;
}

function getNetworkName(): BitcoinNetworkName {
  return process.env.BTC_NETWORK === 'testnet' ? 'testnet' : 'mainnet';
}

function getEsploraBaseUrl(): string {
  return getNetworkName() === 'testnet'
    ? 'https://mempool.space/testnet/api'
    : 'https://mempool.space/api';
}

/**
 * Read-only public confirmation lookup. This does not establish wallet
 * ownership, ledger reconciliation, or final settlement with a counterparty.
 */
export async function getBitcoinTransactionStatus(txid: string): Promise<BitcoinTransactionStatus> {
  if (!/^[a-fA-F0-9]{64}$/.test(txid)) {
    throw new Error('Invalid Bitcoin transaction ID.');
  }

  const response = await fetch(`${getEsploraBaseUrl()}/tx/${txid}/status`);
  if (!response.ok) {
    throw new Error(`Failed to query Bitcoin transaction status (HTTP ${response.status}).`);
  }

  const status = await response.json() as {
    confirmed?: boolean;
    block_height?: number;
    block_hash?: string;
    block_time?: number;
  };
  return {
    confirmed: status.confirmed === true,
    ...(typeof status.block_height === 'number' ? { blockHeight: status.block_height } : {}),
    ...(typeof status.block_hash === 'string' ? { blockHash: status.block_hash } : {}),
    ...(typeof status.block_time === 'number' ? { blockTime: status.block_time } : {})
  };
}

/**
 * Bitcoin native sending is intentionally unavailable.
 *
 * The former implementation used a single WIF signer, accepted unverified
 * prevout amounts/scripts, had no durable atomic UTXO reservation or request
 * idempotency, and broadcast directly through public relay endpoints. Keeping
 * dormant signing/broadcast code in this module creates a future bypass risk.
 * Replace this guard only with a reviewed descriptor/multisig PSBT workflow,
 * authenticated policy approval, independently verified prevouts, atomic
 * reservations, durable lifecycle records, and post-broadcast verification.
 */
export async function sendBitcoinNative(_request: BitcoinSendRequest): Promise<BitcoinSendResult> {
  throw new Error(
    'BTC_NATIVE_BROADCAST_BLOCKED: secure descriptor or multisig signing, independent prevout verification, atomic UTXO reservation, durable idempotency, and confirmation lifecycle are not implemented.'
  );
}
