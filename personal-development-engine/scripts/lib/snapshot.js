'use strict';

/**
 * Evidence snapshots (v1.1.1):
 *   1. code snapshot         — Git commit/branch + content fingerprint of project source files
 *   2. requirements snapshot — fingerprint of requirement scope (OpenSpec specs/proposal, DESIGN.md,
 *                              current_version scope, current change, active changes)
 *   3. policy snapshot       — effective quality policy (mode, required tests/tools, PDE coverage/target,
 *                              evidence age, independence, ui_scope)
 *
 * Engine-generated runtime state and reports (.devengine/, .pde/, openspec/, docs/, vendor/) are excluded
 * from the code fingerprint so writing handoff/review output never invalidates evidence it just produced.
 * Callers may pass `excludeRelPaths` for custom report output files inside the project.
 *
 * Degradation is explicit: file scan truncation (max_files), large files hashed by size+mtime only
 * (content_hash_limit_bytes), and unreadable files (size+mtime fallback) are recorded in `degradation`.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const u = require('./util');

const EXCLUDE_DIRS = new Set([
  '.git', 'node_modules', '.venv', 'venv', 'dist', 'build', '.next', '.nuxt', '.svelte-kit',
  'coverage', '__pycache__', '.devengine', '.pde', 'openspec', 'docs', 'vendor', '.idea', '.vscode',
  'target', 'out', '.pytest_cache', '.mypy_cache', '.tox', '.cache',
]);
const EXCLUDE_ROOT_FILES = new Set(['AGENTS.md', 'README.md']);
const MAX_FILES = 20000;
const CONTENT_HASH_LIMIT = 2 * 1024 * 1024;
const SNAPSHOT_SCHEMA = 2;
const ALL_TOOL_NAMES = ['ruff', 'semgrep', 'gitleaks', 'trivy'];
const REQUIREMENT_EXTRA_FILES = ['DESIGN.md', 'docs/design/DESIGN.md'];

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function toPosix(p) { return p.split(path.sep).join('/'); }

function gitInfo(root) {
  const top = u.run('git', ['-C', root, 'rev-parse', '--show-toplevel'], { timeout: 8000 });
  if (!top.ok || !top.stdout.trim()) return null;
  const commit = u.run('git', ['-C', root, 'rev-parse', 'HEAD'], { timeout: 8000 });
  const branch = u.run('git', ['-C', root, 'rev-parse', '--abbrev-ref', 'HEAD'], { timeout: 8000 });
  const status = u.run('git', ['-C', root, 'status', '--porcelain'], { timeout: 8000 });
  const lines = status.ok ? status.stdout.split('\n').filter((l) => l.trim()) : [];
  return {
    is_git: true,
    repo_root: top.stdout.trim(),
    commit: commit.ok ? commit.stdout.trim() || null : null,
    branch: branch.ok ? branch.stdout.trim() || null : null,
    dirty_count: lines.length,
  };
}

function normalizeExclude(opts = {}) {
  const set = new Set();
  for (const p of opts.excludeRelPaths || []) {
    if (!p) continue;
    const rel = toPosix(path.relative(opts.root || '', path.resolve(opts.root || '', p)));
    set.add(rel);
  }
  return set;
}

function walkCodeItems(root, opts = {}) {
  const maxFiles = opts.maxFiles || MAX_FILES;
  const exclude = normalizeExclude({ ...opts, root });
  const out = [];
  let truncated = false;
  const walk = (dir, depth) => {
    if (depth > 8 || out.length > maxFiles) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (out.length > maxFiles) return;
      if (e.name.startsWith('.git')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (EXCLUDE_DIRS.has(e.name)) continue;
        walk(p, depth + 1);
        continue;
      }
      const rel = toPosix(path.relative(root, p));
      if (depth === 0 && EXCLUDE_ROOT_FILES.has(rel)) continue;
      if (exclude.has(rel)) continue;
      if (e.isSymbolicLink()) {
        try { out.push({ rel, type: 'symlink', target: fs.readlinkSync(p) }); } catch { /* ignore */ }
        continue;
      }
      if (e.isFile()) out.push({ rel, type: 'file', abs: p });
      if (out.length > maxFiles) { truncated = true; break; }
    }
  };
  walk(root, 0);
  if (out.length > maxFiles) { truncated = true; out.length = maxFiles; }
  return { items: out, truncated };
}

function hashFiles(items, { contentHashLimit = CONTENT_HASH_LIMIT } = {}) {
  const rows = [];
  const largeFiles = [];
  const unreadableFiles = [];
  for (const it of items) {
    if (it.type === 'symlink') { rows.push([it.rel, 'symlink', it.target]); continue; }
    let st;
    try { st = fs.statSync(it.abs); } catch (e) { unreadableFiles.push({ file: it.rel, error: e.code || e.message, mode: 'missing' }); rows.push([it.rel, 'missing', 'missing']); continue; }
    let digest; let mode;
    if (st.size <= contentHashLimit) {
      try { digest = sha256(fs.readFileSync(it.abs)); mode = 'sha256'; }
      catch (e) { mode = 'unreadable'; digest = `unreadable:${st.size}:${Math.floor(st.mtimeMs)}`; unreadableFiles.push({ file: it.rel, error: e.code || e.message, mode: 'size+mtime' }); }
    } else {
      mode = 'large'; digest = `large:${st.size}:${Math.floor(st.mtimeMs)}`;
      largeFiles.push({ file: it.rel, size: st.size, mode: 'size+mtime' });
    }
    rows.push([it.rel, st.size, digest, mode]);
  }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const fingerprint = sha256(JSON.stringify(rows));
  return { fingerprint, rows, largeFiles, unreadableFiles };
}

function degradationInfo({ truncated, largeFiles, unreadableFiles, maxFiles, contentHashLimit, files = null }) {
  const degraded = !!(truncated || largeFiles.length || unreadableFiles.length);
  return {
    degraded,
    truncated: !!truncated,
    max_files: maxFiles,
    content_hash_limit_bytes: contentHashLimit,
    large_file_count: largeFiles.length,
    unreadable_file_count: unreadableFiles.length,
    large_files: largeFiles.slice(0, 20),
    unreadable_files: unreadableFiles.slice(0, 20),
    files_hashed: files,
    note: degraded ? 'snapshot degraded: some files were truncated, large (hashed by size+mtime), or unreadable (size+mtime fallback)' : 'none',
  };
}

function captureCode(root, opts = {}) {
  const absRoot = path.resolve(root);
  const g = gitInfo(absRoot);
  const { items, truncated } = walkCodeItems(absRoot, opts);
  const hashed = hashFiles(items, { contentHashLimit: opts.contentHashLimit || CONTENT_HASH_LIMIT });
  const maxFiles = opts.maxFiles || MAX_FILES;
  const contentHashLimit = opts.contentHashLimit || CONTENT_HASH_LIMIT;
  const degradation = degradationInfo({ truncated, largeFiles: hashed.largeFiles, unreadableFiles: hashed.unreadableFiles, maxFiles, contentHashLimit, files: hashed.rows.length });
  return {
    is_git: !!g,
    commit: g ? g.commit : null,
    branch: g ? g.branch : null,
    dirty: g ? g.dirty_count > 0 : null,
    dirty_count: g ? g.dirty_count : null,
    repo_root: g ? g.repo_root : null,
    fingerprint: hashed.fingerprint,
    files_hashed: hashed.rows.length,
    files_total: hashed.rows.length,
    truncated: !!truncated,
    degradation,
    captured_at: u.isoNow(),
    algorithm: 'sha256(path+size+content|large:size+mtime|unreadable:size+mtime)',
  };
}

function collectRequirementItems(root) {
  const absRoot = path.resolve(root);
  const items = [];
  const addFile = (abs) => { try { if (fs.statSync(abs).isFile()) items.push({ rel: toPosix(path.relative(absRoot, abs)), type: 'file', abs }); } catch { /* missing */ } };
  const addTree = (dir, filterFn) => {
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { addTree(p, filterFn); continue; }
      if (!e.isFile()) continue;
      const rel = toPosix(path.relative(absRoot, p));
      if (filterFn && !filterFn(rel)) continue;
      items.push({ rel, type: 'file', abs: p });
    }
  };
  addTree(path.join(absRoot, 'openspec', 'specs'), (rel) => rel.endsWith('.md'));
  for (const f of REQUIREMENT_EXTRA_FILES) addFile(path.join(absRoot, f));
  // Current change proposal + delta specs (tasks/design are planning detail, not requirement scope)
  let cfgLib; try { cfgLib = require('./config'); } catch { cfgLib = null; }
  const pcfg = cfgLib ? cfgLib.loadProjectConfig(root) || {} : {};
  const insp = cfgLib ? cfgLib.inspectState(root) : { state: {} };
  const state = insp.state || {};
  const changeId = state.current_change || pcfg.active_change || null;
  const activeChanges = [];
  try { const chDir = path.join(absRoot, 'openspec', 'changes'); for (const e of fs.readdirSync(chDir, { withFileTypes: true })) if (e.isDirectory() && e.name !== 'archive') activeChanges.push(e.name); } catch { /* none */ }
  activeChanges.sort();
  if (changeId) {
    addFile(path.join(absRoot, 'openspec', 'changes', changeId, 'proposal.md'));
    addTree(path.join(absRoot, 'openspec', 'changes', changeId, 'specs'), (rel) => rel.endsWith('.md'));
  }
  // de-dup by rel
  const seen = new Set(); const unique = [];
  for (const it of items) { if (seen.has(it.rel)) continue; seen.add(it.rel); unique.push(it); }
  const cv = state.current_version || {};
  const scopeInfo = {
    current_change: changeId,
    active_changes: activeChanges,
    version: { name: cv.name || null, goal: cv.goal || '', in_scope: cv.in_scope || [], optional: cv.optional || [], out_of_scope: cv.out_of_scope || [] },
  };
  return { items: unique, scopeInfo };
}

function captureRequirements(root, opts = {}) {
  const maxFiles = opts.maxFiles || MAX_FILES;
  const contentHashLimit = opts.contentHashLimit || CONTENT_HASH_LIMIT;
  const { items, scopeInfo } = collectRequirementItems(root);
  const truncated = items.length > maxFiles;
  const bounded = truncated ? items.slice(0, maxFiles) : items;
  const hashed = hashFiles(bounded, { contentHashLimit });
  const scopeRows = [
    ['state:current_change', scopeInfo.current_change || ''],
    ['state:active_changes', JSON.stringify(scopeInfo.active_changes)],
    ['state:current_version', JSON.stringify(scopeInfo.version)],
  ];
  const fingerprint = sha256(JSON.stringify({ items: hashed.rows, scope: scopeRows }));
  const degradation = degradationInfo({ truncated, largeFiles: hashed.largeFiles, unreadableFiles: hashed.unreadableFiles, maxFiles, contentHashLimit, files: hashed.rows.length });
  return {
    schema_version: SNAPSHOT_SCHEMA,
    fingerprint,
    files_hashed: hashed.rows.length,
    files_total: items.length,
    truncated,
    scope: scopeInfo,
    degradation,
    captured_at: u.isoNow(),
    algorithm: 'sha256(requirement files + scope rows)',
  };
}

function expandTools(list) {
  const out = [];
  for (const item of list || []) {
    if (String(item) === 'all') { out.push(...ALL_TOOL_NAMES); continue; }
    out.push(String(item));
  }
  return [...new Set(out)].sort();
}

function normalizePolicy(projectCfg = {}, defaults = null) {
  const def = defaults || (() => { try { return require('./config').loadDefaults(); } catch { return {}; } })();
  const q = { ...((def && def.quality) || {}), ...((projectCfg && projectCfg.quality) || {}) };
  const pde = q.pde || {};
  const minCov = pde.min_coverage !== undefined ? pde.min_coverage : (q.require_pde_coverage !== undefined ? q.require_pde_coverage : 1);
  const target = pde.quality_target !== undefined ? pde.quality_target : (q.pde_quality_target !== undefined ? q.pde_quality_target : null);
  return {
    schema: 'devengine-quality-policy/v1',
    mode: (projectCfg && projectCfg.default_mode) || 'standard',
    require_tests: q.require_tests !== false,
    required_tools: expandTools(q.required_tools || q.tools_required || []),
    optional_tools: expandTools(q.optional_tools || []),
    pde_min_coverage: Number(minCov),
    pde_quality_target: target === null ? null : Number(target),
    max_evidence_age_days: Number(q.max_evidence_age_days || 7),
    require_independent_review: !!q.require_independent_review,
    ui_scope: (projectCfg && projectCfg.ui_scope) || q.ui_scope || 'auto',
  };
}

function capturePolicy(projectCfg = null, defaults = null) {
  const pcfg = projectCfg || {};
  const policy = normalizePolicy(pcfg, defaults);
  return {
    schema_version: SNAPSHOT_SCHEMA,
    fingerprint: sha256(JSON.stringify(policy)),
    policy,
    captured_at: u.isoNow(),
    algorithm: 'sha256(normalized quality policy)',
  };
}

function fingerprint(root, opts = {}) {
  const c = captureCode(root, opts);
  return { fingerprint: c.fingerprint, files: c.files_hashed, degradation: c.degradation };
}

function capture(root, opts = {}) {
  const absRoot = path.resolve(root);
  const code = captureCode(absRoot, opts);
  const requirements = captureRequirements(absRoot, opts);
  let policy;
  try { policy = capturePolicy(require('./config').loadProjectConfig(absRoot) || {}); } catch { policy = capturePolicy({}); }
  return {
    schema_version: SNAPSHOT_SCHEMA,
    captured_at: u.isoNow(),
    // top-level code fields kept for backward compatibility with v1 snapshots/tests
    ...code,
    code,
    requirements,
    policy,
    excluded_runtime_paths: ['.devengine/', '.pde/', 'openspec/', 'docs/', 'vendor/'],
    excluded_rel_paths: opts.excludeRelPaths || [],
  };
}

function compare(root, saved, opts = {}) {
  // Respect exclude paths recorded in the saved snapshot (e.g. a report file written inside the project)
  // so evidence does not invalidate itself when the report is stored outside .devengine/.
  const savedExclude = (saved && Array.isArray(saved.excluded_rel_paths)) ? saved.excluded_rel_paths : [];
  const mergedOpts = savedExclude.length ? { ...opts, excludeRelPaths: [...(opts.excludeRelPaths || []), ...savedExclude] } : opts;
  const current = capture(root, mergedOpts);
  if (!saved || typeof saved !== 'object' || !saved.fingerprint) {
    return { same: false, reasons: ['saved snapshot is missing or malformed'], current };
  }
  const reasons = [];
  const savedCode = saved.code && saved.code.fingerprint ? saved.code : saved;
  if (savedCode.fingerprint !== current.code.fingerprint) reasons.push(`code fingerprint changed (${String(savedCode.fingerprint).slice(0, 12)} → ${String(current.code.fingerprint).slice(0, 12)})`);
  if (savedCode.is_git && current.code.is_git) {
    if (savedCode.commit && current.code.commit && savedCode.commit !== current.code.commit) reasons.push(`git commit changed (${String(savedCode.commit).slice(0, 8)} → ${String(current.code.commit).slice(0, 8)})`);
    if (savedCode.commit && !current.code.commit) reasons.push('git commit is no longer available');
  }
  return { same: reasons.length === 0, reasons, current };
}

/** Compare code + requirements + policy snapshots in one capture. */
function compareAll(root, savedSnapshots, opts = {}) {
  const current = capture(root, opts);
  const reasons = [];
  const s = savedSnapshots || {};
  const savedCode = s.code || null;
  const savedReq = s.requirements || null;
  const savedPolicy = s.policy || null;
  if (!savedCode || !savedCode.fingerprint) reasons.push('code snapshot missing/malformed');
  else {
    if (savedCode.fingerprint !== current.code.fingerprint) reasons.push(`code fingerprint changed (${String(savedCode.fingerprint).slice(0, 12)} → ${String(current.code.fingerprint).slice(0, 12)})`);
    if (savedCode.is_git && current.code.is_git && savedCode.commit && current.code.commit && savedCode.commit !== current.code.commit) reasons.push(`git commit changed (${String(savedCode.commit).slice(0, 8)} → ${String(current.code.commit).slice(0, 8)})`);
    if (savedCode.is_git && current.code.is_git && savedCode.commit && !current.code.commit) reasons.push('git commit is no longer available');
  }
  if (!savedReq || !savedReq.fingerprint) reasons.push('requirements snapshot missing/malformed');
  else if (savedReq.fingerprint !== current.requirements.fingerprint) reasons.push(`requirements scope changed (${String(savedReq.fingerprint).slice(0, 12)} → ${String(current.requirements.fingerprint).slice(0, 12)})`);
  if (!savedPolicy || !savedPolicy.fingerprint) reasons.push('policy snapshot missing/malformed');
  else if (savedPolicy.fingerprint !== current.policy.fingerprint) reasons.push(`quality policy changed (${String(savedPolicy.fingerprint).slice(0, 12)} → ${String(current.policy.fingerprint).slice(0, 12)})`);
  return { same: reasons.length === 0, reasons, current };
}

function compareRequirements(root, savedReq) {
  const current = captureRequirements(root);
  if (!savedReq || !savedReq.fingerprint) return { same: false, reasons: ['requirements snapshot missing/malformed'], current };
  const reasons = [];
  if (savedReq.fingerprint !== current.fingerprint) reasons.push(`requirements scope changed (${String(savedReq.fingerprint).slice(0, 12)} → ${String(current.fingerprint).slice(0, 12)})`);
  return { same: reasons.length === 0, reasons, current };
}

function comparePolicy(projectCfg, savedPolicy) {
  const current = capturePolicy(projectCfg || {});
  if (!savedPolicy || !savedPolicy.fingerprint) return { same: false, reasons: ['policy snapshot missing/malformed'], current };
  const reasons = [];
  if (savedPolicy.fingerprint !== current.fingerprint) reasons.push(`quality policy changed (${String(savedPolicy.fingerprint).slice(0, 12)} → ${String(current.fingerprint).slice(0, 12)})`);
  return { same: reasons.length === 0, reasons, current };
}

/** Latest mtime (ms) among project code files (excluding engine runtime dirs & excluded relative paths). */
function latestCodeMtime(root, opts = {}) {
  const absRoot = path.resolve(root);
  const { items } = walkCodeItems(absRoot, opts);
  let max = 0;
  for (const it of items) {
    if (it.type !== 'file') continue;
    try { const st = fs.statSync(it.abs); if (st.mtimeMs > max) max = st.mtimeMs; } catch { /* ignore */ }
  }
  return max;
}

function shortSummary(s) {
  if (!s || typeof s !== 'object') return null;
  const code = s.code || s;
  return {
    is_git: code.is_git, commit: code.commit ? String(code.commit).slice(0, 12) : null, branch: code.branch || null,
    dirty: code.dirty === null || code.dirty === undefined ? null : code.dirty,
    fingerprint: code.fingerprint ? String(code.fingerprint).slice(0, 16) : null,
    requirements_fingerprint: s.requirements && s.requirements.fingerprint ? String(s.requirements.fingerprint).slice(0, 16) : null,
    policy_fingerprint: s.policy && s.policy.fingerprint ? String(s.policy.fingerprint).slice(0, 16) : null,
    degraded: !!(code.degradation && code.degradation.degraded),
    captured_at: s.captured_at || code.captured_at || null,
  };
}

module.exports = {
  capture, compare, compareAll, compareRequirements, comparePolicy, fingerprint, captureCode, captureRequirements, capturePolicy,
  normalizePolicy, gitInfo, shortSummary, latestCodeMtime, SNAPSHOT_SCHEMA, EXCLUDE_DIRS, MAX_FILES, CONTENT_HASH_LIMIT,
};
