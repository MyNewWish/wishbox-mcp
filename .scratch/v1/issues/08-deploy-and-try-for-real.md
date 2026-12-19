# 08: Deploy and try it for real

**What to build:** the owner deploys wishbox with the button on their own Cloudflare account and checks it works with real clients.

**Blocked by:** 07

**Status:** ready-for-human

- [ ] The button deploys with no errors; D1, KV and the cron exist
- [ ] The page's checklist is enough to make the GitHub OAuth app and add the secrets
- [ ] Claude Code and claude.ai connect; an email off the list is refused
- [ ] `wishbox save/list/search/delete` reach wishbox; "remember this" still goes to Claude's own memory
- [ ] A memory saved in one client is found from the other
- [ ] The daily job shows in the Worker's logs the next day
