---
type: positioning
last_updated: 2026-05-17
---

# Project positioning

A solo developer (or small team) shipping software in regular rhythms — daily commits, weekly retros, tagged releases — who wants their AI tools wired to their actual git history and ticket system rather than guessing from folder names. The four commands in this preset (`/standup`, `/retro`, `/ship-notes`, `/docs-sync`) all read from `git log` + Linear MCP, so the notes that get written describe what actually happened.

**Audience:** developers who already write code and keep a daily/weekly/release cadence.

**Anti-audience:** teams without ticket tracking, or solo builders who don't keep a regular shipping rhythm — the commands assume both.

**Cadence:** daily standup, weekly retro on Monday, release notes whenever you cut a tag.
