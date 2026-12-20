// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Approving an MCP client. GET /authorize checks the client's request and shows the consent page; its
 * form posts back here, and on approval the browser goes on to GitHub or Google (auth/routes.ts handles
 * the return). An approval is remembered in a signed cookie, so each client is approved once per browser.
 */
import { AuthorizationError, CimdFetchError, type AuthRequest, type ConsentDescription, type OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import { Hono, type Context } from "hono";
import { listSignInProviders, SIGN_IN_PROVIDERS, type SignInProvider } from "../auth/allowlist";
import { readCookieKey } from "../auth/cookie-key";
import { SIGN_IN_PROVIDER_CONFIGS } from "../auth/sign-in-providers";
import { createPkceChallenge, createRandomToken } from "../crypto";
import type { AppEnv } from "../http/app-env";
import { escapeHtml, renderPage } from "../http/pages";
import { requireSameOrigin } from "../http/same-origin";

/** What the provider's callback needs back, kept by workers-oauth-provider with the request. */
export interface UpstreamData {
  provider: SignInProvider;
  codeVerifier: string;
}

/** The MCP authorisation helpers workers-oauth-provider puts on the env. */
export function readHelpers(c: Context<AppEnv>): OAuthHelpers {
  const helpers = c.env.OAUTH_PROVIDER;
  if (!helpers) throw new Error("OAUTH_PROVIDER is missing: requests must pass through the OAuth provider.");
  return helpers;
}

/** The callback URL a provider's app must have registered. */
export function buildCallbackUrl(origin: string, provider: SignInProvider): string {
  return `${origin}/auth/${provider}/callback`;
}

/** A plain error page, for requests that can't safely be sent back to the client. */
export function showError(message: string, status = 400, headers?: Headers): Response {
  return renderPage("Couldn't connect", `<p>${escapeHtml(message)}</p><p>Start connecting again from your AI app.</p>`, status, headers);
}

/** Whether this value names a sign-in provider wishbox knows. */
export function isSignInProvider(value: unknown): value is SignInProvider {
  return (SIGN_IN_PROVIDERS as readonly unknown[]).includes(value);
}

/** The consent page. Every string from the client is escaped. */
function renderConsent(details: ConsentDescription, handle: string, providers: SignInProvider[], headers: Headers): Response {
  const client = escapeHtml(details.clientName);
  const domain = details.clientDomain ? ` (${escapeHtml(details.clientDomain)})` : "";
  const loopback = details.redirectIsLoopback ? " That is an app on this computer: approve only if you just started connecting it." : "";
  const buttons = providers.map((p) => `<button name="provider" value="${p}">Approve and sign in with ${SIGN_IN_PROVIDER_CONFIGS[p].name}</button>`).join("");
  return renderPage(
    "Connect an AI app to wishbox",
    `<p><strong>${client}</strong>${domain} asks to use your wishbox. After you sign in, it is sent to <strong>${escapeHtml(details.redirectHost)}</strong>.${loopback}</p>
<form method="post" action="/authorize"><input type="hidden" name="handle" value="${escapeHtml(handle)}">
<input type="hidden" name="decision" value="approve">${buttons}</form>
<form method="post" action="/authorize"><input type="hidden" name="handle" value="${escapeHtml(handle)}"><button name="decision" value="deny">Deny</button></form>`,
    200,
    headers,
  );
}

/** Sends the browser to the provider's sign-in, carrying the approved request in workers-oauth-provider's state. */
async function startUpstream(c: Context<AppEnv>, request: AuthRequest, provider: SignInProvider, headers: Headers): Promise<Response> {
  const data: UpstreamData = { provider, codeVerifier: createRandomToken() };
  const upstream = await readHelpers(c).beginUpstream(request, { data, headers });
  upstream.headers.set("location", await buildProviderSignInUrl(c, provider, upstream.state, data.codeVerifier));
  return new Response(null, { status: 302, headers: upstream.headers });
}

/** The provider's sign-in URL, coming back to this Worker's callback with `state`. Used by MCP and page sign-in alike. */
export async function buildProviderSignInUrl(c: Context<AppEnv>, provider: SignInProvider, state: string, codeVerifier: string): Promise<string> {
  const config = SIGN_IN_PROVIDER_CONFIGS[provider];
  const url = new URL(config.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: config.readClient(c.env).clientId,
    redirect_uri: buildCallbackUrl(new URL(c.req.url).origin, provider),
    response_type: "code",
    scope: config.scope,
    state,
    code_challenge: await createPkceChallenge(codeVerifier),
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

/** Turns the library's refusals into a redirect to the client or a plain page. */
function handleAuthorizationError(error: unknown): Response {
  if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302);
  if (error instanceof AuthorizationError) return showError(error.description);
  if (error instanceof CimdFetchError) return showError("This app couldn't be verified: its client metadata document didn't load.");
  throw error;
}

/** GET and POST /authorize: mounted at the root. */
export const authorizeRoutes = new Hono<AppEnv>();

authorizeRoutes.get("/authorize", async (c) => {
  const helpers = readHelpers(c);
  const providers = listSignInProviders(c.env);
  try {
    const request = await helpers.parseAuthRequest(c.req.raw);
    // With one provider there is nothing to choose, so a client approved before goes straight to sign-in.
    const [onlyProvider] = providers;
    if (providers.length === 1 && onlyProvider && (await helpers.isConsentRemembered(c.req.raw, request, { secret: await readCookieKey(c.env) }))) {
      return startUpstream(c, request, onlyProvider, new Headers());
    }
    const consent = await helpers.beginConsent(request);
    return renderConsent(await helpers.describeConsent(request), consent.handle, providers, consent.headers);
  } catch (error) {
    return handleAuthorizationError(error);
  }
});

authorizeRoutes.post("/authorize", requireSameOrigin(), async (c) => {
  const helpers = readHelpers(c);
  const form = await c.req.parseBody();
  const handle = typeof form.handle === "string" ? form.handle : "";
  try {
    if (form.decision !== "approve") {
      const denied = await helpers.denyConsent(c.req.raw, handle);
      return new Response(null, { status: 302, headers: denied.headers });
    }
    if (!isSignInProvider(form.provider) || !listSignInProviders(c.env).includes(form.provider)) return showError("Choose how to sign in.");
    const approved = await helpers.approveConsent(c.req.raw, handle, { remember: { secret: await readCookieKey(c.env) } });
    return startUpstream(c, approved.request, form.provider, approved.headers);
  } catch (error) {
    return handleAuthorizationError(error);
  }
});
