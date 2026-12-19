// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * /mcp: the MCP server over Streamable HTTP, stateless (a fresh server per request, nothing kept
 * between calls). workers-oauth-provider has already checked the bearer token; this checks the email
 * that signed the client in is still allowed, then serves the tools.
 */
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { isEmailAllowed } from "../auth/allowlist";
import { ensureMigrated } from "../db/migrate";
import type { Env } from "../env";
import { instructionsInUse, registerPrompts } from "./instructions";
import type { McpProps } from "./oauth-server";
import { registerTools } from "./tools";

const SERVER_INFO = { name: "wishbox", title: "wishbox", version: "1.0.0" };

/** Who is calling: tools act only on this email's data. */
export interface ToolContext {
  env: Env;
  /** The allowed, lowercase email that signed this client in. */
  email: string;
}

/** Builds the server for one request, with every tool bound to this caller. Tools are registered here. */
function buildServer(ctx: ToolContext): McpServer {
  const server = new McpServer(SERVER_INFO, { capabilities: { tools: {} }, instructions: instructionsInUse(ctx.env) });
  registerPrompts(server);
  registerTools(server, ctx);
  return server;
}

/** The handler workers-oauth-provider calls for /mcp with a valid token. */
export const mcpApiHandler = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext & { props?: McpProps }): Promise<Response> {
    const email = ctx.props?.email;
    // The allowlist is checked on every call: removing an email cuts off its clients at once.
    if (!email || !isEmailAllowed(env, email)) return new Response("This email isn't allowed to use this wishbox any more.", { status: 403 });
    await ensureMigrated(env.DB);
    return createMcpHandler(() => buildServer({ env, email })).fetch(request);
  },
};
