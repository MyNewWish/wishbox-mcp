// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import type { Migration } from "../migrations";
import memoriesSql from "../../migrations/0001_memories.sql";
import searchSql from "../../migrations/0002_search.sql";

/** Every migration file in migrations/, in order. Add a line here with each new file. */
export const MIGRATIONS: readonly Migration[] = [
  { version: 1, name: "memories", sql: memoriesSql },
  { version: 2, name: "search", sql: searchSql },
];
