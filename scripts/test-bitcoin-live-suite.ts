/**
 * DEPRECATED — NOT A LIVE BITCOIN TEST.
 *
 * The former script used a fabricated address, a generated test key, a dummy
 * outpoint, a hardcoded 1,280.50 BTC database expectation, and a block-height
 * threshold. Those checks cannot establish wallet ownership, funds, or live
 * spendability. It is intentionally disabled to prevent false-positive
 * operational reports.
 *
 * Use `npm run test:bitcoin-utxo-audit` for deterministic synthetic unit tests.
 * Use the authenticated read-only endpoint `GET /api/sovereign/bitcoin/audit`
 * for a provider-backed address check. Neither proves private-key control or
 * independently reconciles the double-entry ledger.
 */
console.error(
  '[BITCOIN] Deprecated synthetic harness disabled. It did not prove live wallet funding or ownership.'
);
process.exitCode = 1;
