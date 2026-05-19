# Example: `/standup` output

Sanitized example showing what `/standup` produces when wired to git + Linear MCP. Real names/tickets redacted; format and shape are unchanged. Wall-clock ~11 seconds, ~$0.04 per run on Sonnet 4.6.

---

## Standup

**Yesterday**
- **web-app** — Shipped competitor-feed config + a deep-link from the Ideas page ([ABC-204](https://linear.app)). 8 commits.
- **mobile-app** — Wired Supabase auth callback for iOS deep links ([XYZ-58](https://linear.app)). 3 commits.
- **shared-toolkit** — Bumped the QA helper to use Sonnet 4.6 in the fix loop. 1 commit.

**Today**
- Cut `v1.4.2` for **mobile-app** — auth-callback fix + the two crash reports from yesterday.
- Record a video walkthrough of this week's work.
- Finish the `/inbox` slash command — Linear MCP wiring is done, Gmail scope still pending.

**Blocked / waiting on**
- App-store review for **mobile-app** build 14 — submitted Tuesday, ETA today.

---

## What it pulled

- `git log --since="24 hours ago"` across 3 repos → 12 commits, 1 author
- Linear MCP, team=ABC, status=in_progress, assignee=me → 4 issues
- Yesterday's daily note → carried "app-store review" forward as still-blocked

## What it skipped

- 7 dependabot commits across the 3 repos (filtered by author)
- 2 in-progress Linear issues with no movement this week (still listed, but not in "Today")
