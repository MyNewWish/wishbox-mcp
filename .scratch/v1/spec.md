# wishbox v1: shared memory for AI sessions, deployed to Cloudflare with one button

**Status:** done

## Problem Statement

I work with several AI agent sessions at once and one after another: Claude Code in different repos and containers, Claude Desktop, claude.ai. What one session learns (a decision, a command that worked, where something lives) is lost to the next, because each client's own memory stays inside that client and machine. I want one place every session can write to and read from, that only I (and the other people I name) can reach, that I can deploy myself in minutes without running a server, and that forgets old things on its own so it never grows into a pile nobody cleans.

## Solution

**wishbox** is an MCP server that runs as a Cloudflare Worker on the free plan, deployed from the **Deploy to Cloudflare** button in the `MyNewWish/wishbox-mcp` README.

- Any MCP client signs in to it with GitHub (Google optional). Only emails on the `ALLOWED_EMAILS` list get in, checked again on every call.
- Each email has its own private memories. The same email sees the same memories from every client; another email never sees them.
- You speak to it with a trigger word that is not "memory", so it doesn't collide with the client's own memory: `wishbox save …`, `wishbox list`, `wishbox search …`, `wishbox delete …`.
- Every memory expires: after `RETENTION_DAYS` (30 by default), or after the `keep` time given when saving (up to one year). A daily job deletes expired memories; an expired memory is never shown, even before then.
- The only page is a guide: until GitHub sign-in is set up it is a setup checklist with your real callback URL; afterwards it asks you to sign in, and shows an allowed email how to connect each client and the trigger words.
- The instructions the AI reads can be replaced through the `WISHBOX_INSTRUCTIONS` variable.

## User Stories

### Deploying

1. As the owner, I want a Deploy to Cloudflare button in the README, so that I can run my own wishbox without installing anything.
2. As the owner, I want the deploy to use only Cloudflare's free plan (a Worker, D1, KV and a Cron Trigger), so that it costs nothing.
3. As the owner, I want the deploy form to ask for `ALLOWED_EMAILS`, `RETENTION_DAYS` and `WISHBOX_INSTRUCTIONS`, each with a one-line description, so that I configure it while deploying.
4. As the owner, I want the deploy form not to ask for GitHub secrets, so that I'm not asked for something that can't exist before the Worker's URL does.
5. As the owner, I want the D1 database, the KV namespace and the daily job created by the deploy, so that I create nothing by hand.
6. As the owner, I want the database tables created and updated automatically on the first request after a deploy, so that I never run migrations.
7. As the owner, I want my copy of the repo to redeploy on every push, so that clicking Sync fork on GitHub is how I update.

### Setting up sign-in

8. As the owner, I want the Worker's page to show a checklist until GitHub sign-in is set up, so that I know exactly what's left.
9. As the owner, I want the checklist to show my real callback URL with a copy button, so that I don't have to work it out.
10. As the owner, I want the checklist to link to GitHub's New OAuth App page and say what goes in each box, so that making the app takes a few minutes.
11. As the owner, I want the checklist to say where in the Cloudflare dashboard to add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, so that I put them in the right place.
12. As the owner, I want the checklist to show each secret as set or missing, never its value, so that the public page leaks nothing.
13. As the owner, I want no other secret to manage (the key protecting the sign-in cookie is made on first start and kept in KV), so that setup has only two values to paste.
14. As the owner, I want `/mcp` to refuse everyone until sign-in is set up, so that a half-configured wishbox is never open.
15. As the owner, I want to add Google sign-in later with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, with its own callback URL on the checklist, so that people without GitHub can use it.

### Connecting

16. As a user, I want the page to show the MCP URL and the exact `claude mcp add --transport http wishbox <url>/mcp` command, so that connecting Claude Code is one paste.
17. As a user, I want the page to explain adding it to Claude Desktop and claude.ai as a custom connector, and to any MCP client, so that every client I use can connect.
17a. As the owner, I want the connect guide shown only to an allowed email signed in on the page, so that strangers who find the URL learn nothing about my wishbox.
18. As a user, I want the first use from a client to open GitHub sign-in in my browser, so that I prove my email once per client.
19. As a user, I want wishbox to use my verified primary GitHub email, so that nobody gets in with an unverified address.
20. As a user not on the list, I want a plain "This email isn't allowed" page, so that I know why I can't connect.
21. As a user, I want to approve each client once, so that a client can't connect without my consent.
22. As a user signed in with GitHub in one client and Google in another with the same email, I want the same memories, so that my email, not the provider, is who I am.
23. As the owner, I want an email removed from `ALLOWED_EMAILS` refused on its very next call, even with a valid login, so that removing someone takes effect at once.
24. As the owner, I want a removed email's memories kept until they expire, so that adding it back before then restores them.

### Saving

25. As a user, I want to say `wishbox save <text>`, so that the AI saves it without me naming a tool.
26. As a user, I want to give tags when saving, so that I can list by topic later.
27. As a user, I want to give a title, or have the first line used, so that lists are readable.
28. As a user, I want to say `wishbox save keep 7d: <text>` (d, w, m or y), so that short-lived notes go sooner and important ones stay longer.
29. As a user, I want a keep longer than one year refused with the maximum named, so that nothing lives forever.
30. As a user, I want memories without a keep to last `RETENTION_DAYS`, so that the owner sets the default for everyone.
31. As a user, I want the save answer to give the new id and the expiry time, so that I can delete it later and know when it goes.
32. As a user, I want text over 10 KB refused with the limit named, so that wishbox holds notes, not files.

### Listing and searching

33. As a user, I want `wishbox list` to show my 20 newest memories, so that I see what's there at a glance.
34. As a user, I want each listed memory to show its id, title, tags, saved time and expiry time, so that I can pick one without reading every text.
35. As a user, I want to ask for a number, such as `wishbox list 50` (at most 100), so that I see as many as I need.
36. As a user, I want to list by tag, so that I see one topic.
37. As a user, I want to ask for more, so that I can page past the first results.
38. As a user, I want `wishbox search <words>` to find memories containing all the words, in the title, text or tags, so that results are precise.
39. As a user, I want a word to match the start of longer words ("deploy" finds "deployed"), so that I don't need the exact form.
40. As a user, I want search results newest first, with their full text, saved time and expiry time, so that the latest knowledge comes first.
41. As a user, I want search to return 10 by default and up to 50 when I ask, so that answers stay short unless I want more.
42. As a user, I want a number above the maximum lowered to it, not refused, so that "list 500" still works.
43. As a user, I want to read one memory in full by its id, so that a listed title can be opened.
44. As a user, I want times in UTC ISO 8601, so that the AI can show them in my time zone.
45. As a user, I want an expired memory never shown, even before the daily job runs, so that expiry is exact.
46. As a user, I want never to see another email's memories, by list, search or id, so that my notes are private.

### Deleting

47. As a user, I want `wishbox delete <id>` to delete that memory, so that I can remove what's wrong or done.
48. As a user, I want `wishbox delete <words>` to make the AI search, show me the match and ask before deleting it by id, so that a vague request never deletes the wrong thing.
49. As a user, I want deleting another email's id to answer the same as an id that doesn't exist, so that nobody learns what others saved.
50. As a user, I want deletion to be permanent, so that deleted means gone.

### Forgetting

51. As the owner, I want a daily job at 03:00 UTC to delete every expired memory, so that storage stays small without me.
52. As the owner, I want the job to log how many it deleted, so that I can see it working in the Worker's logs.

### The AI's instructions

53. As a user, I want the AI to use wishbox only when my message starts with `wishbox`, so that "remember this" still goes to the client's own memory.
54. As a user, I want the tools and instructions to call it "the wishbox", never "memory", so that the AI doesn't confuse it with its own memory.
55. As the owner, I want to replace the instructions with `WISHBOX_INSTRUCTIONS`, so that I can tune how the AI uses it without editing code.
56. As the owner, I want the tool descriptions to stay built in when I replace the instructions, so that the tools keep working whatever I write.
57. As the owner, I want the page to show the instructions in use, so that I can check what the AI reads.
58. As a user, I want to know that a client sees changed instructions only after reconnecting, so that I'm not surprised.
59. As a user of a client that shows MCP prompts, I want save, list, search and delete as prompts, so that I can use them as slash commands.

## Implementation Decisions

- **Starting point.** A new repo, `MyNewWish/wishbox-mcp`, made as a stripped copy of Fanout without its git history: keep the Worker, Hono, D1 with its numbered migrations applied automatically, the MCP server with `workers-oauth-provider`, the GitHub and Google sign-in, the test doubles and the coding standards. Delete Connectors, Posts, media and R2, Durable Objects, budgets, notifications and email, the Activity log, the setup page and settings stored in the database, and the React dashboard.
- **Names.** Repo `wishbox-mcp`; Worker, MCP server name and trigger word `wishbox`. Tools: `wishbox_save`, `wishbox_list`, `wishbox_search`, `wishbox_delete`. MCP prompts with the same four names. No tool, instruction or page text uses the word "memory" toward the AI; users' docs may.
- **Configuration.** Plain variables in the Wrangler config, offered by the Deploy button with descriptions: `ALLOWED_EMAILS` (comma-separated, compared lowercase), `RETENTION_DAYS` (default 30, 1–365), `WISHBOX_INSTRUCTIONS` (empty means the built-in text). Secrets added in the dashboard after deploying, not listed for the deploy form: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, optionally `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. The cookie-protecting key is generated on first use and stored in KV.
- **Bindings.** One D1 database (memories), one KV namespace (the OAuth library's store and the generated key), one Cron Trigger at 03:00 UTC. All created by the Deploy button.
- **Sign-in.** The OAuth library handles the MCP client side. Upstream is GitHub with the `user:email` scope, reading the verified primary email; or Google's verified email when configured. The sign-in screen offers whichever providers have both secrets. After the provider answers, the email must be on `ALLOWED_EMAILS`, or a "This email isn't allowed" page is shown and no grant is made. A consent step approves each client once. The grant carries the lowercase email.
- **Every MCP call** checks the grant's email against the current `ALLOWED_EMAILS` and refuses it if absent. Until GitHub (or Google) has both secrets, `/mcp` and the sign-in routes refuse with a message pointing to the page.
- **A memory** is: id (`m_` plus 8 random lowercase letters and digits), owner email (lowercase), title (at most 100 characters; the first line of the text, cut, when not given), text (at most 10 KB of UTF-8), tags (at most 10, each at most 30 characters, lowercase, no commas), saved time, expiry time. No update: save anew and delete the old one.
- **Ownership.** Every read, search and delete is limited to the caller's email. An id belonging to another email is answered exactly like a missing id.
- **Retention.** `keep` on save accepts `<n>d`, `<n>w`, `<n>m` (30 days) or `<n>y` (365 days), at least 1 day and at most 365 days; beyond that it is refused naming the maximum. Without it, `RETENTION_DAYS`. The expiry time is stored on the memory; every read hides memories whose expiry has passed.
- **Search.** SQLite full-text search (FTS5) in D1 over title, text and tags. Every word the user gives must match, each as a word-start match; the user's words are quoted so no search syntax leaks through. Results are ordered by saved time, newest first. The full-text index is written in the same batch as each save and delete, in code, not by database triggers.
- **Tool contracts.**
  - `wishbox_save(text, title?, tags?, keep?)` → id, title, saved time, expiry time.
  - `wishbox_list(limit?, tag?, cursor?, id?)` → memories without their text (id, title, tags, saved, expires), newest first, plus a cursor when there are more; with `id`, that one memory in full. `limit` defaults to 20, at most 100.
  - `wishbox_search(words, limit?)` → matching memories with full text, newest first. `limit` defaults to 10, at most 50.
  - `wishbox_delete(id)` → deleted, or "No memory with that id."
  - Numbers above a maximum are lowered to it. Times are UTC ISO 8601.
- **Instructions.** The built-in server instructions say: use these tools only when the user's message starts with `wishbox`, followed by save, list, search or delete; don't use them for "remember" or the client's own memory; for `wishbox delete <words>`, search, show the match and ask before deleting by id. `WISHBOX_INSTRUCTIONS`, when set, replaces the server instructions entirely; tool descriptions stay built in.
- **The daily job** deletes every memory, and its index rows, whose expiry has passed, in batches, and logs the count.
- **The page** at the Worker's root, no script needed, three states:
  - *Setup:* while GitHub's secrets (or Google's) aren't both set: the callback URL(s) built from the request's origin, the link to GitHub's New OAuth App page with the values to enter, where to add the secrets in the Cloudflare dashboard, and set/missing for each secret and for `ALLOWED_EMAILS`.
  - *Sign-in:* once set up, a browser without a valid page session sees only "Sign in with GitHub" / "Sign in with Google" for the providers set up, and none of the guide. Page sign-in comes back to the same `/auth/<provider>/callback`, told apart from MCP sign-in by its own state (random, PKCE, kept in KV for 10 minutes, used once, bound to the browser by an HttpOnly cookie). The email must be verified and on `ALLOWED_EMAILS`; then a 7-day session cookie (HMAC-signed with the KV key, HttpOnly, Secure, SameSite=Lax) carries the lowercase email and expiry. Every view re-checks the email against `ALLOWED_EMAILS`; a tampered, expired or wrongly signed cookie counts as signed out. Sign out is a same-origin POST that clears the cookie.
  - *Connect,* for a signed-in allowed email, with "Signed in as <email>" and Sign out: the MCP URL, the Claude Code command, Claude Desktop and claude.ai custom connector steps, generic client notes, the trigger-word cheat sheet, the retention rule with the current `RETENTION_DAYS`, the instructions in use, and the note that clients see changed instructions after reconnecting.
- **Updating.** The fork redeploys on push; Sync fork is the update. New migrations apply on the first request.

## Testing Decisions

- **One seam: the Worker.** Tests call the Worker's fetch and scheduled handlers from outside, as a client and as Cloudflare's cron would, and assert only on what comes back: page HTML, MCP answers and what later calls return. No test reaches into modules, tables or the index directly.
- **Doubles copied from Fanout:** D1 backed by Node's built-in SQLite, an in-memory KV, a fake network with a fake GitHub (and Google) that returns the email a test chooses, the sign-in helper that completes the MCP OAuth flow, and a fake clock for expiry.
- **What the tests cover:**
  - The page shows the setup checklist with the request's callback URL until both GitHub secrets exist, never their values, then only sign-in until an allowed email signs in on the page, then the connect guide with the instructions in use.
  - `/mcp` refuses everyone before sign-in is set up.
  - An email not on the list gets no grant; a removed email is refused on its next call; adding it back restores its unexpired memories.
  - The same email through GitHub and Google sees the same memories; emails compare case-insensitively.
  - Save returns id and expiry; text, title, tag and keep limits are refused with their limit named; keep beyond a year is refused.
  - List pages newest first with cursors, filters by tag, opens one id in full, lowers too-large limits.
  - Search needs all words, matches word starts, orders newest first, returns full text and times, and treats search syntax in the words as plain text.
  - Isolation: two emails saving the same words never see, find, open or delete each other's memories; another email's id answers like a missing one.
  - Expiry: a memory past its expiry is hidden before the daily job; the job deletes it and its index rows and logs the count; the default comes from `RETENTION_DAYS`.
  - `WISHBOX_INSTRUCTIONS` replaces the server instructions a client receives; tool descriptions stay.
  - The four prompts are listed.
- **Prior art:** Fanout's Worker-boundary tests and its MCP and sign-in tests, which use the same doubles and helpers.
- `npm run check` (license headers, typecheck, tests, a dry-run deploy bundle) passes before every commit.

## Out of Scope

- Search by meaning (Workers AI embeddings, Vectorize).
- Editing a memory; an undo or trash for deletes.
- Sharing memories between emails; an admin who sees or deletes others' memories.
- A dashboard to browse, edit or configure memories; settings stored in the database; a setup page that saves anything.
- Memories that never expire; a per-user default retention.
- Files, images or anything but text.
- Cloudflare Access, API keys, or any sign-in without an email check.
- Import or export.
- Paid Cloudflare features.

## Further Notes

- The Deploy button offers Wrangler `vars` and any secrets named in `.dev.vars.example` or `.env.example`; leaving GitHub's secrets out of those files is what keeps them off the deploy form. Descriptions come from `cloudflare.bindings` in `package.json`. ([Deploy to Cloudflare buttons](https://developers.cloudflare.com/workers/platform/deploy-buttons/))
- The word `wishbox` was chosen over "memory" names because clients act on "remember" with their own memory. Whether it steers the AI reliably is checked by hand in Claude Code and claude.ai after the first version runs; the instructions can be tuned through `WISHBOX_INSTRUCTIONS` without a release.
- Claude Code shows the tools as `mcp__wishbox__wishbox_save` and so on; the repeated name is kept because other clients don't prefix tool names.
