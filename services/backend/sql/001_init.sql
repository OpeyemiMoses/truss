-- TRUSS PostgreSQL Read-Index Schema (Stellar Testnet Only)
-- All financial amounts are stored as integer base-unit strings or NUMERIC (never floats).
-- On-chain Soroban contracts remain the sole source of truth for balances, shares, collateral, and debt.

CREATE TABLE IF NOT EXISTS indexer_checkpoints (
  service_name TEXT PRIMARY KEY,
  last_ledger BIGINT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS supported_tokens (
  contract_id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  display_label TEXT NOT NULL,
  issuer TEXT,
  decimals INTEGER NOT NULL,
  reflector_symbol TEXT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS strategies (
  vault_contract_id TEXT PRIMARY KEY,
  strategy_id BIGINT NOT NULL UNIQUE,
  owner_address TEXT NOT NULL,
  name TEXT NOT NULL,
  base_asset_contract_id TEXT NOT NULL REFERENCES supported_tokens(contract_id),
  risk_class INTEGER NOT NULL DEFAULT 1,
  collateral_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  locked_shares NUMERIC(39, 0) NOT NULL DEFAULT 0,
  created_ledger BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS strategy_allocations (
  id BIGSERIAL PRIMARY KEY,
  vault_contract_id TEXT NOT NULL REFERENCES strategies(vault_contract_id) ON DELETE CASCADE,
  protocol_id TEXT NOT NULL,
  adapter_contract_id TEXT NOT NULL,
  venue_contract_id TEXT NOT NULL,
  asset_contract_id TEXT NOT NULL REFERENCES supported_tokens(contract_id),
  target_bps INTEGER NOT NULL CHECK (target_bps > 0 AND target_bps <= 10000),
  UNIQUE (vault_contract_id, venue_contract_id, asset_contract_id)
);

CREATE TABLE IF NOT EXISTS nav_snapshots (
  id BIGSERIAL PRIMARY KEY,
  vault_contract_id TEXT NOT NULL REFERENCES strategies(vault_contract_id) ON DELETE CASCADE,
  ledger_sequence BIGINT NOT NULL,
  ledger_close_time BIGINT NOT NULL,
  total_nav_usd_1e14 NUMERIC(39, 0) NOT NULL,
  total_shares NUMERIC(39, 0) NOT NULL,
  share_price_usd_1e14 NUMERIC(39, 0) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (vault_contract_id, ledger_sequence)
);

CREATE TABLE IF NOT EXISTS debt_positions (
  owner_address TEXT NOT NULL,
  vault_contract_id TEXT NOT NULL REFERENCES strategies(vault_contract_id),
  locked_shares NUMERIC(39, 0) NOT NULL,
  principal_debt NUMERIC(39, 0) NOT NULL,
  accrued_interest NUMERIC(39, 0) NOT NULL,
  health_factor_1e7 NUMERIC(39, 0) NOT NULL,
  updated_ledger BIGINT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_address, vault_contract_id)
);

CREATE TABLE IF NOT EXISTS oracle_snapshots (
  id BIGSERIAL PRIMARY KEY,
  oracle_contract_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  price_raw NUMERIC(39, 0) NOT NULL,
  decimals INTEGER NOT NULL,
  oracle_timestamp BIGINT NOT NULL,
  ledger_sequence BIGINT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS transactions (
  tx_hash TEXT PRIMARY KEY,
  owner_address TEXT NOT NULL,
  vault_contract_id TEXT,
  tx_type TEXT NOT NULL,
  state TEXT NOT NULL,
  ledger_sequence BIGINT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
