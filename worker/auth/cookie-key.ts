// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

import { createRandomToken } from "../crypto";
import type { Env } from "../env";

/** Where the key is kept in KV, beside workers-oauth-provider's own entries. */
const COOKIE_KEY_NAME = "wishbox:cookie_key";

/**
 * The key that signs the cookie remembering which clients a browser approved. Made on first use and kept
 * in KV, so the owner has no secret to create. Two isolates making it at once each write theirs; the
 * loser's approvals then fail to verify and the consent page is simply shown again.
 */
export async function readCookieKey(env: Env): Promise<string> {
  const saved = await env.OAUTH_KV.get(COOKIE_KEY_NAME);
  if (saved) return saved;
  const key = createRandomToken(32);
  await env.OAUTH_KV.put(COOKIE_KEY_NAME, key);
  return key;
}
