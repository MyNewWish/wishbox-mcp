// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

// What a connected MCP client is told: the server instructions and the four prompts.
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
  it("tell the AI to act only on a message starting with wishbox, never as its own memory", async () => {
    const client = await connectOwner();

    const instructions = client.getInstructions() ?? "";

    expect(instructions).toContain("starts with `wishbox`");
    expect(instructions).toMatch(/save, list, search or delete/);
    expect(instructions).toContain('"remember"');
    expect(instructions).toMatch(/search .* show .* ask before deleting/i);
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
  it("never use the word memory in their names, titles or descriptions", async () => {
    const { tools } = await (await connectOwner()).listTools();

    for (const tool of tools) expect([tool.name, tool.title, tool.description].join(" ")).not.toMatch(/memor/i);
  });
});

describe("the prompts", () => {
  it("are save, list, search and delete, named like the tools", async () => {
    const { prompts } = await (await connectOwner()).listPrompts();

    expect(prompts.map((prompt) => prompt.name)).toEqual(["wishbox_save", "wishbox_list", "wishbox_search", "wishbox_delete"]);
    for (const prompt of prompts) expect(JSON.stringify(prompt)).not.toMatch(/memor/i);
  });

  it("ask the AI to run the matching wishbox command", async () => {
    const client = await connectOwner();

    const { messages } = await client.getPrompt({ name: "wishbox_search", arguments: { words: "deploy command" } });

    expect(messages).toEqual([{ role: "user", content: { type: "text", text: "wishbox search deploy command" } }]);
  });
});
