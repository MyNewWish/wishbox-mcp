# Survey: open-source MCP memory servers, and what it means for wishbox

**Checked:** 2026-12-20. **Question:** what do popular MCP memory servers offer, and how do they get the agent to save and recall? The goal is to find gaps or over-design in wishbox (`.scratch/v1/spec.md`, `.scratch/v1.1/spec.md`).

**Sources:** primary sources only: READMEs, official docs and source files, read through the GitHub API or the docs sites. Star counts and licences come from `https://api.github.com/repos/<owner>/<repo>` on the date checked. Links to source files point at `main` unless a commit is named, so line contents may drift.

**Not confirmed** (listed again at the end): the hosted Mem0 MCP server's tool descriptions and instructions (closed source); Zep's commercial MCP offering; claude-mem's MCP transport and any retention setting.

---

## 1. At a glance

| Project | Stars / licence | Data model | Search | Update / dedupe | Expiry / forgetting | Hosting & auth | Browser UI | Main trigger |
|---|---|---|---|---|---|---|---|---|
| Official `server-memory` | 93k (whole `servers` repo) / MIT→Apache-2.0 transition | Knowledge graph in one JSONL file | Case-insensitive substring | Add or delete observations; dedupes repeats | None (opt-in size caps) | stdio, or local Streamable HTTP; no auth | No | A system prompt the user pastes |
| Mem0 (hosted MCP) | 70.7k / Apache-2.0 | Extracted facts per user/agent/app/run | Semantic + BM25 + entity, fused | `update_memory`; new algorithm is add-only | Optional `expiration_date` hides, doesn't delete | Remote HTTP, OAuth or API key | Yes (platform; self-hosted dashboard) | Agent decides; Claude Code plugin hooks |
| OpenMemory (Mem0) | removed from monorepo 2026-07-29 | Same engine, local | Semantic | Via Mem0 | None | Local SSE, user id in URL, no auth | Yes (localhost:3000) | Tool descriptions: "EVERYTIME" |
| basic-memory | 5.0k / AGPL-3.0 | Markdown files + SQLite index, wikilink graph | Full-text + vector hybrid | `bm_edit` with checksum; write guards against overwrite | None | stdio or local HTTP; Cloud over OAuth | Cloud web app | Server instructions: save-and-tell; plugin hooks |
| mcp-memory-service (doobidoo) | 2.2k / Apache-2.0 | Memories + tags + typed graph | Vector + BM25, ranked mode | `memory_update`, dedupe, contradiction/supersede | Opt-in decay, per-type retention, forgetting | stdio, HTTP, remote OAuth | Yes (8-tab dashboard) | Claude Code / Codex hooks |
| Graphiti MCP | 33.7k / Apache-2.0 | Temporal knowledge graph (episodes, entities, facts) | Semantic + hybrid | Facts superseded via `valid_at`/`invalid_at` | None | HTTP (default) or stdio; **no auth** | FalkorDB's UI only | Cursor rules file |
| Letta / Letta Code | 25.8k + 4.0k / Apache-2.0 | Per-agent git-backed MemFS | Not covered on the page read | Agent rewrites its own memory; git history | None described | Hosted MCP with API key (agent messaging only) | chat.letta.com | The agent itself, plus "dreaming" |
| chroma-mcp | 605 / Apache-2.0 | Vector collections of documents | Vector, full-text, metadata | `chroma_update_documents` | None | stdio only | No | None: the model chooses |
| Cognee MCP | 34.1k / Apache-2.0 | Knowledge graph + session cache, datasets | Graph + vector retrievers | `improve` loop; feedback | None ("kept until you delete it") | stdio, SSE, HTTP with OAuth/API key | Yes (cognee-frontend) | Claude Code plugin hooks |
| claude-mem | 123.5k / Apache-2.0 | Observations distilled by an observer agent | SQLite FTS5 + local embeddings | Observer writes; `save_memory` | Not found | Local worker | Yes (My Work, `/viewer`) | Hooks; fully automatic |
| Engram | 8.6k / MIT | Observations in SQLite + FTS5 | FTS5 keyword | `mem_update`, `topic_key` upsert, dedupe, conflict judging | `review_after` marks stale, no delete | stdio + local HTTP; Cloud optional | TUI; Cloud browser view | Protocol written into agent instruction files |
| Supermemory MCP | 32.3k (monorepo) / MIT | Documents → extracted memories, spaces | Memories + passages together | `add_memory` never changes or deletes | Not stated | Remote, **Cloudflare Worker**, OAuth | Yes (app + MCP Apps) | Instructions: "even if they do not mention Supermemory" |

---

## 2. Project by project

### 2.1 Official knowledge-graph memory server (`modelcontextprotocol/servers/src/memory`)

- **Tools:** `create_entities`, `create_relations`, `add_observations`, `delete_entities`, `delete_observations`, `delete_relations`, `read_graph`, `search_nodes`, `open_nodes`. There is also a `memory://knowledge-graph` resource that sends update notifications. [README](https://github.com/modelcontextprotocol/servers/blob/main/src/memory/README.md)
- **Trigger:** the server sends no `instructions` (none in [index.ts](https://github.com/modelcontextprotocol/servers/blob/main/src/memory/index.ts)). The README offers an example prompt for a claude.ai Project's "Custom Instructions". It tells the model to "Always begin your chat by saying only 'Remembering...' and retrieve all relevant information", to "Always refer to your knowledge graph as your 'memory'", and to update memory with new identity, behaviour, preference, goal and relationship facts. [README, System Prompt](https://github.com/modelcontextprotocol/servers/blob/main/src/memory/README.md)
- **Scope:** one graph per file (`MEMORY_FILE_PATH`). Several clients can share one file through a lock file. There are no users or namespaces. [README](https://github.com/modelcontextprotocol/servers/blob/main/src/memory/README.md)
- **Storage and search:** a JSONL file that is read and rewritten whole on every write. `search_nodes` is a case-insensitive substring match over names, types and observations ([index.ts, `toLowerCase().includes`](https://github.com/modelcontextprotocol/servers/blob/main/src/memory/index.ts)).
- **Update and dedupe:** observations are added or deleted one by one. Repeated observations, entities and relations are skipped. [README](https://github.com/modelcontextprotocol/servers/blob/main/src/memory/README.md)
- **Retention:** none. Optional caps `MEMORY_MAX_ENTITIES`, `MEMORY_MAX_RELATIONS` and `MEMORY_MAX_FILE_BYTES` refuse growth past a limit. [README](https://github.com/modelcontextprotocol/servers/blob/main/src/memory/README.md)
- **Hosting and auth:** stdio (npx or Docker), or `--transport streamable-http` on 127.0.0.1:3001 with no auth. It refuses browser origins other than localhost. [README](https://github.com/modelcontextprotocol/servers/blob/main/src/memory/README.md)
- **UI:** none. **Licence:** the repo is moving from MIT to Apache-2.0 ([LICENSE](https://github.com/modelcontextprotocol/servers/blob/main/LICENSE)). It has 93k stars, but that counts the whole `servers` repo.

### 2.2 Mem0 (hosted MCP, plugins) and OpenMemory

- **Hosted MCP tools:** `add_memory`, `search_memories` (semantic, with filters), `get_memories`, `get_memory`, `update_memory`, `delete_memory`, `delete_all_memories`, `delete_entities`, `list_entities`, `list_events`, `get_event_status`. The server is hosted at `https://mcp.mem0.ai/mcp`. Clients sign in through the browser (OAuth), or send an API key as a bearer token. [docs/platform/mem0-mcp.mdx](https://github.com/mem0ai/mem0/blob/main/docs/platform/mem0-mcp.mdx)
- **Trigger:**
  - The docs say the server "hands your agent a set of memory tools, so it can decide for itself when to save something, look something up, or update what it already knows" ([mem0-mcp.mdx](https://github.com/mem0ai/mem0/blob/main/docs/platform/mem0-mcp.mdx)).
  - The Claude Code plugin is fully automatic. Hooks on `SessionStart`, `UserPromptSubmit`, `PostToolUse`, `PostToolUseFailure`, `PreCompact`, `Stop`, `SessionEnd`, `SubagentStart` and `SubagentStop` capture activity locally and flush it to Mem0 every five exchanges. On the first prompt of a session (if it has at least 20 characters), the plugin searches and injects up to five memories. Explicit commands: `/mem0:search`, `/mem0:remember`, `/mem0:forget`, `/mem0:pause`, `/mem0:resume`, `/mem0:status`. [plugin README](https://github.com/mem0ai/mem0/blob/main/integrations/claude-code-plugin/README.md), [hooks.json](https://github.com/mem0ai/mem0/blob/main/integrations/claude-code-plugin/hooks/hooks.json)
- **Scope:** `user_id`, `agent_id`, `app_id` and `run_id` ("Multi-Level Memory: User, Session, and Agent state", [README](https://github.com/mem0ai/mem0/blob/main/README.md)). The plugin keeps shared project memory per repo (`agent_id`) and personal memory (`user_id`) apart, and searches with the scopes `repo`, `dir` or `mine`. Out of the box `user_id` defaults to the local account name, so memories are shared across machines only if the user sets it explicitly. [plugin README](https://github.com/mem0ai/mem0/blob/main/integrations/claude-code-plugin/README.md)
- **Search:** "semantic, BM25 keyword, and entity matching scored in parallel and fused", plus temporal reasoning. An LLM is needed, with OpenAI as the default. [README](https://github.com/mem0ai/mem0/blob/main/README.md)
- **Update and contradictions:** the April 2026 algorithm is "Single-pass ADD-only extraction … no UPDATE/DELETE. Memories accumulate; nothing is overwritten" ([README](https://github.com/mem0ai/mem0/blob/main/README.md)). An explicit `update_memory` tool remains.
- **Retention:** optional `expiration_date` (a `YYYY-MM-DD` date, UTC). "Expiration hides a memory, it does not delete it". `get(memory_id)` still returns it. "No expiration date means never expires", and that is the default. [memory-expiration.mdx](https://github.com/mem0ai/mem0/blob/main/docs/platform/features/memory-expiration.mdx)
- **UI:** the platform has a dashboard, and so does the self-hosted server (`docker compose up`, with auth on by default). [README](https://github.com/mem0ai/mem0/blob/main/README.md)
- **OpenMemory:**
  - Removed from the monorepo in commit [`ea2ee07586` "chore: remove OpenMemory from the monorepo (#6530)"](https://github.com/mem0ai/mem0/commit/ea2ee07586) on 2026-07-29. Its last README carried a "Sunsetting Notice" pointing to the Mem0 self-hosted server ([README at 1dcee153b9](https://github.com/mem0ai/mem0/blob/1dcee153b9/openmemory/README.md)). The docs now redirect `/openmemory/*` ([docs.json](https://github.com/mem0ai/mem0/blob/main/docs/docs.json)).
  - When it existed, its tools were `add_memories`, `search_memory`, `list_memories`, `delete_memories` and `delete_all_memories`, served over SSE at `/mcp/<client>/sse/<user_id>` ([mcp_server.py at 1dcee153b9](https://github.com/mem0ai/mem0/blob/1dcee153b9/openmemory/api/app/mcp_server.py)).
  - Its trigger lived in the tool descriptions. `add_memories` was "called everytime the user informs anything about themselves, their preferences…". `search_memory` was "called EVERYTIME the user asks anything". (Same file.)
  - It had a UI at localhost:3000 and needed Docker and an OpenAI key ([README at 1dcee153b9](https://github.com/mem0ai/mem0/blob/1dcee153b9/openmemory/README.md)).

### 2.3 basic-memory (`basicmachines-co/basic-memory`)

- **Tools:** `bm_write`, `bm_read`, `bm_edit`, `bm_move`, `bm_delete`, `bm_search`, `bm_list`, `bm_find`, `bm_context` (graph), `bm_project_list`, `bm_project_create`, `bm_recent`, `bm_project_delete` (only when the server opts in), `bm_schema_validate`, `bm_schema_infer`, `bm_schema_diff`, `bm_man`. Cloud also offers `search` and `fetch`. Every tool carries MCP annotations (read-only, destructive, idempotent), and a read-only mode hides the write tools. [README, MCP tools](https://github.com/basicmachines-co/basic-memory/blob/main/README.md)
- **Trigger:**
  - The server sends `instructions`: "When the user starts on a topic, look for related notes with bm_search or bm_recent … When something worth keeping comes up, such as a decision, a plan, or a fact about the user's work, save it with bm_write and tell the user in one line what you saved and how to undo it … If the user asks you to ask first, ask before every save." A code comment calls this "save-and-tell". [src/basic_memory/mcp/server.py](https://github.com/basicmachines-co/basic-memory/blob/main/src/basic_memory/mcp/server.py)
  - The Claude Code plugin adds `SessionStart` briefings and `PreCompact` checkpoints, plus `/basic-memory:remember`, `:share` and `:status` ([README](https://github.com/basicmachines-co/basic-memory/blob/main/README.md), [hooks.json](https://github.com/basicmachines-co/basic-memory/blob/main/plugins/claude-code/hooks/hooks.json)).
- **Scope:** projects (folders). Cloud adds teams with shared workspaces. [README](https://github.com/basicmachines-co/basic-memory/blob/main/README.md)
- **Storage and search:** Markdown files on disk plus a local SQLite (or Postgres) index. Search is "Hybrid full-text + vector ranking with FastEmbed embeddings", with optional reranking. [README](https://github.com/basicmachines-co/basic-memory/blob/main/README.md)
- **Update and versioning:** "`bm_edit` updates existing notes; `bm_write` creates notes and guards against accidental overwrites". Edits are guarded by a checksum. Cloud keeps snapshots with point-in-time restore. [README](https://github.com/basicmachines-co/basic-memory/blob/main/README.md), [server.py](https://github.com/basicmachines-co/basic-memory/blob/main/src/basic_memory/mcp/server.py)
- **Retention:** none for notes. The only retention mentioned is for log files.
- **Hosting and auth:** local stdio or Streamable HTTP ([cli/commands/mcp.py](https://github.com/basicmachines-co/basic-memory/blob/main/src/basic_memory/cli/commands/mcp.py)). Cloud (paid, from $19/mo) uses browser OAuth on first connect. [README](https://github.com/basicmachines-co/basic-memory/blob/main/README.md)
- **UI:** the cloud web app; locally, Obsidian over the same files. **Licence:** AGPL-3.0. **Stars:** 5.0k.

### 2.4 mcp-memory-service (`doobidoo/mcp-memory-service`)

- **Tools:** 29 in the `full` profile, 12 in `core`, 5 in `minimal` (`memory_store`, `memory_search`, `memory_list`, `memory_update`, `memory_delete`). `core` groups operations as `memory_session`, `memory_graph`, `memory_quality`, `memory_maintain` and `memory_health`. [configuration-guide.md](https://github.com/doobidoo/mcp-memory-service/blob/main/docs/mastery/configuration-guide.md)
- **Trigger:** no server `instructions` (none found in `mcp_server.py` / `server_impl.py`). Claude Code plugin hooks do the work:
  - `SessionStart` loads memories matching the git project.
  - `UserPromptSubmit` searches "for signs that earlier work is relevant".
  - `Stop` stores exchanges "that look like a decision, an error, or a lesson".
  - `SessionEnd` stores a session summary.
  - A `remember-session` skill saves a session on purpose.
  - Codex has equivalent hooks.

  Sources: [claude-hooks/README.md](https://github.com/doobidoo/mcp-memory-service/blob/main/claude-hooks/README.md), [README](https://github.com/doobidoo/mcp-memory-service/blob/main/README.md).
- **Scope:** tags. The `X-Agent-ID` header tags memories `agent:<id>`. There are store partitions and a shared service for many agents. [README](https://github.com/doobidoo/mcp-memory-service/blob/main/README.md)
- **Search:** "Combine vector search with BM25". A `ranked` mode weighs recency, access frequency and quality. Tag AND/OR filters and natural-language time ranges are supported. [README](https://github.com/doobidoo/mcp-memory-service/blob/main/README.md)
- **Update and contradictions:** `memory_update`; duplicate cleanup; "Heuristic contradiction detection can mark older memories as superseded"; conflict resolution with `winner_hash` and `loser_hash`. [README](https://github.com/doobidoo/mcp-memory-service/blob/main/README.md), [configuration-guide.md](https://github.com/doobidoo/mcp-memory-service/blob/main/docs/mastery/configuration-guide.md)
- **Retention:** scheduled consolidation that can decay, compress, cluster and forget. It is opt-in through `MCP_DECAY_ENABLED`, per-type `MCP_RETENTION_*` and `MCP_FORGETTING_ENABLED`, with daily, weekly and monthly schedules. [configuration-guide.md](https://github.com/doobidoo/mcp-memory-service/blob/main/docs/mastery/configuration-guide.md)
- **Hosting and auth:** stdio, local HTTP/REST, and remote MCP for claude.ai and ChatGPT with "OAuth 2.0 over HTTPS, self-hosted". Backends are SQLite, Cloudflare, Hybrid or Milvus. [README](https://github.com/doobidoo/mcp-memory-service/blob/main/README.md)
- **UI:** a web dashboard with eight tabs (search, browse, manage, analytics…). **Licence:** Apache-2.0. **Stars:** 2.2k.

### 2.5 Graphiti MCP server (`getzep/graphiti/mcp_server`)

- **Tools:** `add_memory` (an episode), `add_triplet`, `search_nodes`, `search_memory_facts`, `summarize_saga`, `build_communities`, `get_episode_entities`, `delete_entity_edge`, `delete_episode`, `get_entity_edge`, `get_episodes`, `clear_graph`, `get_status`. Every data tool needs `group_id(s)`, and "The server has no default group." [mcp_server/README.md](https://github.com/getzep/graphiti/blob/main/mcp_server/README.md)
- **Trigger:**
  - The server `instructions` describe the model (episodes, nodes, facts, `group_id`, bi-temporal) but don't tell the agent when to save ([graphiti_mcp_server.py](https://github.com/getzep/graphiti/blob/main/mcp_server/src/graphiti_mcp_server.py)).
  - The trigger is a rules file for Cursor: "Always search first … Capture requirements and preferences immediately: When a user expresses a requirement or preference, use `add_memory` to store it right away" ([docs/cursor_rules.md](https://github.com/getzep/graphiti/blob/main/mcp_server/docs/cursor_rules.md)).
- **Scope:** `group_id` partitions. **Storage:** FalkorDB (default) or Neo4j. An LLM extracts entities. **Search:** semantic and hybrid over facts and nodes. [README](https://github.com/getzep/graphiti/blob/main/mcp_server/README.md)
- **Contradictions:** "Facts carry valid_at / invalid_at metadata, so a fact can be superseded by newer information while its history is preserved." [graphiti_mcp_server.py](https://github.com/getzep/graphiti/blob/main/mcp_server/src/graphiti_mcp_server.py)
- **Retention:** none. **Auth:** "no authentication, no authorization … Do not use the server as a production deployment." HTTP is the default transport, and stdio is available. [README](https://github.com/getzep/graphiti/blob/main/mcp_server/README.md)
- **UI:** only FalkorDB's own UI on :3000. **Licence:** Apache-2.0. **Stars:** 33.7k (whole Graphiti repo). Zep's commercial MCP was not checked.

### 2.6 Letta (MemGPT)

- The `letta-ai/letta` repo now points to `letta-ai/letta-code`. The V1 API server is retired to an `archive` branch. [letta README](https://github.com/letta-ai/letta/blob/main/README.md)
- **Memory model:** per-agent MemFS, "a git-backed memory filesystem". The agent "updates memory when it learns something durable". `/remember` teaches a specific lesson, and `/init` bootstraps memory for a project. "Dreaming" runs background subagents that review recent conversations and update memory. No expiry is described. [docs.letta.com/letta-code/memory](https://docs.letta.com/letta-code/memory), [letta-code README](https://github.com/letta-ai/letta-code/blob/main/README.md)
- **MCP:**
  - Letta consumes MCP servers ([llms.txt](https://docs.letta.com/llms.txt)).
  - Its hosted MCP server at `https://api.letta.com/mcp` exposes `list_agents`, `list_models`, `create_agent`, `send_agent_message`, `get_run` and `get_reply`. No tool reads or writes memory directly. Auth is a bearer API key, and "OAuth-only clients are not supported yet". [hosted-mcp](https://docs.letta.com/platform/hosted-mcp/index.md)
- **UI:** chat.letta.com. **Licence:** Apache-2.0. **Stars:** 25.8k (letta), 4.0k (letta-code).

### 2.7 chroma-mcp (`chroma-core/chroma-mcp`)

- **Tools:**
  - Collections: `chroma_list_collections`, `chroma_create_collection`, `chroma_peek_collection`, `chroma_get_collection_info`, `chroma_get_collection_count`, `chroma_modify_collection`, `chroma_delete_collection`.
  - Documents: `chroma_add_documents`, `chroma_query_documents`, `chroma_get_documents`, `chroma_update_documents`, `chroma_delete_documents`.

  Source: [README](https://github.com/chroma-core/chroma-mcp/blob/main/README.md).
- **Trigger:** none. The server sets no instructions (`FastMCP("chroma")`) and runs only on stdio ([server.py](https://github.com/chroma-core/chroma-mcp/blob/main/src/chroma_mcp/server.py)). It is a database front-end, not a memory policy.
- **Storage and search:** ephemeral, persistent, HTTP or Chroma Cloud clients. Search by vector, full text or metadata filters. **Retention:** none. **Licence:** Apache-2.0. **Stars:** 605. The last push was 2025-09-17.

### 2.8 Cognee MCP (`topoteretes/cognee/cognee-mcp`)

- **Tools:** 13 in all. `remember`, `recall`, `forget`, `list_datasets`, `code_search`, `create_session`, `remember_turn` and `improve` are shown by default. `cognify_status`, `add_feedback`, `list_sessions`, `get_session` and `create_dataset` are found through `search_tools`. `forget` can delete one item, a dataset, a session, or "all owned memory with `everything=True`". [cognee-mcp/README.md](https://github.com/topoteretes/cognee/blob/main/cognee-mcp/README.md)
- **Trigger:**
  - The server sets no `instructions` (`FastMCP("Cognee", …)` in [server.py](https://github.com/topoteretes/cognee/blob/main/cognee-mcp/src/server.py)).
  - The Claude Code plugin captures prompts, tool traces and answers, "injects relevant context on prompt submit", and syncs the session into graph memory at session end. `<private>` spans are excluded, and `COGNEE_CAPTURE=false` turns capture off. [cognee-integrations claude-code README](https://github.com/topoteretes/cognee-integrations/blob/main/integrations/claude-code/README.md)
- **Scope:** per-user datasets that can be shared with other users, plus sessions. **Search:** graph and vector retrievers with auto-routing (session cache first). **Retention:** "Memory is kept until you delete it … The plugin never expires server-side memory on its own" (plugin README).
- **Hosting and auth:** stdio, SSE or HTTP. HTTP and SSE require a bearer token: OAuth browser sign-in against a cognee account, or an API key. [README](https://github.com/topoteretes/cognee/blob/main/cognee-mcp/README.md)
- **UI:** the repo has `cognee-frontend` (a dashboard). **Licence:** Apache-2.0. **Stars:** 34.1k.

### 2.9 Other widely used memory servers found by stars

Found with a GitHub search for `mcp memory` sorted by stars. Many top results are not memory servers and were skipped.

**claude-mem (`thedotmack/claude-mem`), 123.5k stars, Apache-2.0** ([README](https://github.com/thedotmack/claude-mem/blob/main/README.md))
- Hooks hand every tool call to a local worker. An observer agent turns them into observations and a session summary. The next session starts with "a compact index of past observations". The README says: "Nothing to remember to do. It runs on its own once installed."
- MCP tools: `search`, `timeline`, `get_observations` (a three-step, token-saving flow driven by a `mem-search` skill), plus `save_memory` for saving a note on purpose.
- Storage is SQLite with FTS5 and semantic indexes. The local web viewer is at `/viewer` and "My Work" at `/`. Cloud sync is optional and paid.
- No retention or expiry setting was found in the README.

**Engram (`Gentleman-Programming/engram`), 8.6k stars, MIT**
- A single Go binary over SQLite + FTS5, reached through MCP stdio, CLI, local HTTP and a TUI ([README](https://github.com/Gentleman-Programming/engram/blob/main/README.md)). Of everything surveyed, it is the closest to wishbox's storage choice.
- Tools: 27 in all, with a six-tool core profile, including `mem_save`, `mem_search`, `mem_update`, `mem_delete`, `mem_context`, `mem_timeline` and `mem_review`.
- Scope is project-aware by default, with `scope: project | personal | global` and `all_projects`.
- Update and dedupe: exact duplicates are deduplicated in a rolling window. `topic_key` upserts an evolving memory and increments `revision_count`. Conflict surfacing runs after a save.
- Lifecycle: `review_after` marks a memory `needs_review`; it does not delete it.
- Trigger: a "Memory Protocol" that `engram setup` writes into the agent's instruction files. It says "The agent MUST follow this protocol without waiting for activation."

  Sources for the Engram items after the first: [DOCS.md](https://github.com/Gentleman-Programming/engram/blob/main/DOCS.md).

**Supermemory MCP (`supermemoryai/supermemory/apps/mcp`), 32.3k stars (monorepo), MIT**
- A remote server at `https://mcp.supermemory.ai/mcp`, run as a Cloudflare Worker (`wrangler.jsonc`) with "OAuth token validation on every request". This is architecturally the nearest neighbour to wishbox. [apps/mcp/README.md](https://github.com/supermemoryai/supermemory/blob/main/apps/mcp/README.md)
- Tools: `search_memory`, `get_profile`, `list_documents`, `get_document`, `list_memories`, `list_spaces`, `who_am_i`, `add_memory`, `forget_memory`, plus MCP-App launchers (`memory-graph`, `guided-save`…). It also offers a `context` prompt.
- Scope is spaces. `add_memory` "adds a new document … and never changes or deletes existing memories" ([add-memory.ts](https://github.com/supermemoryai/supermemory/blob/main/apps/mcp/src/server/tools/add-memory.ts)).
- Trigger: the instructions say "Use these tools whenever the user wants to recall something … remember or upload new information … even if they do not mention Supermemory by name" ([server.ts](https://github.com/supermemoryai/supermemory/blob/main/apps/mcp/src/server/server.ts)).
- The older standalone repo (`supermemoryai/supermemory-mcp`, 1.7k stars) says "MCP v1 is being deprecated" ([README](https://github.com/supermemoryai/supermemory-mcp/blob/main/README.md)).

---

## 3. Comparison with wishbox

wishbox's purpose: one person (plus anyone they name) shares short notes across their own agent sessions and clients. It is remote, runs on the free Cloudflare plan, and every note expires.

### 3.1 Features most have that wishbox lacks

| Gap | Who has it | Does it matter for wishbox? |
|---|---|---|
| **Edit / update a memory** | Official (add/delete observations), Mem0 `update_memory`, basic-memory `bm_edit`, doobidoo `memory_update`, chroma `chroma_update_documents`, Engram `mem_update` + `topic_key` upsert. Not in Supermemory or the new Mem0 algorithm, which are add-only. | **Somewhat.** "Save anew and delete the old" works, but it costs two calls plus a search, and the AI may skip the delete. The real gap is that **expiry can't be extended**: a note worth keeping past its `keep` must be re-saved by hand. A `wishbox_save` with an optional `replaces: <id>` (save and delete in one batch), or a "keep longer" action, would close both gaps without a general editor. |
| **Semantic or hybrid search** | Mem0, basic-memory, doobidoo, Graphiti, chroma, Cognee, claude-mem, Supermemory. Only the official server (substring) and Engram (FTS5) are keyword-only. | **Low.** Notes are few, short and expire within a year. The user asks for them on purpose with words they likely remember, and FTS5 with word-start matching is the same choice Engram (8.6k stars) made. Keeping it out of scope is defensible. The likely failure is a synonym miss ("db" vs "database"); `wishbox list` by tag covers that. |
| **Projects / namespaces** | Mem0 (user/agent/app/run), basic-memory projects, Graphiti `group_id`, Cognee datasets, Engram projects and scopes, Supermemory spaces, chroma collections. | **Low.** Tags already act as namespaces for a single person, and per-repo scoping matters mostly for automatic recall, which wishbox doesn't do. A README tip ("tag by repo name") is enough. |
| **Automatic recall or capture** | Hooks in Mem0, basic-memory, doobidoo, Cognee, claude-mem; Letta dreaming; instructions in basic-memory and Supermemory; an installed protocol in Engram. | **Deliberately absent.** See 3.3. This is the biggest behavioural difference. |
| **Dedupe / contradiction handling** | Official (exact repeats), doobidoo (dedupe, supersede), Engram (rolling dedupe, conflicts), Graphiti (`invalid_at`). | **Low.** Saves are explicit and expire, so piles of near-duplicates are unlikely. |
| **Bulk delete** ("delete all", by tag) | Mem0 `delete_all_memories`, OpenMemory, Cognee `forget(everything)`, Graphiti `clear_graph`. | **Low.** Expiry does the cleaning. |
| **Export / import** | doobidoo (JSON, Mem0 import), basic-memory (plain Markdown files), Letta (git), Engram (git sync). | **Low to medium.** Out of scope in v1. With mandatory expiry, losing the store hurts less, but there is no backup if the D1 database is deleted. |

### 3.2 Things wishbox has that few or none have

| wishbox feature | Who else | Verdict |
|---|---|---|
| **Mandatory per-memory expiry with hard deletion** (30-day default, 1-year cap, daily job) | None makes it mandatory. Mem0's `expiration_date` is optional and only hides. doobidoo's decay and forgetting are opt-in. Engram's `review_after` only flags. Cognee says it never expires. | **Genuine differentiator.** It delivers the "never grows into a pile" goal. The **1-year cap with no way to extend** is the one part that may be over-strict; see 3.1. |
| **Trigger word only; the AI must not use the tools otherwise** | None. All the others want proactive use. | **Differentiator, with a cost.** See 3.3. |
| **Avoiding the word "memory" toward the AI** | None. The official server's prompt even says "Always refer to your knowledge graph as your 'memory'". | Cheap, and consistent with the trigger design. Keep it. |
| **Self-hosted remote server on a free serverless plan, one Deploy button, OAuth** | Remote OAuth exists only as hosted products (Mem0, Supermemory on Workers, basic-memory Cloud) or as self-hosted servers you run and expose yourself (doobidoo, Cognee). None is a free one-click deploy. | **Genuine differentiator**, and the core reason wishbox exists. |
| **Email allowlist with several private users, GitHub + Google, the same email merged across providers** | Multi-user: Cognee, doobidoo (OAuth), and the hosted products. | **Possible over-design** for "one person's sessions". Google sign-in, cross-provider merging, and "removed email keeps memories until expiry" add surface. They are already built, though, and cheap to keep. Don't extend this area. |
| **`WISHBOX_INSTRUCTIONS` override of server instructions** | No one else surveyed lets the owner replace them through config. basic-memory's text adapts at runtime ("if the user asks you to ask first"). | **Justified.** Trigger reliability is untested (v1 spec, Further Notes), so the override is the tuning knob. |
| **MCP prompts as slash commands** | Supermemory has one prompt (`context`). Others use client-side skills or slash commands instead (Mem0, basic-memory, doobidoo plugins). | Harmless and small. |
| **Browser page to add, list, search and delete (v1.1)** | Common: Mem0 dashboard, OpenMemory, doobidoo, claude-mem, Cognee frontend, basic-memory Cloud, Supermemory app. Engram has a TUI. The official server, chroma and Graphiti have none. | **In line with peers, not over-design.** It is the only way to review what agents saved without an AI. |
| **Per-agent connect guide with a line for each agent's instructions file (v1.1)** | Engram `setup` writes the protocol into instruction files. Mem0 docs have per-client setup. basic-memory has a client table. | In line with peers. The instructions-file line is the same mechanism Engram and Graphiti rely on. |
| **"Another email's id answers like a missing id"; 10 KB / 10-tag limits** | Not described elsewhere. | Small security and hygiene detail. Fine. |

### 3.3 Trigger approaches seen, and wishbox's trigger word

| Approach | Examples | Notes |
|---|---|---|
| **Tool descriptions that push constant use** | OpenMemory (`search_memory` "EVERYTIME the user asks anything"). Supermemory's `add_memory` description. | The most aggressive approach. It makes the AI call memory on every turn and collides with the client's own memory. This is exactly what wishbox avoids. |
| **Server `instructions` with a proactive policy** | basic-memory (search on a new topic; "save-and-tell", or ask first if the user says so). Supermemory ("even if they do not mention Supermemory by name"). Graphiti's instructions are descriptive only. | Reaches every client that reads `instructions`. Some agents don't, which is why wishbox v1.1 adds instructions-file lines. |
| **User-pasted rules / instruction files** | Official server (sample claude.ai Project prompt). Graphiti (`cursor_rules.md`). Engram (`engram setup` writes a "MUST follow without waiting for activation" protocol into agent instruction files). | wishbox v1.1 uses this channel too, but to *restrict* use, not to push it. |
| **Client lifecycle hooks: automatic capture and injection** | Mem0 plugin (9 Claude Code hook events; recall on the first prompt). claude-mem (observer agent). doobidoo (SessionStart / UserPromptSubmit / Stop / SessionEnd). Cognee (capture every turn, inject on prompt submit). basic-memory (SessionStart, PreCompact). Letta (dreaming inside its own harness). | The most popular projects by stars (claude-mem 123k) are hook-based and need no user action. They depend on the client: mostly Claude Code and Codex. None of them works in claude.ai or Claude Desktop, which wishbox targets. |
| **Explicit user commands** | Slash commands and skills: `/mem0:remember`, `/mem0:search`, `/basic-memory:remember`, doobidoo `remember-session`, Letta `/remember`, `cognee-forget`. claude-mem's `save_memory` tool. | Always offered **beside** automatic use, never as the only path. |
| **No policy at all** | chroma-mcp | Generic database. |

**How wishbox compares:**
- wishbox is the only one surveyed where an explicit natural-language word (`wishbox save/list/search/delete`) is the *sole* trigger, and where the instructions forbid use otherwise.
- **Strengths:**
  - No collision with the client's own memory, the problem the official server's prompt makes worse by calling its graph "memory".
  - Nothing is saved that the user didn't ask for, so there is no junk and no privacy surprise.
  - It works the same in every client, including claude.ai and Claude Desktop, where hooks don't exist.
  - It is predictable, which suits a shared store that expires.
- **Costs:**
  - **Recall is never automatic.** The problem statement says what one session learns "is lost to the next". With wishbox the next session finds it only if the user remembers to type `wishbox search`. Every popular peer solves recall automatically, by hook or instruction, even where saving stays explicit (Mem0's first-prompt recall, basic-memory's search-on-new-topic).
  - The restriction is prompt-level only. Whether models honour "only when the message starts with wishbox", and whether they still call it after "remember this", is unverified. The v1 spec already flags this for a hand check.
- **Cheap middle ground seen in peers** (no new tools needed): offer an *opt-in* instruction variant through `WISHBOX_INSTRUCTIONS`, or a line in the v1.1 instructions-file snippet, that lets the agent run `wishbox_search` on its own at the start of a task, while saving stays explicit. That is basic-memory's "search first, save on request" split, without hooks.

---

## 4. Could not confirm

- The hosted Mem0 MCP server's own tool descriptions and server instructions: the server is hosted, and the old `mem0ai/mem0-mcp` repo is archived. Only the docs' tool table and "decide for itself" wording were checked.
- Zep's commercial MCP server: not checked. Only the open-source Graphiti MCP server was covered.
- claude-mem: the MCP transport (local stdio vs HTTP) and any retention or pruning setting. The README mentions neither.
- Letta: archival or recall search inside Letta Code. The memory page doesn't cover it.
- Popularity: stars for `modelcontextprotocol/servers`, `getzep/graphiti`, `topoteretes/cognee` and `supermemoryai/supermemory` count whole repos, not just the MCP memory part.
- Graphiti's and Cognee's exact search algorithms beyond "semantic and hybrid" / "retrievers" (the README level).
