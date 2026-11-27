import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const key of [
  'SOVEREIGN_SECRET_MANAGER_PROJECT_ID', 'GCP_PROJECT_ID', 'GOOGLE_CLOUD_PROJECT',
  'GCLOUD_PROJECT', 'GOOGLE_APPLICATION_CREDENTIALS_JSON', 'GCP_SERVICE_ACCOUNT_JSON',
  'GOOGLE_APPLICATION_CREDENTIALS', 'GCP_WORKLOAD_IDENTITY_PROVIDER'
]) delete process.env[key];

process.env.SOVEREIGN_ENCRYPTION_KEY = 'test-encryption-secret-value';
process.env.WISE_API_TOKEN = 'test-wise-secret-value';

const { secretsManager, KNOWN_SECRET_KEYS } = await import('../src/lib/secrets-manager.js');
await secretsManager.initializeOnStartup();
const inventory = await secretsManager.getSecretsInventory();

assert.equal(KNOWN_SECRET_KEYS.length, 23, 'Startup and UI must share the complete 23-key catalog.');
assert.equal(inventory.length, 23, 'Inventory must return one metadata row per known key.');

const wise = inventory.find((item) => item.name === 'WISE_API_TOKEN');
assert.equal(wise?.source, 'environment');
assert.equal(wise?.valuePreview, 'CONFIGURED');
assert.equal(wise?.valuePreview?.includes('test-wise-secret-value'), false,
  'Inventory metadata must never include secret fragments.');

const missing = inventory.find((item) => item.name === 'STRIPE_SECRET_KEY');
assert.equal(missing?.source, 'missing');
assert.equal(missing?.valuePreview, 'NOT_CONFIGURED');

secretsManager.setSecretInMemory('RUNNER_CONTROL_TOKEN', 'temporary-process-only-token');
const updated = await secretsManager.getSecretsInventory();
const runner = updated.find((item) => item.name === 'RUNNER_CONTROL_TOKEN');
assert.equal(runner?.source, 'in_memory_override',
  'Process-local overrides must not be mislabeled as encrypted-vault storage.');
assert.equal(runner?.valuePreview, 'CONFIGURED');
assert.equal(secretsManager.maskSecret('sensitive-test-value'), '••••••••',
  'Mask helper must not reveal prefixes or suffixes.');

const ui = readFileSync(new URL('../src/components/SecretsManagerView.tsx', import.meta.url), 'utf8');
const api = readFileSync(new URL('../api/secrets-inventory-api.ts', import.meta.url), 'utf8');
const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
const authSession = readFileSync(new URL('../api/auth-session.ts', import.meta.url), 'utf8');
assert.match(ui, /fetch\('\/api\/secrets\/inventory'/, 'Secrets UI must use the server inventory endpoint.');
assert.match(ui, /credentials: 'same-origin'/, 'Secrets UI must use the authenticated session.');
assert.doesNotMatch(ui, /localStorage|sessionStorage|toggleReveal|valuePreview/,
  'Secrets UI must not store, reveal or render secret values in browser storage.');
assert.match(api, /secretsInventoryRouter\.get\('\/api\/secrets\/inventory'/,
  'Server must expose the owner-bound metadata endpoint.');
assert.match(server, /app\.use\(secretsInventoryRouter\)/, 'Server must mount the dedicated secrets inventory router.');
assert.match(authSession, /const jwtSecret = String\(process\.env\.JWT_SECRET/,
  'Auth middleware must resolve JWT secret at request time after startup secret loading.');
assert.doesNotMatch(authSession, /const JWT_SECRET =/,
  'Auth middleware must not freeze an empty JWT secret at module import.');
const route = api;
assert.ok(route.includes('SOVEREIGN_ADMIN_EMAILS') && route.includes('SOVEREIGN_OWNER_USER_ID'),
  'Secrets inventory must require explicit owner identity binding.');
assert.doesNotMatch(route, /valuePreview|secretValue|item\.value/,
  'Secrets endpoint must not return secret values or previews.');

delete process.env.SOVEREIGN_ENCRYPTION_KEY;
delete process.env.WISE_API_TOKEN;
delete process.env.RUNNER_CONTROL_TOKEN;

console.log('PASS: 23-key secrets inventory is metadata-only, owner-bound and never reveals or persists values in the browser.');
