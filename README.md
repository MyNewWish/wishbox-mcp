# wishbox

Say `wishbox` in one AI chat, pick it up in another. No copy and paste.

## How I use it

### Save now, think later

I find a good article but don't want to stop what I'm doing. In Claude Code:

> **Me:** wishbox, remember this article and its links: …
>
> **Claude:** Saved as `m_3kq9xa2b`.

Later, in a new session:

> **Me:** wishbox, retrieve my last message.
>
> **Claude:** Your newest note, saved 2 hours ago: the article and its three links.
>
> **Me:** Break it down into a kids' story, then plan a YouTube video from it.

### Look someone up

A LinkedIn connection request comes in. In Claude Desktop:

> **Me:** wishbox, remember this profile: …
>
> **Claude:** Saved as `m_7hd2pw0c`.

Then in another AI app Muse:

> **Me:** wishbox, what's the last message?
>
> **Claude:** Your newest note: the LinkedIn profile you saved.
>
> **Me:** Pull more information about this person: their experience and their company. Use verified data only.

wishbox only carries the note from one chat to the next; the story, the video plan and the research come from the AI app you're talking to.

## What it is

wishbox is an MCP server on your own Cloudflare account. It costs nothing on the free plan, and the Deploy button never deploys anything else. Each client signs in with GitHub (or Google), and only the emails you list get in. It works with Claude Code, claude.ai, Claude Desktop and any other MCP client.

wishbox does one simple job: it shares notes across your AI sessions while costing as few tokens as possible. It isn't a memory system and doesn't search by meaning. Your AI uses it only when your message starts with `wishbox` (see [Trigger words](#trigger-words)). The AI reads one line of instructions and four short tools, and searching finds notes that contain the keywords your AI picks for you. Every note expires, 30 days after it was last saved by default.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MyNewWish/wishbox-mcp)

## Video

[![Watch on YouTube: I Compared 11 AI Memory MCP Servers, Then Built a Simple One (wishbox-mcp)](https://img.youtube.com/vi/WrF9-QFwxMo/hqdefault.jpg)](https://www.youtube.com/watch?v=WrF9-QFwxMo)

[▶ Watch the video on YouTube](https://www.youtube.com/watch?v=WrF9-QFwxMo) (about 3 minutes). It compares 11 MCP memory servers (claude-mem, Mem0, Cognee, Graphiti, Supermemory, Engram, basic-memory, mcp-memory-service and more), then shows why wishbox stays simple: four tools, one trigger word, no semantic search, and notes that expire. The full survey, with sources for every number, is in [.scratch/research/mcp-memory-survey.md](.scratch/research/mcp-memory-survey.md).

## 1. Deploy

Click the button and sign in to Cloudflare and GitHub. The form asks for two values:

- `ALLOWED_EMAILS`: the emails that can use wishbox, separated by commas, for example `you@example.com,partner@example.com`.
- `RETENTION_DAYS`: how many days a note is kept after it was last saved or updated, 1 to 365 (default 30).

Leave the build command empty and the deploy command as it is: wrangler builds wishbox while deploying.

Cloudflare copies the repository to your GitHub account (a new repository, not a fork), creates the database, the key-value store and the daily cleanup, and deploys. You can change them later in the Cloudflare dashboard: Workers & Pages, wishbox, Settings, Variables and Secrets.

## 2. Set up sign-in

Open your Worker's URL (`https://wishbox.<your-subdomain>.workers.dev`). Until setup is done, the page walks you through two steps: first `ALLOWED_EMAILS`, if it isn't set yet; then sign-in with GitHub or Google, either one. For GitHub, create an OAuth app with the callback URL the page shows and add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in the dashboard; Google works the same way with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## 3. Connect your clients

Reload the page: it now asks you to sign in with GitHub (or Google). Once you sign in with an email on `ALLOWED_EMAILS`, you land on Notes; its Connect tab shows the MCP URL and how to connect each AI app, and nobody else sees it. Sign-in uses the same callback URL, so there is nothing more to set up. For Claude Code:

```sh
claude mcp add --transport http wishbox https://wishbox.<your-subdomain>.workers.dev/mcp
```

The first time, a browser opens: approve the client and sign in with an allowed email.

## Trigger words

The AI uses wishbox only when your message starts with `wishbox`:

- `wishbox save <text>` saves the text as a note.
- `wishbox recent [n]` shows the newest notes, 5 unless a number is given (at most 50).
- `wishbox search <what>` makes the AI expand your request into related keywords (synonyms, other spellings, English and Chinese) and finds notes containing any of them, best match first.
- `wishbox update <id> <text>` replaces that note's text, keeping its id.
- `wishbox delete <id>` deletes that note for good.

Saying "remember this" without `wishbox` leaves it to your AI app.

To change how the AI uses wishbox, add a variable `WISHBOX_INSTRUCTIONS` in the Cloudflare dashboard (Workers & Pages, wishbox, Settings, Variables and Secrets). Its text replaces the built-in instructions, which the Worker's page shows once you sign in; delete the variable to go back. Clients see the change after they reconnect.

## Retention

A note is deleted `RETENTION_DAYS` days after it was last saved or updated, so updating a note keeps it longer. Changing `RETENTION_DAYS` affects only notes saved or updated afterwards. Expired notes are deleted every day at 03:00 UTC.

## Updating

Your copy redeploys whenever you push to it. To take a new wishbox version, use **Sync fork** on your repository's GitHub page; if your copy isn't a fork, pull this repository's `release` branch into it and push. New database changes apply on the first request.

This repository's `release` branch holds the released version; `main` may be ahead of it. If you deploy by importing a fork into Cloudflare (Workers & Pages, Create, Import a repository) instead of the button, set the Worker's production branch to `release` (Settings, Build, Branch control), so it deploys only releases. Maintainers release with the `/release` command in Claude Code (`.claude/commands/release.md`): it checks `main` and fast-forwards `release` to it.

## Local development

```sh
npm ci
npm run dev     # the Worker on http://localhost:8787
npm run check   # license headers, typecheck, tests and a dry-run bundle
```

For sign-in locally, put `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `ALLOWED_EMAILS` in `.dev.vars` (not committed), from a GitHub OAuth app with the callback `http://localhost:8787/auth/github/callback`.

Read [CLAUDE.md](CLAUDE.md), [CODING_STANDARDS.md](CODING_STANDARDS.md) and [GLOSSARY.md](GLOSSARY.md) first; specs are in [.scratch/](.scratch/).

## License

[AGPL-3.0-only](LICENSE).
