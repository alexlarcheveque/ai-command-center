# Agentic OS — one dashboard for every AI tool you have

You already have skills installed under `~/.claude/skills/`, slash commands scattered across projects, MCP servers configured in `mcp.json`, and gstack tools and agents you can't remember the names of. This repo is one place to **organize them by theme** and **run them with one click** — bring your own skills, define your own departments.

> **Inventory** what's installed → **group** by theme → **run** from one dashboard.

## 60-second tour

```bash
git clone https://github.com/yourname/agentic-os.git
cd agentic-os
npm install
npm run scan                   # inventories + auto-organizes into dashboard.scanned.json
```

The scanner walks four sources — slash commands (project + user), every skill in `~/.claude/skills/`, every MCP in `mcp.json` and `~/.claude.json` — and asks Claude to group everything into 4–8 thematic departments. Output goes to `dashboard.scanned.json`. Takes about 20 seconds and costs a few cents per scan.

Open the file. The departments and assignments are a **first draft** — Claude proposes, you decide. Rename departments, merge them, split them, move items between buckets, delete what you don't want on your dashboard. The structure is yours to shape.

Save as `dashboard.json`:

```bash
mv dashboard.scanned.json dashboard.json
npm run bridge                 # serves http://localhost:7778
```

Open the URL. Click any card → fills in placeholders → ▶ Run → bridge spawns `claude -p`, output goes to `bridge.log.jsonl`. Same `index.html` opened without the bridge still works in read-only/showcase mode.

> If you'd rather organize by hand from a flat list, `npm run scan -- --unsorted` skips the AI pass and dumps everything into one bucket.

## What the dashboard actually is

`dashboard.json` is the source of truth. Two things:

- **`departments`** — your top-level themes. Three are enough; ten if your stack is sprawling. Each has a `title`, `role` (one-line description), and `color`.
- **`roster`** — every card on the dashboard. Each card has a `type` (`command` / `skill` / `mcp` / `workflow` / `knowledge` / `agent` / `infra`), a `department` it belongs to, and a `body` + optional `template` that the bridge runs.

The `bridge.ts` (~460 lines) makes cards runnable and logs every invocation. `index.html` (~2000 lines, domain-agnostic) is regenerated from `dashboard.json` whenever you click **/dashboard-rebuild**. The four `.md` files in `.claude/commands/` (`standup`, `retro`, `ship-notes`, `docs-sync`) are universal scaffolding — Claude Code picks them up natively when you `cd` into this repo, but they only appear on your dashboard if you add them to your roster.

## Reference orgs in `examples/`

Three preset configurations you can load with `npm run preset <name>`:

- **`channel-os/`** — a 7-department YouTube channel OS (research / writing / production / editing / design / publishing / growth), 52 cards. The maximalist example.
- **`dev-rituals/`** — a 3-department solo-dev OS (operations / releases / meta) wrapping `/standup`, `/retro`, `/ship-notes`, `/docs-sync`. Good if your job has a git-log + tickets shape.
- **`starter/`** — the empty starter (3 placeholder departments, 1 "Getting started" card). Reset target.

Loading a preset overwrites your `dashboard.json` and `vault/positioning.md`. Save your own work first.

## Authoring your own cards

Two ways to put a card on the dashboard:

**Slash command with a `.md` file.** Drop a file at `.claude/commands/<name>.md` with frontmatter:

```yaml
---
description: one-liner shown as the card's subtitle
mcp: [github, linear]
model: claude-opus-4-7
---

Body of the prompt. Use $ARGUMENTS for user-supplied input.
```

Then declare it in `dashboard.json`'s roster pointing to the file:

```json
{ "name": "/my-command", "type": "command", "department": "operations", "sub": "...", "file": ".claude/commands/my-command.md" }
```

**Everything else (MCPs, workflows, knowledge files, agents) — declare inline.** No file needed:

```json
{ "name": "Linear MCP", "type": "mcp", "department": "operations", "sub": "Read-only, team-scoped", "body": "...", "file": "mcp.json" }
```

Click **/dashboard-rebuild** after edits and the cards appear.

## Optional: live bridge mode

```bash
npm install
npm run bridge        # serves http://localhost:7778
```

What the bridge adds beyond static HTML:

- A `live` pill in the topbar
- ▶ Run button on every command modal — clicking spawns `claude -p` with the prompt body
- Last-run pill on each card (`ran 2h ago · $0.04 · 11.3s`)
- `/dashboard-rebuild` works — POST to `/api/rebuild-dashboard` regenerates `index.html` from `dashboard.json`
- `npm run preset <name>` works — same thing, scripted

`index.html` opened directly (no bridge) still renders the dashboard in read-only mode.

## MCP setup

The starter `mcp.json` wires four servers: Linear, GitHub, filesystem (sandboxed to `./vault`), and Obsidian. Configure them in `.env`:

```bash
cp .env.example .env                  # paste Linear + GitHub tokens
```

Register them with Claude Code so the commands can call them:

```bash
claude mcp add-from-file mcp.json
```

(If your Claude Code version uses different syntax, fall back to `claude mcp --help`.)

Pitfalls:

1. **Linear MCP defaults to your entire workspace.** Scope to a team via `LINEAR_TEAM_KEY` in `.env` or you'll pay for 600 tickets of context per run.
2. **Don't commit `.claude/local/`.** That's session-specific. Already gitignored.

## Repo layout

```
.
├── README.md
├── CLAUDE.md                ← auto-maintained by /docs-sync
├── dashboard.json           ← YOUR roster. The only file you edit to make this yours.
├── index.html               ← interactive dashboard (regenerated from dashboard.json)
├── bridge.ts                ← local Node bridge — makes cards clickable, ~460 lines
├── scripts/
│   ├── scan.ts              ← inventories your machine into a draft dashboard.json
│   └── preset.ts            ← swaps in one of the reference orgs from examples/
├── .claude/
│   ├── commands/            ← 4 universal slash commands (always available to Claude Code)
│   └── settings.json
├── vault/
│   ├── positioning.md       ← one-paragraph source of truth for what your OS is
│   └── daily/  retros/  areas/  projects/   ← empty Obsidian skeleton
├── mcp.json                 ← linear + github + filesystem + obsidian MCP config
├── .env.example
└── examples/                ← reference orgs you can load with `npm run preset <name>`
    ├── starter/            ← the empty starter (reset target)
    ├── dev-rituals/         ← solo-dev OS (3 departments, 8 cards)
    └── channel-os/          ← YouTube channel OS (7 departments, 52 cards)
```

## Credit

The Obsidian vault skeleton is lifted from [Chase AI's](https://www.youtube.com/@chaseaicodes) command-center video. The scan-and-organize layer, MCP wiring, bridge, and dashboard renderer are this repo's contribution.
