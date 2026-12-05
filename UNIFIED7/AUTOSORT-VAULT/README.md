# UNIFIED7 AutoSort Vault

This directory defines the document-vault boundary for AutoSort integration.

## Required behavior
- Classify uploaded files into banking statements, wallet registry, trading receipts, tax/cost-basis, reconciliation evidence, infrastructure/secrets configuration, backups, and general documents.
- Preserve original bytes and filenames; classification must never silently rewrite source files.
- Store sensitive file contents only through the existing encrypted vault path. Do not place plaintext secrets, private keys, seed phrases, or credentials in manifests, logs, or agent workspaces.
- Generate SHA-256 integrity manifests and append-only audit events for ingestion, classification, movement, export, and deletion.
- Require explicit principal authorization for destructive actions and external exports.
- Wallet/address extraction is metadata discovery only; it does not establish ownership or authorize signing.

## Import safety
The supplied archive's operations database consists of a zero-byte main database plus a WAL sidecar. Treat it as an unverified recovery artifact. Never attach it to the live ledger or overwrite production storage. Recover and validate only against an isolated copy, then document integrity-check results before considering any data import.

## Financial boundary
AutoSort and all seven agents are non-financial systems. They cannot post ledger entries, execute trades, initiate withdrawals, sign transactions, or assert external settlement. Those operations remain in the existing UNIFIED7 financial core and authorization flow.
