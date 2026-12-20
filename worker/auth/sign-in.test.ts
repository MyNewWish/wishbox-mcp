// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// Signing an MCP client in, through the Worker: setup, consent, GitHub and Google, and the allowlist.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeEnv } from "../testing/fake-env";
import { createFakeNetwork, type FakeNetwork } from "../testing/fake-network";
import {
  answerConsent,
  answerProvider,
  connectClient,
  connectMcp,
  CookieJar,
  ORIGIN,
  readHandle,
  REDIRECT_URI,
  returnFromProvider,
  send,
  startAuthorization,
  withGitHubSignIn,
  withGoogleSignIn,
} from "../testing/sign-in";

let network: FakeNetwork;

beforeEach(() => {
  network = createFakeNetwork();
  vi.stubGlobal("fetch", network.fetch);
});
afterEach(() => vi.unstubAllGlobals());

describe("before sign-in is set up", () => {
  it.each(["/mcp", "/authorize", "/auth/github/callback", "/oauth/register"])("refuses %s and points to the root page", async (path) => {
    const response = await send(createFakeEnv(), path, { method: path === "/authorize" || path.startsWith("/auth/") ? "GET" : "POST" });

    expect(response.status).toBe(503);
    expect(await response.text()).toContain(`${ORIGIN}/`);
  });

  it("still refuses while only one of GitHub's two secrets is set", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    env.GITHUB_CLIENT_SECRET = "";

    expect((await send(env, "/authorize")).status).toBe(503);
  });
});

describe("approving a client", () => {
  it("shows the client's name, escaped, and where it will be sent", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const { authorize } = await startAuthorization(env, new CookieJar(), { clientName: "Cursor <b>" });
    const page = await authorize.text();

    expect(authorize.status).toBe(200);
    expect(page).toContain("Cursor &lt;b&gt;");
    expect(page).toContain("127.0.0.1");
    expect(page).toContain("Approve and sign in with GitHub");
    expect(page).not.toContain("Google");
  });

  it("sends the browser to GitHub with the user:email scope, the callback URL and an S256 PKCE challenge", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const jar = new CookieJar();
    const { authorize } = await startAuthorization(env, jar);

    const response = await answerConsent(env, jar, await readHandle(authorize), { decision: "approve", provider: "github" });
    const location = new URL(response.headers.get("location") ?? "");

    expect(response.status).toBe(302);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe("gh-client");
    expect(location.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/github/callback`);
    expect(location.searchParams.get("scope")).toBe("user:email");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("state")).toBeTruthy();
  });

  it("sends the person back to the client with access_denied when they deny", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const jar = new CookieJar();
    const { authorize } = await startAuthorization(env, jar);

    const response = await answerConsent(env, jar, await readHandle(authorize), { decision: "deny" });
    const location = new URL(response.headers.get("location") ?? "");

    expect(response.status).toBe(302);
    expect(location.origin + location.pathname).toBe(REDIRECT_URI);
    expect(location.searchParams.get("error")).toBe("access_denied");
  });

  it("refuses a consent form posted from another site", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const jar = new CookieJar();
    const { authorize } = await startAuthorization(env, jar);

    const response = await send(env, "/authorize", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://evil.example", cookie: jar.header() },
      body: new URLSearchParams({ handle: await readHandle(authorize), decision: "approve", provider: "github" }),
    });

    expect(response.status).toBe(403);
  });

  it("won't approve from a browser other than the one that opened the page", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { authorize } = await startAuthorization(env, new CookieJar());

    const response = await answerConsent(env, new CookieJar(), await readHandle(authorize), { decision: "approve", provider: "github" });

    expect(response.status).toBe(400);
  });

  it("asks once per client: the same browser connecting again goes straight to GitHub", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const jar = new CookieJar();
    const { clientId } = await connectClient(env, network, { provider: "github", email: "owner@example.com", jar });

    const again = await startAuthorization(env, jar, { clientId });
    const other = await startAuthorization(env, jar);

    expect(other.authorize.status).toBe(200);
    expect(again.authorize.status).toBe(302);
    expect(again.authorize.headers.get("location")).toMatch(/^https:\/\/github\.com\/login\/oauth\/authorize\?/);
  });

  it("keeps the key behind that memory in KV, so a new isolate honours it too", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const jar = new CookieJar();
    const { clientId } = await connectClient(env, network, { provider: "github", email: "owner@example.com", jar });
    vi.resetModules();
    const { startAuthorization: startInNewIsolate } = await import("../testing/sign-in");

    const { authorize } = await startInNewIsolate(env, jar, { clientId });

    expect(authorize.status).toBe(302);
  });
});

describe("signing in", () => {
  it("gives a client a working token for a verified GitHub primary email on the list, whatever its case", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    env.ALLOWED_EMAILS = "Owner@Example.com, friend@example.com";

    const { callback, accessToken } = await connectClient(env, network, { provider: "github", email: "owner@example.COM" });
    const client = await connectMcp(env, accessToken ?? "");

    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).not.toContain("example.com");
    expect(await client.listTools()).toMatchObject({ tools: expect.arrayContaining([expect.objectContaining({ name: "wishbox_save" })]) });
  });

  it("uses GitHub's primary email, not another verified one on the list", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    env.ALLOWED_EMAILS = "other@example.com";

    const { callback, accessToken } = await connectClient(env, network, { provider: "github", email: "stranger@example.com" });

    expect(callback.status).toBe(403);
    expect(await callback.text()).toContain("This email isn&#39;t allowed");
    expect(accessToken).toBeNull();
  });

  it("gives a Google sign-in on the list a working token", async () => {
    const env = withGoogleSignIn(createFakeEnv());

    const { accessToken } = await connectClient(env, network, { provider: "google", email: "owner@example.com" });

    expect(accessToken).toBeTruthy();
    expect(await (await connectMcp(env, accessToken ?? "")).listTools()).toMatchObject({ tools: expect.arrayContaining([expect.objectContaining({ name: "wishbox_save" })]) });
  });

  it("offers both providers when both are set up", async () => {
    const env = withGoogleSignIn(withGitHubSignIn(createFakeEnv()));

    const page = await (await startAuthorization(env, new CookieJar())).authorize.text();

    expect(page).toContain("Approve and sign in with GitHub");
    expect(page).toContain("Approve and sign in with Google");
  });

  it("shows \"This email isn't allowed\" and gives no grant to an email not on the list", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const { callback, accessToken } = await connectClient(env, network, { provider: "github", email: "stranger@example.com" });

    expect(callback.status).toBe(403);
    expect(await callback.text()).toContain("This email isn&#39;t allowed");
    expect(accessToken).toBeNull();
  });

  it.each(["github", "google"] as const)("refuses an unverified %s email", async (provider) => {
    const env = withGoogleSignIn(withGitHubSignIn(createFakeEnv()));

    const { callback, accessToken } = await connectClient(env, network, { provider, email: "owner@example.com", isVerified: false });

    expect(callback.status).toBe(403);
    expect(accessToken).toBeNull();
  });

  it("uses each sign-in state once", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const jar = new CookieJar();
    answerProvider(network, { provider: "github", email: "owner@example.com" });
    const { authorize } = await startAuthorization(env, jar);
    const toGitHub = await answerConsent(env, jar, await readHandle(authorize), { decision: "approve", provider: "github" });
    await returnFromProvider(env, jar, toGitHub);

    const replay = await returnFromProvider(env, jar, toGitHub);

    expect(replay.status).toBe(400);
  });

  it("says GitHub turned the sign-in app down when its secret is wrong, and logs GitHub's code but no secret", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const env = withGitHubSignIn(createFakeEnv());
    const jar = new CookieJar();
    answerProvider(network, { provider: "github", email: "owner@example.com" });
    network.on("POST https://github.com/login/oauth/access_token", () => Response.json({ error: "incorrect_client_credentials" }));
    const { authorize } = await startAuthorization(env, jar);
    const toGitHub = await answerConsent(env, jar, await readHandle(authorize), { decision: "approve", provider: "github" });

    const callback = await returnFromProvider(env, jar, toGitHub);
    const logged = errors.mock.calls.flat().map(String).join(" ");
    errors.mockRestore();

    expect(callback.status).toBe(502);
    expect(await callback.text()).toContain("GitHub turned down");
    expect(logged).toContain("incorrect_client_credentials");
    expect(logged).not.toContain("gh-secret");
  });
});

describe("every MCP call", () => {
  const LIST_TOOLS = { jsonrpc: "2.0", id: 1, method: "tools/list" };
  const callMcp = (env: Parameters<typeof send>[0], accessToken: string) =>
    send(env, "/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify(LIST_TOOLS),
    });

  it("tells a client without a token where to sign in", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const response = await send(env, "/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });

    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toContain(`${ORIGIN}/.well-known/oauth-protected-resource/mcp`);
  });

  it("refuses a made-up token and a real token with one character changed", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { accessToken } = await connectClient(env, network, { provider: "github", email: "owner@example.com" });
    const token = accessToken ?? "";
    const tampered = token.slice(0, -1) + (token.endsWith("a") ? "b" : "a");

    const madeUp = await callMcp(env, "made-up-token");
    const changed = await callMcp(env, tampered);
    const real = await callMcp(env, token);

    expect(madeUp.status).toBe(401);
    expect(changed.status).toBe(401);
    expect(real.status).toBe(200);
  });

  it("refuses an email removed from the list on its very next call, and lets it back in when re-added", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    env.ALLOWED_EMAILS = "owner@example.com,friend@example.com";
    const { accessToken } = await connectClient(env, network, { provider: "github", email: "friend@example.com" });

    env.ALLOWED_EMAILS = "owner@example.com";
    const removed = await callMcp(env, accessToken ?? "");
    env.ALLOWED_EMAILS = "owner@example.com, FRIEND@example.com";
    const readded = await callMcp(env, accessToken ?? "");

    expect(removed.status).toBe(403);
    expect(readded.status).toBe(200);
  });

  it("refuses everyone once the sign-in provider's secrets are removed", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { accessToken } = await connectClient(env, network, { provider: "github", email: "owner@example.com" });

    env.GITHUB_CLIENT_SECRET = undefined;

    expect((await callMcp(env, accessToken ?? "")).status).toBe(503);
  });
});
