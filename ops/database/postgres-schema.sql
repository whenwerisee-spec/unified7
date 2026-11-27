-- UNIFIED7 PostgreSQL target schema draft.
-- DESIGN ONLY: do not execute against production until backup, restore test,
-- compatibility review, and an owner-approved migration plan are complete.
-- Existing src/db/ledger.ts JSON-backed state remains authoritative for now.

CREATE SCHEMA IF NOT EXISTS unified7;

CREATE TABLE IF NOT EXISTS unified7.schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  checksum TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS unified7.principals (
  principal_id UUID PRIMARY KEY,
  external_user_id TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active','locked','suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS unified7.ledger_accounts (
  account_id UUID PRIMARY KEY,
  principal_id UUID NOT NULL REFERENCES unified7.principals(principal_id),
  account_code TEXT NOT NULL,
  currency CHAR(3) NOT NULL,
  account_kind TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','frozen','closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (principal_id, account_code, currency)
);

CREATE TABLE IF NOT EXISTS unified7.journal_transactions (
  journal_id UUID PRIMARY KEY,
  principal_id UUID NOT NULL REFERENCES unified7.principals(principal_id),
  idempotency_key TEXT NOT NULL,
  transaction_kind TEXT NOT NULL,
  lifecycle_status TEXT NOT NULL CHECK (lifecycle_status IN
    ('draft','pending','submitted','provider_confirmed','settled','failed','reversed')),
  evidence_class TEXT NOT NULL CHECK (evidence_class IN
    ('internal_ledger','provider_acknowledgement','external_confirmation')),
  source_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (principal_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS unified7.journal_entries (
  entry_id UUID PRIMARY KEY,
  journal_id UUID NOT NULL REFERENCES unified7.journal_transactions(journal_id),
  account_id UUID NOT NULL REFERENCES unified7.ledger_accounts(account_id),
  currency CHAR(3) NOT NULL,
  amount_minor_units NUMERIC(38,0) NOT NULL CHECK (amount_minor_units <> 0),
  direction TEXT NOT NULL CHECK (direction IN ('debit','credit')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS journal_by_principal_time
  ON unified7.journal_transactions (principal_id, created_at DESC);
CREATE INDEX IF NOT EXISTS entries_by_account_time
  ON unified7.journal_entries (account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS entries_by_journal
  ON unified7.journal_entries (journal_id);

CREATE TABLE IF NOT EXISTS unified7.chain_networks (
  network_id TEXT PRIMARY KEY,
  family TEXT NOT NULL,
  chain_reference TEXT NOT NULL,
  display_name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (family, chain_reference)
);

CREATE TABLE IF NOT EXISTS unified7.wallet_addresses (
  address_id UUID PRIMARY KEY,
  principal_id UUID NOT NULL REFERENCES unified7.principals(principal_id),
  network_id TEXT NOT NULL REFERENCES unified7.chain_networks(network_id),
  address TEXT NOT NULL,
  address_label TEXT,
  ownership_status TEXT NOT NULL CHECK (ownership_status IN
    ('unverified','challenge_pending','verified','revoked')),
  ownership_proof_ref TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_scanned_at TIMESTAMPTZ,
  UNIQUE (network_id, address)
);
CREATE INDEX IF NOT EXISTS wallet_addresses_by_principal
  ON unified7.wallet_addresses (principal_id, network_id);

CREATE TABLE IF NOT EXISTS unified7.asset_registry (
  asset_id UUID PRIMARY KEY,
  network_id TEXT NOT NULL REFERENCES unified7.chain_networks(network_id),
  asset_identifier TEXT NOT NULL,
  symbol TEXT,
  display_name TEXT,
  decimals SMALLINT CHECK (decimals BETWEEN 0 AND 255),
  registry_source TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (network_id, asset_identifier)
);

CREATE TABLE IF NOT EXISTS unified7.balance_observations (
  observation_id UUID PRIMARY KEY,
  address_id UUID NOT NULL REFERENCES unified7.wallet_addresses(address_id),
  asset_id UUID NOT NULL REFERENCES unified7.asset_registry(asset_id),
  raw_amount NUMERIC(78,0) NOT NULL,
  block_height NUMERIC(30,0),
  block_hash TEXT,
  observed_at TIMESTAMPTZ NOT NULL,
  provider_id TEXT NOT NULL,
  observation_status TEXT NOT NULL CHECK (observation_status IN
    ('observed','reorged','provider_error','stale')),
  UNIQUE (address_id, asset_id, block_hash, provider_id)
);
CREATE INDEX IF NOT EXISTS observations_latest
  ON unified7.balance_observations (address_id, asset_id, observed_at DESC);

-- Store provider connection metadata and secret-manager references only.
-- Never store API secret values, passwords, seed phrases or private keys here.
CREATE TABLE IF NOT EXISTS unified7.provider_connections (
  connection_id UUID PRIMARY KEY,
  principal_id UUID NOT NULL REFERENCES unified7.principals(principal_id),
  provider_code TEXT NOT NULL,
  environment TEXT NOT NULL CHECK (environment IN ('sandbox','live')),
  connection_status TEXT NOT NULL,
  secret_reference TEXT,
  last_success_at TIMESTAMPTZ,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS unified7.integration_events (
  event_id UUID PRIMARY KEY,
  principal_id UUID REFERENCES unified7.principals(principal_id),
  provider_code TEXT NOT NULL,
  provider_event_id TEXT,
  event_type TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  payload_digest TEXT NOT NULL,
  processing_status TEXT NOT NULL CHECK (processing_status IN
    ('received','processing','processed','rejected','retry')),
  UNIQUE (provider_code, provider_event_id)
);

CREATE TABLE IF NOT EXISTS unified7.job_queue (
  job_id UUID PRIMARY KEY,
  job_type TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  payload JSONB NOT NULL,
  job_status TEXT NOT NULL CHECK (job_status IN
    ('queued','leased','succeeded','retry','dead_letter','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  lease_until TIMESTAMPTZ,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jobs_ready
  ON unified7.job_queue (available_at, created_at)
  WHERE job_status IN ('queued','retry');

CREATE TABLE IF NOT EXISTS unified7.audit_events (
  audit_id UUID PRIMARY KEY,
  principal_id UUID REFERENCES unified7.principals(principal_id),
  actor_ref TEXT NOT NULL,
  action TEXT NOT NULL,
  object_type TEXT NOT NULL,
  object_ref TEXT NOT NULL,
  outcome TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  previous_digest TEXT,
  event_digest TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_by_principal_time
  ON unified7.audit_events (principal_id, occurred_at DESC);

-- Financial evidence remains explicitly classified. A locally created
-- receipt is not silently promoted to an external settlement confirmation.
CREATE TABLE IF NOT EXISTS unified7.evidence_records (
  evidence_id UUID PRIMARY KEY,
  journal_id UUID REFERENCES unified7.journal_transactions(journal_id),
  evidence_class TEXT NOT NULL CHECK (evidence_class IN
    ('internal_ledger','provider_acknowledgement','external_confirmation')),
  issuer TEXT NOT NULL,
  external_reference TEXT,
  evidence_digest TEXT NOT NULL,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
