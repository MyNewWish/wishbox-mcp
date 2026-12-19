# wishbox

Shared memory for your AI sessions: an MCP server on your own Cloudflare account, on the free plan. Every
client you connect (Claude Code, Claude Desktop, claude.ai, any MCP client) signs in with GitHub (or Google),
and only the emails you list get in.

Work in progress: the Deploy button, the tools and the setup guide come in later versions.

## Development

```sh
npm ci
npm run check   # license headers, typecheck, tests and a dry-run bundle
```

Licensed under the [GNU AGPL v3](LICENSE).
