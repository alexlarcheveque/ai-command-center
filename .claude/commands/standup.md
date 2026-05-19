---
description: Generate today's daily standup from git log + Linear MCP
mcp: [linear, github]
model: claude-opus-4-7
---

Write today's standup into the active daily note. Use only the tools below — do not invent activity.

## Inputs

1. `git log --since="24 hours ago" --pretty=format:"%h %s (%an)"` across every repo in the parent directory of this vault.
2. Linear MCP query: my in-progress issues, scoped to my user, in the team I'm currently working in.
3. Yesterday's daily note (`vault/daily/{{yesterday}}.md`) if it exists — for continuity on multi-day work.

## Output

Append to the current daily note under a `## Standup` heading. Structure:

- **Yesterday** — what shipped, by repo. One bullet per repo with non-trivial activity.
- **Today** — at most 3 items, each tied to a Linear issue ID.
- **Blocked / waiting on** — only if real.

Rules:
- No filler. If nothing shipped in a repo, omit it.
- Linear issue IDs render as `[ENG-123](https://linear.app/...)` links.
- Never include commits authored by anyone other than the current user.
- If `git log` returns zero commits across all repos, write one line: `Light commit day — see Linear for in-progress work.`
