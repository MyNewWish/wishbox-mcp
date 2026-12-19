-- SPDX-License-Identifier: AGPL-3.0-only
-- Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

-- Memories get a stable integer key, so the index rows can be found by it: an implicit rowid may change on VACUUM.
CREATE TABLE memories_keyed (
  seq INTEGER PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  title TEXT NOT NULL,
  text TEXT NOT NULL,
  tags TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
INSERT INTO memories_keyed (id, email, title, text, tags, saved_at, expires_at) SELECT id, email, title, text, tags, saved_at, expires_at FROM memories;
DROP TABLE memories;
ALTER TABLE memories_keyed RENAME TO memories;
-- Lists read one email's memories newest first.
CREATE INDEX memories_by_email_saved ON memories (email, saved_at DESC, id DESC);
-- The daily job finds expired memories.
CREATE INDEX memories_by_expiry ON memories (expires_at);
-- The full-text index for search: one row per memory, its rowid the memory's seq, written by the Worker with each save and delete (no triggers).
-- Tags are stored space-separated.
CREATE VIRTUAL TABLE memories_fts USING fts5(title, text, tags);
-- Index the memories saved before this migration.
INSERT INTO memories_fts (rowid, title, text, tags) SELECT seq, title, text, (SELECT coalesce(group_concat(value, ' '), '') FROM json_each(memories.tags)) FROM memories;
