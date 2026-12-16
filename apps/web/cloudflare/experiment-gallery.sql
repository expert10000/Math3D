CREATE TABLE IF NOT EXISTS experiment_publication (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  published_at INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  search_text TEXT NOT NULL,
  definition TEXT NOT NULL,
  UNIQUE (owner, fingerprint)
);

CREATE INDEX IF NOT EXISTS experiment_publication_gallery
  ON experiment_publication (published_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS experiment_publication_owner
  ON experiment_publication (owner, published_at);

CREATE TABLE IF NOT EXISTS experiment_publication_quota (
  owner TEXT NOT NULL,
  day INTEGER NOT NULL,
  operation_id TEXT PRIMARY KEY NOT NULL
);

CREATE INDEX IF NOT EXISTS experiment_publication_quota_owner
  ON experiment_publication_quota (owner, day);
