// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// Saving and listing memories through the MCP tools, as a signed-in client does.
import type { Client } from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../env";
import { createFakeEnv, type FakeEnv } from "../testing/fake-env";
import { createFakeNetwork, type FakeNetwork } from "../testing/fake-network";
import worker from "../index";
import { connectClient, connectMcp, withGitHubSignIn, withGoogleSignIn } from "../testing/sign-in";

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

/** Saves each in turn, a minute apart, so they list in the reverse order; their ids in saving order. */
async function saveEach(client: Client, items: { text: string; title?: string; tags?: string[]; keep?: string }[]): Promise<string[]> {
  const ids: string[] = [];
  for (const item of items) {
    ids.push((await call<{ id: string }>(client, "wishbox_save", item)).value.id);
    vi.setSystemTime(Date.now() + 60_000);
  }
  return ids;
}

describe("wishbox_save", () => {
  it("returns the new id, the title, and the saved and expiry times in UTC ISO 8601", async () => {
    const client = await connect();

    const { isError, value } = await call(client, "wishbox_save", { text: "Deploy with npm run deploy\nmore detail" });

    expect(isError).toBe(false);
    expect(value).toEqual({
      id: expect.stringMatching(/^m_[a-z0-9]{8}$/),
      title: "Deploy with npm run deploy",
      savedAt: "2026-12-19T10:00:00.000Z",
      expiresAt: "2027-01-18T10:00:00.000Z",
    });
  });

  it("uses the title given, and cuts a long first line to 100 characters", async () => {
    const client = await connect();

    const titled = await call(client, "wishbox_save", { text: "body", title: "My title" });
    const long = await call(client, "wishbox_save", { text: `${"é".repeat(120)}\nsecond line` });

    expect(titled.value.title).toBe("My title");
    expect(long.value.title).toBe("é".repeat(100));
  });

  it.each([
    [{ text: "x".repeat(10 * 1024 + 1) }, "10 KB"],
    [{ text: "é".repeat(5 * 1024 + 1) }, "10 KB"],
    [{ text: "  \n " }, "empty"],
    [{ text: "a", title: "t".repeat(101) }, "100 characters"],
    [{ text: "a", tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }, "10 tags"],
    [{ text: "a", tags: ["x".repeat(31)] }, "30 characters"],
    [{ text: "a", tags: ["one,two"] }, "comma"],
    [{ text: "a", keep: "13m" }, "1 year (365 days)"],
    [{ text: "a", keep: "2y" }, "1 year (365 days)"],
    [{ text: "a", keep: "366d" }, "1 year (365 days)"],
    [{ text: "a", keep: "0d" }, "at least 1 day"],
    [{ text: "a", keep: "soon" }, "d, w, m or y"],
  ])("refuses %j, naming the limit", async (args, limit) => {
    const client = await connect();

    const { isError, text } = await call(client, "wishbox_save", args);

    expect(isError).toBe(true);
    expect(text).toContain(limit);
    expect((await call(client, "wishbox_list")).value.items).toEqual([]);
  });

  it("accepts exactly 10 KB of text, 10 tags of 30 characters and a keep of 365 days", async () => {
    const client = await connect();

    const { isError } = await call(client, "wishbox_save", { text: "x".repeat(10 * 1024), tags: Array.from({ length: 10 }, (_, i) => `${i}`.padEnd(30, "x")), keep: "365d" });

    expect(isError).toBe(false);
  });

  it.each([
    ["7d", 7],
    ["2w", 14],
    ["3m", 90],
    ["1y", 365],
  ])("keeps it %s", async (keep, days) => {
    const client = await connect();

    const { value } = await call(client, "wishbox_save", { text: "a", keep });

    expect(value.expiresAt).toBe(new Date(NOW + days * DAY_MS).toISOString());
  });

  it("keeps it RETENTION_DAYS days without a keep, read on every call", async () => {
    const client = await connect();
    env.RETENTION_DAYS = "7";

    const { value } = await call(client, "wishbox_save", { text: "a" });

    expect(value.expiresAt).toBe("2026-12-26T10:00:00.000Z");
  });

  it("falls back to 30 days when RETENTION_DAYS isn't a whole number from 1 to 365", async () => {
    const client = await connect();
    env.RETENTION_DAYS = "400";

    const { value } = await call(client, "wishbox_save", { text: "a" });

    expect(value.expiresAt).toBe("2027-01-18T10:00:00.000Z");
  });
});

describe("wishbox_list", () => {
  /** Saves one memory a minute apart, so their order is known. */
  it("lists id, title, tags, saved and expiry times, newest first, without the text", async () => {
    const client = await connect();
    const [first, second] = await saveEach(client, [{ text: "first\nbody", tags: ["Deploy", " Ops "] }, { text: "second" }]);

    const { value } = await call(client, "wishbox_list");

    expect(value).toEqual({
      items: [
        { id: second, title: "second", tags: [], savedAt: "2026-12-19T10:01:00.000Z", expiresAt: "2027-01-18T10:01:00.000Z" },
        { id: first, title: "first", tags: ["deploy", "ops"], savedAt: "2026-12-19T10:00:00.000Z", expiresAt: "2027-01-18T10:00:00.000Z" },
      ],
      cursor: null,
    });
  });

  it("lists 20 by default and pages on with the cursor", async () => {
    const client = await connect();
    const ids = await saveEach(client, Array.from({ length: 25 }, (_, i) => ({ text: `note ${i}` })));
    const newestFirst = ids.toReversed();

    const first = await call<{ items: { id: string }[]; cursor: string | null }>(client, "wishbox_list");
    const second = await call<{ items: { id: string }[]; cursor: string | null }>(client, "wishbox_list", { cursor: first.value.cursor });

    expect(first.value.items.map((m) => m.id)).toEqual(newestFirst.slice(0, 20));
    expect(first.value.cursor).toEqual(expect.any(String));
    expect(second.value.items.map((m) => m.id)).toEqual(newestFirst.slice(20));
    expect(second.value.cursor).toBeNull();
  });

  it("pages through memories saved in the same millisecond without skipping or repeating", async () => {
    const client = await connect();
    for (let i = 0; i < 5; i++) await call(client, "wishbox_save", { text: `same ${i}` });

    const seen: string[] = [];
    let cursor: string | null | undefined;
    do {
      const { value } = await call<{ items: { id: string }[]; cursor: string | null }>(client, "wishbox_list", { limit: 2, ...(cursor ? { cursor } : {}) });
      seen.push(...value.items.map((m) => m.id));
      cursor = value.cursor;
    } while (cursor);

    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(5);
  });

  it("lowers a limit above 100 to 100", async () => {
    const client = await connect();
    await saveEach(client, Array.from({ length: 101 }, (_, i) => ({ text: `note ${i}` })));

    const { isError, value } = await call<{ items: unknown[]; cursor: string | null }>(client, "wishbox_list", { limit: 500 });

    expect(isError).toBe(false);
    expect(value.items).toHaveLength(100);
    expect(value.cursor).toEqual(expect.any(String));
  });

  it("refuses a cursor it didn't give", async () => {
    const client = await connect();

    const { isError, text } = await call(client, "wishbox_list", { cursor: "1' OR 1=1" });

    expect(isError).toBe(true);
    expect(text).toContain("cursor");
  });

  it("filters by tag, compared lowercase", async () => {
    const client = await connect();
    const [deploy] = await saveEach(client, [{ text: "a", tags: ["deploy"] }, { text: "b", tags: ["deployment"] }, { text: "c" }]);

    const { value } = await call<{ items: { id: string }[] }>(client, "wishbox_list", { tag: "Deploy" });

    expect(value.items.map((m) => m.id)).toEqual([deploy]);
  });

  it("opens one memory in full by its id", async () => {
    const client = await connect();
    const [id] = await saveEach(client, [{ text: "title line\nthe body", tags: ["ops"] }]);

    const { value } = await call(client, "wishbox_list", { id });

    expect(value).toEqual({ id, title: "title line", text: "title line\nthe body", tags: ["ops"], savedAt: "2026-12-19T10:00:00.000Z", expiresAt: "2027-01-18T10:00:00.000Z" });
  });

  it("answers a missing id with a tool error", async () => {
    const client = await connect();

    const { isError, text } = await call(client, "wishbox_list", { id: "m_00000000" });

    expect(isError).toBe(true);
    expect(text).toBe("Nothing in the wishbox has that id.");
  });

  it("never returns a memory past its expiry", async () => {
    const client = await connect();
    const [id] = await saveEach(client, [{ text: "short", keep: "1d" }, { text: "long" }]);

    vi.setSystemTime(NOW + DAY_MS);
    // Signed in again: the first client's token has also run out by now.
    const later = await connect();
    const listed = await call<{ items: { title: string }[] }>(later, "wishbox_list");
    const opened = await call(later, "wishbox_list", { id });

    expect(listed.value.items.map((m) => m.title)).toEqual(["long"]);
    expect(opened.text).toBe("Nothing in the wishbox has that id.");
  });
});

describe("wishbox_search", () => {
  it("finds a memory by a word in its text, with its full text and times", async () => {
    const client = await connect();
    const [id] = await saveEach(client, [{ text: "Deploy notes\nRun the migrations first", tags: ["ops"] }, { text: "unrelated" }]);

    const { isError, value } = await call<{ items: unknown[] }>(client, "wishbox_search", { words: "migrations" });

    expect(isError).toBe(false);
    expect(value.items).toEqual([
      {
        id,
        title: "Deploy notes",
        tags: ["ops"],
        text: "Deploy notes\nRun the migrations first",
        savedAt: "2026-12-19T10:00:00.000Z",
        expiresAt: "2027-01-18T10:00:00.000Z",
      },
    ]);
  });

  it("needs every word, each matching the start of a word in the title, text or tags", async () => {
    const client = await connect();
    await saveEach(client, [
      { text: "We deployed on Friday", title: "Release" },
      { text: "Friday lunch" },
      { text: "Nothing here", title: "Deployment checklist" },
      { text: "Rollback steps", tags: ["deploys"] },
      { text: "redeploy is not a word start" },
    ]);

    const both = await call<{ items: { text: string }[] }>(client, "wishbox_search", { words: "DEPLOY friday" });
    const one = await call<{ items: { text: string }[] }>(client, "wishbox_search", { words: "deploy" });

    expect(both.value.items.map((m) => m.text)).toEqual(["We deployed on Friday"]);
    expect(one.value.items.map((m) => m.text)).toEqual(["Rollback steps", "Nothing here", "We deployed on Friday"]);
  });

  it.each(['"a"', "NEAR(a b)", "title:x", "a OR b", "-x", "deploy*", "^start", "(a", "a'"])("treats search syntax in %j as plain words", async (words) => {
    const client = await connect();
    await saveEach(client, [{ text: "title x a b deploy start" }]);

    const { isError, value } = await call<{ items: unknown[] }>(client, "wishbox_search", { words });

    expect(isError).toBe(false);
    expect(Array.isArray(value.items)).toBe(true);
  });

  it("finds an OR in the words only as the word itself", async () => {
    const client = await connect();
    await saveEach(client, [{ text: "cats" }, { text: "dogs" }, { text: "cats or dogs" }]);

    const { value } = await call<{ items: { text: string }[] }>(client, "wishbox_search", { words: "cats OR dogs" });

    expect(value.items.map((m) => m.text)).toEqual(["cats or dogs"]);
  });

  it.each(["  ", "-", '- " ( \' ?'])("refuses %j, which has nothing to search for", async (words) => {
    const client = await connect();

    const { isError, text } = await call(client, "wishbox_search", { words });

    expect(isError).toBe(true);
    expect(text).toBe("Give at least one word to search for.");
  });

  it("skips words without a letter or digit", async () => {
    const client = await connect();
    await saveEach(client, [{ text: "deploy notes" }, { text: "other" }]);

    const { isError, value } = await call<{ items: { text: string }[] }>(client, "wishbox_search", { words: "deploy - ." });

    expect(isError).toBe(false);
    expect(value.items.map((m) => m.text)).toEqual(["deploy notes"]);
  });

  it("returns 10 by default, newest first, and lowers a limit above 50 to 50", async () => {
    const client = await connect();
    await saveEach(client, Array.from({ length: 55 }, (_, i) => ({ text: `note ${i}` })));

    const byDefault = await call<{ items: { text: string }[] }>(client, "wishbox_search", { words: "note" });
    const lowered = await call<{ items: unknown[] }>(client, "wishbox_search", { words: "note", limit: 500 });

    expect(byDefault.value.items.map((m) => m.text)).toEqual(Array.from({ length: 10 }, (_, i) => `note ${54 - i}`));
    expect(lowered.value.items).toHaveLength(50);
  });

  it("never finds a memory past its expiry", async () => {
    const client = await connect();
    await saveEach(client, [{ text: "shared word, short", keep: "1d" }, { text: "shared word, long" }]);

    vi.setSystemTime(NOW + DAY_MS);
    const later = await connect();
    const { value } = await call<{ items: { text: string }[] }>(later, "wishbox_search", { words: "shared" });

    expect(value.items.map((m) => m.text)).toEqual(["shared word, long"]);
  });
});

describe("wishbox_delete", () => {
  it("deletes the memory: afterwards it can't be listed, opened or found", async () => {
    const client = await connect();
    const [gone, kept] = await saveEach(client, [{ text: "deploy notes, old" }, { text: "deploy notes, new" }]);

    const deleted = await call(client, "wishbox_delete", { id: gone });
    const listed = await call<{ items: { id: string }[] }>(client, "wishbox_list");
    const opened = await call(client, "wishbox_list", { id: gone });
    const found = await call<{ items: { id: string }[] }>(client, "wishbox_search", { words: "deploy" });

    expect(deleted).toMatchObject({ isError: false, value: { id: gone, deleted: true } });
    expect(listed.value.items.map((m) => m.id)).toEqual([kept]);
    expect(opened.text).toBe("Nothing in the wishbox has that id.");
    expect(found.value.items.map((m) => m.id)).toEqual([kept]);
  });

  it("answers a missing id and another email's id alike, and leaves the other's memory as it was", async () => {
    const owner = await connect("owner@example.com");
    const other = await connect("other@example.com");
    const { value: mine } = await call<{ id: string }>(owner, "wishbox_save", { text: "private words" });

    const missing = await call(other, "wishbox_delete", { id: "m_00000000" });
    const foreign = await call(other, "wishbox_delete", { id: mine.id });
    const found = await call<{ items: { id: string }[] }>(owner, "wishbox_search", { words: "private" });

    expect(missing).toMatchObject({ isError: true, text: "Nothing in the wishbox has that id." });
    expect(foreign).toMatchObject({ isError: true, text: "Nothing in the wishbox has that id." });
    expect(found.value.items.map((m) => m.id)).toEqual([mine.id]);
  });
});

describe("the daily job", () => {
  /** Runs the scheduled handler as Cloudflare's 03:00 UTC cron does; what it logged. */
  async function runDailyJob(): Promise<string[]> {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const cron = { cron: "0 3 * * *", scheduledTime: Date.now(), noRetry: () => {} } as unknown as ScheduledController;
    await worker.scheduled(cron, env);
    const lines = log.mock.calls.map((args) => args.join(" "));
    log.mockRestore();
    return lines;
  }

  it("deletes every expired memory, in batches, logs how many, and leaves the rest", async () => {
    const client = await connect();
    await saveEach(client, [...Array.from({ length: 120 }, (_, i) => ({ text: `old note ${i}`, keep: "1d" })), { text: "old note kept", keep: "2d" }]);

    vi.setSystemTime(NOW + DAY_MS + 3 * 60 * 60 * 1000);
    const first = await runDailyJob();
    const second = await runDailyJob();
    const later = await connect();
    const listed = await call<{ items: { title: string }[] }>(later, "wishbox_list");
    const found = await call<{ items: { title: string }[] }>(later, "wishbox_search", { words: "old note" });

    expect(first).toEqual(["daily job: deleted 120 expired memories"]);
    expect(second).toEqual(["daily job: deleted 0 expired memories"]);
    expect(listed.value.items.map((m) => m.title)).toEqual(["old note kept"]);
    expect(found.value.items.map((m) => m.title)).toEqual(["old note kept"]);
  });
});

describe("whose memories", () => {
  it("never lists or opens another email's memories; their id answers like a missing one", async () => {
    const owner = await connect("owner@example.com");
    const other = await connect("other@example.com");
    const { value: mine } = await call<{ id: string }>(owner, "wishbox_save", { text: "same words", tags: ["shared"] });
    await call(other, "wishbox_save", { text: "same words", tags: ["shared"] });

    const listed = await call<{ items: { id: string }[] }>(other, "wishbox_list", { tag: "shared" });
    const opened = await call(other, "wishbox_list", { id: mine.id });

    expect(listed.value.items).toHaveLength(1);
    expect(listed.value.items[0]!.id).not.toBe(mine.id);
    expect(opened).toMatchObject({ isError: true, text: "Nothing in the wishbox has that id." });
  });

  it("never finds another email's memories with the same words", async () => {
    const owner = await connect("owner@example.com");
    const other = await connect("other@example.com");
    const { value: mine } = await call<{ id: string }>(owner, "wishbox_save", { text: "same words" });
    const { value: theirs } = await call<{ id: string }>(other, "wishbox_save", { text: "same words" });

    const found = await call<{ items: { id: string }[] }>(other, "wishbox_search", { words: "same words" });

    expect(found.value.items.map((m) => m.id)).toEqual([theirs.id]);
    expect(mine.id).not.toBe(theirs.id);
  });

  it("shows the same memories to one email signed in with GitHub and with Google, whatever its case", async () => {
    withGoogleSignIn(env);
    const viaGitHub = await connect("owner@example.com", "github");
    const viaGoogle = await connect("Owner@Example.COM", "google");

    const { value: saved } = await call<{ id: string }>(viaGitHub, "wishbox_save", { text: "from GitHub" });
    const listed = await call<{ items: { id: string }[] }>(viaGoogle, "wishbox_list");

    expect(listed.value.items.map((m) => m.id)).toEqual([saved.id]);
  });
});

