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
import { escapeHtml, renderPage } from "./pages";
import { SECURITY_HEADERS } from "./security-headers";

/** Shows each copy button and makes it copy its target's text. Optional: the text stays selectable without it. */
const COPY_SCRIPT =
  'for(const b of document.querySelectorAll("button[data-copy]")){b.hidden=false;b.onclick=()=>navigator.clipboard.writeText(document.getElementById(b.dataset.copy).textContent)}';

/** The page for this request's origin, as `signedInEmail` (an allowed email, or null when signed out) sees it. */
export async function renderHomePage(env: Env, origin: string, signedInEmail: string | null): Promise<Response> {
  const providers = listSignInProviders(env);
  const isSetUp = providers.length > 0;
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
  return `<p>wishbox is deployed. Nobody can sign in until a sign-in provider is set up.</p>
<h2>1. Make a GitHub OAuth app</h2>
<p>Open <a href="https://github.com/settings/applications/new">GitHub's New OAuth App page</a> and fill in:</p>
<ul>
<li>Application name: <code>wishbox</code></li>
<li>Homepage URL: <code>${escapeHtml(origin)}</code></li>
<li>Authorization callback URL: ${renderCopyable("github-callback", githubCallbackUrl)}</li>
<li>Leave Enable Device Flow unticked.</li>
</ul>
<p>Click Register application, then Generate a new client secret.</p>
<h2>2. Add the secrets in Cloudflare</h2>
<p>In the Cloudflare dashboard open Workers &amp; Pages, this Worker, Settings, Variables and Secrets. Click Add, choose the type Secret, and add the app's Client ID as <code>GITHUB_CLIENT_ID</code> and its client secret as <code>GITHUB_CLIENT_SECRET</code>. Then reload this page.</p>
<ul>
${renderStatus("GITHUB_CLIENT_ID", env.GITHUB_CLIENT_ID)}
${renderStatus("GITHUB_CLIENT_SECRET", env.GITHUB_CLIENT_SECRET)}
${renderStatus("ALLOWED_EMAILS", env.ALLOWED_EMAILS)}
</ul>
<p><code>ALLOWED_EMAILS</code> is a plain variable in the same place: the emails that may sign in, separated by commas.</p>
<h2>Optional: Google sign-in</h2>
<p>In the <a href="https://console.cloud.google.com/apis/credentials">Google Cloud console</a>, create an OAuth client ID of type Web application with this authorized redirect URI: ${renderCopyable("google-callback", googleCallbackUrl)}</p>
<p>Add its client ID and secret as the secrets <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code>.</p>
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
  return `<form method="post" action="/auth/sign-out"><p>Signed in as ${escapeHtml(email)} <button>Sign out</button></p></form>
<p><a href="/memories">Memories</a>: see and search your notes.</p>
<p>wishbox keeps notes that all your AI sessions share. Connect each AI app with this MCP URL: ${renderCopyable("mcp-url", mcpUrl)}</p>
<h2>Claude Code</h2>
<p>${renderCopyable("claude-code", `claude mcp add --transport http wishbox ${mcpUrl}`)}</p>
<h2>Claude Desktop and claude.ai</h2>
<p>Open Settings, Connectors, Add custom connector. Enter the name <code>wishbox</code> and the MCP URL above, then click Connect.</p>
<h2>Other MCP clients</h2>
<p>Any client that speaks MCP over HTTP with OAuth sign-in can connect with the MCP URL. The first time, your browser opens: approve the client, then sign in with an email on the allowlist.</p>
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
