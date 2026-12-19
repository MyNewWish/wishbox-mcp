# Coding standards

One style for the whole project: the Worker, its pages and the MCP server. Code review checks these rules. Where a rule says "never", there is no exception unless the rule lists one.

## 1. Vocabulary

Use only the terms in `GLOSSARY.md` in identifiers, comments, page text and tickets. Tools, instructions and page text never call wishbox "memory" toward the AI (users' docs may).

## 2. Names

### Casing

| Kind | Style | Example |
|---|---|---|
| Types, interfaces, classes | PascalCase noun | `ConsentDescription`, `SignInProviderError` |
| Functions, methods | camelCase, starts with a verb | `readCookieKey`, `fetchEmail` |
| Variables, fields, parameters | camelCase noun | `savedAt`, `clientId` |
| Module-level constant values | SCREAMING_SNAKE | `SIGN_IN_PROVIDERS`, `SERVER_INFO` |
| String values of enums and codes | lower snake_case | `"access_denied"` |
| Files | kebab-case, one concept per file | `cookie-key.ts` |
| MCP tool names | `wishbox_<verb>`, so clients without prefixes still tell them apart | `wishbox_save` |

Names from an outside protocol keep their original spelling (`readOnlyHint` in MCP annotations, `client_id` in OAuth requests). Convert them at the edge; they never spread inward.

### Ids

- An id has a readable prefix and is a branded type named `<Entity>Id` when it is passed between modules.

### Booleans

A boolean reads as a yes/no question and starts with one of `is`, `has`, `can`, `needs`, `allows`, `should`: `isVerified`, `isLoopback`. Never a bare adjective such as `verified`, `secret` or `optional`.

### Units

- Times are epoch milliseconds inside the Worker and end in `At`: `savedAt`, `expiresAt`. MCP answers give them as UTC ISO 8601 text.
- Durations end in their unit: `Ms` by default. A whole user-facing unit is spelled out (`retentionDays`).
- Sizes end in `Bytes`: `textBytes`, `maxBytes`.
- URLs end in `Url`: `callbackUrl`, `redirectUrl`.
- Counts end in `Count`: `deletedCount`.

### Collections

- Arrays are plural: `tags`, `clientIds`.
- Maps keyed by id are `<thing>By<Key>`: `namesByProvider`.
- Lists of allowed string values are `as const` arrays named in plural SCREAMING_SNAKE, with the type derived from them: `SIGN_IN_PROVIDERS` and `SignInProvider = (typeof SIGN_IN_PROVIDERS)[number]`. Never write the same list twice.

### Type suffixes

Each suffix means one thing. Don't invent others such as `Info`, `Data` or `DTO`.

| Suffix | Meaning |
|---|---|
| *(none)* | The entity as a caller may see it. |
| `Summary` | One item in a list answer, without its long fields. |
| `Detail` | The answer for one entity in full. |
| `Input` | What a caller sends to create or change something: `ConnectInput`. |
| `Context` | Values handed to a handler: `ToolContext`. |
| `Schema` | A Zod schema value. Its type is `z.output<typeof xSchema>`. |
| `Row` | A D1 row exactly as stored (snake_case columns). Never sent to a client. |

## 3. Shapes

- Use `interface` for object shapes and `type` for unions, aliases and mapped types.
- **Outputs** (entities, tool answers) always have every key. A missing value is `null`, never an optional `?`.
- **Inputs** (form posts, tool inputs) use `?` for values a caller may leave out, never `| null`.
- If the same three or more fields appear together in two places, give them a name and reuse it.
- A response that is the same shape as another reuses it. Never redefine it.
- Constructors and functions with more than one optional setting take an options object, never positional booleans.

## 4. MCP and pages

- Tool names, tool descriptions and server instructions say "the wishbox", never "memory".
- A refusal the AI can act on is a tool error with a plain-words message naming the limit, not a protocol error.
- Every read, search and delete is limited to the caller's email. Another email's id answers exactly like a missing one.
- Pages are server-rendered HTML with no script. One exception: the root page's copy buttons use a tiny optional script, allowed by its CSP hash; the text stays selectable without it. Every string from outside (a client's name, an email) goes through `escapeHtml`.

## 5. Comments and docs

- Every export has a one-sentence JSDoc saying what it is or why it exists, in plain words.
- Comments explain *why*, not *what* the next line does.
- Link the source of any number that comes from an outside service's rules in a comment.

## 6. Modules

- Named exports only, no default exports, except where a tool requires one: the Worker entry (`worker/index.ts`), the Vitest config, and module declarations for bundled files (`*.sql`).
- `import type` for imports used only as types.
- No barrel re-exports except one `index.ts` per package.
- A file that changes for two unrelated reasons is split.

## 7. License header

Every source file starts with this header, before anything else (a shebang line, when there is one, stays first):

```ts
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 MyNewWish LLC <https://mynewwish.com>
```

- "Source file" means every file we write that runs or builds: `.ts`, `.js`, `.mjs`, `.sql` (migrations) and config written as code (`vitest.config.ts`). Use the file type's comment syntax (`--` in SQL).
- Not: JSON, Markdown, lock files, generated files, or files copied in under another license (those keep their own header).
- The year is the year the file was first written; never update it in bulk.
- A check in `npm run lint` fails the build when a source file lacks the header.
