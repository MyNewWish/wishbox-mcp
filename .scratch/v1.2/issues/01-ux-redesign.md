# 01: UX redesign: Sign in, Notes home, Connect, mobile first

**What to build:** the signed-in web app as designed in the canvas "wishbox UX redesign" (https://claude.ai/artifact/H9QHiy6oqQAnaLAf2ZvAXT): desktop screens Sign in, Notes, Connect, and the same three on a phone. The setup page keeps its content and gets the new look.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] One plain stylesheet, mobile first, inlined in every page (no Tailwind, no build step, no external fonts: system font stack); touch targets at least 44 px; the existing Content-Security-Policy is unchanged
- [ ] Flow: setup (until ALLOWED_EMAILS and a provider are set) → sign in → Notes is the home after sign-in → Connect
- [ ] Every signed-in page has the same top bar: wishbox, Notes and Connect on the left, the email and Sign out on the right; on a phone: wishbox and Sign out on top, Notes and Connect as two full-width tabs below
- [ ] Sign in: one card, a button per provider that is set up, the "Not on the list?" line
- [ ] Notes: title with the count and the retention line; "+ New note" opens the add form in place; a search form (GET, keywords split on spaces, commas, "，", "、"); date chips Any time / Today / Past 7 days / Past 30 days as links (`saved=` in the address, filtering by savedAt, kept with the keywords across Older); note rows with the first line as heading, the rest of the text, "Saved … ago" with the exact UTC time, and the id; Edit opens the editor in place (`?edit=<id>`), Delete shows the red confirm row in place (`?delete=<id>`); notices after a change; "Older notes"; on a phone the actions sit under the text and chips scroll sideways
- [ ] Connect: the MCP URL with Copy; one section per AI app (Claude Code, claude.ai & Claude Desktop, Codex, ChatGPT, Gemini CLI, Cursor, VS Code, Other) chosen from a list on the left (a sideways-scrolling row on a phone) by link, without JavaScript; each with add, sign in and the optional instructions line; plan limits in a notice; the five commands; the instructions in use in a disclosure
- [ ] The MCP tools are unchanged; the date filter is for the page only
- [ ] No JavaScript besides the existing hash-allowed copy script
- [ ] Tests through the Worker boundary for the new routes and states (landing on Notes after sign-in, saved= filter, ?edit and ?delete in place, Connect app selection, top bar on every signed-in page); `npm run check` passes
