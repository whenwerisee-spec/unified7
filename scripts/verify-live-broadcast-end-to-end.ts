/**
 * Read-only Ethereum transaction verifier.
 *
 * Usage:
 *   ETHEREUM_RPC_URL=https://... npx tsx scripts/verify-live-broadcast-end-to-end.ts <tx-hash>
 *
 * Optional:
 *   EXPECTED_CHAIN_ID=1
 *   MIN_CONFIRMATIONS=12
 *   EXPECTED_FROM=0x...
 *   EXPECTED_TO=0x...
 *   EXPECTED_VALUE_ETH=0.001
 *
 * This script never broadcasts, signs, or modifies a transaction or ledger.
 * It reports only facts returned by the configured Ethereum JSON-RPC endpoint.
 */
import { JsonRpcProvider, getAddress, formatEther, parseEther } from 'ethers';

const RPC_URL = String(process.env.ETHEREUM_RPC_URL || process.env.ETH_RPC_URL || '').trim();
const TX_HASH = String(process.argv[2] || process.env.VERIFY_TX_HASH || '').trim();
const EXPECTED_CHAIN_ID = BigInt(process.env.EXPECTED_CHAIN_ID || '1');
const MIN_CONFIRMATIONS = Math.max(1, Number(process.env.MIN_CONFIRMATIONS || 12));
const EXPECTED_FROM = String(process.env.EXPECTED_FROM || '').trim();
const EXPECTED_TO = String(process.env.EXPECTED_TO || '').trim();
const EXPECTED_VALUE_ETH = String(process.env.EXPECTED_VALUE_ETH || '').trim();

function fail(message: string): never {
  console.error(`VERIFICATION FAILED: ${message}`);
  process.exit(1);
}

function normalizeOptionalAddress(value: string, label: string): string | undefined {
  if (!value) return undefined;
  try {
    return getAddress(value);
  } catch {
    fail(`${label} is not a valid EVM address.`);
  }
}

async function main() {
  if (!RPC_URL) {
    fail('Set ETHEREUM_RPC_URL (or ETH_RPC_URL) to a trusted Ethereum JSON-RPC endpoint.');
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(TX_HASH)) {
    fail('Supply a 32-byte transaction hash as the first argument or VERIFY_TX_HASH.');
  }
  if (!Number.isSafeInteger(MIN_CONFIRMATIONS) || MIN_CONFIRMATIONS < 1) {
    fail('MIN_CONFIRMATIONS must be a positive safe integer.');
  }

  const expectedFrom = normalizeOptionalAddress(EXPECTED_FROM, 'EXPECTED_FROM');
  const expectedTo = normalizeOptionalAddress(EXPECTED_TO, 'EXPECTED_TO');
  let expectedWei: bigint | undefined;
  if (EXPECTED_VALUE_ETH) {
    try {
      expectedWei = parseEther(EXPECTED_VALUE_ETH);
    } catch {
      fail('EXPECTED_VALUE_ETH is not a valid ETH amount.');
    }
  }

  const provider = new JsonRpcProvider(RPC_URL);
  try {
    const network = await provider.getNetwork();
    console.log('READ-ONLY ETHEREUM TRANSACTION VERIFICATION');
    console.log(`Chain ID: ${network.chainId.toString()}`);
    console.log(`Expected chain ID: ${EXPECTED_CHAIN_ID.toString()}`);
    if (network.chainId !== EXPECTED_CHAIN_ID) {
      fail('The RPC endpoint is connected to an unexpected chain.');
    }

    const [transaction, receipt, latestBlock] = await Promise.all([
      provider.getTransaction(TX_HASH),
      provider.getTransactionReceipt(TX_HASH),
      provider.getBlockNumber()
    ]);

    if (!transaction) fail('The transaction hash was not found by this RPC endpoint.');
    if (!receipt) fail('No mined transaction receipt is available; the transaction is not confirmed by this RPC endpoint.');

    const confirmations = Math.max(0, latestBlock - receipt.blockNumber + 1);
    const from = getAddress(transaction.from);
    const to = transaction.to ? getAddress(transaction.to) : null;

    console.log(`Transaction hash: ${transaction.hash}`);
    console.log(`Receipt status: ${receipt.status === 1 ? 'SUCCESS' : receipt.status === 0 ? 'FAILED' : 'UNKNOWN'}`);
    console.log(`Block number: ${receipt.blockNumber}`);
    console.log(`Latest block: ${latestBlock}`);
    console.log(`Confirmations: ${confirmations}`);
    console.log(`From: ${from}`);
    console.log(`To: ${to || '(contract creation)'}`);
    console.log(`Native ETH value: ${formatEther(transaction.value)} ETH`);
    console.log(`Gas used: ${receipt.gasUsed.toString()}`);
    console.log(`Effective gas price: ${receipt.gasPrice?.toString() || 'not reported'} wei`);
    console.log(`Explorer: https://etherscan.io/tx/${transaction.hash}`);

    if (receipt.status !== 1) fail('The mined transaction receipt does not indicate success.');
    if (confirmations < MIN_CONFIRMATIONS) {
      fail(`Only ${confirmations} confirmation(s) are available; ${MIN_CONFIRMATIONS} required.`);
    }
    if (expectedFrom && from !== expectedFrom) fail('On-chain sender does not match EXPECTED_FROM.');
    if (expectedTo && to !== expectedTo) fail('On-chain recipient does not match EXPECTED_TO.');
    if (expectedWei !== undefined && transaction.value !== expectedWei) {
      fail('On-chain ETH value does not match EXPECTED_VALUE_ETH.');
    }

    console.log('Ledger reconciliation: NOT CHECKED by this chain-only verifier.');
    console.log('Gas sponsorship: NOT ASSERTED; no paymaster evidence was inspected.');
    console.log('RESULT: RPC-backed on-chain transaction checks passed.');
  } finally {
    provider.destroy();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown RPC verification error.';
  fail(message);
});
