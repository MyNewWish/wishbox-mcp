// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * /memories: the Notes page, the signed-in email's notes in the browser, through the same store as the MCP tools.
 * Every route needs the page session; every answer is no-store so Back after signing out shows nothing.
 */
import { Hono, type Context } from "hono";
import { getCookie } from "hono/cookie";
import { readSessionEmail, SESSION_COOKIE } from "../auth/page-session";
import { MemoryError, MissingMemoryError } from "../memories/memory-error";
import { cleanKeywords, deleteMemory, parseMemoryId, readMemory, saveMemory, searchMemories, updateMemory, type Memory } from "../memories/memory-store";
import type { AppEnv } from "./app-env";
import { escapeHtml, renderPage, renderSignedInHeader } from "./pages";
import { requireSameOrigin } from "./same-origin";

/** The Notes routes' types: the bindings, and the signed-in email every route can read. */
interface MemoriesEnv extends AppEnv {
  Variables: { email: string };
}

/** A request to one of the Notes routes, carrying the bindings and the signed-in email. */
type MemoriesContext = Context<MemoriesEnv>;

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

/** How many memories one page of the list shows. */
const PAGE_MEMORY_COUNT = 20;
/** The most characters of a note's first line shown as its heading. */
const HEADING_LENGTH = 100;

/** The notices a redirect may ask the list to show, by the code in its address, so the address can't put its own text on the page. */
const NOTICES = { added: "Note saved.", updated: "Note updated.", deleted: "Note deleted." } as const;
type NoticeCode = keyof typeof NOTICES;

memoriesRoutes.get("/", (c) => {
  const code = c.req.query("notice") ?? "";
  const notice = Object.hasOwn(NOTICES, code) ? NOTICES[code as NoticeCode] : undefined;
  return renderMemoryList(c, readView(c.req.query()), { notice });
});

memoriesRoutes.post("/", requireSameOrigin(), async (c) => {
  const form = await c.req.parseBody();
  const text = String(form.text ?? "");
  // A new note is the newest, so the list goes back to its first page.
  const view = { ...readView(form), offset: 0 };
  const saved = await catchRefusal(() => saveMemory(c.env, c.get("email"), text));
  if (saved instanceof MemoryError) return renderMemoryList(c, view, { notice: saved.message, status: 400, addText: text });
  return c.redirect(buildListUrl(view, "added"), 303);
});

memoriesRoutes.get("/:id/edit", async (c) => {
  const view = readView(c.req.query());
  const memory = await catchRefusal(() => readMemory(c.env, c.get("email"), parseMemoryId(c.req.param("id"))));
  if (memory instanceof MemoryError) return renderMissingPage(c, memory, view);
  return renderEditPage(c, memory, view);
});

memoriesRoutes.post("/:id/edit", requireSameOrigin(), async (c) => {
  const form = await c.req.parseBody();
  const memory = { id: c.req.param("id"), text: String(form.text ?? "") };
  const view = readView(form);
  // No read first: a note gone since its form opened gets the update's own refusal, answered like a missing one.
  const updated = await catchRefusal(() => updateMemory(c.env, c.get("email"), parseMemoryId(memory.id), memory.text));
  if (updated instanceof MissingMemoryError) return renderMissingPage(c, updated, view);
  if (updated instanceof MemoryError) return renderEditPage(c, memory, view, { notice: updated.message, status: 400 });
  return c.redirect(buildListUrl(view, "updated"), 303);
});

memoriesRoutes.get("/:id/delete", async (c) => {
  const view = readView(c.req.query());
  const memory = await catchRefusal(() => readMemory(c.env, c.get("email"), parseMemoryId(c.req.param("id"))));
  if (memory instanceof MemoryError) return renderMissingPage(c, memory, view);
  return renderNotesPage(
    c,
    `<p>Delete &ldquo;<strong>${escapeHtml(readHeading(memory.text))}</strong>&rdquo;? This can't be undone.</p>
<form method="post" action="/memories/${memory.id}/delete">${renderViewInputs(view)}<p><button>Delete</button> <a href="${escapeHtml(buildListUrl(view))}">Cancel</a></p></form>`,
  );
});

memoriesRoutes.post("/:id/delete", requireSameOrigin(), async (c) => {
  const view = readView(await c.req.parseBody());
  const deleted = await catchRefusal(() => deleteMemory(c.env, c.get("email"), parseMemoryId(c.req.param("id"))));
  if (deleted instanceof MemoryError) return renderMissingPage(c, deleted, view);
  return c.redirect(buildListUrl(view, "deleted"), 303);
});

/** What `run` answers, or the store's refusal as a value for the route to answer with a page; any other error still throws. */
async function catchRefusal<T>(run: () => Promise<T>): Promise<T | MemoryError> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof MemoryError) return error;
    throw error;
  }
}

/** The page saying the wishbox has no such note, worded as the store refused, with the way back to the list. */
function renderMissingPage(c: MemoriesContext, error: MemoryError, view: ListView): Response {
  return renderNotesPage(c, `<p><a href="${escapeHtml(buildListUrl(view))}">Back to the list</a></p>`, { notice: error.message, status: 404 });
}

/** The form editing a note's text, with Cancel back to the list as it was. The id is checked by the store before it reaches here. */
function renderEditPage(c: MemoriesContext, memory: { id: string; text: string }, view: ListView, options: { notice?: string; status?: number } = {}): Response {
  return renderNotesPage(
    c,
    `<form method="post" action="/memories/${memory.id}/edit">${renderViewInputs(view)}<p>${renderTextArea(memory.text)}</p><p><button>Save changes</button> <a href="${escapeHtml(buildListUrl(view))}">Cancel</a></p></form>`,
    options,
  );
}

/** Which part of the list a browser is looking at, kept in its address: the keywords as typed and how many notes to skip. */
interface ListView {
  keywordsText: string;
  offset: number;
}

/** The view in these query or form values; an offset that isn't a whole number is 0. */
function readView(values: Record<string, unknown>): ListView {
  const offsetText = String(values.offset ?? "");
  return { keywordsText: String(values.keywords ?? ""), offset: /^\d{1,9}$/.test(offsetText) ? Number(offsetText) : 0 };
}

/** The address of this part of the list, leaving out what is empty, with the notice to show there if any. */
function buildListUrl(view: ListView, notice?: NoticeCode): string {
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

/** The list page for this view: the add and search forms, then the newest notes or the best matches, a page at a time. */
async function renderMemoryList(c: MemoriesContext, view: ListView, options: { notice?: string; status?: number; addText?: string } = {}): Promise<Response> {
  const addForm = `<form method="post" action="/memories">${renderViewInputs(view)}<p>${renderTextArea(options.addText ?? "")}</p><p><button>Save note</button></p></form>`;
  const searchForm = `<form method="get" action="/memories"><p><input type="search" name="keywords" value="${escapeHtml(view.keywordsText)}" aria-label="Keywords, separated by spaces or commas"> <button>Search</button></p></form>`;
  const forms = `${addForm}\n${searchForm}`;
  // Keywords are split like `wishbox search`'s list: on spaces and commas, Chinese ones included. The store drops blanks.
  const keywords = view.keywordsText.split(/[\s,，、]+/);
  // shortcut: an offset shifts by one when a note is saved between pages; a (score, saved_at, id) cursor would not, if that ever matters.
  // One more than a page is read, to know whether there is an Older page.
  const found = await catchRefusal(() => searchMemories(c.env, c.get("email"), { keywords, limit: PAGE_MEMORY_COUNT + 1, offset: view.offset }));
  if (found instanceof MemoryError) return renderNotesPage(c, forms, { notice: found.message, status: 400 });
  const { items } = found;
  const empty = view.offset
    ? `<p>No more notes. <a href="${escapeHtml(buildListUrl({ ...view, offset: 0 }))}">Back to the first page</a></p>`
    : cleanKeywords(keywords).length
      ? "<p>No notes contain any of these keywords.</p>"
      : "<p>Nothing saved yet.</p>";
  const renderedAt = Date.now();
  const list = items.length ? items.slice(0, PAGE_MEMORY_COUNT).map((memory) => renderMemory(memory, view, renderedAt)).join("\n") : empty;
  const older = items.length > PAGE_MEMORY_COUNT ? `\n<p><a href="${escapeHtml(buildListUrl({ ...view, offset: view.offset + PAGE_MEMORY_COUNT }))}">Older</a></p>` : "";
  return renderNotesPage(c, `${forms}\n${list}${older}`, options);
}

/** One note: its heading and when it was last saved, opening to its full text and its Edit and Delete links, which keep the view. */
function renderMemory(memory: Memory, view: ListView, renderedAt: number): string {
  const viewQuery = escapeHtml(buildViewQuery(view));
  const savedAt = Date.parse(memory.savedAt);
  return `<details><summary><strong>${escapeHtml(readHeading(memory.text))}</strong> · ${describeAge(renderedAt - savedAt)} (<time datetime="${memory.savedAt}">${memory.savedAt.slice(0, 16).replace("T", " ")} UTC</time>)</summary>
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

/** The Notes page around `contentHtml`, which the caller has escaped, with who is signed in, the way back and a notice: a change done or a refusal. */
function renderNotesPage(c: MemoriesContext, contentHtml: string, options: { notice?: string; status?: number } = {}): Response {
  const notice = options.notice ? `\n<p role="status"><strong>${escapeHtml(options.notice)}</strong></p>` : "";
  const header = `${renderSignedInHeader(c.get("email"))}
<p><a href="/">Back to the connect guide</a></p>${notice}`;
  return renderPage("Notes", `${header}\n${contentHtml}`, options.status);
}
