import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const ui = await readFile(new URL('../src/components/UnifiedRepoHub.tsx', import.meta.url), 'utf8');
const candidates = await readFile(new URL('../src/data/public-chain-address-candidates.ts', import.meta.url), 'utf8');

for (const forbidden of [
  'sovPin',
  'mailerSendApiKey',
  'GITHUB_REAL_HOLDINGS',
  'GITHUB_REAL_CASH_BALANCE',
  'onUpdateHoldings(GITHUB_REAL_HOLDINGS)',
  'Auto-Fill & Apply All Credentials',
  'cb_unified_prod_credentials',
  'Routing Number',
  'Transit / Account',
  '100% BACKED',
  'Deloitte Audited',
  'Proof of Reserves Verified Live',
  'Wise US Inc Settlement Hub'
]) {
  assert.equal(ui.includes(forbidden), false, `Browser UI must not contain ${forbidden}`);
}

assert.match(ui, /fetch\('\/api\/assets\/unified'/, 'Wallet refresh must use the authenticated asset API');
assert.match(ui, /credentials: 'same-origin'/, 'Wallet refresh must send the existing same-origin session');
assert.match(ui, /source === 'ONCHAIN_RPC'/, 'Live chain observations must remain source-separated');
assert.match(ui, /Ownership and spendability are not asserted/, 'The UI must not overstate ownership or spendability');
assert.match(ui, /Existing portfolio and cash values were not changed/, 'A read-only scan must not overwrite local balances');

assert.match(candidates, /isDepositAddress: false/, 'Imported candidates must not be deposit-authorized');
assert.match(candidates, /whitelisted: false/, 'Imported candidates must not be marked whitelisted');
assert.match(candidates, /ownership unverified/, 'Imported candidates must be explicitly unverified');
assert.doesNotMatch(candidates, /(?:wiseAccount|interacPin|interacTransit|interacAccount|SOV_PIN|MAILERSEND_API_KEY)/i, 'Banking identifiers and credentials must not enter the browser address registry');

console.log('PASS: wallet UI uses authenticated read-only observations, does not seed portfolio amounts, and keeps credential/banking values out of the client registry.');
