# 04: Delete with confirmation

**What to build:** each memory on the page has Delete, which asks on a confirmation page before deleting it for good, for the page and every agent. See the spec's "Routes", "Forms" and "One store" decisions.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Delete opens a confirmation page: "Delete '<title>'? This can't be undone." with Delete and Cancel
- [ ] Cancel returns to the list as it was (words, tag)
- [ ] Confirming deletes and redirects with a notice; MCP no longer finds it
- [ ] Another email's id and a missing id both answer "Nothing in the wishbox has that id."
- [ ] Cross-site and signed-out posts are refused
