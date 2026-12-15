'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');

// ---------- global defaults ----------
function defaultsPath() { return path.join(u.devHome(), 'config', 'defaults.yaml'); }
function localConfigPath() { return path.join(u.devHome(), 'config', 'local.yaml'); }
function loadDefaults() {
  const defaults = u.readYaml(defaultsPath(), {});
  const local = u.readYaml(localConfigPath(), {});
  return u.deepMerge(defaults, local || {});
}

// ---------- project root discovery ----------
function findProjectRoot(startDir = process.cwd()) {
  let dir = path.resolve(startDir);
  while (true) {
    if (fs.existsSync(path.join(dir, '.devengine', 'project.yaml'))) return { root: dir, configured: true };
    if (fs.existsSync(path.join(dir, 'openspec', 'config.yaml')) && fs.existsSync(path.join(dir, 'openspec'))) {
      if (fs.existsSync(path.join(dir, 'openspec', 'specs')) || fs.existsSync(path.join(dir, 'openspec', 'changes'))) {
        return { root: dir, configured: false, backend_detected: 'openspec' };
      }
    }
    if (fs.existsSync(path.join(dir, '.git'))) return { root: dir, configured: false };
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return { root: path.resolve(startDir), configured: false };
}

function projectConfigPath(root) { return path.join(root, '.devengine', 'project.yaml'); }
function loadProjectConfig(root) { return u.readYaml(projectConfigPath(root), null); }
function inspectProjectConfig(root) {
  const p = projectConfigPath(root);
  if (!fs.existsSync(p)) return { exists: false, corrupted: false, error: null, config: null };
  const r = u.parseYamlResult(u.readText(p, ''));
  if (!r.ok) return { exists: true, corrupted: true, error: r.error, config: null };
  if (!r.data || typeof r.data !== 'object' || Array.isArray(r.data)) return { exists: true, corrupted: true, error: 'project.yaml root is not a mapping', config: null };
  return { exists: true, corrupted: false, error: null, config: r.data };
}
function saveProjectConfig(root, cfg) { u.writeYaml(projectConfigPath(root), cfg); }

// ---------- project runtime state (single status file) ----------
// Canonical project state lives in <project>/.devengine/state.yaml.
// OpenSpec owns openspec/specs, openspec/changes, openspec/config.yaml.
function statePath(root) { return path.join(root, '.devengine', 'state.yaml'); }

function defaultState() {
  return {
    schema_version: 1,
    mode: 'standard',
    phase: 'idea',
    stage_gates: { G0: 'pending', G1: 'pending', G2: 'pending', G3: 'pending', G4: 'pending', G5: 'pending', G6: 'pending', G7: 'pending' },
    current_version: { name: 'v0.1', goal: '', in_scope: [], optional: [], out_of_scope: [], definition_of_done: [] },
    backlog: [],
    change_requests: [],
    current_change: null,
    completed_tasks: [],
    in_progress: null,
    known_issues: [],
    risks: [],
    blockers: [],
    decisions: [],
    next_action: '',
    last_review: null,
    last_test: null,
    updated_at: null,
  };
}

/**
 * Read state file WITHOUT masking corruption.
 * Returns { exists, corrupted, state (default when corrupted), error, raw }.
 */
function readStateFile(root) {
  const p = statePath(root);
  if (!fs.existsSync(p)) return { exists: false, corrupted: false, state: defaultState(), error: null, raw: '' };
  const raw = u.readText(p, '');
  if (!raw.trim()) return { exists: true, corrupted: false, state: defaultState(), error: null, raw };
  const r = u.parseYamlResult(raw);
  if (!r.ok || !r.data || typeof r.data !== 'object' || Array.isArray(r.data)) {
    return { exists: true, corrupted: true, state: defaultState(), error: r.error || 'state.yaml root is not a mapping', raw };
  }
  const s = r.data;
  if (!Array.isArray(s.completed_tasks)) s.completed_tasks = [];
  if (!s.stage_gates || typeof s.stage_gates !== 'object') s.stage_gates = {};
  return { exists: true, corrupted: false, state: s, error: null, raw };
}

function inspectState(root) {
  const r = readStateFile(root);
  return { exists: r.exists, corrupted: r.corrupted, error: r.error, state: r.state };
}

function loadState(root) { return readStateFile(root).state; }

function loadStateStrict(root) {
  const r = readStateFile(root);
  if (r.corrupted) {
    const err = new Error(`state.yaml is corrupted (${r.error}). Refusing to continue; run: devengine state repair`);
    err.code = 'STATE_CORRUPTED';
    throw err;
  }
  return r.state;
}

function saveState(root, state) {
  const r = readStateFile(root);
  if (r.corrupted) {
    const err = new Error(`state.yaml is corrupted (${r.error}). Refusing to overwrite; run: devengine state repair`);
    err.code = 'STATE_CORRUPTED';
    throw err;
  }
  state.updated_at = u.isoNow();
  u.writeYaml(statePath(root), state);
}

/**
 * Atomic read-modify-write under an exclusive file lock. Use this for every state mutation so
 * concurrent CLI invocations cannot lose updates. Mutator throwing aborts without writing.
 */
function mutateState(root, mutator) {
  const lock = `${statePath(root)}.lock`;
  return u.withFileLock(lock, () => {
    const state = loadStateStrict(root);
    const result = mutator(state);
    state.updated_at = u.isoNow();
    u.writeYaml(statePath(root), state);
    return result === undefined ? state : result;
  });
}

// ---------- backlog / scope pool ----------
function backlogPath(root) { return path.join(root, '.devengine', 'backlog.yaml'); }
function loadBacklog(root) {
  const b = u.readYaml(backlogPath(root), null);
  if (b && typeof b === 'object' && Array.isArray(b.items)) return b;
  return { schema_version: 1, updated_at: null, items: [] };
}
function saveBacklog(root, backlog) {
  backlog.updated_at = u.isoNow();
  u.writeYaml(backlogPath(root), backlog);
}

// ---------- global engineering knowledge store ----------
function knowledgeStorePath() { return path.join(u.devHome(), 'engines', 'knowledge', 'store.yaml'); }
function loadKnowledgeStore() {
  const k = u.readYaml(knowledgeStorePath(), null);
  if (k && typeof k === 'object' && Array.isArray(k.entries)) return k;
  return { schema_version: 1, updated_at: null, entries: [] };
}
function saveKnowledgeStore(store) {
  store.updated_at = u.isoNow();
  u.writeYaml(knowledgeStorePath(), store);
}

// ---------- adapter state (machine-local) ----------
function adapterStatePath() { return path.join(u.stateDir(), 'adapters.json'); }
function loadAdapterState() {
  return u.readJson(adapterStatePath(), null) || { version: 1, adapter_targets: {}, instruction_files: {} };
}
function saveAdapterState(state) { u.writeJson(adapterStatePath(), state); }

// ---------- personal engineering preferences (separate from PDE aesthetic taste) ----------
function prefsPath() { return path.join(u.devHome(), 'engines', 'knowledge', 'preferences.yaml'); }
function loadPrefs() {
  const p = u.readYaml(prefsPath(), null);
  if (p && Array.isArray(p.preferences)) return p;
  return { schema_version: 1, updated_at: null, preferences: [] };
}
function savePrefs(prefs) { prefs.updated_at = u.isoNow(); u.writeYaml(prefsPath(), prefs); }

module.exports = {
  defaultsPath, localConfigPath, loadDefaults, findProjectRoot, projectConfigPath, loadProjectConfig,
  inspectProjectConfig, saveProjectConfig, statePath, defaultState, readStateFile, inspectState, loadState, loadStateStrict,
  saveState, mutateState, backlogPath, loadBacklog, saveBacklog,
  knowledgeStorePath, loadKnowledgeStore, saveKnowledgeStore, adapterStatePath, loadAdapterState,
  saveAdapterState, prefsPath, loadPrefs, savePrefs,
};
