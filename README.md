# wishbox

Shared memory for your AI sessions. Say `wishbox save <text>` in Claude Code, and find it later from claude.ai, Claude Desktop or any other MCP client. wishbox is an MCP server on your own Cloudflare account: it costs nothing on the free plan, and the Deploy button never deploys anything else. Each client signs in with GitHub (or Google), and only the emails you list get in.

wishbox does one simple job: it shares notes across your AI sessions while costing as few tokens as possible. It isn't a memory system and doesn't search by meaning. Your AI uses it only when your message starts with `wishbox`. The AI reads one line of instructions and four short tools, and searching finds notes that contain the keywords your AI picks for you.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MyNewWish/wishbox-mcp)

## Video

[![Watch on YouTube: I Compared 11 AI Memory MCP Servers, Then Built a Simple One (wishbox-mcp)](https://img.youtube.com/vi/WrF9-QFwxMo/hqdefault.jpg)](https://www.youtube.com/watch?v=WrF9-QFwxMo)

[▶ Watch the video on YouTube](https://www.youtube.com/watch?v=WrF9-QFwxMo) (about 3 minutes). It compares 11 MCP memory servers (claude-mem, Mem0, Cognee, Graphiti, Supermemory, Engram, basic-memory, mcp-memory-service and more), then shows why wishbox stays simple: four tools, one trigger word, no semantic search, and notes that expire. The full survey, with sources for every number, is in [.scratch/research/mcp-memory-survey.md](.scratch/research/mcp-memory-survey.md).

Chapters: [0:00](https://www.youtube.com/watch?v=WrF9-QFwxMo&t=0s) Every AI session is an island · [0:15](https://www.youtube.com/watch?v=WrF9-QFwxMo&t=15s) 11 memory MCP servers compared · [0:37](https://www.youtube.com/watch?v=WrF9-QFwxMo&t=37s) The cost of remembering everything · [1:02](https://www.youtube.com/watch?v=WrF9-QFwxMo&t=62s) 29 tools vs 4 · [1:16](https://www.youtube.com/watch?v=WrF9-QFwxMo&t=76s) One job, one trigger word · [1:33](https://www.youtube.com/watch?v=WrF9-QFwxMo&t=93s) Demo: Claude Code to claude.ai · [1:56](https://www.youtube.com/watch?v=WrF9-QFwxMo&t=116s) Why no semantic search · [2:25](https://www.youtube.com/watch?v=WrF9-QFwxMo&t=145s) Every note expires · [2:40](https://www.youtube.com/watch?v=WrF9-QFwxMo&t=160s) Deploy it free on Cloudflare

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
