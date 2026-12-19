# 03: Search

**What to build:** `wishbox search <words>` finds the caller's memories containing all the words, by word start, in title, text or tags, newest first, with full text and times. See the spec's "Search" decision.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] A migration adds an FTS5 index over title, text and tags
- [ ] Save writes the index row in the same batch, in code (no database triggers)
- [ ] Every word must match; each matches as a word start ("deploy" finds "deployed")
- [ ] Search syntax in the user's words is treated as plain words
- [ ] Results are newest first, with full text, saved and expiry times; `limit` defaults to 10 and is lowered to 50
- [ ] Expired memories and other emails' memories never appear
