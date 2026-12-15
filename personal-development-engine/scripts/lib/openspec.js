'use strict';

/**
 * Thin adapter over the vendored OpenSpec CLI (@fission-ai/openspec 2.4.1, MIT).
 * Spec management, change proposals, delta specs, tasks and archiving are owned by OpenSpec.
 * DevEngine only shells out to its CLI (always with OPENSPEC_TELEMETRY=0) and reads its JSON.
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');

function cliPath() { return path.join(u.devHome(), 'vendor', 'tools', 'node_modules', '@fission-ai', 'openspec', 'bin', 'openspec.js'); }

function envNoTelemetry(extra = {}) {
  return { ...process.env, OPENSPEC_TELEMETRY: '0', NO_COLOR: process.env.NO_COLOR || '1', ...extra };
}

function available() { return fs.existsSync(cliPath()); }

function runOpenspec(args, opts = {}) {
  if (!available()) return { ok: false, unavailable: true, reason: 'vendored OpenSpec CLI missing', stdout: '', stderr: '', parsed: null };
  const res = u.run(process.execPath, [cliPath(), ...args], {
    cwd: opts.cwd, env: envNoTelemetry(opts.env), timeout: opts.timeout || 60000, maxBuffer: 16 * 1024 * 1024,
  });
  let parsed = null;
  try { parsed = JSON.parse(res.stdout); } catch { /* non-json */ }
  return { ok: res.ok, unavailable: false, status: res.status, stdout: res.stdout, stderr: res.stderr, parsed };
}

function version() {
  if (!available()) return null;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(u.devHome(), 'vendor', 'tools', 'node_modules', '@fission-ai', 'openspec', 'package.json'), 'utf8'));
    return pkg.version;
  } catch { return null; }
}

function projectHasOpenspec(root) { return fs.existsSync(path.join(root, 'openspec', 'config.yaml')); }

function init(root, { tools = 'none', profile = 'core' } = {}) {
  u.ensureDir(root);
  // Keep telemetry disabled in the global openspec config as well (best effort, no prompt).
  runOpenspec(['config', 'set', 'telemetry.enabled', 'false'], { cwd: root });
  const r = runOpenspec(['init', '--tools', String(tools), '--profile', String(profile), '--no-animation', root], { cwd: root });
  return { ...r, initialized: projectHasOpenspec(root) && fs.existsSync(path.join(root, 'openspec', 'changes')) };
}

function status(root, changeId) {
  const args = ['status', '--json'];
  if (changeId) { args.unshift('status'); args.splice(1, 0, '--change', changeId); }
  // OpenSpec expects `openspec status --change <id> --json`; build explicitly.
  const finalArgs = changeId ? ['status', '--change', changeId, '--json'] : ['status', '--json'];
  return runOpenspec(finalArgs, { cwd: root });
}

function listChanges(root) { return runOpenspec(['list', '--json'], { cwd: root }); }
function listSpecs(root) { return runOpenspec(['list', '--specs', '--json'], { cwd: root }); }
function validate(root, opts = {}) {
  const args = ['validate', ...(opts.all ? ['--all'] : []), ...(opts.changes ? ['--changes'] : []), ...(opts.specs ? ['--specs'] : []), '--json', '--no-interactive'];
  return runOpenspec(args, { cwd: root });
}

function newChange(root, id, { description, goal } = {}) {
  const args = ['new', 'change', id, '--json'];
  if (description) args.push('--description', description);
  if (goal) args.push('--goal', goal);
  return runOpenspec(args, { cwd: root });
}

function instructions(root, changeId, artifact) {
  return runOpenspec(['instructions', artifact || 'apply', '--change', changeId, '--json'], { cwd: root });
}

function changeDir(root, id) { return path.join(root, 'openspec', 'changes', id); }

// Local artifact inspection (no CLI needed) used by DevEngine for state summaries only.
// OpenSpec remains the owner of these files.
function readChangeSummary(root, id) {
  const dir = changeDir(root, id);
  if (!fs.existsSync(dir)) return null;
  const files = ['proposal.md', 'design.md', 'tasks.md'];
  const present = {};
  for (const f of files) {
    const p = path.join(dir, f);
    if (fs.existsSync(p)) { const text = u.readText(p, ''); present[f] = { path: p, bytes: Buffer.byteLength(text), checked: (text.match(/^-\s*\[x\]/gim) || []).length, unchecked: (text.match(/^-\s*\[\s\]/gim) || []).length }; }
  }
  const specsDir = path.join(dir, 'specs');
  const specFiles = [];
  if (fs.existsSync(specsDir)) {
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.md')) specFiles.push(path.relative(dir, p)); } };
    walk(specsDir);
  }
  return { id, dir, present, spec_files: specFiles, meta: u.readYaml(path.join(dir, '.openspec.yaml'), null) };
}

function toolSummary() {
  return { available: available(), cli: cliPath(), version: version() };
}

module.exports = { cliPath, envNoTelemetry, available, runOpenspec, version, projectHasOpenspec, init, status, listChanges, listSpecs, validate, newChange, instructions, changeDir, readChangeSummary, toolSummary };
