#!/usr/bin/env tsx
// scan — inventories the AI tools available on this machine, asks Claude to
// group them into thematic departments, and writes a draft dashboard.json.
//
// Walks four sources:
//   1. ./.claude/commands/*.md             → project-local slash commands
//   2. ~/.claude/commands/*.md             → user-global slash commands
//   3. ~/.claude/skills/*/SKILL.md         → globally installed Claude Code skills
//   4. ./mcp.json + ~/.claude.json         → MCP servers (project-local + ever-connected)
//
// Then calls `claude -p` with the inventory and asks for a 4–8 department
// grouping plus per-item assignments. Output is written to dashboard.scanned.json
// (a starting point — you'll want to edit before `mv`-ing over dashboard.json).
//
// Usage:
//   npm run scan                 # inventory + auto-organize + write to dashboard.scanned.json
//   npm run scan -- --unsorted   # skip the AI call; dump everything into one "unsorted" department
//   npm run scan -- --print      # also echo the JSON to stdout (for piping)
//
// Discovery is best-effort. If something you have isn't picked up, add it to
// dashboard.json by hand — the format is the same.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOME = homedir();
const args = process.argv.slice(2);
const UNSORTED = args.includes('--unsorted');
const PRINT = args.includes('--print');

type RosterItem = {
  name: string;
  type: 'command' | 'skill' | 'mcp';
  department: string;
  sub: string;
  meta?: string[];
  body?: string;
  file?: string;
};

const roster: RosterItem[] = [];
const counts = { commands: 0, skills: 0, mcps: 0 };

// ── 1 & 2. Slash commands (project-local + user-global) ─────────────────────────
function scanCommandsDir(dir: string, scope: 'project' | 'user') {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    if (!entry.endsWith('.md')) continue;
    const fullPath = join(dir, entry);
    const slug = entry.replace(/\.md$/, '');
    const raw = readFileSync(fullPath, 'utf-8');
    const fm = parseFrontmatter(raw);
    roster.push({
      name: `/${slug}`,
      type: 'command',
      department: 'unsorted',
      sub: (fm.description || '').toString().split('\n')[0].slice(0, 120) || `Slash command (${scope})`,
      meta: scope === 'user' ? ['user-global'] : (Array.isArray(fm.mcp) ? fm.mcp : []),
      body: stripFrontmatter(raw).split('\n').slice(0, 3).join(' ').slice(0, 400),
      file: scope === 'project' ? `.claude/commands/${entry}` : `~/.claude/commands/${entry}`,
    });
    counts.commands++;
  }
}
scanCommandsDir(join(ROOT, '.claude', 'commands'), 'project');
scanCommandsDir(join(HOME, '.claude', 'commands'), 'user');

// ── 3. Skills (~/.claude/skills/*/SKILL.md) ────────────────────────────────────
const skillsDir = join(HOME, '.claude', 'skills');
if (existsSync(skillsDir)) {
  for (const entry of readdirSync(skillsDir)) {
    const skillFile = join(skillsDir, entry, 'SKILL.md');
    if (!existsSync(skillFile)) continue;
    if (entry.startsWith('.')) continue;
    const raw = readFileSync(skillFile, 'utf-8');
    const fm = parseFrontmatter(raw);
    const description = (fm.description || '').toString().replace(/\s+/g, ' ').trim();
    roster.push({
      name: `/${fm.name || entry}`,
      type: 'skill',
      department: 'unsorted',
      sub: description.split('. ')[0].slice(0, 140) || 'Skill',
      meta: fm.version ? [`v${fm.version}`] : [],
      body: description.slice(0, 400),
      file: `~/.claude/skills/${entry}/SKILL.md`,
    });
    counts.skills++;
  }
}

// ── 4. MCP servers (project mcp.json + ~/.claude.json ever-connected) ──────────
function scanMcpJson(path: string, source: string) {
  if (!existsSync(path)) return;
  try {
    const data = JSON.parse(readFileSync(path, 'utf-8'));
    const servers = data.mcpServers || data.servers || {};
    for (const [name, cfg] of Object.entries(servers)) {
      const c = cfg as any;
      roster.push({
        name,
        type: 'mcp',
        department: 'unsorted',
        sub: c._comment?.split('\n')[0].slice(0, 120) || `MCP server (${source})`,
        meta: [source],
        body: c._comment || `MCP server defined in ${source}.`,
        file: source === 'project' ? 'mcp.json' : undefined,
      });
      counts.mcps++;
    }
  } catch (e) {
    process.stderr.write(`! could not parse ${path}: ${(e as Error).message}\n`);
  }
}
scanMcpJson(join(ROOT, 'mcp.json'), 'project');
scanMcpJson(join(ROOT, '.mcp.json'), 'project');

// Project-scoped MCPs registered in ~/.claude.json
try {
  const userConfig = JSON.parse(readFileSync(join(HOME, '.claude.json'), 'utf-8'));
  const projectEntry = userConfig.projects?.[ROOT];
  const projectMcps = projectEntry?.mcpServers || {};
  if (Array.isArray(projectMcps)) {
    // empty array — nothing
  } else {
    for (const [name, cfg] of Object.entries(projectMcps)) {
      if (roster.find((r) => r.type === 'mcp' && r.name === name)) continue; // dedup
      roster.push({
        name,
        type: 'mcp',
        department: 'unsorted',
        sub: `MCP server (registered in ~/.claude.json)`,
        meta: ['user-registered'],
        body: `MCP server "${name}" registered via Claude Code for this project.`,
      });
      counts.mcps++;
    }
  }
  // Cloud MCPs the user has connected via claude.ai
  const everConnected = userConfig.claudeAiMcpEverConnected;
  if (Array.isArray(everConnected)) {
    for (const m of everConnected) {
      const name = m.name || m.serverName;
      if (!name) continue;
      if (roster.find((r) => r.type === 'mcp' && r.name === name)) continue;
      roster.push({
        name,
        type: 'mcp',
        department: 'unsorted',
        sub: `Cloud MCP (claude.ai)`,
        meta: ['cloud'],
        body: `Cloud MCP previously connected via claude.ai.`,
      });
      counts.mcps++;
    }
  }
} catch {
  /* no ~/.claude.json or unreadable — fine */
}

// ── Summary ────────────────────────────────────────────────────────────────────
process.stderr.write(`\nScanned this machine for AI tools:\n`);
process.stderr.write(`  ${counts.commands} slash commands  (.claude/commands/ + ~/.claude/commands/)\n`);
process.stderr.write(`  ${counts.skills} skills            (~/.claude/skills/)\n`);
process.stderr.write(`  ${counts.mcps} MCP servers       (mcp.json + ~/.claude.json)\n`);
process.stderr.write(`  ─────────────────────────\n`);
process.stderr.write(`  ${roster.length} total cards\n\n`);

// ── Auto-organize (default) ────────────────────────────────────────────────────
const PALETTE = ['#60a5fa', '#4ade80', '#a78bfa', '#f59e0b', '#ec4899', '#06b6d4', '#f97316', '#84cc16'];
let departments: Record<string, { title: string; role: string; color: string }>;
let commentTop: string;

if (UNSORTED || roster.length === 0) {
  departments = {
    unsorted: { title: 'Unsorted (rename me)', role: 'scanner dumped everything here', color: '#94a3b8' },
  };
  commentTop =
    'Generated by `npm run scan --unsorted`. Every item lives in the "unsorted" department. Your job: define real departments above, re-key each item\'s `department`, delete what you do not want, click /dashboard-rebuild.';
  for (const item of roster) item.department = 'unsorted';
} else {
  process.stderr.write(`Asking Claude to organize these into thematic departments…\n`);
  const organized = organizeWithClaude(roster);
  if (organized) {
    departments = organized.departments;
    for (const item of roster) {
      item.department = organized.assignments[item.name] || Object.keys(departments)[0];
    }
    commentTop =
      'Generated by `npm run scan`. Departments were proposed by Claude based on the items found. Treat this as a first draft — rename/merge/split departments and reassign items by hand to fit how YOU think about your work. Click /dashboard-rebuild to render. See examples/ for full reference orgs (channel-os, dev-rituals). Re-run with `--unsorted` to skip the AI pass.';
    process.stderr.write(`✓ organized into ${Object.keys(departments).length} departments\n\n`);
  } else {
    process.stderr.write(`! auto-organize failed — falling back to a single "unsorted" department.\n`);
    process.stderr.write(`  Pass --unsorted to silence this; or check that \`claude -p\` works in your shell.\n\n`);
    departments = {
      unsorted: { title: 'Unsorted (rename me)', role: 'auto-organize failed — group by hand', color: '#94a3b8' },
    };
    commentTop =
      'Generated by `npm run scan` (auto-organize fell back to unsorted). Define real departments above, re-key each item\'s `department`, click /dashboard-rebuild.';
    for (const item of roster) item.department = 'unsorted';
  }
}

const dashboard = { _comment: commentTop, departments, roster };
const json = JSON.stringify(dashboard, null, 2);

// ── Output ─────────────────────────────────────────────────────────────────────
const out = join(ROOT, 'dashboard.scanned.json');
writeFileSync(out, json);
process.stderr.write(`✓ wrote ${out}\n`);
process.stderr.write(`\nNext: review the file (rename departments, move items between buckets, delete what you do not want), then:\n\n`);
process.stderr.write(`  mv dashboard.scanned.json dashboard.json\n`);
process.stderr.write(`  curl -X POST http://localhost:7778/api/rebuild-dashboard\n\n`);

if (PRINT) process.stdout.write(json + '\n');

// ── claude -p call ─────────────────────────────────────────────────────────────
function organizeWithClaude(items: RosterItem[]): {
  departments: Record<string, { title: string; role: string; color: string }>;
  assignments: Record<string, string>;
} | null {
  // Compact inventory for the prompt (name + type + sub only — bodies are too long).
  const inventory = items
    .map((it, i) => `${i + 1}. ${it.name}  [${it.type}]  — ${(it.sub || '').slice(0, 140)}`)
    .join('\n');

  const prompt = `You are organizing a developer's AI-tooling dashboard. They have ${items.length} items (slash commands, skills, MCP servers). Group them into 4–8 thematic departments that match how a developer actually thinks about their work — e.g. by lifecycle stage, problem domain, or workflow phase. Avoid generic buckets like "tools" or "misc". Every item must be assigned.

Items:
${inventory}

Output ONLY a JSON object inside a fenced \`\`\`json code block, no prose before or after. Schema:

{
  "departments": {
    "<lowercase-kebab-key>": { "title": "<1–2 words>", "role": "<one short line describing what these cards have in common>", "color": "<hex from this palette: ${PALETTE.join(', ')}>" }
  },
  "assignments": {
    "<exact item name>": "<department-key>"
  }
}

Constraints:
- 4–8 departments total
- Each item from the list above must appear exactly once in "assignments", keyed by its exact name (including the leading slash for commands/skills)
- Distinct color per department, drawn only from the palette
- Department keys are lowercase, kebab-case`;

  let result;
  try {
    result = spawnSync('claude', ['-p', prompt], {
      encoding: 'utf-8',
      timeout: 120_000,
      maxBuffer: 4 * 1024 * 1024,
    });
  } catch (e) {
    process.stderr.write(`  spawn failed: ${(e as Error).message}\n`);
    return null;
  }
  if (result.error) {
    process.stderr.write(`  claude CLI error: ${result.error.message}\n`);
    return null;
  }
  if (result.status !== 0) {
    process.stderr.write(`  claude exited ${result.status}: ${(result.stderr || '').slice(0, 300)}\n`);
    return null;
  }

  const out = result.stdout || '';
  // Pull the first ```json ... ``` block; fall back to the largest {...} blob.
  let jsonStr: string | null = null;
  const fenced = out.match(/```json\s*([\s\S]*?)```/);
  if (fenced) jsonStr = fenced[1];
  else {
    const brace = out.match(/\{[\s\S]*\}/);
    if (brace) jsonStr = brace[0];
  }
  if (!jsonStr) {
    process.stderr.write(`  could not find JSON in claude's response (${out.length} chars)\n`);
    return null;
  }

  let parsed: any;
  try {
    parsed = JSON.parse(jsonStr);
  } catch (e) {
    process.stderr.write(`  JSON parse failed: ${(e as Error).message}\n`);
    return null;
  }

  if (!parsed.departments || !parsed.assignments) {
    process.stderr.write(`  response missing "departments" or "assignments"\n`);
    return null;
  }

  // Sanity-check: every item has an assignment to a known department
  const deptKeys = new Set(Object.keys(parsed.departments));
  let unassigned = 0;
  for (const item of items) {
    const d = parsed.assignments[item.name];
    if (!d || !deptKeys.has(d)) unassigned++;
  }
  if (unassigned > 0) {
    process.stderr.write(`  ${unassigned} of ${items.length} items missing or misassigned — they'll fall into the first department\n`);
  }

  return parsed;
}

// ── helpers ────────────────────────────────────────────────────────────────────
function parseFrontmatter(raw: string): Record<string, any> {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const out: Record<string, any> = {};
  let currentKey: string | null = null;
  let multiline = '';
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([a-zA-Z_-]+):\s*(.*)$/);
    if (kv) {
      if (currentKey) out[currentKey] = multiline.trim();
      currentKey = kv[1];
      multiline = kv[2];
      if (multiline === '|' || multiline === '>') multiline = '';
    } else if (currentKey && /^\s+/.test(line)) {
      multiline += ' ' + line.trim();
    }
  }
  if (currentKey) out[currentKey] = multiline.trim();
  // Coerce list-like values
  for (const [k, v] of Object.entries(out)) {
    if (typeof v === 'string' && v.startsWith('[') && v.endsWith(']')) {
      try {
        out[k] = JSON.parse(v.replace(/'/g, '"'));
      } catch {
        /* leave as string */
      }
    }
  }
  return out;
}

function stripFrontmatter(raw: string): string {
  return raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
}
