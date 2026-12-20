// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * /memories: the signed-in email's notes in the browser, through the same store as the MCP tools. Every route needs
 * the page session; every answer is no-store so Back after signing out shows nothing.
 */
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { readSessionEmail, SESSION_COOKIE } from "../auth/page-session";
import type { Env } from "../env";
import { MemoryError } from "../memories/memory-error";
import { searchMemories, type Memory } from "../memories/memory-store";
import type { AppEnv } from "./app-env";
import { escapeHtml, renderPage } from "./pages";

/** The Memories routes' types: the bindings, and the signed-in email every route can read. */
export interface MemoriesEnv extends AppEnv {
  Variables: { email: string };
}

/** The /memories routes. */
export const memoriesRoutes = new Hono<MemoriesEnv>();

memoriesRoutes.use(async (c, next) => {
  const email = await readSessionEmail(c.env, getCookie(c, SESSION_COOKIE));
  if (email) {
    c.set("email", email);
    await next();
  } else {
    // Signed out: a GET goes to the root page to sign in; a form post is refused.
    c.res = c.req.method === "GET" ? c.redirect("/", 302) : renderPage("Signed out", '<p>Sign in on <a href="/">the wishbox page</a> first.</p>', 403);
  }
  c.res.headers.set("Cache-Control", "no-store");
});

/** How many notes one page lists. */
const PAGE_COUNT = 20;
/** The most characters of a note's first line shown as its heading. */
const HEADING_LENGTH = 100;

memoriesRoutes.get("/", (c) => {
  const offsetText = c.req.query("offset") ?? "";
  const view = { keywordsText: c.req.query("keywords") ?? "", offset: /^\d{1,9}$/.test(offsetText) ? Number(offsetText) : 0 };
  return renderMemoryList(c.env, c.get("email"), view);
});

/** Which part of the list a browser is looking at, kept in its address: the keywords as typed and how many notes to skip. */
export interface ListView {
  keywordsText: string;
  offset: number;
}

/** The address of this part of the list, leaving out what is empty. */
export function buildListUrl(view: ListView): string {
  const query = new URLSearchParams();
  if (view.keywordsText) query.set("keywords", view.keywordsText);
  if (view.offset) query.set("offset", String(view.offset));
  return query.size ? `/memories?${query}` : "/memories";
}

/** The list page for this view: the search box, then the newest notes or the best matches, a page at a time. */
export async function renderMemoryList(env: Env, email: string, view: ListView, options: PageOptions = {}): Promise<Response> {
  const searchForm = `<form method="get" action="/memories"><p><input type="search" name="keywords" value="${escapeHtml(view.keywordsText)}" aria-label="Keywords, separated by spaces or commas"> <button>Search</button></p></form>`;
  // Keywords are split like `wishbox search`'s list: on spaces and commas.
  const keywords = view.keywordsText.split(/[\s,]+/).filter(Boolean);
  let items: Memory[];
  try {
    // shortcut: an offset shifts by one when a note is saved between pages; a (score, saved_at, id) cursor would not, if that ever matters.
    ({ items } = await searchMemories(env, email, { keywords, limit: PAGE_COUNT + 1, offset: view.offset }));
  } catch (error) {
    if (!(error instanceof MemoryError)) throw error;
    return renderMemoriesPage(email, searchForm, { notice: error.message, status: 400 });
  }
  const empty = keywords.length ? "<p>No notes contain any of these keywords.</p>" : "<p>Nothing saved yet.</p>";
  const list = items.length ? items.slice(0, PAGE_COUNT).map((memory) => renderMemory(memory, Date.now())).join("\n") : empty;
  // One more than a page was read, to know whether there is an Older page.
  const older = items.length > PAGE_COUNT ? `\n<p><a href="${escapeHtml(buildListUrl({ ...view, offset: view.offset + PAGE_COUNT }))}">Older</a></p>` : "";
  return renderMemoriesPage(email, `${searchForm}\n${list}${older}`, options);
}

/** A short line above the page's content, such as a change done or a refusal, and the status to answer with. */
export interface PageOptions {
  notice?: string;
  status?: number;
}

/** One note: its heading and when it was last saved, opening to its full text. Edit and delete go after the text. */
function renderMemory(memory: Memory, now: number): string {
  const savedAt = Date.parse(memory.savedAt);
  return `<details><summary><strong>${escapeHtml(readHeading(memory.text))}</strong> · ${describeAge(now - savedAt)} (<time datetime="${memory.savedAt}">${memory.savedAt.slice(0, 16).replace("T", " ")} UTC</time>)</summary>
<pre style="white-space:pre-wrap">${escapeHtml(memory.text)}</pre>
</details>`;
}

/** A note's heading: its first non-blank line, cut to HEADING_LENGTH characters. Never stored. */
function readHeading(text: string): string {
  const line = text.split("\n").find((l) => l.trim()) ?? "";
  return Array.from(line.trim()).slice(0, HEADING_LENGTH).join("");
}

/** How long ago, in the largest whole unit: "just now", "1 minute ago", "3 days ago". */
function describeAge(ageMs: number): string {
  const minutes = Math.floor(ageMs / 60_000);
  const [count, unit] = minutes >= 1440 ? [Math.floor(minutes / 1440), "day"] : minutes >= 60 ? [Math.floor(minutes / 60), "hour"] : [minutes, "minute"];
  if (count < 1) return "just now";
  return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
}

/** The Memories page around `contentHtml`, which the caller has escaped, with who is signed in, the way back and the notice. */
export function renderMemoriesPage(email: string, contentHtml: string, options: PageOptions = {}): Response {
  const notice = options.notice ? `\n<p role="status"><strong>${escapeHtml(options.notice)}</strong></p>` : "";
  const header = `<form method="post" action="/auth/sign-out"><p>Signed in as ${escapeHtml(email)} <button>Sign out</button></p></form>
<p><a href="/">Back to the connect guide</a></p>${notice}`;
  return renderPage("Memories", `${header}\n${contentHtml}`, options.status);
}
