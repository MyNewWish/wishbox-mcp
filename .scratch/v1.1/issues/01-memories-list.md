# 01: Memories page: the list

**What to build:** a signed-in user opens a Memories page from the connect guide and sees their own unexpired memories, newest first, 20 at a time, each with title, tags, saved and expiry times, and its full text on opening. See the spec's "Routes", "Who is signed in", "One store", "Paging", "Reading a memory", "Times", "Escaping" and "Navigation" decisions.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The guide links to Memories; Memories links back, shows "Signed in as <email>" and Sign out
- [ ] Signed out, Memories redirects to the root page; before setup it answers not set up yet; a removed email is signed out on the next visit
- [ ] Lists the caller's 20 newest unexpired memories through the same store as MCP; "Older" pages with the store's cursor
- [ ] Each shows title, tags, "3 days ago" with the exact UTC time, and "expires in 27 days" with the date; full text opens in place without JavaScript
- [ ] Empty state "Nothing saved yet"
- [ ] A memory saved through MCP appears; another email's memories never do; expired ones never do
- [ ] Every value escaped; no-store caching; no script besides the hash-allowed copy script
- [ ] Tests through the Worker boundary as a signed-in browser; `npm run check` passes
