#!/usr/bin/env tsx
// Agentic OS bridge — tiny local server that makes the dashboard live.
//
// Endpoints:
//   GET  /              → index.html (with /api/state proven, becomes live mode)
//   GET  /api/state     → { liveMode: true, log: {...by-name}, port }
//   GET  /api/log       → recent JSONL entries (newest first)
//   POST /api/run       → { name, args? }  → runs the command via `claude -p`,
//                         appends to bridge.log.jsonl, returns full output
//
// Run:   npm run bridge       (default port 7778)
// Env:   PORT=7778

import { createServer } from 'node:http';
import { readFile, readFileSync, readdirSync, statSync, appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const HOME = homedir();

function resolveItemPath(p: string): string {
  if (p.startsWith('~/')) return join(HOME, p.slice(2));
  if (p.startsWith('/')) return p;
  return join(ROOT, p);
}
const PORT = parseInt(process.env.PORT || '7778', 10);
const LOG_FILE = join(ROOT, 'bridge.log.jsonl');
const COMMANDS_DIR = join(ROOT, '.claude', 'commands');

// Files / dirs we never want to track for changes (high-churn, irrelevant, or huge).
const SNAPSHOT_IGNORE_DIRS = new Set(['node_modules', '.git', '.cache', 'dist', 'build', 'tmp']);
const SNAPSHOT_IGNORE_FILES = new Set(['.DS_Store', 'bridge.log.jsonl']);
const TEXT_EXTS = new Set(['.md', '.txt', '.json', '.yml', '.yaml', '.html', '.css', '.js', '.ts', '.tsx', '.jsx', '.sh', '.toml', '.env', '.svg']);
const MAX_PREVIEW_BYTES = 50 * 1024;
const MAX_FILES_RETURNED = 12;

// Hard cap on any single claude invocation. The "Act autonomously" preamble means
// we never get an interactive permission prompt — so a hang here means a stuck tool.
const RUN_TIMEOUT_MS = parseInt(process.env.RUN_TIMEOUT_MS || (5 * 60 * 1000).toString(), 10);

type LogEntry = {
  ts: string;
  name: string;
  duration_ms: number;
  cost_usd: number;
  exit: number;
  output_preview?: string;
};

type LogSummary = {
  lastRun: string;
  lastDurationMs: number;
  lastCostUsd: number;
  totalRuns: number;
  totalCostUsd: number;
};

function readLog(): LogEntry[] {
  if (!existsSync(LOG_FILE)) return [];
  return readFileSync(LOG_FILE, 'utf-8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map(l => { try { return JSON.parse(l) as LogEntry; } catch { return null; } })
    .filter((e): e is LogEntry => e !== null);
}

function logIndex(): Record<string, LogSummary> {
  const idx: Record<string, LogSummary> = {};
  for (const e of readLog()) {
    const cur = idx[e.name] ?? { lastRun: '', lastDurationMs: 0, lastCostUsd: 0, totalRuns: 0, totalCostUsd: 0 };
    cur.lastRun = e.ts;
    cur.lastDurationMs = e.duration_ms;
    cur.lastCostUsd = e.cost_usd;
    cur.totalRuns += 1;
    cur.totalCostUsd += e.cost_usd;
    idx[e.name] = cur;
  }
  return idx;
}

type Snapshot = Record<string, number>;  // relative-path → mtimeMs

function snapshotFiles(dir: string, base: string = dir, out: Snapshot = {}): Snapshot {
  if (!existsSync(dir)) return out;
  let names: string[];
  try { names = readdirSync(dir); } catch { return out; }
  for (const name of names) {
    if (SNAPSHOT_IGNORE_FILES.has(name)) continue;
    const full = join(dir, name);
    let st;
    try { st = statSync(full); } catch { continue; }
    if (st.isDirectory()) {
      if (SNAPSHOT_IGNORE_DIRS.has(name)) continue;
      snapshotFiles(full, base, out);
    } else if (st.isFile()) {
      out[relative(base, full)] = st.mtimeMs;
    }
  }
  return out;
}

type FileChange = { path: string; size: number; content: string | null; truncated: boolean };

function diffSnapshots(before: Snapshot, after: Snapshot): { created: FileChange[]; modified: FileChange[]; deleted: string[] } {
  const created: FileChange[] = [];
  const modified: FileChange[] = [];
  const deleted: string[] = [];
  for (const p in after) {
    if (!(p in before)) created.push(loadChange(p));
    else if (after[p] > before[p]) modified.push(loadChange(p));
  }
  for (const p in before) {
    if (!(p in after)) deleted.push(p);
  }
  // Cap how many full previews we ship back — list path-only for the overflow.
  const cap = (arr: FileChange[]) => {
    if (arr.length <= MAX_FILES_RETURNED) return arr;
    return [...arr.slice(0, MAX_FILES_RETURNED), { path: `… ${arr.length - MAX_FILES_RETURNED} more`, size: 0, content: null, truncated: false }];
  };
  return { created: cap(created), modified: cap(modified), deleted };
}

function loadChange(relPath: string): FileChange {
  const full = join(ROOT, relPath);
  let size = 0;
  try { size = statSync(full).size; } catch {}
  const ext = extname(relPath).toLowerCase();
  if (!TEXT_EXTS.has(ext) && !relPath.endsWith('rc')) {
    return { path: relPath, size, content: null, truncated: false };
  }
  try {
    const buf = readFileSync(full);
    if (buf.length > MAX_PREVIEW_BYTES) {
      return { path: relPath, size, content: buf.slice(0, MAX_PREVIEW_BYTES).toString('utf-8'), truncated: true };
    }
    return { path: relPath, size, content: buf.toString('utf-8'), truncated: false };
  } catch {
    return { path: relPath, size, content: null, truncated: false };
  }
}

function readCommandBody(name: string): string | null {
  // Sanitize: only allow [a-z0-9-_], strip leading slash. Prevents path traversal.
  const cleanName = name.replace(/^\//, '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanName) return null;
  const path = join(COMMANDS_DIR, cleanName + '.md');
  if (!existsSync(path)) return null;
  return readFileSync(path, 'utf-8');
}

function stripFrontmatter(md: string): string {
  return md.replace(/^---[\s\S]*?---\n/, '').trim();
}

function runCommand(name: string, prompt: string): Promise<{ output: string; exit: number; durationMs: number; costUsd: number; files: ReturnType<typeof diffSnapshots> }> {
  return new Promise(resolveP => {
    if (!prompt || !prompt.trim()) {
      resolveP({ output: 'Empty prompt — nothing to run.', exit: 1, durationMs: 0, costUsd: 0, files: { created: [], modified: [], deleted: [] } });
      return;
    }
    const t0 = Date.now();
    const before = snapshotFiles(ROOT);

    let proc;
    try {
      // --dangerously-skip-permissions matches the "Act autonomously" preamble — without
      // it, headless mode blocks on permission prompts that nobody can answer and the
      // process hangs forever. Hard timeout below catches anything else.
      proc = spawn('claude', ['-p', '--dangerously-skip-permissions', prompt], { cwd: ROOT });
    } catch (err: any) {
      resolveP({ output: `Failed to spawn 'claude': ${err.message}\n\nIs Claude Code installed and on PATH?\nhttps://docs.anthropic.com/claude-code`, exit: 127, durationMs: 0, costUsd: 0, files: { created: [], modified: [], deleted: [] } });
      return;
    }

    let output = '';
    let settled = false;
    const settle = (val: Parameters<typeof resolveP>[0]) => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      resolveP(val);
    };

    const killTimer = setTimeout(() => {
      try { proc.kill('SIGTERM'); } catch {}
      setTimeout(() => { try { proc.kill('SIGKILL'); } catch {} }, 2000);
      const after = snapshotFiles(ROOT);
      const files = diffSnapshots(before, after);
      settle({
        output: output + `\n\n⚠ Timed out after ${(RUN_TIMEOUT_MS / 1000).toFixed(0)}s — killed the subprocess. The 'Act autonomously' preamble plus --dangerously-skip-permissions means tool use shouldn't be blocked; if a run consistently times out, the tool itself is hanging (e.g. a network call). Set RUN_TIMEOUT_MS env to override.`,
        exit: 124, durationMs: Date.now() - t0, costUsd: 0, files,
      });
    }, RUN_TIMEOUT_MS);

    proc.stdout.on('data', d => output += d.toString());
    proc.stderr.on('data', d => output += d.toString());
    proc.on('error', err => {
      settle({ output: `Failed to spawn 'claude': ${err.message}\n\nIs Claude Code installed and on PATH?`, exit: 127, durationMs: Date.now() - t0, costUsd: 0, files: { created: [], modified: [], deleted: [] } });
    });
    proc.on('close', code => {
      const durationMs = Date.now() - t0;
      const costMatch = output.match(/cost[^$]*\$\s*([\d.]+)/i) || output.match(/\$([\d]+\.[\d]+)/);
      const costUsd = costMatch ? parseFloat(costMatch[1]) : 0;
      const after = snapshotFiles(ROOT);
      const files = diffSnapshots(before, after);
      settle({ output, exit: code ?? 0, durationMs, costUsd, files });
    });
  });
}

// ── Dashboard rebuild ────────────────────────────────────────────
// Reads dashboard.json (departments + roster) and walks .claude/commands/*.md
// to find frontmatter-tagged commands. Merges, sorts by TYPE_ORDER, and rewrites
// the AUTO-GENERATED block inside index.html.

const MANIFEST_FILE = join(ROOT, 'dashboard.json');
const INDEX_HTML = join(ROOT, 'index.html');
const TYPE_ORDER = ['workflow', 'skill', 'command', 'mcp', 'knowledge', 'infra', 'agent'];

function parseFrontmatter(md: string): { fm: Record<string, any>; body: string } {
  const m = md.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return { fm: {}, body: md };
  const fm: Record<string, any> = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w[\w-]*):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1].trim();
    let val: any = kv[2].trim();
    // Array form: [a, b, c]
    const arr = val.match(/^\[(.*)\]$/);
    if (arr) val = arr[1].split(',').map(s => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    else val = val.replace(/^["']|["']$/g, '');
    fm[key] = val;
  }
  return { fm, body: m[2] };
}

function readCommandFiles(): any[] {
  if (!existsSync(COMMANDS_DIR)) return [];
  const items: any[] = [];
  for (const name of readdirSync(COMMANDS_DIR)) {
    if (!name.endsWith('.md')) continue;
    const path = join(COMMANDS_DIR, name);
    const { fm, body } = parseFrontmatter(readFileSync(path, 'utf-8'));
    if (!fm.department) continue;  // unassigned commands surface in lint warnings, not on the dashboard
    items.push({
      name: '/' + name.replace(/\.md$/, ''),
      type: fm.type || 'command',
      department: fm.department,
      sub: fm.description || '',
      meta: Array.isArray(fm.mcp) ? fm.mcp.map((m: string) => 'mcp:' + m) : [],
      body: body.trim().slice(0, 240) + (body.length > 240 ? '…' : ''),
      template: body.trim(),  // when invoked, use the file body as the prompt
      file: '.claude/commands/' + name,
    });
  }
  return items;
}

function rebuildDashboard(): { ok: boolean; departments: number; items: number; commandsFromFiles: number; itemsFromManifest: number; warnings: string[] } {
  const warnings: string[] = [];
  if (!existsSync(MANIFEST_FILE)) throw new Error('dashboard.json missing — cannot rebuild');
  const manifest = JSON.parse(readFileSync(MANIFEST_FILE, 'utf-8'));
  const { departments, roster } = manifest;
  if (!departments || !roster) throw new Error('dashboard.json must have `departments` and `roster`');

  // Build a name-keyed map. Roster is the source of truth for placement (`department`)
  // because presets have different department schemas — a command's frontmatter would
  // otherwise be frozen to one preset. File frontmatter fills in body/sub/template.
  const byName = new Map<string, any>();
  for (const item of roster) byName.set(item.name, { ...item });
  const fileItems = readCommandFiles();
  for (const item of fileItems) {
    if (byName.has(item.name)) {
      const existing = byName.get(item.name);
      byName.set(item.name, {
        ...existing,
        sub: existing.sub ?? item.sub,
        body: existing.body ?? item.body,
        template: existing.template ?? item.template,
      });
    } else {
      byName.set(item.name, item);
    }
  }

  // Lint: roster entries pointing to dead files
  for (const item of roster) {
    if (item.file && !existsSync(resolveItemPath(item.file))) {
      warnings.push(`dead file reference: "${item.name}" → ${item.file}`);
    }
    if (!departments[item.department]) {
      warnings.push(`unknown department "${item.department}" on item "${item.name}"`);
    }
  }

  // Bucket by department
  const buckets: Record<string, any[]> = {};
  for (const key of Object.keys(departments)) buckets[key] = [];
  for (const item of byName.values()) {
    const dept = item.department;
    if (!buckets[dept]) continue;
    buckets[dept].push(item);
  }

  // Sort within each bucket by TYPE_ORDER
  for (const dept of Object.keys(buckets)) {
    buckets[dept].sort((a, b) => {
      const ra = TYPE_ORDER.indexOf(a.type);
      const rb = TYPE_ORDER.indexOf(b.type);
      return (ra === -1 ? 99 : ra) - (rb === -1 ? 99 : rb);
    });
  }

  // Build the DATA = { ... } JS literal. Strip `department` from each item — it's
  // already implicit in which bucket the item is in.
  const data: Record<string, any> = {};
  for (const [key, dept] of Object.entries(departments) as any) {
    data[key] = {
      title: dept.title,
      role: dept.role,
      items: buckets[key].map((it: any) => {
        const { department, ...rest } = it;
        return rest;
      }),
    };
  }

  const json = JSON.stringify(data, null, 2);
  const block = `// AUTO-GENERATED START\nconst DATA = ${json};\n// AUTO-GENERATED END`;

  // Splice into index.html
  const html = readFileSync(INDEX_HTML, 'utf-8');
  if (!html.includes('// AUTO-GENERATED START') || !html.includes('// AUTO-GENERATED END')) {
    throw new Error('AUTO-GENERATED markers missing in index.html');
  }
  const updated = html.replace(
    /\/\/ AUTO-GENERATED START[\s\S]*?\/\/ AUTO-GENERATED END/,
    block,
  );
  writeFileSync(INDEX_HTML, updated);

  // Count totals
  let items = 0;
  for (const dept of Object.values(buckets)) items += dept.length;
  return {
    ok: true,
    departments: Object.keys(departments).length,
    items,
    commandsFromFiles: fileItems.length,
    itemsFromManifest: roster.length,
    warnings,
  };
}

function safeProjectPath(p: string): string | null {
  // Resolve and confine to ROOT — no path traversal outside the project.
  const abs = resolve(ROOT, p);
  if (!abs.startsWith(ROOT + '/') && abs !== ROOT) return null;
  return abs;
}

function send(res: any, status: number, body: any, type = 'application/json') {
  const out = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': type });
  res.end(out);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/') {
    readFile(join(ROOT, 'index.html'), (err, data) => {
      if (err) return send(res, 404, 'not found', 'text/plain');
      send(res, 200, data.toString(), 'text/html');
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/state') {
    return send(res, 200, { liveMode: true, log: logIndex(), port: PORT });
  }

  if (req.method === 'GET' && url.pathname === '/api/log') {
    return send(res, 200, readLog().slice(-50).reverse());
  }

  if (req.method === 'GET' && url.pathname === '/api/command-body') {
    const name = url.searchParams.get('name') || '';
    const body = readCommandBody(name);
    if (body === null) return send(res, 404, { error: 'command not found', name });
    return send(res, 200, { name, body: stripFrontmatter(body) });
  }

  if (req.method === 'POST' && url.pathname === '/api/run') {
    let raw = '';
    req.on('data', c => raw += c);
    req.on('end', async () => {
      try {
        const { name, prompt } = JSON.parse(raw);
        if (typeof name !== 'string') throw new Error('name required');
        if (typeof prompt !== 'string') throw new Error('prompt required');
        const result = await runCommand(name, prompt);
        const entry: LogEntry = {
          ts: new Date().toISOString(),
          name,
          duration_ms: result.durationMs,
          cost_usd: result.costUsd,
          exit: result.exit,
          output_preview: result.output.slice(0, 500),
        };
        appendFileSync(LOG_FILE, JSON.stringify(entry) + '\n');
        send(res, 200, { ...result, entry });
      } catch (err: any) {
        send(res, 400, { error: err.message });
      }
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/rebuild-dashboard') {
    try {
      const result = rebuildDashboard();
      send(res, 200, result);
    } catch (err: any) {
      send(res, 500, { error: err.message });
    }
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/open') {
    let raw = '';
    req.on('data', c => raw += c);
    req.on('end', () => {
      try {
        const { path: relPath } = JSON.parse(raw);
        if (typeof relPath !== 'string') throw new Error('path required');
        const abs = safeProjectPath(relPath);
        if (!abs) throw new Error('path escapes project root');
        if (!existsSync(abs)) throw new Error('not found: ' + relPath);
        // macOS `open`. Falls back to xdg-open on Linux.
        const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open';
        spawn(cmd, [abs], { detached: true, stdio: 'ignore' }).unref();
        send(res, 200, { ok: true, opened: relPath });
      } catch (err: any) {
        send(res, 400, { error: err.message });
      }
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/file') {
    const relPath = url.searchParams.get('path') || '';
    const abs = safeProjectPath(relPath);
    if (!abs || !existsSync(abs)) return send(res, 404, { error: 'not found' });
    try {
      const buf = readFileSync(abs);
      const truncated = buf.length > MAX_PREVIEW_BYTES;
      const content = truncated ? buf.slice(0, MAX_PREVIEW_BYTES).toString('utf-8') : buf.toString('utf-8');
      return send(res, 200, { path: relPath, size: buf.length, content, truncated });
    } catch (err: any) {
      return send(res, 500, { error: err.message });
    }
  }

  send(res, 404, 'not found', 'text/plain');
});

server.listen(PORT, () => {
  console.log(`\n  Agentic OS bridge → http://localhost:${PORT}`);
  console.log(`  commands: ${COMMANDS_DIR}`);
  console.log(`  log:      ${LOG_FILE}\n`);
});
