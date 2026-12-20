// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// The Notes page (/memories), as a signed-in browser sees it: recent notes, search, the date chips, Older, and adding, editing and deleting notes in place.
import type { Client } from "@modelcontextprotocol/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeEnv, type FakeEnv } from "../testing/fake-env";
import { createFakeNetwork, type FakeNetwork } from "../testing/fake-network";
import { connectClient, connectMcp, CookieJar, ORIGIN, send, signInToPage, withGitHubSignIn } from "../testing/sign-in";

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

/** A browser signed in to the page as this email (added to the allowlist). */
async function signIn(email = "owner@example.com"): Promise<CookieJar> {
  if (!env.ALLOWED_EMAILS.toLowerCase().includes(email)) env.ALLOWED_EMAILS += `,${email}`;
  return (await signInToPage(env, network, { provider: "github", email })).jar;
}

/** An MCP client signed in as this email (added to the allowlist). */
async function connect(email = "owner@example.com"): Promise<Client> {
  if (!env.ALLOWED_EMAILS.toLowerCase().includes(email)) env.ALLOWED_EMAILS += `,${email}`;
  const { accessToken } = await connectClient(env, network, { provider: "github", email });
  return connectMcp(env, accessToken!);
}

/** Saves each text through MCP in turn, a minute apart, so the last is the newest; their ids in saving order. */
async function saveEach(client: Client, texts: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const text of texts) {
    const result = (await client.callTool({ name: "wishbox_save", arguments: { text } })) as { content: { text: string }[] };
    ids.push((JSON.parse(result.content[0]!.text) as { id: string }).id);
    vi.setSystemTime(Date.now() + 60_000);
  }
  return ids;
}

/** The texts wishbox_search answers through MCP for these keywords, best match first. */
async function searchTexts(client: Client, keywords: string[]): Promise<string[]> {
  const result = (await client.callTool({ name: "wishbox_search", arguments: { keywords } })) as { content: { text: string }[] };
  return (JSON.parse(result.content[0]!.text) as { items: { text: string }[] }).items.map((m) => m.text);
}

/** Posts this form as the browser, from wishbox's own page unless another origin is given. */
function post(jar: CookieJar, path: string, fields: Record<string, string>, origin = ORIGIN): Promise<Response> {
  return send(env, path, {
    method: "POST",
    headers: { origin, cookie: jar.header(), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
}

/** The headings the page lists, in order. */
function readHeadings(html: string): string[] {
  return [...html.matchAll(/<h2 class="heading">(.*?)<\/h2>/g)].map((m) => m[1]!);
}

/** GETs this path as the browser. */
function view(jar: CookieJar, path = "/memories"): Promise<Response> {
  return send(env, path, { headers: { cookie: jar.header() } });
}

describe("reaching the Notes page", () => {
  it("is the home after sign-in, linking to Connect, and shows who is signed in with Sign out", async () => {
    const jar = await signIn();

    const response = await view(jar);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("<title>Notes · wishbox</title>");
    expect(html).toContain("<h1>Notes</h1>");
    // Page text says "notes", never "memory"; only addresses keep /memories.
    expect(html.replace(/<style>.*<\/style>/s, "").replace(/<[^>]*>/g, "")).not.toMatch(/memor(y|ies)/i);
    expect(html).toContain('<span class="email">owner@example.com</span>');
    expect(html).toContain('action="/auth/sign-out"');
    expect(html).toContain('<a href="/connect">Connect</a>');
  });

  it("sends a signed-out browser to the root page, never caching the answer", async () => {
    const response = await send(env, "/memories");

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("refuses a form posted signed out", async () => {
    const response = await send(env, "/memories", { method: "POST", headers: { origin: ORIGIN } });

    expect(response.status).toBe(403);
  });

  it("answers that wishbox isn't set up yet before a sign-in provider has its secrets", async () => {
    const response = await send(createFakeEnv(), "/memories");

    expect(response.status).toBe(503);
    expect(await response.text()).toContain("isn&#39;t set up yet");
  });

  it("signs out an email removed from the list on its next visit", async () => {
    const jar = await signIn();
    env.ALLOWED_EMAILS = "someone@example.com";

    const response = await view(jar);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
  });

  it("is never cached and runs no script", async () => {
    const response = await view(await signIn());
    const html = await response.text();

    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-security-policy")).not.toContain("script-src");
    expect(html).not.toContain("<script");
  });
});

describe("the list of notes", () => {
  it("says Nothing saved yet when there are no notes", async () => {
    const html = await (await view(await signIn())).text();

    expect(html).toContain("Nothing saved yet");
    expect(html).toContain("0 notes · each is deleted 30 days after it was last saved");
  });

  it("counts the notes and gives the retention with the current RETENTION_DAYS, or the days actually used when out of range", async () => {
    await saveEach(await connect(), ["One"]);
    const jar = await signIn();

    env.RETENTION_DAYS = "45";
    const one = await (await view(jar)).text();
    env.RETENTION_DAYS = "999";
    const outOfRange = await (await view(jar)).text();

    expect(one).toContain("1 note · each is deleted 45 days after it was last saved");
    expect(outOfRange).toContain("each is deleted 30 days after");
  });

  it("shows notes saved through MCP with their first line as heading and the rest of the text, newest first", async () => {
    await saveEach(await connect(), ["\n  Deploy steps\nnpm run deploy\n  then wait", "Second note"]);

    const html = await (await view(await signIn())).text();

    expect(readHeadings(html)).toEqual(["Second note", "Deploy steps"]);
    expect(html).toContain('<h2 class="heading">Deploy steps</h2>\n<p class="rest">npm run deploy\n  then wait</p>');
    expect(html).toContain("2 notes ·");
    expect(html).not.toContain("Nothing saved yet");
  });

  it("cuts a long first line to 100 characters, showing the remainder with the rest", async () => {
    await saveEach(await connect(), ["界".repeat(150)]);

    const html = await (await view(await signIn())).text();

    expect(readHeadings(html)).toEqual(["界".repeat(100)]);
    expect(html).toContain(`<p class="rest">${"界".repeat(50)}</p>`);
  });

  it("shows when each note was last saved as a phrase and the exact UTC time, its id, and no expiry", async () => {
    const [id] = await saveEach(await connect(), ["Old note"]);
    vi.setSystemTime(NOW + 3 * DAY_MS);

    const html = await (await view(await signIn())).text();

    expect(html).toContain('Saved 3 days ago · <time datetime="2026-12-19T10:00:00.000Z">2026-12-19 10:00 UTC</time>');
    expect(html).toContain(`<code class="id">${id}</code>`);
    expect(html).not.toMatch(/expir/i);
  });

  it("shows note text as text, never as HTML", async () => {
    await saveEach(await connect(), ['<script>alert("x")</script> & <b>bold</b>']);

    const html = await (await view(await signIn())).text();

    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>bold");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &lt;b&gt;bold&lt;/b&gt;");
  });

  it("never shows another email's notes or an expired one", async () => {
    await saveEach(await connect("other@example.com"), ["Other's note"]);
    await saveEach(await connect(), ["Old note"]);
    vi.setSystemTime(NOW + 31 * DAY_MS);
    await saveEach(await connect(), ["Fresh note"]);

    const html = await (await view(await signIn())).text();

    expect(readHeadings(html)).toEqual(["Fresh note"]);
  });
});

describe("Older", () => {
  it("lists 20 at a time, newest first, with Older until the last page", async () => {
    await saveEach(await connect(), Array.from({ length: 45 }, (_, i) => `Note ${i + 1}`));
    const jar = await signIn();

    const first = await (await view(jar)).text();
    const third = await (await view(jar, "/memories?offset=40")).text();

    expect(readHeadings(first)).toEqual(Array.from({ length: 20 }, (_, i) => `Note ${45 - i}`));
    expect(first).toContain('href="/memories?offset=20">Older notes</a>');
    expect(readHeadings(third)).toEqual(["Note 5", "Note 4", "Note 3", "Note 2", "Note 1"]);
    expect(third).not.toContain("Older notes");
  });

  it("says there are no more notes past the last page, linking back to the first", async () => {
    await saveEach(await connect(), ["Only note"]);
    const jar = await signIn();

    const html = await (await view(jar, "/memories?offset=40")).text();

    expect(readHeadings(html)).toEqual([]);
    expect(html).toContain("No more notes.");
    expect(html).toContain('<a href="/memories">Back to the first page</a>');
    expect(html).not.toContain("Nothing saved yet");
  });

  it("shows the newest for an offset that isn't a whole number", async () => {
    await saveEach(await connect(), ["Only note"]);
    const jar = await signIn();

    for (const offset of ["-5", "abc", "1.5e3"]) expect(readHeadings(await (await view(jar, `/memories?offset=${offset}`)).text())).toEqual(["Only note"]);
  });
});

describe("the search box", () => {
  it("finds notes containing any keyword split on spaces and commas, best match first, keeping the keywords in the box", async () => {
    await saveEach(await connect(), ["deploy only", "Deploy with wrangler", "about cats", "部署到生产环境"]);

    const html = await (await view(await signIn(), `/memories?${new URLSearchParams({ keywords: "deploy,wrangler  部署" })}`)).text();

    expect(readHeadings(html)).toEqual(["Deploy with wrangler", "部署到生产环境", "deploy only"]);
    expect(html).toMatch(/<form [^>]*method="get" action="\/memories"[^>]*>.*name="keywords" value="deploy,wrangler  部署"/s);
  });

  it("also splits keywords on the Chinese commas ， and 、", async () => {
    await saveEach(await connect(), ["关于部署", "关于猫", "关于狗", "其他"]);

    const html = await (await view(await signIn(), `/memories?${new URLSearchParams({ keywords: "部署，猫、狗" })}`)).text();

    expect(readHeadings(html)).toEqual(["关于狗", "关于猫", "关于部署"]);
  });

  it("shows the newest for empty keywords, and says when nothing matches", async () => {
    await saveEach(await connect(), ["First", "Second"]);
    const jar = await signIn();

    const empty = await (await view(jar, "/memories?keywords=+,+")).text();
    const none = await (await view(jar, "/memories?keywords=zebra")).text();

    expect(readHeadings(empty)).toEqual(["Second", "First"]);
    expect(none).toContain("No notes contain any of these keywords.");
    expect(none).not.toContain("Nothing saved yet");
  });

  it("keeps the keywords in the Older link", async () => {
    await saveEach(await connect(), Array.from({ length: 25 }, (_, i) => `match ${i + 1}`));
    const jar = await signIn();

    const first = await (await view(jar, "/memories?keywords=match")).text();
    const second = await (await view(jar, "/memories?keywords=match&offset=20")).text();

    expect(first).toContain('href="/memories?keywords=match&amp;offset=20">Older notes</a>');
    expect(readHeadings(second)).toEqual(["match 5", "match 4", "match 3", "match 2", "match 1"]);
    expect(second).toContain('value="match"');
  });

  it("refuses more than 20 keywords with the store's reason, and escapes what was typed", async () => {
    const keywords = Array.from({ length: 21 }, (_, i) => `"k${i}"`).join(" ");

    const response = await view(await signIn(), `/memories?${new URLSearchParams({ keywords })}`);
    const html = await response.text();

    expect(response.status).toBe(400);
    expect(html).toContain("At most 20 keywords.");
    expect(html).toContain('value="&quot;k0&quot;');
  });
});

describe("adding a note", () => {
  it("opens the add form in place from + New note, with Cancel back to the same list", async () => {
    const jar = await signIn();

    const list = await (await view(jar, "/memories?keywords=deploy")).text();
    const html = await (await view(jar, "/memories?keywords=deploy&new=1")).text();

    expect(list).toContain('<a class="button primary" href="/memories?keywords=deploy&amp;new=1">+ New note</a>');
    expect(list).not.toContain('<form method="post" action="/memories">');
    expect(html).toContain('<form method="post" action="/memories">');
    expect(html).toContain('<textarea name="text"');
    expect(html).toContain('<a class="button" href="/memories?keywords=deploy">Cancel</a>');
  });

  it("saves the text, then goes back to the list with the new note first and a notice", async () => {
    await saveEach(await connect(), ["Older note"]);
    const jar = await signIn();

    const response = await post(jar, "/memories", { text: "New note\nwith detail" });
    const location = response.headers.get("location")!;
    const html = await (await view(jar, location)).text();

    expect(response.status).toBe(303);
    expect(readHeadings(html)).toEqual(["New note", "Older note"]);
    expect(html).toContain('<p class="notice" role="status">Note saved.</p>');
  });

  it("keeps the keywords the list was showing", async () => {
    const response = await post(await signIn(), "/memories", { text: "deploy note", keywords: "deploy", offset: "20" });

    expect(response.headers.get("location")).toBe("/memories?keywords=deploy&notice=added");
  });

  it("shows only the notices it knows, never text from the address", async () => {
    const html = await (await view(await signIn(), "/memories?notice=%3Cb%3Ehi")).text();

    expect(html).not.toContain('class="notice');
  });

  it("refuses empty or too long text with the reason, keeping what was typed", async () => {
    const jar = await signIn();

    const empty = await post(jar, "/memories", { text: "  \n " });
    const long = await post(jar, "/memories", { text: `<b>${"x".repeat(10 * 1024)}` });
    const longHtml = await long.text();

    expect(empty.status).toBe(400);
    expect(await empty.text()).toContain("The text is empty.");
    expect(long.status).toBe(400);
    expect(longHtml).toContain("The text is over the 10 KB limit (10240 bytes).");
    expect(longHtml).toContain(`&lt;b&gt;${"x".repeat(10 * 1024)}</textarea>`);
    expect(readHeadings(await (await view(jar)).text())).toEqual([]);
  });

  it("refuses a post from another site and saves nothing", async () => {
    const jar = await signIn();

    const response = await post(jar, "/memories", { text: "Sneaky" }, "https://evil.example");

    expect(response.status).toBe(403);
    expect(readHeadings(await (await view(jar)).text())).toEqual([]);
  });

  it("refuses a post signed out", async () => {
    const response = await post(new CookieJar(), "/memories", { text: "Sneaky" });

    expect(response.status).toBe(403);
  });

  it("is found by wishbox_search through MCP", async () => {
    await post(await signIn(), "/memories", { text: "Added on the page" });

    expect(await searchTexts(await connect(), ["page"])).toEqual(["Added on the page"]);
  });
});

describe("editing a note", () => {
  it("opens in place in the list into a form holding the note's text, with Cancel back to the same list", async () => {
    const [id, otherId] = await saveEach(await connect(), ["\nDeploy steps & <notes>", "Deploy other"]);
    const jar = await signIn();

    const list = await (await view(jar, "/memories?keywords=deploy")).text();
    const response = await view(jar, `/memories?keywords=deploy&edit=${id}`);
    const html = await response.text();

    expect(list).toContain(`href="/memories?keywords=deploy&amp;edit=${id}">Edit</a>`);
    expect(response.status).toBe(200);
    expect(html).toContain(`<form method="post" action="/memories/${id}/edit">`);
    expect(html).toContain(">\n\nDeploy steps &amp; &lt;notes&gt;</textarea>");
    expect(html).toContain("Saving restarts its 30 days.");
    expect(html).toContain('<a class="button" href="/memories?keywords=deploy">Cancel</a>');
    // The other note stays as it was, and the edited one has no heading of its own while open.
    expect(readHeadings(html)).toEqual(["Deploy other"]);
    expect(html).toContain(`edit=${otherId}`);
  });

  it("opens a note that isn't on this page of the list at its top", async () => {
    const [id] = await saveEach(await connect(), ["Not a match"]);

    const html = await (await view(await signIn(), `/memories?keywords=zebra&edit=${id}`)).text();

    expect(html).toContain(`<form method="post" action="/memories/${id}/edit">`);
    expect(html).not.toContain("No notes contain any of these keywords.");
  });

  it("saves the new text on the same note, restarting its retention, and goes back to the list with a notice", async () => {
    const client = await connect();
    const [id] = await saveEach(client, ["Old text"]);
    vi.setSystemTime(NOW + 20 * DAY_MS);
    const jar = await signIn();

    const response = await post(jar, `/memories/${id}/edit`, { text: "New text", keywords: "text", offset: "0" });
    vi.setSystemTime(NOW + 40 * DAY_MS);
    // Past the note's first expiry; the page session lasts a week, so sign in again.
    const html = await (await view(await signIn(), response.headers.get("location")!)).text();

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/memories?keywords=text&notice=updated");
    expect(readHeadings(html)).toEqual(["New text"]);
    expect(html).toContain("20 days ago");
    expect(html).toContain('<p class="notice" role="status">Note updated.</p>');
    expect(html).toContain(`edit=${id}`);
  });

  it("is found by its new text through MCP, not its old", async () => {
    const [id] = await saveEach(await connect(), ["Old wording"]);
    await post(await signIn(), `/memories/${id}/edit`, { text: "New phrasing" });

    const client = await connect();
    expect(await searchTexts(client, ["phrasing"])).toEqual(["New phrasing"]);
    expect(await searchTexts(client, ["wording"])).toEqual([]);
  });

  it("refuses empty or too long text with the reason, keeping what was typed", async () => {
    const [id] = await saveEach(await connect(), ["Keep me"]);
    const jar = await signIn();

    const response = await post(jar, `/memories/${id}/edit`, { text: "  " });
    const long = await post(jar, `/memories/${id}/edit`, { text: "y".repeat(10 * 1024 + 1) });

    expect(response.status).toBe(400);
    expect(await response.text()).toContain("The text is empty.");
    expect(await long.text()).toContain(`${"y".repeat(10 * 1024 + 1)}</textarea>`);
    expect(readHeadings(await (await view(jar)).text())).toEqual(["Keep me"]);
  });

  it("answers another email's, a missing, an expired and a malformed id alike", async () => {
    const [expiredId] = await saveEach(await connect(), ["Old note"]);
    vi.setSystemTime(NOW + 31 * DAY_MS);
    const [othersId] = await saveEach(await connect("other@example.com"), ["Other's note"]);
    const jar = await signIn();

    for (const id of [othersId, expiredId, "m_zzzzzzzz", "nope"]) {
      const page = await view(jar, `/memories?edit=${id}`);
      const posted = await post(jar, `/memories/${id}/edit`, { text: "Mine now" });
      expect(page.status).toBe(404);
      expect(await page.text()).toContain("Nothing in the wishbox has that id.");
      expect(posted.status).toBe(404);
      expect(await posted.text()).toContain("Nothing in the wishbox has that id.");
    }
    expect(await searchTexts(await connect("other@example.com"), ["note"])).toEqual(["Other's note"]);
  });

  it("answers a note deleted after its form was opened like a missing one", async () => {
    const client = await connect();
    const [id] = await saveEach(client, ["Short-lived"]);
    const jar = await signIn();

    expect((await view(jar, `/memories?edit=${id}`)).status).toBe(200);
    await client.callTool({ name: "wishbox_delete", arguments: { id } });
    const posted = await post(jar, `/memories/${id}/edit`, { text: "Too late" });

    expect(posted.status).toBe(404);
    expect(await posted.text()).toContain("Nothing in the wishbox has that id.");
    expect(await searchTexts(client, ["Too late"])).toEqual([]);
  });

  it("refuses a post from another site or signed out, changing nothing", async () => {
    const [id] = await saveEach(await connect(), ["Keep me"]);
    const jar = await signIn();

    const crossSite = await post(jar, `/memories/${id}/edit`, { text: "Sneaky" }, "https://evil.example");
    const signedOut = await post(new CookieJar(), `/memories/${id}/edit`, { text: "Sneaky" });

    expect(crossSite.status).toBe(403);
    expect(signedOut.status).toBe(403);
    expect(readHeadings(await (await view(jar)).text())).toEqual(["Keep me"]);
  });
});

describe("deleting a note", () => {
  it("asks first in a red row in place, naming the note's first line, with Cancel back to the same list", async () => {
    const [id] = await saveEach(await connect(), ["\n<Deploy> steps\nmore"]);
    const jar = await signIn();

    const list = await (await view(jar, "/memories?keywords=deploy")).text();
    const html = await (await view(jar, `/memories?keywords=deploy&delete=${id}`)).text();

    expect(list).toContain(`href="/memories?keywords=deploy&amp;delete=${id}">Delete</a>`);
    expect(html).toContain('<div class="confirm" role="alert"><p>Delete “&lt;Deploy&gt; steps”? This can\'t be undone.</p>');
    expect(html).toContain(`<form method="post" action="/memories/${id}/delete">`);
    expect(html).toContain('<a class="button" href="/memories?keywords=deploy">Cancel</a>');
    expect(readHeadings(await (await view(jar)).text())).toEqual(["&lt;Deploy&gt; steps"]);
  });

  it("deletes for good once confirmed, going back to the list with a notice, and MCP no longer finds it", async () => {
    const [id] = await saveEach(await connect(), ["Gone soon", "Stays"]);
    const jar = await signIn();

    const response = await post(jar, `/memories/${id}/delete`, { keywords: "s", offset: "0" });
    const html = await (await view(jar, response.headers.get("location")!)).text();

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/memories?keywords=s&notice=deleted");
    expect(readHeadings(html)).toEqual(["Stays"]);
    expect(html).toContain('<p class="notice" role="status">Note deleted.</p>');
    expect(await searchTexts(await connect(), ["Gone"])).toEqual([]);
  });

  it("answers another email's, a missing and a malformed id alike", async () => {
    const [othersId] = await saveEach(await connect("other@example.com"), ["Other's note"]);
    const jar = await signIn();

    for (const id of [othersId, "m_zzzzzzzz", "nope"]) {
      const page = await view(jar, `/memories?delete=${id}`);
      const posted = await post(jar, `/memories/${id}/delete`, {});
      expect(page.status).toBe(404);
      expect(await page.text()).toContain("Nothing in the wishbox has that id.");
      expect(posted.status).toBe(404);
      expect(await posted.text()).toContain("Nothing in the wishbox has that id.");
    }
    expect(await searchTexts(await connect("other@example.com"), ["note"])).toEqual(["Other's note"]);
  });

  it("refuses a post from another site or signed out, deleting nothing", async () => {
    const [id] = await saveEach(await connect(), ["Keep me"]);
    const jar = await signIn();

    const crossSite = await post(jar, `/memories/${id}/delete`, {}, "https://evil.example");
    const signedOut = await post(new CookieJar(), `/memories/${id}/delete`, {});

    expect(crossSite.status).toBe(403);
    expect(signedOut.status).toBe(403);
    expect(readHeadings(await (await view(jar)).text())).toEqual(["Keep me"]);
  });
});

describe("the date chips", () => {
  /** Saves one note this many days before NOW, so the chips have something to tell apart. */
  async function saveDaysAgo(client: Client, entries: [string, number][]): Promise<void> {
    for (const [text, days] of entries) {
      vi.setSystemTime(NOW - days * DAY_MS);
      await saveEach(client, [text]);
    }
    vi.setSystemTime(NOW);
  }

  it("filters by when each note was last saved: today (UTC), the past 7 days, the past 30 days, or any time", async () => {
    env.RETENTION_DAYS = "365";
    await saveDaysAgo(await connect(), [["Forty days", 40], ["Ten days", 10], ["Three days", 3], ["Yesterday", 0.5], ["This morning", 0.25]]);
    const jar = await signIn();
    const headings = async (saved: string) => readHeadings(await (await view(jar, `/memories?saved=${saved}`)).text());

    expect(await headings("today")).toEqual(["This morning"]);
    expect(await headings("7d")).toEqual(["This morning", "Yesterday", "Three days"]);
    expect(await headings("30d")).toEqual(["This morning", "Yesterday", "Three days", "Ten days"]);
    expect(await headings("any")).toHaveLength(5);
    expect(await headings("<b>")).toHaveLength(5);
  });

  it("are links keeping the keywords, the chosen one marked, and the search form, Older and the forms keep the choice", async () => {
    await saveEach(await connect(), Array.from({ length: 25 }, (_, i) => `match ${i + 1}`));
    const jar = await signIn();

    const html = await (await view(jar, "/memories?keywords=match&saved=7d")).text();

    expect(html).toContain('<a class="chip" href="/memories?keywords=match">Any time</a>');
    expect(html).toContain('<a class="chip" href="/memories?keywords=match&amp;saved=today">Today</a>');
    expect(html).toContain('<a class="chip" href="/memories?keywords=match&amp;saved=7d" aria-current="true">Past 7 days</a>');
    expect(html).toContain('<a class="chip" href="/memories?keywords=match&amp;saved=30d">Past 30 days</a>');
    expect(html).toMatch(/<form [^>]*method="get"[^>]*>.*<input type="hidden" name="saved" value="7d">/s);
    expect(html).toContain('href="/memories?keywords=match&amp;saved=7d&amp;offset=20">Older notes</a>');
    expect(html).toContain('href="/memories?keywords=match&amp;saved=7d&amp;new=1">+ New note</a>');
  });

  it("go back to the list with the same choice after a change", async () => {
    const response = await post(await signIn(), "/memories", { text: "dated", saved: "30d", keywords: "x" });

    expect(response.headers.get("location")).toBe("/memories?keywords=x&saved=30d&notice=added");
  });

  it("leave the MCP tools unchanged", async () => {
    env.RETENTION_DAYS = "365";
    const client = await connect();
    await saveDaysAgo(client, [["Old match", 40], ["New match", 0]]);

    expect(await searchTexts(client, ["match"])).toEqual(["New match", "Old match"]);
  });
});
