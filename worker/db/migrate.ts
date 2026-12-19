// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import { MIGRATIONS, type Migration } from "./migration-list";

/** wrangler's own ledger table, so `wrangler d1 migrations apply` and the Worker agree on what ran. */
const CREATE_LEDGER_SQL =
  "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)";

/** The file name wrangler records, e.g. `0001_initial.sql`. */
function toFileName(migration: Migration): string {
  return `${String(migration.version).padStart(4, "0")}_${migration.name}.sql`;
}

/**
 * Splits a migration file into statements for one D1 batch. The format is stricter than wrangler's (see
 * CLAUDE.md): a statement ends with `;` at the end of a line, `--` comments take whole lines, and no
 * statement holds a `;` inside it, so migrations contain no triggers.
 */
function splitStatements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .split(/;\s*$/m)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

/** The names wrangler's ledger records as applied. */
async function readAppliedNames(db: D1Database): Promise<Set<string>> {
  await db.prepare(CREATE_LEDGER_SQL).run();
  const { results } = await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>();
  return new Set(results.map((row) => row.name));
}

/**
 * Applies every pending migration in order, each in its own batch with its ledger row. The ledger name is unique, so
 * that row is the lock: when another isolate gets there first, this batch rolls back and the run moves on, so a
 * migration never runs twice.
 */
async function applyPending(db: D1Database): Promise<void> {
  const appliedNames = await readAppliedNames(db);
  for (const migration of MIGRATIONS.filter((m) => !appliedNames.has(toFileName(m)))) {
    const record = db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(toFileName(migration));
    try {
      // One transaction: the schema change and its ledger row land together or not at all.
      await db.batch([...splitStatements(migration.sql).map((statement) => db.prepare(statement)), record]);
    } catch (error) {
      // Another isolate applied it first: our batch failed and rolled back. Anything else is real.
      if (!(await readAppliedNames(db)).has(toFileName(migration))) throw error;
    }
  }
}

/** Each database's migration run in this isolate, in flight or finished; absent after a failure. */
const migrationRuns = new WeakMap<D1Database, Promise<void>>();

/**
 * Brings the database up to date once per isolate: concurrent requests share one run, and a failed
 * run is forgotten so the next request tries again.
 */
export function ensureMigrated(db: D1Database): Promise<void> {
  let run = migrationRuns.get(db);
  if (!run) {
    const started = applyPending(db);
    migrationRuns.set(db, started);
    started.catch(() => {
      if (migrationRuns.get(db) === started) migrationRuns.delete(db);
    });
    run = started;
  }
  return run;
}
