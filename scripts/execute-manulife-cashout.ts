/**
 * Disabled legacy Manulife cashout script.
 *
 * The previous version debited a local wallet, generated a local AUTH_LYNX
 * reference, marked a transaction completed, and emailed a receipt without
 * submitting anything to Manulife or Payments Canada Lynx. It must never run
 * as a substitute for a real bank transfer.
 */

console.error(
  '[MANULIFE CASHOUT DISABLED] No authenticated Manulife/Lynx submission and settlement adapter is connected. ' +
  'No wallet balance, ledger record, bank account, or email was changed.'
);
process.exitCode = 1;
