# 02: Memories page: recent and search

**What to build:** a signed-in user opens Memories from the connect guide and sees their newest notes, 20 at a time, each by its first line and when it was last saved, opening to its full text, with a search box that works like `wishbox search`. See the spec's "Memories page", "Who is signed in", "One store", "Times" and "Navigation" decisions.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] The guide links to Memories; Memories links back, shows "Signed in as <email>" and Sign out
- [ ] Signed out, Memories redirects to the root page; before setup it answers not set up yet; a removed email is signed out on the next visit
- [ ] Newest 20 notes by savedAt with "Older"; each shows its first line and "3 days ago" with the exact UTC time; full text opens in place without JavaScript; no expiry shown
- [ ] A search box: keywords split on spaces and commas, any-keyword matching as in MCP; empty shows newest; keywords kept in the address across Older, Back and reload
- [ ] "Nothing saved yet" when empty
- [ ] Notes saved through MCP appear; other emails' and expired notes never do
- [ ] Every value escaped; no-store on every response; no script besides the hash-allowed copy script
