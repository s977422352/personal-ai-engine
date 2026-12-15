'use strict';

/**
 * DevEngine quality orchestrator — unified check contract.
 *
 * Every check reports one of five statuses:
 *   pass | fail | incomplete | not_applicable | error
 *
 * Overall aggregation:
 *   any fail → fail
 *   else any error → error
 *   else any required check incomplete/not_applicable → incomplete
 *   else pass
 *
 * Required vs optional checks are configurable per project (quality.required_tools,
 * quality.require_tests, quality.pde.min_coverage, quality.require_independent_review,
 * quality.max_evidence_age_days). Optional tools that are not installed become
 * `not_applicable` and never block, while required tools that are missing or skipped
 * become `incomplete`.
 *
 * Evidence is bound to a code snapshot (Git commit/branch + content fingerprint) so
 * stale results can be detected after code changes.
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const pde = require('./pde');
const snapshot = require('./snapshot');

const STATUSES = ['pass', 'fail', 'incomplete', 'not_applicable', 'error'];

const TOOLS = [
  { name: 'ruff', check: 'Python lint/format', args: (root) => ['check', root, '--output-format', 'json', '--exit-zero'], hint: 'pipx install ruff / uv tool install ruff', parse: (parsed) => (Array.isArray(parsed) ? parsed.length : null), okExit: [0] },
  { name: 'semgrep', check: 'Static analysis (multi-language)', args: (root) => ['scan', '--config', 'auto', '--json', '--quiet', root], hint: 'pipx install semgrep', network: true, parse: (parsed) => (parsed && Array.isArray(parsed.results) ? parsed.results.length : null), okExit: [0, 1] },
  { name: 'gitleaks', check: 'Secret leak scan', args: (root) => ['detect', '--source', root, '--no-git', '--report-format', 'json', '--report-path', 'NON_STDOUT'], hint: 'brew install gitleaks', parse: (parsed) => (Array.isArray(parsed) ? parsed.length : null), okExit: [0, 1] },
  { name: 'trivy', check: 'Dependency / vulnerability / misconfig scan', args: (root) => ['fs', '--format', 'json', '--quiet', root], hint: 'brew install trivy', network: true, parse: (parsed) => (parsed ? (parsed.Results || []).reduce((a, r) => a + ((r.Vulnerabilities || []).length + (r.Misconfigurations || []).length + (r.Secrets || []).length), 0) : null), okExit: [0, 1] },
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
const MAX_FILE_BYTES = 2 * 1024 * 1024;

function walkFiles(root, limit = 3000) {
  const out = [];
  const walk = (dir, depth) => {
    if (depth > 8 || out.length >= limit) return;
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
  const scanErrors = [];
  let todoCount = 0; const largeFiles = []; let scanned = 0;
  for (const file of files) {
    const rel = path.relative(root, file);
    let st;
    try { st = fs.statSync(file); } catch (e) { scanErrors.push({ file: rel, error: e.message }); continue; }
    if (st.size > MAX_FILE_BYTES) largeFiles.push({ file: rel, bytes: st.size });
    let text;
    try { text = fs.readFileSync(file, 'utf8').slice(0, MAX_FILE_BYTES); } catch (e) { scanErrors.push({ file: rel, error: e.message }); continue; }
    scanned++;
    const name = path.basename(file);
    if (name === '.env' || /\.(pem|key|p12)$/i.test(name)) {
      if (name === '.env' && /(?:KEY|SECRET|TOKEN|PASSWORD)\s*=\s*\S{8,}/i.test(text)) secretHits.push({ file: rel, rule: 'env-with-secret', count: 1 });
      if (name !== '.env') secretHits.push({ file: rel, rule: 'private-key-file', count: 1 });
      continue;
    }
    for (const [rule, re] of SECRET_PATTERNS) {
      re.lastIndex = 0;
      const m = text.match(re);
      if (m) secretHits.push({ file: rel, rule, count: m.length });
    }
    if (/\.(js|ts|tsx|jsx|py|go|rs|java)$/i.test(file)) todoCount += (text.match(/\b(?:TODO|FIXME|HACK)\b/g) || []).length;
  }
  return { files_scanned: scanned, files_total: files.length, secret_hits: secretHits, scan_errors: scanErrors, todo_fixme_count: todoCount, large_files: largeFiles.slice(0, 10) };
}

function detectExternalTools() {
  return TOOLS.map((t) => ({ name: t.name, purpose: t.check, available: u.commandExists(t.name), install_hint: t.hint, network_required: !!t.network }));
}

function runExternalTool(tool, root, opts = {}) {
  const t0 = Date.now();
  const env = { ...process.env, NO_COLOR: '1', GITLEAKS_ENABLE_UPDATES: 'false', SEMGREP_SEND_METRICS: 'off' };
  let args = tool.args(root);
  let reportFile = null;
  if (tool.name === 'gitleaks') {
    // gitleaks on macOS: /dev/stdout as report path fails; use a temp report file.
    reportFile = path.join(u.stateDir(), 'tmp', `gitleaks-${process.pid}-${Date.now()}.json`);
    u.ensureDir(path.dirname(reportFile));
    args = ['detect', '--source', root, '--no-git', '--report-format', 'json', '--report-path', reportFile];
  }
  const res = u.runTool(tool.name, args, { cwd: root, timeout: opts.timeout || 120000, env });
  const ms = Date.now() - t0;
  if (res.timedOut) return { name: tool.name, ran: true, status: 'error', exit: res.status, ok: false, timed_out: true, findings_count: null, parsed_available: false, error: `timeout after ${opts.timeout || 120000}ms`, duration_ms: ms };
  if (res.error && res.status === -1 && !res.timedOut) return { name: tool.name, ran: true, status: 'error', exit: -1, ok: false, timed_out: false, findings_count: null, parsed_available: false, error: res.error, duration_ms: ms };
  const rawOut = reportFile && fs.existsSync(reportFile) ? u.readText(reportFile, '') : res.stdout;
  if (reportFile) { try { fs.unlinkSync(reportFile); } catch { /* ignore */ } }
  let parsed = null;
  try { parsed = JSON.parse(rawOut); } catch { /* not json */ }
  const findings = parsed !== null ? tool.parse(parsed, res) : null;
  if (findings === null) {
    return { name: tool.name, ran: true, status: 'error', exit: res.status, ok: false, timed_out: false, findings_count: null, parsed_available: false, error: `unparseable ${tool.name} output (exit ${res.status})`, raw_excerpt: (rawOut || res.stderr || '').slice(0, 400), duration_ms: ms };
  }
  if (!tool.okExit.includes(res.status)) {
    return { name: tool.name, ran: true, status: 'error', exit: res.status, ok: false, timed_out: false, findings_count: findings, parsed_available: true, error: `${tool.name} exited ${res.status}`, raw_excerpt: (res.stderr || '').slice(0, 400), duration_ms: ms };
  }
  return { name: tool.name, ran: true, status: findings > 0 ? 'fail' : 'pass', exit: res.status, ok: findings === 0, timed_out: false, findings_count: findings, parsed_available: true, error: null, duration_ms: ms };
}

function resolveTestCommand(root, projectCfg, opts) {
  let tc = opts.testCommand || (projectCfg.quality && projectCfg.quality.test_command) || projectCfg.test_command || null;
  let source = tc ? (opts.testCommand ? '--test-command' : (projectCfg.quality && projectCfg.quality.test_command ? 'project.yaml#quality.test_command' : 'project.yaml#test_command')) : null;
  if (!tc) {
    const pkg = u.readJson(path.join(root, 'package.json'), null);
    if (pkg && pkg.scripts && pkg.scripts.test) {
      const pm = fs.existsSync(path.join(root, 'pnpm-lock.yaml')) ? 'pnpm' : fs.existsSync(path.join(root, 'yarn.lock')) ? 'yarn' : (fs.existsSync(path.join(root, 'bun.lockb')) || fs.existsSync(path.join(root, 'bun.lock'))) ? 'bun' : 'npm';
      tc = pm === 'npm' ? 'npm test --silent' : `${pm} test`;
      source = 'package.json#scripts.test';
    }
  }
  return { command: tc, source };
}

function check(id, title, status, details, extra = {}) {
  if (!STATUSES.includes(status)) throw new Error(`invalid check status: ${status}`);
  return { id, title, status, required: !!extra.required, details: details || '', evidence: extra.evidence || null, ...extra };
}

function isRequiredTool(name, qcfg) {
  const req = (qcfg.required_tools || qcfg.tools_required || []).map(String);
  return req.includes(name);
}

function ageDays(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return null;
  return (Date.now() - t) / 86400000;
}

function expandToolList(list) {
  const out = [];
  for (const item of list || []) {
    if (item === 'all') { for (const t of TOOLS) out.push(t.name); continue; }
    out.push(String(item));
  }
  return out;
}

async function runQuality(root, opts = {}) {
  const defaults = require('./config').loadDefaults();
  const cfgLib = require('./config');
  const projInspect = cfgLib.inspectProjectConfig(root);
  const projectCfg = projInspect.config || {};
  const q = { ...(defaults.quality || {}), ...(projectCfg.quality || {}) };
  if (opts.requiredTools) q.required_tools = expandToolList(opts.requiredTools);
  const mode = (projectCfg.default_mode || 'standard');
  const ranAt = u.isoNow();

  let codeSnapshot = null;
  let snapshotError = null;
  try { codeSnapshot = snapshot.capture(root); } catch (e) { snapshotError = e.message; }

  const checks = [];

  // ---------- 0. project config integrity ----------
  if (projInspect.corrupted) {
    checks.push(check('project_config', 'Project config (.devengine/project.yaml)', 'error', `project.yaml cannot be parsed: ${projInspect.error}`, { required: true }));
  } else {
    checks.push(check('project_config', 'Project config (.devengine/project.yaml)', 'pass', projInspect.exists ? 'parsed' : 'not present (using defaults)', { required: true }));
  }

  // ---------- 1. builtin secret scan + snapshot ----------
  let builtin = { files_scanned: 0, files_total: 0, secret_hits: [], scan_errors: [], todo_fixme_count: 0, large_files: [] };
  try {
    builtin = builtinChecks(root);
    if (builtin.secret_hits.length > 0) {
      checks.push(check('builtin_secrets', 'Built-in secret scan', 'fail', `${builtin.secret_hits.length} potential secret(s) detected`, { required: true, evidence: { hits: builtin.secret_hits.slice(0, 20) } }));
    } else if (builtin.scan_errors.length > 0 && builtin.files_scanned === 0) {
      checks.push(check('builtin_secrets', 'Built-in secret scan', 'error', `could not scan files: ${builtin.scan_errors[0].error}`, { required: true }));
    } else {
      checks.push(check('builtin_secrets', 'Built-in secret scan', 'pass', `scanned ${builtin.files_scanned} files, 0 secret hits`, { required: true }));
    }
  } catch (e) {
    checks.push(check('builtin_secrets', 'Built-in secret scan', 'error', `builtin scan failed: ${e.message}`, { required: true }));
  }
  if (snapshotError || !codeSnapshot) checks.push(check('code_snapshot', 'Code snapshot binding', 'error', `unable to capture code snapshot: ${snapshotError || 'unknown'}`, { required: true }));
  else checks.push(check('code_snapshot', 'Code snapshot binding', 'pass', `${codeSnapshot.is_git ? `git ${String(codeSnapshot.commit || '').slice(0, 8)}@${codeSnapshot.branch || '?'}${codeSnapshot.dirty ? ' (dirty)' : ''}` : 'non-git'} · fp ${String(codeSnapshot.fingerprint).slice(0, 12)}`, { required: true }));

  // ---------- 2. tests ----------
  const requireTests = q.require_tests !== false && opts.requireTests !== false && mode !== 'explore';
  const testsRequested = !!opts.runTests;
  let testsResult = null;
  if (!requireTests && !testsRequested) {
    checks.push(check('tests', 'Test suite', 'not_applicable', 'tests not required for this mode/configuration', { required: false }));
  } else if (!testsRequested) {
    testsResult = { ran: false, reason: 'tests required but not executed (run with --run-tests)' };
    checks.push(check('tests', 'Test suite', 'incomplete', testsResult.reason, { required: true }));
  } else {
    const tc = resolveTestCommand(root, projectCfg, opts);
    if (!tc.command) {
      testsResult = { ran: false, reason: 'no test command configured (project.yaml test_command / package.json scripts.test / --test-command)' };
      checks.push(check('tests', 'Test suite', requireTests ? 'incomplete' : 'not_applicable', testsResult.reason, { required: requireTests }));
    } else {
      const r = u.runUserCommand(tc.command, { cwd: root, timeout: opts.testTimeout || 300000, env: { ...process.env, CI: '1', NO_COLOR: '1' } });
      if (r.rejected) {
        testsResult = { ran: false, rejected: true, command: tc.command, source: tc.source, reason: r.error };
        checks.push(check('tests', 'Test suite', 'error', `test command rejected: ${r.error}`, { required: requireTests, evidence: { command: tc.command, source: tc.source } }));
      } else if (r.timedOut) {
        testsResult = { ran: true, command: tc.command, source: tc.source, exit: r.status, ok: false, timed_out: true, output_excerpt: (r.stdout + '\n' + r.stderr).slice(-1500) };
        checks.push(check('tests', 'Test suite', 'error', 'test command timed out', { required: requireTests, evidence: { command: tc.command, exit: r.status } }));
      } else {
        testsResult = { ran: true, command: tc.command, source: tc.source, exit: r.status, ok: r.ok, timed_out: false, output_excerpt: (r.stdout + '\n' + r.stderr).slice(-1500) };
        if (r.ok) checks.push(check('tests', 'Test suite', 'pass', `passed (${tc.command})`, { required: requireTests, evidence: { command: tc.command, source: tc.source, exit: 0 } }));
        else checks.push(check('tests', 'Test suite', 'fail', `failed with exit ${r.status}: ${tc.command}`, { required: requireTests, evidence: { command: tc.command, source: tc.source, exit: r.status, output_excerpt: testsResult.output_excerpt.slice(-500) } }));
      }
    }
  }

  // ---------- 3. external tools ----------
  const toolsAvailable = detectExternalTools();
  const skipTools = new Set((opts.skipTools || []).map(String));
  const noExternal = !!opts.noExternalTools;
  const toolResults = [];
  const skipped = [];
  const optionalNotInstalled = [];
  for (const t of toolsAvailable) {
    const def = TOOLS.find((x) => x.name === t.name);
    const required = isRequiredTool(t.name, q);
    const skip = noExternal || skipTools.has(t.name);
    if (!t.available) {
      if (required) checks.push(check(`tool:${t.name}`, `External tool: ${t.name}`, 'incomplete', `required tool not installed (${t.install_hint})`, { required: true }));
      else { optionalNotInstalled.push(t.name); checks.push(check(`tool:${t.name}`, `External tool: ${t.name}`, 'not_applicable', 'optional tool not installed', { required: false })); }
      continue;
    }
    if (skip) {
      const reason = noExternal ? '--no-external-tools' : '--skip-tool';
      if (required) { skipped.push({ name: t.name, required: true, reason }); checks.push(check(`tool:${t.name}`, `External tool: ${t.name}`, 'incomplete', `required tool installed but skipped (${reason})`, { required: true })); }
      else { skipped.push({ name: t.name, required: false, reason }); checks.push(check(`tool:${t.name}`, `External tool: ${t.name}`, 'not_applicable', 'optional tool skipped by request', { required: false })); }
      continue;
    }
    const res = runExternalTool(def, root, opts);
    toolResults.push(res);
    if (res.status === 'pass') checks.push(check(`tool:${t.name}`, `External tool: ${t.name}`, 'pass', `ran, 0 findings (exit ${res.exit})`, { required, evidence: { exit: res.exit, duration_ms: res.duration_ms } }));
    else if (res.status === 'fail') checks.push(check(`tool:${t.name}`, `External tool: ${t.name}`, 'fail', `${res.findings_count} finding(s) (exit ${res.exit})`, { required, evidence: { findings_count: res.findings_count } }));
    else checks.push(check(`tool:${t.name}`, `External tool: ${t.name}`, 'error', res.error || 'tool execution error', { required }));
  }

  // ---------- 4. PDE visual review ----------
  let pdeState = null;
  if (!opts.uiTarget) {
    checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'not_applicable', 'no --ui target provided', { required: false }));
  } else {
    const requireCoverage = Number(q.pde && q.pde.min_coverage !== undefined ? q.pde.min_coverage : (q.require_pde_coverage !== undefined ? q.require_pde_coverage : 1));
    const pdeRes = pde.review(opts.uiTarget, [], root);
    if (pdeRes.degraded) {
      pdeState = { available: false, degraded: true, reason: pdeRes.reason || 'PDE unavailable', recommendation: 'Run project DESIGN.md / existing visual checks manually and tell the user PDE is unavailable.' };
      checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'incomplete', `PDE unavailable: ${pdeState.reason}`, { required: true }));
    } else if (!pdeRes.parsed || !pdeRes.parsed.report || !pdeRes.parsed.report.scoring) {
      pdeState = { available: true, degraded: false, parse_error: true, raw_excerpt: String(pdeRes.stdout || pdeRes.stderr || '').slice(0, 500), exit: pdeRes.status };
      checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'error', `PDE output could not be parsed (exit ${pdeRes.status})`, { required: true }));
    } else {
      const rep = pdeRes.parsed.report; const sc = rep.scoring;
      const coverage = typeof sc.score_coverage_weight === 'number' ? sc.score_coverage_weight : null;
      const target = Number((q.pde && q.pde.quality_target) || sc.quality_target || 85);
      pdeState = {
        available: true, target: rep.target, verdict: sc.verdict, total_score: sc.total_score, coverage, partial_score: !!sc.partial_score,
        quality_target: target, gates: sc.gates_triggered || [], severity_counts: sc.severity_counts || {}, out_dir: pdeRes.parsed.out_dir,
        visual_mode: rep.evidence ? rep.evidence.visual_mode : null, screenshots: rep.evidence && rep.evidence.screenshots ? rep.evidence.screenshots.map((s) => s.path) : [],
        reviewed_at: rep.reviewed_at || null, report_path: pdeRes.parsed.out_dir ? path.join(pdeRes.parsed.out_dir, 'report.json') : null, min_coverage_required: requireCoverage,
      };
      const evidence = { pde_verdict: sc.verdict, total_score: sc.total_score, coverage, gates: pdeState.gates, report_path: pdeState.report_path };
      if (sc.verdict === 'fail') checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'fail', `PDE verdict=fail, triggers: ${pdeState.gates.join(', ') || 'none'}`, { required: true, evidence }));
      else if (sc.verdict === 'needs_work') checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'fail', `PDE verdict=needs_work (score ${sc.total_score}/${target})`, { required: true, evidence }));
      else if (sc.verdict === 'incomplete') checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'incomplete', 'PDE verdict=incomplete (no criteria scored)', { required: true, evidence }));
      else if (sc.verdict === 'needs_visual_review') checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'incomplete', `PDE verdict=needs_visual_review (coverage ${coverage}, required ${requireCoverage})`, { required: true, evidence }));
      else if (sc.verdict === 'pass_with_notes' || sc.verdict === 'pass') {
        if (coverage === null) checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'error', 'PDE report missing score_coverage_weight', { required: true, evidence }));
        else if (coverage + 1e-9 < requireCoverage) checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'incomplete', `PDE coverage ${coverage} below required ${requireCoverage}`, { required: true, evidence }));
        else if (typeof sc.total_score === 'number' && sc.total_score < target) checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'fail', `PDE score ${sc.total_score} below target ${target}`, { required: true, evidence }));
        else checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'pass', `PDE verdict=${sc.verdict} score=${sc.total_score}/${target} coverage=${coverage}`, { required: true, evidence }));
      } else checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'error', `unknown PDE verdict: ${sc.verdict}`, { required: true, evidence }));
    }
  }

  // ---------- 5. independence ----------
  const requireIndependent = !!(q.require_independent_review);
  const independent = !!opts.independent;
  const independence = {
    current_session: independent ? 'independent_context' : 'same_session_self_review',
    independent_review_completed: independent, required: requireIndependent,
    note: independent ? 'Reviewer was executed in a separate context/session/model.' : 'UNVERIFIED INDEPENDENCE: reviewer is the same agent/session as implementer. Treat as self-review; independent review not yet performed.',
  };
  checks.push(check('independent_review', 'Independent review', independent ? 'pass' : (requireIndependent ? 'incomplete' : 'not_applicable'), independent ? 'independence declared via --independent' : 'same-session self review only', { required: requireIndependent }));

  // ---------- aggregate ----------
  const hasFail = checks.some((c) => c.status === 'fail');
  const hasError = checks.some((c) => c.status === 'error');
  const requiredIncomplete = checks.filter((c) => c.required && ['incomplete', 'not_applicable', 'error', 'fail'].includes(c.status));
  let status;
  if (hasFail) status = 'fail';
  else if (hasError) status = 'error';
  else if (requiredIncomplete.length > 0) status = 'incomplete';
  else if (!checks.some((c) => c.status === 'pass')) status = 'incomplete';
  else status = 'pass';

  const blockers = checks.filter((c) => c.status === 'fail' || c.status === 'error').map((c) => `${c.id}: ${c.details}`);
  const incompleteReasons = checks.filter((c) => c.required && (c.status === 'incomplete' || c.status === 'not_applicable')).map((c) => `${c.id}: ${c.details}`);
  const missingChecks = checks.filter((c) => ['incomplete', 'error'].includes(c.status)).map((c) => `${c.id}: ${c.details}`);

  return {
    schema_version: 2, ran_at: ranAt, project_root: root, status, passed: status === 'pass', verdict: status, exit_code: status === 'pass' ? 0 : 1,
    blockers, incomplete_reasons: incompleteReasons, missing_checks: missingChecks, checks, independence, code_snapshot: codeSnapshot,
    config_used: {
      mode, require_tests: requireTests, required_tools: q.required_tools || q.tools_required || [], optional_tools: q.optional_tools || [],
      pde_min_coverage: q.pde && q.pde.min_coverage !== undefined ? q.pde.min_coverage : (q.require_pde_coverage !== undefined ? q.require_pde_coverage : 1),
      max_evidence_age_days: q.max_evidence_age_days || 7, require_independent_review: requireIndependent,
    },
    summary: {
      files_scanned: builtin.files_scanned, secret_hits: builtin.secret_hits.length, todo_fixme: builtin.todo_fixme_count,
      tests: testsResult ? (testsResult.ran ? (testsResult.ok ? 'passed' : (testsResult.timed_out ? 'timeout' : (testsResult.rejected ? 'rejected' : 'failed'))) : 'not_run') : 'not_run',
      external_tools_ran: toolResults.map((t) => t.name), pde_verdict: pdeState && pdeState.verdict ? pdeState.verdict : null,
      check_counts: STATUSES.reduce((acc, s) => { acc[s] = checks.filter((c) => c.status === s).length; return acc; }, {}),
    },
    builtin, tests: testsResult, tools: toolResults, tools_available: toolsAvailable, tools_skipped: skipped, optional_tools_not_installed: optionalNotInstalled, pde: pdeState,
    disclaimer: 'Only status=pass means all required checks passed with current-code evidence. incomplete/error/not_applicable required checks are never counted as a pass. Independence must be declared explicitly.',
  };
}

/** Validate a saved review report against the current project state (used by G5/G6). */
function validateReviewEvidence(reportPath, root, projectCfg = null) {
  const defaults = require('./config').loadDefaults();
  const q = { ...(defaults.quality || {}), ...((projectCfg && projectCfg.quality) || {}) };
  const maxAge = q.max_evidence_age_days || 7;
  const out = { valid: false, reasons: [], report: null, report_path: reportPath };
  if (!reportPath || !fs.existsSync(reportPath)) { out.reasons.push(`evidence report not found: ${reportPath}`); return out; }
  const report = u.readJson(reportPath, null);
  if (!report || typeof report !== 'object') { out.reasons.push('evidence report is not valid JSON'); return out; }
  out.report = report;
  if (!STATUSES.includes(report.status)) out.reasons.push(`unsupported report status: ${report.status}`);
  if (report.status !== 'pass') out.reasons.push(`report status is ${report.status} (must be pass)`);
  const age = ageDays(report.ran_at);
  if (age === null) out.reasons.push('report ran_at timestamp missing/invalid');
  else if (age > maxAge) out.reasons.push(`report is stale (${age.toFixed(1)} days old > max ${maxAge} days)`);
  if (path.resolve(root) !== path.resolve(report.project_root || '')) out.reasons.push('report belongs to a different project root');
  if (!report.code_snapshot || !report.code_snapshot.fingerprint) out.reasons.push('report has no code snapshot');
  else { const cmp = snapshot.compare(root, report.code_snapshot); if (!cmp.same) out.reasons.push(...cmp.reasons); }
  out.valid = out.reasons.length === 0;
  return out;
}

/** Validate a release checklist file for G6. */
function validateReleaseEvidence(file) {
  const out = { valid: false, reasons: [], checked: 0, unchecked: 0 };
  if (!file || !fs.existsSync(file)) { out.reasons.push(`release checklist not found: ${file}`); return out; }
  const text = u.readText(file, '');
  out.checked = (text.match(/^\s*[-*]\s*\[[xX]\]/gm) || []).length;
  out.unchecked = (text.match(/^\s*[-*]\s*\[\s\]/gm) || []).length;
  if (out.checked < 3) out.reasons.push(`release checklist needs at least 3 completed ([x]) items (found ${out.checked})`);
  if (!/rollback/i.test(text)) out.reasons.push('release checklist must document a rollback plan (word "rollback")');
  if (!/changelog/i.test(text)) out.reasons.push('release checklist must reference changelog');
  if (!/version/i.test(text)) out.reasons.push('release checklist must reference version');
  if (out.unchecked > 0) out.reasons.push(`release checklist has ${out.unchecked} unchecked item(s)`);
  out.valid = out.reasons.length === 0;
  return out;
}

module.exports = { STATUSES, TOOLS, SECRET_PATTERNS, detectExternalTools, builtinChecks, runQuality, validateReviewEvidence, validateReleaseEvidence, walkFiles, resolveTestCommand };
