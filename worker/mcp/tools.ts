// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** The wishbox tools: their names, descriptions and inputs, each bound to the caller's email. */
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { MemoryError } from "../memories/memory-error";
import { deleteMemory, MAX_KEYWORD_COUNT, MAX_TEXT_BYTES, parseMemoryId, saveMemory, searchMemories, updateMemory } from "../memories/memory-store";
import type { ToolContext } from "./mcp-handler";

const DEFAULT_RECENT_LIMIT = 5;
const DEFAULT_SEARCH_LIMIT = 10;
const MAX_SEARCH_LIMIT = 50;

const textSchema = z.string().describe(`The note's text, at most ${MAX_TEXT_BYTES / 1024} KB; its first line is its heading.`);
const idSchema = z.string().describe("The note's id, as the user gave it.");

// Strict, so a field v1 took (title, tags, keep) is refused instead of silently dropped.
const saveInputSchema = z.strictObject({ text: textSchema });

const searchInputSchema = z.strictObject({
  keywords: z
    .array(z.string())
    .optional()
    .describe(`Up to ${MAX_KEYWORD_COUNT} keywords; a note matches when its text contains any of them. Leave out for the newest notes.`),
  limit: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(`How many to return: ${DEFAULT_RECENT_LIMIT} by default without keywords, ${DEFAULT_SEARCH_LIMIT} with them, at most ${MAX_SEARCH_LIMIT}.`),
});

const updateInputSchema = z.strictObject({ id: idSchema, text: textSchema.describe(`The note's new text, at most ${MAX_TEXT_BYTES / 1024} KB.`) });

const deleteInputSchema = z.strictObject({ id: idSchema });

/** Runs a tool and answers with its JSON result, or with a tool error for a refusal the AI can act on. */
async function answer(run: () => Promise<unknown>) {
  try {
    return { content: [{ type: "text" as const, text: JSON.stringify(await run()) }] };
  } catch (error) {
    if (error instanceof MemoryError) return { isError: true, content: [{ type: "text" as const, text: error.message }] };
    throw error;
  }
}

/** Registers every wishbox tool on this request's server. */
export function registerTools(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    "wishbox_save",
    {
      title: "Save to the wishbox",
      description: "Only for `wishbox save <text>`: saves the text as a new note in the wishbox and answers its id and savedAt.",
      inputSchema: saveInputSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (input) => answer(() => saveMemory(ctx.env, ctx.email, input.text)),
  );
  server.registerTool(
    "wishbox_search",
    {
      title: "Search the wishbox",
      description:
        "Only for `wishbox recent [n]` (no keywords, n as limit) and `wishbox search <what>` (expand the request into related keywords: synonyms, other spellings, English and Chinese): answers the wishbox notes containing any keyword, best match first, else the newest; each result: id, savedAt (last saved or updated, UTC), text.",
      inputSchema: searchInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => {
      const hasKeywords = input.keywords?.some((keyword) => keyword.trim()) ?? false;
      const limit = Math.min(input.limit ?? (hasKeywords ? DEFAULT_SEARCH_LIMIT : DEFAULT_RECENT_LIMIT), MAX_SEARCH_LIMIT);
      return answer(() => searchMemories(ctx.env, ctx.email, { keywords: input.keywords, limit }));
    },
  );
  server.registerTool(
    "wishbox_update",
    {
      title: "Update in the wishbox",
      description: "Only for `wishbox update <id> <text>`: replaces that wishbox note's text, keeping its id and starting its retention again, and answers its id and savedAt.",
      inputSchema: updateInputSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    (input) => answer(() => updateMemory(ctx.env, ctx.email, parseMemoryId(input.id), input.text)),
  );
  server.registerTool(
    "wishbox_delete",
    {
      title: "Delete from the wishbox",
      description: "Only for `wishbox delete <id>`: permanently deletes that wishbox note; there is no undo.",
      inputSchema: deleteInputSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    (input) => answer(() => deleteMemory(ctx.env, ctx.email, parseMemoryId(input.id))),
  );
}
