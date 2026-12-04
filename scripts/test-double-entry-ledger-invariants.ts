import assert from 'node:assert/strict';
import { DoubleEntryLedger } from '../ledger/accounting';

const ledger = new DoubleEntryLedger();
const initialCount = ledger.getJournal().length;

const validEntry = {
  transactionId: 'synthetic-balanced-entry',
  memo: 'Synthetic invariant test only',
  lines: [
    { accountCode: 'TEST-ASSET', accountName: 'Test asset', accountType: 'ASSET' as const, debit: 25, credit: 0, currency: 'USD' },
    { accountCode: 'TEST-LIABILITY', accountName: 'Test liability', accountType: 'LIABILITY' as const, debit: 0, credit: 25, currency: 'USD' }
  ]
};

const accepted = ledger.recordTransaction(validEntry);
assert.equal(accepted.balanced, true);
assert.equal(ledger.getJournal().length, initialCount + 1);

const rejectedEntries = [
  {
    transactionId: 'synthetic-unbalanced',
    memo: 'Must be rejected',
    lines: [
      { accountCode: 'A', accountName: 'A', accountType: 'ASSET' as const, debit: 25, credit: 0, currency: 'USD' },
      { accountCode: 'B', accountName: 'B', accountType: 'LIABILITY' as const, debit: 0, credit: 24, currency: 'USD' }
    ]
  },
  {
    transactionId: 'synthetic-negative',
    memo: 'Must be rejected',
    lines: [
      { accountCode: 'A', accountName: 'A', accountType: 'ASSET' as const, debit: -1, credit: 0, currency: 'USD' },
      { accountCode: 'B', accountName: 'B', accountType: 'LIABILITY' as const, debit: 0, credit: -1, currency: 'USD' }
    ]
  },
  {
    transactionId: 'synthetic-non-finite',
    memo: 'Must be rejected',
    lines: [
      { accountCode: 'A', accountName: 'A', accountType: 'ASSET' as const, debit: Number.NaN, credit: 0, currency: 'USD' },
      { accountCode: 'B', accountName: 'B', accountType: 'LIABILITY' as const, debit: 0, credit: 1, currency: 'USD' }
    ]
  },
  {
    transactionId: 'synthetic-two-sided-line',
    memo: 'Must be rejected',
    lines: [
      { accountCode: 'A', accountName: 'A', accountType: 'ASSET' as const, debit: 1, credit: 1, currency: 'USD' },
      { accountCode: 'B', accountName: 'B', accountType: 'LIABILITY' as const, debit: 0, credit: 0, currency: 'USD' }
    ]
  }
];

for (const entry of rejectedEntries) {
  const countBefore = ledger.getJournal().length;
  assert.throws(() => ledger.recordTransaction(entry), /LEDGER_(INVALID_POSTING|UNBALANCED_ENTRY)/);
  assert.equal(ledger.getJournal().length, countBefore, 'Rejected entry must not mutate the journal');
}

assert.throws(() => ledger.recordTransaction({
  transactionId: 'synthetic-empty-lines',
  memo: 'Must be rejected',
  lines: []
}), /LEDGER_INVALID_LINES/);
assert.throws(() => ledger.recordTransaction({
  transactionId: 'synthetic-cross-currency',
  memo: 'Must be rejected',
  lines: [
    { accountCode: 'A', accountName: 'A', accountType: 'ASSET' as const, debit: 10, credit: 0, currency: 'USD' },
    { accountCode: 'B', accountName: 'B', accountType: 'LIABILITY' as const, debit: 0, credit: 10, currency: 'CAD' }
  ]
}), /LEDGER_CURRENCY_MISMATCH/);
assert.throws(() => ledger.recordTransaction({
  transactionId: 'synthetic-missing-account',
  memo: 'Must be rejected',
  lines: [
    { accountCode: '', accountName: 'A', accountType: 'ASSET' as const, debit: 10, credit: 0, currency: 'USD' },
    { accountCode: 'B', accountName: 'B', accountType: 'LIABILITY' as const, debit: 0, credit: 10, currency: 'USD' }
  ]
}), /LEDGER_INVALID_POSTING/);
assert.equal(ledger.getJournal().length, initialCount + 1);

const nextAccepted = ledger.recordTransaction({
  ...validEntry,
  transactionId: 'synthetic-balanced-after-rejections'
});
assert.equal(nextAccepted.blockHeight, accepted.blockHeight! + 1, 'Rejected entries must not advance the ledger block height');

assert.throws(() => ledger.recordTransaction({
  transactionId: ' ',
  memo: 'Must be rejected',
  lines: validEntry.lines
}), /LEDGER_INVALID_TRANSACTION_ID/);

console.log('PASS: balanced postings accepted; invalid postings rejected without journal or block-height mutation.');
