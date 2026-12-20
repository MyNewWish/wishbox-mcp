// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The Worker: the MCP server at /mcp with its OAuth sign-in (/authorize, /auth, /oauth), the page at the
 * root (its own sign-in is under /auth too), the signed-in Notes and Connect pages, and the daily job.
 */
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { listSignInProviders } from "./auth/allowlist";
import { readSessionEmail, SESSION_COOKIE } from "./auth/page-session";
import { authRoutes } from "./auth/routes";
import { ensureMigrated } from "./db/migrate";
import type { Env } from "./env";
import type { AppEnv } from "./http/app-env";
import { connectRoutes } from "./http/connect-page";
import { renderHomePage } from "./http/home-page";
import { escapeHtml, renderPage } from "./http/pages";
import { addSecurityHeaders } from "./http/security-headers";
import { memoriesRoutes } from "./http/memories-page";
import { authorizeRoutes } from "./mcp/authorize-routes";
import { mcpApiHandler } from "./mcp/mcp-handler";
import { findOAuthServer } from "./mcp/oauth-server";
import { deleteExpiredMemories } from "./memories/memory-store";

/** Paths that need a sign-in provider: /mcp, the sign-in routes, the OAuth endpoints and the signed-in pages. */
const SIGN_IN_PATH = /^\/(mcp|authorize|auth|oauth|memories|connect)(\/|$)/;

const app = new Hono<AppEnv>();

app.use(addSecurityHeaders());
app.use(async (c, next) => {
  try {
    await ensureMigrated(c.env.DB);
  } catch (error) {
    console.error("migrations failed", error);
    return renderPage("Not ready", "<p>The database isn't ready. Try again in a moment.</p>", 500);
  }
  await next();
});

app.get("/", async (c) => renderHomePage(c.env, new URL(c.req.url).origin, await readSessionEmail(c.env, getCookie(c, SESSION_COOKIE))));
app.route("/auth", authRoutes);
app.route("/memories", memoriesRoutes);
app.route("/connect", connectRoutes);
app.route("/", authorizeRoutes);

app.notFound(() => renderPage("Not found", "<p>No such page.</p>", 404));
app.onError((error) => {
  console.error(error);
  return renderPage("Something went wrong", "<p>Something went wrong. Try again.</p>", 500);
});

/** The refusal while no sign-in provider has both its secrets: nobody can get in yet. */
function refuseUntilSetUp(origin: string): Response {
  const root = escapeHtml(`${origin}/`);
  return renderPage("wishbox isn't set up yet", `<p>Sign-in isn't set up. Open <a href="${root}">${root}</a> to see what's left to do.</p>`, 503);
}

/**
 * The Worker's entry: Cloudflare requires it as the default export. Requests pass through the MCP
 * OAuth provider, which serves discovery, tokens and /mcp, and hands everything else to the app.
 */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    if (SIGN_IN_PATH.test(url.pathname) && listSignInProviders(env).length === 0) return refuseUntilSetUp(url.origin);
    return findOAuthServer(url.origin, app, mcpApiHandler).fetch(request, env, ctx);
  },
  async scheduled(_controller, env) {
    await ensureMigrated(env.DB);
    const deletedCount = await deleteExpiredMemories(env);
    console.log(`daily job: deleted ${deletedCount} expired memories`);
  },
} satisfies ExportedHandler<Env>;
