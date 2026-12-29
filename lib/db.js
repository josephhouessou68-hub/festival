const { Pool } = require("pg");

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  prenom text NOT NULL,
  nom text NOT NULL,
  email text NOT NULL UNIQUE,
  telephone text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tickets (
  id uuid PRIMARY KEY,
  reference text NOT NULL UNIQUE,
  type text NOT NULL,
  price text,
  quantite integer NOT NULL DEFAULT 1,
  status text NOT NULL,
  status_label text NOT NULL,
  date timestamptz NOT NULL DEFAULT now(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  email text NOT NULL,
  prenom text,
  nom text
);

CREATE INDEX IF NOT EXISTS tickets_user_id_idx ON tickets (user_id);

ALTER TABLE tickets ADD COLUMN IF NOT EXISTS nft_status text;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS nft_token_id text;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS nft_tx text;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS used_at timestamptz;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS email_sent boolean NOT NULL DEFAULT true;
ALTER TABLE tickets ALTER COLUMN email_sent SET DEFAULT false;

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  email text PRIMARY KEY,
  ip_hash text NOT NULL,
  lang text NOT NULL DEFAULT 'fr',
  welcome_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE newsletter_subscribers ADD COLUMN IF NOT EXISTS lang text NOT NULL DEFAULT 'fr';
CREATE INDEX IF NOT EXISTS newsletter_subscribers_ip_idx ON newsletter_subscribers (ip_hash, created_at);

CREATE TABLE IF NOT EXISTS contact_messages (
  id uuid PRIMARY KEY,
  nom text NOT NULL,
  email text NOT NULL,
  sujet text NOT NULL,
  message text NOT NULL,
  lang text NOT NULL DEFAULT 'fr',
  ip_hash text NOT NULL,
  notification_sent boolean NOT NULL DEFAULT false,
  confirmation_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS lang text NOT NULL DEFAULT 'fr';
CREATE INDEX IF NOT EXISTS contact_messages_ip_idx ON contact_messages (ip_hash, created_at);

CREATE TABLE IF NOT EXISTS lineup_proposals (
  id uuid PRIMARY KEY,
  device_hash text NOT NULL UNIQUE,
  ip_hash text,
  artiste text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE lineup_proposals ADD COLUMN IF NOT EXISTS mailed boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS lineup_proposals_ip_idx ON lineup_proposals (ip_hash, created_at);

CREATE TABLE IF NOT EXISTS resellers (
  id uuid PRIMARY KEY,
  nom text NOT NULL,
  contact text NOT NULL,
  email text NOT NULL,
  telephone text,
  pays text,
  ville text,
  activite text,
  message text,
  status text NOT NULL DEFAULT 'pending',
  request_email_sent boolean NOT NULL DEFAULT false,
  decision_email_sent boolean NOT NULL DEFAULT false,
  access_email_sent boolean NOT NULL DEFAULT false,
  commission_pct numeric(5,2) NOT NULL DEFAULT 5,
  code text UNIQUE,
  access_hash text UNIQUE,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
ALTER TABLE resellers ADD COLUMN IF NOT EXISTS request_email_sent boolean NOT NULL DEFAULT true;
ALTER TABLE resellers ADD COLUMN IF NOT EXISTS decision_email_sent boolean NOT NULL DEFAULT true;
ALTER TABLE resellers ADD COLUMN IF NOT EXISTS access_email_sent boolean NOT NULL DEFAULT true;
ALTER TABLE resellers ALTER COLUMN request_email_sent SET DEFAULT false;
ALTER TABLE resellers ALTER COLUMN decision_email_sent SET DEFAULT false;
ALTER TABLE resellers ALTER COLUMN access_email_sent SET DEFAULT false;
CREATE INDEX IF NOT EXISTS resellers_email_idx ON resellers (lower(email), created_at);

CREATE TABLE IF NOT EXISTS reseller_commissions (
  ticket_id uuid PRIMARY KEY,
  reseller_id uuid NOT NULL,
  amount bigint NOT NULL,
  currency text NOT NULL,
  pct numeric(5,2) NOT NULL,
  status text NOT NULL DEFAULT 'due',
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS reseller_commissions_idx ON reseller_commissions (reseller_id, status);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS reseller_id uuid;
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS reseller_pct numeric(5,2);

CREATE TABLE IF NOT EXISTS ticket_scans (
  ticket_id uuid NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  day date NOT NULL,
  scanned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ticket_id, day)
);

ALTER TABLE ticket_scans ADD COLUMN IF NOT EXISTS scanned_by text;

CREATE TABLE IF NOT EXISTS staff_requests (
  id uuid PRIMARY KEY,
  prenom text NOT NULL,
  nom text NOT NULL,
  email text NOT NULL,
  telephone text,
  age integer NOT NULL,
  sexe text,
  fonction text,
  message text,
  status text NOT NULL DEFAULT 'pending',
  notification_sent boolean NOT NULL DEFAULT false,
  decision_email_sent boolean NOT NULL DEFAULT false,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
ALTER TABLE staff_requests ADD COLUMN IF NOT EXISTS notification_sent boolean NOT NULL DEFAULT true;
ALTER TABLE staff_requests ADD COLUMN IF NOT EXISTS decision_email_sent boolean NOT NULL DEFAULT true;
ALTER TABLE staff_requests ALTER COLUMN notification_sent SET DEFAULT false;
ALTER TABLE staff_requests ALTER COLUMN decision_email_sent SET DEFAULT false;

CREATE INDEX IF NOT EXISTS staff_requests_email_idx ON staff_requests (lower(email), created_at);

CREATE TABLE IF NOT EXISTS staff_access (
  id uuid PRIMARY KEY,
  request_id uuid,
  prenom text NOT NULL,
  nom text NOT NULL,
  email text NOT NULL,
  fonction text,
  code_hash text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  email_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
ALTER TABLE staff_access ADD COLUMN IF NOT EXISTS email_sent boolean NOT NULL DEFAULT true;
ALTER TABLE staff_access ALTER COLUMN email_sent SET DEFAULT false;
ALTER TABLE staff_access ADD COLUMN IF NOT EXISTS groupe text;

CREATE TABLE IF NOT EXISTS user_wallets (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  address text NOT NULL UNIQUE,
  enc_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tickets_email_lower_idx ON tickets (lower(email));

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_token_hash_idx ON sessions (token_hash);
CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS resets (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS resets_token_hash_idx ON resets (token_hash);

-- Comptes existants : considérés comme vérifiés. Les nouveaux comptes sont créés non vérifiés.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS otps (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  purpose text NOT NULL,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  used boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS otps_lookup_idx ON otps (email, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS sebpay_payments (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  external_reference text NOT NULL UNIQUE,
  checkout_session_id text,
  amount integer NOT NULL,
  currency text NOT NULL DEFAULT 'XOF',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

ALTER TABLE sebpay_payments ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'sebpay';
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS lang text NOT NULL DEFAULT 'fr';

CREATE INDEX IF NOT EXISTS sebpay_payments_ticket_idx ON sebpay_payments (ticket_id);
CREATE INDEX IF NOT EXISTS sebpay_payments_session_idx ON sebpay_payments (checkout_session_id);
`;

function getPool() {
  if (globalThis.__mfbPool) {
    return globalThis.__mfbPool;
  }

  // Vercel Storage préfixe les variables (STORAGE_…) : on accepte ces noms en plus de DATABASE_URL.
  const connectionString =
    process.env.DATABASE_URL ||
    process.env.STORAGE_DATABASE_URL_POOLED ||
    process.env.STORAGE_DATABASE_URL ||
    process.env.STORAGE_POSTGRES_URL ||
    process.env.POSTGRES_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL manquant. Configure une base PostgreSQL (Neon, Supabase, Railway…) dans les variables d'environnement."
    );
  }

  const localHost = /localhost|127\.0\.0\.1/.test(connectionString);
  const sslEnabled =
    process.env.PGSSL === "true" ||
    (process.env.PGSSL !== "false" &&
      (/sslmode=require/.test(connectionString) || !localHost));

  const pool = new Pool({
    connectionString,
    ssl: sslEnabled ? { rejectUnauthorized: false } : false,
    max: Number(process.env.PG_POOL_MAX || 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  pool.on("error", (error) => {
    console.error("Erreur PostgreSQL :", error);
  });

  globalThis.__mfbPool = pool;
  return pool;
}

async function ensureSchema() {
  if (globalThis.__mfbSchemaReady) {
    return globalThis.__mfbSchemaReady;
  }

  globalThis.__mfbSchemaReady = getPool()
    .query(SCHEMA_SQL)
    .catch((error) => {
      globalThis.__mfbSchemaReady = null;
      throw error;
    });

  return globalThis.__mfbSchemaReady;
}

async function query(text, params) {
  await ensureSchema();
  return getPool().query(text, params);
}

async function getClient() {
  await ensureSchema();
  return getPool().connect();
}

module.exports = {
  getPool,
  ensureSchema,
  query,
  getClient,
};
