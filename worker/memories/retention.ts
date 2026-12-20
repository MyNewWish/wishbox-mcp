// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** How long a memory lives after it was last saved or updated: the owner's RETENTION_DAYS. */
import type { Env } from "../env";

/** The range RETENTION_DAYS may take is 1 to this. */
const MAX_RETENTION_DAYS = 365;
/** Used when RETENTION_DAYS is missing or not a whole number from 1 to 365. */
const DEFAULT_RETENTION_DAYS = 30;

/** RETENTION_DAYS as a number of days, read on every call. */
export function readRetentionDays(env: Env): number {
  const days = Number(env.RETENTION_DAYS);
  return Number.isInteger(days) && days >= 1 && days <= MAX_RETENTION_DAYS ? days : DEFAULT_RETENTION_DAYS;
}
