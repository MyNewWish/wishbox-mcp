// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * What a client is told about the wishbox: the server instructions it reads when it connects, and the
 * four prompts clients show as slash commands. None of it says "memory", so the AI doesn't mix the
 * wishbox up with the client's own.
 */
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Env } from "../env";

/** The built-in instructions, used while `WISHBOX_INSTRUCTIONS` is empty. */
export const BUILT_IN_INSTRUCTIONS = [
  "wishbox is a store of notes shared by all of the user's AI sessions.",
  "Use these tools only when the user's message starts with `wishbox`, followed by save, list, search or delete:",
  "`wishbox save …` → wishbox_save, `wishbox list` → wishbox_list, `wishbox search …` → wishbox_search, `wishbox delete …` → wishbox_delete.",
  'Never use them otherwise: when the user says "remember" or asks you to keep something in mind, use your own client\'s features, not the wishbox.',
  "For `wishbox delete <id>`, delete that id. For `wishbox delete <words>`, search for the words first, show the match and ask before deleting by id.",
].join("\n");

/** The instructions in use: `WISHBOX_INSTRUCTIONS` when set, else the built-in text. */
export function instructionsInUse(env: Env): string {
  return env.WISHBOX_INSTRUCTIONS.trim() || BUILT_IN_INSTRUCTIONS;
}

/** Each prompt sends the user message `wishbox <command> <argument>`, which the instructions act on. */
const PROMPTS = [
  { command: "save", description: "Save text to the wishbox.", argument: { name: "text", description: "What to save." } },
  { command: "list", description: "List what's in the wishbox, newest first." },
  { command: "search", description: "Search the wishbox.", argument: { name: "words", description: "The words to look for." } },
  { command: "delete", description: "Delete from the wishbox by id, or by words after confirming the match.", argument: { name: "target", description: "An id, or words to search for." } },
];

/** Registers wishbox_save, wishbox_list, wishbox_search and wishbox_delete as prompts. */
export function registerPrompts(server: McpServer): void {
  for (const { command, description, argument } of PROMPTS) {
    const argsSchema = argument ? z.object({ [argument.name]: z.string().describe(argument.description) }) : undefined;
    server.registerPrompt(`wishbox_${command}`, { description, argsSchema }, (args: Record<string, string> = {}) => {
      const text = [`wishbox ${command}`, argument && args[argument.name]].filter(Boolean).join(" ");
      return { messages: [{ role: "user", content: { type: "text", text } }] };
    });
  }
}
