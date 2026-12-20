# 04: Edit on the page

**What to build:** Edit on each note opens its text in a form and saves it on the same note, under the same rules as `wishbox_update`. See the spec's "Memories page" and "One store" decisions.

**Blocked by:** 02

**Status:** done

- [x] Edit opens a pre-filled form; saving keeps the id, moves "saved" to now and restarts retention; redirects with a notice
- [x] A refusal keeps the edited text and shows the reason
- [x] Another email's, missing and expired ids answer "Nothing in the wishbox has that id."
- [x] Cross-site and signed-out posts are refused
- [x] MCP search finds the new text, not the old
