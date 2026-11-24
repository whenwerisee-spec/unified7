/**
 * DEPRECATED — NOT A LIVE BITCOIN BALANCE QUERY.
 *
 * The former script seeded a fixed BTC balance, UTXO counts, BTC/USD price,
 * fallback database balance, and a hardcoded address, then printed a
 * "PERFECT MATCH" without validating actual UTXOs. It could misrepresent
 * app data as live chain evidence. It is intentionally disabled.
 *
 * Use the authenticated read-only endpoint `GET /api/sovereign/bitcoin/audit`
 * to inspect the address bound to the signed-in user's registered wallet.
 * Provider/address matching is not proof of private-key control or an
 * independently verified double-entry ledger balance.
 */
console.error(
  '[BITCOIN] Deprecated query script disabled: its previous balance and reconciliation claims were fabricated.'
);
process.exitCode = 1;
