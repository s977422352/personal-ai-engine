'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const pde = require('./pde');

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.nuxt', '.svelte-kit', 'coverage', '.devengine', '.pde', '.venv', 'venv', '__pycache__', '.idea', '.vscode', 'target', 'out', 'openspec', '.specify', 'vendor']);

function scanRepo(root) {
  const info = { root, name: path.basename(root), files: 0, code_files: 0, test_files: 0, docs: {}, languages: {}, framework: [], has_git: false, git_dirty: null, git_commits: null, readme_bytes: 0, last_commit_at: null };
  info.has_git = fs.existsSync(path.join(root, '.git'));
  if (info.has_git) {
    const st = u.run('git', ['-C', root, 'status', '--porcelain'], { timeout: 10000 });
    info.git_dirty = st.ok ? st.stdout.trim().split('\n').filter(Boolean).length : null;
    const lg = u.run('git', ['-C', root, 'log', '-1', '--format=%cI|%s'], { timeout: 10000 });
    if (lg.ok && lg.stdout.trim()) { const [date, ...rest] = lg.stdout.trim().split('|'); info.last_commit_at = date; info.last_commit_subject = rest.join('|').slice(0, 120); }
    const cnt = u.run('git', ['-C', root, 'rev-list', '--count', 'HEAD'], { timeout: 10000 });
    info.git_commits = cnt.ok ? Number(cnt.stdout.trim()) || 0 : null;
  }
  const pkgPath = path.join(root, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = u.readJson(pkgPath, {}) || {};
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    const map = { react: 'React', next: 'Next.js', vue: 'Vue', svelte: 'Svelte', vite: 'Vite', electron: 'Electron', '@tauri-apps/api': 'Tauri', tailwindcss: 'Tailwind CSS', typescript: 'TypeScript', vitest: 'Vitest', jest: 'Jest', playwright: 'Playwright', '@playwright/test': 'Playwright', storybook: 'Storybook' };
    for (const [d, label] of Object.entries(map)) if (deps[d]) info.framework.push(label);
    if (pkg.scripts) { info.scripts = {}; for (const k of ['dev', 'start', 'test', 'build', 'lint', 'typecheck']) if (pkg.scripts[k]) info.scripts[k] = pkg.scripts[k]; }
  }
  const pyFiles = ['pyproject.toml', 'requirements.txt'];
  for (const f of pyFiles) if (fs.existsSync(path.join(root, f))) {
    const c = u.readText(path.join(root, f), '');
    if (/fastapi/i.test(c)) info.framework.push('FastAPI');
    if (/django/i.test(c)) info.framework.push('Django');
    if (/flask/i.test(c)) info.framework.push('Flask');
    if (/pywebview/i.test(c)) info.framework.push('PyWebView');
    if (/pytest/i.test(c) || f === 'pyproject.toml') info.framework.push('Python');
  }
  if (fs.existsSync(path.join(root, 'Cargo.toml'))) info.framework.push('Rust');
  if (fs.existsSync(path.join(root, 'go.mod'))) info.framework.push('Go');
  if (fs.existsSync(path.join(root, 'pubspec.yaml'))) info.framework.push('Flutter/Dart');

  const docPaths = {
    'docs/product/IDEA.md': 'idea', 'docs/product/RESEARCH.md': 'research', 'docs/product/PRD.md': 'prd',
    'docs/design/USER-FLOWS.md': 'user_flows', 'docs/design/DESIGN.md': 'design_local', 'DESIGN.md': 'design_md',
    'docs/architecture/ARCHITECTURE.md': 'architecture', 'docs/planning/ROADMAP.md': 'roadmap', 'docs/planning/BACKLOG.md': 'backlog_doc',
    'docs/quality/TEST-PLAN.md': 'test_plan', 'docs/release/RELEASE.md': 'release', 'docs/release/CHANGELOG.md': 'release_changelog',
    '.devengine/project.yaml': 'devengine_config', '.devengine/state.yaml': 'devengine_state', '.devengine/backlog.yaml': 'devengine_backlog',
    '.devengine/decisions': 'decisions_dir', '.devengine/acceptance.md': 'acceptance',
    'openspec/config.yaml': 'openspec_config', 'openspec/specs': 'openspec_specs', 'openspec/changes': 'openspec_changes', '.specify/memory/constitution.md': 'specify_constitution', '.specify/templates': 'specify_templates',
    'AGENTS.md': 'agents_md', 'CLAUDE.md': 'claude_md', '.github/copilot-instructions.md': 'copilot_instructions', 'README.md': 'readme',
  };
  for (const [rel, key] of Object.entries(docPaths)) {
    const p = path.join(root, rel);
    if (!fs.existsSync(p)) continue;
    const st = fs.statSync(p);
    info.docs[key] = rel;
    if (key === 'readme') info.readme_bytes = st.size;
    if (key === 'decisions_dir' && st.isDirectory() && fs.readdirSync(p).length === 0) delete info.docs[key];
  }
  const specFiles = [];
  if (fs.existsSync(path.join(root, 'openspec', 'specs'))) {
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name === 'spec.md') specFiles.push(path.relative(root, p)); } };
    walk(path.join(root, 'openspec', 'specs'));
  }
  info.openspec_specs = specFiles;
  const changesDir = path.join(root, 'openspec', 'changes');
  if (fs.existsSync(changesDir)) info.openspec_changes = fs.readdirSync(changesDir, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== 'archive').map((e) => e.name);

  let total = 0, code = 0, tests = 0;
  const langExt = { '.js': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript', '.ts': 'TypeScript', '.tsx': 'TypeScript', '.jsx': 'JavaScript', '.py': 'Python', '.go': 'Go', '.rs': 'Rust', '.java': 'Java', '.kt': 'Kotlin', '.swift': 'Swift', '.rb': 'Ruby', '.php': 'PHP', '.c': 'C', '.cpp': 'C++', '.h': 'C/C++', '.cs': 'C#', '.dart': 'Dart', '.vue': 'Vue', '.svelte': 'Svelte', '.html': 'HTML', '.css': 'CSS', '.scss': 'CSS', '.sql': 'SQL', '.sh': 'Shell' };
  const walk = (dir, depth) => {
    if (depth > 5 || total > 20000) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p, depth + 1); continue; }
      total++;
      const ext = path.extname(e.name).toLowerCase();
      if (langExt[ext]) { code++; info.languages[langExt[ext]] = (info.languages[langExt[ext]] || 0) + 1; }
      if (/(^|\/)(test|tests|__tests__|spec|e2e)(\/|$)|\.(test|spec)\.[a-z]+$/i.test(path.relative(root, p))) tests++;
    }
  };
  walk(root, 0);
  info.files = total; info.code_files = code; info.test_files = tests;
  info.design = pde.routeView(root);
  return info;
}

function classifyProject(scan) {
  const d = scan.docs || {};
  const hasCode = scan.code_files > 0;
  const hasTests = scan.test_files > 0;
  const hasDocs = Object.keys(d).filter((k) => !k.startsWith('devengine') && !k.startsWith('openspec') && !k.startsWith('specify')).length;
  const hasSpec = !!d.openspec_config || !!d.openspec_specs || !!d.prd;
  const hasConfig = !!d.devengine_config;
  let state = 'new';
  if (!hasCode && !hasConfig) state = hasDocs ? 'idea-stage' : 'empty';
  else if (hasCode && !hasDocs && !hasSpec && !hasConfig) state = 'brownfield-undocumented';
  else if (hasCode && (hasConfig || hasSpec || hasDocs >= 3)) state = scan.test_files === 0 ? 'active-no-tests' : 'active';
  else if (hasCode && hasDocs < 3) state = 'brownfield-undocumented';
  return {
    project_state: state, has_code: hasCode, has_tests: hasTests, test_files: scan.test_files,
    has_spec: hasSpec, has_config: hasConfig, has_docs: hasDocs >= 2,
    openspec: !!d.openspec_config, specify: !!d.specify_constitution,
    design_spec: scan.design.design_spec || d.design_md || null,
    pde_available: scan.design.available,
    recommendation: state === 'brownfield-undocumented' && hasCode ? 'rescue' : (hasCode ? null : (hasDocs ? 'explore' : 'explore')),
  };
}

module.exports = { scanRepo, classifyProject };
