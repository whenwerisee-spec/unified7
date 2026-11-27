import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const compose = readFileSync(new URL('../ops/platform/compose.yaml', import.meta.url), 'utf8');
const installer = readFileSync(new URL('../ops/platform/install.sh', import.meta.url), 'utf8');
const envExample = readFileSync(new URL('../ops/platform/.env.example', import.meta.url), 'utf8');
const contract = readFileSync(new URL('../ops/platform/INTEGRATION_CONTRACT.md', import.meta.url), 'utf8');
const worker = compose.split('  activepieces-worker:')[1]?.split('  postgres:')[0] || '';

assert.ok(worker, 'A separate Activepieces worker service must exist.');
assert.match(compose, /127\.0\.0\.1:8080:80/, 'The UI must bind to loopback only.');
assert.match(compose, /networks: \[integration_data, worker_link\]/, 'The app must bridge the private data and worker networks.');
assert.match(worker, /networks: \[worker_link\]/, 'The worker must only join the worker-link network.');
assert.doesNotMatch(worker, /AP_POSTGRES|AP_REDIS|DATABASE_URL|AP_JWT_SECRET|AP_ENCRYPTION_KEY/, 'The worker must not receive DB/Redis credentials.');
assert.doesNotMatch(worker, /AP_POSTGRES|AP_REDIS|DATABASE_URL/, 'The worker must not receive DB/Redis credentials.');
assert.match(worker, /AP_WORKER_TOKEN: \$\{AP_WORKER_TOKEN\}/, 'The worker must authenticate with its scoped token.');
assert.match(worker, /activepieces_worker_cache/, 'The worker must use its own persistent sandbox cache volume.');
assert.match(worker, /AP_FRONTEND_URL: http:\/\/activepieces/, 'The worker must connect over the internal app network.');
assert.match(worker, /AP_NETWORK_MODE: STRICT/, 'Workflow code egress must use the strict network posture.');
assert.match(worker, /AP_EXECUTION_MODE: SANDBOX_CODE_ONLY/, 'Worker execution must use the recommended code-only sandbox.');
assert.match(compose, /integration_data:[\s\S]*?name: unified7-integration-data/, 'A dedicated data network must exist.');
assert.match(installer, /jwt\.sign\(/, 'The installer must generate the worker token using the app JWT secret.');
assert.match(installer, /umask 077/, 'Installer-generated secrets and temporary files must be owner-only by default.');
assert.match(installer, /docker run --rm --network none/, 'The one-shot worker-token generator must not have network access.');
assert.match(installer, /AP_WORKER_TOKEN=/, 'The installer must store the generated token in the local env file.');
assert.match(envExample, /^AP_WORKER_TOKEN=GENERATED_BY_INSTALL_SCRIPT$/m, 'The example env must declare the generated worker-token placeholder.');
assert.doesNotMatch(compose, /\/var\/run\/docker\.sock/, 'No Docker socket may be mounted into automation services.');

assert.match(contract, /The existing UNIFIED7 ledger remains authoritative/, 'The integration contract must preserve the current ledger as authority.');
assert.match(contract, /idempotency_key/, 'Integration requests must carry idempotency keys.');
assert.match(contract, /provider signature/, 'Webhook signatures must be verified.');
assert.match(contract, /Human approval/, 'High-risk production actions must require owner approval.');
assert.match(contract, /Do not expose transaction creation, signing, broadcasting, withdrawal/, 'The initial adapter permission set must exclude money movement.');
assert.match(contract, /A workflow completion event is not equivalent to `confirmed`/, 'Workflow completion must not imply external settlement confirmation.');

console.log('PASS: Activepieces isolation and read-only integration contract safeguards are present.');
