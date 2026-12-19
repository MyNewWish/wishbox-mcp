# 03: Search

**What to build:** `wishbox search <words>` finds the caller's memories containing all the words, by word start, in title, text or tags, newest first, with full text and times. See the spec's "Search" decision.

**Blocked by:** 02

**Status:** ready-for-agent

- [x] A migration adds an FTS5 index over title, text and tags
- [x] Save writes the index row in the same batch, in code (no database triggers)
- [x] Every word must match; each matches as a word start ("deploy" finds "deployed")
- [x] Search syntax in the user's words is treated as plain words
- [x] Results are newest first, with full text, saved and expiry times; `limit` defaults to 10 and is lowered to 50
- [x] Expired memories and other emails' memories never appear
