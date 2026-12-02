-- UNIFIED7 fiat custody and conversion records. Additive schema only; no provider integration is activated by this migration.
CREATE TABLE IF NOT EXISTS fiat_custody_accounts (
 custody_account_id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL, provider TEXT NOT NULL, provider_account_ref TEXT NOT NULL,
 currency CHAR(3) NOT NULL CHECK (currency IN ('CAD','USD')),
 account_status TEXT NOT NULL CHECK (account_status IN ('PENDING_VERIFICATION','ACTIVE','RESTRICTED','CLOSED')),
 available_amount NUMERIC(38,2) NOT NULL DEFAULT 0 CHECK (available_amount>=0),
 held_amount NUMERIC(38,2) NOT NULL DEFAULT 0 CHECK (held_amount>=0),
 pending_amount NUMERIC(38,2) NOT NULL DEFAULT 0 CHECK (pending_amount>=0),
 last_provider_sync_at TIMESTAMPTZ, provider_evidence_id TEXT REFERENCES provider_evidence(evidence_id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(provider,provider_account_ref,currency)
);
CREATE INDEX IF NOT EXISTS fiat_custody_owner_currency_idx ON fiat_custody_accounts(owner_user_id,currency);
CREATE TABLE IF NOT EXISTS conversion_quotes (
 quote_id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL, conversion_kind TEXT NOT NULL CHECK (conversion_kind IN ('FIAT_FX','CRYPTO_SWAP','FIAT_CRYPTO','CRYPTO_FIAT')),
 source_asset TEXT NOT NULL, source_network TEXT, source_amount NUMERIC(38,18) NOT NULL CHECK (source_amount>0),
 target_asset TEXT NOT NULL, target_network TEXT, quoted_target_amount NUMERIC(38,18) NOT NULL CHECK (quoted_target_amount>0),
 quoted_rate NUMERIC(38,24) NOT NULL CHECK (quoted_rate>0), fee_amount NUMERIC(38,18) NOT NULL DEFAULT 0 CHECK (fee_amount>=0),
 fee_asset TEXT, spread_bps NUMERIC(12,4), price_impact_bps NUMERIC(12,4), slippage_limit_bps NUMERIC(12,4),
 provider TEXT NOT NULL, provider_quote_ref TEXT, expires_at TIMESTAMPTZ NOT NULL, quote_status TEXT NOT NULL CHECK (quote_status IN ('OPEN','ACCEPTED','EXPIRED','REJECTED','CANCELLED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), CHECK (source_asset<>target_asset OR source_network IS DISTINCT FROM target_network)
);
CREATE INDEX IF NOT EXISTS conversion_quotes_owner_created_idx ON conversion_quotes(owner_user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS conversion_orders (
 conversion_id TEXT PRIMARY KEY, owner_user_id TEXT NOT NULL, quote_id TEXT NOT NULL REFERENCES conversion_quotes(quote_id),
 conversion_kind TEXT NOT NULL CHECK (conversion_kind IN ('FIAT_FX','CRYPTO_SWAP','FIAT_CRYPTO','CRYPTO_FIAT')),
 source_asset TEXT NOT NULL, source_network TEXT, source_amount NUMERIC(38,18) NOT NULL CHECK (source_amount>0),
 target_asset TEXT NOT NULL, target_network TEXT, expected_target_amount NUMERIC(38,18) NOT NULL CHECK (expected_target_amount>0),
 actual_target_amount NUMERIC(38,18), actual_fee_amount NUMERIC(38,18), provider TEXT NOT NULL, provider_execution_ref TEXT,
 user_approved_at TIMESTAMPTZ NOT NULL, submitted_at TIMESTAMPTZ, settled_at TIMESTAMPTZ,
 status TEXT NOT NULL CHECK (status IN ('APPROVED','SUBMITTED','PENDING','UNKNOWN','SETTLED','FAILED','CANCELLED','RECONCILIATION_REQUIRED')),
 journal_entry_id TEXT REFERENCES journal_entries(entry_id), provider_evidence_id TEXT REFERENCES provider_evidence(evidence_id),
 idempotency_key TEXT NOT NULL UNIQUE, correlation_id TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK (actual_target_amount IS NULL OR actual_target_amount>=0)
);
CREATE INDEX IF NOT EXISTS conversion_orders_owner_created_idx ON conversion_orders(owner_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS conversion_orders_status_idx ON conversion_orders(status,created_at);
CREATE TABLE IF NOT EXISTS fiat_statement_reconciliations (
 reconciliation_id TEXT PRIMARY KEY, custody_account_id TEXT NOT NULL REFERENCES fiat_custody_accounts(custody_account_id),
 statement_reference TEXT NOT NULL, statement_period_start DATE NOT NULL, statement_period_end DATE NOT NULL,
 opening_balance NUMERIC(38,2) NOT NULL, closing_balance NUMERIC(38,2) NOT NULL,
 ledger_closing_balance NUMERIC(38,2) NOT NULL, variance NUMERIC(38,2) NOT NULL,
 provider_evidence_id TEXT REFERENCES provider_evidence(evidence_id), status TEXT NOT NULL CHECK (status IN ('MATCHED','VARIANCE','PENDING_REVIEW')),
 reconciled_at TIMESTAMPTZ NOT NULL DEFAULT now(), CHECK (statement_period_end>=statement_period_start)
);