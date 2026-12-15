'use strict';

/**
 * Code snapshot binding for review/test/gate evidence.
 *
 * Captures Git commit + branch + a content fingerprint over project code files
 * (including uncommitted/untracked changes) so that evidence can be tied to the exact
 * code state it verified. Works for non-Git projects via a filesystem fingerprint.
 *
 * Engine-owned state paths (.devengine/, .pde/, openspec/, docs/, AGENTS.md) are excluded
 * from the fingerprint: writing handoff snapshots or review reports must not invalidate
 * a review that was just produced.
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
const CONTENT_HASH_LIMIT = 2 * 1024 * 1024; // hash full content up to 2MB; larger files use size+mtime
const SNAPSHOT_SCHEMA = 1;

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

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

function collectFiles(root) {
  const out = [];
  const walk = (dir, depth) => {
    if (depth > 8 || out.length >= MAX_FILES) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (out.length >= MAX_FILES) break;
      if (e.name.startsWith('.git')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (EXCLUDE_DIRS.has(e.name)) continue;
        walk(p, depth + 1);
        continue;
      }
      if (e.isSymbolicLink()) {
        // Record symlink target string; do not follow to avoid escaping the project.
        try { out.push({ rel: path.relative(root, p).split(path.sep).join('/'), type: 'symlink', target: fs.readlinkSync(p) }); } catch { /* ignore */ }
        continue;
      }
      if (e.isFile()) {
        const rel = path.relative(root, p).split(path.sep).join('/');
        if (depth === 0 && EXCLUDE_ROOT_FILES.has(rel)) continue;
        out.push({ rel, type: 'file', abs: p });
      }
    }
  };
  walk(root, 0);
  return out;
}

function fingerprint(root) {
  const items = collectFiles(root);
  const rows = [];
  for (const it of items) {
    if (it.type === 'symlink') {
      rows.push([it.rel, 'symlink', it.target]);
      continue;
    }
    let st;
    try { st = fs.statSync(it.abs); } catch { continue; }
    let digest;
    if (st.size <= CONTENT_HASH_LIMIT) {
      try { digest = sha256(fs.readFileSync(it.abs)); } catch { digest = `unreadable:${st.size}:${Math.floor(st.mtimeMs)}`; }
    } else {
      digest = `large:${st.size}:${Math.floor(st.mtimeMs)}`;
    }
    rows.push([it.rel, st.size, digest]);
  }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const fp = sha256(JSON.stringify(rows));
  return { fingerprint: fp, files: rows.length };
}

function capture(root) {
  const absRoot = path.resolve(root);
  const g = gitInfo(absRoot);
  const f = fingerprint(absRoot);
  return {
    schema_version: SNAPSHOT_SCHEMA,
    captured_at: u.isoNow(),
    is_git: !!g,
    commit: g ? g.commit : null,
    branch: g ? g.branch : null,
    dirty: g ? g.dirty_count > 0 : null,
    dirty_count: g ? g.dirty_count : null,
    repo_root: g ? g.repo_root : null,
    fingerprint: f.fingerprint,
    files_hashed: f.files,
    algorithm: 'sha256(path+size+content)',
  };
}

/**
 * Compare a previously saved snapshot with the current project state.
 * Returns { same, reasons, current }.
 */
function compare(root, saved) {
  const current = capture(root);
  if (!saved || typeof saved !== 'object' || !saved.fingerprint) {
    return { same: false, reasons: ['saved snapshot is missing or malformed'], current };
  }
  const reasons = [];
  if (saved.fingerprint !== current.fingerprint) reasons.push(`code fingerprint changed (${String(saved.fingerprint).slice(0, 12)} → ${String(current.fingerprint).slice(0, 12)})`);
  if (saved.is_git && current.is_git) {
    if (saved.commit && current.commit && saved.commit !== current.commit) reasons.push(`git commit changed (${String(saved.commit).slice(0, 8)} → ${String(current.commit).slice(0, 8)})`);
    if (saved.commit && !current.commit) reasons.push('git commit is no longer available');
  }
  return { same: reasons.length === 0, reasons, current };
}

function shortSummary(s) {
  if (!s || typeof s !== 'object') return null;
  return {
    is_git: s.is_git, commit: s.commit ? String(s.commit).slice(0, 12) : null, branch: s.branch || null,
    dirty: s.dirty === null || s.dirty === undefined ? null : s.dirty, fingerprint: s.fingerprint ? String(s.fingerprint).slice(0, 16) : null,
    captured_at: s.captured_at || null,
  };
}

module.exports = { capture, compare, fingerprint, gitInfo, shortSummary, SNAPSHOT_SCHEMA, EXCLUDE_DIRS };
