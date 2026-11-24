# UNIFIED7 integration adapters and webhook inbox

## API surface

- `GET /api/integrations/status` — authenticated + MFA; reports adapter configuration, read-only connectivity checks where implemented (Wise, Stripe, Coinbase, EVM RPC), and whether the durable inbox schema is initialized.
- `POST /api/integrations/webhooks/:provider` — public HMAC-SHA256 callback ingress for providers whose documented signature scheme is HMAC-SHA256. Wise and Stripe are deliberately rejected here and must use their provider-native verification paths.
- Wise currently has a separate RSA-verified receiver at `POST /api/withdrawal/wise/webhooks`; it is not yet connected to the durable PostgreSQL inbox.
- Stripe uses the SDK-backed signature verifier at `POST /api/sovereign/universal/stripe-webhook-verify`; it verifies the signature only and does not yet enqueue or settle the event. The generic HMAC route will not accept Stripe events.
- `POST /api/integrations/internal-events` — authenticated + MFA; dispatches only to an explicitly registered internal event handler. The built-in `internal-audit` handler stores deduplicated audit events in PostgreSQL; no financial ledger mutation is performed.
- `POST /api/integrations/worker/process` — worker endpoint protected by `Authorization: Bearer <INTEGRATION_WORKER_TOKEN>`; processes durable inbox events only when a provider-specific handler has been registered.

## Required runtime configuration

- `DATABASE_URL`: PostgreSQL connection string for the durable webhook inbox. No JSON-file or in-memory fallback is used for financial webhook delivery.
- `INTEGRATION_WORKER_TOKEN`: random secret of at least 32 characters, stored only in Render environment variables.
- Per-provider webhook signing secrets, using the environment variable convention above.

Do not copy secrets into source control, logs, PDFs, or chat. Configure them directly in the Render dashboard.

## Delivery and safety semantics

- Webhook payloads are accepted only after signature verification and durable PostgreSQL insertion.
- The unique constraint on (provider, event_id) makes receipt idempotent.
- A 202 response means **durably received**, not that a payment, transfer, balance, or ledger entry was settled.
- The inbox worker uses row locks with SKIP LOCKED, bounded retries, and explicit processed/failed states.
- Provider-specific handlers must independently validate event schemas, verify provider state through the provider API where appropriate, and be idempotent by provider + event ID before changing any financial state.
- No built-in handler currently credits/debits balances or executes transfers. Unhandled events remain unprocessed.
- The generic HMAC verifier is an adapter contract, not a claim that every provider uses HMAC-SHA256. Wise is rejected by this generic route and continues to use the existing RSA-verified route (which still needs durable inbox integration). Stripe's legacy verifier has been replaced with Stripe SDK signature verification against the exact raw request body; the current endpoint verifies signatures only and is not yet wired to durable event processing. The unsigned legacy payout endpoint now returns HTTP 410 and performs no financial or email side effects.

## Adapter inventory

The initial registry identifies Wise, Stripe, Coinbase, Kraken, EVM RPC, Bitcoin RPC, internal ledger, and internal audit capabilities. `configured` means required environment variables are present only; it does not mean authentication, API reachability, account ownership, or live balance reconciliation has succeeded.

## Deployment gate

Do not point the existing production service at a new database until the current account database and ledger have been backed up, the encryption keys have been confirmed unchanged, and a migration/reconciliation plan has been reviewed. Do not deploy these adapters to production until PostgreSQL, the worker token, and provider-specific verifiers/handlers are configured and the build and tests pass.
