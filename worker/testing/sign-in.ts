// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * Connects a test MCP client the way a real one does: it registers, the person approves it and signs in
 * with GitHub or Google (answered by the fake network), and the client exchanges the code for tokens.
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createPkceChallenge, createRandomToken } from "../crypto";
import type { Env } from "../env";
import worker from "../index";
import { createFakeContext } from "./fake-env";
import type { FakeNetwork } from "./fake-network";

/** The Worker's address in tests. */
export const ORIGIN = "https://wishbox.example.workers.dev";
/** Where the test client listens for the authorization code. */
export const REDIRECT_URI = "http://127.0.0.1:33418/callback";

/** The env with a GitHub OAuth app set. */
export function withGitHubSignIn<E extends Env>(env: E): E {
  return Object.assign(env, { GITHUB_CLIENT_ID: "gh-client", GITHUB_CLIENT_SECRET: "gh-secret" });
}

/** The env with a Google OAuth client set. */
export function withGoogleSignIn<E extends Env>(env: E): E {
  return Object.assign(env, { GOOGLE_CLIENT_ID: "google-client", GOOGLE_CLIENT_SECRET: "google-secret" });
}

/** One browser's cookies, kept across requests as a browser would. */
export class CookieJar {
  readonly cookies = new Map<string, string>();

  /** Keeps the cookies a response sets; an expired one is dropped. */
  keep(response: Response): void {
    for (const line of response.headers.getSetCookie()) {
      const [pair = ""] = line.split(";");
      const name = pair.slice(0, pair.indexOf("="));
      if (/max-age=0\b/i.test(line) || pair.endsWith("=")) this.cookies.delete(name);
      else this.cookies.set(name, pair);
    }
  }

  /** The Cookie header to send. */
  header(): string {
    return [...this.cookies.values()].join("; ");
  }
}

/** Sends a request to the Worker as a browser or client would. */
export function send(env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  return worker.fetch(new Request(new URL(path, ORIGIN), { redirect: "manual", ...init }), env, createFakeContext());
}

/** Who signs in, and how. */
export interface ConnectInput {
  provider: "github" | "google";
  email: string;
  /** Defaults to true. */
  isVerified?: boolean;
  /** The browser; a new one when left out. */
  jar?: CookieJar;
  clientName?: string;
  /** An already registered client, connecting again. */
  clientId?: string;
}

/** What each step of connecting answered. */
export interface ConnectResult {
  /** The consent page, or the redirect to the provider when an earlier approval is remembered. */
  authorize: Response;
  /** The provider's callback: a redirect to the client, or a refusal page. */
  callback: Response;
  /** Set when the client got tokens. */
  accessToken: string | null;
  clientId: string;
}

/** Answers the provider's token and email endpoints with this person. */
export function answerProvider(network: FakeNetwork, input: Pick<ConnectInput, "provider" | "email" | "isVerified">): void {
  const isVerified = input.isVerified ?? true;
  if (input.provider === "github") {
    network.on("POST https://github.com/login/oauth/access_token", () => Response.json({ access_token: "gh-token", token_type: "bearer" }));
    network.on("GET https://api.github.com/user/emails", () =>
      Response.json([
        { email: "other@example.com", primary: false, verified: true },
        { email: input.email, primary: true, verified: isVerified },
      ]),
    );
  } else {
    network.on("POST https://oauth2.googleapis.com/token", () => Response.json({ access_token: "g-token", token_type: "Bearer" }));
    network.on("GET https://openidconnect.googleapis.com/v1/userinfo", () => Response.json({ email: input.email, email_verified: isVerified }));
  }
}

/** Registers an MCP client and returns its client id. */
export async function registerClient(env: Env, clientName = "Claude Code"): Promise<string> {
  const registration = await send(env, "/oauth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: clientName, redirect_uris: [REDIRECT_URI], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"] }),
  });
  return ((await registration.json()) as { client_id: string }).client_id;
}

/** Starts a client's authorization, as an MCP client does; registers a new client unless given one. */
export async function startAuthorization(env: Env, jar: CookieJar, client: { clientName?: string; clientId?: string } = {}) {
  const clientId = client.clientId ?? (await registerClient(env, client.clientName));
  const verifier = createRandomToken();
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    code_challenge: await createPkceChallenge(verifier),
    code_challenge_method: "S256",
    state: "client-state",
    resource: `${ORIGIN}/mcp`,
  });
  const authorize = await send(env, `/authorize?${query}`, { headers: { cookie: jar.header() } });
  jar.keep(authorize);
  return { clientId, verifier, authorize };
}

/** The consent form's hidden handle. */
export async function readHandle(page: Response): Promise<string> {
  return /name="handle" value="([^"]+)"/.exec(await page.clone().text())?.[1] ?? "";
}

/** Posts the consent form as the browser would. */
export async function answerConsent(env: Env, jar: CookieJar, handle: string, fields: Record<string, string>): Promise<Response> {
  const response = await send(env, "/authorize", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, cookie: jar.header() },
    body: new URLSearchParams({ handle, ...fields }),
  });
  jar.keep(response);
  return response;
}

/** Comes back from the provider to the callback with the state it was sent. */
export async function returnFromProvider(env: Env, jar: CookieJar, toProvider: Response, query = "code=the-code"): Promise<Response> {
  const state = new URL(toProvider.headers.get("location") ?? "").searchParams.get("state") ?? "";
  const provider = new URL(toProvider.headers.get("location") ?? "").hostname.includes("github") ? "github" : "google";
  const callback = await send(env, `/auth/${provider}/callback?state=${encodeURIComponent(state)}&${query}`, { headers: { cookie: jar.header() } });
  jar.keep(callback);
  return callback;
}

/** What signing in to the root page answered. */
export interface PageSignInResult {
  /** The redirect to the provider. */
  toProvider: Response;
  /** The provider's callback: a redirect to the root page, or a refusal page. */
  callback: Response;
  jar: CookieJar;
}

/** Signs a browser in to the root page: its sign-in button, then back from the provider. */
export async function signInToPage(env: Env, network: FakeNetwork, input: Pick<ConnectInput, "provider" | "email" | "isVerified" | "jar">): Promise<PageSignInResult> {
  const jar = input.jar ?? new CookieJar();
  answerProvider(network, input);
  const toProvider = await send(env, `/auth/${input.provider}/sign-in`, { method: "POST", headers: { origin: ORIGIN, cookie: jar.header() } });
  jar.keep(toProvider);
  const callback = await returnFromProvider(env, jar, toProvider);
  return { toProvider, callback, jar };
}

/** Connects a client all the way: approve, sign in, get tokens. */
export async function connectClient(env: Env, network: FakeNetwork, input: ConnectInput): Promise<ConnectResult> {
  const jar = input.jar ?? new CookieJar();
  answerProvider(network, input);
  const { clientId, verifier, authorize } = await startAuthorization(env, jar, input);
  const toProvider = authorize.status === 302 ? authorize : await answerConsent(env, jar, await readHandle(authorize), { decision: "approve", provider: input.provider });
  const callback = await returnFromProvider(env, jar, toProvider);
  const location = callback.headers.get("location");
  if (callback.status !== 302 || !location?.startsWith(REDIRECT_URI)) return { authorize, callback, accessToken: null, clientId };
  const token = await send(env, "/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code: new URL(location).searchParams.get("code") ?? "", redirect_uri: REDIRECT_URI, client_id: clientId, code_verifier: verifier, resource: `${ORIGIN}/mcp` }),
  });
  const { access_token: accessToken } = (await token.json()) as { access_token: string };
  return { authorize, callback, accessToken, clientId };
}

/** An MCP client using the token, talking to the Worker in-process. */
export async function connectMcp(env: Env, accessToken: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${ORIGIN}/mcp`), {
    fetch: (input, init) => worker.fetch(new Request(input, init), env, createFakeContext()),
    requestInit: { headers: { authorization: `Bearer ${accessToken}` } },
  });
  const client = new Client({ name: "test-agent", version: "1.0.0" });
  await client.connect(transport);
  return client;
}
