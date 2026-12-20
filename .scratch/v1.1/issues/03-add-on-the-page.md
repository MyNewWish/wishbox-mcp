# 03: Add on the page

**What to build:** the Memories page's form saves a note's text under the same rules as `wishbox_save`. See the spec's "Memories page" and "One store" decisions.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] A text form; success redirects to the list with the new note first and a short notice
- [ ] A refusal (empty, over 10 KB) shows the reason, worded as in MCP, with the text kept
- [ ] Cross-site and signed-out posts are refused
- [ ] What's added is found by `wishbox_search` through MCP
