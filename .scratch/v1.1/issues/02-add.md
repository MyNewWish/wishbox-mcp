# 02: Add

**What to build:** the Memories page's add form saves a memory under the same rules as `wishbox_save`. See the spec's "Routes", "Forms", "One store" and "Keep choices" decisions.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Form: text, optional title, optional comma-separated tags, keep (Default naming the current `RETENTION_DAYS`, 1 week, 1 month, 3 months, 6 months, 1 year)
- [ ] Success redirects to the list with the new memory first and a short notice
- [ ] A refusal (store limits) shows the reason, worded as in MCP, with the entered values kept
- [ ] Cross-site posts and signed-out posts are refused
- [ ] What's added is found by `wishbox_search` through MCP
