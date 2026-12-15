'use strict';

/**
 * DevEngine quality orchestrator — unified check contract (v1.1.1 closure).
 *
 * Every check reports one of five statuses: pass | fail | incomplete | not_applicable | error.
 * Overall aggregation: any fail → fail; else any error → error; else any required check
 * incomplete/not_applicable → incomplete; else pass. Only `pass` exits 0.
 *
 * v1.1.1 changes:
 *  - UI review necessity is derived from project config (ui_scope), current change/version scope,
 *    and UI source files — not assumed not_applicable when --ui is omitted.
 *  - --visual-findings is forwarded to PDE so subjective criteria can be completed (normal G5 path).
 *  - --import-pde-report imports an existing PDE report after strict validation (schema, recomputed
 *    aggregation, coverage/target/gates, screenshot evidence, freshness, staleness vs latest code mtime).
 *  - Reports embed code, requirements and quality-policy snapshots plus explicit snapshot degradation.
 *  - validateReviewEvidence re-verifies schema, required checks, check evidence, policy match and
 *    recomputed aggregation instead of trusting a self-declared status=pass.
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const pde = require('./pde');
const snapshot = require('./snapshot');

const STATUSES = ['pass', 'fail', 'incomplete', 'not_applicable', 'error'];
const REPORT_SCHEMA_VERSION = 2;
const PDE_REPORT_SCHEMA_VERSION = 1;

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

const SKIP_WALK = new Set(['.git', 'node_modules', '.venv', 'venv', 'dist', 'build', '.next', 'coverage', '.devengine', '.pde', 'vendor', '__pycache__', 'openspec', 'docs']);
const TEXT_EXT = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.go', '.rs', '.java', '.kt', '.rb', '.php', '.yml', '.yaml', '.json', '.toml', '.env', '.md', '.txt', '.html', '.css', '.sh', '.ini', '.conf']);
const MAX_FILE_BYTES = 2 * 1024 * 1024;

const UI_EXT_ALWAYS = new Set(['.html', '.htm', '.css', '.scss', '.less', '.vue', '.svelte']);
const UI_CODE_EXT = new Set(['.jsx', '.tsx', '.js', '.ts']);
const UI_PATH_HINT = /(^|\/)(pages?|views?|screens?|components?|ui|layouts?|styles?|themes?|frontend|web|client)(\/|$)/i;
const UI_TEXT_HINT = /(<[A-Z][A-Za-z0-9]*[\s>]|className\s*=|class\s*=\s*["'{]|document\.createElement|styled\.|css`|@tailwind|design-token|design system|界面|页面|组件|布局|交互|样式|配色|视觉)/i;
const UI_CHANGE_KEYWORDS = /(\bui\b|\bux\b|界面|页面|设计|前端|布局|交互|组件|视图|样式|视觉|响应式|dashboard|仪表盘|form|表单|button|按钮|layout|style|css|frontend|screen|page|view|component|theme|responsive|redesign|design system|design\.md)/i;
const PDE_CRITERIA = ['visual_consistency', 'information_hierarchy', 'space_and_layout', 'interaction_efficiency', 'typography', 'visual_craft', 'responsive_and_edge_states', 'accessibility'];
const PDE_VERDICTS = ['pass', 'pass_with_notes', 'needs_visual_review', 'needs_work', 'fail', 'incomplete'];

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
  return [...new Set(out)];
}

function realResolve(p) { try { return path.resolve(fs.realpathSync(p)); } catch { return path.resolve(p); } }
function isInside(rootReal, target) { const t = realResolve(target); return t === rootReal || t.startsWith(rootReal + path.sep); }

// ---------- UI review necessity ----------
function detectUiSignals(root, projectCfg, state) {
  const files = [];
  const uiFiles = [];
  for (const file of walkFiles(root, 4000)) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const ext = path.extname(file).toLowerCase();
    files.push(rel);
    if (UI_EXT_ALWAYS.has(ext)) { uiFiles.push(rel); continue; }
    if (UI_CODE_EXT.has(ext)) {
      if (UI_PATH_HINT.test(rel)) { uiFiles.push(rel); continue; }
      try {
        const text = fs.readFileSync(file, 'utf8').slice(0, 65536);
        if (UI_TEXT_HINT.test(text)) uiFiles.push(rel);
      } catch { /* ignore */ }
    }
  }
  const scopeTexts = [];
  const pcfg = projectCfg || {};
  const st = state || {};
  const changeId = st.current_change || pcfg.active_change || null;
  const cv = st.current_version || {};
  for (const item of [...(cv.in_scope || []), ...(cv.optional || [])]) scopeTexts.push(String(item));
  if (cv.goal) scopeTexts.push(String(cv.goal));
  const activeChanges = [];
  try {
    const chDir = path.join(root, 'openspec', 'changes');
    for (const e of fs.readdirSync(chDir, { withFileTypes: true })) if (e.isDirectory() && e.name !== 'archive') activeChanges.push(e.name);
  } catch { /* none */ }
  activeChanges.sort();
  for (const id of activeChanges) {
    scopeTexts.push(id);
    const dir = path.join(root, 'openspec', 'changes', id);
    for (const n of ['proposal.md', 'design.md', 'tasks.md']) {
      const p = path.join(dir, n);
      if (fs.existsSync(p)) scopeTexts.push(u.readText(p, '').slice(0, 12000));
    }
  }
  if (changeId && !activeChanges.includes(changeId)) scopeTexts.push(changeId);
  const scopeText = scopeTexts.join('\n');
  const changeMentionsUi = UI_CHANGE_KEYWORDS.test(scopeText);
  return {
    ui_files: uiFiles.slice(0, 20),
    ui_file_count: uiFiles.length,
    ui_file_signal: uiFiles.length > 0,
    change_mentions_ui: changeMentionsUi,
    scope_text_length: scopeText.length,
    current_change: changeId,
    active_changes: activeChanges,
    files_scanned: files.length,
  };
}

function determineUiReviewNeed(root, projectCfg, state, opts, policy) {
  const uiScope = String((opts.uiScope !== undefined && opts.uiScope !== null) ? opts.uiScope : ((policy && policy.ui_scope) || 'auto')).toLowerCase();
  const signals = detectUiSignals(root, projectCfg, state);
  if (opts.uiTarget && opts.noUi) return { required: true, reason: 'both --ui and --no-ui provided (ui review required; remove --no-ui)', signals, ui_scope: uiScope };
  if (opts.uiTarget) return { required: true, reason: '--ui target provided', signals, ui_scope: uiScope };
  if (uiScope === 'required') return { required: true, reason: 'project config ui_scope=required', signals, ui_scope: uiScope };
  if (['not_applicable', 'none', 'false', 'off'].includes(uiScope)) return { required: false, reason: `project config ui_scope=${uiScope}`, signals, ui_scope: uiScope };
  if (opts.noUi) return { required: false, reason: 'explicit --no-ui', signals, ui_scope: uiScope };
  if (signals.change_mentions_ui) return { required: true, reason: 'current change/version scope mentions UI work', signals, ui_scope: uiScope };
  if (signals.ui_file_signal) return { required: true, reason: `UI source files detected (${signals.ui_file_count}: ${signals.ui_files.slice(0, 3).join(', ')})`, signals, ui_scope: uiScope };
  return { required: false, reason: 'no UI signals (auto)', signals, ui_scope: uiScope };
}

// ---------- PDE verification helpers ----------
function validatePdeReport(reportPath, root, projectCfg, policy) {
  const reasons = [];
  const out = { valid: false, reasons, report: null, report_path: reportPath, report_rel: null };
  if (!reportPath) { reasons.push('PDE report path missing'); return out; }
  const abs = path.resolve(reportPath);
  if (!fs.existsSync(abs)) { reasons.push(`PDE report not found: ${abs}`); return out; }
  const rootReal = realResolve(root);
  if (!isInside(rootReal, abs)) { reasons.push('PDE report must be inside the project directory'); return out; }
  out.report_rel = path.relative(root, abs).split(path.sep).join('/');
  let report;
  try { report = JSON.parse(fs.readFileSync(abs, 'utf8')); } catch (e) { reasons.push(`PDE report is not valid JSON: ${e.message}`); return out; }
  if (!report || typeof report !== 'object') { reasons.push('PDE report root is not an object'); return out; }
  out.report = report;
  if (report.schema_version !== PDE_REPORT_SCHEMA_VERSION) reasons.push(`unsupported PDE report schema_version: ${report.schema_version} (expected ${PDE_REPORT_SCHEMA_VERSION})`);
  const sc = report.scoring;
  if (!sc || typeof sc !== 'object') { reasons.push('PDE report missing scoring'); return out; }
  if (!PDE_VERDICTS.includes(sc.verdict)) reasons.push(`unsupported PDE verdict: ${sc.verdict}`);
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!sc.criteria || typeof sc.criteria !== 'object') reasons.push('PDE report missing scoring.criteria');
  else for (const k of PDE_CRITERIA) if (!sc.criteria[k] || typeof sc.criteria[k] !== 'object') reasons.push(`PDE report missing criteria.${k}`);
  if (!num(sc.total_score)) reasons.push('PDE scoring.total_score missing/non-numeric');
  if (!num(sc.score_coverage_weight)) reasons.push('PDE scoring.score_coverage_weight missing/non-numeric');
  if (typeof sc.partial_score !== 'boolean') reasons.push('PDE scoring.partial_score missing/boolean');
  if (!Array.isArray(sc.gates_triggered)) reasons.push('PDE scoring.gates_triggered missing/array');
  if (!sc.severity_counts || typeof sc.severity_counts !== 'object') reasons.push('PDE scoring.severity_counts missing/object');
  // Recompute aggregation from criteria; reject tampered totals/coverage/partial_score.
  if (sc.criteria && typeof sc.criteria === 'object') {
    let coveredW = 0; let weighted = 0; let totalW = 0;
    for (const k of PDE_CRITERIA) {
      const c = sc.criteria[k];
      if (!c || typeof c !== 'object') continue;
      if (num(c.normalized_weight)) totalW += c.normalized_weight;
      if (num(c.final_score)) { const nw = num(c.normalized_weight) ? c.normalized_weight : 0; coveredW += nw; weighted += c.final_score * nw; }
    }
    if (totalW <= 0) reasons.push('PDE criteria missing normalized weights');
    else if (coveredW <= 0) reasons.push('PDE report has no scored criteria');
    else {
      const expectedCoverage = Number(coveredW.toFixed(3));
      if (Math.abs(expectedCoverage - sc.score_coverage_weight) > 0.01) reasons.push(`PDE coverage inconsistent: reported ${sc.score_coverage_weight}, recomputed ${expectedCoverage}`);
      const expectedTotal = Math.round(weighted / coveredW);
      if (!num(sc.total_score) || Math.abs(expectedTotal - sc.total_score) > 1) reasons.push(`PDE total_score inconsistent: reported ${sc.total_score}, recomputed ${expectedTotal}`);
      if (typeof sc.partial_score === 'boolean' && sc.partial_score !== (coveredW < 0.999)) reasons.push(`PDE partial_score inconsistent: reported ${sc.partial_score}, recomputed ${coveredW < 0.999}`);
    }
  }
  if (sc.severity_counts) {
    if ((sc.severity_counts.critical || 0) > 0 && ['pass', 'pass_with_notes'].includes(sc.verdict)) reasons.push('PDE verdict pass despite critical findings');
    if ((sc.severity_counts.high || 0) > 0 && ['pass', 'pass_with_notes'].includes(sc.verdict)) reasons.push('PDE verdict pass despite high findings');
  }
  if (Array.isArray(sc.gates_triggered) && sc.gates_triggered.length > 0 && ['pass', 'pass_with_notes'].includes(sc.verdict)) reasons.push('PDE verdict pass despite triggered gates');
  const ev = report.evidence;
  if (!ev || typeof ev !== 'object') reasons.push('PDE report missing evidence');
  else {
    const visualMode = ev.visual_mode;
    if (visualMode !== 'playwright_core' && visualMode !== 'static_checks_only') reasons.push(`PDE evidence.visual_mode missing/unsupported: ${visualMode}`);
    if (visualMode === 'playwright_core') {
      if (!Array.isArray(ev.screenshots) || ev.screenshots.length === 0) reasons.push('PDE report has visual_mode=playwright_core but no screenshots');
      else {
        let bad = 0; let checked = 0;
        for (const s of ev.screenshots) {
          const p = s && s.path ? (path.isAbsolute(s.path) ? s.path : path.resolve(path.dirname(abs), s.path)) : null;
          if (!p || !fs.existsSync(p)) { bad++; continue; }
          try { const st = fs.statSync(p); if (!st.isFile() || st.size < 100) bad++; else checked++; } catch { bad++; }
        }
        if (bad > 0 || checked === 0) reasons.push(`PDE screenshot evidence invalid (${bad} missing/small of ${ev.screenshots.length})`);
      }
    }
    if (visualMode === 'static_checks_only' && ['pass', 'pass_with_notes'].includes(sc.verdict)) reasons.push('PDE verdict pass in static_checks_only mode is invalid (no real screenshots)');
  }
  if (!report.visual_review || typeof report.visual_review !== 'object') reasons.push('PDE report missing visual_review section');
  const maxAge = (policy && policy.max_evidence_age_days) || 7;
  const age = ageDays(report.reviewed_at);
  if (age === null) reasons.push('PDE report reviewed_at missing/invalid');
  else if (age > maxAge) reasons.push(`PDE report is stale (${age.toFixed(1)} days old > max ${maxAge} days)`);
  const reviewedTs = Date.parse(report.reviewed_at || '');
  try {
    const relReport = path.relative(root, abs).split(path.sep).join('/');
    const latestMtime = snapshot.latestCodeMtime(root, { excludeRelPaths: [relReport] });
    if (Number.isFinite(reviewedTs) && latestMtime > reviewedTs + 75) reasons.push('PDE report predates the latest code change (stale evidence; re-run PDE review)');
  } catch { /* ignore */ }
  const requireCoverage = policy ? policy.pde_min_coverage : 1;
  const target = Number((policy && policy.pde_quality_target !== null && policy.pde_quality_target !== undefined) ? policy.pde_quality_target : (sc.quality_target || 85));
  if (['pass', 'pass_with_notes'].includes(sc.verdict)) {
    if (num(sc.score_coverage_weight) && sc.score_coverage_weight + 1e-9 < requireCoverage) reasons.push(`PDE coverage ${sc.score_coverage_weight} below required ${requireCoverage}`);
    if (num(sc.total_score) && sc.total_score < target) reasons.push(`PDE total_score ${sc.total_score} below required target ${target}`);
  }
  out.valid = ['pass', 'pass_with_notes'].includes(sc.verdict) && reasons.length === 0;
  out.derived = { verdict: sc.verdict, coverage: sc.score_coverage_weight, total_score: sc.total_score, target, require_coverage: requireCoverage };
  return out;
}

function pdeCheckFromReport(rep, requireCoverage, target, extra = {}) {
  const sc = rep.scoring;
  const coverage = typeof sc.score_coverage_weight === 'number' ? sc.score_coverage_weight : null;
  const evidence = { pde_verdict: sc.verdict, total_score: sc.total_score, coverage, gates: sc.gates_triggered || [], report_path: extra.report_path || null, source: extra.source || 'live' };
  const title = 'UI/UX visual review (PDE)';
  if (sc.verdict === 'fail') return check('pde_visual', title, 'fail', `PDE verdict=fail, triggers: ${(sc.gates_triggered || []).join(', ') || 'none'}`, { required: true, evidence });
  if (sc.verdict === 'needs_work') return check('pde_visual', title, 'fail', `PDE verdict=needs_work (score ${sc.total_score}/${target})`, { required: true, evidence });
  if (sc.verdict === 'incomplete') return check('pde_visual', title, 'incomplete', 'PDE verdict=incomplete (no criteria scored)', { required: true, evidence });
  if (sc.verdict === 'needs_visual_review') return check('pde_visual', title, 'incomplete', `PDE verdict=needs_visual_review (coverage ${coverage}, required ${requireCoverage})`, { required: true, evidence });
  if (sc.verdict === 'pass_with_notes' || sc.verdict === 'pass') {
    if (coverage === null) return check('pde_visual', title, 'error', 'PDE report missing score_coverage_weight', { required: true, evidence });
    if (coverage + 1e-9 < requireCoverage) return check('pde_visual', title, 'incomplete', `PDE coverage ${coverage} below required ${requireCoverage}`, { required: true, evidence });
    if (typeof sc.total_score === 'number' && sc.total_score < target) return check('pde_visual', title, 'fail', `PDE score ${sc.total_score} below target ${target}`, { required: true, evidence });
    return check('pde_visual', title, 'pass', `PDE verdict=${sc.verdict} score=${sc.total_score}/${target} coverage=${coverage}`, { required: true, evidence });
  }
  return check('pde_visual', title, 'error', `unknown PDE verdict: ${sc.verdict}`, { required: true, evidence });
}

function buildPdeState(rep, reportPath, outDir, source) {
  const sc = rep.scoring;
  return {
    available: true, source, target: rep.target, verdict: sc.verdict, total_score: sc.total_score,
    coverage: sc.score_coverage_weight, partial_score: !!sc.partial_score, quality_target: sc.quality_target,
    gates: sc.gates_triggered || [], severity_counts: sc.severity_counts || {},
    out_dir: outDir || (reportPath ? path.dirname(reportPath) : null), report_path: reportPath || null,
    visual_mode: rep.evidence ? rep.evidence.visual_mode : null,
    screenshots: rep.evidence && rep.evidence.screenshots ? rep.evidence.screenshots.map((s) => s.path) : [],
    reviewed_at: rep.reviewed_at || null,
  };
}

function aggregateChecks(checks) {
  if (!Array.isArray(checks)) return { status: 'error', reason: 'checks is not an array' };
  const hasFail = checks.some((c) => c.status === 'fail');
  const hasError = checks.some((c) => c.status === 'error');
  const requiredIncomplete = checks.filter((c) => c.required === true && ['incomplete', 'not_applicable', 'error', 'fail'].includes(c.status));
  let status;
  if (hasFail) status = 'fail';
  else if (hasError) status = 'error';
  else if (requiredIncomplete.length > 0) status = 'incomplete';
  else if (!checks.some((c) => c.status === 'pass')) status = 'incomplete';
  else status = 'pass';
  return { status, has_fail: hasFail, has_error: hasError, required_incomplete: requiredIncomplete.length };
}

function effectivePolicy(root, projectCfg, overrides = {}) {
  const defaults = require('./config').loadDefaults();
  const pcfg = projectCfg || {};
  const q = { ...(defaults.quality || {}), ...(pcfg.quality || {}) };
  if (overrides.requiredTools) q.required_tools = expandToolList(overrides.requiredTools);
  return q;
}

// ---------- main quality run ----------
async function runQuality(root, opts = {}) {
  const defaults = require('./config').loadDefaults();
  const cfgLib = require('./config');
  const projInspect = cfgLib.inspectProjectConfig(root);
  const projectCfg = projInspect.config || {};
  const q = effectivePolicy(root, projectCfg, opts);
  const mode = (projectCfg.default_mode || 'standard');
  const ranAt = u.isoNow();
  const stateInsp = cfgLib.inspectState(root);
  const stateObj = stateInsp.state || {};
  const policyInfo = snapshot.capturePolicy(projectCfg, defaults);
  const policy = policyInfo.policy;

  let codeSnapshot = null;
  let snapshotError = null;
  try { codeSnapshot = snapshot.capture(root, { excludeRelPaths: opts.excludeRelPaths || [] }); } catch (e) { snapshotError = e.message; }

  const checks = [];
  const extraTop = { ui_review: null, pde_source: null };

  // ---------- 0. project config integrity ----------
  if (projInspect.corrupted) checks.push(check('project_config', 'Project config (.devengine/project.yaml)', 'error', `project.yaml cannot be parsed: ${projInspect.error}`, { required: true }));
  else checks.push(check('project_config', 'Project config (.devengine/project.yaml)', 'pass', projInspect.exists ? 'parsed' : 'not present (using defaults)', { required: true }));

  // ---------- 1. builtin secret scan + snapshot ----------
  let builtin = { files_scanned: 0, files_total: 0, secret_hits: [], scan_errors: [], todo_fixme_count: 0, large_files: [] };
  try {
    builtin = builtinChecks(root);
    if (builtin.secret_hits.length > 0) checks.push(check('builtin_secrets', 'Built-in secret scan', 'fail', `${builtin.secret_hits.length} potential secret(s) detected`, { required: true, evidence: { hits: builtin.secret_hits.slice(0, 20) } }));
    else if (builtin.scan_errors.length > 0 && builtin.files_scanned === 0) checks.push(check('builtin_secrets', 'Built-in secret scan', 'error', `could not scan files: ${builtin.scan_errors[0].error}`, { required: true }));
    else checks.push(check('builtin_secrets', 'Built-in secret scan', 'pass', `scanned ${builtin.files_scanned} files, 0 secret hits`, { required: true }));
  } catch (e) {
    checks.push(check('builtin_secrets', 'Built-in secret scan', 'error', `builtin scan failed: ${e.message}`, { required: true }));
  }
  if (snapshotError || !codeSnapshot) checks.push(check('code_snapshot', 'Code snapshot binding', 'error', `unable to capture code snapshot: ${snapshotError || 'unknown'}`, { required: true }));
  else {
    const c = codeSnapshot.code || codeSnapshot;
    const d = (c.degradation || {});
    const deg = d.degraded ? ` [degraded: ${d.note}]` : '';
    checks.push(check('code_snapshot', 'Code snapshot binding', 'pass', `${c.is_git ? `git ${String(c.commit || '').slice(0, 8)}@${c.branch || '?'}${c.dirty ? ' (dirty)' : ''}` : 'non-git'} · fp ${String(c.fingerprint).slice(0, 12)}${deg}`, { required: true, evidence: { degradation: d || null } }));
  }

  // ---------- 2. UI review necessity ----------
  const uiNeed = determineUiReviewNeed(root, projectCfg, stateObj, opts, policy);
  const uiRequired = !!uiNeed.required;
  extraTop.ui_review = { required: uiRequired, reason: uiNeed.reason, ui_scope: uiNeed.ui_scope, signals: { ui_file_count: uiNeed.signals.ui_file_count, ui_file_signal: uiNeed.signals.ui_file_signal, change_mentions_ui: uiNeed.signals.change_mentions_ui, current_change: uiNeed.signals.current_change, active_changes: uiNeed.signals.active_changes } };

  // ---------- 3. tests ----------
  const requireTests = q.require_tests !== false && opts.requireTests !== false && mode !== 'explore';
  const testsRequested = !!opts.runTests;
  let testsResult = null;
  if (!requireTests && !testsRequested) checks.push(check('tests', 'Test suite', 'not_applicable', 'tests not required for this mode/configuration', { required: false }));
  else if (!testsRequested) {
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

  // ---------- 4. external tools ----------
  const toolsAvailable = detectExternalTools();
  const skipTools = new Set((opts.skipTools || []).map(String));
  const noExternal = !!opts.noExternalTools;
  const toolResults = []; const skipped = []; const optionalNotInstalled = [];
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

  // ---------- 5. PDE visual review (live / visual-findings / imported report) ----------
  let pdeState = null;
  const requireCoverage = Number(q.pde && q.pde.min_coverage !== undefined ? q.pde.min_coverage : (q.require_pde_coverage !== undefined ? q.require_pde_coverage : 1));
  const qualityTargetDefault = (q.pde && q.pde.quality_target) || null;

  if (opts.importPdeReport) {
    const importPath = path.resolve(String(opts.importPdeReport));
    const v = validatePdeReport(importPath, root, projectCfg, policy);
    if (!v.valid) {
      pdeState = { available: true, source: 'imported_pde_report', import_rejected: true, reasons: v.reasons, report_path: importPath, report_rel: v.report_rel };
      checks.push(check('pde_visual', 'UI/UX visual review (PDE, imported report)', 'incomplete', `PDE report rejected: ${v.reasons.join('; ')}`, { required: true, evidence: { report_path: importPath, reasons: v.reasons } }));
    } else {
      const rep = v.report;
      const target = Number(qualityTargetDefault !== null ? qualityTargetDefault : (rep.scoring.quality_target || 85));
      pdeState = buildPdeState(rep, importPath, path.dirname(importPath), 'imported_pde_report');
      pdeState.min_coverage_required = requireCoverage;
      extraTop.pde_source = 'imported_pde_report';
      checks.push(pdeCheckFromReport(rep, requireCoverage, target, { report_path: importPath, source: 'imported_pde_report' }));
    }
  } else if (opts.uiTarget) {
    const pdeExtra = [];
    let vfPath = null;
    if (opts.visualFindings) {
      if (typeof opts.visualFindings === 'string') vfPath = path.resolve(opts.visualFindings);
      else {
        vfPath = path.join(root, '.devengine', 'reviews', `visual-findings-${Date.now()}.json`);
        u.ensureDir(path.dirname(vfPath));
        fs.writeFileSync(vfPath, JSON.stringify(opts.visualFindings, null, 2));
      }
      if (!fs.existsSync(vfPath)) {
        checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'error', `--visual-findings file not found: ${vfPath}`, { required: true }));
        pdeState = { available: true, visual_findings_error: 'file not found', visual_findings_path: vfPath };
      } else {
        let vfData = null; try { vfData = JSON.parse(fs.readFileSync(vfPath, 'utf8')); } catch { vfData = null; }
        if (!vfData || typeof vfData !== 'object') {
          checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'error', '--visual-findings is not valid JSON', { required: true }));
          pdeState = { available: true, visual_findings_error: 'invalid json', visual_findings_path: vfPath };
        } else pdeExtra.push('--visual-findings', vfPath);
      }
    }
    if (!checks.some((c) => c.id === 'pde_visual')) {
      const pdeRes = pde.review(opts.uiTarget, pdeExtra, root);
      if (pdeRes.degraded) {
        pdeState = { available: false, degraded: true, reason: pdeRes.reason || 'PDE unavailable', recommendation: 'Run project DESIGN.md / existing visual checks manually and tell the user PDE is unavailable.' };
        checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'incomplete', `PDE unavailable: ${pdeState.reason}`, { required: true }));
      } else if (!pdeRes.parsed || !pdeRes.parsed.report || !pdeRes.parsed.report.scoring) {
        pdeState = { available: true, degraded: false, parse_error: true, raw_excerpt: String(pdeRes.stdout || pdeRes.stderr || '').slice(0, 500), exit: pdeRes.status };
        checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'error', `PDE output could not be parsed (exit ${pdeRes.status})`, { required: true }));
      } else {
        const rep = pdeRes.parsed.report;
        const reportPath = pdeRes.parsed.out_dir ? path.join(pdeRes.parsed.out_dir, 'report.json') : null;
        const target = Number(qualityTargetDefault !== null ? qualityTargetDefault : (rep.scoring.quality_target || 85));
        pdeState = buildPdeState(rep, reportPath, pdeRes.parsed.out_dir, 'live_pde_review');
        pdeState.min_coverage_required = requireCoverage;
        if (vfPath) pdeState.visual_findings_path = vfPath;
        extraTop.pde_source = 'live_pde_review';
        const chk = pdeCheckFromReport(rep, requireCoverage, target, { report_path: reportPath, source: 'live_pde_review' });
        if (vfPath) chk.evidence = { ...(chk.evidence || {}), visual_findings_path: vfPath };
        checks.push(chk);
      }
    }
  } else if (uiRequired) {
    pdeState = { available: true, source: 'not_run', required: true, reason: uiNeed.reason };
    checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'incomplete', `UI review required (${uiNeed.reason}) but no --ui target or --import-pde-report was provided`, { required: true, evidence: { ui_review: extraTop.ui_review } }));
  } else {
    checks.push(check('pde_visual', 'UI/UX visual review (PDE)', 'not_applicable', `no UI review required (${uiNeed.reason})`, { required: false }));
  }

  // ---------- 6. independence ----------
  const requireIndependent = !!(q.require_independent_review);
  const independent = !!opts.independent;
  const independence = {
    current_session: independent ? 'independent_context' : 'same_session_self_review',
    independent_review_completed: independent, required: requireIndependent,
    note: independent ? 'Reviewer was executed in a separate context/session/model.' : 'UNVERIFIED INDEPENDENCE: reviewer is the same agent/session as implementation. Treat as self-review; independent review not yet performed.',
  };
  checks.push(check('independent_review', 'Independent review', independent ? 'pass' : (requireIndependent ? 'incomplete' : 'not_applicable'), independent ? 'independence declared via --independent' : 'same-session self review only', { required: requireIndependent }));

  // ---------- aggregate ----------
  const agg = aggregateChecks(checks);
  const status = agg.status;
  const blockers = checks.filter((c) => c.status === 'fail' || c.status === 'error').map((c) => `${c.id}: ${c.details}`);
  const incompleteReasons = checks.filter((c) => c.required && (c.status === 'incomplete' || c.status === 'not_applicable')).map((c) => `${c.id}: ${c.details}`);
  const missingChecks = checks.filter((c) => ['incomplete', 'error'].includes(c.status)).map((c) => `${c.id}: ${c.details}`);

  return {
    schema_version: REPORT_SCHEMA_VERSION, ran_at: ranAt, project_root: root, status, passed: status === 'pass', verdict: status, exit_code: status === 'pass' ? 0 : 1,
    blockers, incomplete_reasons: incompleteReasons, missing_checks: missingChecks, checks, independence,
    code_snapshot: codeSnapshot,
    requirements_snapshot: codeSnapshot ? codeSnapshot.requirements : null,
    policy_snapshot: policyInfo,
    ui_review: extraTop.ui_review,
    pde_source: extraTop.pde_source,
    config_used: {
      mode, require_tests: requireTests, required_tools: q.required_tools || q.tools_required || [], optional_tools: q.optional_tools || [],
      pde_min_coverage: requireCoverage, max_evidence_age_days: q.max_evidence_age_days || 7, require_independent_review: requireIndependent,
      ui_review_required: uiRequired, ui_scope: uiNeed.ui_scope, policy_fingerprint: policyInfo.fingerprint,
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

/**
 * Validate a saved DevEngine review report against current project state, policy, requirements and code.
 * Re-builds the verdict from checks and required check set — never trusts a self-declared status=pass.
 */
function validateReviewEvidence(reportPath, root, projectCfg = null) {
  const cfgLib = require('./config');
  const defaults = cfgLib.loadDefaults();
  const pcfg = projectCfg || cfgLib.loadProjectConfig(root) || {};
  const q = effectivePolicy(root, pcfg);
  const policy = snapshot.capturePolicy(pcfg, defaults);
  const maxAge = q.max_evidence_age_days || 7;
  const out = { valid: false, reasons: [], report: null, report_path: reportPath };
  const fail = (msg) => { out.reasons.push(msg); };
  if (!reportPath || !fs.existsSync(reportPath)) { fail(`evidence report not found: ${reportPath}`); return out; }
  const absReport = path.resolve(reportPath);
  if (!isInside(realResolve(root), absReport)) { fail('evidence report must be inside the project directory'); return out; }
  let report;
  try { report = JSON.parse(fs.readFileSync(absReport, 'utf8')); } catch (e) { fail(`evidence report is not valid JSON: ${e.message}`); return out; }
  if (!report || typeof report !== 'object' || Array.isArray(report)) { fail('evidence report root must be an object'); return out; }
  if (report.schema_version !== REPORT_SCHEMA_VERSION) fail(`unsupported/ missing report schema_version: ${report.schema_version} (require ${REPORT_SCHEMA_VERSION})`);
  if (!STATUSES.includes(report.status)) fail(`unsupported report status: ${report.status}`);
  if (typeof report.passed !== 'boolean') fail('report.passed missing or non-boolean');
  if (typeof report.exit_code !== 'number') fail('report.exit_code missing or non-numeric');
  if (!Array.isArray(report.checks) || report.checks.length === 0) { fail('report.checks missing or empty'); return out; }
  const seen = new Set();
  for (const c of report.checks) {
    if (!c || typeof c !== 'object') { fail('report.checks contains non-object entry'); continue; }
    if (typeof c.id !== 'string' || !c.id) fail('check missing id');
    else if (seen.has(c.id)) fail(`duplicate check id: ${c.id}`);
    else seen.add(c.id);
    if (!STATUSES.includes(c.status)) fail(`check ${c.id || '?'} has invalid status: ${c.status}`);
    if (typeof c.required !== 'boolean') fail(`check ${c.id || '?'} missing boolean required flag`);
  }
  if (report.ran_at && ageDays(report.ran_at) === null) fail('report ran_at invalid');
  if (realResolve(root) !== realResolve(report.project_root || '')) fail('report belongs to a different project root');
  out.report = report;
  const byId = new Map();
  for (const c of report.checks) if (c && typeof c === 'object' && typeof c.id === 'string' && !byId.has(c.id)) byId.set(c.id, c);

  const agg = aggregateChecks(report.checks);
  if (report.status !== agg.status) fail(`reported status ${report.status} does not match recomputed status ${agg.status} from checks`);
  if (report.passed !== (agg.status === 'pass')) fail(`report.passed=${report.passed} inconsistent with recomputed status ${agg.status}`);
  if (report.exit_code !== (agg.status === 'pass' ? 0 : 1)) fail(`report.exit_code=${report.exit_code} inconsistent with recomputed status ${agg.status}`);

  const mode = pcfg.default_mode || 'standard';
  const requireTests = q.require_tests !== false && mode !== 'explore';
  const requireIndependent = !!(q.require_independent_review);
  const requiredToolIds = expandToolList(q.required_tools || q.tools_required || []).map((t) => `tool:${t}`);
  const reportUiRequired = !!(report.ui_review && report.ui_review.required === true) || !!(report.config_used && report.config_used.ui_review_required === true);
  const stateCur = cfgLib.inspectState(root).state || {};
  const uiNow = determineUiReviewNeed(root, pcfg, stateCur, { uiScope: q.ui_scope }, policy.policy);
  if (uiNow.required && !reportUiRequired) fail(`UI review is now required (${uiNow.reason}) but report did not require/perform it`);
  const uiRequiredForReport = reportUiRequired || uiNow.required;
  const requiredIds = ['builtin_secrets', 'code_snapshot'];
  if (requireTests) requiredIds.push('tests');
  if (uiRequiredForReport) requiredIds.push('pde_visual');
  for (const id of requiredIds) {
    const c = byId.get(id);
    if (!c) { fail(`required check missing from report: ${id}`); continue; }
    if (c.required !== true) fail(`required check ${id} is not marked required in report`);
    if (c.status !== 'pass') fail(`required check ${id} status is ${c.status} (must be pass)`);
  }
  for (const id of requiredToolIds) {
    const c = byId.get(id);
    if (!c) { fail(`required tool check missing from report: ${id}`); continue; }
    if (c.status !== 'pass') fail(`required tool ${id} status is ${c.status}`);
  }
  if (requireIndependent) {
    const c = byId.get('independent_review');
    if (!c || c.status !== 'pass') fail('policy requires independent review but report lacks independent_review=pass');
    if (!(report.independence && report.independence.independent_review_completed === true)) fail('policy requires independent_review_completed=true');
  }

  if (requireTests) {
    const t = report.tests;
    if (!t || t.ran !== true) fail('tests check required but report.tests.ran is not true');
    else if (t.ok !== true || t.exit !== 0) fail(`tests did not pass (ok=${t.ok}, exit=${t.exit})`);
    const tc = byId.get('tests');
    if (tc && (!tc.evidence || tc.evidence.exit !== 0 || !tc.evidence.command)) fail('tests check missing execution evidence (command/exit=0)');
  }
  const secrets = byId.get('builtin_secrets');
  if (secrets && secrets.status === 'pass' && report.builtin && Array.isArray(report.builtin.secret_hits) && report.builtin.secret_hits.length > 0) fail('builtin_secrets=pass but builtin.secret_hits non-empty');
  if (uiRequiredForReport) {
    const pdeCheck = byId.get('pde_visual');
    const pdeInfo = report.pde;
    if (!pdeInfo || typeof pdeInfo !== 'object') fail('UI review required but report.pde summary missing');
    else {
      if (!['pass', 'pass_with_notes'].includes(pdeInfo.verdict)) fail(`report.pde.verdict is ${pdeInfo.verdict} (must be pass/pass_with_notes)`);
      const cov = pdeInfo.coverage;
      const minCov = Number(q.pde && q.pde.min_coverage !== undefined ? q.pde.min_coverage : (q.require_pde_coverage !== undefined ? q.require_pde_coverage : 1));
      if (typeof cov !== 'number' || cov + 1e-9 < minCov) fail(`report.pde.coverage ${cov} below required ${minCov}`);
      const target = Number((q.pde && q.pde.quality_target) || pdeInfo.quality_target || 85);
      if (typeof pdeInfo.total_score !== 'number' || pdeInfo.total_score < target) fail(`report.pde.total_score ${pdeInfo.total_score} below target ${target}`);
      if (Array.isArray(pdeInfo.gates) && pdeInfo.gates.length > 0) fail(`report.pde.gates triggered: ${pdeInfo.gates.join(', ')}`);
      if (!pdeCheck || pdeCheck.status !== 'pass') fail('pde_visual check missing or not pass');
      if (pdeInfo.source === 'imported_pde_report') {
        if (!pdeInfo.report_path || !fs.existsSync(pdeInfo.report_path)) fail('imported PDE report file no longer exists');
        else { const vp = validatePdeReport(pdeInfo.report_path, root, pcfg, policy.policy); if (!vp.valid) fail(`imported PDE report no longer valid: ${vp.reasons.join('; ')}`); }
      }
    }
  }

  const age = ageDays(report.ran_at);
  if (age === null) fail('report ran_at missing/invalid');
  else if (age > maxAge) fail(`report is stale (${age.toFixed(1)} days old > max ${maxAge})`);

  if (!report.code_snapshot || !report.code_snapshot.fingerprint) fail('report has no code snapshot');
  else {
    // Keep excluded_rel_paths (if any) by passing the combined snapshot; compare supports both shapes.
    const cmp = snapshot.compare(root, report.code_snapshot);
    if (!cmp.same) out.reasons.push(...cmp.reasons);
  }
  if (!report.requirements_snapshot || !report.requirements_snapshot.fingerprint) fail('report has no requirements snapshot (re-run devengine review)');
  else { const cmpR = snapshot.compareRequirements(root, report.requirements_snapshot); if (!cmpR.same) out.reasons.push(...cmpR.reasons); }
  if (!report.policy_snapshot || !report.policy_snapshot.fingerprint) fail('report has no policy snapshot (re-run devengine review)');
  else { const cmpP = snapshot.comparePolicy(pcfg, report.policy_snapshot); if (!cmpP.same) out.reasons.push(...cmpP.reasons); }

  const cu = report.config_used;
  if (!cu || typeof cu !== 'object') fail('report.config_used missing');
  else {
    if (typeof cu.policy_fingerprint !== 'string' || cu.policy_fingerprint !== policy.fingerprint) fail('report policy_fingerprint does not match current quality policy');
    if (cu.require_tests !== requireTests) fail(`report require_tests=${cu.require_tests} does not match current policy (${requireTests})`);
    const curReqTools = JSON.stringify(expandToolList(q.required_tools || q.tools_required || []).map(String).sort());
    const repReqTools = JSON.stringify((cu.required_tools || []).map(String).sort());
    if (curReqTools !== repReqTools) fail('report required_tools differs from current policy');
    const curMinCov = Number(q.pde && q.pde.min_coverage !== undefined ? q.pde.min_coverage : (q.require_pde_coverage !== undefined ? q.require_pde_coverage : 1));
    if (Number(cu.pde_min_coverage) !== curMinCov) fail(`report pde_min_coverage=${cu.pde_min_coverage} does not match current policy (${curMinCov})`);
    if (cu.require_independent_review !== requireIndependent) fail('report require_independent_review differs from current policy');
    if (cu.mode !== mode) fail(`report mode=${cu.mode} differs from current mode ${mode}`);
  }

  out.valid = out.reasons.length === 0;
  out.aggregate = agg;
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

module.exports = {
  STATUSES, REPORT_SCHEMA_VERSION, PDE_REPORT_SCHEMA_VERSION, PDE_CRITERIA, TOOLS, SECRET_PATTERNS,
  detectExternalTools, builtinChecks, runQuality, validateReviewEvidence, validateReleaseEvidence, validatePdeReport,
  determineUiReviewNeed, detectUiSignals, aggregateChecks, walkFiles, resolveTestCommand,
};
