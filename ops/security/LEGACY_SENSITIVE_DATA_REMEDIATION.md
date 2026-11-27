# Legacy sensitive-data remediation plan

## Findings

A read-only source review found legacy sensitive-looking values embedded in the repository:

- `src/data/github-unified6-data.ts` contains account-routing metadata and a PIN-like field in a static exported object.
- The historical `UnifiedRepoHub` UI stored credential-shaped fields in browser local storage. The current UI no longer reads or writes the legacy credential-cache key and no longer exposes credential editing or fake production-unblock controls. Existing browser storage is deliberately not cleared or rewritten.
- The previous imported-holdings buttons applied static reference figures directly over the active portfolio. Those overwrites have been removed in this branch.

The values are not reproduced in this report. Their authenticity and current validity have not been established.

## Preservation and containment

- No existing credential was rotated, deleted, exported, or copied into a new store.
- No local-storage keys were cleared and no account profile, KYC state, wallet record, ledger, or production secret was changed. The browser component now uses a separate public-chain candidate manifest that excludes bank account and credential-like fields.
- The source fields should be treated as sensitive until the owner and the responsible provider confirm otherwise.
- Do not use repository values as proof of account ownership, provider authentication, available balance, or authority to move funds.

## Required remediation sequence

1. Identify each field's purpose and whether it is still required by the application without displaying its value in logs or UI.
2. Verify provider/account ownership through the provider's authenticated console or API; do not rely on comments or static repository labels.
3. Move any confirmed active credential into the server-side secrets manager using a controlled, least-privilege migration. Preserve a verified recovery path before changing consumers.
4. Update application code to read only server-side secret references; never return secret values to the browser or persist them in local storage.
5. If a value is confirmed to be a live credential that has been exposed in source control, coordinate provider-approved rotation after the replacement path is tested.
6. Remove the old source value only after successful verification, recovery validation and explicit owner approval.
7. Add secret scanning and regression tests that prevent credential-shaped literals from being reintroduced.

## Status

Findings documented; no credential migration or rotation has been performed. This is an implementation gate, not a claim that the existing values are valid or that the secrets manager is already connected to these fields.
