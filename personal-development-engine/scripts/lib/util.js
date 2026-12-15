'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

function devHome() {
  const env = process.env.DEVENGINE_HOME;
  if (env && env.trim()) return path.resolve(env);
  return REPO_ROOT;
}

function looksLikePde(dir) {
  return fs.existsSync(path.join(dir, 'skills', 'personal-design-engine', 'SKILL.md')) || fs.existsSync(path.join(dir, 'scripts', 'lib', 'cli.js'));
}

function pdeHome() {
  const env = process.env.PDE_HOME;
  if (env && env.trim()) return path.resolve(env);
  // Sibling / monorepo auto-discovery (no manual moving required): env > sibling > nested > HOME default.
  const candidates = [];
  const dev = devHome();
  candidates.push(path.join(dev, '..', 'personal-design-engine'));
  candidates.push(path.join(dev, 'personal-design-engine'));
  candidates.push(path.join(REPO_ROOT, '..', 'personal-design-engine'));
  candidates.push(path.join(userHome(), 'personal-design-engine'));
  for (const c of candidates) {
    if (looksLikePde(c)) return path.resolve(c);
  }
  return path.resolve(candidates[candidates.length - 1]);
}

function userHome() {
  return process.env.HOME || process.env.USERPROFILE || os.homedir();
}

function stateDir() {
  const base = process.env.DEVENGINE_STATE_DIR || path.join(userHome(), '.devengine');
  return path.resolve(base);
}

function ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); return dir; }
function exists(p) { try { fs.lstatSync(p); return true; } catch { return false; } }
function isFile(p) { try { return fs.statSync(p).isFile(); } catch { return false; } }
function isDir(p) { try { return fs.statSync(p).isDirectory(); } catch { return false; } }
function readText(p, fallback = '') { try { return fs.readFileSync(p, 'utf8'); } catch { return fallback; } }
function readJson(p, fallback = null) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; } }

function atomicWrite(file, content) {
  let target = file;
  try { if (fs.lstatSync(file).isSymbolicLink()) target = fs.realpathSync(file); } catch { /* not existing / dangling */ }
  ensureDir(path.dirname(target));
  const tmp = `${target}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, target);
}
function writeJson(file, data) { atomicWrite(file, JSON.stringify(data, null, 2) + '\n'); }
function isoNow() { return new Date().toISOString(); }
function timestamp() { return new Date().toISOString().replace(/[:.]/g, '-'); }
function slugify(input) {
  return String(input || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'item';
}

function loadYamlModule() {
  for (const c of [path.join(devHome(), 'vendor', 'tools', 'node_modules', 'yaml'), 'yaml']) {
    try { return require(c); } catch { /* next */ }
  }
  return null;
}
function parseYaml(text, fallback = null) {
  const Y = loadYamlModule();
  if (!Y) return fallback;
  try { return Y.parse(text); } catch { return fallback; }
}
function readYaml(file, fallback = null) { return parseYaml(readText(file, ''), fallback); }
function parseYamlResult(text) {
  const Y = loadYamlModule();
  if (!Y) return { ok: false, error: 'yaml parser unavailable', data: null };
  try { return { ok: true, data: Y.parse(text), error: null }; } catch (e) { return { ok: false, error: e.message, data: null }; }
}
function yamlStringify(data) {
  const Y = loadYamlModule();
  return Y ? Y.stringify(data) : JSON.stringify(data, null, 2);
}
function writeYaml(file, data) { atomicWrite(file, yamlStringify(data)); }

function copyRecursive(src, dest, { filter } = {}) {
  const stat = fs.lstatSync(src);
  if (stat.isSymbolicLink()) {
    ensureDir(path.dirname(dest));
    try { fs.unlinkSync(dest); } catch { /* ignore */ }
    fs.symlinkSync(fs.readlinkSync(src), dest);
    return;
  }
  if (stat.isDirectory()) {
    if (filter && !filter(src, true)) return;
    ensureDir(dest);
    for (const entry of fs.readdirSync(src)) {
      if (['.git', 'node_modules', '__pycache__'].includes(entry)) continue;
      copyRecursive(path.join(src, entry), path.join(dest, entry), { filter });
    }
    return;
  }
  if (filter && !filter(src, false)) return;
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  try { fs.chmodSync(dest, stat.mode); } catch { /* ignore */ }
}

function removePath(p) {
  try {
    const st = fs.lstatSync(p);
    if (st.isDirectory() && !st.isSymbolicLink()) fs.rmSync(p, { recursive: true, force: true });
    else fs.unlinkSync(p);
  } catch { /* already gone */ }
}

function run(cmd, args = [], opts = {}) {
  const res = spawnSync(cmd, args, {
    encoding: 'utf8', cwd: opts.cwd, env: opts.env || process.env,
    timeout: opts.timeout || 120000, maxBuffer: opts.maxBuffer || 32 * 1024 * 1024, input: opts.input,
    shell: !!opts.shell,
    windowsVerbatimArguments: !!opts.windowsVerbatimArguments,
  });
  const timedOut = !!(res.error && (res.error.code === 'ETIMEDOUT' || /timed? ?out/i.test(res.error.message || '')));
  return {
    ok: res.status === 0 && !timedOut, status: res.status === null ? -1 : res.status,
    stdout: res.stdout || '', stderr: res.stderr || '',
    error: res.error ? (timedOut ? `timeout after ${opts.timeout || 120000}ms` : res.error.message) : null,
    errorCode: res.error && res.error.code ? res.error.code : null,
    timedOut,
    signal: res.signal || null,
  };
}

/**
 * Parse a command string into argv without invoking a shell.
 * Rejects shell metacharacters (; | & > < ` $ newlines) so a project-configured
 * test_command cannot execute arbitrary chained shell commands.
 */
function parseCommandLine(command) {
  const s = String(command || '');
  const tokens = [];
  let cur = '';
  let quote = null;
  let hasToken = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      if (ch === quote) { quote = null; continue; }
      if (ch === '\\' && quote === '"' && (s[i + 1] === '"' || s[i + 1] === '\\')) { cur += s[++i]; continue; }
      cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; hasToken = true; continue; }
    if (/\s/.test(ch)) {
      if (hasToken) { tokens.push(cur); cur = ''; hasToken = false; }
      continue;
    }
    if (/[;|&<>`\n\r]/.test(ch)) throw new Error(`unsafe shell metacharacter "${ch}" in command`);
    if (ch === '$' && s[i + 1] === '(') throw new Error('unsafe command substitution in command');
    cur += ch; hasToken = true;
  }
  if (quote) throw new Error('unterminated quote in command');
  if (hasToken) tokens.push(cur);
  if (!tokens.length) throw new Error('empty command');
  return tokens;
}

/**
 * Execute a user/project configured command safely without a shell on POSIX.
 * On Windows, bare npm/npx/pnpm/yarn/bun invocations that resolve to .cmd shims are
 * dispatched via cmd.exe with pre-tokenized, quoted arguments (metacharacters rejected).
 */
function runUserCommand(command, opts = {}) {
  let tokens;
  try { tokens = parseCommandLine(command); } catch (e) { return { ok: false, status: -1, stdout: '', stderr: e.message, error: e.message, timedOut: false, rejected: true, argv: null }; }
  if (process.platform === 'win32') {
    const exe = tokens[0].toLowerCase();
    if (['npm', 'npx', 'pnpm', 'yarn', 'bun'].includes(exe)) {
      for (const t of tokens) if (t.includes('%')) return { ok: false, status: -1, stdout: '', stderr: 'unsafe % in Windows command', error: 'unsafe % in Windows command', timedOut: false, rejected: true, argv: tokens };
      const resolved = resolveCommand(tokens[0]);
      const q = (t) => '"' + t.replace(/"/g, '""') + '"';
      const line = [resolved, ...tokens.slice(1)].map(q).join(' ');
      // cmd.exe /s /c strips the first and last quote; wrap the whole command in one extra pair of quotes
      // and pass arguments verbatim so Node does not re-quote them.
      const r = run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], { ...opts, shell: false, windowsVerbatimArguments: true });
      return { ...r, argv: tokens };
    }
  }
  const r = run(tokens[0], tokens.slice(1), { ...opts, shell: false });
  return { ...r, argv: tokens };
}

function withFileLock(lockFile, fn, { timeoutMs = 8000, staleMs = 30000 } = {}) {
  ensureDir(path.dirname(lockFile));
  const start = Date.now();
  let fd = null;
  while (fd === null) {
    try { fd = fs.openSync(lockFile, 'wx'); fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: isoNow() })); }
    catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try {
        const st = fs.statSync(lockFile);
        if (Date.now() - st.mtimeMs > staleMs) { try { fs.unlinkSync(lockFile); } catch { /* ignore */ } continue; }
      } catch { continue; }
      if (Date.now() - start > timeoutMs) throw new Error(`could not acquire lock ${lockFile} within ${timeoutMs}ms`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30);
    }
  }
  try { return fn(); } finally {
    try { fs.closeSync(fd); } catch { /* ignore */ }
    try { fs.unlinkSync(lockFile); } catch { /* ignore */ }
  }
}

function commandExists(cmd) {
  const res = run(process.platform === 'win32' ? 'where' : 'sh', process.platform === 'win32' ? [cmd] : ['-c', `command -v ${JSON.stringify(cmd)}`], { timeout: 8000 });
  return res.ok && res.stdout.trim().length > 0;
}

/** Resolve an executable to an absolute path (needed on Windows where PATH lookups need extensions). */
function resolveCommand(cmd) {
  if (process.platform !== 'win32') return cmd;
  const res = run('where', [cmd], { timeout: 8000 });
  if (res.ok) {
    const first = res.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)[0];
    if (first) return first;
  }
  return cmd;
}

/** Cross-platform run for external CLI tools (handles Windows .cmd/.bat shims). */
function runTool(cmd, args, opts = {}) {
  if (process.platform === 'win32') {
    const resolved = resolveCommand(cmd);
    if (/\.(cmd|bat)$/i.test(resolved)) {
      const line = [resolved, ...args].map((a) => '"' + String(a).replace(/"/g, '""') + '"').join(' ');
      return run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], { ...opts, shell: false, windowsVerbatimArguments: true });
    }
    return run(resolved, args, opts);
  }
  return run(cmd, args, opts);
}

function parseArgs(argv) {
  const out = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { out._.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      let key, val;
      if (eq > -1) { key = a.slice(2, eq); val = a.slice(eq + 1); }
      else {
        key = a.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('-')) { val = next; i++; } else val = true;
      }
      if (out.flags[key] !== undefined) {
        if (!Array.isArray(out.flags[key])) out.flags[key] = [out.flags[key]];
        out.flags[key].push(val);
      } else out.flags[key] = val;
    } else if (a.startsWith('-') && a.length > 1 && a !== '-') {
      const key = a.replace(/^-+/, '');
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('-')) { out.flags[key] = next; i++; } else out.flags[key] = true;
    } else out._.push(a);
  }
  return out;
}

const C = { reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', cyan: '\x1b[36m' };
function colorEnabled() { return process.stdout.isTTY && !process.env.NO_COLOR; }
function paint(color, text) { return colorEnabled() ? `${C[color] || ''}${text}${C.reset}` : text; }
function print(msg = '') { process.stdout.write(`${msg}\n`); }
function ok(msg) { print(`${paint('green', '✔')} ${msg}`); }
function warn(msg) { print(`${paint('yellow', '!')} ${msg}`); }
function fail(msg) { process.stderr.write(`${paint('red', '✘')} ${msg}\n`); }
function info(msg) { print(`${paint('cyan', '→')} ${msg}`); }

function deepMerge(base, override) {
  if (Array.isArray(base) || Array.isArray(override)) return override === undefined ? base : override;
  if (typeof base !== 'object' || base === null) return override === undefined ? base : override;
  if (typeof override !== 'object' || override === null) return override === undefined ? base : override;
  const out = { ...base };
  for (const k of Object.keys(override)) out[k] = deepMerge(base[k], override[k]);
  return out;
}

function sha256Text(text) { return crypto.createHash('sha256').update(text).digest('hex'); }

function templateVars() {
  const home = devHome();
  const pde = pdeHome();
  return {
    DEVENGINE_HOME: home,
    DEVENGINE_HOME_POSIX: home.replace(/\\/g, '/'),
    DEVENGINE_VERSION: readText(path.join(home, 'VERSION'), '0.0.0').trim(),
    PDE_HOME: pde,
  };
}
function renderTemplate(text, vars = templateVars()) {
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, key) => (vars[key] !== undefined ? vars[key] : m));
}

module.exports = {
  REPO_ROOT, devHome, pdeHome, userHome, stateDir, ensureDir, exists, isFile, isDir, readText, readJson,
  atomicWrite, writeJson, isoNow, timestamp, slugify, parseYaml, readYaml, writeYaml, yamlStringify,
  copyRecursive, removePath, run, commandExists, parseArgs, paint, print, ok, warn, fail, info, parseYamlResult, looksLikePde,
  deepMerge, sha256Text, templateVars, renderTemplate, colorEnabled,
  parseCommandLine, runUserCommand, withFileLock, resolveCommand, runTool,
};
