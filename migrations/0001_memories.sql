-- SPDX-License-Identifier: AGPL-3.0-only
-- Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

-- One row per memory. Times are epoch milliseconds; tags are a JSON array of lowercase strings.
CREATE TABLE memories (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  title TEXT NOT NULL,
  text TEXT NOT NULL,
  tags TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
-- Lists read one email's memories newest first.
CREATE INDEX memories_by_email_saved ON memories (email, saved_at DESC, id DESC);
-- The daily job finds expired memories.
CREATE INDEX memories_by_expiry ON memories (expires_at);
