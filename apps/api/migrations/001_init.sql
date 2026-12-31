-- Household OS API — initial schema (PostgreSQL 14+).
-- The runtime source of truth is POSTGRES_DDL in src/store.ts, which applies
-- this DDL idempotently (IF NOT EXISTS) on startup when DATABASE_URL is set.
-- Keep this file in sync with that constant.

CREATE TABLE IF NOT EXISTS hos_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  picture TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hos_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES hos_users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hos_households (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hos_memberships (
  user_id TEXT NOT NULL REFERENCES hos_users(id) ON DELETE CASCADE,
  household_id TEXT NOT NULL REFERENCES hos_households(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, household_id)
);

CREATE TABLE IF NOT EXISTS hos_sync_ops (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  device_id TEXT,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload JSONB,
  base_version INT,
  operation_version INT,
  client_created_at TEXT,
  server_seq BIGINT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (household_id, server_seq)
);
CREATE INDEX IF NOT EXISTS hos_sync_ops_household_seq_idx ON hos_sync_ops (household_id, server_seq);
CREATE INDEX IF NOT EXISTS hos_sync_ops_entity_idx ON hos_sync_ops (household_id, entity_type, entity_id);

CREATE TABLE IF NOT EXISTS hos_push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  keys JSONB NOT NULL,
  user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
