// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// The page at the root: the public setup checklist, then the guide to connecting clients behind sign-in.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../env";
import { createFakeEnv } from "../testing/fake-env";
import { createFakeNetwork, type FakeNetwork } from "../testing/fake-network";
import { connectClient, connectMcp, CookieJar, ORIGIN, send, signInToPage, withGitHubSignIn, withGoogleSignIn } from "../testing/sign-in";

let network: FakeNetwork;

beforeEach(() => {
  network = createFakeNetwork();
  vi.stubGlobal("fetch", network.fetch);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** The root page as this browser sees it. */
async function viewPage(env: Env, jar: CookieJar): Promise<string> {
  return (await send(env, "/", { headers: { cookie: jar.header() } })).text();
}

/** The root page after signing in to it as the owner. */
async function viewSignedIn(env: Env): Promise<string> {
  const { jar } = await signInToPage(env, network, { provider: env.GITHUB_CLIENT_ID ? "github" : "google", email: "owner@example.com" });
  return viewPage(env, jar);
}

describe("the page in any state", () => {
  it("tells the browser not to keep it, so the back button can't show the guide after signing out", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    const signedIn = await send(env, "/", { headers: { cookie: jar.header() } });
    const setup = await send(createFakeEnv(), "/");

    expect(signedIn.headers.get("cache-control")).toBe("no-store");
    expect(setup.headers.get("cache-control")).toBe("no-store");
  });
});

describe("the page before sign-in is set up", () => {
  it("shows the GitHub callback URL built from the request's origin and each secret as missing", async () => {
    const response = await send(createFakeEnv(), "/");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain(`${ORIGIN}/auth/github/callback`);
    expect(html).toContain("https://github.com/settings/applications/new");
    expect(html).toMatch(/GITHUB_CLIENT_ID<\/code>: missing/);
    expect(html).toMatch(/GITHUB_CLIENT_SECRET<\/code>: missing/);
    expect(html).toMatch(/ALLOWED_EMAILS<\/code>: set/);
    expect(html).not.toContain("claude mcp add");
  });

  it("shows a half-set GitHub app as set and missing, never a value", async () => {
    const env = Object.assign(createFakeEnv(), { GITHUB_CLIENT_ID: "gh-id-value", ALLOWED_EMAILS: "secret-owner@example.com" });

    const html = await (await send(env, "/")).text();

    expect(html).toMatch(/GITHUB_CLIENT_ID<\/code>: set/);
    expect(html).toMatch(/GITHUB_CLIENT_SECRET<\/code>: missing/);
    expect(html).not.toContain("gh-id-value");
    expect(html).not.toContain("secret-owner");
  });

  it("shows ALLOWED_EMAILS as missing when empty", async () => {
    const html = await (await send(Object.assign(createFakeEnv(), { ALLOWED_EMAILS: " " }), "/")).text();

    expect(html).toMatch(/ALLOWED_EMAILS<\/code>: missing/);
  });

  it("asks for ALLOWED_EMAILS first, with an example, and keeps the checklist until it's set", async () => {
    const env = Object.assign(createFakeEnv(), { GITHUB_CLIENT_ID: "id", GITHUB_CLIENT_SECRET: "secret", ALLOWED_EMAILS: "" });

    const html = await (await send(env, "/")).text();

    expect(html.indexOf("Step 1: Who can use wishbox")).toBeGreaterThan(-1);
    expect(html.indexOf("Step 1")).toBeLessThan(html.indexOf("Step 2"));
    expect(html).toContain("you@example.com,partner@example.com");
    expect(html).toMatch(/ALLOWED_EMAILS<\/code>: missing/);
    expect(html).not.toContain("Sign in with GitHub");
  });

  it("lists Google's callback URL and secrets as the other sign-in choice", async () => {
    const html = await (await send(createFakeEnv(), "/")).text();

    expect(html).toContain("Step 2: Sign-in with GitHub or Google");
    expect(html).toContain(`${ORIGIN}/auth/google/callback`);
    expect(html).toMatch(/GOOGLE_CLIENT_SECRET<\/code>: missing/);
  });

  it("keeps each URL as selectable text, with a copy script allowed by its hash alone", async () => {
    const response = await send(createFakeEnv(), "/");
    const html = await response.text();
    const script = html.match(/<script>(.*?)<\/script>/s)?.[1] ?? "";
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(script));
    const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));

    expect(html).toContain(`<code id="github-callback">${ORIGIN}/auth/github/callback</code>`);
    expect(html).toContain('data-copy="github-callback" hidden');
    expect(response.headers.get("content-security-policy")).toContain(`script-src 'sha256-${hash}'`);
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
  });
});

describe("the connect guide, signed in", () => {
  it("shows the MCP URL, the Claude Code command and the other clients' steps, and no secret", async () => {
    const html = await viewSignedIn(withGitHubSignIn(createFakeEnv()));

    expect(html).toContain(`${ORIGIN}/mcp`);
    expect(html).toContain(`claude mcp add --transport http wishbox ${ORIGIN}/mcp`);
    expect(html).toContain("Add custom connector");
    expect(html).toContain("Other MCP clients");
    expect(html).not.toContain("GITHUB_CLIENT_SECRET");
    expect(html).not.toContain("gh-secret");
  });

  it("gives each agent a section that opens and closes, with its setup using the real URL, how sign-in starts and its instructions file", async () => {
    const html = await viewSignedIn(withGitHubSignIn(createFakeEnv()));
    const url = `${ORIGIN}/mcp`;
    const pasteLine = "When my message starts with `wishbox`, use the wishbox MCP tools. Otherwise don&#39;t use them.";
    const expectedByAgent: Record<string, string[]> = {
      "Claude Code": [`claude mcp add --transport http wishbox ${url}`, "/mcp", "claude mcp login wishbox", "CLAUDE.md"],
      "claude.ai and Claude Desktop": ["Add custom connector", "Connect", "Free plan allows one custom connector", "Owner", "instructions"],
      Codex: [`codex mcp add wishbox --url ${url}`, `url = &quot;${url}&quot;`, "codex mcp login wishbox", "Authenticate", "AGENTS.md"],
      ChatGPT: ["Add custom MCP server", url, "OAuth", "Business, Enterprise or Edu", "web", "admin"],
      "Gemini CLI": [`gemini mcp add --transport http wishbox ${url}`, "/mcp auth wishbox", "GEMINI.md"],
      Cursor: [`&quot;url&quot;: &quot;${url}&quot;`, ".cursor/mcp.json", "do not say how sign-in starts", "AGENTS.md"],
      "VS Code with GitHub Copilot": [`&quot;type&quot;: &quot;http&quot;`, `&quot;url&quot;: &quot;${url}&quot;`, "browser opens", "MCP servers in Copilot", ".github/copilot-instructions.md"],
      "Other MCP clients": [url, "Streamable HTTP", "OAuth"],
    };

    for (const [agent, expectedTexts] of Object.entries(expectedByAgent)) {
      const section = html.match(new RegExp(`<details><summary>${agent}</summary>(.*?)</details>`, "s"))?.[1];
      expect(section, agent).toBeDefined();
      for (const text of expectedTexts) expect(section, `${agent}: ${text}`).toContain(text);
      expect(section, agent).toContain(pasteLine);
      expect(section, agent).toMatch(/data-copy="[^"]+" hidden/);
    }
  });

  it("is the connect guide with Google alone set up too", async () => {
    const html = await viewSignedIn(withGoogleSignIn(createFakeEnv()));

    expect(html).toContain("claude mcp add");
  });

  it("shows the five commands and the retention rule with the current RETENTION_DAYS", async () => {
    const env = Object.assign(withGitHubSignIn(createFakeEnv()), { RETENTION_DAYS: "45" });

    const html = await viewSignedIn(env);

    for (const command of ["wishbox save &lt;text&gt;", "wishbox recent [n]", "wishbox search &lt;what&gt;", "wishbox update &lt;id&gt; &lt;text&gt;", "wishbox delete &lt;id&gt;"]) {
      expect(html).toContain(`<code>${command}</code>`);
    }
    expect(html).not.toContain("wishbox list");
    expect(html).toContain("deleted 45 days after it was last saved or updated");
    expect(html).not.toContain("<code>keep");
  });

  it("shows the days actually used when RETENTION_DAYS is out of range", async () => {
    const env = Object.assign(withGitHubSignIn(createFakeEnv()), { RETENTION_DAYS: "999" });

    const html = await viewSignedIn(env);

    expect(html).toContain("deleted 30 days after");
  });

  it("shows the built-in instructions and that clients see changes after reconnecting", async () => {
    const html = await viewSignedIn(withGitHubSignIn(createFakeEnv()));

    expect(html).toContain("Call wishbox tools only when the user&#39;s message starts with `wishbox`");
    expect(html).toContain("only after it reconnects");
  });

  it("shows WISHBOX_INSTRUCTIONS, escaped, when set", async () => {
    const env = Object.assign(withGitHubSignIn(createFakeEnv()), { WISHBOX_INSTRUCTIONS: "Use <b>wishbox</b> for notes." });

    const html = await viewSignedIn(env);

    expect(html).toContain("Use &lt;b&gt;wishbox&lt;/b&gt; for notes.");
    expect(html).not.toContain("only when the user");
  });
});

describe("the page signed out, once sign-in is set up", () => {
  it("offers only sign-in with the providers set up, and none of the guide", async () => {
    const response = await send(withGitHubSignIn(createFakeEnv()), "/");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("Sign in with GitHub");
    expect(html).not.toContain("Sign in with Google");
    for (const detail of ["/mcp", "claude mcp add", "Add custom connector", "last saved or updated", "Instructions in use", "wishbox save", "GITHUB_CLIENT"]) expect(html).not.toContain(detail);
  });

  it("offers Google alone, or both, as set up", async () => {
    const googleOnly = await (await send(withGoogleSignIn(createFakeEnv()), "/")).text();
    const both = await (await send(withGoogleSignIn(withGitHubSignIn(createFakeEnv())), "/")).text();

    expect(googleOnly).toContain("Sign in with Google");
    expect(googleOnly).not.toContain("Sign in with GitHub");
    expect(both).toContain("Sign in with GitHub");
    expect(both).toContain("Sign in with Google");
  });
});

describe("signing in to the page", () => {
  it("sends the browser to GitHub with the callback URL already registered and an S256 PKCE challenge", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const { toProvider } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });
    const location = new URL(toProvider.headers.get("location") ?? "");

    expect(toProvider.status).toBe(302);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/github/callback`);
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(toProvider.headers.getSetCookie().join()).toMatch(/HttpOnly; Secure; SameSite=Lax/);
  });

  it("signs an allowed GitHub email in with a 7-day HttpOnly cookie and shows the guide with who is signed in", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const { callback, jar } = await signInToPage(env, network, { provider: "github", email: "Owner@Example.com" });
    const html = await viewPage(env, jar);

    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toBe("/");
    expect(callback.headers.getSetCookie().join()).toMatch(/Max-Age=604800; Path=\/; HttpOnly; Secure; SameSite=Lax/);
    expect(html).toContain(`claude mcp add --transport http wishbox ${ORIGIN}/mcp`);
    expect(html).toContain("Signed in as owner@example.com");
    expect(html).toContain("Sign out");
    expect(html).not.toContain("gh-secret");
  });

  it("signs an allowed Google email in", async () => {
    const env = withGoogleSignIn(createFakeEnv());

    const { jar } = await signInToPage(env, network, { provider: "google", email: "owner@example.com" });

    expect(await viewPage(env, jar)).toContain("Signed in as owner@example.com");
  });

  it("refuses an email not on the list and an unverified one, leaving the browser signed out", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const stranger = await signInToPage(env, network, { provider: "github", email: "stranger@example.com" });
    const unverified = await signInToPage(env, network, { provider: "github", email: "owner@example.com", isVerified: false });

    expect(stranger.callback.status).toBe(403);
    expect(await stranger.callback.text()).toContain("This email isn&#39;t allowed");
    expect(unverified.callback.status).toBe(403);
    expect(await unverified.callback.text()).toContain("This email isn&#39;t verified");
    expect(await viewPage(env, stranger.jar)).not.toContain("claude mcp add");
    expect(await viewPage(env, unverified.jar)).not.toContain("claude mcp add");
  });

  it("uses each page sign-in state once", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { toProvider, callback } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });
    const state = new URL(toProvider.headers.get("location") ?? "").searchParams.get("state") ?? "";

    const again = await send(env, `/auth/github/callback?state=${state}&code=the-code`, { headers: { cookie: `wishbox_page_state=${state}` } });

    expect(callback.status).toBe(302);
    expect(again.status).toBe(400);
    expect(await again.text()).toContain("expired or was already used");
    expect(again.headers.getSetCookie().join()).not.toContain("wishbox_session=");
  });

  it("refuses a page sign-in that comes back after ten minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const env = withGitHubSignIn(createFakeEnv());
    const jar = new CookieJar();
    const toProvider = await send(env, "/auth/github/sign-in", { method: "POST", headers: { origin: ORIGIN } });
    jar.keep(toProvider);
    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    const state = new URL(toProvider.headers.get("location") ?? "").searchParams.get("state") ?? "";

    const callback = await send(env, `/auth/github/callback?state=${state}&code=the-code`, { headers: { cookie: jar.header() } });

    expect(callback.status).toBe(400);
  });

  it("refuses a page sign-in started from another site", async () => {
    const response = await send(withGitHubSignIn(createFakeEnv()), "/auth/github/sign-in", { method: "POST", headers: { origin: "https://evil.example" } });

    expect(response.status).toBe(403);
  });

  it("still signs MCP clients in through the same callback, in a browser that started a page sign-in", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const jar = new CookieJar();
    jar.keep(await send(env, "/auth/github/sign-in", { method: "POST", headers: { origin: ORIGIN } }));

    const { accessToken } = await connectClient(env, network, { provider: "github", email: "owner@example.com", jar });
    const client = await connectMcp(env, accessToken ?? "");

    expect((await client.listTools()).tools.length).toBeGreaterThan(0);
  });
});

describe("the page session", () => {
  it("counts a cookie with a changed email or signature as signed out", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });
    const cookie = jar.cookies.get("wishbox_session") ?? "";
    const [payload = "", signature = ""] = cookie.slice("wishbox_session=".length).split(".");
    const forgedPayload = btoa(JSON.stringify({ email: "owner@example.com", expiresAt: Date.now() + 1e12 })).replace(/=+$/, "");

    for (const value of [`${forgedPayload}.${signature}`, `${payload}.${signature.slice(0, -2)}AA`, payload, "nonsense"]) {
      expect(await (await send(env, "/", { headers: { cookie: `wishbox_session=${value}` } })).text()).not.toContain("claude mcp add");
    }
  });

  it("counts a session older than 7 days as signed out", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    vi.setSystemTime(Date.now() + 7 * 24 * 60 * 60 * 1000 + 60_000);

    expect(await viewPage(env, jar)).toContain("Sign in with GitHub");
  });

  it("signs out an email removed from the list on its next view", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    env.ALLOWED_EMAILS = "someone@example.com";

    const html = await viewPage(env, jar);
    expect(html).toContain("Sign in with GitHub");
    expect(html).not.toContain("claude mcp add");
  });

  it("signs out with the page's form, clearing the cookie", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    const signOut = await send(env, "/auth/sign-out", { method: "POST", headers: { origin: ORIGIN, cookie: jar.header() } });
    jar.keep(signOut);

    expect(signOut.status).toBe(303);
    expect(signOut.headers.get("location")).toBe("/");
    expect(await viewPage(env, jar)).toContain("Sign in with GitHub");
  });

  it("refuses a sign-out posted from another site", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    const signOut = await send(env, "/auth/sign-out", { method: "POST", headers: { origin: "https://evil.example", cookie: jar.header() } });
    jar.keep(signOut);

    expect(signOut.status).toBe(403);
    expect(await viewPage(env, jar)).toContain("Signed in as owner@example.com");
  });
});

