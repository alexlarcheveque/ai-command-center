# Reference organizations

Each subdirectory here is a **fully-organized `dashboard.json`** — someone else's answer to the question "how should I group my AI tools?" Useful as inspiration, as a starting point, or as a benchmark for what a filled-in dashboard looks like.

These are **not** the recommended path for a new cloner. The recommended path is `npm run scan` against your own machine, then organize what you actually have. Presets are reference orgs, not defaults.

## Load a preset

```bash
npm run preset dev-rituals
```

This copies (only files that exist in the preset are copied):

- `examples/<preset>/dashboard.json` → `./dashboard.json`
- `examples/<preset>/positioning.md` → `./vault/positioning.md`
- `examples/<preset>/vault-overlay/**` → `./vault/**` *(merged in, overwrites on conflict)*

…then triggers `/dashboard-rebuild` so `index.html` reflects the new config. **Loading a preset overwrites your `dashboard.json`** — save your own work first.

To reset to the empty starter:

```bash
npm run preset starter
```

## Available presets

- **`starter/`** — Empty starter. 3 placeholder departments, 1 "Getting started" card pointing at the README. The reset target.
- **`dev-rituals/`** — Solo dev / small team. 3 departments (Operations / Releases / Meta) wrapping the four MCP-backed commands (`/standup`, `/retro`, `/ship-notes`, `/docs-sync`) and the Linear + GitHub MCP servers they depend on. 8 cards.
- **`channel-os/`** — YouTube channel OS. 7 departments (Research / Writing / Production / Editing / Design / Publishing / Growth) across the full lifecycle of shipping long-form video. 52 cards. Includes a `vault-overlay/` with hook bank, retention template, OBS scenes, editing rules.

## Building your own preset

A preset is a directory under `examples/<name>/` containing:

```
examples/<name>/
├── dashboard.json          ← required: departments + roster
├── positioning.md          ← optional: one-paragraph source of truth
├── vault-overlay/          ← optional: markdown files merged into vault/ when loaded
│   └── ...
└── output-samples/         ← optional: example outputs from running the commands
    └── ...
```

The simplest way to start one: `npm run scan -- --write` against a machine that has the right tools installed, organize the resulting `dashboard.scanned.json` by hand, save as `examples/<name>/dashboard.json`. Add a one-paragraph `positioning.md` describing the audience the preset is for. Open a PR — or keep it local.
