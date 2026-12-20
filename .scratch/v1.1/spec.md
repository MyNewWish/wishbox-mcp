# wishbox v1.1: simpler tools, any-keyword search, update, and memories in the browser

**Status:** ready-for-agent

## Problem Statement

wishbox v1 works, but it asks too much of the AI and of me. Every session the AI reads four tools with many optional fields (title, tags, keep, tag filters, cursors) and a paragraph of instructions, though wishbox is meant to be called only when I say `wishbox`. Search needs every word to match, so it misses notes that use another word for the same thing, and it can't find a Chinese word inside a Chinese sentence. A note can't be corrected, only deleted and saved again. And everything goes through an AI: I can't look at, add, fix or remove a note myself. The connect guide also covers only Claude, so connecting Codex, Gemini CLI, Cursor, VS Code or ChatGPT means hunting through their docs.

## Solution

wishbox becomes five plain commands, all starting with `wishbox`, and nothing happens without that word:

| The user says | Tool | Does |
| --- | --- | --- |
| `wishbox save <text>` | `wishbox_save(text)` | saves a note; it's deleted `RETENTION_DAYS` after it was last saved or updated |
| `wishbox recent [n]` | `wishbox_search(limit?)` with no keywords | the newest notes, 5 unless a number is given |
| `wishbox search <what>` | `wishbox_search(keywords, limit?)` | the AI expands the request into related keywords (synonyms, both languages); notes containing any of them, best match first |
| `wishbox update <id> <text>` | `wishbox_update(id, text)` | replaces a note's text, keeping its id; its retention starts again |
| `wishbox delete <id>` | `wishbox_delete(id)` | deletes a note for good |

A note is just its text; its first line is its heading. The server instructions shrink to one line and each tool's description to one sentence that starts with its trigger.

Signed in on the page, I get the Notes page to see my recent notes, search, add, edit and delete them, under the same rules. The signed-in connect guide gets one section per agent with its exact setup, how sign-in starts, and a line to paste into its instructions file.

## User Stories

### Commands and the AI

1. As a user, I want wishbox used only when my message starts with `wishbox`, so that no session calls it unless I ask.
2. As a user, I want `wishbox save <text>` to save my text as one note and answer its id and savedAt, so that I can refer to it later.
3. As a user, I want every note deleted `RETENTION_DAYS` after it was last saved or updated, so that retention is one rule I set once and a note I keep correcting stays.
4. As a user, I want `wishbox recent` to show my 5 newest notes, so that a new session can pick up where the last left off.
5. As a user, I want `wishbox recent 20` to show as many as I ask, up to 50, so that I can look further back.
6. As a user, I want `wishbox search <what>` to make the AI expand my request into related keywords (synonyms, other spellings, English and Chinese) and find notes containing any of them, so that I find notes without remembering their exact words.
7. As a user, I want notes matching more of the keywords listed first, then newer ones, so that the best match is on top.
8. As a user, I want search to find a Chinese word inside a Chinese sentence, and English words regardless of case, so that it works in both languages.
9. As a user, I want `wishbox recent` and `wishbox search` to return each note's id, savedAt (last saved or updated, UTC) and full text, and nothing else, so that answers stay short and the AI can sort or filter by date itself.
10. As a user, I want `wishbox update <id> <text>` to replace that note's text, keeping its id and restarting its retention, so that I can correct a note and keep it alive.
11. As a user, I want `wishbox delete <id>` to delete that note for good, so that I can remove what's wrong or done.
12. As a user, I want update and delete to take only an id, answering "Nothing in the wishbox has that id." otherwise, so that nothing is changed or deleted by a guess.
13. As a user, I want the AI to read only a one-line instruction and one short sentence per tool, so that wishbox costs little in every session that never uses it.
14. As a user, I want each tool's description to say which `wishbox …` command it is for, so that agents that never pass the server's instructions to the model still follow the trigger.
15. As the owner, I want `WISHBOX_INSTRUCTIONS` to keep replacing the built-in instructions, so that I can still tune them.
16. As a user of a client that shows MCP prompts, I want save, recent, search, update and delete as prompts, so that I can use them as commands.

### Changing from v1

17. As the owner of a wishbox already deployed with v1, I want my notes kept through the upgrade, with their text, ids, saved times and expiry, so that updating loses nothing.
18. As the owner, I want a note's expiry set when it's saved or updated, so that changing `RETENTION_DAYS` later affects only notes saved or updated after that.

### Reaching the Notes page

19. As a signed-in user, I want a link from the connect guide to the Notes page, so that I find it without knowing its address.
20. As a signed-out visitor, I want the Notes page to send me to sign in, so that nobody sees notes without an allowed email.
21. As the owner, I want the Notes page unreachable before sign-in is set up, so that a half-configured wishbox shows nothing.
22. As a user removed from `ALLOWED_EMAILS`, I want to be signed out on my next visit, so that removal takes effect at once in the browser too.
23. As a user, I want the Notes page to show "Signed in as <email>", Sign out and a link back to the guide, so that I know whose notes these are.

### Seeing and searching on the page

24. As a user, I want the Notes page to list my newest notes, 20 at a time, with "Older" for the next 20, so that I can browse everything.
25. As a user, I want each note shown by its first line and when it was last saved or updated, with its full text when I open it, so that the list stays short.
26. As a user, I want that time shown as "3 days ago" with the exact UTC time, and no expiry date, so that the page shows what I care about.
27. As a user, I want a search box that takes keywords separated by spaces or commas and finds notes containing any of them, best match first, so that it behaves like `wishbox search`.
28. As a user, I want an empty search to show the newest notes, and my keywords kept in the page address across Older, Back and reload, so that I don't lose my view.
29. As a user with nothing saved, I want "Nothing saved yet" with the add form, and "No more notes." with a link back past the last page, so that an empty page makes sense.
30. As a user, I want notes saved by any agent to appear on the page, and the other way round, so that there is one store.

### Adding, editing and deleting on the page

31. As a user, I want a form to add a note's text, so that I can save without an AI.
32. As a user, I want a refused add or edit (too long, empty) to come back with the reason and my text still there, so that I don't lose what I typed.
33. As a user, I want Edit on each note to open its text in a form and save it on the same note, restarting its retention, so that I can correct it in the browser.
34. As a user, I want Delete on each note to ask on a confirmation page naming its first line ("This can't be undone"), so that one click never deletes by mistake.
35. As a user, I want Cancel to return me where I was, and each change to bring me back to the list with a short notice, so that I see it worked.
36. As a user, I want editing or deleting another email's note, or a missing one, to answer "Nothing in the wishbox has that id.", so that nobody learns what others saved.

### Safety and privacy

37. As a user, I want never to see another email's notes, on the page or through any tool, so that notes stay private.
38. As a user, I want every add, edit and delete form refused when sent from another site, so that a page elsewhere can't act on my wishbox.
39. As a user, I want note text always shown as text, never as HTML, so that nothing saved can change the page.
40. As a user, I want the Notes pages never cached by the browser, so that Back after signing out shows nothing.
41. As a user, I want the page to work without JavaScript, so that it works under the strict page security rules.

### Connecting each agent

42. As a signed-in user, I want the connect guide split into one section per agent that I can open and close, so that I read only the one I'm setting up.
43. As a Claude Code user, I want the `claude mcp add --transport http wishbox <url>` command and how to sign in (`/mcp` or `claude mcp login wishbox`), so that connecting is one paste.
44. As a claude.ai or Claude Desktop user, I want the custom connector steps and the notes that the Free plan allows one connector and that a Team or Enterprise Owner adds it, so that I know if I can.
45. As a Codex user, I want `codex mcp add wishbox --url <url>` (or the config entry) and `codex mcp login wishbox` or the IDE's Authenticate button, so that Codex connects.
46. As a ChatGPT user, I want the steps to add a custom MCP server with OAuth and the note that it needs a Business, Enterprise or Edu plan on the web, so that I know if I can.
47. As a Gemini CLI user, I want `gemini mcp add --transport http wishbox <url>` and that sign-in starts by itself or with `/mcp auth wishbox`, so that Gemini connects.
48. As a Cursor user, I want the config entry with the URL, so that Cursor connects.
49. As a VS Code user, I want the config entry with type http and the URL, that a browser opens to sign in, and that an organisation may need its MCP policy on, so that Copilot connects.
50. As a user of another client, I want the MCP URL and that it needs Streamable HTTP with OAuth, so that I can try it.
51. As a user, I want every snippet filled with my wishbox's real URL and a copy button, so that I don't edit anything.
52. As a user, I want each agent's section to give one line to paste into its instructions file (CLAUDE.md, AGENTS.md, GEMINI.md, Copilot's instructions file, claude.ai's instructions), so that the trigger works even where the agent ignores wishbox's instructions.
53. As a user, I want the guide to list the five commands, the retention rule ("deleted `RETENTION_DAYS` days after last saved or updated") and the instructions in use, so that everything is in one place.

## Implementation Decisions

- **Version.** v1.1 changes v1's decisions on tools, note shape, search and retention, and reverses v1's "no dashboard" for browsing, adding, editing and deleting notes.
- **A note** is: id, owner email, text (1 byte to 10 KB of UTF-8, not blank), savedAt (last saved or updated), expiresAt. Its heading is its first non-blank line, cut to 100 characters, computed when shown, never stored separately. Title, tags and keep are gone.
- **Retention.** On save and on update, savedAt = now and expiresAt = now + `RETENTION_DAYS` (1–365, default 30, invalid falls back to 30). No per-note retention and no separate renew; an update restarts retention. expiresAt is internal: it hides and deletes notes (daily job and read-time hiding as in v1) but no answer or page shows it.
- **Tools** (four; tool names stay as they are):
  - `wishbox_save(text)` → id, savedAt.
  - `wishbox_search(keywords?, limit?)`: with no keywords, the newest notes, `limit` default 5; with 1–20 keywords, notes containing any keyword, `limit` default 10; maximum 50, larger numbers lowered. Each result is exactly `{ id, savedAt, text }`; savedAt in UTC ISO 8601. There is no date filter: the AI sorts or filters by savedAt itself. The description names the fields in one phrase: "each result: id, savedAt (last saved or updated, UTC), text".
  - `wishbox_update(id, text)` → id, savedAt; same text rules as save; restarts retention.
  - `wishbox_delete(id)` → deleted.
  - Missing, expired and other emails' ids answer "Nothing in the wishbox has that id."
  - `wishbox_list` is removed.
- **Matching.** A keyword matches when the note's text contains it, ignoring case for ASCII letters; no word boundaries, so Chinese and partial words match. Keywords are trimmed, blank ones dropped, matched literally (the pattern characters of the database's "contains" match are escaped). Rank by the number of distinct keywords matched, then newest first. Search reads only the caller's unexpired notes.
- **Search index removed.** The full-text index and the code keeping it in step go. A new migration drops the index table and the title and tags columns, keeping every note's id, text, owner, saved and expiry times. Released migrations are not edited.
- **Instructions.** Built-in, one line: "Call wishbox tools only when the user's message starts with `wishbox` (save, recent, search, update, delete); never otherwise. Update and delete take an id." `WISHBOX_INSTRUCTIONS` still replaces it.
- **Tool descriptions** are one sentence each, beginning with the command they serve ("Only for `wishbox save …`: …"). The search tool's description also tells the AI to expand `wishbox search` requests into related keywords: synonyms, other spellings, English and Chinese. Field details sit in each input field's own description. No tool text uses the word "memory".
- **Prompts.** Five MCP prompts: save, recent, search, update, delete.
- **Notes page** (at `/memories`). Server-rendered HTML with forms, no JavaScript required, under the page's existing Content-Security-Policy (only the hash-allowed copy script). One list route showing recent notes or a search from query parameters (keywords, cursor), 20 per page with "Older", each note in a native disclosure element showing its full text, plus the add form. Add is a POST; edit is a GET of a pre-filled form and a POST; delete is a GET of a confirmation page and a POST. Each POST redirects back to the list keeping the keywords, with a short notice; a refused add or edit answers the form again with the reason and the entered text.
- **Who is signed in.** Every Notes page route reads the email from the page session cookie, re-checked against `ALLOWED_EMAILS`. Signed out, GETs redirect to the root page and POSTs are refused. Before setup, they answer like the other sign-in paths. Every POST is behind the same-origin check. Every Notes page response is no-store.
- **One store.** The page calls the same store functions as the tools, so limits, expiry, privacy, matching and messages are identical.
- **Times** on the page: savedAt only, as a relative phrase next to the exact UTC time. No expiry is shown; the guide states the retention rule once.
- **Guide.** The signed-in guide gains one disclosure section per agent (Claude Code; claude.ai and Claude Desktop; Codex; ChatGPT; Gemini CLI; Cursor; VS Code with GitHub Copilot; other MCP clients), each with its snippet using the real URL and a copy button, how sign-in starts, any plan or policy limit, and the paste-in line: "When my message starts with `wishbox`, use the wishbox MCP tools. Otherwise don't use them." naming that agent's instructions file. It lists the five commands. Snippets follow the vendors' docs as checked on 2026-12-20 (agent-connect.md beside this spec).
- **Navigation.** The guide links to the Notes page; the Notes page links back; both show the signed-in email and Sign out.

## Testing Decisions

- **One seam: the Worker**, as in v1: MCP calls through the existing MCP test client, and the page as a signed-in browser through the existing page sign-in helper, asserting only on answers, status, redirects and HTML.
- **What the tests cover:**
  - Save: text limits; answer is id and savedAt; the note is gone `RETENTION_DAYS` after saving (and not before); a later `RETENTION_DAYS` change not touching existing notes; removed fields (title, tags, keep) refused as unknown.
  - Recent: 5 by default, a given limit, the 50 cap, newest by savedAt first; each result is exactly id, savedAt and text.
  - Search: any keyword matches; ranking by keywords matched then newest; Chinese inside a sentence; case-insensitive English; `%`, `_` and quotes matched literally; blank keywords dropped; expired and other emails' notes never appear.
  - Update: replaces text, keeps id, moves savedAt to now and restarts retention (a note updated before it expires outlives its original expiry); refused for another email's id, a missing id and an expired one; search finds the new text and not the old.
  - Delete: as v1.
  - Migration: a database with v1 notes (title, tags, index rows) upgrades keeping ids, text and expiry, and search works on them.
  - Instructions and tool descriptions: the one-line text, each description naming its command, no "memory", `WISHBOX_INSTRUCTIONS` still replacing the text; five prompts.
  - Page: signed out, before setup, removed email; recent list with Older; open full text; empty state; search box with keywords kept across Older; add, edit and delete with confirmation, notices, refusals keeping the text; other emails' notes; cross-site posts refused; escaping; no-store; a note saved through MCP shown on the page and the other way round.
  - Guide: each agent section with the real URL, its sign-in note and its paste-in line; the five commands listed.
- **Prior art:** v1's MCP tool tests, root page and page sign-in tests, migration tests.
- `npm run check` passes before every commit.

## Out of Scope

- Search by meaning (Workers AI embeddings, Vectorize): the AI's keyword expansion covers it.
- Titles, tags, per-note retention, a separate renew, a date filter in search, and showing expiry to users.
- Updating or deleting by words instead of an id.
- Bulk actions, export, import.
- A JavaScript app or a JSON API for the browser.
- Showing times in the viewer's own time zone.
- Windsurf (now Devin Desktop) and Antigravity CLI in the guide, until their docs show how to add a remote server.

## Further Notes

- A survey of open-source MCP memory servers (`.scratch/research/mcp-memory-survey.md`) informed this: most offer update and automatic recall; wishbox keeps recall explicit by design, and adds update.
- Matching reads all of one email's notes per search. D1's free plan allows 5 million rows read a day, so about 2,500 searches a day at 2,000 notes; enough for one person.
- The per-agent steps were checked against each vendor's docs on 2026-12-20; two to re-check when building: how Cursor starts sign-in, and ChatGPT's plan limits.
