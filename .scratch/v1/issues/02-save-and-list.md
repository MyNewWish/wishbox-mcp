# 02: Save and list

**What to build:** `wishbox save` and `wishbox list` work end to end: a signed-in client saves a memory and gets its id and expiry back, and lists its own unexpired memories, newest first. See the spec's "A memory", "Ownership", "Retention" and "Tool contracts" decisions.

**Blocked by:** 01

**Status:** done

- [x] A migration adds the memories table
- [x] `wishbox_save(text, title?, tags?, keep?)` returns id (`m_` + 8 lowercase letters/digits), title, saved and expiry times in UTC ISO 8601
- [x] Title defaults to the first line, cut to 100 characters; text over 10 KB, more than 10 tags, a tag over 30 characters or with a comma are refused with the limit named; tags are stored lowercase
- [x] `keep` accepts `<n>d|w|m|y` (m = 30 days, y = 365 days), 1 to 365 days; beyond a year is refused naming the maximum; without it the expiry is `RETENTION_DAYS` days
- [x] `wishbox_list(limit?, tag?, cursor?, id?)` returns id, title, tags, saved and expires, newest first, with a cursor when there are more; `limit` defaults to 20 and is lowered to 100
- [x] `tag` filters; `id` returns that one memory with its text
- [x] Memories past their expiry are never returned
- [x] Another email's memories are never listed or opened; another email's id answers like a missing one
