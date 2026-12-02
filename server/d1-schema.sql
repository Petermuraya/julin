CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin','sales_agent','sales_manager','marketing_manager','listing_manager','content_manager')),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS records (
  table_name TEXT NOT NULL,
  id TEXT NOT NULL,
  payload TEXT NOT NULL,
  owner_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY(table_name, id)
);
CREATE INDEX IF NOT EXISTS records_name_created_idx ON records(table_name, created_at DESC);

CREATE TABLE IF NOT EXISTS media (
  bucket TEXT NOT NULL CHECK (bucket IN ('properties','property-images','blog-images')),
  path TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/webp','video/mp4','video/webm')),
  body BLOB NOT NULL,
  body_base64 TEXT,
  size INTEGER NOT NULL CHECK (size <= 1450000),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(bucket, path)
);
CREATE INDEX IF NOT EXISTS media_created_idx ON media(created_at);
