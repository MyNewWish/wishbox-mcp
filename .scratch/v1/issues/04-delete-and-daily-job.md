# 04: Delete and the daily job

**What to build:** `wishbox delete <id>` permanently deletes the caller's memory, and the 03:00 UTC daily job deletes every expired memory. Both remove the search index rows too. See the spec's "Ownership" and "The daily job" decisions.

**Blocked by:** 03

**Status:** ready-for-agent

- [x] `wishbox_delete(id)` deletes the caller's memory and its index row; afterwards it can't be listed, opened or found
- [x] A missing id and another email's id both answer "Nothing in the wishbox has that id." (ticket 02's wording; texts to the AI never say "memory")
- [x] The scheduled handler deletes expired memories and their index rows in batches and logs how many it deleted
- [x] Unexpired memories are untouched by the job
