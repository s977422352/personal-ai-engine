#!/usr/bin/env node
'use strict';

/**
 * Personal AI Engine (pai) — lightweight monorepo / multi-subsystem management entry.
 *
 * Subsystems:
 *   - personal-design-engine       (PDE)      standalone CLI: bin/pde
 *   - personal-development-engine  (DevEngine) standalone CLI: bin/devengine
 *
 * Resolution order for each subsystem (no manual directory moves required):
 *   1. explicit environment overrides: PDE_HOME / DEVENGINE_HOME (and PAI_PDE_HOME / PAI_DEVENGINE_HOME)
 *   2. sibling directory inside this repository (monorepo layout)
 *   3. existing standalone install under $HOME/personal-design-engine or $HOME/personal-development-engine
 *
 * Commands: install | status | doctor | sync | update | uninstall | help
 * Private data (taste profile, knowledge store, local overrides, project state) is never touched by install/update.
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const HOME = process.env.HOME || process.env.USERPROFILE || os.homedir();

function readText(p, fb = '') { try { return fs.readFileSync(p, 'utf8'); } catch { return fb; } }
function readJson(p, fb = null) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fb; } }
function exists(p) { try { fs.lstatSync(p); return true; } catch { return false; } }
function versionOf(dir) { return readText(path.join(dir, 'VERSION'), '').trim() || null; }

function resolveSubsystem(name, envKeys, homeName) {
  const candidates = [];
  for (const k of envKeys) if (process.env[k] && process.env[k].trim()) candidates.push({ path: path.resolve(process.env[k]), source: `env:${k}` });
  candidates.push({ path: path.join(ROOT, name), source: 'monorepo-sibling' });
  candidates.push({ path: path.join(HOME, homeName), source: 'standalone-home' });
  for (const c of candidates) {
    if (exists(path.join(c.path, 'VERSION')) && exists(path.join(c.path, 'scripts', 'lib', 'cli.js'))) {
      return { ...c, name, path: c.path, version: versionOf(c.path) };
    }
  }
  return { name, path: null, source: null, version: null };
}

function subsystems() {
  const pde = resolveSubsystem('personal-design-engine', ['PAI_PDE_HOME', 'PDE_HOME'], 'personal-design-engine');
  const dev = resolveSubsystem('personal-development-engine', ['PAI_DEVENGINE_HOME', 'DEVENGINE_HOME'], 'personal-development-engine');
  return { pde, devengine: dev };
}

function cliPath(sub) { return sub.path ? path.join(sub.path, 'scripts', 'lib', 'cli.js') : null; }
function runNode(cli, args, opts = {}) {
  const res = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: opts.timeout || 120000, maxBuffer: 32 * 1024 * 1024, cwd: opts.cwd || process.cwd(), env: { ...process.env, ...(opts.env || {}) } });
  return { status: res.status === null ? -1 : res.status, stdout: res.stdout || '', stderr: res.stderr || '', json: () => { try { return JSON.parse(res.stdout); } catch { return null; } } };
}

function depsPaths(sub) {
  if (sub.name === 'personal-design-engine') return { dir: path.join(sub.path, 'vendor', 'toolchain'), nodeModules: path.join(sub.path, 'vendor', 'toolchain', 'node_modules'), lock: path.join(sub.path, 'vendor', 'toolchain', 'package-lock.json') };
  return { dir: path.join(sub.path, 'vendor', 'tools'), nodeModules: path.join(sub.path, 'vendor', 'tools', 'node_modules'), lock: path.join(sub.path, 'vendor', 'tools', 'package-lock.json') };
}

function privateDataLocations() {
  const stateDir = process.env.PAI_STATE_DIR || HOME;
  return {
    pde_taste_store: path.join(process.env.PDE_STATE_DIR || path.join(stateDir, '.pde'), 'preferences'),
    devengine_state_dir: process.env.DEVENGINE_STATE_DIR || path.join(stateDir, '.devengine'),
    devengine_knowledge: 'engines/knowledge/store.yaml + preferences.yaml inside DevEngine (preserved on update)',
    devengine_local_config: 'config/local.yaml inside DevEngine (preserved on update)',
  };
}

function statusData() {
  const s = subsystems();
  const out = { root: ROOT, layout: null, subsystems: {} };
  const resolved = [s.pde.path, s.devengine.path].filter(Boolean);
  const inMonorepo = resolved.length > 0 && resolved.every((p) => path.resolve(p).startsWith(ROOT + path.sep));
  out.layout = inMonorepo ? 'monorepo' : (resolved.length === 2 ? 'standalone' : (resolved.length === 1 ? 'partial' : 'none'));
  for (const [key, sub] of Object.entries(s)) {
    if (!sub.path) { out.subsystems[key] = { name: sub.name, available: false, path: null, version: null }; continue; }
    const deps = depsPaths(sub);
    let cliOk = false;
    const r = runNode(cliPath(sub), ['--version']);
    cliOk = r.status === 0;
    let skillRegistered = false;
    try {
      // Skill link registration is per-client; report via doctor later; here detect common global paths
      const targets = [path.join(HOME, '.agents', 'skills', key === 'pde' ? 'personal-design-engine' : 'personal-development-engine'), path.join(HOME, '.claude', 'skills', key === 'pde' ? 'personal-design-engine' : 'personal-development-engine')];
      skillRegistered = targets.some((t) => exists(path.join(t, 'SKILL.md')));
    } catch { /* ignore */ }
    out.subsystems[key] = {
      name: sub.name, available: true, path: sub.path, source: sub.source, version: sub.version,
      deps_installed: exists(deps.nodeModules), lockfile_present: exists(deps.lock),
      cli_ok: cliOk, skill_registered: skillRegistered,
    };
  }
  out.private_data = privateDataLocations();
  return out;
}

function cmdStatus(opts) {
  const data = statusData();
  if (opts.json) { process.stdout.write(JSON.stringify({ ok: true, ...data }, null, 2) + '\n'); return 0; }
  process.stdout.write(`Personal AI Engine (pai) — ${ROOT}\n`);
  process.stdout.write(`布局：${data.layout}\n`);
  for (const [k, v] of Object.entries(data.subsystems)) {
    process.stdout.write(`  ${k}: ${v.available ? `v${v.version} @ ${v.path} [${v.source}] deps=${v.deps_installed ? 'ok' : 'missing'} cli=${v.cli_ok ? 'ok' : 'FAIL'} skill=${v.skill_registered ? 'registered' : 'not registered'}` : 'unavailable'}\n`);
  }
  return 0;
}

function cmdInstall(opts) {
  const s = subsystems();
  const results = [];
  let ok = true;
  for (const [key, sub] of Object.entries(s)) {
    if (!sub.path) { results.push({ subsystem: key, ok: false, reason: 'subsystem directory not found' }); ok = false; continue; }
    const deps = depsPaths(sub);
    if (!exists(deps.lock)) { results.push({ subsystem: key, ok: false, reason: `lockfile missing: ${deps.lock}` }); ok = false; continue; }
    const needInstall = opts.forceDeps || !exists(deps.nodeModules);
    if (!needInstall) { results.push({ subsystem: key, ok: true, action: 'deps already installed (reproducible lockfile present)', skip: true }); continue; }
    if (opts.dryRun) { results.push({ subsystem: key, ok: true, action: `would run npm ci in ${deps.dir}`, dry_run: true }); continue; }
    // Reproducible dependency installation from lockfile. Uses `npm ci` (no scripts executed).
    const res = spawnSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: deps.dir, encoding: 'utf8', timeout: 600000, env: { ...process.env, NO_COLOR: '1' } });
    const good = res.status === 0 && exists(deps.nodeModules);
    if (!good) ok = false;
    results.push({ subsystem: key, ok: good, action: 'npm ci --ignore-scripts', exit: res.status, stderr: good ? undefined : (res.stderr || '').slice(-400) });
  }
  if (opts.link) {
    const binDir = path.join(HOME, '.local', 'bin');
    fs.mkdirSync(binDir, { recursive: true });
    const links = [];
    if (s.pde.path) links.push([path.join(s.pde.path, 'bin', 'pde'), path.join(binDir, 'pde')]);
    if (s.devengine.path) links.push([path.join(s.devengine.path, 'bin', 'devengine'), path.join(binDir, 'devengine')]);
    for (const [src, dest] of links) {
      if (exists(dest)) { results.push({ link: dest, ok: true, skipped: 'exists (not overwritten)' }); continue; }
      try { fs.symlinkSync(src, dest, 'file'); results.push({ link: dest, ok: true, target: src }); } catch (e) { results.push({ link: dest, ok: false, reason: e.message }); ok = false; }
    }
  }
  if (opts.sync) {
    for (const [key, sub] of Object.entries(s)) {
      if (!sub.path) continue;
      const args = sub.name === 'personal-design-engine' ? ['sync'] : ['sync'];
      const r = runNode(cliPath(sub), args);
      results.push({ subsystem: key, action: 'sync', ok: r.status === 0, exit: r.status });
      if (r.status !== 0) ok = false;
    }
  }
  const out = { ok, root: ROOT, layout: statusData().layout, private_data_untouched: true, results };
  if (opts.json) { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); return ok ? 0 : 1; }
  for (const r of results) {
    if (r.subsystem) process.stdout.write(`${r.ok ? '✔' : '✘'} ${r.subsystem}: ${r.action || r.reason}${r.exit !== undefined ? ` (exit ${r.exit})` : ''}\n`);
    else if (r.link) process.stdout.write(`${r.ok ? '✔' : '✘'} link ${r.link}: ${r.target || r.skipped || r.reason}\n`);
  }
  return ok ? 0 : 1;
}

function cmdDoctor(opts) {
  const s = subsystems();
  const subResults = {};
  let ok = true;
  for (const [key, sub] of Object.entries(s)) {
    if (!sub.path) { subResults[key] = { ok: false, reason: 'subsystem not found' }; ok = false; continue; }
    const r = runNode(cliPath(sub), ['doctor', '--json']);
    const j = r.json();
    subResults[key] = j ? { ok: !!j.ok, version: j.version, checks: j.checks, adapters: j.adapters } : { ok: false, reason: r.stderr.slice(0, 300) || r.stdout.slice(0, 300) };
    if (!subResults[key].ok) ok = false;
  }
  const out = { ok, root: ROOT, layout: statusData().layout, subsystems: subResults };
  if (opts.json) { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); return ok ? 0 : 1; }
  process.stdout.write(`pai doctor — ${out.ok ? 'OK' : 'ISSUES FOUND'} (layout=${out.layout})\n`);
  for (const [k, v] of Object.entries(subResults)) {
    process.stdout.write(`  ${k}: ${v.ok ? `ok (v${v.version || '?'})` : `FAILED ${v.reason || ''}`}\n`);
    for (const c of v.checks || []) if (c.status !== 'pass') process.stdout.write(`    ${c.status === 'warn' ? '!' : '✘'} ${c.name}: ${c.detail}\n`);
  }
  return ok ? 0 : 1;
}

function cmdSync(opts) {
  const s = subsystems();
  const results = [];
  let ok = true;
  for (const [key, sub] of Object.entries(s)) {
    if (!sub.path) { results.push({ subsystem: key, ok: false, reason: 'not found' }); ok = false; continue; }
    const r = runNode(cliPath(sub), ['sync']);
    results.push({ subsystem: key, ok: r.status === 0, exit: r.status, output: (r.stdout + r.stderr).slice(-500) });
    if (r.status !== 0) ok = false;
  }
  if (opts.json) { process.stdout.write(JSON.stringify({ ok, results }, null, 2) + '\n'); return ok ? 0 : 1; }
  for (const r of results) process.stdout.write(`${r.ok ? '✔' : '✘'} ${r.subsystem} sync${r.ok ? '' : `: ${r.output}`}\n`);
  return ok ? 0 : 1;
}

function cmdUpdate(opts) {
  const s = subsystems();
  const steps = [];
  const inMonorepo = s.pde.path && s.devengine.path && path.resolve(s.pde.path).startsWith(ROOT + path.sep) && path.resolve(s.devengine.path).startsWith(ROOT + path.sep);
  if (!opts.yes) {
    const msg = 'update requires explicit confirmation: pai update --yes [--pull]';
    if (opts.json) process.stdout.write(JSON.stringify({ ok: false, requires_confirmation: true, message: msg, dry_run: true }) + '\n');
    else process.stdout.write(`! ${msg}\n  (use --dry-run to preview; private data is never overwritten)\n`);
    return 2;
  }
  // 1) git pull (only for monorepo checkout tracking a remote) if --pull
  if (opts.pull && inMonorepo && exists(path.join(ROOT, '.git'))) {
    if (opts.dryRun) steps.push({ step: 'git pull --ff-only', dry_run: true });
    else {
      const r = spawnSync('git', ['-C', ROOT, 'pull', '--ff-only'], { encoding: 'utf8', timeout: 120000 });
      steps.push({ step: 'git pull --ff-only', ok: r.status === 0, output: (r.stdout + r.stderr).slice(-300) });
      if (r.status !== 0) { if (opts.json) { process.stdout.write(JSON.stringify({ ok: false, steps }, null, 2) + '\n'); } else process.stdout.write(`✘ git pull failed: ${(r.stderr || r.stdout).slice(0, 300)}\n`); return 1; }
    }
  }
  // 2) Reinstall deps reproducibly via `npm ci` (does not touch private data)
  for (const [key, sub] of Object.entries(s)) {
    if (!sub.path) continue;
    const deps = depsPaths(sub);
    if (!exists(deps.lock)) { steps.push({ subsystem: key, step: 'npm ci', ok: false, reason: 'lockfile missing' }); continue; }
    if (opts.dryRun) { steps.push({ subsystem: key, step: 'npm ci --ignore-scripts (reproducible lockfile)', dry_run: true }); continue; }
    const r = spawnSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: deps.dir, encoding: 'utf8', timeout: 600000, env: { ...process.env, NO_COLOR: '1' } });
    steps.push({ subsystem: key, step: 'npm ci --ignore-scripts', ok: r.status === 0, exit: r.status });
  }
  // 3) doctor smoke
  let smokeOk = false;
  if (!opts.dryRun) {
    const d = subsystems();
    smokeOk = Object.values(d).every((sub) => sub.path && runNode(cliPath(sub), ['doctor', '--json']).status === 0);
    steps.push({ step: 'doctor smoke test', ok: smokeOk });
  }
  const ok = steps.every((st) => st.ok !== false);
  const out = { ok, root: ROOT, layout: statusData().layout, private_data_preserved: true, dry_run: !!opts.dryRun, steps };
  if (opts.json) { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); return ok ? 0 : 1; }
  for (const st of steps) process.stdout.write(`${st.ok === false ? '✘' : (st.dry_run ? '·' : '✔')} ${st.subsystem ? st.subsystem + ': ' : ''}${st.step}${st.reason ? ` (${st.reason})` : ''}\n`);
  process.stdout.write('私有审美数据、知识库、config/local.yaml 与项目状态未改动。\n');
  return ok ? 0 : 1;
}

function cmdUninstall(opts) {
  if (!opts.yes) { process.stdout.write('uninstall removes global Skill registrations & managed instruction blocks; repo and private data are preserved. Confirm with: pai uninstall --yes\n'); return 2; }
  const s = subsystems();
  const results = [];
  let ok = true;
  for (const [key, sub] of Object.entries(s)) {
    if (!sub.path) continue;
    const r = runNode(cliPath(sub), ['uninstall', '--yes']);
    results.push({ subsystem: key, ok: r.status === 0, exit: r.status });
    if (r.status !== 0) ok = false;
  }
  if (opts.json) { process.stdout.write(JSON.stringify({ ok, results, repo_preserved: ROOT, private_data_preserved: true }, null, 2) + '\n'); return ok ? 0 : 1; }
  for (const r of results) process.stdout.write(`${r.ok ? '✔' : '✘'} ${r.subsystem} uninstall (exit ${r.exit})\n`);
  process.stdout.write('仓库与私有数据保留。\n');
  return ok ? 0 : 1;
}

function main() {
  const argv = process.argv.slice(2);
  const flags = {}; const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const next = argv[i + 1]; if (next !== undefined && !next.startsWith('-')) { flags[k] = next; i++; } else flags[k] = true; }
    else positional.push(a);
  }
  const opts = { json: !!flags.json, yes: !!flags.yes, pull: !!flags.pull, link: !!flags.link, sync: !!flags.sync, dryRun: !!flags['dry-run'], forceDeps: !!flags['force-deps'] };
  const cmd = positional[0] || 'help';
  let code = 0;
  switch (cmd) {
    case 'help': case undefined:
      process.stdout.write('pai (Personal AI Engine) — monorepo management\n\nUsage: pai <install|status|doctor|sync|update|uninstall> [options]\n\nSubsystem resolution: env (PDE_HOME/DEVENGINE_HOME) > monorepo sibling dirs > $HOME standalone installs.\nPrivate data (taste, knowledge, local config, project state) is never overwritten.\n');
      break;
    case 'status': code = cmdStatus(opts); break;
    case 'install': code = cmdInstall(opts); break;
    case 'doctor': code = cmdDoctor(opts); break;
    case 'sync': code = cmdSync(opts); break;
    case 'update': code = cmdUpdate(opts); break;
    case 'uninstall': code = cmdUninstall(opts); break;
    default: process.stderr.write(`unknown command: ${cmd}\n`); code = 2;
  }
  process.exitCode = code;
}
main();
