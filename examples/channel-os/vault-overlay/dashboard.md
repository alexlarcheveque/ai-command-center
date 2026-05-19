# 🧠 Command Center

Forked from [Chase AI](https://www.youtube.com/@chaseaicodes)'s Obsidian setup, plus `.claude/commands/` for slash-command routing.

## Today

```dataview
TABLE WITHOUT ID file.link AS "Note", file.mtime AS "Last touched"
FROM "daily"
SORT file.mtime DESC
LIMIT 1
```

## Quick actions

- `/standup` — write today's daily note from git log + Linear
- `/retro week-of-2026-05-11` — weekly retro from the last 7 daily notes
- `/ship-notes v1.4.2` — release notes from a tag diff
- `/inbox` — sweep Gmail + Linear into a triage list
- `/idea` — quick-capture a loose thought

## This week

```dataview
LIST FROM "daily"
WHERE file.cday >= date(today) - dur(7 days)
SORT file.cday DESC
```

## Areas

- [[areas/engineering]]
- [[areas/content]]
- [[areas/business]]

## Open projects

```dataview
LIST FROM "projects"
WHERE status != "done"
SORT file.mtime DESC
```
