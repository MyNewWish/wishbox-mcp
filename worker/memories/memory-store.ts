// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Memories in D1: saving, searching, updating and deleting them. Every read is limited to the caller's email and hides
 * memories whose expiry has passed, so another email's id and an expired one look exactly like a missing one.
 */
import type { Env } from "../env";
import { MemoryError, MissingMemoryError } from "./memory-error";
import { readRetentionDays } from "./retention";

/** A memory's id: `m_` and 8 random lowercase letters and digits. */
export type MemoryId = string & { readonly __brand: "MemoryId" };

/** One memory as a caller sees it: savedAt is when it was last saved or updated, in UTC ISO 8601. Expiry is never shown. */
export interface Memory {
  id: MemoryId;
  savedAt: string;
  text: string;
}

/** What saving and updating answer. */
export type SaveDetail = Pick<Memory, "id" | "savedAt">;

/** What a search answers: the matching memories, best match first. */
export interface SearchDetail {
  items: Memory[];
}

/** What deleting answers. */
export interface DeleteDetail {
  id: MemoryId;
  deleted: true;
}

/** What to search for: with no keywords (or only blank ones), the newest memories. */
export interface SearchInput {
  keywords?: string[];
  /** How many to answer: DEFAULT_RECENT_LIMIT without keywords and DEFAULT_SEARCH_LIMIT with them when left out, never over MAX_SEARCH_LIMIT. */
  limit?: number;
  /** How many of the best matches to skip, for a page further on; none when left out. */
  offset?: number;
  /** Only memories saved or updated at or after this time; any time when left out. The Notes page's date chips; no MCP tool sets it. */
  earliestSavedAt?: number;
}

/** A row of the memories table, as read. */
interface MemoryRow {
  id: MemoryId;
  text: string;
  saved_at: number;
}

/** The most UTF-8 bytes a memory's text may hold. */
export const MAX_TEXT_BYTES = 10 * 1024;
/** The most keywords one search may hold. */
export const MAX_KEYWORD_COUNT = 20;
/** How many memories a search without keywords answers when no limit is given. */
export const DEFAULT_RECENT_LIMIT = 5;
/** How many memories a search with keywords answers when no limit is given. */
export const DEFAULT_SEARCH_LIMIT = 10;
/** The most memories one search answers; a larger limit is lowered to it. */
export const MAX_SEARCH_LIMIT = 50;
const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const ID_PATTERN = /^m_[a-z0-9]{8}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The memories a caller may see: their own (?1) and not expired at ?2. Every read, update and delete binds these first. */
const VISIBLE_TO_CALLER = "email = ?1 AND expires_at > ?2";
/** How many expired memories the daily job deletes per batch. */
const EXPIRED_BATCH_COUNT = 100;

/** The id in this text, or a refusal like a missing id's. The one place a string becomes a MemoryId. */
export function parseMemoryId(text: string): MemoryId {
  if (!ID_PATTERN.test(text)) throw new MissingMemoryError();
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

/** Refuses text that is blank or over the limit. */
function checkText(text: string): void {
  if (!text.trim()) throw new MemoryError("The text is empty.");
  if (new TextEncoder().encode(text).length > MAX_TEXT_BYTES) throw new MemoryError(`The text is over the ${MAX_TEXT_BYTES / 1024} KB limit (${MAX_TEXT_BYTES} bytes).`);
}

/** The times for a memory saved or updated now: RETENTION_DAYS as it is now, so a later change leaves it alone. */
function readTimes(env: Env): { savedAt: number; expiresAt: number } {
  const savedAt = Date.now();
  return { savedAt, expiresAt: savedAt + readRetentionDays(env) * DAY_MS };
}

function toIso(at: number): string {
  return new Date(at).toISOString();
}

function toMemory(row: MemoryRow): Memory {
  return { id: row.id, savedAt: toIso(row.saved_at), text: row.text };
}

/** Saves a memory for this email, refusing blank text or text over the limit. */
export async function saveMemory(env: Env, email: string, text: string): Promise<SaveDetail> {
  checkText(text);
  const id = createMemoryId();
  const { savedAt, expiresAt } = readTimes(env);
  await env.DB.prepare("INSERT INTO memories (id, email, text, saved_at, expires_at) VALUES (?, ?, ?, ?, ?)").bind(id, email, text, savedAt, expiresAt).run();
  return { id, savedAt: toIso(savedAt) };
}

/** One of this email's unexpired memories; refused like a missing id otherwise. */
export async function readMemory(env: Env, email: string, id: MemoryId): Promise<Memory> {
  const row = await env.DB.prepare(`SELECT id, text, saved_at FROM memories WHERE ${VISIBLE_TO_CALLER} AND id = ?3`).bind(email, Date.now(), id).first<MemoryRow>();
  if (!row) throw new MissingMemoryError();
  return toMemory(row);
}

/** Replaces the text of one of this email's unexpired memories and starts its retention again; refused like a missing id otherwise. */
export async function updateMemory(env: Env, email: string, id: MemoryId, text: string): Promise<SaveDetail> {
  checkText(text);
  const { savedAt, expiresAt } = readTimes(env);
  const { meta } = await env.DB.prepare(`UPDATE memories SET text = ?4, saved_at = ?2, expires_at = ?5 WHERE ${VISIBLE_TO_CALLER} AND id = ?3`)
    .bind(email, savedAt, id, text, expiresAt)
    .run();
  if (!meta.changes) throw new MissingMemoryError();
  return { id, savedAt: toIso(savedAt) };
}

/** A LIKE pattern for text containing the keyword literally: `\`, `%` and `_` are escaped with `\`. */
function toContainsPattern(keyword: string): string {
  return `%${keyword.replace(/[\\%_]/g, "\\$&")}%`;
}

/** The keywords a search uses: trimmed, blank ones dropped, and those differing only in ASCII case counted once, as LIKE ignores it. */
export function cleanKeywords(keywords: string[] = []): string[] {
  const keywordsByKey = new Map(
    keywords
      .map((keyword) => keyword.trim())
      .filter(Boolean)
      .map((keyword) => [keyword.replace(/[A-Z]/g, (c) => c.toLowerCase()), keyword]),
  );
  return [...keywordsByKey.values()];
}

/**
 * This email's unexpired memories containing any keyword (ASCII case ignored, as LIKE does), ranked by how many distinct
 * keywords each contains, then newest first; with no keywords, the newest.
 */
export async function searchMemories(env: Env, email: string, input: SearchInput): Promise<SearchDetail> {
  const keywords = cleanKeywords(input.keywords);
  if (keywords.length > MAX_KEYWORD_COUNT) throw new MemoryError(`At most ${MAX_KEYWORD_COUNT} keywords.`);
  const limit = Math.min(input.limit ?? (keywords.length ? DEFAULT_SEARCH_LIMIT : DEFAULT_RECENT_LIMIT), MAX_SEARCH_LIMIT);
  // ?1 email, ?2 now, ?3 limit, ?4 offset, ?5 earliest saved time, then one parameter per keyword.
  const score = keywords.length ? keywords.map((_, i) => `(text LIKE ?${i + 6} ESCAPE '\\')`).join(" + ") : "1";
  const { results } = await env.DB.prepare(
    `SELECT id, text, saved_at FROM (SELECT id, text, saved_at, ${score} AS score FROM memories WHERE ${VISIBLE_TO_CALLER} AND saved_at >= ?5)
     WHERE score > 0 ORDER BY score DESC, saved_at DESC, id DESC LIMIT ?3 OFFSET ?4`,
  )
    .bind(email, Date.now(), limit, input.offset ?? 0, input.earliestSavedAt ?? 0, ...keywords.map(toContainsPattern))
    .all<MemoryRow>();
  return { items: results.map(toMemory) };
}

/** How many unexpired memories this email has. */
export async function countMemories(env: Env, email: string): Promise<number> {
  const row = await env.DB.prepare(`SELECT COUNT(*) AS count FROM memories WHERE ${VISIBLE_TO_CALLER}`).bind(email, Date.now()).first<{ count: number }>();
  return row?.count ?? 0;
}

/** Permanently deletes one of this email's unexpired memories; refused like a missing id otherwise. */
export async function deleteMemory(env: Env, email: string, id: MemoryId): Promise<DeleteDetail> {
  const { meta } = await env.DB.prepare(`DELETE FROM memories WHERE ${VISIBLE_TO_CALLER} AND id = ?3`).bind(email, Date.now(), id).run();
  if (!meta.changes) throw new MissingMemoryError();
  return { id, deleted: true };
}

/** Permanently deletes every memory whose expiry has passed, a batch at a time; how many it deleted. */
export async function deleteExpiredMemories(env: Env): Promise<number> {
  const now = Date.now();
  let deletedCount = 0;
  for (;;) {
    const { meta } = await env.DB.prepare(`DELETE FROM memories WHERE seq IN (SELECT seq FROM memories WHERE expires_at <= ?1 ORDER BY seq LIMIT ${EXPIRED_BATCH_COUNT})`)
      .bind(now)
      .run();
    deletedCount += meta.changes;
    if (meta.changes < EXPIRED_BATCH_COUNT) return deletedCount;
  }
}
