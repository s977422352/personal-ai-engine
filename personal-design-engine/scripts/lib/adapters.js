'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');

const MANAGED_BEGIN = '<!-- PDE:BEGIN managed by personal-design-engine -->';
const MANAGED_END = '<!-- PDE:END -->';

const SKILL_NAME = 'personal-design-engine';

function adaptersDir() { return path.join(u.pdeHome(), 'adapters'); }

function skillSourceDir() { return path.join(u.pdeHome(), 'skills', SKILL_NAME); }

function homeDir() { return u.userHome(); }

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
    .replace(/^\$\{HOME\}/, homeDir())
    .replace(/^\$\{PDE_HOME\}/, u.pdeHome())
    .replace(/^~(?=\/|\\|$)/, homeDir());
}

function detectInstalled(adapter) {
  const evidence = [];
  for (const h of adapter.hints || []) {
    const p = expandHome(h.path);
    if (u.exists(p)) evidence.push({ type: h.type, path: p });
  }
  for (const cmd of adapter.commands || []) {
    if (u.commandExists(cmd)) evidence.push({ type: 'command', path: cmd });
  }
  return { detected: evidence.length > 0, evidence };
}

function skillTargetDir(adapter) {
  return expandHome(adapter.skill_target);
}

function globalInstructionsPath(adapter) {
  if (!adapter.global_instructions) return null;
  return expandHome(adapter.global_instructions);
}

function managedBlock(vars) {
  const templatePath = path.join(adaptersDir(), 'generic', 'global-instructions.block.md');
  const template = u.readText(templatePath, '');
  const body = u.renderTemplate(template, vars).trim();
  return `${MANAGED_BEGIN}\n${body}\n${MANAGED_END}`;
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
  const name = `${path.basename(file).replace(/[^a-zA-Z0-9._-]/g, '_')}.${u.timestamp()}.bak`;
  const rel = path.relative(u.userHome(), path.resolve(file)).replace(/[^a-zA-Z0-9._-]/g, '_') || name;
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
  let desired = mode;
  if (desired === 'auto') desired = process.platform === 'win32' ? 'copy' : 'symlink';

  if (u.exists(target)) {
    let st;
    try { st = fs.lstatSync(target); } catch { st = null; }
    if (st && st.isSymbolicLink()) {
      const cur = fs.readlinkSync(target);
      const resolved = path.resolve(path.dirname(target), cur);
      if (sameLinkTarget(resolved, source)) return { target, method: 'symlink', changed: false };
      // Foreign symlink (other tool or user-managed): never overwrite.
      return { target, method: 'skipped', changed: false, reason: `existing symlink points elsewhere: ${cur}` };
    }
    if (st && st.isDirectory()) {
      // Existing real directory: only replace if it is a copy recorded as PDE-managed in state
      // OR its SKILL.md is byte-identical to our source (shared target already installed by another adapter).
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
      if (!managedCopy) {
        return { target, method: 'skipped', changed: false, reason: 'existing unmanaged directory (not overwritten)' };
      }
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
    } catch (e) {
      // Fall back to a versioned sync copy when symlinks are unavailable (Windows without privileges).
      desired = 'copy';
    }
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
  let st;
  try { st = fs.lstatSync(target); } catch { st = null; }
  if (st && st.isSymbolicLink()) {
    const resolved = path.resolve(path.dirname(target), fs.readlinkSync(target));
    if (sameLinkTarget(resolved, skillSourceDir())) { u.removePath(target); return { target, removed: true }; }
    return { target, removed: false, reason: 'symlink points elsewhere' };
  }
  if (recorded && recorded.managed && recorded.method === 'copy') {
    u.removePath(target);
    return { target, removed: true };
  }
  return { target, removed: false, reason: 'not installed by PDE (no managed marker)' };
}

function upsertJsonMcp(file, serverName, serverConfig) {
  const backup = backupFile(file, 'mcp');
  let data = u.readJson(file, null);
  if (!data || typeof data !== 'object') data = {};
  let containerKey = 'mcpServers';
  if (!data[containerKey] || typeof data[containerKey] !== 'object') data[containerKey] = {};
  data[containerKey][serverName] = serverConfig;
  u.writeJson(file, data);
  return { file, backup, changed: true };
}

function removeJsonMcp(file, serverName) {
  const data = u.readJson(file, null);
  if (!data || !data.mcpServers || !data.mcpServers[serverName]) return { file, changed: false };
  const backup = backupFile(file, 'mcp');
  delete data.mcpServers[serverName];
  u.writeJson(file, data);
  return { file, backup, changed: true };
}

function upsertTomlManagedBlock(file, serverName, blockBody) {
  const backup = backupFile(file, 'mcp-toml');
  const existing = u.readText(file, '');
  const block = `# PDE:BEGIN mcp ${serverName}\n${blockBody.trim()}\n# PDE:END mcp ${serverName}`;
  const startMarker = `# PDE:BEGIN mcp ${serverName}`;
  const endMarker = `# PDE:END mcp ${serverName}`;
  const s = existing.indexOf(startMarker);
  const e = existing.indexOf(endMarker);
  let next;
  if (s !== -1 && e !== -1 && e > s) {
    next = `${existing.slice(0, s)}${block}${existing.slice(e + endMarker.length)}`;
  } else {
    const sep = existing.length && !existing.endsWith('\n') ? '\n\n' : (existing.length ? '\n' : '');
    next = `${existing}${sep}${block}\n`;
  }
  u.atomicWrite(file, next);
  return { file, backup, changed: next !== existing };
}

function removeTomlManagedBlock(file, serverName) {
  const existing = u.readText(file, null);
  if (existing === null) return { file, changed: false };
  const startMarker = `# PDE:BEGIN mcp ${serverName}`;
  const endMarker = `# PDE:END mcp ${serverName}`;
  const s = existing.indexOf(startMarker);
  const e = existing.indexOf(endMarker);
  if (s === -1 || e === -1 || e < s) return { file, changed: false };
  const backup = backupFile(file, 'mcp-toml');
  let before = existing.slice(0, s).replace(/\n+$/, '');
  let after = existing.slice(e + endMarker.length).replace(/^\n+/, '');
  let next = before;
  if (after) next = before ? `${before}\n\n${after}` : after;
  if (next && !next.endsWith('\n')) next += '\n';
  u.atomicWrite(file, next);
  return { file, backup, changed: true };
}

// Playwright MCP is OPTIONAL integration (not installed by default).
function mcpServerConfig() {
  const pde = u.pdeHome();
  return {
    name: 'pde-playwright',
    config: {
      command: 'npx',
      args: ['-y', '@playwright/mcp@0.0.87', '--headless', '--isolated'],
      env: { PDE_HOME: pde },
    },
  };
}

function getMCPConfig(adapter) {
  if (!adapter.mcp) return null;
  return adapter.mcp;
}

module.exports = {
  MANAGED_BEGIN, MANAGED_END, SKILL_NAME, adaptersDir, skillSourceDir, listAdapterDefinitions,
  getAdapter, disabledAdapterIds, isAdapterDisabled, expandHome, detectInstalled, skillTargetDir, globalInstructionsPath, managedBlock,
  replaceManagedBlock, removeManagedBlock, backupFile, installSkillLink, uninstallSkillTarget,
  upsertJsonMcp, removeJsonMcp, upsertTomlManagedBlock, removeTomlManagedBlock, mcpServerConfig,
  getMCPConfig,
};
