# Example: `/ship-notes v1.4.2` output

Sanitized example for a fictional `v1.4.2` tag on a hypothetical mobile-app. Real names/tickets redacted; format unchanged. Wall-clock ~14 seconds, ~$0.06 per run on Sonnet 4.6.

Previous tag: `v1.4.1` (2026-05-09). Tag diff: 18 commits, 4 Linear issues closed.

---

# v1.4.2 — 2026-05-16

## ✨ New
- Deep links from email and Slack now open straight into the right tab — no more bouncing through the App Store. ([XYZ-58](https://linear.app))

## 🐛 Fixed
- Fixed a crash on cold-start when the push notification token wasn't ready yet. Affected ~3% of sessions on iOS 18. ([XYZ-61](https://linear.app))
- The "Forgot password" link on the login screen now actually sends the email. ([XYZ-63](https://linear.app))
- Pull-to-refresh on the home feed no longer double-loads when you scroll while it's refreshing. ([XYZ-64](https://linear.app))

## 🔧 Under the hood
- Auth flow now uses Supabase's PKCE handoff — same UX, more secure.
- Bumped React Native to 0.76.3 and updated 11 transitive dependencies.
- Cut cold-start time by ~180ms on iPhone 13 and older by deferring 3 Sentry initializations.

---

## What it pulled

- `git log v1.4.1..v1.4.2` → 18 commits
- 4 Linear issues closed between 2026-05-09 and 2026-05-16 in team `XYZ`
- 2 commit bodies with explicit `RELEASE_NOTE:` lines → used verbatim

## What it skipped

- 5 chore commits (lint, format, type fixes)
- 3 docs commits (README + CONTRIBUTING)
- 2 test-only commits
