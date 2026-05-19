# Project conventions

> This file is auto-maintained by `/docs-sync`. Sections under `<!-- preserve -->` blocks are kept verbatim; everything else is regenerated from the source of truth (`.claude/commands/`, `mcp.json`, `vault/positioning.md`).

## Positioning

*Replace via `vault/positioning.md` — this section is regenerated from there by `/docs-sync`.*

## Available slash commands

| Command | Description | MCPs |
|---|---|---|
| `/standup` | git log + Linear → daily note | github, linear |
| `/retro` | Last 7 daily notes → weekly retro | github, linear |
| `/ship-notes` | Tag diff + Linear → release notes | github, linear |
| `/docs-sync` | Rewrite README + this file from current state | filesystem |
| `/dashboard-rebuild` | Rescan filesystem → regenerate dashboard data | *(bridge-routed, no LLM)* |

*Auto-generated from `.claude/commands/*.md` frontmatter + `dashboard.json` roster.*

## MCP servers configured

- **linear** — read-only, scoped to a single team via `LINEAR_TEAM_KEY`
- **github** — read-only PAT
- **filesystem** — sandboxed to `./vault`
- **obsidian-vault** — Obsidian-aware (wikilinks, frontmatter, dataview); read + append only

*Auto-generated from `mcp.json`.*

<!-- preserve -->
## Conventions (hand-written, do not auto-rewrite)

- Every command is markdown-only. Logic lives in MCP servers, not in templates.
- Templates start with: `Act autonomously. Do not ask for confirmation. Do not use AskUserQuestion.`
- Templates use `{placeholder}` markers for personalization. Default values go after `_or_` (e.g. `{week_or_blank}`).
- The dashboard at `index.html` is the entry point. Click a card, fill the placeholders, hit Run.
- The bridge (`bridge.ts`) is local-only. No telemetry. No cloud calls except the underlying `claude -p` invocation.
- "AGENT" cards on the dashboard describe model selection — they're never the *thing* you run, only the *thing* a command runs through.
- This repo ships as a **starter**. The 700 lines of `bridge.ts` + `index.html` are domain-agnostic; the ~50 lines of `dashboard.json` are the only thing you edit to fork it for a different domain. See `examples/` for preset configs.
<!-- /preserve -->
