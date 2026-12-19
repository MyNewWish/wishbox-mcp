-- SPDX-License-Identifier: AGPL-3.0-only
-- Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

-- The full-text index for search: one row per memory, written by the Worker with each save and delete (no triggers).
-- Tags are stored space-separated.
CREATE VIRTUAL TABLE memories_fts USING fts5(id UNINDEXED, title, text, tags);
-- Index the memories saved before this migration.
INSERT INTO memories_fts (id, title, text, tags) SELECT id, title, text, (SELECT coalesce(group_concat(value, ' '), '') FROM json_each(memories.tags)) FROM memories;
