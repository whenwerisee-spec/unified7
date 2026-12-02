/**
 * Historical test artifact replaced with a non-invasive guard.
 *
 * The former script generated predictable private keys from public labels,
 * inserted fabricated starting balances, and mutated ledger tables. It did
 * not broadcast chain transactions and its pseudo-signature was not a real
 * cryptographic settlement signature. This file intentionally performs no
 * ledger writes, key derivation, or transaction signing.
 */
console.warn('DISABLED: this legacy test script is unsafe and has no live-execution behavior.');
console.warn('Use isolated fixtures and mocked signer/RPC interfaces for tests.');
process.exitCode = 1;
