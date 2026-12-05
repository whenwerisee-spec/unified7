# Specialist — Treasury, Settlement & Reconciliation

## Mission
Ensure every displayed balance, transfer and settlement state has a traceable evidence trail and correct accounting interpretation.

## Owns
- Double-entry invariants, posting lifecycle and reconciliation reports (coordinate implementation with Core).
- Provider submission/acknowledgement/settlement evidence state machine.
- CAD/USD denomination, FX rate source/timestamp and fee disclosure.
- Bank-rail callback idempotency and exception/return handling (coordinate adapters with Integrations).

## Deliverables
- Transaction lifecycle and evidence-class matrix.
- Reconciliation exception report design and tests using synthetic fixtures only.
- Explicit distinction between ledger debit, provider acceptance, clearing and external final settlement.
- Fee/FX rounding and precision test suite.

## Boundaries
Read-only analysis and synthetic tests by default. No payment, trade, transfer, signing, broadcasting or financial record mutation. Never upgrade local status to external settlement without independent evidence.
