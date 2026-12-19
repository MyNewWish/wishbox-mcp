# 05: Instructions and prompts

**What to build:** the AI uses wishbox only when a message starts with `wishbox`, never confuses it with its own memory, and the owner can replace the instructions with `WISHBOX_INSTRUCTIONS`. Clients that show MCP prompts get save, list, search and delete as prompts. See the spec's "Names" and "Instructions" decisions.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Built-in server instructions: use the tools only on a message starting with `wishbox` plus save, list, search or delete; not for "remember" or the client's own memory; for delete by words, search, show the match and ask before deleting by id
- [ ] No instruction, tool name or tool description uses the word "memory"
- [ ] A non-empty `WISHBOX_INSTRUCTIONS` replaces the server instructions a client receives; tool descriptions stay built in
- [ ] Four MCP prompts named like the tools are listed
