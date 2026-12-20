// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** A refusal with a plain-words message the caller can act on, such as a limit passed or a missing id. */
export class MemoryError extends Error {}

/** The refusal for an id that is missing, expired or another email's, all alike, so a page can answer it as not found. */
export class MissingMemoryError extends MemoryError {
  constructor() {
    super("Nothing in the wishbox has that id.");
  }
}
