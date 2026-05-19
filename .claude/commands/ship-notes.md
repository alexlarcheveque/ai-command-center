---
description: Release notes from a tag diff + Linear issues closed since previous tag
mcp: [linear, github]
model: claude-opus-4-7
argument-hint: "vX.Y.Z (the new tag)"
---

Generate user-facing release notes for the tag $ARGUMENTS.

## Inputs

1. `git describe --tags --abbrev=0 $ARGUMENTS^` → the previous tag.
2. `git log <prev_tag>..$ARGUMENTS --pretty=format:"%s"` → all commit messages.
3. Linear MCP query: issues closed between the two tag dates.
4. Any commit message body that contains `RELEASE_NOTE:` lines → use those verbatim.

## Output

Write to `vault/releases/$ARGUMENTS.md`. Structure:

```
# $ARGUMENTS — {{today}}

## ✨ New
- One bullet per user-visible feature. Links to Linear issue if exists.

## 🐛 Fixed
- One bullet per bug fix that a user would have noticed.

## 🔧 Under the hood
- Group: perf, refactor, deps. One summary line per group, not per commit.

## ⚠️ Breaking
- Only if true. If empty, omit the section entirely.
```

Rules:
- Write for users, not for engineers. "Faster export" beats "switched to streaming JSON parser."
- Skip every commit that's pure chore/test/docs unless it's a docs-shipping feature.
- Never make up issue IDs. If a commit has no Linear link, infer the category from the message and list it under the appropriate section without a link.
