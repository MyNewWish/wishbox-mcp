// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/** The wishbox tools: their names, descriptions and inputs, each bound to the caller's email. */
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { MemoryError } from "../memories/memory-error";
import {
  deleteMemory,
  listMemories,
  MAX_TAG_COUNT,
  MAX_TAG_LENGTH,
  MAX_TEXT_BYTES,
  MAX_TITLE_LENGTH,
  parseMemoryId,
  readMemory,
  saveMemory,
  searchMemories,
} from "../memories/memory-store";
import { MAX_KEEP_DAYS } from "../memories/retention";
import type { ToolContext } from "./mcp-handler";

const DEFAULT_LIST_LIMIT = 20;
const MAX_LIST_LIMIT = 100;
const DEFAULT_SEARCH_LIMIT = 10;
const MAX_SEARCH_LIMIT = 50;

const saveInputSchema = z.object({
  text: z.string().describe(`What to keep, at most ${MAX_TEXT_BYTES / 1024} KB.`),
  title: z.string().optional().describe(`A short title, at most ${MAX_TITLE_LENGTH} characters. Defaults to the text's first line.`),
  tags: z.array(z.string()).optional().describe(`Up to ${MAX_TAG_COUNT} tags, each at most ${MAX_TAG_LENGTH} characters, no commas.`),
  keep: z.string().optional().describe(`How long to keep it: <n>d, <n>w, <n>m (30 days) or <n>y (365 days), at most 1 year (${MAX_KEEP_DAYS} days). Defaults to the owner's setting.`),
});

const listInputSchema = z.object({
  limit: z.number().int().positive().optional().describe(`How many to return: ${DEFAULT_LIST_LIMIT} by default, at most ${MAX_LIST_LIMIT}.`),
  tag: z.string().optional().describe("Only entries with this tag."),
  cursor: z.string().optional().describe("The cursor from the previous answer, for the next page."),
  id: z.string().optional().describe("Open this one entry in full, with its text."),
});

const searchInputSchema = z.object({
  words: z.string().describe("The words to find, as the user gave them. Every word must match the start of a word in the title, text or tags."),
  limit: z.number().int().positive().optional().describe(`How many to return: ${DEFAULT_SEARCH_LIMIT} by default, at most ${MAX_SEARCH_LIMIT}.`),
});

const deleteInputSchema = z.object({
  id: z.string().describe("The id of the entry to delete, as wishbox_save, wishbox_list or wishbox_search answered it."),
});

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
      description:
        "Saves a note to the wishbox, shared by all of the user's AI sessions. Answers its id, title, saved time and expiry time (UTC ISO 8601).",
      inputSchema: saveInputSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (input) => answer(() => saveMemory(ctx.env, ctx.email, input)),
  );
  server.registerTool(
    "wishbox_list",
    {
      title: "List the wishbox",
      description:
        "Lists the user's wishbox entries newest first: id, title, tags, saved and expiry times (UTC ISO 8601), without their text, and a cursor when there are more. With id, answers that one entry with its text.",
      inputSchema: listInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) =>
      answer(() =>
        input.id === undefined
          ? listMemories(ctx.env, ctx.email, { limit: Math.min(input.limit ?? DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT), tag: input.tag, cursor: input.cursor })
          : readMemory(ctx.env, ctx.email, parseMemoryId(input.id)),
      ),
  );
  server.registerTool(
    "wishbox_search",
    {
      title: "Search the wishbox",
      description:
        "Finds the user's wishbox entries containing every word given, each matching the start of a word in the title, text or tags. Answers them newest first with id, title, tags, text, saved and expiry times (UTC ISO 8601).",
      inputSchema: searchInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => answer(() => searchMemories(ctx.env, ctx.email, input.words, Math.min(input.limit ?? DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT))),
  );
  server.registerTool(
    "wishbox_delete",
    {
      title: "Delete from the wishbox",
      description: "Permanently deletes one of the user's wishbox entries by its id. There is no undo.",
      inputSchema: deleteInputSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    (input) => answer(() => deleteMemory(ctx.env, ctx.email, parseMemoryId(input.id))),
  );
}
