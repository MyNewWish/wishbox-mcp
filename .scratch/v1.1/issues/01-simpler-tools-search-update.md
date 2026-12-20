# 01: Simpler tools, any-keyword search, and update

**What to build:** the MCP side of v1.1: a note is just its text; `wishbox_search` covers recent and any-keyword search, returning `{ id, savedAt, text }`; `wishbox_update(id, text)` replaces a note's text and restarts its retention; `wishbox_list`, titles, tags and keep go; the instructions shrink to one line and each tool description to one sentence naming its command. See the spec's "A note", "Retention", "Tools", "Matching", "Search index removed", "Instructions", "Tool descriptions" and "Prompts" decisions.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `wishbox_save(text)` answers id and savedAt; title, tags and keep are no longer accepted
- [ ] Save and update set savedAt = now and expiresAt = now + `RETENTION_DAYS`; no answer shows expiry
- [ ] `wishbox_search(keywords?, limit?)`: no keywords → newest by savedAt, default 5; 1–20 keywords → notes containing any keyword (case-insensitive for ASCII, Chinese inside sentences, `%`/`_`/quotes literal), ranked by keywords matched then newest, default 10; max 50; each result exactly `{ id, savedAt, text }`
- [ ] `wishbox_update(id, text)`: same text rules as save; answers id and savedAt; another email's, missing and expired ids answer "Nothing in the wishbox has that id."
- [ ] `wishbox_list` removed; `wishbox_delete` unchanged
- [ ] A new migration drops the full-text index table and the title and tags columns, keeping every note's id, owner, text, saved and expiry times; the code keeping the index in step is removed; released migrations untouched
- [ ] Built-in instructions are the spec's one line; `WISHBOX_INSTRUCTIONS` still replaces them
- [ ] Each tool description is one sentence starting "Only for `wishbox …`"; search's also asks the AI to expand requests into related keywords (synonyms, spellings, English and Chinese) and names the result fields; no tool text says "memory"
- [ ] Five prompts: save, recent, search, update, delete
- [ ] README and the guide's command list and retention rule match ("deleted `RETENTION_DAYS` days after last saved or updated")
- [ ] Tests through the Worker boundary, including a v1 database upgraded with notes kept and searchable; `npm run check` passes
