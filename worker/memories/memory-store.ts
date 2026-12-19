// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Memories in D1: saving, listing, searching and opening them. Every read is limited to the caller's email and hides
 * memories whose expiry has passed, so another email's id and an expired one look exactly like a missing one.
 */
import type { Env } from "../env";
import { ToolError } from "../mcp/tool-error";
import { parseKeepDays, readRetentionDays } from "./retention";

/** A memory's id: `m_` and 8 random lowercase letters and digits. */
export type MemoryId = string & { readonly __brand: "MemoryId" };

/** One memory in a list, without its text. Times are UTC ISO 8601. */
export interface MemorySummary {
  id: MemoryId;
  title: string;
  tags: string[];
  saved: string;
  expires: string;
}

/** One memory in full. */
export interface MemoryDetail extends MemorySummary {
  text: string;
}

/** What saving answers. */
export type SavedMemory = Pick<MemorySummary, "id" | "title" | "saved" | "expires">;

/** One page of a list, newest first; `cursor` asks for the next page and is null on the last. */
export interface MemoryPage {
  items: MemorySummary[];
  cursor: string | null;
}

/** What a caller sends to save a memory. */
export interface MemoryInput {
  text: string;
  title?: string;
  tags?: string[];
  keep?: string;
}

/** Which page of the list to read. */
export interface MemoryListInput {
  limit: number;
  tag?: string;
  cursor?: string;
}

/** A row of the memories table. */
interface MemoryRow {
  id: string;
  title: string;
  text: string;
  tags: string;
  saved_at: number;
  expires_at: number;
}

/** Answered for an id that is missing, expired or another email's, all alike. */
export const NOT_FOUND_MESSAGE = "Nothing in the wishbox has that id.";
const MAX_TEXT_BYTES = 10 * 1024;
const MAX_TITLE_LENGTH = 100;
const MAX_TAG_COUNT = 10;
const MAX_TAG_LENGTH = 30;
const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const DAY_MS = 24 * 60 * 60 * 1000;
const SUMMARY_COLUMNS = "id, title, tags, saved_at, expires_at";

/** A new random MemoryId. */
function createMemoryId(): MemoryId {
  let id = "m_";
  while (id.length < 10) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // 252 is the largest multiple of 36 below 256: dropping the rest keeps every character equally likely.
    if (byte! < 252) id += ID_ALPHABET[byte! % 36];
  }
  return id as MemoryId;
}

/** The first n characters, counting a character outside the BMP as one. */
function cut(text: string, length: number): string {
  return [...text].slice(0, length).join("");
}

/** The title to store: the one given, or the text's first non-blank line cut to 100 characters. */
function chooseTitle(text: string, title: string | undefined): string {
  const given = title?.trim();
  if (given) {
    if ([...given].length > MAX_TITLE_LENGTH) throw new ToolError(`The title is over ${MAX_TITLE_LENGTH} characters.`);
    return given;
  }
  return cut(text.split("\n").find((line) => line.trim())!.trim(), MAX_TITLE_LENGTH);
}

/** Tags trimmed, lowercase and without repeats; refused past their limits. */
function normalizeTags(tags: string[]): string[] {
  const normalized = [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))];
  if (normalized.length > MAX_TAG_COUNT) throw new ToolError(`At most ${MAX_TAG_COUNT} tags.`);
  for (const tag of normalized) {
    if ([...tag].length > MAX_TAG_LENGTH) throw new ToolError(`The tag "${cut(tag, MAX_TAG_LENGTH)}…" is over ${MAX_TAG_LENGTH} characters.`);
    if (tag.includes(",")) throw new ToolError(`The tag "${tag}" holds a comma; give each tag separately.`);
  }
  return normalized;
}

function toIso(at: number): string {
  return new Date(at).toISOString();
}

function toSummary(row: Omit<MemoryRow, "text">): MemorySummary {
  return { id: row.id as MemoryId, title: row.title, tags: JSON.parse(row.tags) as string[], saved: toIso(row.saved_at), expires: toIso(row.expires_at) };
}

/** Saves a memory for this email, refusing text, title, tags or keep past their limits. */
export async function saveMemory(env: Env, email: string, input: MemoryInput): Promise<SavedMemory> {
  if (!input.text.trim()) throw new ToolError("The text is empty.");
  if (new TextEncoder().encode(input.text).length > MAX_TEXT_BYTES) throw new ToolError(`The text is over the 10 KB limit (${MAX_TEXT_BYTES} bytes).`);
  const title = chooseTitle(input.text, input.title);
  const tags = normalizeTags(input.tags ?? []);
  const keepDays = input.keep === undefined ? readRetentionDays(env) : parseKeepDays(input.keep);
  const id = createMemoryId();
  const savedAt = Date.now();
  const expiresAt = savedAt + keepDays * DAY_MS;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO memories (id, email, title, text, tags, saved_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
      id,
      email,
      title,
      input.text,
      JSON.stringify(tags),
      savedAt,
      expiresAt,
    ),
    env.DB.prepare("INSERT INTO memories_fts (id, title, text, tags) VALUES (?, ?, ?, ?)").bind(id, title, input.text, tags.join(" ")),
  ]);
  return { id, title, saved: toIso(savedAt), expires: toIso(expiresAt) };
}

/** Reads a cursor this module made: the last item's saved time and id. */
function parseCursor(cursor: string): { savedAt: number; id: string } {
  const match = /^(\d+)\.(m_[a-z0-9]{8})$/.exec(cursor);
  if (!match) throw new ToolError("That cursor isn't one wishbox_list gave; list again without it.");
  return { savedAt: Number(match[1]), id: match[2]! };
}

/** One page of this email's unexpired memories, newest first, optionally with one tag. */
export async function listMemories(env: Env, email: string, input: MemoryListInput): Promise<MemoryPage> {
  const after = input.cursor === undefined ? null : parseCursor(input.cursor);
  const { results } = await env.DB.prepare(
    `SELECT ${SUMMARY_COLUMNS} FROM memories
     WHERE email = ?1 AND expires_at > ?2
       AND (?3 IS NULL OR EXISTS (SELECT 1 FROM json_each(memories.tags) WHERE value = ?3))
       AND (?4 IS NULL OR saved_at < ?4 OR (saved_at = ?4 AND id < ?5))
     ORDER BY saved_at DESC, id DESC LIMIT ?6`,
  )
    .bind(email, Date.now(), input.tag?.trim().toLowerCase() ?? null, after?.savedAt ?? null, after?.id ?? null, input.limit + 1)
    .all<Omit<MemoryRow, "text">>();
  const rows = results.slice(0, input.limit);
  const last = rows.at(-1);
  return { items: rows.map(toSummary), cursor: results.length > input.limit && last ? `${last.saved_at}.${last.id}` : null };
}

/** One of this email's unexpired memories in full; refused like a missing id otherwise. */
export async function readMemory(env: Env, email: string, id: string): Promise<MemoryDetail> {
  const row = await env.DB.prepare(`SELECT ${SUMMARY_COLUMNS}, text FROM memories WHERE id = ? AND email = ? AND expires_at > ?`)
    .bind(id, email, Date.now())
    .first<MemoryRow>();
  if (!row) throw new ToolError(NOT_FOUND_MESSAGE);
  return { ...toSummary(row), text: row.text };
}

/**
 * The words as an FTS5 query: each one quoted, so search syntax in them is plain text, and matched as a word start.
 * Every word must match, as FTS5 joins terms with AND.
 */
function toMatchQuery(words: string): string {
  return words
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => `"${word.replaceAll('"', '""')}"*`)
    .join(" ");
}

/** This email's unexpired memories containing every word in title, text or tags, in full, newest first. */
export async function searchMemories(env: Env, email: string, words: string, limit: number): Promise<{ items: MemoryDetail[] }> {
  const query = toMatchQuery(words);
  if (!query) throw new ToolError("Give at least one word to search for.");
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.title, m.text, m.tags, m.saved_at, m.expires_at FROM memories_fts
     JOIN memories m ON m.id = memories_fts.id
     WHERE memories_fts MATCH ?1 AND m.email = ?2 AND m.expires_at > ?3
     ORDER BY m.saved_at DESC, m.id DESC LIMIT ?4`,
  )
    .bind(query, email, Date.now(), limit)
    .all<MemoryRow>();
  return { items: results.map((row) => ({ ...toSummary(row), text: row.text })) };
}

/** Permanently deletes one of this email's unexpired memories and its index row; refused like a missing id otherwise. */
export async function deleteMemory(env: Env, email: string, id: string): Promise<{ id: MemoryId; deleted: true }> {
  const now = Date.now();
  // The index row goes first, while the memory still shows whose it is.
  const [, deleted] = await env.DB.batch([
    env.DB.prepare("DELETE FROM memories_fts WHERE id IN (SELECT id FROM memories WHERE id = ? AND email = ? AND expires_at > ?)").bind(id, email, now),
    env.DB.prepare("DELETE FROM memories WHERE id = ? AND email = ? AND expires_at > ?").bind(id, email, now),
  ]);
  if (!deleted?.meta.changes) throw new ToolError(NOT_FOUND_MESSAGE);
  return { id: id as MemoryId, deleted: true };
}

const EXPIRED_BATCH_SIZE = 100;

/** Permanently deletes every memory whose expiry has passed, and its index row, a batch at a time; how many it deleted. */
export async function deleteExpiredMemories(env: Env): Promise<number> {
  const now = Date.now();
  // Both statements pick the same ids: the index rows go first, then their memories, in one batch.
  const expired = `SELECT id FROM memories WHERE expires_at <= ?1 ORDER BY id LIMIT ${EXPIRED_BATCH_SIZE}`;
  let total = 0;
  for (;;) {
    const [, deleted] = await env.DB.batch([
      env.DB.prepare(`DELETE FROM memories_fts WHERE id IN (${expired})`).bind(now),
      env.DB.prepare(`DELETE FROM memories WHERE id IN (${expired})`).bind(now),
    ]);
    const changes = deleted?.meta.changes ?? 0;
    total += changes;
    if (changes < EXPIRED_BATCH_SIZE) return total;
  }
}
