# wishbox v1.1: memories in the browser, and a connect guide for every agent

**Status:** ready-for-agent

## Problem Statement

wishbox v1 only works through an AI agent. To see what's saved, fix a mistake, or add a note by hand, I have to ask an AI to call a tool and read its answer back. The connect guide covers Claude and "other MCP clients" in one line, so connecting Codex, Gemini CLI, Cursor, VS Code or ChatGPT means hunting through each one's docs. And even once connected, some agents may never see wishbox's instructions, so the `wishbox` trigger word may not work there.

## Solution

Once signed in on the page, I get a **Memories** page where I add, search, filter by tag, read and delete my own memories in the browser, under exactly the same rules as the MCP tools: what I add there the AI sees, and the other way round. The signed-in connect guide gets one section per agent (Claude Code, claude.ai and Claude Desktop, Codex, ChatGPT, Gemini CLI, Cursor, VS Code with Copilot, other MCP clients), each with the exact command or config holding my wishbox's URL, how its sign-in starts, its plan limits, and one line to paste into that agent's instructions file so the trigger word works.

This changes v1's decision that the page is only a guide.

## User Stories

### Reaching the Memories page

1. As a signed-in user, I want a link from the connect guide to a Memories page, so that I find it without knowing its address.
2. As a signed-out visitor, I want the Memories page to send me to sign in, so that nobody sees memories without an allowed email.
3. As the owner, I want the Memories page to be unreachable before sign-in is set up, so that a half-configured wishbox shows nothing.
4. As a user removed from `ALLOWED_EMAILS`, I want to be signed out on my next visit, so that removal takes effect at once in the browser too.
5. As a user, I want the Memories page to show "Signed in as <email>" with Sign out and a link back to the guide, so that I know whose memories I'm looking at.

### Adding

6. As a user, I want a form to add a memory with its text, so that I can save a note without an AI.
7. As a user, I want an optional title, defaulting to the first line as with MCP, so that the list stays readable.
8. As a user, I want optional comma-separated tags, so that I can find it by topic later.
9. As a user, I want to choose how long it's kept (Default, 1 week, 1 month, 3 months, 6 months, 1 year), so that I don't have to type `keep` codes.
10. As a user, I want the Default choice to name the current `RETENTION_DAYS`, so that I know what it means.
11. As a user, I want a refused add (too long, too many tags) to come back with the reason and my text still in the form, so that I don't lose what I typed.
12. As a user, I want a successful add to return me to the list with the new memory at the top and a short confirmation, so that I see it worked.
13. As a user, I want a memory I add on the page to be found by `wishbox search` from any agent, so that the page and the AI share one store.

### Listing, searching and reading

14. As a user, I want the Memories page to list my 20 newest unexpired memories, so that I see what's there at a glance.
15. As a user, I want each memory to show its title, tags, when it was saved and when it expires, so that I can pick one quickly.
16. As a user, I want "Older" to show the next 20, so that I can page back through everything.
17. As a user, I want to open a memory to read its full text on the same page, so that I don't lose my place.
18. As a user, I want a search box that finds memories containing every word, by word start, newest first, so that it behaves like `wishbox search`.
19. As a user, I want an empty search to show the newest memories, so that clearing the box resets the list.
20. As a user, I want to click a tag to see only that tag, and to clear it, so that I can browse by topic.
21. As a user, I want search words and the tag kept in the page address, so that Back, Older and reload keep my view.
22. As a user, I want times shown as "3 days ago" with the exact UTC time, and "expires in 27 days" with the date, so that they read naturally without my time zone.
23. As a user, I want text, titles and tags shown exactly as written, never interpreted as HTML, so that nothing I or an AI saved can change the page.
24. As a user, I want a memory saved by an AI to appear on the page, so that I can review what my agents saved.
25. As a user, I want never to see another email's memories on the page, by list, search, tag or id, so that memories stay private.
26. As a user, I want expired memories never shown, so that the page matches what the AI sees.
27. As a user with nothing saved, I want a short "Nothing saved yet" with the add form, so that the empty page makes sense.

### Deleting

28. As a user, I want a Delete button on each memory, so that I can remove what's wrong or done.
29. As a user, I want Delete to show a confirmation page naming the memory ("Delete '<title>'? This can't be undone."), so that one click never deletes by mistake.
30. As a user, I want Cancel on that page to take me back where I was, so that I don't lose my search.
31. As a user, I want a confirmed delete to return me to the list with a short confirmation, so that I see it worked.
32. As a user, I want deleting another email's memory or a missing one to answer "Nothing in the wishbox has that id.", so that nobody learns what others saved.
33. As a user, I want a memory deleted on the page to disappear for every agent at once, so that the store stays one.

### Safety

34. As a user, I want every add and delete form refused when sent from another site, so that a page elsewhere can't act on my wishbox.
35. As a user, I want the Memories page never cached by the browser, so that Back after signing out shows nothing.
36. As a user, I want the page to work without JavaScript, so that it works under the strict page security rules.

### Connecting each agent

37. As a signed-in user, I want the connect guide split into one section per agent that I can open and close, so that I read only the one I'm setting up.
38. As a Claude Code user, I want the `claude mcp add --transport http wishbox <url>` command and how to sign in (`/mcp` or `claude mcp login wishbox`), so that connecting is one paste.
39. As a claude.ai or Claude Desktop user, I want the custom connector steps and the note that the Free plan allows one connector and that a Team or Enterprise Owner adds it, so that I know if I can.
40. As a Codex user, I want `codex mcp add wishbox --url <url>` (or the config file entry) and `codex mcp login wishbox` or the IDE's Authenticate button, so that Codex connects.
41. As a ChatGPT user, I want the steps to add a custom MCP server with OAuth and the note that it needs a Business, Enterprise or Edu plan on the web, so that I know if I can.
42. As a Gemini CLI user, I want `gemini mcp add --transport http wishbox <url>` and that sign-in starts by itself or with `/mcp auth wishbox`, so that Gemini connects.
43. As a Cursor user, I want the config file entry with the URL, so that Cursor connects.
44. As a VS Code user, I want the config file entry with type http and the URL, that a browser opens to sign in, and that an organisation may need its MCP policy on, so that Copilot connects.
45. As a user of any other client, I want the MCP URL and that it needs Streamable HTTP with OAuth, so that I can try it.
46. As a user, I want every command and config snippet filled with my wishbox's real URL and a copy button, so that I don't edit anything.
47. As a user, I want each agent's section to give one line to paste into that agent's instructions file (CLAUDE.md, AGENTS.md, GEMINI.md, Copilot's instructions file, claude.ai's instructions), so that the `wishbox` trigger works even where the agent doesn't read wishbox's instructions.
48. As a user, I want the trigger words, retention rule and instructions in use to stay on the guide, so that nothing from v1 is lost.

## Implementation Decisions

- **Version.** This is v1.1 of wishbox. It reverses v1's out-of-scope item "a dashboard to browse, edit or configure memories" for browse, add and delete only; editing stays out.
- **Pages, not an API.** The Memories page is server-rendered HTML with plain forms, working without JavaScript under the existing page Content-Security-Policy (the only script stays the hash-allowed copy-button script). No new JSON API.
- **Routes.** The guide stays at the root. The Memories page is one route showing the list, search and tag filter from query parameters (words, tag, cursor) plus the add form. Add is a POST; delete is a GET of a confirmation page and a POST to confirm. Each POST answers with a redirect back to the list (keeping words and tag), carrying a short notice. A refused add answers the page again with the reason and the entered values.
- **Who is signed in.** Every Memories route reads the email from the existing page session cookie, re-checked against `ALLOWED_EMAILS`. Signed out, the GET routes redirect to the root page (which shows sign-in) and POSTs are refused. Before any sign-in provider has both secrets, they answer like the other sign-in paths: not set up yet.
- **Forms.** Every POST is behind the existing same-origin check. The session cookie stays SameSite=Lax and HttpOnly. All responses from these routes carry no-store caching.
- **One store.** The page calls the same memory store functions as the MCP tools: same limits, title default, tag rules, keep and `RETENTION_DAYS`, expiry hiding, per-email privacy, full-text search with quoted word-start matching and newest-first order, and the same "Nothing in the wishbox has that id." for missing or foreign ids. Store errors become messages on the page, worded as in MCP.
- **Keep choices** map to the existing keep values: Default (no keep), 7d, 30d, 90d, 180d, 365d.
- **Paging** uses the store's cursor, 20 per page, with an "Older" link carrying the cursor.
- **Reading a memory** uses a native disclosure element in the list, showing the full text; no separate page.
- **Times** are rendered on the server: a relative phrase ("3 days ago", "expires in 27 days") next to the exact time in UTC.
- **Escaping.** Every value from a memory, the search words, the tag and the notice is HTML-escaped.
- **Guide.** The signed-in guide gains one disclosure section per agent: Claude Code; claude.ai and Claude Desktop; Codex (CLI, IDE extension, app); ChatGPT; Gemini CLI; Cursor; VS Code with GitHub Copilot; other MCP clients. Each shows the command or config snippet with the real MCP URL and a copy button, how sign-in starts, any plan or policy limit, and the paste-in line naming that agent's instructions file. The paste-in line reads: "When my message starts with `wishbox`, use the wishbox MCP tools (wishbox_save, wishbox_list, wishbox_search, wishbox_delete). Otherwise don't use them." The snippets come from the vendors' docs as checked on 2026-12-20 (see Further Notes).
- **Navigation.** The guide links to Memories; Memories links back to the guide; both show the signed-in email and Sign out.

## Testing Decisions

- **One seam: the Worker**, as in v1. Tests sign in to the page with the existing page sign-in helper (fake GitHub through the fake network), then request the Memories routes and post their forms as a browser would, asserting only on status, redirects and the returned HTML.
- **Shared store:** a memory added on the page is found and listed by the MCP tools through the existing MCP test client, and one saved through MCP appears on the page; a delete on either side hides it from the other.
- **What the tests cover:**
  - Signed out: Memories redirects to sign-in; add and delete posts are refused; before setup, not set up yet.
  - Removed email: the next visit is signed out.
  - Add: saved with title default, tags, each keep choice; refusals keep the entered values and show the reason; the notice after success.
  - List: newest first, 20 per page, Older with the cursor, empty state, expired hidden.
  - Search and tag: all words by word start, search syntax as plain words, empty search shows newest, tag filter and clearing it, kept across Older.
  - Delete: confirmation page names the memory; Cancel returns; confirm deletes and notifies; another email's id and a missing id answer the same.
  - Privacy: two emails never see each other's memories on the page, by list, search, tag or id.
  - Safety: cross-site posts refused; values escaped (a title with markup shows as text); no-store on every Memories response; no script besides the copy script.
  - Guide: each agent section present with the real URL in its snippet, its sign-in note and its paste-in line naming the right file; the trigger words, retention and instructions still shown.
- **Prior art:** v1's root page and page sign-in tests, the memory store tests through MCP, and the security header tests.
- `npm run check` passes before every commit.

## Out of Scope

- Editing a memory, on the page or through MCP.
- A JavaScript app or a JSON API for the browser.
- Bulk delete, export or import.
- Showing times in the viewer's own time zone.
- Windsurf (now Devin Desktop) and Antigravity CLI in the guide, until their docs show how to add a remote server.
- Changing how MCP clients sign in.

## Further Notes

- The per-agent steps were checked against each vendor's docs on 2026-12-20; the notes with doc links are in agent-connect.md next to this spec. Two facts to re-check when building: Cursor's docs were redirecting oddly, and how Cursor starts sign-in isn't documented; ChatGPT's custom MCP servers are documented only for Business, Enterprise and Edu.
- Whether claude.ai, Cursor and VS Code pass wishbox's instructions to the model isn't documented; the paste-in line covers them either way.
