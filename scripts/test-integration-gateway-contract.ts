import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const gateway = readFileSync(new URL('../api/integration-gateway.ts', import.meta.url), 'utf8');
const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
const status = readFileSync(new URL('../ops/platform/INTEGRATION_GATEWAY_STATUS.md', import.meta.url), 'utf8');
const contract = readFileSync(new URL('../ops/platform/INTEGRATION_CONTRACT.md', import.meta.url), 'utf8');

assert.match(server, /import \{ integrationGatewayRouter \} from '\.\/api\/integration-gateway\.js'/);
assert.match(server, /app\.use\(integrationGatewayRouter\)/, 'The integration router must be mounted in the application.');
assert.match(gateway, /integrationGatewayRouter\.use\(authenticateSession\)/, 'All gateway routes must use session authentication.');
assert.match(gateway, /if \(!req\.user\?\.id\)/, 'Handlers must explicitly reject requests without an authenticated user.');
assert.match(gateway, /WISE_OWNER_USER_ID[\s\S]*SOVEREIGN_OWNER_USER_ID/, 'Wise access must use an explicit owner binding.');
assert.equal((gateway.match(/\(!ownerUserId \|\| String\(req\.user\.id\) === ownerUserId\) && \(!ownerEmail \|\| userEmail === ownerEmail\)/g) || []).length, 6, 'Every configured provider and sovereign owner binding must match; one matching fallback must not bypass a conflicting configured identifier.');
assert.match(gateway, /fetchWiseLiveBalances\(\)/, 'Wise balance observations must use the fixed server-side client.');
assert.match(gateway, /WISE_CREDENTIALS_NOT_CONFIGURED/, 'Missing Wise credentials must fail closed.');
assert.match(gateway, /WISE_LIVE_BALANCES_UNAVAILABLE/, 'Empty provider observations must not be inferred as zero.');
assert.match(gateway, /COINBASE_OWNER_USER_ID[\s\S]*SOVEREIGN_OWNER_USER_ID/, 'Coinbase access must use an explicit owner binding.');
assert.match(gateway, /credentials\.keyType !== 'cdp_ec'/, 'Coinbase route must reject legacy HMAC credentials.');
assert.match(gateway, /method: 'GET'[\s\S]*path: '\/api\/v3\/brokerage\/accounts'[\s\S]*query,/, 'Coinbase route must use a fixed read-only paginated accounts request with separate query parameters.');
assert.match(gateway, /COINBASE_ACCOUNTS_UNAVAILABLE/, 'Coinbase provider failures must fail closed.');
assert.match(gateway, /paginationComplete: !hasMore/, 'Coinbase response must disclose incomplete pagination.');
assert.match(gateway, /STRIPE_OWNER_BINDING_REQUIRED/, 'Stripe balance observations must require explicit owner binding.');
assert.ok(gateway.includes('https://api.stripe.com/v1/balance'), 'Stripe must use its fixed platform balance endpoint.');
assert.match(gateway, /STRIPE_BALANCE_UNAVAILABLE/, 'Stripe provider failures must fail closed.');
assert.match(gateway, /ADAPTER_NOT_REGISTERED[\s\S]*executed: false/, 'Unregistered adapter operations must remain non-executable.');
assert.match(gateway, /moneyMovementEnabled: false/, 'The gateway must report money movement as disabled.');
assert.match(status, /three implemented adapters/, 'Gateway status must include Wise, Coinbase and Stripe.');
assert.match(status, /not currently imported or called/, 'The status record must disclose that the service policy is not wired into an inbound route.');
assert.match(contract, /Activepieces is not yet connected to this gateway/, 'The integration contract must not overstate Activepieces connectivity.');

console.log('PASS: integration gateway mount, authenticated owner-bound read-only Wise/Coinbase/Stripe routes and fail-closed dispatch contract.');
