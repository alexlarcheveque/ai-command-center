#!/usr/bin/env tsx
// preset loader — copies examples/<name>/ contents into root config, triggers a rebuild.
//
// Usage:   npm run preset <name>
//          npm run preset starter            (reset to the neutral starter)
//          npm run preset --list             (show available presets)
//
// What it copies (only files that exist in the preset are copied):
//   examples/<name>/dashboard.json     → ./dashboard.json
//   examples/<name>/positioning.md     → ./vault/positioning.md
//   examples/<name>/vault-overlay/**   → ./vault/**            (merged, overwrites on conflict)
//
// After copying, POSTs to the running bridge's /api/rebuild-dashboard. If the bridge
// isn't running, prints a hint and exits 0 — the rebuild will happen on next start.

import { existsSync, readdirSync, statSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLES = join(ROOT, 'examples');
const PORT = process.env.PORT || '7778';

const arg = process.argv[2];

if (!arg || arg === '--list' || arg === '-l') {
  const names = readdirSync(EXAMPLES, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  console.log('Available presets:');
  for (const n of names) console.log(`  - ${n}`);
  console.log('\nUsage: npm run preset <name>');
  process.exit(0);
}

const presetDir = join(EXAMPLES, arg);
if (!existsSync(presetDir) || !statSync(presetDir).isDirectory()) {
  console.error(`✗ Preset not found: examples/${arg}/`);
  console.error(`  Run \`npm run preset --list\` to see available presets.`);
  process.exit(1);
}

let copied = 0;

// 1. dashboard.json (required)
const presetDashboard = join(presetDir, 'dashboard.json');
if (existsSync(presetDashboard)) {
  copyFileSync(presetDashboard, join(ROOT, 'dashboard.json'));
  console.log(`✓ dashboard.json ← examples/${arg}/dashboard.json`);
  copied++;
} else {
  console.error(`✗ examples/${arg}/dashboard.json is missing — every preset needs one.`);
  process.exit(1);
}

// 2. positioning.md (optional)
const presetPositioning = join(presetDir, 'positioning.md');
if (existsSync(presetPositioning)) {
  mkdirSync(join(ROOT, 'vault'), { recursive: true });
  copyFileSync(presetPositioning, join(ROOT, 'vault', 'positioning.md'));
  console.log(`✓ vault/positioning.md ← examples/${arg}/positioning.md`);
  copied++;
}

// 3. vault-overlay/** (optional, recursive merge)
const overlay = join(presetDir, 'vault-overlay');
if (existsSync(overlay)) {
  let overlayFiles = 0;
  const walk = (src: string, dest: string) => {
    mkdirSync(dest, { recursive: true });
    for (const entry of readdirSync(src, { withFileTypes: true })) {
      const s = join(src, entry.name);
      const d = join(dest, entry.name);
      if (entry.isDirectory()) walk(s, d);
      else {
        copyFileSync(s, d);
        overlayFiles++;
      }
    }
  };
  walk(overlay, join(ROOT, 'vault'));
  console.log(`✓ vault/ ← examples/${arg}/vault-overlay/ (${overlayFiles} files)`);
  copied++;
}

// 4. Trigger rebuild (best-effort)
try {
  const res = await fetch(`http://localhost:${PORT}/api/rebuild-dashboard`, { method: 'POST' });
  if (res.ok) {
    const body = (await res.json()) as { departments: number; items: number };
    console.log(`✓ /dashboard-rebuild → ${body.departments} departments, ${body.items} cards`);
  } else {
    console.log(`! Bridge responded ${res.status} — rebuild may not have run.`);
  }
} catch {
  console.log(`! Bridge not running at localhost:${PORT}. Start it with \`npm run bridge\` then click /dashboard-rebuild, or it'll auto-pick up the new dashboard.json on next start.`);
}

console.log(`\nPreset "${arg}" loaded (${copied} component${copied === 1 ? '' : 's'}).`);
