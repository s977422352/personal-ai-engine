'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');

function defaultsPath() { return path.join(u.pdeHome(), 'config', 'defaults.yaml'); }
function localConfigPath() { return path.join(u.pdeHome(), 'config', 'local.yaml'); }

function loadDefaults() {
  const defaults = u.readYaml(defaultsPath(), {});
  const local = u.readYaml(localConfigPath(), {});
  return u.deepMerge(defaults, local || {});
}

function findProjectRoot(startDir = process.cwd()) {
  let dir = path.resolve(startDir);
  while (true) {
    if (fs.existsSync(path.join(dir, '.pde', 'config.yaml'))) {
      return { root: dir, configured: true };
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // Fall back to nearest git root for uninitialised projects (discovery still works).
  dir = path.resolve(startDir);
  while (true) {
    if (fs.existsSync(path.join(dir, '.git'))) return { root: dir, configured: false };
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return { root: path.resolve(startDir), configured: false };
}

function loadProjectConfig(root) {
  const p = path.join(root, '.pde', 'config.yaml');
  if (!fs.existsSync(p)) return null;
  return u.readYaml(p, null);
}

function saveProjectConfig(root, cfg) {
  u.writeYaml(path.join(root, '.pde', 'config.yaml'), cfg);
}

function resolveProjectDesignSpec(root, projectConfig) {
  if (projectConfig && projectConfig.design_spec) {
    const p = path.resolve(root, projectConfig.design_spec);
    if (fs.existsSync(p)) return p;
  }
  const candidates = [
    path.join(root, 'DESIGN.md'),
    path.join(root, '.pde', 'DESIGN.md'),
    path.join(root, 'design', 'DESIGN.md'),
    path.join(root, 'docs', 'DESIGN.md'),
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

// Personal taste is PRIVATE data and must not live inside the public repo.
// Canonical location: <stateDir>/preferences/taste-profile.yaml (~/.pde/preferences by default).
function tastePath() { return path.join(u.stateDir(), 'preferences', 'taste-profile.yaml'); }
function tasteMarkdownPath() { return path.join(u.stateDir(), 'preferences', 'personal-taste.md'); }
function legacyTastePath() { return path.join(u.pdeHome(), 'preferences', 'taste-profile.yaml'); }

function tasteStorageInfo() {
  const store = tastePath();
  const legacy = legacyTastePath();
  return {
    storage: 'state_dir',
    store_path: store,
    markdown_path: tasteMarkdownPath(),
    legacy_path: legacy,
    legacy_present: fs.existsSync(legacy),
    in_public_repo: path.resolve(store).startsWith(path.resolve(u.pdeHome()) + path.sep),
  };
}

function loadTasteStore() {
  let data = u.readYaml(tastePath(), null);
  let migratedFrom = null;
  if ((!data || typeof data !== 'object') && fs.existsSync(legacyTastePath())) {
    data = u.readYaml(legacyTastePath(), null);
    if (data && typeof data === 'object') migratedFrom = legacyTastePath();
  }
  if (!data || typeof data !== 'object') {
    return { schema_version: 1, updated_at: null, preferences: [] };
  }
  if (!Array.isArray(data.preferences)) data.preferences = [];
  if (migratedFrom) {
    // Persist migration into the private store without touching repo contents.
    data.migrated_from = migratedFrom;
    u.writeYaml(tastePath(), data);
  }
  return data;
}

function saveTasteStore(store) {
  store.updated_at = u.isoNow();
  u.writeYaml(tastePath(), store);
  renderTasteMarkdown(store);
}

function renderTasteMarkdown(store) {
  const prefs = store.preferences || [];
  const confirmed = prefs.filter((p) => p.status === 'confirmed');
  const inferred = prefs.filter((p) => p.status === 'inferred');
  const principles = prefs.filter((p) => p.status === 'principle');
  const lines = [];
  lines.push('# 个人审美偏好档案');
  lines.push('');
  lines.push('> 本文件由 `pde learn` 从 `taste-profile.yaml` 生成，请勿手工编辑；修改请使用 CLI。');
  lines.push(`> 最近更新：${store.updated_at || '从未'}`);
  lines.push('');
  lines.push('## 状态说明');
  lines.push('');
  lines.push('- **confirmed（已确认偏好）**：经用户明确认可，可作为全局默认倾向，但项目明确规范优先。');
  lines.push('- **inferred（推测偏好）**：从一次选择或对话中推断，仅供参考，不得当作全局规则。');
  lines.push('- **principle（通用设计原则）**：不针对个人喜好的可用性/可访问性基线。');
  lines.push('');
  const section = (title, items) => {
    lines.push(`## ${title}（${items.length}）`);
    lines.push('');
    if (!items.length) { lines.push('_暂无记录。_'); lines.push(''); return; }
    for (const p of items) {
      const scope = p.product_type && p.product_type !== 'all' ? ` · 适用：${p.product_type}` : ' · 适用：全部产品';
      lines.push(`### ${p.id} · ${p.category}${scope}`);
      lines.push('');
      lines.push(p.description);
      lines.push('');
      const meta = [];
      if (p.confidence) meta.push(`置信度：${p.confidence}`);
      if (p.source) meta.push(`来源：${p.source}`);
      if (p.positive_examples && p.positive_examples.length) meta.push(`正向示例：${p.positive_examples.join(', ')}`);
      if (p.negative_examples && p.negative_examples.length) meta.push(`反向示例：${p.negative_examples.join(', ')}`);
      if (p.created_at) meta.push(`创建：${p.created_at}`);
      if (p.updated_at) meta.push(`更新：${p.updated_at}`);
      lines.push(`- ${meta.join('；')}`);
      lines.push('');
    }
  };
  section('已确认偏好', confirmed);
  section('通用设计原则', principles);
  section('推测偏好（待确认）', inferred);
  u.atomicWrite(tasteMarkdownPath(), lines.join('\n'));
}

function getPreferenceOverrides(root) {
  const p = path.join(root, '.pde', 'preferences.yaml');
  if (!fs.existsSync(p)) return null;
  return u.readYaml(p, null);
}

function getAdapterStatePath() { return path.join(u.stateDir(), 'adapters.json'); }

function loadAdapterState() {
  return u.readJson(getAdapterStatePath(), { version: 1, adapter_targets: {}, instruction_files: {} }) || { version: 1, adapter_targets: {}, instruction_files: {} };
}

function saveAdapterState(state) {
  u.writeJson(getAdapterStatePath(), state);
}

module.exports = {
  defaultsPath, localConfigPath, loadDefaults, findProjectRoot, loadProjectConfig,
  saveProjectConfig, resolveProjectDesignSpec, tastePath, tasteMarkdownPath, legacyTastePath,
  tasteStorageInfo, loadTasteStore, saveTasteStore, renderTasteMarkdown, getPreferenceOverrides,
  loadAdapterState, saveAdapterState,
};
