-- UNIFIED7 PostgreSQL foundation, version 001.
-- STAGING ONLY. Do not apply to production or import live records until the
-- inventory, encrypted backup, isolated restore, parity checks and owner approval
-- described in ops/database/OWNER_CONTROLLED_DATABASE.md are complete.
-- This schema intentionally contains no real user records, credentials or balances.

BEGIN;

CREATE SCHEMA IF NOT EXISTS unified7;

CREATE TABLE IF NOT EXISTS unified7.schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now(),
  description text NOT NULL
);

CREATE TABLE IF NOT EXISTS unified7.app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_user_id text UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','locked','suspended','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS unified7.chain_networks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  namespace text NOT NULL CHECK (namespace IN ('eip155','solana','bitcoin','other')),
  reference text NOT NULL,
  display_name text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  UNIQUE(namespace, reference)
);

CREATE TABLE IF NOT EXISTS unified7.wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES unified7.app_users(id),
  label text NOT NULL DEFAULT '',
  custody_type text NOT NULL CHECK (custody_type IN ('self_custody','watch_only','provider_managed','unknown')),
  ownership_status text NOT NULL DEFAULT 'unverified'
    CHECK (ownership_status IN ('unverified','pending','verified','rejected')),
  source text NOT NULL DEFAULT 'user_registered',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS unified7.wallet_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id uuid NOT NULL REFERENCES unified7.wallets(id),
  network_id bigint NOT NULL REFERENCES unified7.chain_networks(id),
  address text NOT NULL,
  address_normalized text NOT NULL,
  ownership_proof_type text,
  ownership_proof_digest text,
  verified_at timestamptz,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(network_id, address_normalized)
);

CREATE TABLE IF NOT EXISTS unified7.assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id bigint NOT NULL REFERENCES unified7.chain_networks(id),
  asset_identifier text NOT NULL,
  symbol text NOT NULL,
  name text NOT NULL DEFAULT '',
  decimals integer NOT NULL CHECK (decimals BETWEEN 0 AND 255),
  contract_or_mint text,
  metadata_source text NOT NULL DEFAULT 'unknown',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(network_id, asset_identifier)
);

CREATE TABLE IF NOT EXISTS unified7.asset_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address_id uuid NOT NULL REFERENCES unified7.wallet_addresses(id),
  asset_id uuid NOT NULL REFERENCES unified7.assets(id),
  quantity_base_units numeric(100,0) NOT NULL CHECK (quantity_base_units >= 0),
  block_or_slot text NOT NULL,
  block_hash text,
  observed_at timestamptz NOT NULL,
  source_provider text NOT NULL,
  sync_run_id uuid NOT NULL,
  confidence text NOT NULL DEFAULT 'observed'
    CHECK (confidence IN ('observed','provider_indexed','verified')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(wallet_address_id, asset_id, block_or_slot, source_provider)
);

CREATE INDEX IF NOT EXISTS asset_observations_address_time_idx
  ON unified7.asset_observations(wallet_address_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS asset_observations_asset_time_idx
  ON unified7.asset_observations(asset_id, observed_at DESC);

CREATE TABLE IF NOT EXISTS unified7.ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES unified7.app_users(id),
  account_code text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('asset','liability','equity','income','expense')),
  currency char(3) NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','restricted','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, account_code, currency)
);

CREATE TABLE IF NOT EXISTS unified7.journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES unified7.app_users(id),
  entry_reference text NOT NULL UNIQUE,
  entry_type text NOT NULL,
  status text NOT NULL CHECK (status IN ('draft','posted','reversed')),
  effective_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  idempotency_key text NOT NULL UNIQUE,
  reverses_entry_id uuid REFERENCES unified7.journal_entries(id),
  evidence_reference text,
  created_by text NOT NULL,
  CHECK (reverses_entry_id IS NULL OR reverses_entry_id <> id)
);

CREATE TABLE IF NOT EXISTS unified7.journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id uuid NOT NULL REFERENCES unified7.journal_entries(id),
  account_id uuid NOT NULL REFERENCES unified7.ledger_accounts(id),
  side text NOT NULL CHECK (side IN ('debit','credit')),
  amount_minor_units numeric(78,0) NOT NULL CHECK (amount_minor_units > 0),
  currency char(3) NOT NULL,
  memo text NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS journal_entries_user_time_idx
  ON unified7.journal_entries(user_id, effective_at DESC);
CREATE INDEX IF NOT EXISTS journal_lines_account_idx
  ON unified7.journal_lines(account_id);

CREATE TABLE IF NOT EXISTS unified7.provider_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  signature_verified boolean NOT NULL DEFAULT false,
  processing_status text NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','verified','processed','rejected','failed')),
  payload_digest text NOT NULL,
  related_reference text,
  UNIQUE(provider, provider_event_id)
);

CREATE TABLE IF NOT EXISTS unified7.background_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_name text NOT NULL,
  job_type text NOT NULL,
  idempotency_key text NOT NULL UNIQUE,
  payload_reference text NOT NULL,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','leased','retry_wait','succeeded','dead_letter','cancelled')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_expires_at timestamptz,
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS background_jobs_claim_idx
  ON unified7.background_jobs(queue_name, available_at)
  WHERE status IN ('queued','retry_wait');

CREATE TABLE IF NOT EXISTS unified7.audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_reference text NOT NULL,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_reference text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('success','failure','denied')),
  correlation_id uuid,
  details_digest text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_events_resource_time_idx
  ON unified7.audit_events(resource_type, resource_reference, occurred_at DESC);

INSERT INTO unified7.schema_migrations(version, description)
VALUES ('001', 'Initial UNIFIED7 owner-controlled relational foundation')
ON CONFLICT (version) DO NOTHING;

COMMIT;
