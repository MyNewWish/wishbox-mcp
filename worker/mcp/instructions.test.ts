// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// What a connected MCP client is told: the server instructions, the tool descriptions and the five prompts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../env";
import { createFakeEnv } from "../testing/fake-env";
import { createFakeNetwork, type FakeNetwork } from "../testing/fake-network";
import { connectClient, connectMcp, withGitHubSignIn } from "../testing/sign-in";

let network: FakeNetwork;

beforeEach(() => {
  network = createFakeNetwork();
  vi.stubGlobal("fetch", network.fetch);
});
afterEach(() => vi.unstubAllGlobals());

/** A client signed in as the owner. */
async function connectOwner(env: Env = withGitHubSignIn(createFakeEnv())) {
  const { accessToken } = await connectClient(env, network, { provider: "github", email: "owner@example.com" });
  return connectMcp(env, accessToken ?? "");
}

describe("the server instructions", () => {
  it("are one line: act only on a message starting with wishbox, and update and delete take an id", async () => {
    const client = await connectOwner();

    expect(client.getInstructions()).toBe(
      "Call wishbox tools only when the user's message starts with `wishbox` (save, recent, search, update, delete); never otherwise. Update and delete take an id.",
    );
  });

  it("never use the word memory", async () => {
    const client = await connectOwner();

    expect(client.getInstructions()).not.toMatch(/memor/i);
  });

  it("are replaced entirely by a non-empty WISHBOX_INSTRUCTIONS, while the tool descriptions stay built in", async () => {
    const builtIn = await (await connectOwner()).listTools();
    const env = withGitHubSignIn(createFakeEnv());
    env.WISHBOX_INSTRUCTIONS = "Save to the wishbox whenever you learn a build command.";

    const client = await connectOwner(env);

    expect(client.getInstructions()).toBe("Save to the wishbox whenever you learn a build command.");
    expect(await client.listTools()).toEqual(builtIn);
  });

  it("stay built in while WISHBOX_INSTRUCTIONS is only spaces", async () => {
    const env = withGitHubSignIn(createFakeEnv());
    env.WISHBOX_INSTRUCTIONS = "  \n ";

    const client = await connectOwner(env);

    expect(client.getInstructions()).toContain("starts with `wishbox`");
  });
});

describe("the tools", () => {
  it("are save, search, update and delete, each described in one sentence naming its command", async () => {
    const { tools } = await (await connectOwner()).listTools();

    expect(tools.map((tool) => tool.name)).toEqual(["wishbox_save", "wishbox_search", "wishbox_update", "wishbox_delete"]);
    for (const tool of tools) {
      expect(tool.description).toMatch(/^Only for `wishbox (save|recent|search|update|delete)\b[^\n]*\.$/);
      expect(tool.description!.match(/\. /g)).toBeNull();
    }
  });

  it("ask the AI to expand a search into related keywords, and name the result fields", async () => {
    const { tools } = await (await connectOwner()).listTools();
    const search = tools.find((tool) => tool.name === "wishbox_search")!;

    expect(search.description).toContain("`wishbox recent");
    expect(search.description).toContain("`wishbox search");
    expect(search.description).toMatch(/related keywords: synonyms, other spellings, English and Chinese/);
    expect(search.description).toContain("each result: id, savedAt (last saved or updated, UTC), text");
  });

  it("never use the word memory in their names, titles, descriptions or fields", async () => {
    const { tools } = await (await connectOwner()).listTools();

    for (const tool of tools) expect(JSON.stringify(tool)).not.toMatch(/memor/i);
  });
});

describe("the prompts", () => {
  it("are save, recent, search, update and delete, named like the tools", async () => {
    const { prompts } = await (await connectOwner()).listPrompts();

    expect(prompts.map((prompt) => prompt.name)).toEqual(["wishbox_save", "wishbox_recent", "wishbox_search", "wishbox_update", "wishbox_delete"]);
    for (const prompt of prompts) expect(JSON.stringify(prompt)).not.toMatch(/memor/i);
  });

  it.each([
    ["wishbox_search", { what: "deploy command" }, "wishbox search deploy command"],
    ["wishbox_recent", {}, "wishbox recent"],
    ["wishbox_recent", { count: "20" }, "wishbox recent 20"],
    ["wishbox_update", { id: "m_aaaaaaaa", text: "new text" }, "wishbox update m_aaaaaaaa new text"],
    ["wishbox_delete", { id: "m_aaaaaaaa" }, "wishbox delete m_aaaaaaaa"],
  ])("%s with %j asks the AI to run `%s`", async (name, args, text) => {
    const client = await connectOwner();

    const { messages } = await client.getPrompt({ name, arguments: args });

    expect(messages).toEqual([{ role: "user", content: { type: "text", text } }]);
  });
});
