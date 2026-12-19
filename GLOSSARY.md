# Glossary

| Term | Meaning | Avoid |
|---|---|---|
| **Allowlist** | The list of email addresses that may use wishbox (`ALLOWED_EMAILS`), checked at sign-in and again on every MCP call. | whitelist |
| **Sign-in provider** | GitHub or Google, which tells wishbox who is signing in. | identity provider, IdP |
| **MCP client** | An AI app connected to wishbox over MCP (Claude Code, Claude Desktop, claude.ai). Approved once per browser, then signed in. | agent (as an identifier), app (alone) |
| **Grant** | What an approved, signed-in MCP client holds: its tokens, carrying the lowercase email that signed in. | session |
| **Memory** | One saved note: id (`m_` + 8 letters and digits), owner email, title, text, tags, saved time and expiry time. Users' word; toward the AI it is an entry in "the wishbox". | note (in code), item |
| **Expiry** | When a memory stops being shown and is later deleted: `RETENTION_DAYS` after saving, or the `keep` given (1 to 365 days). | TTL |
