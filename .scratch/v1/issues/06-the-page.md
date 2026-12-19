# 06: The page

**What to build:** the public page at the Worker's root: a setup checklist until a sign-in provider has both secrets, then the guide to connecting clients. See the spec's "The page" decision.

**Blocked by:** 05

**Status:** ready-for-agent

- [x] Setup state: the GitHub callback URL built from the request's origin with a copy button, the link to GitHub's New OAuth App page with what to enter in each box, where to add the secrets in the Cloudflare dashboard, and set/missing for each secret and for `ALLOWED_EMAILS`, never a value
- [x] Google's callback URL and secrets are listed as optional
- [x] Connect state: the MCP URL, the `claude mcp add --transport http wishbox <url>/mcp` command, Claude Desktop and claude.ai custom connector steps, generic client notes
- [x] The trigger-word cheat sheet, the retention rule with the current `RETENTION_DAYS`, the instructions in use, and the note that clients see changed instructions after reconnecting
- [x] No sign-in and no script needed; works without JavaScript
