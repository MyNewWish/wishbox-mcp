// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * /auth/:signInProvider/callback: GitHub or Google sends the browser back here after sign-in. The
 * provider's email must be verified and on the allowlist; only then is the client given a grant.
 */
import { AuthorizationError, authorizationErrorRedirect } from "@cloudflare/workers-oauth-provider";
import { Hono } from "hono";
import type { AppEnv } from "../http/app-env";
import { escapeHtml, renderPage } from "../http/pages";
import { buildCallbackUrl, readHelpers, showError, type UpstreamData } from "../mcp/authorize-routes";
import { toGrantUserId, type McpGrantMetadata, type McpProps } from "../mcp/oauth-server";
import { isEmailAllowed } from "./allowlist";
import { isAppRejectionCode, SIGN_IN_PROVIDER_CONFIGS, SignInProviderCodeError, SignInProviderError } from "./sign-in-providers";

/** The /auth routes. */
export const authRoutes = new Hono<AppEnv>();

authRoutes.get("/:signInProvider/callback", async (c) => {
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
  const config = SIGN_IN_PROVIDER_CONFIGS[provider];
  const rejectApp = () =>
    showError(`${provider === "github" ? "GitHub" : "Google"} turned down wishbox's sign-in app. Check its client id, secret and callback URL.`, 502, headers);

  const providerErrorCode = c.req.query("error");
  if (providerErrorCode) {
    console.error("sign-in refused by the provider", provider, providerErrorCode);
    if (isAppRejectionCode(providerErrorCode)) return rejectApp();
    if (providerErrorCode === "access_denied") {
      headers.set("location", authorizationErrorRedirect(request, "access_denied"));
      return new Response(null, { status: 302, headers });
    }
    return showError("Sign-in failed. Try again.", 502, headers);
  }

  let providerEmail;
  try {
    const origin = new URL(c.req.url).origin;
    providerEmail = await config.fetchEmail({ code: c.req.query("code") ?? "", codeVerifier: data.codeVerifier, redirectUri: buildCallbackUrl(origin, provider), ...config.readClient(c.env) });
  } catch (error) {
    if (!(error instanceof SignInProviderError)) throw error;
    console.error("sign-in failed", error.message);
    return error instanceof SignInProviderCodeError && isAppRejectionCode(error.code) ? rejectApp() : showError("Sign-in failed. Try again.", 502, headers);
  }

  if (!providerEmail?.isVerified) {
    return renderPage("This email isn't verified", "<p>Verify your primary email with the provider, then connect again.</p>", 403, headers);
  }
  const email = providerEmail.email.trim().toLowerCase();
  if (!isEmailAllowed(c.env, email)) {
    return renderPage("This email isn't allowed", `<p>${escapeHtml(email)} isn't on this wishbox's list of allowed emails. Ask its owner to add it.</p>`, 403, headers);
  }

  const { clientName } = await helpers.describeConsent(request);
  const props: McpProps = { email };
  const metadata: McpGrantMetadata = { clientName };
  const { redirectTo } = await helpers.completeAuthorization({ request, userId: await toGrantUserId(email), metadata, scope: request.scope, props });
  headers.set("location", redirectTo);
  return new Response(null, { status: 302, headers });
});
