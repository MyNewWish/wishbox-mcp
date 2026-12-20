// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The page at the Worker's root: a public setup checklist until a sign-in provider has both its secrets, then
 * sign-in, and the guide to connecting clients for an allowed email signed in. It shows whether each secret is
 * set, never its value.
 */
import { listSignInProviders, type SignInProvider } from "../auth/allowlist";
import { SIGN_IN_PROVIDER_CONFIGS } from "../auth/sign-in-providers";
import type { Env } from "../env";
import { buildCallbackUrl } from "../mcp/authorize-routes";
import { instructionsInUse } from "../mcp/instructions";
import { readRetentionDays } from "../memories/retention";
import { escapeHtml, renderPage, renderSignedInHeader } from "./pages";
import { SECURITY_HEADERS } from "./security-headers";

/** Shows each copy button and makes it copy its target's text. Optional: the text stays selectable without it. */
const COPY_SCRIPT =
  'for(const b of document.querySelectorAll("button[data-copy]")){b.hidden=false;b.onclick=()=>navigator.clipboard.writeText(document.getElementById(b.dataset.copy).textContent)}';

/** The line each agent's instructions file gets, so the trigger holds where an agent ignores the server's instructions. */
const PASTE_IN_LINE = "When my message starts with `wishbox`, use the wishbox MCP tools. Otherwise don't use them.";

/** The page for this request's origin, as `signedInEmail` (an allowed email, or null when signed out) sees it. */
export async function renderHomePage(env: Env, origin: string, signedInEmail: string | null): Promise<Response> {
  const providers = listSignInProviders(env);
  // Both steps of the checklist: someone allowed in, and a way to sign in.
  const isSetUp = providers.length > 0 && Boolean(env.ALLOWED_EMAILS?.trim());
  const content = !isSetUp ? renderSetupChecklist(env, origin) : signedInEmail ? renderConnectGuide(env, origin, signedInEmail) : renderSignIn(providers);
  const body = content + `<script>${COPY_SCRIPT}</script>`;
  const scriptHash = await hashScript(COPY_SCRIPT);
  // no-store: after signing out, the back button mustn't show the guide from the browser's cache.
  const headers = new Headers({ "Content-Security-Policy": `${SECURITY_HEADERS["Content-Security-Policy"]}; script-src '${scriptHash}'`, "Cache-Control": "no-store" });
  return renderPage(isSetUp ? "wishbox" : "Set up wishbox", body, 200, headers);
}

function renderSetupChecklist(env: Env, origin: string): string {
  const githubCallbackUrl = buildCallbackUrl(origin, "github");
  const googleCallbackUrl = buildCallbackUrl(origin, "google");
  return `<p>wishbox is deployed. Two steps before anyone can use it. Add each value in the Cloudflare dashboard: Workers &amp; Pages, this Worker, Settings, Variables and Secrets, then reload this page.</p>
<h2>Step 1: Who can use wishbox</h2>
<p>Add <code>ALLOWED_EMAILS</code>: the emails that can use wishbox, separated by commas, for example <code>you@example.com,partner@example.com</code>.</p>
<ul>
${renderStatus("ALLOWED_EMAILS", env.ALLOWED_EMAILS)}
</ul>
<h2>Step 2: Sign-in with GitHub or Google</h2>
<p>Set up one of them; both also works.</p>
<h3>GitHub</h3>
<p>Open <a href="https://github.com/settings/applications/new">GitHub's New OAuth App page</a> and fill in:</p>
<ul>
<li>Application name: <code>wishbox</code></li>
<li>Homepage URL: <code>${escapeHtml(origin)}</code></li>
<li>Authorization callback URL: ${renderCopyable("github-callback", githubCallbackUrl)}</li>
<li>Leave Enable Device Flow unticked.</li>
</ul>
<p>Click Register application, then Generate a new client secret. Add the app's Client ID as <code>GITHUB_CLIENT_ID</code> and its client secret as <code>GITHUB_CLIENT_SECRET</code>, both of the type Secret.</p>
<ul>
${renderStatus("GITHUB_CLIENT_ID", env.GITHUB_CLIENT_ID)}
${renderStatus("GITHUB_CLIENT_SECRET", env.GITHUB_CLIENT_SECRET)}
</ul>
<h3>Google</h3>
<p>In the <a href="https://console.cloud.google.com/apis/credentials">Google Cloud console</a>, create an OAuth client ID of type Web application with this authorized redirect URI: ${renderCopyable("google-callback", googleCallbackUrl)}</p>
<p>Add its client ID as <code>GOOGLE_CLIENT_ID</code> and its client secret as <code>GOOGLE_CLIENT_SECRET</code>, both of the type Secret.</p>
<ul>
${renderStatus("GOOGLE_CLIENT_ID", env.GOOGLE_CLIENT_ID)}
${renderStatus("GOOGLE_CLIENT_SECRET", env.GOOGLE_CLIENT_SECRET)}
</ul>`;
}

function renderSignIn(providers: SignInProvider[]): string {
  const buttons = providers
    .map((p) => `<form method="post" action="/auth/${p}/sign-in"><button>Sign in with ${SIGN_IN_PROVIDER_CONFIGS[p].name}</button></form>`)
    .join("\n");
  return `<p>Sign in with an allowed email to see how to connect your AI apps.</p>\n${buttons}`;
}

function renderConnectGuide(env: Env, origin: string, email: string): string {
  const mcpUrl = `${origin}/mcp`;
  const isBuiltIn = !env.WISHBOX_INSTRUCTIONS?.trim();
  return `${renderSignedInHeader(email)}
<p><a href="/memories">Notes</a>: see and search your notes.</p>
<p>wishbox keeps notes that all your AI sessions share. Connect each AI app with this MCP URL: ${renderCopyable("mcp-url", mcpUrl)}</p>
${renderAgentSections(mcpUrl)}
<h2>Trigger words</h2>
<p>The AI uses wishbox only when your message starts with <code>wishbox</code>:</p>
<ul>
<li><code>wishbox save &lt;text&gt;</code> saves the text as a note.</li>
<li><code>wishbox recent [n]</code> shows the newest notes, 5 unless a number is given (at most 50).</li>
<li><code>wishbox search &lt;what&gt;</code> finds notes containing any of the related keywords the AI comes up with, best match first.</li>
<li><code>wishbox update &lt;id&gt; &lt;text&gt;</code> replaces that note's text, keeping its id.</li>
<li><code>wishbox delete &lt;id&gt;</code> deletes that note for good.</li>
</ul>
<p>Saying "remember this" without <code>wishbox</code> leaves it to your AI app.</p>
<h2>How long things are kept</h2>
<p>A note is deleted ${readRetentionDays(env)} days after it was last saved or updated (<code>RETENTION_DAYS</code>). Expired notes are deleted every day.</p>
<h2>Instructions in use</h2>
<p>${isBuiltIn ? "The built-in instructions:" : "From <code>WISHBOX_INSTRUCTIONS</code>:"}</p>
<pre>${escapeHtml(instructionsInUse(env))}</pre>
<p>To replace them, add a variable <code>WISHBOX_INSTRUCTIONS</code> in the Cloudflare dashboard: Workers &amp; Pages, wishbox, Settings, Variables and Secrets. A client sees changed instructions only after it reconnects.</p>`;
}

/**
 * One section per agent that the reader opens and closes, each with its setup, how sign-in starts, any plan limit
 * and the line for its instructions file. Steps follow each vendor's docs as checked on 2026-12-20
 * (.scratch/v1.1/agent-connect.md lists the pages).
 */
function renderAgentSections(mcpUrl: string): string {
  const jsonUrl = JSON.stringify(mcpUrl);
  const renderSection = (id: string, agent: string, steps: string, instructionsFile: string): string =>
    `<details><summary>${agent}</summary>
${steps}
<p>Add this line to ${instructionsFile}, so the trigger works even where the agent ignores wishbox's instructions: ${renderCopyable(`${id}-line`, PASTE_IN_LINE)}</p>
</details>`;
  return `<h2>Connect your agent</h2>
${renderSection(
  "claude-code",
  "Claude Code",
  `<p>Run: ${renderCopyable("claude-code", `claude mcp add --transport http wishbox ${mcpUrl}`)}</p>
<p>To sign in, run <code>/mcp</code> in a session and pick wishbox, or run <code>claude mcp login wishbox</code> in a terminal. Your browser opens.</p>`,
  "<code>CLAUDE.md</code>",
)}
${renderSection(
  "claude-ai",
  "claude.ai and Claude Desktop",
  `<p>On claude.ai open Customize, Connectors, Add, Add custom connector. Enter this URL: ${renderCopyable("claude-ai", mcpUrl)}</p>
<p>Keep the detected OAuth sign-in and click Add. Then click Connect on the connector and sign in. Claude Desktop uses the same connectors. Turn wishbox on in a chat from its + menu, Connectors.</p>
<p>The Free plan allows one custom connector. On Team and Enterprise an Owner adds it in Organization settings, Connectors, then members connect.</p>`,
  "your Project's instructions",
)}
${renderSection(
  "codex",
  "Codex",
  `<p>Run: ${renderCopyable("codex", `codex mcp add wishbox --url ${mcpUrl}`)}</p>
<p>Or add to <code>~/.codex/config.toml</code>:</p>
${renderCopyableBlock("codex-config", `[mcp_servers.wishbox]\nurl = ${jsonUrl}`)}
<p>To sign in, run <code>codex mcp login wishbox</code>. In the IDE extension and the desktop app, select Authenticate.</p>`,
  "<code>AGENTS.md</code>",
)}
${renderSection(
  "chatgpt",
  "ChatGPT",
  `<p>On ChatGPT on the web open Plugins, +, Add custom MCP server. Name it wishbox and enter this URL: ${renderCopyable("chatgpt", mcpUrl)}</p>
<p>Choose OAuth, accept the warning, create it as a plugin and install it. Then mention it with @ in a new chat. When sign-in starts is not spelled out in OpenAI's docs.</p>
<p>It needs a Business, Enterprise or Edu workspace, on the web only. In Business only an admin or owner can add it; in Enterprise and Edu an admin can let members add it. OpenAI's docs give no way for Free, Plus or Pro.</p>`,
  "your custom instructions",
)}
${renderSection(
  "gemini",
  "Gemini CLI",
  `<p>Run: ${renderCopyable("gemini", `gemini mcp add --transport http wishbox ${mcpUrl}`)}</p>
<p>Sign-in starts by itself on first use and opens your browser, so it needs a local browser, not SSH. To start it yourself run <code>/mcp auth wishbox</code>.</p>`,
  "<code>GEMINI.md</code>",
)}
${renderSection(
  "cursor",
  "Cursor",
  `<p>Add to <code>~/.cursor/mcp.json</code>, or <code>.cursor/mcp.json</code> in a project:</p>
${renderCopyableBlock("cursor-config", JSON.stringify({ mcpServers: { wishbox: { url: mcpUrl } } }, null, 2))}
<p>Cursor signs in with OAuth, but its docs do not say how sign-in starts. Look for wishbox in Cursor's MCP settings and click Connect or Needs authentication there.</p>`,
  "<code>AGENTS.md</code>",
)}
${renderSection(
  "vscode",
  "VS Code with GitHub Copilot",
  `<p>Add to <code>.vscode/mcp.json</code>, or run MCP: Add Server:</p>
${renderCopyableBlock("vscode-config", JSON.stringify({ servers: { wishbox: { type: "http", url: mcpUrl } } }, null, 2))}
<p>A browser opens to sign in the first time; if it doesn't, choose Authenticate in the server's menu.</p>
<p>On Copilot Business and Enterprise the policy "MCP servers in Copilot" must be on.</p>`,
  "<code>.github/copilot-instructions.md</code>",
)}
${renderSection(
  "other",
  "Other MCP clients",
  `<p>Any client that speaks MCP over Streamable HTTP with OAuth sign-in can connect with this URL: ${renderCopyable("other", mcpUrl)}</p>
<p>The first time, your browser opens: approve the client, then sign in with an email on the allowlist.</p>`,
  "the client's instructions file",
)}`;
}

/** Multi-line text the reader may copy, such as a config file entry. */
function renderCopyableBlock(id: string, text: string): string {
  return `<pre id="${id}">${escapeHtml(text)}</pre><button type="button" data-copy="${id}" hidden>Copy</button>`;
}

/** Text the reader may copy: always selectable, with a button that appears only when the script runs. */
function renderCopyable(id: string, text: string): string {
  return `<code id="${id}">${escapeHtml(text)}</code> <button type="button" data-copy="${id}" hidden>Copy</button>`;
}

function renderStatus(name: string, value: string | undefined): string {
  return `<li><code>${name}</code>: ${value?.trim() ? "set" : "missing"}</li>`;
}

/** The CSP source that allows exactly this inline script. */
async function hashScript(script: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(script));
  return `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
}
