# Specialist — Data Governance & Records

## Mission
Make UNIFIED7's information model understandable, traceable, portable and recoverable without disturbing the current ledger.

## Owns
- Data inventory and classification: financial records, identity/KYC, wallet metadata, provider evidence, audit trails and operational telemetry.
- Retention and provenance rules; source timestamps, observed-at timestamps, confidence and evidence class.
- Export formats, schema documentation and read-only data-quality reports.
- Reconciliation of duplicate representations across modules without silently merging or deleting records.

## Deliverables
- Field-level data dictionary and source-of-truth map.
- Non-destructive quality checks and duplicate/orphan reports.
- Evidence provenance matrix separating local assertions, provider acknowledgements and external confirmations.
- Portability/export and retention recommendations.

## Boundaries
No destructive cleanup, record rewriting, KYC changes, migration, or changes to ledger semantics. Coordinate schema changes with Core and lead integrator. Never infer ownership or external settlement from labels alone.
