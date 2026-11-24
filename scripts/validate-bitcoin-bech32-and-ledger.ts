/**
 * DEPRECATED — NOT A BITCOIN ADDRESS OR LEDGER AUDIT.
 *
 * The former script used a non-checksummed placeholder address, wrote a
 * synthetic audit-log row, and printed unverified portfolio/database claims.
 * It is intentionally disabled. It must not mutate the production ledger or
 * be used as evidence of address validity, balance, or reconciliation.
 */
console.error(
  '[BITCOIN] Deprecated placeholder validation script disabled. No database writes were performed.'
);
process.exitCode = 1;
