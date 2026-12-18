-- TRUSS Migration 002: Persisted Soroban Events & Durable Transaction State Machine

CREATE TABLE IF NOT EXISTS indexed_events (
  event_id TEXT PRIMARY KEY,
  ledger_sequence BIGINT NOT NULL,
  ledger_closed_at TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  explorer_url TEXT NOT NULL,
  contract_id TEXT NOT NULL,
  contract_label TEXT NOT NULL,
  topics JSONB NOT NULL,
  payload JSONB,
  indexed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_indexed_events_ledger ON indexed_events (ledger_sequence DESC);

CREATE TABLE IF NOT EXISTS tx_lifecycle_records (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL,
  owner_address TEXT NOT NULL,
  vault_contract_id TEXT,
  state TEXT NOT NULL,
  estimated_fee_stroops TEXT,
  tx_hash TEXT,
  explorer_url TEXT,
  ledger_sequence BIGINT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tx_lifecycle_owner ON tx_lifecycle_records (owner_address, created_at DESC);

CREATE TABLE IF NOT EXISTS live_nav_snapshots (
  vault_contract_id TEXT NOT NULL,
  ledger_sequence BIGINT NOT NULL,
  ledger_close_time BIGINT NOT NULL,
  nav_usd_1e14 NUMERIC(39, 0) NOT NULL,
  nav_usd_formatted TEXT NOT NULL,
  share_price_usd_1e14 NUMERIC(39, 0) NOT NULL,
  share_price_usd_formatted TEXT NOT NULL,
  total_shares NUMERIC(39, 0) NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (vault_contract_id, ledger_sequence)
);

CREATE TABLE IF NOT EXISTS live_oracle_snapshots (
  oracle_contract_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  oracle_timestamp BIGINT NOT NULL,
  ledger_sequence BIGINT NOT NULL,
  price_raw NUMERIC(39, 0) NOT NULL,
  price_usd TEXT NOT NULL,
  decimals INTEGER NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (oracle_contract_id, symbol, oracle_timestamp)
);
