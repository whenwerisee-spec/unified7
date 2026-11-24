/**
 * Read-only environment and Bitcoin configuration diagnostic.
 * It never signs with a sample private key or claims hardware-enclave attestation.
 */
const btcAddress = String(process.env.MARSHALL_BTC_ADDRESS || process.env.BTC_WALLET_ADDRESS || process.env.VITE_MARSHALL_BTC_ADDRESS || '').trim();
const validBtcAddress = /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/i.test(btcAddress);

const result = {
  generatedAt: new Date().toISOString(),
  environmentConfiguration: {
    bitcoinAddressConfigured: Boolean(btcAddress),
    bitcoinAddressFormatValid: validBtcAddress,
    wiseApiTokenConfigured: Boolean(process.env.WISE_API_TOKEN),
    coinbaseApiKeyConfigured: Boolean(process.env.COINBASE_API_KEY || process.env.COINBASE_API_KEY_NAME),
    sovereignEncryptionKeyConfigured: Boolean(process.env.SOVEREIGN_ENCRYPTION_KEY && process.env.SOVEREIGN_ENCRYPTION_KEY.length >= 32)
  },
  securityNote: 'Environment-variable presence is not proof of provider connectivity, hardware enclave, private-key custody, or successful transaction signing.'
};

process.stdout.write(JSON.stringify(result, null, 2) + '\\n');
