// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * /connect: the Connect page, how to connect each AI app, for a signed-in email. The app shown is chosen by a link
 * (`?app=`), so the page needs no script beyond its optional copy buttons.
 */
import { Hono } from "hono";
import type { Env } from "../env";
import { instructionsInUse } from "../mcp/instructions";
import { buildCopyScriptHeaders, COPY_SCRIPT_HTML, renderCopyable, renderCopyableBlock } from "./copy-script";
import { escapeHtml, renderSignedInPage } from "./pages";
import { requirePageSession, type SignedInEnv } from "./require-page-session";

/** The line each app's instructions file gets, so the trigger holds where an app ignores the server's instructions. */
const PASTE_IN_LINE = "When my message starts with `wishbox`, use the wishbox MCP tools. Otherwise don't use them.";

/** One AI app's steps; every HTML field is already escaped. */
interface ConnectApp {
  key: string;
  name: string;
  addHtml: string;
  signInHtml: string;
  /** A plan or policy limit, shown as a notice; null when there is none. */
  limit: string | null;
  /** Where the trigger line goes, as HTML. */
  instructionsFileHtml: string;
}

/** The /connect routes. */
export const connectRoutes = new Hono<SignedInEnv>();

connectRoutes.use(requirePageSession());

connectRoutes.get("/", async (c) => {
  const mcpUrl = `${new URL(c.req.url).origin}/mcp`;
  const apps = listApps(mcpUrl);
  const app = apps.find((a) => a.key === c.req.query("app")) ?? apps[0]!;
  const appLinks = apps.map((a) => `<a href="/connect?app=${a.key}"${a === app ? ' aria-current="true"' : ""}>${a.name}</a>`).join("\n");
  const mainHtml = `<div><h1>Connect an AI app</h1>
<p class="muted">Add wishbox once in each app. The first time, a browser opens: sign in with your allowed email.</p></div>
<section class="card url" aria-label="MCP URL"><strong>Your MCP URL</strong> ${renderCopyable("mcp-url", mcpUrl)}</section>
<div class="connect">
<nav class="apps" aria-label="AI apps">${appLinks}</nav>
${renderApp(app)}
</div>
${renderCommands(c.env)}
${COPY_SCRIPT_HTML}`;
  return renderSignedInPage({ title: "Connect an AI app", email: c.get("email"), tabUrl: "/connect", mainHtml, headers: await buildCopyScriptHeaders() });
});

/** The chosen app's three steps: add wishbox, sign in, and the optional trigger line, after any limit. */
function renderApp(app: ConnectApp): string {
  const limit = app.limit ? `\n<p class="notice warn">${app.limit}</p>` : "";
  return `<section class="card app" aria-labelledby="app-name"><h2 id="app-name">${app.name}</h2>${limit}
<div class="step"><h3>1 · Add wishbox</h3>
${app.addHtml}</div>
<div class="step"><h3>2 · Sign in</h3>
${app.signInHtml}</div>
<div class="step"><h3>3 · Optional: add this line to ${app.instructionsFileHtml}</h3>
<p class="muted">So the trigger works even where the app ignores wishbox's instructions.</p>
${renderCopyableBlock(`${app.key}-line`, PASTE_IN_LINE)}</div>
</section>`;
}

/** The five commands, and the instructions the AI gets in a disclosure. */
function renderCommands(env: Env): string {
  const isBuiltIn = !env.WISHBOX_INSTRUCTIONS?.trim();
  return `<section class="card commands" aria-labelledby="commands"><h2 id="commands">Then, in any connected app</h2>
<p>The AI uses wishbox only when your message starts with <code>wishbox</code>:</p>
<ul>
<li><code>wishbox save &lt;text&gt;</code> saves the text as a note</li>
<li><code>wishbox recent [n]</code> shows the newest notes, 5 unless a number is given (at most 50)</li>
<li><code>wishbox search &lt;what&gt;</code> finds notes containing any of the related keywords the AI comes up with</li>
<li><code>wishbox update &lt;id&gt; &lt;text&gt;</code> replaces that note's text, keeping its id</li>
<li><code>wishbox delete &lt;id&gt;</code> deletes that note for good</li>
</ul>
<details><summary>Instructions the AI gets</summary>
<p>${isBuiltIn ? "The built-in instructions:" : "From <code>WISHBOX_INSTRUCTIONS</code>:"}</p>
<pre>${escapeHtml(instructionsInUse(env))}</pre>
<p>To replace them, add a variable <code>WISHBOX_INSTRUCTIONS</code> in the Cloudflare dashboard: Workers &amp; Pages, wishbox, Settings, Variables and Secrets. A client sees changed instructions only after it reconnects.</p>
</details>
</section>`;
}

/**
 * Each app's setup, how sign-in starts, any plan limit and its instructions file. Steps follow each vendor's docs as
 * checked on 2026-12-20 (.scratch/v1.1/agent-connect.md lists the pages).
 */
function listApps(mcpUrl: string): ConnectApp[] {
  const runHtml = (key: string, command: string) => `<p>Run this in a terminal:</p>\n${renderCopyableBlock(key, command)}`;
  return [
    {
      key: "claude-code",
      name: "Claude Code",
      addHtml: runHtml("claude-code", `claude mcp add --transport http wishbox ${mcpUrl}`),
      signInHtml: "<p>Run <code>/mcp</code> in a session and pick wishbox, or run <code>claude mcp login wishbox</code> in a terminal. Your browser opens.</p>",
      limit: null,
      instructionsFileHtml: "<code>CLAUDE.md</code>",
    },
    {
      key: "claude-ai",
      name: "claude.ai &amp; Claude Desktop",
      addHtml: `<p>On claude.ai open Customize, Connectors, Add, Add custom connector. Enter this URL:</p>
${renderCopyableBlock("claude-ai", mcpUrl)}
<p>Keep the detected OAuth sign-in and click Add.</p>`,
      signInHtml: "<p>Click Connect on the connector and sign in. Claude Desktop uses the same connectors. Turn wishbox on in a chat from its + menu, Connectors.</p>",
      limit: "The Free plan allows one custom connector. On Team and Enterprise an Owner adds it in Organization settings, Connectors, then members connect.",
      instructionsFileHtml: "your Project's instructions",
    },
    {
      key: "codex",
      name: "Codex",
      addHtml: `${runHtml("codex", `codex mcp add wishbox --url ${mcpUrl}`)}
<p>Or add to <code>~/.codex/config.toml</code>:</p>
${renderCopyableBlock("codex-config", `[mcp_servers.wishbox]\nurl = ${JSON.stringify(mcpUrl)}`)}`,
      signInHtml: "<p>Run <code>codex mcp login wishbox</code>. In the IDE extension and the desktop app, select Authenticate.</p>",
      limit: null,
      instructionsFileHtml: "<code>AGENTS.md</code>",
    },
    {
      key: "chatgpt",
      name: "ChatGPT",
      addHtml: `<p>On ChatGPT on the web open Plugins, +, Add custom MCP server. Name it wishbox and enter this URL:</p>
${renderCopyableBlock("chatgpt", mcpUrl)}
<p>Choose OAuth, accept the warning, create it as a plugin and install it.</p>`,
      signInHtml: "<p>Mention it with @ in a new chat. When sign-in starts is not spelled out in OpenAI's docs.</p>",
      limit:
        "It needs a Business, Enterprise or Edu workspace, on the web only. In Business only an admin or owner can add it; in Enterprise and Edu an admin can let members add it. OpenAI's docs give no way for Free, Plus or Pro.",
      instructionsFileHtml: "your custom instructions",
    },
    {
      key: "gemini",
      name: "Gemini CLI",
      addHtml: runHtml("gemini", `gemini mcp add --transport http wishbox ${mcpUrl}`),
      signInHtml: "<p>Sign-in starts by itself on first use and opens your browser, so it needs a local browser, not SSH. To start it yourself run <code>/mcp auth wishbox</code>.</p>",
      limit: null,
      instructionsFileHtml: "<code>GEMINI.md</code>",
    },
    {
      key: "cursor",
      name: "Cursor",
      addHtml: `<p>Add to <code>~/.cursor/mcp.json</code>, or <code>.cursor/mcp.json</code> in a project:</p>
${renderCopyableBlock("cursor-config", JSON.stringify({ mcpServers: { wishbox: { url: mcpUrl } } }, null, 2))}`,
      signInHtml: "<p>Cursor signs in with OAuth, but its docs do not say how sign-in starts. Look for wishbox in Cursor's MCP settings and click Connect or Needs authentication there.</p>",
      limit: null,
      instructionsFileHtml: "<code>AGENTS.md</code>",
    },
    {
      key: "vscode",
      name: "VS Code with GitHub Copilot",
      addHtml: `<p>Add to <code>.vscode/mcp.json</code>, or run MCP: Add Server:</p>
${renderCopyableBlock("vscode-config", JSON.stringify({ servers: { wishbox: { type: "http", url: mcpUrl } } }, null, 2))}`,
      signInHtml: "<p>A browser opens to sign in the first time; if it doesn't, choose Authenticate in the server's menu.</p>",
      limit: 'On Copilot Business and Enterprise the policy "MCP servers in Copilot" must be on.',
      instructionsFileHtml: "<code>.github/copilot-instructions.md</code>",
    },
    {
      key: "other",
      name: "Other MCP clients",
      addHtml: `<p>Any client that speaks MCP over Streamable HTTP with OAuth sign-in can connect with this URL:</p>
${renderCopyableBlock("other", mcpUrl)}`,
      signInHtml: "<p>The first time, your browser opens: approve the client, then sign in with an email on the allowlist.</p>",
      limit: null,
      instructionsFileHtml: "the client's instructions file",
    },
  ];
}
