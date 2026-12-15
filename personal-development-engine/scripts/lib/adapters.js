'use strict';

/**
 * DevEngine agent adapters — mirror of PDE's discovery model, scoped to the
 * `personal-development-engine` skill with its own `DEVENGINE:BEGIN/END` managed blocks.
 * Must never alter PDE's `PDE:BEGIN/END` blocks or PDE skill links.
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');

const MANAGED_BEGIN = '<!-- DEVENGINE:BEGIN managed by personal-development-engine -->';
const MANAGED_END = '<!-- DEVENGINE:END -->';
const SKILL_NAME = 'personal-development-engine';

function adaptersDir() { return path.join(u.devHome(), 'adapters'); }
function skillSourceDir() { return path.join(u.devHome(), 'skills', SKILL_NAME); }

function listAdapterDefinitions() {
  const defs = [];
  const dir = adaptersDir();
  for (const entry of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, entry, 'adapter.yaml');
    if (!fs.existsSync(p)) continue;
    const data = u.readYaml(p, null);
    if (data && typeof data === 'object') { data._dir = path.join(dir, entry); data._id = entry; defs.push(data); }
  }
  return defs;
}
function getAdapter(id) {
  const found = listAdapterDefinitions().find((a) => a._id === id);
  if (!found) throw new Error(`Unknown adapter: ${id}`);
  return found;
}
// Machine-local opt-out: config/local.yaml -> adapters.disabled: [codex, ...]
function disabledAdapterIds() {
  let d = {};
  try { d = cfg.loadDefaults() || {}; } catch { d = {}; }
  const list = d && d.adapters && Array.isArray(d.adapters.disabled) ? d.adapters.disabled : [];
  return list.map((x) => String(x));
}
function isAdapterDisabled(id) { return disabledAdapterIds().includes(String(id)); }
function expandHome(template) {
  return String(template)
    .replace(/^\$\{HOME\}/, u.userHome())
    .replace(/^\$\{DEVENGINE_HOME\}/, u.devHome())
    .replace(/^~(?=\/|\\|$)/, u.userHome());
}
function detectInstalled(adapter) {
  const evidence = [];
  for (const h of adapter.hints || []) {
    const p = expandHome(h.path);
    if (u.exists(p)) evidence.push({ type: h.type, path: p });
  }
  for (const cmd of adapter.commands || []) if (u.commandExists(cmd)) evidence.push({ type: 'command', path: cmd });
  return { detected: evidence.length > 0, evidence };
}
function skillTargetDir(adapter) { return expandHome(adapter.skill_target); }
function globalInstructionsPath(adapter) { return adapter.global_instructions ? expandHome(adapter.global_instructions) : null; }

function managedBlock(vars) {
  const template = u.readText(path.join(adaptersDir(), 'generic', 'global-instructions.block.md'), '');
  return `${MANAGED_BEGIN}\n${u.renderTemplate(template, vars).trim()}\n${MANAGED_END}`;
}
function replaceManagedBlock(existing, block) {
  if (!existing) return `${block}\n`;
  const begin = existing.indexOf(MANAGED_BEGIN);
  const end = existing.indexOf(MANAGED_END);
  if (begin !== -1 && end !== -1 && end > begin) {
    const before = existing.slice(0, begin).replace(/\s+$/, '');
    const after = existing.slice(end + MANAGED_END.length).replace(/^\s+/, '');
    const parts = [];
    if (before) parts.push(before);
    parts.push(block);
    if (after) parts.push(after);
    return `${parts.join('\n\n')}\n`;
  }
  const sep = existing.endsWith('\n') ? '\n' : '\n\n';
  return `${existing}${sep}${block}\n`;
}
function removeManagedBlock(existing) {
  if (!existing) return existing;
  const begin = existing.indexOf(MANAGED_BEGIN);
  const end = existing.indexOf(MANAGED_END);
  if (begin === -1 || end === -1 || end < begin) return existing;
  const before = existing.slice(0, begin).replace(/\s+$/, '');
  const after = existing.slice(end + MANAGED_END.length).replace(/^\s+/, '');
  if (!before && !after) return '';
  if (!after) return `${before}\n`;
  if (!before) return after;
  return `${before}\n\n${after}`;
}
function backupFile(file, label = 'config') {
  if (!u.exists(file)) return null;
  const dir = path.join(u.stateDir(), 'backups', label);
  u.ensureDir(dir);
  // Encode the full path (minus home) so files with the same basename from different
  // clients (e.g. ~/.codex/AGENTS.md vs ~/.config/opencode/AGENTS.md) never collide or confuse.
  const rel = path.relative(u.userHome(), path.resolve(file)).replace(/[^a-zA-Z0-9._-]/g, '_') || path.basename(file);
  const dest = path.join(dir, `${rel}.${u.timestamp()}.bak`);
  fs.copyFileSync(file, dest);
  return dest;
}

// Compare symlink targets after resolving OS-level aliases (e.g. macOS /var -> /private/var),
// so cleanup still recognizes our own links when HOME or the repo path contains a symlinked prefix.
function sameLinkTarget(target, source) {
  const raw = path.resolve(target);
  if (raw === path.resolve(source)) return true;
  try { return fs.realpathSync(raw) === fs.realpathSync(source); } catch { return false; }
}

function installSkillLink(adapter, { mode = 'auto' } = {}) {
  const target = skillTargetDir(adapter);
  const source = skillSourceDir();
  u.ensureDir(path.dirname(target));
  let desired = mode === 'auto' ? (process.platform === 'win32' ? 'copy' : 'symlink') : mode;
  if (u.exists(target)) {
    let st = null; try { st = fs.lstatSync(target); } catch { /* ignore */ }
    if (st && st.isSymbolicLink()) {
      const resolved = path.resolve(path.dirname(target), fs.readlinkSync(target));
      if (sameLinkTarget(resolved, source)) return { target, method: 'symlink', changed: false };
      // Foreign symlink (another tool or user-managed): never overwrite.
      return { target, method: 'skipped', changed: false, reason: 'existing symlink points elsewhere (not overwritten)' };
    }
    if (st && st.isDirectory()) {
      const stState = cfg.loadAdapterState();
      const recorded = stState.adapter_targets && stState.adapter_targets[adapter._id];
      let managedCopy = !!(recorded && recorded.managed && recorded.method === 'copy');
      if (!managedCopy) {
        try {
          const srcSkill = path.join(source, 'SKILL.md');
          const dstSkill = path.join(target, 'SKILL.md');
          if (fs.existsSync(srcSkill) && fs.existsSync(dstSkill) && fs.readFileSync(srcSkill).equals(fs.readFileSync(dstSkill))) managedCopy = true;
        } catch { /* ignore */ }
      }
      if (!managedCopy) return { target, method: 'skipped', changed: false, reason: 'existing unmanaged directory (not overwritten)' };
      try {
        const srcSkill = path.join(source, 'SKILL.md'); const dstSkill = path.join(target, 'SKILL.md');
        if (desired !== 'symlink' && fs.existsSync(dstSkill) && fs.existsSync(srcSkill) && fs.readFileSync(srcSkill).equals(fs.readFileSync(dstSkill))) {
          return { target, method: 'copy', changed: false };
        }
      } catch { /* ignore */ }
      u.removePath(target);
    } else {
      return { target, method: 'skipped', changed: false, reason: 'existing non-directory entry (not overwritten)' };
    }
  }
  if (desired === 'symlink') {
    try {
      fs.symlinkSync(source, target, process.platform === 'win32' ? 'junction' : 'dir');
      return { target, method: 'symlink', changed: true };
    } catch { desired = 'copy'; }
  }
  // Copy mode: if a byte-identical SKILL.md copy is already in place, skip to keep sync idempotent.
  try {
    const srcSkill = path.join(source, 'SKILL.md'); const dstSkill = path.join(target, 'SKILL.md');
    if (fs.existsSync(dstSkill) && fs.existsSync(srcSkill) && fs.readFileSync(srcSkill).equals(fs.readFileSync(dstSkill))) {
      return { target, method: 'copy', changed: false };
    }
  } catch { /* ignore */ }
  u.copyRecursive(source, target);
  return { target, method: 'copy', changed: true };
}

function uninstallSkillTarget(adapter, state) {
  const target = skillTargetDir(adapter);
  if (!u.exists(target)) return { target, removed: false };
  const recorded = state.adapter_targets && state.adapter_targets[adapter._id];
  let st = null; try { st = fs.lstatSync(target); } catch { /* ignore */ }
  if (st && st.isSymbolicLink()) {
    const resolved = path.resolve(path.dirname(target), fs.readlinkSync(target));
    if (sameLinkTarget(resolved, skillSourceDir())) { u.removePath(target); return { target, removed: true }; }
    return { target, removed: false, reason: 'symlink points elsewhere (not PDE/DevEngine target)' };
  }
  if (recorded && recorded.managed && recorded.method === 'copy') { u.removePath(target); return { target, removed: true }; }
  return { target, removed: false, reason: 'not installed by DevEngine' };
}

module.exports = {
  MANAGED_BEGIN, MANAGED_END, SKILL_NAME, adaptersDir, skillSourceDir, listAdapterDefinitions, getAdapter,
  disabledAdapterIds, isAdapterDisabled,
  expandHome, detectInstalled, skillTargetDir, globalInstructionsPath, managedBlock, replaceManagedBlock,
  removeManagedBlock, backupFile, installSkillLink, uninstallSkillTarget,
};
