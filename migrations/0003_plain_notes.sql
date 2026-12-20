-- SPDX-License-Identifier: AGPL-3.0-only
-- Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

-- v1.1: a memory is just its text. Search reads the text itself, so the full-text index goes, and so do titles and tags.
-- Every memory keeps its id, email, text, saved time and expiry time; seq stays as the table's key.
DROP TABLE memories_fts;
ALTER TABLE memories DROP COLUMN title;
ALTER TABLE memories DROP COLUMN tags;
