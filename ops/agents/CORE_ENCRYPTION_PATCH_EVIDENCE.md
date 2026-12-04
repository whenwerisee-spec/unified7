# Core ledger encryption fail-closed patch

## Scope
- Remove the embedded fallback encryption key from the relational ledger loader.
- Refuse legacy plaintext JSON at runtime with an explicit recovery-required error.
- Use the same strict reader for startup and disk reload.
- Require encryption configuration for production writes; do not change keys or migrate files.

## Compatibility
The existing AES-256-GCM byte layout and scrypt derivation remain delegated to the existing EncryptedStorage implementation. The old plaintext JSON representation is detected and rejected without rewriting it. Recovery is deliberately outside this patch.

## Tests
Synthetic fixture suite: `npm run test:ledger-encryption-guard`.
The suite covers valid encrypted data, missing/wrong keys, plaintext preservation, empty payloads and invalid decrypted JSON.

## Risks / limitations
- Existing plaintext ledgers will require a separately approved recovery path before runtime can use them.
- This patch does not prove the configured production key is present or that an existing production backup is restorable.
- The repository's current GitHub Actions runners have previously failed before job startup; CI must be observed on this branch.

## Rollback
Revert this branch's code commit only. Do not restore or overwrite any ledger file, alter secrets, or rotate keys. Original files remain untouched by the reader and fixtures.
