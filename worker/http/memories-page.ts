// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * /memories: the Notes page, the signed-in email's notes in the browser, through the same store as the MCP tools.
 * Adding, editing and the delete question open in place, by the address (`?new=1`, `?edit=<id>`, `?delete=<id>`), so
 * the page needs no script. Every route needs the page session.
 */
import { Hono, type Context } from "hono";
import { MemoryError, MissingMemoryError } from "../memories/memory-error";
import { cleanKeywords, countMemories, deleteMemory, parseMemoryId, readMemory, saveMemory, searchMemories, updateMemory, type Memory } from "../memories/memory-store";
import { readRetentionDays } from "../memories/retention";
import { escapeHtml, renderSignedInPage } from "./pages";
import { requirePageSession, type SignedInEnv } from "./require-page-session";
import { requireSameOrigin } from "./same-origin";

/** A request to one of the Notes routes, carrying the bindings and the signed-in email. */
type MemoriesContext = Context<SignedInEnv>;

/** The /memories routes. */
export const memoriesRoutes = new Hono<SignedInEnv>();

memoriesRoutes.use(requirePageSession());

/** How many memories one page of the list shows. */
const PAGE_MEMORY_COUNT = 20;
/** The most characters of a note's first line shown as its heading. */
const HEADING_LENGTH = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The notices a redirect may ask the list to show, by the code in its address, so the address can't put its own text on the page. */
const NOTICES = { added: "Note saved.", updated: "Note updated.", deleted: "Note deleted." } as const;
type NoticeCode = keyof typeof NOTICES;

/** The date chips' choices, by their value in `saved=`; leaving it out is Any time. */
const SAVED_RANGES = ["today", "7d", "30d"] as const;
type SavedRange = (typeof SAVED_RANGES)[number];
const SAVED_RANGE_LABELS: Record<SavedRange, string> = { today: "Today", "7d": "Past 7 days", "30d": "Past 30 days" };

/** The note opened in place in the list: its editor (holding `text`, maybe as typed) or the question before deleting it. */
interface OpenMemory {
  id: string;
  text: string;
  isDeleting: boolean;
}

memoriesRoutes.get("/", async (c) => {
  const query = c.req.query();
  const code = query.notice ?? "";
  const notice = Object.hasOwn(NOTICES, code) ? NOTICES[code as NoticeCode] : undefined;
  const view = readView(query);
  const openId = query.edit || query.delete;
  let open: OpenMemory | undefined;
  if (openId) {
    const memory = await catchRefusal(() => readMemory(c.env, c.get("email"), parseMemoryId(openId)));
    if (memory instanceof MemoryError) return renderMissingPage(c, memory, view);
    open = { id: memory.id, text: memory.text, isDeleting: !query.edit };
  }
  return renderMemoryList(c, view, { notice, open, isAdding: query.new !== undefined });
});

memoriesRoutes.post("/", requireSameOrigin(), async (c) => {
  const form = await c.req.parseBody();
  const text = String(form.text ?? "");
  // A new note is the newest, so the list goes back to its first page.
  const view = { ...readView(form), offset: 0 };
  const saved = await catchRefusal(() => saveMemory(c.env, c.get("email"), text));
  if (saved instanceof MemoryError) return renderMemoryList(c, view, { notice: saved.message, status: 400, isAdding: true, addText: text });
  return c.redirect(buildListUrl(view, { notice: "added" }), 303);
});

memoriesRoutes.post("/:id/edit", requireSameOrigin(), async (c) => {
  const form = await c.req.parseBody();
  const open = { id: c.req.param("id"), text: String(form.text ?? ""), isDeleting: false };
  const view = readView(form);
  // No read first: a note gone since its form opened gets the update's own refusal, answered like a missing one.
  const updated = await catchRefusal(() => updateMemory(c.env, c.get("email"), parseMemoryId(open.id), open.text));
  if (updated instanceof MissingMemoryError) return renderMissingPage(c, updated, view);
  if (updated instanceof MemoryError) return renderMemoryList(c, view, { notice: updated.message, status: 400, open });
  return c.redirect(buildListUrl(view, { notice: "updated" }), 303);
});

memoriesRoutes.post("/:id/delete", requireSameOrigin(), async (c) => {
  const view = readView(await c.req.parseBody());
  const deleted = await catchRefusal(() => deleteMemory(c.env, c.get("email"), parseMemoryId(c.req.param("id"))));
  if (deleted instanceof MemoryError) return renderMissingPage(c, deleted, view);
  return c.redirect(buildListUrl(view, { notice: "deleted" }), 303);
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
  return renderNotesPage(c, `<h1>Notes</h1>\n<p><a href="${escapeHtml(buildListUrl(view))}">Back to the list</a></p>`, { notice: error.message, status: 404 });
}

/** Which part of the list a browser is looking at, kept in its address: the keywords as typed, the date chip and how many notes to skip. */
interface ListView {
  keywordsText: string;
  savedRange: SavedRange | null;
  offset: number;
}

/** The view in these query or form values; an offset that isn't a whole number is 0, and an unknown date chip is Any time. */
function readView(values: Record<string, unknown>): ListView {
  const offsetText = String(values.offset ?? "");
  const savedText = String(values.saved ?? "");
  return {
    keywordsText: String(values.keywords ?? ""),
    savedRange: (SAVED_RANGES as readonly string[]).includes(savedText) ? (savedText as SavedRange) : null,
    offset: /^\d{1,9}$/.test(offsetText) ? Number(offsetText) : 0,
  };
}

/** What a list address may add to its view: a notice to show, or the form to open in place. */
interface ListUrlExtras {
  notice?: NoticeCode;
  edit?: string;
  delete?: string;
  isAdding?: boolean;
}

/** The address of this part of the list, leaving out what is empty, with any notice or form to open there. */
function buildListUrl(view: ListView, extras: ListUrlExtras = {}): string {
  const query = new URLSearchParams();
  if (view.keywordsText) query.set("keywords", view.keywordsText);
  if (view.savedRange) query.set("saved", view.savedRange);
  if (view.offset) query.set("offset", String(view.offset));
  if (extras.isAdding) query.set("new", "1");
  if (extras.edit) query.set("edit", extras.edit);
  if (extras.delete) query.set("delete", extras.delete);
  if (extras.notice) query.set("notice", extras.notice);
  return query.size ? `/memories?${query}` : "/memories";
}

/** Hidden inputs carrying the view through a form post, so the answer goes back to the same list. */
function renderViewInputs(view: ListView): string {
  const saved = view.savedRange ? `<input type="hidden" name="saved" value="${view.savedRange}">` : "";
  return `<input type="hidden" name="keywords" value="${escapeHtml(view.keywordsText)}"><input type="hidden" name="offset" value="${view.offset}">${saved}`;
}

/** A text box for a note's text; the newline after the tag keeps a leading newline of the text, which HTML drops. */
function renderTextArea(id: string, text: string): string {
  return `<textarea name="text" id="${id}" rows="5">\n${escapeHtml(text)}</textarea>`;
}

/** The earliest saved time the date chip lets through: today from midnight UTC, the times the page shows. */
function readEarliestSavedAt(range: SavedRange | null, now: number): number | undefined {
  if (range === "today") return now - (now % DAY_MS);
  if (range === "7d") return now - 7 * DAY_MS;
  if (range === "30d") return now - 30 * DAY_MS;
  return undefined;
}

/** How the list page opens: a notice, its status, and the add form or one note opened in place. */
interface ListOptions {
  notice?: string;
  status?: number;
  isAdding?: boolean;
  addText?: string;
  open?: OpenMemory;
}

/** The list page for this view: the title, add form, search and date chips, then the newest notes or the best matches, a page at a time. */
async function renderMemoryList(c: MemoriesContext, view: ListView, options: ListOptions = {}): Promise<Response> {
  const email = c.get("email");
  const retentionDays = readRetentionDays(c.env);
  const count = await countMemories(c.env, email);
  const listUrl = escapeHtml(buildListUrl(view));
  const head = `<div class="head"><div><h1>Notes</h1><p class="muted">${count} note${count === 1 ? "" : "s"} · each is deleted ${retentionDays} days after it was last saved</p></div>
<a class="button primary" href="${escapeHtml(buildListUrl(view, { isAdding: true }))}">+ New note</a></div>`;
  const addForm = options.isAdding
    ? `\n<section class="card note open" aria-label="New note"><form method="post" action="/memories">${renderViewInputs(view)}<label for="new-text">New note</label>${renderTextArea("new-text", options.addText ?? "")}
<div class="pair"><a class="button" href="${listUrl}">Cancel</a><button class="button primary">Save note</button></div></form></section>`
    : "";
  const savedInput = view.savedRange ? `<input type="hidden" name="saved" value="${view.savedRange}">` : "";
  const searchForm = `<form class="search" method="get" action="/memories" role="search">${savedInput}<input type="search" name="keywords" value="${escapeHtml(view.keywordsText)}" aria-label="Search notes: words, separated by spaces or commas" placeholder="Search: words, separated by spaces or commas"><button class="button">Search</button></form>`;
  const chips = [null, ...SAVED_RANGES]
    .map((range) => {
      const current = range === view.savedRange ? ' aria-current="true"' : "";
      return `<a class="chip" href="${escapeHtml(buildListUrl({ ...view, savedRange: range, offset: 0 }))}"${current}>${range ? SAVED_RANGE_LABELS[range] : "Any time"}</a>`;
    })
    .join("");
  const top = `${head}${addForm}\n${searchForm}\n<nav class="chips" aria-label="Saved">${chips}</nav>`;

  // Keywords are split like `wishbox search`'s list: on spaces and commas, Chinese ones included. The store drops blanks.
  const keywords = view.keywordsText.split(/[\s,，、]+/);
  const renderedAt = Date.now();
  // shortcut: an offset shifts by one when a note is saved between pages; a (score, saved_at, id) cursor would not, if that ever matters.
  // One more than a page is read, to know whether there is an Older page.
  const found = await catchRefusal(() =>
    searchMemories(c.env, email, { keywords, limit: PAGE_MEMORY_COUNT + 1, offset: view.offset, earliestSavedAt: readEarliestSavedAt(view.savedRange, renderedAt) }),
  );
  if (found instanceof MemoryError) return renderNotesPage(c, top, { notice: found.message, status: 400 });
  const items = found.items.slice(0, PAGE_MEMORY_COUNT);
  const { open } = options;
  const rows = items.map((memory) => (memory.id === open?.id ? renderOpenMemory(open, view, retentionDays) : renderMemory(memory, view, renderedAt)));
  // A note opened from elsewhere (an old link, or a page that changed since) still opens, at the top.
  if (open && !items.some((memory) => memory.id === open.id)) rows.unshift(renderOpenMemory(open, view, retentionDays));
  const empty = view.offset
    ? `No more notes. <a href="${escapeHtml(buildListUrl({ ...view, offset: 0 }))}">Back to the first page</a>`
    : cleanKeywords(keywords).length
      ? "No notes contain any of these keywords."
      : view.savedRange
        ? "No notes saved in this time. Try a longer time range."
        : "Nothing saved yet.";
  const list = rows.length ? `<div class="notes">\n${rows.join("\n")}\n</div>` : `<p class="empty">${empty}</p>`;
  const older =
    found.items.length > PAGE_MEMORY_COUNT ? `\n<a class="button older" href="${escapeHtml(buildListUrl({ ...view, offset: view.offset + PAGE_MEMORY_COUNT }))}">Older notes</a>` : "";
  return renderNotesPage(c, `${top}\n${list}${older}`, options);
}

/** One note: its heading, the rest of its text, when it was last saved and its id, with Edit and Delete links that keep the view. */
function renderMemory(memory: Memory, view: ListView, renderedAt: number): string {
  const { heading, rest } = splitHeading(memory.text);
  const label = escapeHtml(`“${heading}”`);
  return `<article class="card note"><div class="body"><h2 class="heading">${escapeHtml(heading)}</h2>${rest ? `\n<p class="rest">${escapeHtml(rest)}</p>` : ""}
<p class="meta"><span>Saved ${describeAge(renderedAt - Date.parse(memory.savedAt))} · <time datetime="${memory.savedAt}">${memory.savedAt.slice(0, 16).replace("T", " ")} UTC</time></span><code class="id">${memory.id}</code></p></div>
<div class="actions"><a class="button quiet" aria-label="Edit ${label}" href="${escapeHtml(buildListUrl(view, { edit: memory.id }))}">Edit</a><a class="button quiet red" aria-label="Delete ${label}" href="${escapeHtml(buildListUrl(view, { delete: memory.id }))}">Delete</a></div></article>`;
}

/** The note opened in place: its editor, or the red question before deleting it, each with Cancel back to the list as it was. */
function renderOpenMemory(open: OpenMemory, view: ListView, retentionDays: number): string {
  // The id is checked by the store before it reaches here.
  const cancel = `<a class="button" href="${escapeHtml(buildListUrl(view))}">Cancel</a>`;
  if (open.isDeleting) {
    return `<article class="card note"><div class="confirm" role="alert"><p>Delete “${escapeHtml(splitHeading(open.text).heading)}”? This can't be undone.</p>
<form method="post" action="/memories/${open.id}/delete">${renderViewInputs(view)}<div class="pair">${cancel}<button class="button danger">Delete</button></div></form></div></article>`;
  }
  return `<article class="card note open"><form method="post" action="/memories/${open.id}/edit">${renderViewInputs(view)}<label for="edit-text">Edit note</label>${renderTextArea("edit-text", open.text)}
<p class="small">Saving restarts its ${retentionDays} days.</p>
<div class="pair">${cancel}<button class="button primary">Save</button></div></form></article>`;
}

/** A note's heading (its first non-blank line, cut to HEADING_LENGTH characters, never stored) and the rest of its text. */
function splitHeading(text: string): { heading: string; rest: string } {
  const lines = text.split("\n");
  const index = lines.findIndex((l) => l.trim());
  const line = Array.from((lines[index] ?? "").trim());
  return { heading: line.slice(0, HEADING_LENGTH).join(""), rest: [line.slice(HEADING_LENGTH).join(""), ...lines.slice(index + 1)].join("\n").trim() };
}

/** How long ago, in the largest whole unit: "just now", "1 minute ago", "3 days ago". */
function describeAge(ageMs: number): string {
  const minutes = Math.floor(ageMs / 60_000);
  const [count, unit] = minutes >= 1440 ? [Math.floor(minutes / 1440), "day"] : minutes >= 60 ? [Math.floor(minutes / 60), "hour"] : [minutes, "minute"];
  if (count < 1) return "just now";
  return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
}

/** The Notes page around `contentHtml`, which the caller has escaped, under the top bar, after a notice: a change done or a refusal. */
function renderNotesPage(c: MemoriesContext, contentHtml: string, options: { notice?: string; status?: number } = {}): Response {
  const status = options.status ?? 200;
  const notice = options.notice ? `<p class="notice${status >= 400 ? ' error" role="alert' : '" role="status'}">${escapeHtml(options.notice)}</p>\n` : "";
  return renderSignedInPage({ title: "Notes", email: c.get("email"), tabUrl: "/memories", mainHtml: notice + contentHtml, status });
}
