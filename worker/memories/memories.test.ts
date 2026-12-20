// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// Saving, searching, updating and deleting memories through the MCP tools, as a signed-in client does.
import type { Client } from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../env";
import { createFakeEnv, type FakeEnv } from "../testing/fake-env";
import { createFakeNetwork, type FakeNetwork } from "../testing/fake-network";
import worker from "../index";
import { connectClient, connectMcp, withGitHubSignIn, withGoogleSignIn } from "../testing/sign-in";
import memoriesSql from "../../migrations/0001_memories.sql";
import searchSql from "../../migrations/0002_search.sql";

const NOW = Date.parse("2026-12-19T10:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

let network: FakeNetwork;
let env: FakeEnv;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  network = createFakeNetwork();
  vi.stubGlobal("fetch", network.fetch);
  env = withGitHubSignIn(createFakeEnv());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A client signed in as this email (added to the allowlist), through GitHub unless said otherwise. */
async function connect(email = "owner@example.com", provider: "github" | "google" = "github", onEnv: Env = env): Promise<Client> {
  if (!onEnv.ALLOWED_EMAILS.toLowerCase().includes(email.toLowerCase())) onEnv.ALLOWED_EMAILS += `,${email}`;
  const { accessToken } = await connectClient(onEnv, network, { provider, email });
  return connectMcp(onEnv, accessToken!);
}

/** Calls a tool: its parsed JSON answer, or the refusal text when it is a tool error. */
async function call<T = Record<string, unknown>>(client: Client, name: string, args: Record<string, unknown> = {}): Promise<{ isError: boolean; value: T; text: string }> {
  const result = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text: string }[] };
  const text = result.content[0]?.text ?? "";
  return { isError: result.isError === true, value: (result.isError ? null : JSON.parse(text)) as T, text };
}

/** Saves each text in turn, a minute apart, so they come back newest first in the reverse order; their ids in saving order. */
async function saveEach(client: Client, texts: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const text of texts) {
    ids.push((await call<{ id: string }>(client, "wishbox_save", { text })).value.id);
    vi.setSystemTime(Date.now() + 60_000);
  }
  return ids;
}

/** The texts the wishbox_search call answers, in order. */
async function searchTexts(client: Client, args: Record<string, unknown> = {}): Promise<string[]> {
  return (await call<{ items: { text: string }[] }>(client, "wishbox_search", args)).value.items.map((m) => m.text);
}

describe("wishbox_save", () => {
  it("answers only the new id and the saved time in UTC ISO 8601", async () => {
    const client = await connect();

    const { isError, value } = await call(client, "wishbox_save", { text: "Deploy with npm run deploy\nmore detail" });

    expect(isError).toBe(false);
    expect(value).toEqual({ id: expect.stringMatching(/^m_[a-z0-9]{8}$/), savedAt: "2026-12-19T10:00:00.000Z" });
  });

  it.each([
    ["10 KB and 1 byte", { text: "x".repeat(10 * 1024 + 1) }, "10 KB"],
    ["10 KB and 2 bytes of é", { text: "é".repeat(5 * 1024 + 1) }, "10 KB"],
    ["blank text", { text: "  \n " }, "empty"],
  ])("refuses %s, naming the limit", async (_label, args, limit) => {
    const client = await connect();

    const { isError, text } = await call(client, "wishbox_save", args);

    expect(isError).toBe(true);
    expect(text).toContain(limit);
    expect(await searchTexts(client)).toEqual([]);
  });

  it.each([{ title: "t" }, { tags: ["a"] }, { keep: "1y" }])("refuses the removed field %j", async (extra) => {
    const client = await connect();

    const { isError } = await call(client, "wishbox_save", { text: "a", ...extra });

    expect(isError).toBe(true);
    expect(await searchTexts(client)).toEqual([]);
  });

  it("accepts exactly 10 KB of text", async () => {
    const client = await connect();

    const { isError } = await call(client, "wishbox_save", { text: "x".repeat(10 * 1024) });

    expect(isError).toBe(false);
  });

  it("keeps it RETENTION_DAYS days after saving, and not a moment longer", async () => {
    const client = await connect();
    env.RETENTION_DAYS = "7";
    await saveEach(client, ["kept a week"]);

    vi.setSystemTime(NOW + 7 * DAY_MS - 1);
    const before = await searchTexts(await connect());
    vi.setSystemTime(NOW + 7 * DAY_MS);
    const after = await searchTexts(await connect());

    expect(before).toEqual(["kept a week"]);
    expect(after).toEqual([]);
  });

  it("falls back to 30 days when RETENTION_DAYS isn't a whole number from 1 to 365", async () => {
    const client = await connect();
    env.RETENTION_DAYS = "400";
    await saveEach(client, ["a"]);

    vi.setSystemTime(NOW + 30 * DAY_MS - 1);
    const before = await searchTexts(await connect());
    vi.setSystemTime(NOW + 30 * DAY_MS);
    const after = await searchTexts(await connect());

    expect(before).toEqual(["a"]);
    expect(after).toEqual([]);
  });

  it("sets the expiry when saving, so a later RETENTION_DAYS change leaves saved notes alone", async () => {
    const client = await connect();
    env.RETENTION_DAYS = "2";
    await saveEach(client, ["two days"]);
    env.RETENTION_DAYS = "30";

    vi.setSystemTime(NOW + 2 * DAY_MS);

    expect(await searchTexts(await connect())).toEqual([]);
  });
});

describe("wishbox_search without keywords (wishbox recent)", () => {
  it("answers the 5 newest, each exactly id, savedAt and text", async () => {
    const client = await connect();
    const ids = await saveEach(client, ["n0", "n1", "n2", "n3", "n4", "n5\nbody"]);

    const { value } = await call<{ items: unknown[] }>(client, "wishbox_search");

    expect(value.items).toHaveLength(5);
    expect(value.items[0]).toEqual({ id: ids[5], savedAt: "2026-12-19T10:05:00.000Z", text: "n5\nbody" });
    expect(await searchTexts(client)).toEqual(["n5\nbody", "n4", "n3", "n2", "n1"]);
  });

  it("answers as many as asked, lowering a limit above 50 to 50", async () => {
    const client = await connect();
    await saveEach(client, Array.from({ length: 55 }, (_, i) => `note ${i}`));

    expect(await searchTexts(client, { limit: 7 })).toEqual(Array.from({ length: 7 }, (_, i) => `note ${54 - i}`));
    expect(await searchTexts(client, { limit: 500 })).toHaveLength(50);
  });

  it("treats only blank keywords as none", async () => {
    const client = await connect();
    await saveEach(client, ["a", "b"]);

    expect(await searchTexts(client, { keywords: [" ", ""] })).toEqual(["b", "a"]);
  });
});

describe("wishbox_search with keywords", () => {
  it("finds notes containing any keyword, ranked by keywords matched, then newest", async () => {
    const client = await connect();
    await saveEach(client, ["deploy on friday", "unrelated", "friday lunch", "deploy notes", "rollback, deploy and friday"]);

    const texts = await searchTexts(client, { keywords: ["deploy", "friday", "rollback"] });

    expect(texts).toEqual(["rollback, deploy and friday", "deploy on friday", "deploy notes", "friday lunch"]);
  });

  it("counts a keyword given twice, in any ASCII case, once", async () => {
    const client = await connect();
    await saveEach(client, ["cat and dog", "cat cat"]);

    expect(await searchTexts(client, { keywords: ["cat", "CAT", " Cat ", "dog"] })).toEqual(["cat and dog", "cat cat"]);
  });

  it("ignores ASCII case and word boundaries", async () => {
    const client = await connect();
    await saveEach(client, ["We REDEPLOYED it", "other"]);

    expect(await searchTexts(client, { keywords: ["deploy"] })).toEqual(["We REDEPLOYED it"]);
  });

  it("finds a Chinese word inside a Chinese sentence", async () => {
    const client = await connect();
    await saveEach(client, ["我们明天部署新版本", "今天吃饭"]);

    expect(await searchTexts(client, { keywords: ["部署"] })).toEqual(["我们明天部署新版本"]);
  });

  it.each(["%", "_", "'", '"', "\\", "50%_off"])("matches %j literally", async (keyword) => {
    const client = await connect();
    await saveEach(client, ["plain words", "50%_off, it's \"quoted\" with a back\\slash"]);

    expect(await searchTexts(client, { keywords: [keyword] })).toEqual(["50%_off, it's \"quoted\" with a back\\slash"]);
  });

  it("returns 10 by default and lowers a limit above 50 to 50", async () => {
    const client = await connect();
    await saveEach(client, Array.from({ length: 55 }, (_, i) => `note ${i}`));

    expect(await searchTexts(client, { keywords: ["note"] })).toEqual(Array.from({ length: 10 }, (_, i) => `note ${54 - i}`));
    expect(await searchTexts(client, { keywords: ["note"], limit: 500 })).toHaveLength(50);
  });

  it("refuses more than 20 keywords", async () => {
    const client = await connect();

    const { isError, text } = await call(client, "wishbox_search", { keywords: Array.from({ length: 21 }, (_, i) => `k${i}`) });

    expect(isError).toBe(true);
    expect(text).toContain("20 keywords");
  });

  it("never finds a note past its expiry", async () => {
    const client = await connect();
    env.RETENTION_DAYS = "1";
    await saveEach(client, ["shared word, short"]);
    env.RETENTION_DAYS = "30";
    await saveEach(client, ["shared word, long"]);

    vi.setSystemTime(NOW + DAY_MS + 60_000);
    // Signed in again: the first client's token has also run out by now.
    const later = await connect();

    expect(await searchTexts(later, { keywords: ["shared"] })).toEqual(["shared word, long"]);
    expect(await searchTexts(later)).toEqual(["shared word, long"]);
  });
});

describe("wishbox_update", () => {
  it("replaces the text, keeps the id and moves savedAt to now", async () => {
    const [id, other] = await saveEach(await connect(), ["old words", "newer note"]);
    vi.setSystemTime(NOW + DAY_MS);
    const client = await connect();

    const updated = await call(client, "wishbox_update", { id, text: "new words" });

    expect(updated).toMatchObject({ isError: false, value: { id, savedAt: "2026-12-20T10:00:00.000Z" } });
    expect((await call<{ items: unknown[] }>(client, "wishbox_search")).value.items).toEqual([
      { id, savedAt: "2026-12-20T10:00:00.000Z", text: "new words" },
      { id: other, savedAt: "2026-12-19T10:01:00.000Z", text: "newer note" },
    ]);
    expect(await searchTexts(client, { keywords: ["old"] })).toEqual([]);
    expect(await searchTexts(client, { keywords: ["new words"] })).toEqual(["new words"]);
  });

  it("starts retention again, so an updated note outlives its first expiry", async () => {
    const [id] = await saveEach(await connect(), ["kept going"]);
    vi.setSystemTime(NOW + 20 * DAY_MS);
    await call(await connect(), "wishbox_update", { id, text: "kept going, still" });

    vi.setSystemTime(NOW + 49 * DAY_MS);
    const before = await searchTexts(await connect());
    vi.setSystemTime(NOW + 50 * DAY_MS);
    const after = await searchTexts(await connect());

    expect(before).toEqual(["kept going, still"]);
    expect(after).toEqual([]);
  });

  it.each([
    ["10 KB and 1 byte", "x".repeat(10 * 1024 + 1), "10 KB"],
    ["blank text", " \n ", "empty"],
  ])("refuses %s, leaving the note as it was", async (_label, text, limit) => {
    const client = await connect();
    const [id] = await saveEach(client, ["as it was"]);

    const refused = await call(client, "wishbox_update", { id, text });

    expect(refused.isError).toBe(true);
    expect(refused.text).toContain(limit);
    expect(await searchTexts(client)).toEqual(["as it was"]);
  });

  it("answers a missing, an expired and another email's id alike, changing nothing", async () => {
    const owner = await connect("owner@example.com");
    const other = await connect("other@example.com");
    env.RETENTION_DAYS = "1";
    const { value: expired } = await call<{ id: string }>(other, "wishbox_save", { text: "short-lived" });
    env.RETENTION_DAYS = "30";
    const { value: mine } = await call<{ id: string }>(owner, "wishbox_save", { text: "private words" });
    vi.setSystemTime(NOW + DAY_MS);
    const later = await connect("other@example.com");

    const answers = await Promise.all(["m_00000000", "not an id", expired.id, mine.id].map((id) => call(later, "wishbox_update", { id, text: "taken over" })));

    for (const refused of answers) expect(refused).toMatchObject({ isError: true, text: "Nothing in the wishbox has that id." });
    expect(await searchTexts(await connect("owner@example.com"))).toEqual(["private words"]);
    expect(await searchTexts(later)).toEqual([]);
  });
});

describe("wishbox_delete", () => {
  it("deletes the note: afterwards it can't be found or updated", async () => {
    const client = await connect();
    const [gone, kept] = await saveEach(client, ["deploy notes, old", "deploy notes, new"]);

    const deleted = await call(client, "wishbox_delete", { id: gone });
    const found = await call<{ items: { id: string }[] }>(client, "wishbox_search", { keywords: ["deploy"] });
    const updated = await call(client, "wishbox_update", { id: gone, text: "back" });

    expect(deleted).toMatchObject({ isError: false, value: { id: gone, deleted: true } });
    expect(found.value.items.map((m) => m.id)).toEqual([kept]);
    expect(updated.text).toBe("Nothing in the wishbox has that id.");
  });

  it("answers a missing id and another email's id alike, and leaves the other's note as it was", async () => {
    const owner = await connect("owner@example.com");
    const other = await connect("other@example.com");
    const { value: mine } = await call<{ id: string }>(owner, "wishbox_save", { text: "private words" });

    const missing = await call(other, "wishbox_delete", { id: "m_00000000" });
    const foreign = await call(other, "wishbox_delete", { id: mine.id });
    const found = await call<{ items: { id: string }[] }>(owner, "wishbox_search", { keywords: ["private"] });

    expect(missing).toMatchObject({ isError: true, text: "Nothing in the wishbox has that id." });
    expect(foreign).toMatchObject({ isError: true, text: "Nothing in the wishbox has that id." });
    expect(found.value.items.map((m) => m.id)).toEqual([mine.id]);
  });
});

/** Runs the scheduled handler as Cloudflare's 03:00 UTC cron does; what it logged. */
async function runDailyJob(): Promise<string[]> {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const cron = { cron: "0 3 * * *", scheduledTime: Date.now(), noRetry: () => {} } as unknown as ScheduledController;
  await worker.scheduled(cron, env);
  const lines = log.mock.calls.map((args) => args.join(" "));
  log.mockRestore();
  return lines;
}

describe("the daily job", () => {
  it("deletes every expired note, in batches, logs how many, and leaves the rest", async () => {
    const client = await connect();
    env.RETENTION_DAYS = "1";
    await saveEach(client, Array.from({ length: 120 }, (_, i) => `old note ${i}`));
    env.RETENTION_DAYS = "2";
    await saveEach(client, ["old note kept"]);

    vi.setSystemTime(NOW + DAY_MS + 3 * 60 * 60 * 1000);
    const first = await runDailyJob();
    const second = await runDailyJob();
    const later = await connect();

    expect(first).toEqual(["daily job: deleted 120 expired memories"]);
    expect(second).toEqual(["daily job: deleted 0 expired memories"]);
    expect(await searchTexts(later, { limit: 50 })).toEqual(["old note kept"]);
  });
});

describe("whose notes", () => {
  it("never finds another email's notes with the same words, recent or searched", async () => {
    const owner = await connect("owner@example.com");
    const other = await connect("other@example.com");
    const { value: mine } = await call<{ id: string }>(owner, "wishbox_save", { text: "same words" });
    const { value: theirs } = await call<{ id: string }>(other, "wishbox_save", { text: "same words" });

    const found = await call<{ items: { id: string }[] }>(other, "wishbox_search", { keywords: ["same"] });
    const recent = await call<{ items: { id: string }[] }>(other, "wishbox_search");

    expect(found.value.items.map((m) => m.id)).toEqual([theirs.id]);
    expect(recent.value.items.map((m) => m.id)).toEqual([theirs.id]);
    expect(mine.id).not.toBe(theirs.id);
  });

  it("shows the same notes to one email signed in with GitHub and with Google, whatever its case", async () => {
    withGoogleSignIn(env);
    const viaGitHub = await connect("owner@example.com", "github");
    const viaGoogle = await connect("Owner@Example.COM", "google");

    const { value: saved } = await call<{ id: string }>(viaGitHub, "wishbox_save", { text: "from GitHub" });
    const recent = await call<{ items: { id: string }[] }>(viaGoogle, "wishbox_search");

    expect(recent.value.items.map((m) => m.id)).toEqual([saved.id]);
  });
});

describe("upgrading a v1 database", () => {
  /** An env whose database is as a v1 deploy left it: migrations 1 and 2 applied, holding these v1 rows. */
  function createV1Env(rows: { id: string; email: string; title: string; text: string; tags: string[]; savedAt: number; expiresAt: number }[]): FakeEnv {
    const v1Env = withGitHubSignIn(createFakeEnv());
    // Seeded directly: v1's tools that wrote title and tags are gone, so no Worker request can make these rows any more.
    const db = v1Env.DB.sqlite;
    db.exec(memoriesSql);
    const insert = db.prepare("INSERT INTO memories (id, email, title, text, tags, saved_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const row of rows) insert.run(row.id, row.email, row.title, row.text, JSON.stringify(row.tags), row.savedAt, row.expiresAt);
    // Migration 2 indexes the rows already there, as it did on a real upgrade from its first version.
    db.exec(searchSql);
    db.exec("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)");
    db.exec("INSERT INTO d1_migrations (name) VALUES ('0001_memories.sql'), ('0002_search.sql')");
    return v1Env;
  }

  it("keeps every note's id, text, saved time and expiry, and finds them by search", async () => {
    env = createV1Env([
      { id: "m_aaaaaaaa", email: "owner@example.com", title: "Deploy", text: "Run the migrations first", tags: ["ops"], savedAt: NOW - DAY_MS, expiresAt: NOW + DAY_MS },
      { id: "m_bbbbbbbb", email: "owner@example.com", title: "Kept a year", text: "部署 checklist", tags: [], savedAt: NOW - 2 * DAY_MS, expiresAt: NOW + 300 * DAY_MS },
      { id: "m_cccccccc", email: "other@example.com", title: "Theirs", text: "Run elsewhere", tags: [], savedAt: NOW, expiresAt: NOW + DAY_MS },
    ]);
    const client = await connect();

    const recent = await call<{ items: unknown[] }>(client, "wishbox_search");
    const found = await searchTexts(client, { keywords: ["MIGRATIONS", "部署"] });
    vi.setSystemTime(NOW + DAY_MS);
    const afterFirstExpiry = await searchTexts(await connect());

    expect(recent.value.items).toEqual([
      { id: "m_aaaaaaaa", savedAt: "2026-12-18T10:00:00.000Z", text: "Run the migrations first" },
      { id: "m_bbbbbbbb", savedAt: "2026-12-17T10:00:00.000Z", text: "部署 checklist" },
    ]);
    expect(found).toEqual(["Run the migrations first", "部署 checklist"]);
    expect(afterFirstExpiry).toEqual(["部署 checklist"]);
  });

  it("updates and deletes a v1 note by its id", async () => {
    env = createV1Env([{ id: "m_aaaaaaaa", email: "owner@example.com", title: "t", text: "old", tags: ["x"], savedAt: NOW - DAY_MS, expiresAt: NOW + DAY_MS }]);
    const client = await connect();

    const updated = await call(client, "wishbox_update", { id: "m_aaaaaaaa", text: "new" });
    const recent = await searchTexts(client);
    const deleted = await call(client, "wishbox_delete", { id: "m_aaaaaaaa" });

    expect(updated).toMatchObject({ isError: false, value: { id: "m_aaaaaaaa", savedAt: "2026-12-19T10:00:00.000Z" } });
    expect(recent).toEqual(["new"]);
    expect(deleted.isError).toBe(false);
    expect(await searchTexts(client)).toEqual([]);
  });
});
