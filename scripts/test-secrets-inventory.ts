import assert from 'node:assert/strict';

const protectedEnvKeys = [
  'SOVEREIGN_SECRET_MANAGER_PROJECT_ID',
  'GCP_PROJECT_ID',
  'GOOGLE_CLOUD_PROJECT',
  'GCLOUD_PROJECT',
  'GOOGLE_CLOUD_USE_ADC',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'GOOGLE_APPLICATION_CREDENTIALS_JSON',
  'GCP_SERVICE_ACCOUNT_JSON',
  'GCP_WORKLOAD_IDENTITY_PROVIDER',
  'MARSHALL_WALLET_PRIVATE_KEY',
  'EVM_RPC_URL_1',
  'SOLANA_RPC_URL'
];
const previous = new Map(protectedEnvKeys.map((key) => [key, process.env[key]]));
for (const key of protectedEnvKeys) delete process.env[key];

const privateKeySentinel = 'inventory-test-private-key-must-not-leak';
const rpcSentinel = 'https://rpc.example.invalid/secret-token';
process.env.MARSHALL_WALLET_PRIVATE_KEY = privateKeySentinel;
process.env.EVM_RPC_URL_1 = rpcSentinel;

try {
  const { secretsManager } = await import('../src/lib/secrets-manager.js');
  const beforePrivateKey = process.env.MARSHALL_WALLET_PRIVATE_KEY;
  const inventory = await secretsManager.getSecretsInventory();
  const serialized = JSON.stringify(inventory);

  assert.equal(process.env.MARSHALL_WALLET_PRIVATE_KEY, beforePrivateKey,
    'Reading inventory must not hydrate or replace signer material in process.env.');
  assert.ok(inventory.some((item) => item.name === 'MARSHALL_WALLET_PRIVATE_KEY' && item.isConfigured));
  assert.ok(inventory.some((item) => item.name === 'EVM_RPC_URL_1' && item.isConfigured));
  assert.ok(inventory.some((item) => item.name === 'SOLANA_RPC_URL' && !item.isConfigured));
  assert.equal(serialized.includes(privateKeySentinel), false, 'Private-key material must never appear in inventory JSON.');
  assert.equal(serialized.includes(rpcSentinel), false, 'RPC credentials must never appear in inventory JSON.');
  assert.equal(serialized.includes('valuePreview'), false, 'Inventory must not return masked secret previews.');

  console.log('PASS: Secrets inventory exposes configuration metadata only and does not hydrate signer material.');
} finally {
  for (const [key, value] of previous) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
