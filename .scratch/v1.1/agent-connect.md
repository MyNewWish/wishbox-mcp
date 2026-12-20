# Connecting agents to the `wishbox` remote MCP server (Streamable HTTP + OAuth)

Checked: 2026-12-20, from each vendor's docs (fetched that day). Server: `https://wishbox.example.workers.dev/mcp`, name `wishbox`.
"Not documented" means the fetched page did not say; it does not mean the feature is absent.

## Claude Code
1. `claude mcp add --transport http wishbox https://wishbox.example.workers.dev/mcp`
   (JSON configs: `"type": "http"`; `"streamable-http"` is accepted as an alias.)
2. Sign-in: run `/mcp` in a session, pick the server, sign in (opens browser). From the shell: `claude mcp login wishbox` (`--no-browser` prints the URL). DCR and CIMD both supported and auto-discovered.
3. Server `instructions`: yes. Loaded at session start (even with tool search on); cut at 4,096 chars by default (`CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH` changes it, v2.1.280+).
4. Standing instructions: `CLAUDE.md`.
5. Plan: none stated on the page.
6. https://code.claude.com/docs/en/mcp

## Claude Desktop and claude.ai (custom connectors)
1. No config file. claude.ai/customize/connectors -> Add -> Add custom connector -> URL `https://wishbox.example.workers.dev/mcp` -> Continue -> keep the Detected sign-in (OAuth) and OAuth client "Claude's OAuth client (CIMD)" (recommended) or "Automatic registration (DCR)" -> Add. Team/Enterprise: an Owner adds it under Organization settings > Connectors, members then connect. Desktop uses the same account-level connectors (`claude_desktop_config.json` is only for local servers). Turn it on per chat via the chat "+" menu > Connectors.
2. Sign-in: click **Connect** on the connector, then the server's OAuth page.
3. Server `instructions`: not documented.
4. Standing instructions: not covered by these pages (claude.ai uses Project instructions; not confirmed here).
5. Plan: Free, Pro, Max, Ultra, Team, Enterprise. Free: one custom connector. Server must be reachable from Anthropic's cloud on public port 443.
6. https://claude.com/docs/connectors/custom/remote-mcp , https://support.claude.com/en/articles/11175166

## OpenAI Codex CLI / IDE extension / desktop app
1. `codex mcp add wishbox --url https://wishbox.example.workers.dev/mcp`
   or in `~/.codex/config.toml` (or `.codex/config.toml` in a trusted project):
   ```toml
   [mcp_servers.wishbox]
   url = "https://wishbox.example.workers.dev/mcp"
   ```
2. Sign-in: CLI `codex mcp login wishbox` (`--no-browser` for headless; `--oauth-client-registration cimd|dcr` to force one). IDE extension and desktop app: select **Authenticate** when the server needs sign-in. Uses CIMD when the server advertises it (token auth method `none`, loopback callback), otherwise DCR. No feature flag needed. IDE extension shares the same config (gear menu > MCP servers, then Restart extension).
3. Server `instructions`: yes, used as server-wide guidance; docs say keep the first 512 characters self-contained.
4. Standing instructions: `AGENTS.md` (global `~/.codex/AGENTS.md` or `AGENTS.override.md`, then repo root down to cwd).
5. Plan: none stated.
6. https://learn.chatgpt.com/docs/extend/mcp?surface=cli (developers.openai.com/codex/mcp now redirects here), https://learn.chatgpt.com/docs/agent-configuration/agents-md

## ChatGPT (custom MCP server, formerly "developer mode" connectors)
1. No config file. ChatGPT web -> Plugins -> "+" -> Add custom MCP server -> name -> Connection: `https://wishbox.example.workers.dev/mcp` -> configure authentication (OAuth) -> accept risk warning -> Create as a plugin -> install it, then @-mention it in a new chat.
2. Sign-in: OAuth configured in the dialog. Uses static credentials if given, else CIMD (if the auth server supports it and the creator chooses CIMD) or DCR. Exactly when the user is sent to sign in is not spelled out.
3. Server `instructions`: yes, used as server-wide guidance; re-pulled on "Refresh"; keep the first 512 chars self-contained.
4. Standing instructions: not covered (ChatGPT custom instructions/Projects; not checked).
5. Plan: Business and Enterprise/Edu workspaces, web only. Business: only admins/owners create and publish. Enterprise/Edu: admins/owners, or members granted via RBAC. Developer Mode is no longer needed first. No documented path for Free/Plus/Pro. Re-checked 2026-12-20 (ticket 06): unchanged; help article 12584461 names only Business and Enterprise/Edu, FAQ says web only, no Developer Mode needed. For the current Plugins flow it does not say when OAuth sign-in starts (legacy flow: an authorization prompt on Scan Tools). For refresh tokens, advertise `offline_access` in auth server metadata.
6. https://help.openai.com/en/articles/12584461 , https://developers.openai.com/api/docs/guides/developer-mode

## Gemini CLI
1. `gemini mcp add --transport http wishbox https://wishbox.example.workers.dev/mcp`
   or `settings.json` (`~/.gemini/settings.json` or `.gemini/settings.json`):
   ```json
   { "mcpServers": { "wishbox": { "httpUrl": "https://wishbox.example.workers.dev/mcp" } } }
   ```
   (`httpUrl` = Streamable HTTP; `url` = SSE.)
2. Sign-in: automatic on the first 401 (discovery + DCR, opens browser, needs localhost redirect, so not headless/SSH). Manual: `/mcp auth wishbox`. CIMD not mentioned.
3. Server `instructions`: yes, appended to the system instructions.
4. Standing instructions: `GEMINI.md` (`~/.gemini/GEMINI.md`, workspace and parents); `context.fileName` can add `AGENTS.md`.
5. Plan: none for MCP. Note: docs banner says for unpaid-tier and Google One users Gemini CLI was replaced by Antigravity CLI on 2026-06-18 (Antigravity CLI not researched).
6. https://geminicli.com/docs/tools/mcp-server/ , https://geminicli.com/docs/cli/gemini-md/

## Cursor (docs now branded "Grok Build")
cursor.com/docs/* returned 308 redirects to docs.grok.com/build/..., whose pages call the product "Grok Build" but keep `.cursor/` paths. Treat with care; I did not find an explanation of the rename.
1. `~/.cursor/mcp.json` (global) or `.cursor/mcp.json` (project):
   ```json
   { "mcpServers": { "wishbox": { "url": "https://wishbox.example.workers.dev/mcp" } } }
   ```
2. Sign-in: OAuth supported (authorization code + PKCE). How it is triggered (button/automatic) is NOT documented on the page. Re-checked 2026-12-20 (ticket 06): still not documented; the page only says marketplace entries authenticate via "Add to Grok Build". Cursor forum threads (not docs) describe a Connect button / "Needs authentication" label in MCP settings that opens the sign-in, with known bugs. The guide says the docs don't say, and points at those. DCR/CIMD not mentioned; an `auth` object (`CLIENT_ID`, `CLIENT_SECRET`, `scopes`) exists for static clients.
3. Server `instructions`: not documented (capabilities listed: tools, prompts, resources, roots, elicitation, apps).
4. Standing instructions: `.cursor/rules/*.mdc`, `AGENTS.md` (root and subdirs), User Rules in Customize -> Rules.
5. Plan: none stated.
6. https://docs.grok.com/build/agents-window/mcp , https://docs.grok.com/build/agents-window/rules

## VS Code with GitHub Copilot
1. `.vscode/mcp.json` (workspace) or the user-profile `mcp.json` (or Command Palette "MCP: Add Server" -> HTTP):
   ```json
   { "servers": { "wishbox": { "type": "http", "url": "https://wishbox.example.workers.dev/mcp" } } }
   ```
   One-click link: `vscode:mcp/install?<url-encoded JSON>` (opens a review screen).
2. Sign-in: editor handles OAuth; browser opens on first connection; an **Authenticate** action appears in the server menu if sign-in is needed. Order: configured `oauth.clientId` -> saved registration -> CIMD (client id `https://vscode.dev/oauth/client-metadata.json`; server must advertise `client_id_metadata_document_supported: true`) -> DCR.
3. Server `instructions`: not documented.
4. Standing instructions: `.github/copilot-instructions.md` or `AGENTS.md` (also `CLAUDE.md` for the Claude harness); `*.instructions.md` are pattern-scoped.
5. Plan: Copilot; for Business/Enterprise the org/enterprise policy "MCP servers in Copilot" must be Enabled. Default state per plan not stated.
6. https://code.visualstudio.com/docs/agents/reference/mcp-configuration , https://code.visualstudio.com/api/extension-guides/ai/mcp , https://code.visualstudio.com/docs/agent-customization/custom-instructions , https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-mcp-usage/configure-mcp-server-access

## Windsurf (renamed Devin Desktop)
docs.windsurf.com now redirects to docs.devin.ai/desktop; the getting-started page says Windsurf was renamed Devin Desktop (`windsurf` package installs `devin-desktop`).
1. Config files: `.devin/mcp_config.json` (project), `.devin/mcp_config.local.json` (gitignored), `~/.config/devin/mcp_config.json` (user). The page gives NO remote-server JSON example, so the exact key (`url` vs `serverUrl`) is UNCONFIRMED. UI: Agents window -> Customize -> MCPs -> Install (from registries).
2. Sign-in: OAuth for remote servers supported; initial trigger not documented; **Authenticate** re-runs browser auth when a server shows "Needs authentication". DCR/CIMD not mentioned.
3. Server `instructions`: not documented.
4. Standing instructions: `AGENTS.md` (root and subdirs), `AGENTS.local.md`, `.devin/rules/*.md`, `.devin/global_rules.md`, `~/.devin/...`; legacy `.windsurf/rules`, `.windsurfrules` are imported.
5. Plan: none stated; Enterprise admins manage registries under team settings "MCP & ACP".
6. https://docs.devin.ai/desktop/cascade/mcp , https://docs.devin.ai/desktop/getting-started

## No mcp-remote needed
Every client above documents native remote HTTP + OAuth, so no `mcp-remote` workaround is given.

## Not confirmed
- Cursor/"Grok Build" redirect and rename: observed, not explained.
- Cursor (re-checked 2026-12-20, still undocumented) and Devin Desktop: how the first OAuth sign-in starts; Devin Desktop remote JSON key.
- Server `instructions` handling in claude.ai/Desktop, Cursor, VS Code, Devin Desktop.
- ChatGPT: no individual-plan path documented; exact sign-in moment.
- Copilot plan defaults for the MCP policy.
