'use strict';

/**
 * DevEngine quality orchestrator.
 * - Delegates UI/UX review to PDE when a target is provided and PDE is available.
 * - Runs available external tools (ruff, semgrep, gitleaks, trivy) only if installed; never installs them implicitly.
 * - Provides offline built-in lightweight checks so quality is never silently empty.
 * - Records independence of review explicitly (never pretends independent review happened).
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const pde = require('./pde');

const TOOLS = [
  { name: 'ruff', check: 'Python lint/format', args: (root) => ['check', root, '--output-format', 'json', '--exit-zero'], hint: 'pipx install ruff / uv tool install ruff' },
  { name: 'semgrep', check: 'Static analysis (multi-language)', args: (root) => ['scan', '--config', 'auto', '--json', '--quiet', root], hint: 'pipx install semgrep', network: true },
  { name: 'gitleaks', check: 'Secret leak scan', args: (root) => ['detect', '--source', root, '--no-git', '--report-format', 'json', '--report-path', '/dev/stdout'], hint: 'brew install gitleaks' },
  { name: 'trivy', check: 'Dependency / vulnerability / misconfig scan', args: (root) => ['fs', '--format', 'json', '--quiet', root], hint: 'brew install trivy', network: true },
];

const SECRET_PATTERNS = [
  ['aws-access-key', /AKIA[0-9A-Z]{16}/g],
  ['github-token', /gh[pousr]_[A-Za-z0-9_]{30,}/g],
  ['openai-style-key', /sk-[A-Za-z0-9]{32,}/g],
  ['private-key-block', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g],
  ['slack-token', /xox[baprs]-[A-Za-z0-9-]{10,}/g],
  ['generic-password-assignment', /(?:password|passwd|pwd|secret|api[_-]?key)\s*[:=]\s*["'][^"'\s]{12,}["']/gi],
];

const SKIP_WALK = new Set(['.git', 'node_modules', '.venv', 'venv', 'dist', 'build', '.next', 'coverage', '.devengine', '.pde', 'vendor', '__pycache__', 'openspec']);
const TEXT_EXT = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.go', '.rs', '.java', '.kt', '.rb', '.php', '.yml', '.yaml', '.json', '.toml', '.env', '.md', '.txt', '.html', '.css', '.sh', '.ini', '.conf']);

function walkFiles(root, limit = 3000) {
  const out = [];
  const walk = (dir, depth) => {
    if (depth > 6 || out.length >= limit) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (out.length >= limit) return;
      if (SKIP_WALK.has(e.name) || e.name.startsWith('.git')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== '.github') walk(p, depth + 1); continue; }
      if (e.name === '.env' || /\.(pem|key|p12)$/i.test(e.name)) { out.push(p); continue; }
      if (TEXT_EXT.has(path.extname(e.name).toLowerCase())) out.push(p);
    }
  };
  walk(root, 0);
  return out;
}

function builtinChecks(root) {
  const files = walkFiles(root);
  const secretHits = [];
  let todoCount = 0; const largeFiles = [];
  for (const file of files) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const rel = path.relative(root, file);
    if (Buffer.byteLength(text) > 400 * 1024) largeFiles.push({ file: rel, bytes: Buffer.byteLength(text) });
    const name = path.basename(file);
    if (name === '.env' || /\.(pem|key|p12)$/i.test(name)) {
      if (name === '.env' && /(?:KEY|SECRET|TOKEN|PASSWORD)\s*=\s*\S{8,}/i.test(text)) secretHits.push({ file: rel, rule: 'env-with-secret', count: 1 });
      if (name !== '.env') secretHits.push({ file: rel, rule: 'private-key-file', count: 1 });
      continue;
    }
    for (const [rule, re] of SECRET_PATTERNS) {
      const m = text.match(re);
      if (m) secretHits.push({ file: rel, rule, count: m.length });
    }
    if (/\.(js|ts|tsx|jsx|py|go|rs|java)$/i.test(file)) {
      todoCount += (text.match(/\b(?:TODO|FIXME|HACK)\b/g) || []).length;
    }
  }
  return {
    files_scanned: files.length,
    secret_hits: secretHits,
    todo_fixme_count: todoCount,
    large_files: largeFiles.slice(0, 10),
  };
}

function detectExternalTools() {
  return TOOLS.map((t) => ({ name: t.name, purpose: t.check, available: u.commandExists(t.name), install_hint: t.hint, network_required: !!t.network }));
}

function runExternalTool(tool, root, opts = {}) {
  const res = u.run(tool.name, tool.args(root), { cwd: root, timeout: opts.timeout || 120000, env: { ...process.env, NO_COLOR: '1', GITLEAKS_ENABLE_UPDATES: 'false' } });
  let parsed = null;
  try { parsed = JSON.parse(res.stdout); } catch { /* not json */ }
  let findings = null;
  if (tool.name === 'ruff' && Array.isArray(parsed)) findings = parsed.length;
  else if (tool.name === 'gitleaks' && Array.isArray(parsed)) findings = parsed.length;
  else if (tool.name === 'trivy' && parsed) findings = ((parsed.Results || []).reduce((a, r) => a + ((r.Vulnerabilities || []).length + (r.Misconfigurations || []).length + (r.Secrets || []).length), 0));
  else if (tool.name === 'semgrep' && parsed) findings = ((parsed.results || []).length);
  return {
    name: tool.name, ran: true, exit: res.status, ok: res.ok,
    findings_count: findings, parsed_available: !!parsed,
    raw_excerpt: findings === null ? (res.stdout || res.stderr || '').slice(0, 600) : null,
    error: res.error || null,
  };
}

function isTestCommandConfigured(root, projectCfg) {
  if (projectCfg && projectCfg.test_command) return { command: projectCfg.test_command, source: 'project.yaml' };
  const pkg = u.readJson(path.join(root, 'package.json'), null);
  if (pkg && pkg.scripts && pkg.scripts.test) return { command: 'npm test --silent', source: 'package.json#scripts.test' };
  if (fs.existsSync(path.join(root, 'pytest.ini')) || fs.existsSync(path.join(root, 'pyproject.toml')) || fs.existsSync(path.join(root, 'tests'))) return { command: null, source: 'python tests detected (run pytest manually)', detected: true };
  return null;
}

async function runQuality(root, opts = {}) {
  const defaults = require('./config').loadDefaults();
  const projectCfg = require('./config').loadProjectConfig(root) || {};
  const q = defaults.quality || {};
  const toolsAvailable = detectExternalTools();
  const builtin = builtinChecks(root);
  const artifacts = [];
  const state = { tools: [], pde: null, tests: null, builtin };

  // Optional test command execution (only when explicitly requested via --run-tests or configured with auto flag)
  if (opts.runTests) {
    // Resolve test command: explicit flag > project.yaml test_command > package.json scripts.test
    let tc = opts.testCommand || projectCfg.test_command || null;
    let tcSource = tc ? (opts.testCommand ? '--test-command' : 'project.yaml#test_command') : null;
    if (!tc) {
      const pkg = u.readJson(path.join(root, 'package.json'), null);
      if (pkg && pkg.scripts && pkg.scripts.test) {
        const pm = fs.existsSync(path.join(root, 'pnpm-lock.yaml')) ? 'pnpm' : fs.existsSync(path.join(root, 'yarn.lock')) ? 'yarn' : (fs.existsSync(path.join(root, 'bun.lockb')) || fs.existsSync(path.join(root, 'bun.lock'))) ? 'bun' : 'npm';
        tc = pm === 'npm' ? 'npm test --silent' : `${pm} test`;
        tcSource = 'package.json#scripts.test';
      }
    }
    if (!tc) state.tests = { ran: false, reason: 'no test_command configured (set .devengine/project.yaml test_command, package.json scripts.test, or pass --test-command)' };
    else {
      const r = u.run(tc, [], { cwd: root, timeout: opts.testTimeout || 300000, shell: true, env: { ...process.env, CI: '1', NO_COLOR: '1' } });
      state.tests = { ran: true, command: tc, source: tcSource, exit: r.status, ok: r.ok, output_excerpt: (r.stdout + '\n' + r.stderr).slice(-1500) };
      if (!r.ok) state.tests.note = 'test command failed — do NOT declare completion';
    }
  }

  // External tools: only run those available (unless --no-external-tools)
  const runnable = toolsAvailable.filter((t) => t.available);
  if (!opts.noExternalTools) {
    for (const t of runnable) {
      const def = TOOLS.find((x) => x.name === t.name);
      state.tools.push(runExternalTool(def, root, opts));
    }
  }

  // PDE visual review delegation
  if (opts.uiTarget) {
    const pdeRes = pde.review(opts.uiTarget, [], root);
    if (pdeRes.degraded) {
      state.pde = { available: false, degraded: true, reason: pdeRes.reason || 'PDE unavailable', recommendation: 'Run project DESIGN.md / existing visual checks manually and tell the user PDE is unavailable.' };
    } else {
      const rep = pdeRes.parsed && pdeRes.parsed.report ? pdeRes.parsed.report : null;
      state.pde = rep ? {
        available: true, target: rep.target, verdict: rep.scoring.verdict, total_score: rep.scoring.total_score, coverage: rep.scoring.score_coverage_weight,
        partial_score: rep.scoring.partial_score, gates: rep.scoring.gates_triggered, severity_counts: rep.scoring.severity_counts,
        out_dir: pdeRes.parsed.out_dir, visual_mode: rep.evidence.visual_mode, screenshots: (rep.evidence.screenshots || []).map((s) => s.path),
      } : { available: true, raw_excerpt: pdeRes.stdout.slice(0, 500) };
    }
  } else {
    state.pde = null;
  }

  // Aggregate blockers
  const blockers = [];
  const hasSecretRisk = builtin.secret_hits.length > 0;
  const toolSecret = state.tools.find((t) => t.name === 'gitleaks' && typeof t.findings_count === 'number' && t.findings_count > 0);
  const testsFailed = state.tests && state.tests.ran && !state.tests.ok;
  const pdeCritical = state.pde && state.pde.available && state.pde.gates && state.pde.gates.length > 0;
  if (hasSecretRisk) blockers.push('builtin: possible secret leak detected');
  if (toolSecret) blockers.push('gitleaks reported secret findings');
  if (testsFailed) blockers.push('test command failed');
  if (pdeCritical) blockers.push(`PDE review gates triggered: ${state.pde.gates.join(', ')}`);
  if (state.tools.some((t) => t.name === 'ruff' && typeof t.findings_count === 'number' && t.findings_count > 0)) blockers.push('ruff reported lint issues');

  const skippedTools = toolsAvailable.filter((t) => !t.available).map((t) => ({ name: t.name, reason: 'not installed (optional; install manually if desired)', hint: t.install_hint }));
  const missingChecks = [];
  if (!state.tests || !state.tests.ran) missingChecks.push('tests not executed in this run');
  for (const t of skippedTools) missingChecks.push(`${t.name} not available`);

  const verdict = blockers.length ? 'blocked' : (missingChecks.length ? 'pass_with_gaps' : 'pass');
  const independence = {
    current_session: opts.independent ? 'independent_context' : 'same_session_self_review',
    independent_review_completed: !!opts.independent,
    note: opts.independent ? 'Reviewer was executed in a separate context/session/model.' : 'UNVERIFIED INDEPENDENCE: reviewer is the same agent/session as implementer. Treat as self-review; independent review not yet performed.',
  };

  const report = {
    schema_version: 1, ran_at: u.isoNow(), project_root: root,
    verdict, blockers, missing_checks: missingChecks, independence,
    summary: { files_scanned: builtin.files_scanned, secret_hits: builtin.secret_hits.length, todo_fixme: builtin.todo_fixme_count, tests: state.tests ? (state.tests.ran ? (state.tests.ok ? 'passed' : 'FAILED') : 'not_run') : 'not_run', external_tools_ran: state.tools.map((t) => t.name), pde_verdict: state.pde && state.pde.verdict ? state.pde.verdict : null },
    builtin, tests: state.tests, tools: state.tools, tools_available: toolsAvailable, tools_skipped: skippedTools, pde: state.pde,
    disclaimer: 'Pass requires real execution evidence. Missing tools/tests are reported as gaps, not as passes. Independence of review must be explicit.',
  };
  return report;
}

module.exports = { TOOLS, SECRET_PATTERNS, detectExternalTools, builtinChecks, runQuality, isTestCommandConfigured, walkFiles };
