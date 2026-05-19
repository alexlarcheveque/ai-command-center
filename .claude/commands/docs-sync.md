---
description: Rewrite README.md and CLAUDE.md so they match the current state of .claude/commands/, mcp.json, and the vault.
department: publishing
type: command
mcp: [filesystem]
model: claude-opus-4-7
argument-hint: "scope (default 'all') · dry-run true|false"
---

# /docs-sync

The docs follow the commands, never the other way around. When a command file changes — new template, new MCP dependency, renamed argument — this command makes the scaffolding catch up.

## Inputs

1. Every `.md` file under `.claude/commands/` — read frontmatter (`description`, `mcp`, `model`, `argument-hint`) and the body.
2. `mcp.json` — list of MCP servers, their commands, env vars they need.
3. `.env.example` — required environment variables.
4. `vault/positioning.md` — channel positioning statement (if it exists).
5. The current `README.md` and `CLAUDE.md` — to preserve hand-written sections.

## What to rewrite

### README.md

- **Command list** — auto-generate a table of every command in `.claude/commands/` with name, description, MCP deps, model.
- **Setup section** — derive the `claude mcp add` lines from `mcp.json`. Derive the `.env` paste lines from `.env.example`.
- **Examples** — link to every file under `_examples/` with a one-line description.
- **What this channel is** — copy from `vault/positioning.md` if it exists, otherwise leave the existing paragraph alone.

### CLAUDE.md

- **Available slash commands** — one-line summary per command, with the MCPs each needs.
- **MCP servers configured** — list every MCP in `mcp.json` with its scope (read/write/scoped-to-team).
- **Conventions** — preserve any sections under `<!-- preserve -->` ... `<!-- /preserve -->` HTML comments unchanged. Rewrite everything else from the source of truth.

## Output

Two writes:

1. `README.md` (overwrite).
2. `CLAUDE.md` (overwrite, preserving `<!-- preserve -->` blocks verbatim).

## Rules

- **Never delete a user-authored section.** If you find prose in README.md that doesn't correspond to any auto-generated source, keep it under a `## Notes` heading at the bottom.
- **Argument: `$ARGUMENTS`** — if it contains `dry-run` or `true`, do not write — print the diff to stdout instead and exit.
- **Argument: `scope`** — if `scope=commands-only`, only update the command list section. If `scope=mcps-only`, only update MCP sections. Default is `all`.
- **Commit the result** — after writing, stage the changes with `git add README.md CLAUDE.md` and create a commit: `docs: sync from .claude/commands/ (auto-run by /docs-sync)`.
- **Don't run in CI** — this command writes to disk and commits. Refuse if `$CI` environment variable is set.

## Why this exists

As you evolve the commands, the README and CLAUDE.md drift. A reader who clones the repo trusts those files. `/docs-sync` makes the drift impossible: the docs are a derived artifact, not an authored one.

This command is paired with the `Docs auto-sync` workflow (an fswatch on `.claude/commands/` that fires `/docs-sync` in dry-run mode and posts the diff to the bridge log).
