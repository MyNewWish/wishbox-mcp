// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The MCP server's OAuth 2.1 side, by workers-oauth-provider: discovery metadata, the token and
 * registration endpoints, and bearer checks on /mcp. Clients register with a Client ID Metadata
 * Document or, for older clients, dynamic registration. wishbox's own /authorize (authorize-routes.ts)
 * asks for consent and signs the person in with GitHub or Google.
 *
 * The issuer and resource are the Worker's own URL, which differs per deployment, so one provider is
 * made per origin the Worker is reached at.
 */
import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { hashSha256 } from "../crypto";
import type { Env } from "../env";

export const MCP_PATH = "/mcp";
export const AUTHORIZE_PATH = "/authorize";
export const TOKEN_PATH = "/oauth/token";
export const REGISTER_PATH = "/oauth/register";

/** A day: a revoked client's tokens are deleted at once, and fewer refreshes spare KV's 1,000 writes a day. */
const ACCESS_TOKEN_TTL_SECONDS = 86_400;
/** A client stays connected while it's used at least every 30 days. */
const REFRESH_IDLE_TTL_SECONDS = 30 * 86_400;

/** What a grant carries to the MCP handler: the lowercase email that signed in. */
export interface McpProps {
  email: string;
}

/** What a grant's metadata records: the name the client was approved under. */
export interface McpGrantMetadata {
  clientName: string;
}

/**
 * The user id grants are stored under: a hash of the email, because the library puts it in
 * authorization codes, which travel in the client's redirect URL.
 */
export async function toGrantUserId(email: string): Promise<string> {
  return `u_${(await hashSha256(`mcp-user:${email.trim().toLowerCase()}`)).slice(0, 32)}`;
}

type Handler = { fetch(request: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response> };

const providers = new Map<string, OAuthProvider<Env>>();

/** The provider for the origin a request arrived at. */
export function findOAuthServer(origin: string, app: Handler, mcp: Handler): OAuthProvider<Env> {
  let provider = providers.get(origin);
  if (!provider) {
    provider = new OAuthProvider<Env>({
      apiRoute: MCP_PATH,
      apiHandler: mcp as never,
      defaultHandler: app as never,
      authorizeEndpoint: AUTHORIZE_PATH,
      tokenEndpoint: TOKEN_PATH,
      clientRegistrationEndpoint: REGISTER_PATH,
      clientIdMetadataDocumentEnabled: true,
      resourceMetadata: { resource: `${origin}${MCP_PATH}`, authorization_servers: [origin], resource_name: "wishbox" },
      accessTokenTTL: ACCESS_TOKEN_TTL_SECONDS,
      refreshTokenIdleTTL: REFRESH_IDLE_TTL_SECONDS,
    });
    providers.set(origin, provider);
  }
  return provider;
}
