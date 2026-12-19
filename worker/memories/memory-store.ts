// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Memories in D1: saving, listing, searching and opening them. Every read is limited to the caller's email and hides
 * memories whose expiry has passed, so another email's id and an expired one look exactly like a missing one.
 */
import type { Env } from "../env";
import { MemoryError } from "./memory-error";
import { parseKeepDays, readRetentionDays } from "./retention";

/** A memory's id: `m_` and 8 random lowercase letters and digits. */
export type MemoryId = string & { readonly __brand: "MemoryId" };

/** One memory in a list, without its text. Times are UTC ISO 8601. */
export interface MemorySummary {
  id: MemoryId;
  title: string;
  tags: string[];
  savedAt: string;
  expiresAt: string;
}

/** One memory in full. */
export interface MemoryDetail extends MemorySummary {
  text: string;
}

/** What saving answers: the new memory's id, title and times. */
export type SaveDetail = Pick<MemorySummary, "id" | "title" | "savedAt" | "expiresAt">;

/** One page of a list, newest first; `cursor` asks for the next page and is null on the last. */
export interface ListDetail {
  items: MemorySummary[];
  cursor: string | null;
}

/** What a search answers: the matching memories in full, newest first. */
export interface SearchDetail {
  items: MemoryDetail[];
}

/** What deleting answers. */
export interface DeleteDetail {
  id: MemoryId;
  deleted: true;
}

/** What a caller sends to save a memory. */
export interface SaveInput {
  text: string;
  title?: string;
  tags?: string[];
  keep?: string;
}

/** Which page of the list to read. */
export interface ListInput {
  limit: number;
  tag?: string;
  cursor?: string;
}

/** A row of the memories table. */
interface MemoryRow {
  id: MemoryId;
  title: string;
  text: string;
  tags: string;
  saved_at: number;
  expires_at: number;
}

/** Answered for an id that is missing, expired or another email's, all alike. */
export const NOT_FOUND_MESSAGE = "Nothing in the wishbox has that id.";
/** The most UTF-8 bytes a memory's text may hold. */
export const MAX_TEXT_BYTES = 10 * 1024;
/** The most characters a title may hold. */
export const MAX_TITLE_LENGTH = 100;
/** The most tags a memory may have. */
export const MAX_TAG_COUNT = 10;
/** The most characters a tag may hold. */
export const MAX_TAG_LENGTH = 30;
const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const ID_PATTERN = /^m_[a-z0-9]{8}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const SUMMARY_COLUMNS = "id, title, tags, saved_at, expires_at";
/** The memories a caller may see: their own (?1) and not expired at ?2. Every read and delete binds these first. */
const VISIBLE_TO_CALLER = "email = ?1 AND expires_at > ?2";
/** How many expired memories the daily job deletes per batch. */
const EXPIRED_BATCH_COUNT = 100;

/** The id in this text, or a refusal like a missing id's. The one place a string becomes a MemoryId. */
export function parseMemoryId(text: string): MemoryId {
  if (!ID_PATTERN.test(text)) throw new MemoryError(NOT_FOUND_MESSAGE);
  return text as MemoryId;
}

/** A new random MemoryId. */
function createMemoryId(): MemoryId {
  let id = "m_";
  while (id.length < 10) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // 252 is the largest multiple of 36 below 256: dropping the rest keeps every character equally likely.
    if (byte! < 252) id += ID_ALPHABET[byte! % 36];
  }
  return parseMemoryId(id);
}
/** The first n characters, counting a character outside the BMP as one. */
function cut(text: string, length: number): string {
  return [...text].slice(0, length).join("");
}

/** The title to store: the one given, or the text's first non-blank line cut to 100 characters. */
function chooseTitle(text: string, title: string | undefined): string {
  const given = title?.trim();
  if (given) {
    if ([...given].length > MAX_TITLE_LENGTH) throw new MemoryError(`The title is over ${MAX_TITLE_LENGTH} characters.`);
    return given;
  }
  return cut(text.split("\n").find((line) => line.trim())!.trim(), MAX_TITLE_LENGTH);
}

/** Tags trimmed, lowercase and without repeats; refused past their limits. */
function normalizeTags(tags: string[]): string[] {
  const normalized = [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))];
  if (normalized.length > MAX_TAG_COUNT) throw new MemoryError(`At most ${MAX_TAG_COUNT} tags.`);
  for (const tag of normalized) {
    if ([...tag].length > MAX_TAG_LENGTH) throw new MemoryError(`The tag "${cut(tag, MAX_TAG_LENGTH)}…" is over ${MAX_TAG_LENGTH} characters.`);
    if (tag.includes(",")) throw new MemoryError(`The tag "${tag}" holds a comma; give each tag separately.`);
  }
  return normalized;
}

function toIso(at: number): string {
  return new Date(at).toISOString();
}

function toSummary(row: Omit<MemoryRow, "text">): MemorySummary {
  return { id: row.id, title: row.title, tags: JSON.parse(row.tags) as string[], savedAt: toIso(row.saved_at), expiresAt: toIso(row.expires_at) };
}

function toDetail(row: MemoryRow): MemoryDetail {
  return { ...toSummary(row), text: row.text };
}

/** Saves a memory for this email, refusing text, title, tags or keep past their limits. */
export async function saveMemory(env: Env, email: string, input: SaveInput): Promise<SaveDetail> {
  if (!input.text.trim()) throw new MemoryError("The text is empty.");
  if (new TextEncoder().encode(input.text).length > MAX_TEXT_BYTES) throw new MemoryError(`The text is over the ${MAX_TEXT_BYTES / 1024} KB limit (${MAX_TEXT_BYTES} bytes).`);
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
    env.DB.prepare("INSERT INTO memories_fts (rowid, title, text, tags) SELECT seq, ?, ?, ? FROM memories WHERE id = ?").bind(title, input.text, tags.join(" "), id),
  ]);
  return { id, title, savedAt: toIso(savedAt), expiresAt: toIso(expiresAt) };
}

/** Reads a cursor this module made: the last item's saved time and id. */
function parseCursor(cursor: string): { savedAt: number; id: string } {
  const match = /^(\d+)\.(m_[a-z0-9]{8})$/.exec(cursor);
  if (!match) throw new MemoryError("That cursor isn't one wishbox_list gave; list again without it.");
  return { savedAt: Number(match[1]), id: match[2]! };
}

/** One page of this email's unexpired memories, newest first, optionally with one tag. */
export async function listMemories(env: Env, email: string, input: ListInput): Promise<ListDetail> {
  const after = input.cursor === undefined ? null : parseCursor(input.cursor);
  const { results } = await env.DB.prepare(
    `SELECT ${SUMMARY_COLUMNS} FROM memories
     WHERE ${VISIBLE_TO_CALLER}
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
export async function readMemory(env: Env, email: string, id: MemoryId): Promise<MemoryDetail> {
  const row = await env.DB.prepare(`SELECT ${SUMMARY_COLUMNS}, text FROM memories WHERE ${VISIBLE_TO_CALLER} AND id = ?3`)
    .bind(email, Date.now(), id)
    .first<MemoryRow>();
  if (!row) throw new MemoryError(NOT_FOUND_MESSAGE);
  return toDetail(row);
}

/**
 * The words as an FTS5 query: each one quoted, so search syntax in them is plain text, and matched as a word start.
 * Every word must match, as FTS5 joins terms with AND. A word without a letter or digit can't match anything, so it is dropped.
 */
function toMatchQuery(words: string): string {
  return words
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word))
    .map((word) => `"${word.replaceAll('"', '""')}"*`)
    .join(" ");
}

/** This email's unexpired memories containing every word in title, text or tags, in full, newest first. */
export async function searchMemories(env: Env, email: string, words: string, limit: number): Promise<SearchDetail> {
  const query = toMatchQuery(words);
  if (!query) throw new MemoryError("Give at least one word to search for.");
  const { results } = await env.DB.prepare(
    `SELECT id, memories.title, memories.text, memories.tags, saved_at, expires_at FROM memories_fts
     JOIN memories ON seq = memories_fts.rowid
     WHERE memories_fts MATCH ?3 AND ${VISIBLE_TO_CALLER}
     ORDER BY saved_at DESC, id DESC LIMIT ?4`,
  )
    .bind(email, Date.now(), query, limit)
    .all<MemoryRow>();
  return { items: results.map(toDetail) };
}

/**
 * Permanently deletes the memories `pickSql` selects (by seq) and their index rows, in one batch; how many memories it
 * deleted. The index rows go first, while their memories still say which they are.
 */
async function deleteWithIndexRows(env: Env, pickSql: string, params: unknown[]): Promise<number> {
  const [, deleted] = await env.DB.batch([
    env.DB.prepare(`DELETE FROM memories_fts WHERE rowid IN (${pickSql})`).bind(...params),
    env.DB.prepare(`DELETE FROM memories WHERE seq IN (${pickSql})`).bind(...params),
  ]);
  return deleted?.meta.changes ?? 0;
}

/** Permanently deletes one of this email's unexpired memories and its index row; refused like a missing id otherwise. */
export async function deleteMemory(env: Env, email: string, id: MemoryId): Promise<DeleteDetail> {
  const deletedCount = await deleteWithIndexRows(env, `SELECT seq FROM memories WHERE ${VISIBLE_TO_CALLER} AND id = ?3`, [email, Date.now(), id]);
  if (!deletedCount) throw new MemoryError(NOT_FOUND_MESSAGE);
  return { id, deleted: true };
}

/** Permanently deletes every memory whose expiry has passed, and its index row, a batch at a time; how many it deleted. */
export async function deleteExpiredMemories(env: Env): Promise<number> {
  const now = Date.now();
  let deletedCount = 0;
  for (;;) {
    const batchDeletedCount = await deleteWithIndexRows(env, `SELECT seq FROM memories WHERE expires_at <= ?1 ORDER BY seq LIMIT ${EXPIRED_BATCH_COUNT}`, [now]);
    deletedCount += batchDeletedCount;
    if (batchDeletedCount < EXPIRED_BATCH_COUNT) return deletedCount;
  }
}
