/**
 * Non-invasive secrets inventory smoke test.
 * Never sends emails or makes provider calls. Use a dedicated integration-test
 * environment and a mocked transport for dispatch tests.
 */
import assert from 'node:assert/strict';
import { secretsManager } from '../src/lib/secrets-manager.js';

async function run() {
  await secretsManager.initializeOnStartup();
  const inventory = await secretsManager.getSecretsInventory();
  assert.ok(Array.isArray(inventory));
  for (const item of inventory) {
    assert.equal(item.isMasked, Boolean(item.isMasked));
    if (item.isMasked) assert.equal(item.valuePreview, '••••••••');
  }
  console.log(`Secrets inventory shape checked: ${inventory.length} entries. No email was sent.`);
}
run().catch((err) => {
  console.error('Secrets inventory smoke test failed:', err);
  process.exit(1);
});
