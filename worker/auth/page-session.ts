// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Signing in to the root page. The trip to GitHub or Google carries a state kept in KV for ten minutes and
 * used once, bound to the browser by a cookie; coming back allowed, the browser gets a signed session cookie.
 */
import { createRandomToken, encodeBase64Url } from "../crypto";
import type { Env } from "../env";
import { isEmailAllowed, type SignInProvider } from "./allowlist";
import { readCookieKey } from "./cookie-key";

/** The cookie holding the page session. */
export const SESSION_COOKIE = "wishbox_session";
/** The cookie binding a page sign-in's state to the browser that started it. */
export const PAGE_STATE_COOKIE = "wishbox_page_state";

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const PAGE_STATE_SECONDS = 10 * 60;
const PAGE_STATE_KEY_PREFIX = "wishbox:page_sign_in:";
const COOKIE_FLAGS = "HttpOnly; Secure; SameSite=Lax";

/** A page sign-in on its way to the provider. */
export interface PageSignIn {
  provider: SignInProvider;
  codeVerifier: string;
}

/** Starts a page sign-in: its state, PKCE verifier and the cookie binding them to this browser. */
export async function beginPageSignIn(env: Env, provider: SignInProvider): Promise<PageSignIn & { state: string; cookie: string }> {
  const state = createRandomToken();
  const signIn: PageSignIn = { provider, codeVerifier: createRandomToken() };
  await env.OAUTH_KV.put(PAGE_STATE_KEY_PREFIX + state, JSON.stringify(signIn), { expirationTtl: PAGE_STATE_SECONDS });
  return { ...signIn, state, cookie: `${PAGE_STATE_COOKIE}=${state}; Max-Age=${PAGE_STATE_SECONDS}; Path=/auth; ${COOKIE_FLAGS}` };
}

/** The page sign-in for this state, deleted so it can't be used again; null when expired or used. */
export async function takePageSignIn(env: Env, state: string): Promise<PageSignIn | null> {
  const key = PAGE_STATE_KEY_PREFIX + state;
  const signIn = await env.OAUTH_KV.get<PageSignIn>(key, "json");
  await env.OAUTH_KV.delete(key);
  return signIn;
}

/** Clears the page sign-in's state cookie. */
export const CLEAR_PAGE_STATE_COOKIE = `${PAGE_STATE_COOKIE}=; Max-Age=0; Path=/auth; ${COOKIE_FLAGS}`;
/** Clears the page session: signing out. */
export const CLEAR_SESSION_COOKIE = `${SESSION_COOKIE}=; Max-Age=0; Path=/; ${COOKIE_FLAGS}`;

/** The session cookie for this lowercase email, good for 7 days. */
export async function createSessionCookie(env: Env, email: string): Promise<string> {
  const payload = encodeBase64Url(new TextEncoder().encode(JSON.stringify({ email, expiresAt: Date.now() + SESSION_MS })));
  const signature = encodeBase64Url(await crypto.subtle.sign("HMAC", await importSessionKey(env), new TextEncoder().encode(payload)));
  return `${SESSION_COOKIE}=${payload}.${signature}; Max-Age=${SESSION_MS / 1000}; Path=/; ${COOKIE_FLAGS}`;
}

/** The signed-in email; null when the cookie is missing, tampered, expired or its email is no longer allowed. */
export async function readSessionEmail(env: Env, cookieValue: string | undefined): Promise<string | null> {
  const [payload, signature, extra] = (cookieValue ?? "").split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const signatureBytes = decodeBase64Url(signature);
  if (!signatureBytes || !(await crypto.subtle.verify("HMAC", await importSessionKey(env), signatureBytes, new TextEncoder().encode(payload)))) return null;
  const session = JSON.parse(new TextDecoder().decode(decodeBase64Url(payload) ?? new Uint8Array())) as { email?: unknown; expiresAt?: unknown };
  if (typeof session.email !== "string" || typeof session.expiresAt !== "number" || session.expiresAt <= Date.now()) return null;
  return isEmailAllowed(env, session.email) ? session.email : null;
}

async function importSessionKey(env: Env): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(await readCookieKey(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function decodeBase64Url(text: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}
