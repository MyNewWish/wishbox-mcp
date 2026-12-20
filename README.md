# wishbox

Shared memory for your AI sessions. Say `wishbox save <text>` in Claude Code, and find it later from claude.ai, Claude Desktop or any other MCP client. wishbox is an MCP server on your own Cloudflare account: it costs nothing on the free plan, and the Deploy button never deploys anything else. Each client signs in with GitHub (or Google), and only the emails you list get in.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/MyNewWish/wishbox-mcp)

## 1. Deploy

Click the button and sign in to Cloudflare and GitHub. The form asks for two values:

- `ALLOWED_EMAILS`: the emails allowed in, comma-separated.
- `RETENTION_DAYS`: how many days a save is kept, 1 to 365 (default 30).

Leave the build command empty and the deploy command as it is: wrangler builds wishbox while deploying.

Cloudflare copies the repository to your GitHub account, creates the database, the key-value store and the daily cleanup, and deploys. You can change them later in the Cloudflare dashboard: Workers & Pages, wishbox, Settings, Variables and Secrets.

## 2. Set up GitHub sign-in

Open your Worker's URL (`https://wishbox.<your-subdomain>.workers.dev`). Until sign-in is set up, the page walks you through it: create a GitHub OAuth app with the callback URL it shows, then add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` as secrets in the dashboard. Google sign-in is optional, the same way.

## 3. Connect your clients

Reload the page: it now asks you to sign in with GitHub (or Google). Once you sign in with an email on `ALLOWED_EMAILS`, it shows the MCP URL and how to connect each client; nobody else sees that guide. Sign-in uses the same callback URL, so there is nothing more to set up. For Claude Code:

```sh
claude mcp add --transport http wishbox https://wishbox.<your-subdomain>.workers.dev/mcp
```

The first time, a browser opens: approve the client and sign in with an allowed email.

## Trigger words

The AI uses wishbox only when your message starts with `wishbox`:

- `wishbox save <text>` saves the text.
- `wishbox list` lists what's saved, newest first.
- `wishbox search <words>` finds what contains every word.
- `wishbox delete <id or words>` deletes by id, or finds the match and asks first.

Saying "remember this" without `wishbox` leaves it to your AI app.

To change how the AI uses wishbox, add a variable `WISHBOX_INSTRUCTIONS` in the Cloudflare dashboard (Workers & Pages, wishbox, Settings, Variables and Secrets). Its text replaces the built-in instructions, which the Worker's page shows once you sign in; delete the variable to go back. Clients see the change after they reconnect.

## Retention

A save is kept for `RETENTION_DAYS` days, unless you ask for another time such as `keep 2w`, `keep 6m` or `keep 1y`: at least 1 day, at most a year. Expired saves are deleted every day at 03:00 UTC.

## Updating

Your copy redeploys whenever you push to it. To take a new wishbox version, use **Sync fork** on your repository's GitHub page; if your copy isn't a fork, pull this repository's `main` into it and push. New database changes apply on the first request.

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
