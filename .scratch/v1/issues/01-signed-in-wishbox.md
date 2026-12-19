# 01: A signed-in wishbox with no tools yet

**What to build:** a stripped copy of Fanout without its git history, named wishbox: an MCP client signs in with GitHub (or Google when configured), only emails on `ALLOWED_EMAILS` get a grant, a removed email is refused on its next call, and `/mcp` refuses everyone until a sign-in provider is set up. Everything wishbox doesn't use is deleted. See the spec's "Starting point", "Configuration", "Bindings" and "Sign-in" decisions.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Repo is Fanout's code without history; Connectors, Posts, media/R2, Durable Objects, budgets, notifications/email, the Activity log, the setup page, settings in the database and the React dashboard are gone
- [ ] Worker, package and MCP server are named `wishbox`; the MCP server lists no tools yet
- [ ] Wrangler config declares one D1 database, one KV namespace, a Cron Trigger at 03:00 UTC, and the variables `ALLOWED_EMAILS`, `RETENTION_DAYS` (30), `WISHBOX_INSTRUCTIONS` (empty)
- [ ] The cookie-protecting key is generated on first use and stored in KV; no other secret besides the provider client id/secret pairs
- [ ] GitHub sign-in reads the verified primary email (`user:email` scope); Google uses its verified email; emails compare lowercase
- [ ] An email not on the list sees "This email isn't allowed" and gets no grant
- [ ] Every MCP call re-checks the grant's email against the current list
- [ ] Before any provider has both secrets, `/mcp` and sign-in refuse with a message pointing to the root page
- [ ] Migrations still apply automatically on the first request
- [ ] Tests at the Worker boundary with Fanout's doubles cover all of the above; `npm run check` passes
