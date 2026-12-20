// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>

/**
 * What a client is told about the wishbox: the server instructions it reads when it connects, and the
 * five prompts clients show as slash commands. None of it says "memory", so the AI doesn't mix the
 * wishbox up with the client's own.
 */
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Env } from "../env";

/** The built-in instructions, used while `WISHBOX_INSTRUCTIONS` is empty: one line, as every session reads it. */
const BUILT_IN_INSTRUCTIONS =
  "Call wishbox tools only when the user's message starts with `wishbox` (save, recent, search, update, delete); never otherwise. Update and delete take an id.";

/** The instructions in use: `WISHBOX_INSTRUCTIONS` when set, else the built-in text. */
export function instructionsInUse(env: Env): string {
  return env.WISHBOX_INSTRUCTIONS?.trim() || BUILT_IN_INSTRUCTIONS;
}

/** Each prompt sends the user message `wishbox <command> <arguments>`, which the instructions act on. */
const PROMPTS = [
  { command: "save", description: "Save text to the wishbox.", arguments: [{ name: "text", description: "What to save." }] },
  { command: "recent", description: "Show the newest notes in the wishbox.", arguments: [{ name: "count", description: "How many, 5 unless given.", isOptional: true }] },
  { command: "search", description: "Search the wishbox for notes about something.", arguments: [{ name: "what", description: "What to look for." }] },
  {
    command: "update",
    description: "Replace a wishbox note's text by its id.",
    arguments: [
      { name: "id", description: "The note's id." },
      { name: "text", description: "The new text." },
    ],
  },
  { command: "delete", description: "Delete a wishbox note by its id.", arguments: [{ name: "id", description: "The note's id." }] },
];

/** Registers save, recent, search, update and delete as prompts named like the tools. */
export function registerPrompts(server: McpServer): void {
  for (const { command, description, arguments: promptArguments } of PROMPTS) {
    const argsSchema = z.object(
      Object.fromEntries(promptArguments.map((argument) => [argument.name, "isOptional" in argument ? z.string().optional().describe(argument.description) : z.string().describe(argument.description)])),
    );
    server.registerPrompt(`wishbox_${command}`, { description, argsSchema }, (args: Record<string, string | undefined> = {}) => {
      const text = [`wishbox ${command}`, ...promptArguments.map((argument) => args[argument.name])].filter(Boolean).join(" ");
      return { messages: [{ role: "user", content: { type: "text", text } }] };
    });
  }
}
