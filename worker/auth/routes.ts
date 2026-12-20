// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * /auth/:signInProvider/callback: GitHub or Google sends the browser back here after sign-in. The
 * provider's email must be verified and on the allowlist; only then is the client given a grant. The root
 * page's own sign-in comes back to the same URL, told apart by its state, and gets a page session instead.
 */
import { AuthorizationError, authorizationErrorRedirect } from "@cloudflare/workers-oauth-provider";
import { Hono, type Context } from "hono";
import { getCookie } from "hono/cookie";
import type { AppEnv } from "../http/app-env";
import { escapeHtml, renderPage } from "../http/pages";
import { requireSameOrigin } from "../http/same-origin";
import { buildCallbackUrl, buildProviderSignInUrl, isSignInProvider, readHelpers, showError, type UpstreamData } from "../mcp/authorize-routes";
import { toGrantUserId, type McpGrantMetadata, type McpProps } from "../mcp/oauth-server";
import { isEmailAllowed, listSignInProviders, type SignInProvider } from "./allowlist";
import { beginPageSignIn, CLEAR_PAGE_STATE_COOKIE, CLEAR_SESSION_COOKIE, createSessionCookie, PAGE_STATE_COOKIE, takePageSignIn } from "./page-session";
import { isAppRejectionCode, SIGN_IN_PROVIDER_CONFIGS, SignInProviderCodeError, SignInProviderError } from "./sign-in-providers";

/** The /auth routes. */
export const authRoutes = new Hono<AppEnv>();

/**
 * Asks the provider who signed in: the lowercase email when verified and allowed, otherwise the page to show.
 * `showFailure` words a failure for the flow that started the sign-in.
 */
async function readAllowedEmail(
  c: Context<AppEnv>,
  provider: SignInProvider,
  codeVerifier: string,
  headers: Headers,
  showFailure: (message: string, status: number) => Response,
): Promise<string | Response> {
  const config = SIGN_IN_PROVIDER_CONFIGS[provider];
  const rejectApp = () => showFailure(`${config.name} turned down wishbox's sign-in app. Check its client id, secret and callback URL.`, 502);

  const providerErrorCode = c.req.query("error");
  if (providerErrorCode) {
    console.error("sign-in refused by the provider", provider, providerErrorCode);
    return isAppRejectionCode(providerErrorCode) ? rejectApp() : showFailure("Sign-in failed. Try again.", 502);
  }

  let providerEmail;
  try {
    const origin = new URL(c.req.url).origin;
    providerEmail = await config.fetchEmail({ code: c.req.query("code") ?? "", codeVerifier, redirectUri: buildCallbackUrl(origin, provider), ...config.readClient(c.env) });
  } catch (error) {
    if (!(error instanceof SignInProviderError)) throw error;
    console.error("sign-in failed", error.message);
    return error instanceof SignInProviderCodeError && isAppRejectionCode(error.code) ? rejectApp() : showFailure("Sign-in failed. Try again.", 502);
  }

  if (!providerEmail?.isVerified) {
    return renderPage("This email isn't verified", "<p>Verify your primary email with the provider, then connect again.</p>", 403, headers);
  }
  const email = providerEmail.email.trim().toLowerCase();
  if (!isEmailAllowed(c.env, email)) {
    return renderPage("This email isn't allowed", `<p>${escapeHtml(email)} isn't on this wishbox's list of allowed emails. Ask its owner to add it.</p>`, 403, headers);
  }
  return email;
}

authRoutes.get("/:signInProvider/callback", async (c) => {
  const state = c.req.query("state");
  if (state && getCookie(c, PAGE_STATE_COOKIE) === state) return finishPageSignIn(c, state);

  const helpers = readHelpers(c);
  let resumed;
  try {
    resumed = await helpers.finishUpstream<UpstreamData>(c.req.raw);
  } catch (error) {
    if (error instanceof AuthorizationError) return showError("This sign-in expired, was already used, or was opened in another browser.");
    throw error;
  }
  const { request, data, headers } = resumed;
  const provider = data.provider;
  if (provider !== c.req.param("signInProvider")) return showError("This sign-in came back from the wrong provider.", 400, headers);

  if (c.req.query("error") === "access_denied") {
    console.error("sign-in refused by the provider", provider, "access_denied");
    headers.set("location", authorizationErrorRedirect(request, "access_denied"));
    return new Response(null, { status: 302, headers });
  }
  const email = await readAllowedEmail(c, provider, data.codeVerifier, headers, (message, status) => showError(message, status, headers));
  if (email instanceof Response) return email;

  const { clientName } = await helpers.describeConsent(request);
  const props: McpProps = { email };
  const metadata: McpGrantMetadata = { clientName };
  const { redirectTo } = await helpers.completeAuthorization({ request, userId: await toGrantUserId(email), metadata, scope: request.scope, props });
  headers.set("location", redirectTo);
  return new Response(null, { status: 302, headers });
});

/** POST /auth/:signInProvider/sign-in: the root page's sign-in button. */
authRoutes.post("/:signInProvider/sign-in", requireSameOrigin(), async (c) => {
  const provider = c.req.param("signInProvider");
  if (!isSignInProvider(provider) || !listSignInProviders(c.env).includes(provider)) return renderPage("Not found", "<p>No such page.</p>", 404);
  const signIn = await beginPageSignIn(c.env, provider);
  const headers = new Headers({ location: await buildProviderSignInUrl(c, provider, signIn.state, signIn.codeVerifier), "set-cookie": signIn.cookie });
  return new Response(null, { status: 302, headers });
});

/** The provider's return to a page sign-in: on success a page session, then Notes, the home after sign-in. */
async function finishPageSignIn(c: Context<AppEnv>, state: string): Promise<Response> {
  const headers = new Headers({ "set-cookie": CLEAR_PAGE_STATE_COOKIE });
  const showFailure = (message: string, status: number) =>
    renderPage("Couldn't sign in", `<p>${escapeHtml(message)}</p><p><a href="/">Back to wishbox</a></p>`, status, headers);
  const signIn = await takePageSignIn(c.env, state);
  if (!signIn || signIn.provider !== c.req.param("signInProvider")) return showFailure("This sign-in expired or was already used.", 400);
  const email = await readAllowedEmail(c, signIn.provider, signIn.codeVerifier, headers, showFailure);
  if (email instanceof Response) return email;
  headers.append("set-cookie", await createSessionCookie(c.env, email));
  headers.set("location", "/memories");
  return new Response(null, { status: 302, headers });
}

/** POST /auth/sign-out: the root page's sign-out button. */
authRoutes.post("/sign-out", requireSameOrigin(), () => new Response(null, { status: 303, headers: { location: "/", "set-cookie": CLEAR_SESSION_COOKIE } }));
