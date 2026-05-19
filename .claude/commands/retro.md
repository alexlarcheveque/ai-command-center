---
description: Weekly retro from the last 7 daily notes + closed Linear issues
mcp: [linear, github]
model: claude-opus-4-7
argument-hint: "week-of-YYYY-MM-DD (Monday of the week)"
---

Generate a weekly retro covering the 7 days starting from $ARGUMENTS (a Monday).

## Inputs

1. The 7 daily notes from `vault/daily/` covering Mon→Sun.
2. Linear MCP query: issues closed in that date range, scoped to the user.
3. `git log --since=$ARGUMENTS --until=$ARGUMENTS+7days --author="$(git config user.email)" --pretty=format:"%h %s"` across every repo.

## Output

Write to `vault/retros/{{argument}}.md`. Structure:

- **What shipped** — grouped by project/repo. Bullets reference Linear issue IDs.
- **What stalled** — issues still in-progress that were in-progress at the start of the week. One sentence each on why.
- **What I avoided** — *infer this section*. Look at what came up in daily notes but never got a closing action. This is the section you weren't asked for but matters most.
- **Numbers** — commits, PRs merged, issues closed, days with no daily note.

Rules:
- Don't editorialize. State what happened.
- "What I avoided" is the only inferential section — be specific, name the thing, not a vague pattern.
- If a day's note is missing, list the date under a `Missing notes` footnote — don't try to reconstruct.
