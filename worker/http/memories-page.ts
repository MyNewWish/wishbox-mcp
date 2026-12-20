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
import { deleteMemory, parseMemoryId, readMemory, saveMemory, searchMemories, updateMemory, type Memory, type MemoryId } from "../memories/memory-store";
import type { AppEnv } from "./app-env";
import { escapeHtml, renderPage } from "./pages";
import { requireSameOrigin } from "./same-origin";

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

/** The notices a redirect may ask the list to show, by the code in its address, so the address can't put its own text on the page. */
const NOTICES = { added: "Note saved.", updated: "Note updated.", deleted: "Note deleted." } as const;
type NoticeCode = keyof typeof NOTICES;

memoriesRoutes.get("/", (c) => {
  const code = c.req.query("notice") ?? "";
  const notice = Object.hasOwn(NOTICES, code) ? NOTICES[code as NoticeCode] : undefined;
  return renderMemoryList(c.env, c.get("email"), readView(c.req.query()), { notice });
});

memoriesRoutes.post("/", requireSameOrigin(), async (c) => {
  const form = await c.req.parseBody();
  const text = String(form.text ?? "");
  // A new note is the newest, so the list goes back to its first page.
  const view = { ...readView(form), offset: 0 };
  try {
    await saveMemory(c.env, c.get("email"), text);
  } catch (error) {
    if (!(error instanceof MemoryError)) throw error;
    return renderMemoryList(c.env, c.get("email"), view, { notice: error.message, status: 400, addText: text });
  }
  return c.redirect(buildListUrl(view, "added"), 303);
});

memoriesRoutes.get("/:id/edit", async (c) => {
  const view = readView(c.req.query());
  const memory = await readMemoryOrPage(c.env, c.get("email"), c.req.param("id"), view);
  if (memory instanceof Response) return memory;
  return renderEditPage(c.get("email"), memory.id, memory.text, view);
});

memoriesRoutes.post("/:id/edit", requireSameOrigin(), async (c) => {
  const form = await c.req.parseBody();
  const text = String(form.text ?? "");
  const view = readView(form);
  const memory = await readMemoryOrPage(c.env, c.get("email"), c.req.param("id"), view);
  if (memory instanceof Response) return memory;
  try {
    await updateMemory(c.env, c.get("email"), memory.id, text);
  } catch (error) {
    if (!(error instanceof MemoryError)) throw error;
    return renderEditPage(c.get("email"), memory.id, text, view, { notice: error.message, status: 400 });
  }
  return c.redirect(buildListUrl(view, "updated"), 303);
});

memoriesRoutes.get("/:id/delete", async (c) => {
  const view = readView(c.req.query());
  const memory = await readMemoryOrPage(c.env, c.get("email"), c.req.param("id"), view);
  if (memory instanceof Response) return memory;
  return renderMemoriesPage(
    c.get("email"),
    `<p>Delete &ldquo;<strong>${escapeHtml(readHeading(memory.text))}</strong>&rdquo;? This can't be undone.</p>
<form method="post" action="/memories/${memory.id}/delete">${renderViewInputs(view)}<p><button>Delete</button> <a href="${escapeHtml(buildListUrl(view))}">Cancel</a></p></form>`,
  );
});

memoriesRoutes.post("/:id/delete", requireSameOrigin(), async (c) => {
  const view = readView(await c.req.parseBody());
  try {
    await deleteMemory(c.env, c.get("email"), parseMemoryId(c.req.param("id")));
  } catch (error) {
    if (!(error instanceof MemoryError)) throw error;
    return renderMissingPage(c.get("email"), error, view);
  }
  return c.redirect(buildListUrl(view, "deleted"), 303);
});

/** The signed-in email's unexpired note with the id in this path, or the page saying the wishbox has none. */
async function readMemoryOrPage(env: Env, email: string, idText: string, view: ListView): Promise<Memory | Response> {
  try {
    return await readMemory(env, email, parseMemoryId(idText));
  } catch (error) {
    if (!(error instanceof MemoryError)) throw error;
    return renderMissingPage(email, error, view);
  }
}

/** The page saying the wishbox has no such note, worded as the store refused, with the way back to the list. */
function renderMissingPage(email: string, error: MemoryError, view: ListView): Response {
  return renderMemoriesPage(email, `<p><a href="${escapeHtml(buildListUrl(view))}">Back to the list</a></p>`, { notice: error.message, status: 404 });
}

/** The form editing a note's text, with Cancel back to the list as it was. */
function renderEditPage(email: string, id: MemoryId, text: string, view: ListView, options: PageOptions = {}): Response {
  return renderMemoriesPage(
    email,
    `<form method="post" action="/memories/${id}/edit">${renderViewInputs(view)}<p>${renderTextArea(text)}</p><p><button>Save changes</button> <a href="${escapeHtml(buildListUrl(view))}">Cancel</a></p></form>`,
    options,
  );
}

/** Which part of the list a browser is looking at, kept in its address: the keywords as typed and how many notes to skip. */
export interface ListView {
  keywordsText: string;
  offset: number;
}

/** The view in these query or form values; an offset that isn't a whole number is 0. */
function readView(values: Record<string, unknown>): ListView {
  const offsetText = String(values.offset ?? "");
  return { keywordsText: String(values.keywords ?? ""), offset: /^\d{1,9}$/.test(offsetText) ? Number(offsetText) : 0 };
}

/** The address of this part of the list, leaving out what is empty, with the notice to show there if any. */
export function buildListUrl(view: ListView, notice?: NoticeCode): string {
  return `/memories${buildViewQuery(view, notice)}`;
}

/** The query keeping this view, for the list and for the pages a note's links open from it. */
function buildViewQuery(view: ListView, notice?: NoticeCode): string {
  const query = new URLSearchParams();
  if (view.keywordsText) query.set("keywords", view.keywordsText);
  if (view.offset) query.set("offset", String(view.offset));
  if (notice) query.set("notice", notice);
  return query.size ? `?${query}` : "";
}

/** Hidden inputs carrying the view through a form post, so the answer goes back to the same list. */
function renderViewInputs(view: ListView): string {
  return `<input type="hidden" name="keywords" value="${escapeHtml(view.keywordsText)}"><input type="hidden" name="offset" value="${view.offset}">`;
}

/** A text box for a note's text; the newline after the tag keeps a leading newline of the text, which HTML drops. */
function renderTextArea(text: string): string {
  return `<textarea name="text" rows="6" cols="80" aria-label="Note text">\n${escapeHtml(text)}</textarea>`;
}

/** The list page for this view: the search box, then the newest notes or the best matches, a page at a time. */
export async function renderMemoryList(env: Env, email: string, view: ListView, options: ListOptions = {}): Promise<Response> {
  const addForm = `<form method="post" action="/memories">${renderViewInputs(view)}<p>${renderTextArea(options.addText ?? "")}</p><p><button>Save note</button></p></form>`;
  const searchForm = `${addForm}\n<form method="get" action="/memories"><p><input type="search" name="keywords" value="${escapeHtml(view.keywordsText)}" aria-label="Keywords, separated by spaces or commas"> <button>Search</button></p></form>`;
  // Keywords are split like `wishbox search`'s list: on spaces and commas, Chinese ones included.
  const keywords = view.keywordsText.split(/[\s,，、]+/).filter(Boolean);
  let items: Memory[];
  try {
    // shortcut: an offset shifts by one when a note is saved between pages; a (score, saved_at, id) cursor would not, if that ever matters.
    ({ items } = await searchMemories(env, email, { keywords, limit: PAGE_COUNT + 1, offset: view.offset }));
  } catch (error) {
    if (!(error instanceof MemoryError)) throw error;
    return renderMemoriesPage(email, searchForm, { notice: error.message, status: 400 });
  }
  const empty = keywords.length ? "<p>No notes contain any of these keywords.</p>" : "<p>Nothing saved yet.</p>";
  const list = items.length ? items.slice(0, PAGE_COUNT).map((memory) => renderMemory(memory, view, Date.now())).join("\n") : empty;
  // One more than a page was read, to know whether there is an Older page.
  const older = items.length > PAGE_COUNT ? `\n<p><a href="${escapeHtml(buildListUrl({ ...view, offset: view.offset + PAGE_COUNT }))}">Older</a></p>` : "";
  return renderMemoriesPage(email, `${searchForm}\n${list}${older}`, options);
}

/** A short line above the page's content, such as a change done or a refusal, and the status to answer with. */
export interface PageOptions {
  notice?: string;
  status?: number;
}

/** The list page's options: also the text to put back in the add form after a refusal. */
export interface ListOptions extends PageOptions {
  addText?: string;
}

/** One note: its heading and when it was last saved, opening to its full text and its Edit and Delete links, which keep the view. */
function renderMemory(memory: Memory, view: ListView, now: number): string {
  const viewQuery = escapeHtml(buildViewQuery(view));
  const savedAt = Date.parse(memory.savedAt);
  return `<details><summary><strong>${escapeHtml(readHeading(memory.text))}</strong> · ${describeAge(now - savedAt)} (<time datetime="${memory.savedAt}">${memory.savedAt.slice(0, 16).replace("T", " ")} UTC</time>)</summary>
<pre style="white-space:pre-wrap">${escapeHtml(memory.text)}</pre>
<p><a href="/memories/${memory.id}/edit${viewQuery}">Edit</a> · <a href="/memories/${memory.id}/delete${viewQuery}">Delete</a></p>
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
