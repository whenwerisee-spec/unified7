-- UNIFIED7 additive financial ledger schema; not wired to production.
-- Apply only in staging after verified off-instance backup and restore rehearsal.
CREATE TABLE IF NOT EXISTS ledger_accounts (
 account_id TEXT PRIMARY KEY, owner_user_id TEXT, asset_code TEXT NOT NULL,
 account_kind TEXT NOT NULL CHECK (account_kind IN ('USER_AVAILABLE','USER_HELD','USER_PENDING','PROVIDER_CLEARING','TREASURY','FEE','SUSPENSE')),
 account_status TEXT NOT NULL DEFAULT 'OPEN' CHECK (account_status IN ('OPEN','FROZEN','CLOSED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS ledger_accounts_owner_asset_idx ON ledger_accounts(owner_user_id,asset_code);
CREATE TABLE IF NOT EXISTS journal_entries (
 entry_id TEXT PRIMARY KEY, idempotency_key TEXT NOT NULL UNIQUE, source_type TEXT NOT NULL,
 source_reference TEXT, status TEXT NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED','REVERSED')),
 effective_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 created_by_user_id TEXT, correlation_id TEXT NOT NULL, reverses_entry_id TEXT REFERENCES journal_entries(entry_id),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE IF NOT EXISTS journal_lines (
 line_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, entry_id TEXT NOT NULL REFERENCES journal_entries(entry_id),
 account_id TEXT NOT NULL REFERENCES ledger_accounts(account_id), asset_code TEXT NOT NULL,
 debit NUMERIC(38,18) NOT NULL DEFAULT 0 CHECK (debit >= 0),
 credit NUMERIC(38,18) NOT NULL DEFAULT 0 CHECK (credit >= 0), created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);
CREATE INDEX IF NOT EXISTS journal_lines_entry_idx ON journal_lines(entry_id);
CREATE INDEX IF NOT EXISTS journal_lines_account_asset_idx ON journal_lines(account_id,asset_code);
-- Deferred trigger verifies each entry balances per asset at commit.
CREATE OR REPLACE FUNCTION unified7_check_journal_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE eid TEXT; n BIGINT; bad BIGINT;
BEGIN
 eid := NEW.entry_id;
 SELECT count(*) INTO n FROM journal_lines WHERE entry_id=eid;
 SELECT count(*) INTO bad FROM (SELECT asset_code FROM journal_lines WHERE entry_id=eid GROUP BY asset_code HAVING sum(debit) <> sum(credit)) q;
 IF n < 2 OR bad > 0 THEN RAISE EXCEPTION 'Unbalanced journal entry %',eid; END IF;
 RETURN NULL;
END; $$;
DROP TRIGGER IF EXISTS journal_entry_balance_deferred ON journal_entries;
CREATE CONSTRAINT TRIGGER journal_entry_balance_deferred AFTER INSERT OR UPDATE ON journal_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION unified7_check_journal_balance();
DROP TRIGGER IF EXISTS journal_line_balance_deferred ON journal_lines;
CREATE CONSTRAINT TRIGGER journal_line_balance_deferred AFTER INSERT OR UPDATE ON journal_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION unified7_check_journal_balance();
CREATE TABLE IF NOT EXISTS provider_evidence (
 evidence_id TEXT PRIMARY KEY, provider TEXT NOT NULL, evidence_type TEXT NOT NULL, external_reference TEXT,
 network TEXT, asset_code TEXT, transaction_hash TEXT, block_height BIGINT CHECK (block_height IS NULL OR block_height>=0),
 block_hash TEXT, confirmations INTEGER CHECK (confirmations IS NULL OR confirmations>=0),
 evidence_sha256 CHAR(64) NOT NULL CHECK (evidence_sha256 ~ '^[a-f0-9]{64}$'), encrypted_payload TEXT,
 observed_at TIMESTAMPTZ NOT NULL, recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(), correlation_id TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS provider_evidence_tx_idx ON provider_evidence(network,transaction_hash);
CREATE TABLE IF NOT EXISTS webhook_inbox (
 inbox_id TEXT PRIMARY KEY, provider TEXT NOT NULL, provider_event_id TEXT NOT NULL, event_type TEXT NOT NULL,
 signature_verified BOOLEAN NOT NULL DEFAULT FALSE, payload_sha256 CHAR(64) NOT NULL CHECK (payload_sha256 ~ '^[a-f0-9]{64}$'),
 encrypted_payload TEXT NOT NULL, processing_status TEXT NOT NULL DEFAULT 'RECEIVED' CHECK (processing_status IN ('RECEIVED','PROCESSING','PROCESSED','REJECTED','RETRY')),
 received_at TIMESTAMPTZ NOT NULL DEFAULT now(), processed_at TIMESTAMPTZ, failure_code TEXT, correlation_id TEXT NOT NULL,
 UNIQUE(provider,provider_event_id)
);
CREATE TABLE IF NOT EXISTS operation_idempotency (
 scope TEXT NOT NULL, idempotency_key TEXT NOT NULL, request_sha256 CHAR(64) NOT NULL CHECK (request_sha256 ~ '^[a-f0-9]{64}$'),
 operation_id TEXT NOT NULL, response_status INTEGER, response_reference TEXT,
 state TEXT NOT NULL CHECK (state IN ('IN_PROGRESS','COMPLETED','FAILED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(scope,idempotency_key)
);
CREATE TABLE IF NOT EXISTS integration_outbox (
 outbox_id TEXT PRIMARY KEY, event_type TEXT NOT NULL, aggregate_id TEXT NOT NULL,
 payload_sha256 CHAR(64) NOT NULL CHECK (payload_sha256 ~ '^[a-f0-9]{64}$'), encrypted_payload TEXT NOT NULL,
 delivery_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (delivery_status IN ('PENDING','DELIVERING','DELIVERED','RETRY','DEAD_LETTER')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts>=0), next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), delivered_at TIMESTAMPTZ, last_error_code TEXT
);
CREATE INDEX IF NOT EXISTS integration_outbox_dispatch_idx ON integration_outbox(delivery_status,next_attempt_at);
CREATE TABLE IF NOT EXISTS audit_events (
 event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 actor_user_id TEXT, actor_type TEXT NOT NULL CHECK (actor_type IN ('USER','ADMIN','SERVICE','PROVIDER','SYSTEM')),
 action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT,
 outcome TEXT NOT NULL CHECK (outcome IN ('SUCCESS','FAILURE','DENIED','PENDING')),
 correlation_id TEXT NOT NULL, request_id TEXT, source_ip INET, details JSONB NOT NULL DEFAULT '{}'::jsonb,
 previous_event_hash CHAR(64), event_hash CHAR(64) NOT NULL CHECK (event_hash ~ '^[a-f0-9]{64}$')
);
CREATE INDEX IF NOT EXISTS audit_events_actor_idx ON audit_events(actor_user_id,occurred_at DESC);
CREATE INDEX IF NOT EXISTS audit_events_entity_idx ON audit_events(entity_type,entity_id,occurred_at DESC);
CREATE OR REPLACE FUNCTION unified7_reject_append_only_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append-only table % cannot be changed',TG_TABLE_NAME; END; $$;
DROP TRIGGER IF EXISTS audit_events_append_only ON audit_events;
CREATE TRIGGER audit_events_append_only BEFORE UPDATE OR DELETE ON audit_events FOR EACH ROW EXECUTE FUNCTION unified7_reject_append_only_mutation();
DROP TRIGGER IF EXISTS journal_lines_append_only ON journal_lines;
CREATE TRIGGER journal_lines_append_only BEFORE UPDATE OR DELETE ON journal_lines FOR EACH ROW EXECUTE FUNCTION unified7_reject_append_only_mutation();
CREATE TABLE IF NOT EXISTS database_recovery_checks (
 check_id TEXT PRIMARY KEY, backup_reference TEXT NOT NULL, backup_sha256 CHAR(64) NOT NULL CHECK (backup_sha256 ~ '^[a-f0-9]{64}$'),
 backup_size_bytes BIGINT NOT NULL CHECK (backup_size_bytes>=0), backup_completed_at TIMESTAMPTZ NOT NULL,
 restore_tested_at TIMESTAMPTZ, restore_result TEXT NOT NULL CHECK (restore_result IN ('PENDING','PASS','FAIL')),
 verified_row_counts JSONB NOT NULL DEFAULT '{}'::jsonb, verified_integrity_report JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);