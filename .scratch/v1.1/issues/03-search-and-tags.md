# 03: Search and tag filter

**What to build:** the Memories page searches by words like `wishbox search` and filters by a tag, with both kept in the page address. See the spec's "Routes" and "One store" decisions.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A words box: every word must match, by word start, newest first; search syntax treated as plain words
- [ ] An empty search shows the newest
- [ ] Clicking a tag lists only that tag; a control clears it
- [ ] Words and tag are query parameters, kept by "Older", Back and reload
- [ ] Search words and tag are escaped where shown
