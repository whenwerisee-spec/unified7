import assert from 'node:assert/strict';
import { secretsManager, SECRET_KEY_REGISTRY, hasGoogleSecretManagerRuntimeConfig } from '../src/lib/secrets-manager.js';

async function main() {
  // Use process-local test values only. Never print or serialize the values.
  process.env.SOVEREIGN_ENCRYPTION_KEY = 'test-only-encryption-secret-value-000000000000';
  process.env.MARSHALL_WALLET_PRIVATE_KEY = 'test-only-wallet-key-value-never-used-for-signing';

  const inventory = await secretsManager.getSecretsInventory();
  const names = inventory.map((item) => item.name);

  assert.equal(inventory.length, SECRET_KEY_REGISTRY.length, 'inventory must use the canonical registry');
  assert.equal(new Set(names).size, names.length, 'inventory keys must be unique');
  assert.deepEqual(names, [...SECRET_KEY_REGISTRY], 'inventory order must match the canonical registry');

  const configured = inventory.find((item) => item.name === 'SOVEREIGN_ENCRYPTION_KEY');
  assert.ok(configured, 'encryption key metadata must be present');
  assert.equal(configured.configured, true);
  assert.equal(configured.source, 'environment');
  assert.equal('valuePreview' in configured, false, 'inventory must not expose even a partial secret value');
  assert.equal('isMasked' in configured, false, 'inventory must not imply a masked value is available');

  const missing = inventory.find((item) => item.name === 'WISE_API_TOKEN');
  assert.ok(missing, 'provider key metadata must be present');
  assert.equal(missing.configured, false);
  assert.equal(missing.source, 'missing');
  assert.equal('lastRefreshedAt' in missing, false, 'missing values must not receive a fake refresh timestamp');

  assert.equal(hasGoogleSecretManagerRuntimeConfig({ SOVEREIGN_SECRET_MANAGER_PROJECT_ID: 'test-project' }), false, 'project ID alone is insufficient');
  assert.equal(hasGoogleSecretManagerRuntimeConfig({ SOVEREIGN_SECRET_MANAGER_PROJECT_ID: 'test-project', GCP_WORKLOAD_IDENTITY_PROVIDER: 'provider' }), true, 'WIF provider should be recognized');
  assert.equal(hasGoogleSecretManagerRuntimeConfig({ GOOGLE_CLOUD_PROJECT: 'test-project', GOOGLE_CLOUD_USE_ADC: 'true' }), true, 'explicit ADC opt-in should be recognized');
  assert.equal(hasGoogleSecretManagerRuntimeConfig({ GCP_PROJECT_ID: 'test-project', GOOGLE_APPLICATION_CREDENTIALS: '/tmp/adc.json' }), true, 'ADC file should be recognized');
  assert.equal(hasGoogleSecretManagerRuntimeConfig({ GCP_PROJECT_ID: 'test-project', GOOGLE_APPLICATION_CREDENTIALS_JSON: '{"type":"external_account"}' }), true, 'explicit ADC JSON should be recognized');
  assert.equal(hasGoogleSecretManagerRuntimeConfig({ GCP_PROJECT_ID: 'test-project', GCP_SERVICE_ACCOUNT_JSON: '{"type":"service_account"}' }), true, 'explicit service-account JSON source should be recognized');

  console.log(`Secrets inventory metadata test passed: ${inventory.length} registered keys; values were not emitted.`);
}

main().catch((error) => {
  console.error('Secrets inventory metadata test failed:', error instanceof Error ? error.message : 'unknown error');
  process.exitCode = 1;
});
