/**
 * DEPRECATED — NOT A LIVE BITCOIN OR ENCLAVE VERIFICATION.
 *
 * The former script queried a placeholder address and signed with a hardcoded
 * sample private key, then printed enclave readiness claims. Those actions do
 * not prove production key custody, user ownership, or Bitcoin funding. It is
 * intentionally disabled to prevent misleading operational evidence.
 */
console.error(
  '[BITCOIN] Deprecated placeholder-address/sample-key script disabled. No keys were loaded or used.'
);
process.exitCode = 1;
