# Example: `/retro week-of-2026-05-11` output

Sanitized example showing what `/retro` produces. Real names/tickets redacted; format unchanged. Wall-clock ~31 seconds, ~$0.18 per run on Sonnet 4.6.

---

# Retro — Week of 2026-05-11

## What shipped

**web-app**
- Daily-report bridge writes idea sidecars and surfaces them in the Ideas timeline ([ABC-198](https://linear.app))
- Competitors page deep-link from Ideas tab ([ABC-204](https://linear.app))
- 7-day competitor uploads section ([ABC-201](https://linear.app))

**mobile-app**
- Supabase auth-callback flow for iOS deep links ([XYZ-58](https://linear.app))
- Crash fix on cold-start when push token is nil ([XYZ-61](https://linear.app))

**shared-toolkit**
- QA helper switched to Sonnet 4.6 in the fix loop — 2.3× faster, same quality
- Design-review helper now diffs before/after screenshots in the PR comment

## What stalled

- **`/inbox` slash command** ([ABC-210](https://linear.app)) — Linear scope is done, but Gmail OAuth flow keeps hitting the read-only consent screen. Stalled 4 days.
- **Side-project public beta** ([DEF-12](https://linear.app)) — Waiting on TestFlight review since Monday.

## What I avoided

- **Writing the v1.4.0 retrospective for mobile-app.** It shipped 9 days ago, you mentioned it Tuesday and Thursday, never opened the doc. If this is going to stay this hard, drop the retros and add a section to `/ship-notes` instead.
- **The CLAUDE.md cleanup in web-app.** Three TODO comments older than the file's last meaningful commit.

## Numbers

- 47 commits across 3 repos
- 6 PRs merged (avg 1.4 days open)
- 5 Linear issues closed, 3 opened
- 0 days with no daily note (7-for-7 streak)
