// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// The public page at the root: the setup checklist, then the guide to connecting clients.
import { describe, expect, it } from "vitest";
import { createFakeEnv } from "../testing/fake-env";
import { ORIGIN, send, withGitHubSignIn, withGoogleSignIn } from "../testing/sign-in";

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

  it("lists Google's callback URL and secrets as optional", async () => {
    const html = await (await send(createFakeEnv(), "/")).text();

    expect(html).toContain("Optional: Google sign-in");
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

describe("the page once sign-in is set up", () => {
  it("shows the MCP URL, the Claude Code command and the other clients' steps, and no secret", async () => {
    const html = await (await send(withGitHubSignIn(createFakeEnv()), "/")).text();

    expect(html).toContain(`${ORIGIN}/mcp`);
    expect(html).toContain(`claude mcp add --transport http wishbox ${ORIGIN}/mcp`);
    expect(html).toContain("Add custom connector");
    expect(html).toContain("Other MCP clients");
    expect(html).not.toContain("GITHUB_CLIENT_SECRET");
    expect(html).not.toContain("gh-secret");
  });

  it("is the connect guide with Google alone set up too", async () => {
    const html = await (await send(withGoogleSignIn(createFakeEnv()), "/")).text();

    expect(html).toContain("claude mcp add");
  });

  it("shows the trigger words and the retention rule with the current RETENTION_DAYS", async () => {
    const env = Object.assign(withGitHubSignIn(createFakeEnv()), { RETENTION_DAYS: "45" });

    const html = await (await send(env, "/")).text();

    expect(html).toContain("<code>wishbox save &lt;text&gt;</code>");
    expect(html).toContain("<code>wishbox search &lt;words&gt;</code>");
    expect(html).toContain("kept for 45 days");
    expect(html).toContain("at most 365 days");
  });

  it("shows the days actually used when RETENTION_DAYS is out of range", async () => {
    const env = Object.assign(withGitHubSignIn(createFakeEnv()), { RETENTION_DAYS: "999" });

    const html = await (await send(env, "/")).text();

    expect(html).toContain("kept for 30 days");
  });

  it("shows the built-in instructions and that clients see changes after reconnecting", async () => {
    const html = await (await send(withGitHubSignIn(createFakeEnv()), "/")).text();

    expect(html).toContain("Use these tools only when the user&#39;s message starts with `wishbox`");
    expect(html).toContain("only after it reconnects");
  });

  it("shows WISHBOX_INSTRUCTIONS, escaped, when set", async () => {
    const env = Object.assign(withGitHubSignIn(createFakeEnv()), { WISHBOX_INSTRUCTIONS: "Use <b>wishbox</b> for notes." });

    const html = await (await send(env, "/")).text();

    expect(html).toContain("Use &lt;b&gt;wishbox&lt;/b&gt; for notes.");
    expect(html).not.toContain("only when the user");
  });
});
