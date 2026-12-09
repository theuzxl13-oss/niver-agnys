-- Esquema do banco Cloudflare D1 do convite.
-- Aplicar com: npx wrangler d1 execute convite-hogwarts --remote --file=db/schema.sql

CREATE TABLE IF NOT EXISTS guests (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name            TEXT    NOT NULL,
  last_name             TEXT    NOT NULL,
  age                   INTEGER CHECK (age IS NULL OR age BETWEEN 0 AND 120),
  attending             INTEGER NOT NULL CHECK (attending IN (0, 1)),       -- presença: 1 = SIM, 0 = NÃO
  has_companion         INTEGER NOT NULL DEFAULT 0 CHECK (has_companion IN (0, 1)),
  companion_first_name  TEXT,
  companion_last_name   TEXT,
  companion_age         INTEGER CHECK (companion_age IS NULL OR companion_age BETWEEN 0 AND 120),
  name_key              TEXT    NOT NULL UNIQUE,  -- nome normalizado (sem acentos) para evitar duplicidade
  companion_key         TEXT,
  created_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at            TEXT
);
CREATE INDEX IF NOT EXISTS idx_guests_attending ON guests (attending);
CREATE INDEX IF NOT EXISTS idx_guests_companion_key ON guests (companion_key);

-- Limite de envios por IP (o IP é guardado apenas como hash).
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket   TEXT    NOT NULL,   -- ex.: 'rsvp:<hash>' ou 'login:<hash>'
  ts       INTEGER NOT NULL    -- epoch em segundos
);
CREATE INDEX IF NOT EXISTS idx_rate_bucket ON rate_limits (bucket, ts);
