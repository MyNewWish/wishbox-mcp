// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * The page at the Worker's root: a public setup checklist until ALLOWED_EMAILS and a sign-in provider are set, then
 * sign-in; a signed-in email goes on to Notes. It shows whether each secret is set, never its value.
 */
import { listSignInProviders, type SignInProvider } from "../auth/allowlist";
import { SIGN_IN_PROVIDER_CONFIGS } from "../auth/sign-in-providers";
import type { Env } from "../env";
import { buildCallbackUrl } from "../mcp/authorize-routes";
import { buildCopyScriptHeaders, COPY_SCRIPT_HTML, renderCopyable } from "./copy-script";
import { escapeHtml, renderPage } from "./pages";

/** Each sign-in provider's mark for its button. */
const PROVIDER_ICONS: Record<SignInProvider, string> = {
  github:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/></svg>',
  google:
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M21 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h5.1a4.4 4.4 0 0 1-1.9 2.9v2.4h3A9 9 0 0 0 21 12.2z"/><path d="M12 21a9 9 0 0 0 6.2-2.3l-3-2.4a5.6 5.6 0 0 1-8.3-2.9H3.8v2.4A9 9 0 0 0 12 21z"/><path d="M6.9 13.4a5.4 5.4 0 0 1 0-3.4V7.6H3.8a9 9 0 0 0 0 8.2z"/><path d="M12 6.6a4.9 4.9 0 0 1 3.4 1.3l2.6-2.6A8.7 8.7 0 0 0 12 3a9 9 0 0 0-8.2 4.6L6.9 10A5.4 5.4 0 0 1 12 6.6z"/></svg>',
};

/** The page for this request's origin, as `signedInEmail` (an allowed email, or null when signed out) sees it. */
export async function renderHomePage(env: Env, origin: string, signedInEmail: string | null): Promise<Response> {
  const providers = listSignInProviders(env);
  // Both steps of the checklist: someone allowed in, and a way to sign in.
  const isSetUp = providers.length > 0 && Boolean(env.ALLOWED_EMAILS?.trim());
  // no-store: after signing out, the back button mustn't show a signed-in answer from the browser's cache.
  if (!isSetUp) return renderPage("Set up wishbox", renderSetupChecklist(env, origin) + COPY_SCRIPT_HTML, 200, await buildCopyScriptHeaders());
  if (signedInEmail) return new Response(null, { status: 302, headers: { location: "/memories", "Cache-Control": "no-store" } });
  return renderPage("Sign in", renderSignIn(providers), 200, new Headers({ "Cache-Control": "no-store" }));
}

function renderSetupChecklist(env: Env, origin: string): string {
  const githubCallbackUrl = buildCallbackUrl(origin, "github");
  const googleCallbackUrl = buildCallbackUrl(origin, "google");
  return `<p class="setup">wishbox is deployed. Two steps before anyone can use it. Add each value in the Cloudflare dashboard: Workers &amp; Pages, this Worker, Settings, Variables and Secrets, then reload this page.</p>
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
    .map((p) => `<form method="post" action="/auth/${p}/sign-in"><button class="button provider">${PROVIDER_ICONS[p]}Continue with ${SIGN_IN_PROVIDER_CONFIGS[p].name}</button></form>`)
    .join("\n");
  return `<p class="muted">Your notes, shared by all your AI sessions. Only allowed emails can sign in.</p>
${buttons}
<p class="small">Not on the list? Ask the owner of this wishbox to add your email.</p>`;
}

function renderStatus(name: string, value: string | undefined): string {
  return `<li><code>${name}</code>: ${value?.trim() ? "set" : "missing"}</li>`;
}
