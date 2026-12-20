// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// The page at the root (the public setup checklist, then sign-in, then on to Notes) and the Connect page behind sign-in.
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

/** This page (the Connect page unless another is given) after signing in to wishbox as the owner. */
async function viewSignedIn(env: Env, path = "/connect"): Promise<string> {
  const { jar } = await signInToPage(env, network, { provider: env.GITHUB_CLIENT_ID ? "github" : "google", email: "owner@example.com" });
  return (await send(env, path, { headers: { cookie: jar.header() } })).text();
}

/** Whether this browser is signed in: the root page sends it on to Notes. */
async function isSignedIn(env: Env, jar: CookieJar): Promise<boolean> {
  return (await send(env, "/", { headers: { cookie: jar.header() } })).headers.get("location") === "/memories";
}

describe("the page in any state", () => {
  it("tells the browser not to keep it or the Connect page, so the back button can't show the guide after signing out", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    const signedIn = await send(env, "/", { headers: { cookie: jar.header() } });
    const connect = await send(env, "/connect", { headers: { cookie: jar.header() } });
    const signedOut = await send(env, "/");
    const setup = await send(createFakeEnv(), "/");

    for (const response of [signedIn, connect, signedOut, setup]) expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("uses one stylesheet with the system fonts, and no external font or style", async () => {
    const html = await (await send(createFakeEnv(), "/")).text();

    expect(html.match(/<style>/g)).toHaveLength(1);
    expect(html).toContain("system-ui");
    expect(html).not.toMatch(/fonts\.googleapis|<link|style="/);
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
    expect(html).not.toContain("Continue with GitHub");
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

describe("the Connect page", () => {
  it("shows the MCP URL with Copy, the list of AI apps by link, Claude Code's steps first, and no secret", async () => {
    const html = await viewSignedIn(withGitHubSignIn(createFakeEnv()));

    expect(html).toContain("<title>Connect an AI app · wishbox</title>");
    expect(html).toContain(`<code id="mcp-url">${ORIGIN}/mcp</code>`);
    expect(html).toContain('data-copy="mcp-url" hidden');
    for (const app of ["claude-code", "claude-ai", "codex", "chatgpt", "gemini", "cursor", "vscode", "other"]) expect(html).toContain(`href="/connect?app=${app}"`);
    expect(html).toContain('<a href="/connect?app=claude-code" aria-current="true">Claude Code</a>');
    expect(html).toContain(`claude mcp add --transport http wishbox ${ORIGIN}/mcp`);
    expect(html).not.toContain("Add custom connector");
    expect(html).not.toContain("GITHUB_CLIENT_SECRET");
    expect(html).not.toContain("gh-secret");
  });

  it("shows the chosen app's add, sign-in and instructions-line steps with the real URL, and any plan limit as a notice", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });
    const url = `${ORIGIN}/mcp`;
    const pasteLine = "When my message starts with `wishbox`, use the wishbox MCP tools. Otherwise don&#39;t use them.";
    const expectedByApp: Record<string, [string, string[]]> = {
      "claude-code": ["Claude Code", [`claude mcp add --transport http wishbox ${url}`, "/mcp", "claude mcp login wishbox", "CLAUDE.md"]],
      "claude-ai": ["claude.ai &amp; Claude Desktop", ["Add custom connector", "Connect", "Free plan allows one custom connector", "Owner", "instructions"]],
      codex: ["Codex", [`codex mcp add wishbox --url ${url}`, `url = &quot;${url}&quot;`, "codex mcp login wishbox", "Authenticate", "AGENTS.md"]],
      chatgpt: ["ChatGPT", ["Add custom MCP server", url, "OAuth", "Business, Enterprise or Edu", "web", "admin"]],
      gemini: ["Gemini CLI", [`gemini mcp add --transport http wishbox ${url}`, "/mcp auth wishbox", "GEMINI.md"]],
      cursor: ["Cursor", [`&quot;url&quot;: &quot;${url}&quot;`, ".cursor/mcp.json", "do not say how sign-in starts", "AGENTS.md"]],
      vscode: ["VS Code with GitHub Copilot", [`&quot;type&quot;: &quot;http&quot;`, `&quot;url&quot;: &quot;${url}&quot;`, "browser opens", "MCP servers in Copilot", ".github/copilot-instructions.md"]],
      other: ["Other MCP clients", [url, "Streamable HTTP", "OAuth"]],
    };

    for (const [app, [name, expectedTexts]] of Object.entries(expectedByApp)) {
      const html = await (await send(env, `/connect?app=${app}`, { headers: { cookie: jar.header() } })).text();
      const section = html.match(new RegExp(`<section class="card app" aria-labelledby="app-name"><h2 id="app-name">${name}</h2>(.*?)</section>`, "s"))?.[1];
      expect(section, app).toBeDefined();
      for (const text of expectedTexts) expect(section, `${app}: ${text}`).toContain(text);
      expect(section, app).toContain("1 · Add wishbox");
      expect(section, app).toContain("2 · Sign in");
      expect(section, app).toContain("3 · Optional: add this line to");
      expect(section, app).toContain(pasteLine);
      expect(section, app).toMatch(/data-copy="[^"]+" hidden/);
      expect(html, app).toContain(`<a href="/connect?app=${app}" aria-current="true">`);
      expect(html.match(/aria-current="true"/g), app).toHaveLength(1);
    }
    const claudeAi = await (await send(env, "/connect?app=claude-ai", { headers: { cookie: jar.header() } })).text();
    expect(claudeAi).toMatch(/<p class="notice warn">The Free plan allows one custom connector\./);
  });

  it("shows Claude Code for an app it doesn't know", async () => {
    const html = await viewSignedIn(withGitHubSignIn(createFakeEnv()), "/connect?app=%3Cb%3E");

    expect(html).toContain('<h2 id="app-name">Claude Code</h2>');
    expect(html).not.toContain("<b>");
  });

  it("is the Connect page with Google alone set up too", async () => {
    const html = await viewSignedIn(withGoogleSignIn(createFakeEnv()));

    expect(html).toContain("claude mcp add");
  });

  it("shows the five commands", async () => {
    const html = await viewSignedIn(withGitHubSignIn(createFakeEnv()));

    for (const command of ["wishbox save &lt;text&gt;", "wishbox recent [n]", "wishbox search &lt;what&gt;", "wishbox update &lt;id&gt; &lt;text&gt;", "wishbox delete &lt;id&gt;"]) {
      expect(html).toContain(`<code>${command}</code>`);
    }
    expect(html).not.toContain("wishbox list");
    expect(html).not.toContain("<code>keep");
  });

  it("shows the built-in instructions in a disclosure, and that clients see changes after reconnecting", async () => {
    const html = await viewSignedIn(withGitHubSignIn(createFakeEnv()));

    expect(html).toMatch(/<details><summary>Instructions the AI gets<\/summary>.*Call wishbox tools only when the user&#39;s message starts with `wishbox`.*only after it reconnects.*<\/details>/s);
  });

  it("shows WISHBOX_INSTRUCTIONS, escaped, when set", async () => {
    const env = Object.assign(withGitHubSignIn(createFakeEnv()), { WISHBOX_INSTRUCTIONS: "Use <b>wishbox</b> for notes." });

    const html = await viewSignedIn(env);

    expect(html).toContain("Use &lt;b&gt;wishbox&lt;/b&gt; for notes.");
    expect(html).not.toContain("only when the user");
  });

  it("allows only its copy script, by hash", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    const response = await send(env, "/connect", { headers: { cookie: jar.header() } });
    const html = await response.text();
    const scripts = [...html.matchAll(/<script>(.*?)<\/script>/gs)].map((m) => m[1]!);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(scripts[0]));

    expect(scripts).toHaveLength(1);
    expect(response.headers.get("content-security-policy")).toBe(
      `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; script-src 'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`,
    );
  });

  it("sends a signed-out browser to the root page to sign in", async () => {
    const response = await send(withGitHubSignIn(createFakeEnv()), "/connect");

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("answers that wishbox isn't set up yet before a sign-in provider has its secrets", async () => {
    expect((await send(createFakeEnv(), "/connect")).status).toBe(503);
  });
});

describe("the top bar on every signed-in page", () => {
  it("has wishbox, Notes and Connect, the current one marked, and the email with Sign out", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });
    const view = async (path: string) => (await send(env, path, { headers: { cookie: jar.header() } })).text();

    for (const [path, current] of [["/memories", "/memories"], ["/memories?new=1", "/memories"], ["/memories?edit=m_zzzzzzzz", "/memories"], ["/connect", "/connect"], ["/connect?app=codex", "/connect"]] as [string, string][]) {
      const html = await view(path);
      expect(html, path).toContain('<a class="brand" href="/memories">');
      expect(html, path).toContain(`<a href="${current}" aria-current="page">`);
      expect(html.match(/aria-current="page"/g), path).toHaveLength(1);
      expect(html, path).toMatch(/<nav class="tabs" aria-label="Main"><a href="\/memories"[^>]*>Notes<\/a><a href="\/connect"[^>]*>Connect<\/a><\/nav>/);
      expect(html, path).toContain('<span class="email">owner@example.com</span>');
      expect(html, path).toContain('<form method="post" action="/auth/sign-out"><button class="button">Sign out</button></form>');
    }
  });
});

describe("the page signed out, once sign-in is set up", () => {
  it("offers only sign-in with the providers set up in one card, and none of the guide", async () => {
    const response = await send(withGitHubSignIn(createFakeEnv()), "/");
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("<h1>Sign in</h1>");
    expect(html).toContain('<form method="post" action="/auth/github/sign-in"><button class="button provider">');
    expect(html).toContain("Continue with GitHub");
    expect(html).not.toContain("Continue with Google");
    expect(html).toContain("Not on the list? Ask the owner of this wishbox to add your email.");
    expect(html).not.toContain("<script");
    for (const detail of ["/mcp", "claude mcp add", "Add custom connector", "last saved", "Instructions the AI gets", "wishbox save", "GITHUB_CLIENT", "/auth/sign-out"]) expect(html).not.toContain(detail);
  });

  it("offers Google alone, or both, as set up", async () => {
    const googleOnly = await (await send(withGoogleSignIn(createFakeEnv()), "/")).text();
    const both = await (await send(withGoogleSignIn(withGitHubSignIn(createFakeEnv())), "/")).text();

    expect(googleOnly).toContain("Continue with Google");
    expect(googleOnly).not.toContain("Continue with GitHub");
    expect(both).toContain("Continue with GitHub");
    expect(both).toContain("Continue with Google");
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

  it("signs an allowed GitHub email in with a 7-day HttpOnly cookie and lands on Notes, the root page sending it there too", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const { callback, jar } = await signInToPage(env, network, { provider: "github", email: "Owner@Example.com" });
    const root = await send(env, "/", { headers: { cookie: jar.header() } });
    const html = await (await send(env, callback.headers.get("location")!, { headers: { cookie: jar.header() } })).text();

    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toBe("/memories");
    expect(callback.headers.getSetCookie().join()).toMatch(/Max-Age=604800; Path=\/; HttpOnly; Secure; SameSite=Lax/);
    expect(root.status).toBe(302);
    expect(root.headers.get("location")).toBe("/memories");
    expect(html).toContain("<h1>Notes</h1>");
    expect(html).toContain('<span class="email">owner@example.com</span>');
    expect(html).toContain("Sign out");
    expect(html).not.toContain("gh-secret");
  });

  it("signs an allowed Google email in", async () => {
    const env = withGoogleSignIn(createFakeEnv());

    const { jar } = await signInToPage(env, network, { provider: "google", email: "owner@example.com" });

    expect(await isSignedIn(env, jar)).toBe(true);
  });

  it("refuses an email not on the list and an unverified one, leaving the browser signed out", async () => {
    const env = withGitHubSignIn(createFakeEnv());

    const stranger = await signInToPage(env, network, { provider: "github", email: "stranger@example.com" });
    const unverified = await signInToPage(env, network, { provider: "github", email: "owner@example.com", isVerified: false });

    expect(stranger.callback.status).toBe(403);
    expect(await stranger.callback.text()).toContain("This email isn&#39;t allowed");
    expect(unverified.callback.status).toBe(403);
    expect(await unverified.callback.text()).toContain("This email isn&#39;t verified");
    expect(await isSignedIn(env, stranger.jar)).toBe(false);
    expect(await isSignedIn(env, unverified.jar)).toBe(false);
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
      expect(await (await send(env, "/", { headers: { cookie: `wishbox_session=${value}` } })).text()).toContain("Continue with GitHub");
    }
  });

  it("counts a session older than 7 days as signed out", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    vi.setSystemTime(Date.now() + 7 * 24 * 60 * 60 * 1000 + 60_000);

    expect(await viewPage(env, jar)).toContain("Continue with GitHub");
  });

  it("signs out an email removed from the list on its next view", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    env.ALLOWED_EMAILS = "someone@example.com";

    expect(await viewPage(env, jar)).toContain("Continue with GitHub");
  });

  it("signs out with the page's form, clearing the cookie", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    const signOut = await send(env, "/auth/sign-out", { method: "POST", headers: { origin: ORIGIN, cookie: jar.header() } });
    jar.keep(signOut);

    expect(signOut.status).toBe(303);
    expect(signOut.headers.get("location")).toBe("/");
    expect(await viewPage(env, jar)).toContain("Continue with GitHub");
  });

  it("refuses a sign-out posted from another site", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    const { jar } = await signInToPage(env, network, { provider: "github", email: "owner@example.com" });

    const signOut = await send(env, "/auth/sign-out", { method: "POST", headers: { origin: "https://evil.example", cookie: jar.header() } });
    jar.keep(signOut);

    expect(signOut.status).toBe(403);
    expect(await isSignedIn(env, jar)).toBe(true);
  });
});

