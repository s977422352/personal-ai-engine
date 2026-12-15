'use strict';

/**
 * PDE (Personal Design Engine) bridge.
 * DevEngine NEVER copies PDE knowledge/taste. It invokes PDE's existing CLI and reads its
 * global skill metadata to route UI/UX work. If PDE is missing, callers degrade explicitly
 * to the project's own DESIGN.md / conventions.
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');

const SKILL_REL = path.join('skills', 'personal-design-engine', 'SKILL.md');

function pdeRoot() { return u.pdeHome(); }

function pdeCliPath() {
  const root = pdeRoot();
  const candidates = [path.join(root, 'scripts', 'lib', 'cli.js'), path.join(root, 'bin', 'pde')];
  return candidates.find((c) => fs.existsSync(c)) || null;
}

function available() {
  const root = pdeRoot();
  return fs.existsSync(path.join(root, SKILL_REL)) && !!pdeCliPath();
}

function info() {
  const root = pdeRoot();
  const skillFile = path.join(root, SKILL_REL);
  const avail = available();
  return {
    available: avail,
    home: root,
    skill_path: skillFile,
    skill_present: fs.existsSync(skillFile),
    version: fs.existsSync(path.join(root, 'VERSION')) ? u.readText(path.join(root, 'VERSION'), '').trim() : null,
    cli: pdeCliPath(),
    hint: avail ? null : 'PDE not accessible at PDE_HOME; tell the user and fall back to project DESIGN.md/conventions.',
  };
}

function callPde(args, opts = {}) {
  const cli = pdeCliPath();
  const inv = info();
  if (!cli) {
    return { ok: false, degraded: true, reason: 'PDE CLI not found', stdout: '', stderr: '', parsed: null };
  }
  const env = { ...process.env };
  if (opts.cwd) env.PWD = opts.cwd;
  const res = u.run(process.execPath, [cli, ...args], { cwd: opts.cwd, env, timeout: opts.timeout || 120000 });
  let parsed = null;
  try { parsed = JSON.parse(res.stdout); } catch { /* non-json output */ }
  return { ok: res.ok, degraded: false, status: res.status, stdout: res.stdout, stderr: res.stderr, parsed };
}

function doctor(opts = {}) {
  const inv = info();
  if (!inv.available) return { ok: false, degraded: true, reason: inv.hint, info: inv };
  const r = callPde(['doctor', '--json'], opts);
  return { ...r, info: inv, degraded: !r.ok };
}

function status(cwd) { return callPde(['status', '--json'], { cwd }); }
function parseTask(text, cwd) { return callPde(['parse', String(text), '--json'], { cwd }); }
function search(query, extra = [], cwd) { return callPde(['search', String(query), ...extra, '--json'], { cwd }); }
function review(target, extra = [], cwd, opts = {}) { return callPde(['review', String(target), ...extra, '--json'], { cwd, timeout: opts.timeout || 180000 }); }

function designSpecPath(cwd) {
  const candidates = [];
  try {
    const pdeStatus = status(cwd);
    if (pdeStatus.parsed && pdeStatus.parsed.design_spec) candidates.push(pdeStatus.parsed.design_spec);
  } catch { /* ignore */ }
  candidates.push(path.join(cwd, 'DESIGN.md'), path.join(cwd, 'docs', 'design', 'DESIGN.md'));
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

function routeView(cwd) {
  const inv = info();
  return {
    subsystem: 'personal-design-engine',
    available: inv.available,
    version: inv.version,
    pde_home: inv.home,
    design_spec: inv.available ? designSpecPath(cwd) : (fs.existsSync(path.join(cwd, 'DESIGN.md')) ? path.join(cwd, 'DESIGN.md') : null),
    fallback: inv.available ? null : 'Use project DESIGN.md and existing design conventions; explicitly tell the user PDE is unavailable.',
  };
}

module.exports = { pdeRoot, pdeCliPath, available, info, callPde, doctor, status, parseTask, search, review, designSpecPath, routeView };
