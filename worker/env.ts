// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The Worker's bindings and configuration. Variables come from the Wrangler config (offered by the Deploy
 * button); secrets are added in the Cloudflare dashboard after deploying. Nothing here is stored in D1.
 */
import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";

/** What the Worker gets from Cloudflare on every request and cron run. */
export interface Env {
  DB: D1Database;
  /** workers-oauth-provider's store for MCP clients, grants and tokens, and the generated cookie key. */
  OAUTH_KV: KVNamespace;
  /** Set by workers-oauth-provider on requests it hands to the app: the MCP authorisation helpers. */
  OAUTH_PROVIDER?: OAuthHelpers;

  /** A secret: comma-separated emails that may use wishbox, compared lowercase. Read on every call; unset reads as nobody. */
  ALLOWED_EMAILS: string;
  /** How many days a memory is kept after it was last saved or updated: 1 to 365. */
  RETENTION_DAYS: string;
  /** Replaces the built-in server instructions when set and not blank; not on the deploy form, which refuses empty values. */
  WISHBOX_INSTRUCTIONS?: string;
  /** The GitHub OAuth app. Both must be set before anyone can sign in with GitHub. */
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  /** The optional Google OAuth client. */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}
