/**
 * Bitcoin address format diagnostic.
 * Format validation alone is not a blockchain balance, ownership, or ledger proof.
 */
const address = String(process.env.MARSHALL_BTC_ADDRESS || process.env.BTC_WALLET_ADDRESS || process.env.VITE_MARSHALL_BTC_ADDRESS || '').trim();
const valid = /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/i.test(address);

const result = {
  generatedAt: new Date().toISOString(),
  addressConfigured: Boolean(address),
  addressFormatValid: valid,
  address: valid ? address : null,
  network: valid ? 'Bitcoin Mainnet candidate (checksum/provider verification still required)' : 'Not configured or invalid',
  ledgerReconciliation: 'NOT_PERFORMED',
  ownershipProof: 'NOT_PROVEN',
  note: 'No local database balance is compared with the blockchain. A valid-looking address does not prove ownership or funds.'
};

process.stdout.write(JSON.stringify(result, null, 2) + '\\n');
if (!valid) process.exitCode = 2;
