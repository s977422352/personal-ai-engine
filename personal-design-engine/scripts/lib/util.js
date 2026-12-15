'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

function pdeHome() {
  const env = process.env.PDE_HOME;
  if (env && env.trim()) return path.resolve(env);
  return REPO_ROOT;
}

function userHome() {
  return process.env.HOME || process.env.USERPROFILE || os.homedir();
}

function stateDir() {
  const base = process.env.PDE_STATE_DIR || path.join(userHome(), '.pde');
  return path.resolve(base);
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function exists(p) {
  try { fs.lstatSync(p); return true; } catch { return false; }
}

function isFile(p) {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

function isDir(p) {
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

function readText(p, fallback = '') {
  try { return fs.readFileSync(p, 'utf8'); } catch { return fallback; }
}

function readJson(p, fallback = null) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}

function atomicWrite(file, content) {
  let target = file;
  try { if (fs.lstatSync(file).isSymbolicLink()) target = fs.realpathSync(file); } catch { /* not existing / dangling */ }
  ensureDir(path.dirname(target));
  const tmp = `${target}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, target);
}

function writeJson(file, data) {
  atomicWrite(file, JSON.stringify(data, null, 2) + '\n');
}

function isoNow() {
  return new Date().toISOString();
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'item';
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function loadYamlModule() {
  const candidates = [
    path.join(pdeHome(), 'vendor', 'toolchain', 'node_modules', 'yaml'),
    'yaml',
  ];
  for (const c of candidates) {
    try { return require(c); } catch { /* try next */ }
  }
  return null;
}

function parseYaml(text, fallback = null) {
  const YAML = loadYamlModule();
  if (!YAML) return fallback;
  try { return YAML.parse(text); } catch { return fallback; }
}

function readYaml(file, fallback = null) {
  return parseYaml(readText(file, ''), fallback);
}

function yamlStringify(data) {
  const YAML = loadYamlModule();
  if (!YAML) return JSON.stringify(data, null, 2);
  return YAML.stringify(data);
}

function writeYaml(file, data) {
  atomicWrite(file, yamlStringify(data));
}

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
      if (entry === '.git' || entry === 'node_modules' || entry === '__pycache__') continue;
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
    encoding: 'utf8',
    cwd: opts.cwd,
    env: opts.env || process.env,
    timeout: opts.timeout || 120000,
    maxBuffer: opts.maxBuffer || 32 * 1024 * 1024,
    input: opts.input,
  });
  return {
    ok: res.status === 0,
    status: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.error ? res.error.message : null,
  };
}

function commandExists(cmd) {
  const res = run(process.platform === 'win32' ? 'where' : 'sh', process.platform === 'win32' ? [cmd] : ['-c', `command -v ${JSON.stringify(cmd)}`], { timeout: 8000 });
  return res.ok && res.stdout.trim().length > 0;
}

function parseArgs(argv) {
  const out = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { out._.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      let key, val;
      if (eq > -1) {
        key = a.slice(2, eq);
        val = a.slice(eq + 1);
      } else {
        key = a.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('-')) { val = next; i++; }
        else val = true;
      }
      if (out.flags[key] !== undefined) {
        if (!Array.isArray(out.flags[key])) out.flags[key] = [out.flags[key]];
        out.flags[key].push(val);
      } else out.flags[key] = val;
    } else if (a.startsWith('-') && a.length > 1 && a !== '-') {
      const key = a.replace(/^-+/, '');
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('-')) { out.flags[key] = next; i++; }
      else out.flags[key] = true;
    } else {
      out._.push(a);
    }
  }
  return out;
}

const C = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', blue: '\x1b[34m', cyan: '\x1b[36m',
};

function colorEnabled() {
  return process.stdout.isTTY && !process.env.NO_COLOR;
}

function paint(color, text) {
  if (!colorEnabled()) return text;
  return `${C[color] || ''}${text}${C.reset}`;
}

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
  for (const key of Object.keys(override)) {
    out[key] = deepMerge(base[key], override[key]);
  }
  return out;
}

function relToPde(p) {
  return path.relative(pdeHome(), p) || '.';
}

function templateVars() {
  const home = pdeHome();
  return {
    PDE_HOME: home,
    PDE_HOME_POSIX: home.replace(/\\/g, '/'),
    PDE_VERSION: readText(path.join(home, 'VERSION'), '0.0.0').trim(),
  };
}

function renderTemplate(text, vars = templateVars()) {
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, key) => (vars[key] !== undefined ? vars[key] : m));
}

module.exports = {
  REPO_ROOT, pdeHome, userHome, stateDir, ensureDir, exists, isFile, isDir,
  readText, readJson, atomicWrite, writeJson, isoNow, timestamp, slugify, sha256File,
  parseYaml, readYaml, writeYaml, yamlStringify, copyRecursive, removePath, run,
  commandExists, parseArgs, paint, print, ok, warn, fail, info, deepMerge, relToPde,
  templateVars, renderTemplate, colorEnabled, C,
};
