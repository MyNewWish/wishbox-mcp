// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** How long a memory lives: the owner's default, or the `keep` given when saving. */
import type { Env } from "../env";
import { MemoryError } from "./memory-error";

/** The longest a memory may be kept, and the range RETENTION_DAYS may take. */
export const MAX_KEEP_DAYS = 365;
/** Used when RETENTION_DAYS is missing or not a whole number from 1 to 365. */
const DEFAULT_RETENTION_DAYS = 30;
const DAYS_BY_UNIT: Record<string, number> = { d: 1, w: 7, m: 30, y: 365 };

/** RETENTION_DAYS as a number of days, read on every call. */
export function readRetentionDays(env: Env): number {
  const days = Number(env.RETENTION_DAYS);
  return Number.isInteger(days) && days >= 1 && days <= MAX_KEEP_DAYS ? days : DEFAULT_RETENTION_DAYS;
}

/** A `keep` such as `7d`, `2w`, `3m` (30 days each) or `1y` (365 days), in days; refused outside 1 to 365 days. */
export function parseKeepDays(keep: string): number {
  const match = /^(\d+)\s*([dwmy])$/.exec(keep.trim().toLowerCase());
  if (!match) throw new MemoryError("keep must be a number followed by d, w, m or y, such as 7d, 2w, 3m or 1y.");
  const days = Number(match[1]) * DAYS_BY_UNIT[match[2]!]!;
  if (days < 1) throw new MemoryError("keep must be at least 1 day.");
  if (days > MAX_KEEP_DAYS) throw new MemoryError(`keep can be at most 1 year (${MAX_KEEP_DAYS} days).`);
  return days;
}
