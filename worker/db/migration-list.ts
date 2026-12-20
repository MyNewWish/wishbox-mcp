// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import memoriesSql from "../../migrations/0001_memories.sql";
import searchSql from "../../migrations/0002_search.sql";
import plainNotesSql from "../../migrations/0003_plain_notes.sql";

/**
 * A versioned schema change, bundled into the Worker and applied on the first request after a deploy. Files use
 * wrangler's naming (NNNN_name.sql) so `wrangler d1 migrations apply` also works by hand.
 */
export interface Migration {
  /** 1, 2, 3 ... in apply order; never reused or edited once released. */
  version: number;
  name: string;
  sql: string;
}

/** Every migration file in migrations/, in order. Add a line here with each new file. */
export const MIGRATIONS: readonly Migration[] = [
  { version: 1, name: "memories", sql: memoriesSql },
  { version: 2, name: "search", sql: searchSql },
  { version: 3, name: "plain_notes", sql: plainNotesSql },
];
