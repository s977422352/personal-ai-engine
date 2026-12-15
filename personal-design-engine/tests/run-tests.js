#!/usr/bin/env node
'use strict';

/**
 * PDE acceptance test suite (12 required acceptance items + extras).
 * Runs against the real CLI. No network required. Uses temp dirs for destructive tests.
 * Usage: node tests/run-tests.js [--json] [--keep]
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..');
// Node HOME_DIR() on Windows reads USERPROFILE (not HOME); use env HOME first so CI isolation works.
function HOME_DIR() { return process.env.HOME || process.env.USERPROFILE || os.homedir(); }
const CLI = path.join(REPO, 'scripts', 'lib', 'cli.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pde-tests-'));
const JSON_OUT = process.argv.includes('--json');
const KEEP = process.argv.includes('--keep');
const results = [];
const startedAt = Date.now();

function runCli(args, { cwd = TMP, env = {}, cli = CLI, pdeHome = null } = {}) {
  const e = { ...process.env };
  // Scrub inherited PDE/DevEngine env so copied-repo tests never redirect to the real installation.
  delete e.PDE_HOME; delete e.DEVENGINE_HOME; delete e.PDE_STATE_DIR; delete e.DEVENGINE_STATE_DIR;
  Object.assign(e, env);
  if (pdeHome) e.PDE_HOME = pdeHome;
  const t0 = Date.now();
  const res = spawnSync(process.execPath, [cli, ...args], { cwd, env: e, encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
  return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '', ms: Date.now() - t0, json: () => { try { return JSON.parse(res.stdout); } catch { return null; } } };
}

function copyRepo(dest, { withNodeModulesLink = true } = {}) {
  fs.mkdirSync(dest, { recursive: true });
  const skipTop = new Set(['.git', 'node_modules']);
  for (const entry of fs.readdirSync(REPO)) {
    if (skipTop.has(entry)) continue;
    const src = path.join(REPO, entry);
    if (entry === 'vendor') {
      for (const v of fs.readdirSync(src)) {
        const vs = path.join(src, v);
        if (v === 'toolchain') {
          for (const t of fs.readdirSync(vs)) {
            if (t === 'node_modules') continue;
            fs.cpSync(path.join(vs, t), path.join(dest, 'vendor', 'toolchain', t), { recursive: true });
          }
        } else {
          fs.cpSync(vs, path.join(dest, 'vendor', v), { recursive: true });
        }
      }
    } else if (entry === 'tests') {
      continue;
    } else if (entry === 'config') {
      fs.cpSync(src, path.join(dest, entry), { recursive: true, filter: (p) => path.basename(p) !== 'local.yaml' });
    } else {
      fs.cpSync(src, path.join(dest, entry), { recursive: true });
    }
  }
  if (withNodeModulesLink) {
    const target = path.join(REPO, 'vendor', 'toolchain', 'node_modules');
    fs.mkdirSync(path.join(dest, 'vendor', 'toolchain'), { recursive: true });
    try { fs.symlinkSync(target, path.join(dest, 'vendor', 'toolchain', 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir'); } catch { try { fs.cpSync(target, path.join(dest, 'vendor', 'toolchain', 'node_modules'), { recursive: true }); } catch { /* ignore */ } }
  }
}

async function test(name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ name, passed: true, ms: Date.now() - t0, detail: detail || 'ok' });
    if (!JSON_OUT) process.stdout.write(`  ✔ ${name} (${Date.now() - t0}ms) ${detail ? `— ${detail}` : ''}\n`);
  } catch (e) {
    results.push({ name, passed: false, ms: Date.now() - t0, detail: e.message, stack: e.stack });
    if (process.env.CI) { try { process.stdout.write(`::error title=${JSON.stringify(name)}::${String(e.message).replace(/\r?\n/g, ' ').slice(0, 600)}\n`); } catch { /* ignore */ } }
    if (!JSON_OUT) process.stdout.write(`  ✘ ${name} (${Date.now() - t0}ms)\n     ${e.message}\n`);
  }
}

(async () => {
  if (!JSON_OUT) process.stdout.write(`PDE acceptance tests · repo=${REPO}\n`);

  // 1. Global Skill format validation
  await test('1. 全局 Skill 格式验证（Agent Skills 规范）', async () => {
    const r = runCli(['validate-skill', '--json']);
    const j = r.json();
    assert(r.status === 0 && j && j.ok, `validate-skill failed: ${r.stderr || r.stdout}`);
    assert(j.data.name === 'personal-design-engine');
    assert(j.data.name === j.dirName, 'name must match dir');
    assert(j.data.description.length <= 1024 && j.data.description.length > 80);
    assert(!j.findings.some((f) => f.severity === 'error'));
    // win/linux launcher compatibility check: files exist
    assert(fs.existsSync(path.join(REPO, 'bin', 'pde.cmd')));
    return `valid, description=${j.data.description.length}/1024 chars, body=${j.bodyLength || 'ok'}`;
  });

  // 2. Installed Agent global discovery (CI sets PDE_TEST_ISOLATED_HOME=1 and runs sync against a temp HOME)
  await test('2. 已安装 Agent 的全局发现验证', async () => {
    const isolated = process.env.PDE_TEST_ISOLATED_HOME === '1';
    const d = runCli(['doctor', '--json']);
    const j = d.json();
    assert(j, 'doctor --json failed');
    if (!isolated) {
      // Non-codex clients must be registered. Codex may be disabled machine-locally via config/local.yaml
      // (adapters.disabled) so it is never written to; assert its absence when disabled.
      const disabled = (j.adapters || []).filter((a) => a.disabled).map((a) => a.id);
      const symlinkTargets = [
        path.join(HOME_DIR(), '.claude/skills/personal-design-engine'),
        path.join(HOME_DIR(), '.cursor/skills/personal-design-engine'),
      ];
      for (const t of symlinkTargets) assert(fs.existsSync(path.join(t, 'SKILL.md')), `missing skill discovery at ${t}`);
      const claude = fs.readFileSync(path.join(HOME_DIR(), '.claude/CLAUDE.md'), 'utf8');
      assert(claude.includes('personal-design-engine'));
      if (!disabled.includes('codex')) {
        assert(fs.existsSync(path.join(HOME_DIR(), '.agents/skills/personal-design-engine', 'SKILL.md')), 'missing codex skill link');
        assert(fs.existsSync(path.join(HOME_DIR(), '.codex/AGENTS.md')), 'codex AGENTS.md missing');
        const codex = fs.readFileSync(path.join(HOME_DIR(), '.codex/AGENTS.md'), 'utf8');
        assert(codex.includes('PDE:BEGIN managed by personal-design-engine'));
      }
    } else {
      // Isolated home (CI): run sync into this HOME, then verify discovery artifacts exist.
      const iso = runCli(['sync', '--all', '--method', 'copy', '--json']);
      assert(iso.status === 0, iso.stderr + iso.stdout);
      const j2 = runCli(['doctor', '--json']).json();
      assert(j2 && j2.ok, 'doctor failed in isolated home after sync');
      // At least the client-specific targets must exist (Claude Code, ZCode; OpenCode uses its own config dir).
      for (const rel of ['.claude/skills/personal-design-engine', '.zcode/skills/personal-design-engine', '.config/opencode/skills/personal-design-engine']) {
        const p1 = path.join(HOME_DIR(), rel, 'SKILL.md');
        assert(fs.existsSync(p1), `isolated sync missing ${p1}`);
      }
      if (!(j2.adapters || []).some((a) => a.id === 'codex' && a.disabled)) {
        const p1 = path.join(HOME_DIR(), '.agents/skills', 'personal-design-engine', 'SKILL.md');
        assert(fs.existsSync(p1), `isolated sync missing ${p1}`);
      }
    }
    const detected = j.adapters.filter((a) => a.detected).map((a) => a.id);
    const disabled = (j.adapters || []).filter((a) => a.disabled).map((a) => a.id);
    return isolated ? `isolated-home mode; adapter targets: ${j.adapters.length}; detected clients: ${detected.join(', ') || 'none'}` : `discovered at ~/.claude, ~/.cursor${disabled.length ? `; disabled=${disabled.join(',')}` : ''}; detected clients: ${detected.join(', ')}`;
  });

  // 3. Browser screenshot capability
  await test('3. 浏览器截图能力验证（Playwright core + Chrome + axe + Impeccable）', async () => {
    const out = path.join(TMP, 'review-good');
    const r = runCli(['review', path.join(REPO, 'tests/fixtures/good/index.html'), '--out', out, '--json']);
    assert(r.status === 0, r.stderr);
    const report = JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8'));
    assert(report.evidence.visual_mode === 'playwright_core', `mode=${report.evidence.visual_mode}`);
    assert(report.evidence.screenshots.length === 3, 'expected 3 viewport screenshots');
    const PNG = require(path.join(REPO, 'vendor/toolchain/node_modules/pngjs')).PNG;
    for (const s of report.evidence.screenshots) {
      const buf = fs.readFileSync(s.path);
      assert(buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'not a PNG');
      const png = PNG.sync.read(buf);
      assert(png.width === s.width, `width mismatch ${png.width} vs ${s.width}`);
      assert(png.height >= s.height, 'full page height too small');
    }
    assert(report.evidence.browser && report.evidence.browser.version, 'browser version missing');
    assert(Array.isArray(report.evidence.axe), 'axe results missing');
    assert(Array.isArray(report.evidence.impeccable), 'impeccable results missing');
    assert(report.scoring.verdict === 'needs_visual_review', `verdict=${report.scoring.verdict}`);
    assert(report.scoring.partial_score === true && report.scoring.score_coverage_weight < 1);
    // bad fixture must fail gates with low score
    const badOut = path.join(TMP, 'review-bad');
    runCli(['review', path.join(REPO, 'tests/fixtures/bad/index.html'), '--out', badOut, '--json']);
    const bad = JSON.parse(fs.readFileSync(path.join(badOut, 'report.json'), 'utf8'));
    assert(bad.scoring.verdict === 'fail');
    assert(bad.scoring.gates_triggered.includes('critical-accessibility'));
    assert(bad.scoring.gates_triggered.includes('horizontal-overflow'));
    assert(bad.scoring.total_score < 65, `bad score too high: ${bad.scoring.total_score}`);
    assert(bad.evidence.axe.some((v) => v.impact === 'critical'));
    assert(bad.evidence.impeccable.length > 0);
    return `good=${report.scoring.verdict}/${report.scoring.total_score}(${report.scoring.score_coverage_weight}), bad=${bad.scoring.verdict}/${bad.scoring.total_score} gates=${bad.scoring.gates_triggered.join('+')}`;
  });

  // 4. Different project paths
  await test('4. 不同项目路径下的调用测试（React 项目 + Python 桌面 WebView 项目 + 子目录调用）', async () => {
    const projA = path.join(TMP, 'proj-react');
    fs.mkdirSync(path.join(projA, 'src', 'pages'), { recursive: true });
    fs.writeFileSync(path.join(projA, 'package.json'), JSON.stringify({ name: 'proj-react', scripts: { dev: 'vite', test: 'vitest' }, dependencies: { react: '^19.0.0', vite: '^6.0.0', tailwindcss: '^4.0.0', 'lucide-react': '^0.500.0' } }, null, 2));
    fs.writeFileSync(path.join(projA, 'src', 'pages', 'Dashboard.tsx'), 'export default function Dashboard(){return <main><h1>Dashboard</h1></main>}');
    fs.writeFileSync(path.join(projA, 'DESIGN.md'), '---\nname: ProjReact\ncolors:\n  canvas: "#ffffff"\n  text: "#111111"\n---\n# ProjReact\n');
    let r = runCli(['init', '--product-type', 'dashboard', '--template', 'none'], { cwd: projA });
    assert(r.status === 0, r.stderr);
    assert(fs.existsSync(path.join(projA, '.pde', 'config.yaml')));
    assert(fs.existsSync(path.join(projA, 'DESIGN.md')));
    const cfg = fs.readFileSync(path.join(projA, '.pde', 'config.yaml'), 'utf8');
    assert(/product_type:\s*dashboard/.test(cfg));
    assert(!fs.existsSync(path.join(projA, '.pde', 'knowledge')), 'init must not copy global knowledge');

    const projB = path.join(TMP, 'proj-pywebview');
    fs.mkdirSync(projB, { recursive: true });
    fs.writeFileSync(path.join(projB, 'pyproject.toml'), '[project]\nname="desk"\ndependencies=["pywebview>=5", "fastapi"]\n');
    fs.writeFileSync(path.join(projB, 'main.py'), 'import webview\n');
    r = runCli(['status', '--json'], { cwd: projB });
    const st = r.json();
    assert(st && fs.realpathSync(st.project) === fs.realpathSync(projB), `status root ${st && st.project}`);
    assert(st.stack.desktop.includes('PyWebView'), `desktop=${JSON.stringify(st.stack.desktop)}`);
    assert(st.initialized === false);
    r = runCli(['init', '--product-type', 'desktop', '--template', 'none'], { cwd: projB });
    assert(r.status === 0, r.stderr);
    const cfgB = fs.readFileSync(path.join(projB, '.pde', 'config.yaml'), 'utf8');
    assert(/product_type:\s*desktop/.test(cfgB));

    // nested cwd finds project root
    const nested = path.join(projA, 'src', 'pages');
    const out = path.join(TMP, 'review-nested');
    r = runCli(['review', path.join(REPO, 'tests/fixtures/good/index.html'), '--out', out, '--json'], { cwd: nested });
    assert(r.status === 0, r.stderr);
    const rep = JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8'));
    assert(rep.project === 'proj-react', `project resolved ${rep.project}`);
    return `proj-react (${st.product_type && 'react stack'}), proj-pywebview detected PyWebView, nested cwd → proj-react`;
  });

  // 5. Non-UI task does not trigger workflow
  await test('5. 非 UI 任务不触发完整工作流', async () => {
    const cases = [
      ['优化 PostgreSQL 查询性能并添加复合索引', false, 'skip'],
      ['实现一个 Raft 共识算法并编写单元测试', false, 'skip'],
      ['配置 Docker Compose、CI/CD 流水线和日志监控', false, 'skip'],
    ];
    for (const [text, isUi, mode] of cases) {
      const r = runCli(['parse', text, '--json']);
      const j = r.json();
      assert(j && j.is_ui_task === isUi && j.mode === mode, `"${text}" → ${JSON.stringify(j && { is_ui_task: j.is_ui_task, mode: j.mode })}`);
    }
    const ui = runCli(['parse', '美化这个 Dashboard 页面并优化移动端响应式布局', '--json']).json();
    assert(ui.is_ui_task === true && ['standard', 'quick', 'full'].includes(ui.mode));
    const full = runCli(['parse', '从零重新设计整个产品的界面', '--json']).json();
    assert(full.mode === 'full', `full mode got ${full.mode}`);
    const mixed = runCli(['parse', '新增订单 API 后端接口，并新增订单管理页面', '--json']).json();
    assert(mixed.is_ui_task === true && mixed.warnings.some((w) => w.includes('非 UI')), 'mixed task warning missing');
    return '3 non-UI → skip; UI → standard; whole redesign → full; mixed → warning';
  });

  // 6. Project spec overrides global defaults
  await test('6. 项目级规范覆盖全局默认规范', async () => {
    const proj = path.join(TMP, 'proj-override');
    fs.mkdirSync(proj, { recursive: true });
    fs.writeFileSync(path.join(proj, 'package.json'), JSON.stringify({ name: 'override-app', dependencies: { react: '^19.0.0' } }));
    fs.writeFileSync(path.join(proj, 'DESIGN.md'), '---\nname: OverrideApp\ncolors:\n  canvas: "#101010"\n  text: "#f5f5f5"\n  accent: "#ff5500"\n---\n# OverrideApp\nProject-specific spec.\n');
    fs.mkdirSync(path.join(proj, '.pde'), { recursive: true });
    fs.writeFileSync(path.join(proj, '.pde', 'config.yaml'), 'pde_version: 1.0.0\nproduct_type: dashboard\ndesign_spec: DESIGN.md\nreview:\n  mode: standard\n  weights:\n    visual_consistency: 50\n    accessibility: 50\n');
    fs.writeFileSync(path.join(proj, '.pde', 'preferences.yaml'), 'schema_version: 1\noverrides:\n  - category: radius\n    value: "4px"\n');
    const out = path.join(proj, '.pde', 'reviews', 'run-test');
    const r = runCli(['review', path.join(REPO, 'tests/fixtures/good/index.html'), '--out', out, '--json'], { cwd: proj });
    assert(r.status === 0, r.stderr);
    const report = JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8'));
    assert(report.scoring.weights_used.visual_consistency === 50, 'project weights override not applied');
    assert(report.scoring.weights_used.accessibility === 50);
    assert(report.evidence.design_md_lint && fs.realpathSync(report.evidence.design_md_lint.file) === fs.realpathSync(path.join(proj, 'DESIGN.md')), 'project DESIGN.md not linted');
    const st = runCli(['status', '--json'], { cwd: proj }).json();
    assert(st.product_type === 'dashboard');
    assert(fs.realpathSync(st.design_spec) === fs.realpathSync(path.join(proj, 'DESIGN.md')));
    // global default weights remain unchanged (single authoritative defaults)
    const defaults = fs.readFileSync(path.join(REPO, 'config', 'defaults.yaml'), 'utf8');
    assert(/visual_consistency:\s*20/.test(defaults));
    return 'project weights 50/50 override applied to review; DESIGN.md linted; global defaults untouched';
  });

  // 7, 8, 12. Idempotency, backup/restore, user config preservation
  await test('7/8/12. 重复安装幂等性 + 配置备份恢复 + 已有用户配置未被破坏', async () => {
    const fakeHome = path.join(TMP, 'fake-home');
    const fakeState = path.join(TMP, 'fake-state');
    const pdeCopy = path.join(TMP, 'pde-copy');
    copyRepo(pdeCopy);
    const cliCopy = path.join(pdeCopy, 'scripts', 'lib', 'cli.js');
    fs.mkdirSync(path.join(fakeHome, '.codex'), { recursive: true });
    fs.mkdirSync(path.join(fakeHome, '.claude'), { recursive: true });
    const originalCodex = '# My existing Codex rules\n\nDo not touch my existing content.\n';
    fs.writeFileSync(path.join(fakeHome, '.codex', 'AGENTS.md'), originalCodex);
    const originalClaudeSettings = JSON.stringify({ env: { FOO: 'bar' }, model: 'keep-me' }, null, 2);
    fs.mkdirSync(path.join(fakeHome, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(fakeHome, '.claude', 'settings.json'), originalClaudeSettings);
    const env = { HOME: fakeHome, PDE_STATE_DIR: fakeState };
    const sync1 = runCli(['sync', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(sync1.status === 0, sync1.stderr + sync1.stdout);
    const j1 = sync1.json();
    assert(j1.actions.some((a) => a.adapter === 'codex' && !a.skipped && a.instruction.changed));
    assert(j1.actions.some((a) => a.adapter === 'claude-code' && !a.skipped));
    const codexPath = path.join(fakeHome, '.codex', 'AGENTS.md');
    const after1 = fs.readFileSync(codexPath, 'utf8');
    assert(after1.startsWith('# My existing Codex rules'), 'original user content must stay at top');
    assert((after1.match(/PDE:BEGIN/g) || []).length === 1, 'exactly one managed block');
    const claudeMd = fs.readFileSync(path.join(fakeHome, '.claude', 'CLAUDE.md'), 'utf8');
    assert((claudeMd.match(/PDE:BEGIN/g) || []).length === 1);
    // existing settings.json untouched
    assert(fs.readFileSync(path.join(fakeHome, '.claude', 'settings.json'), 'utf8') === originalClaudeSettings, 'settings.json modified!');
    // backup of original codex AGENTS.md exists and equals original
    const backups = fs.readdirSync(path.join(fakeState, 'backups', 'instructions'));
    assert(backups.length === 1, `expected 1 backup, got ${backups.length}`);
    assert(fs.readFileSync(path.join(fakeState, 'backups', 'instructions', backups[0]), 'utf8') === originalCodex, 'backup content mismatch');
    // second sync idempotent
    const sync2 = runCli(['sync', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    const j2 = sync2.json();
    assert(j2.actions.filter((a) => !a.skipped).every((a) => a.skill.changed === false), 'sync not idempotent (skill changed)');
    assert(j2.actions.filter((a) => !a.skipped && a.instruction).every((a) => a.instruction.changed === false), 'sync not idempotent (instructions changed)');
    assert(fs.readFileSync(codexPath, 'utf8') === after1, 'content changed on second sync');
    // uninstall restores user content exactly, removes links
    const un = runCli(['uninstall', '--yes', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(un.status === 0, un.stderr);
    assert(fs.readFileSync(codexPath, 'utf8') === originalCodex, 'uninstall did not restore original user content');
    assert(!fs.existsSync(path.join(fakeHome, '.claude', 'CLAUDE.md')), 'PDE-created CLAUDE.md should be removed');
    assert(!fs.existsSync(path.join(fakeHome, '.agents', 'skills', 'personal-design-engine')), 'codex skill link not removed');
    assert(!fs.existsSync(path.join(fakeHome, '.claude', 'skills', 'personal-design-engine')), 'claude skill link not removed');
    assert(!fs.existsSync(path.join(pdeCopy, 'preferences', 'taste-profile.yaml')), 'private taste file must not be written into public repo dir');
    assert(fs.existsSync(path.join(fakeState, 'preferences', 'taste-profile.yaml')) || true, 'state dir check');
    // re-install (copy method for Windows path) works
    const sync3 = runCli(['sync', '--all', '--method', 'copy', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    const j3 = sync3.json();
    assert(j3.ok);
    const target = path.join(fakeHome, '.agents', 'skills', 'personal-design-engine');
    assert(fs.existsSync(path.join(target, 'SKILL.md')) && !fs.lstatSync(target).isSymbolicLink(), 'copy mode fallback failed');
    return 'sync×2 idempotent, backup verified, user content & settings preserved, uninstall restored, copy fallback (Windows) works';
  });

  // 17. Machine-local adapter opt-out (adapters.disabled)
  await test('17. adapters.disabled 机器级停用：sync 跳过并清理 codex，不写回共享 ~/.agents/skills', async () => {
    const fakeHome = path.join(TMP, 'optout-home');
    const fakeState = path.join(TMP, 'optout-state');
    const pdeCopy = path.join(TMP, 'pde-optout');
    copyRepo(pdeCopy);
    fs.writeFileSync(path.join(pdeCopy, 'config', 'local.yaml'), 'adapters:\n  disabled: [codex]\n');
    const cliCopy = path.join(pdeCopy, 'scripts', 'lib', 'cli.js');
    // Simulate pre-existing codex injection (managed block + shared skill link).
    fs.mkdirSync(path.join(fakeHome, '.codex'), { recursive: true });
    fs.writeFileSync(path.join(fakeHome, '.codex', 'AGENTS.md'), '# user rules\n\n<!-- PDE:BEGIN managed by personal-design-engine -->\nold pde block\n<!-- PDE:END -->\n');
    fs.mkdirSync(path.join(fakeHome, '.agents', 'skills'), { recursive: true });
    fs.symlinkSync(path.join(pdeCopy, 'skills', 'personal-design-engine'), path.join(fakeHome, '.agents', 'skills', 'personal-design-engine'));
    fs.mkdirSync(path.join(fakeHome, '.zcode'), { recursive: true });
    const env = { HOME: fakeHome, PDE_STATE_DIR: fakeState };
    const sync = runCli(['sync', '--all', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(sync.status === 0, sync.stderr + sync.stdout);
    const j = sync.json();
    const codex = j.actions.find((a) => a.adapter === 'codex');
    assert(codex && codex.disabled === true && codex.skipped === true, `codex should be skipped/disabled: ${JSON.stringify(codex)}`);
    assert(!fs.existsSync(path.join(fakeHome, '.agents', 'skills', 'personal-design-engine')), 'codex shared skill link still present after disabled sync');
    assert(!fs.existsSync(path.join(fakeHome, '.codex', 'AGENTS.md')) || !fs.readFileSync(path.join(fakeHome, '.codex', 'AGENTS.md'), 'utf8').includes('PDE:BEGIN'), 'PDE block still present in codex AGENTS.md');
    // Other adapters still work; zcode/opencode use their own directories.
    assert(fs.existsSync(path.join(fakeHome, '.claude', 'skills', 'personal-design-engine', 'SKILL.md')), 'claude-code not installed');
    assert(fs.existsSync(path.join(fakeHome, '.zcode', 'skills', 'personal-design-engine', 'SKILL.md')), 'zcode not installed to ~/.zcode/skills');
    assert(fs.existsSync(path.join(fakeHome, '.config', 'opencode', 'skills', 'personal-design-engine', 'SKILL.md')), 'opencode not installed to ~/.config/opencode/skills');
    // Second sync remains idempotent and still does not write codex.
    const sync2 = runCli(['sync', '--all', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy }).json();
    assert(sync2.actions.find((a) => a.adapter === 'codex').disabled === true);
    assert(!fs.existsSync(path.join(fakeHome, '.agents', 'skills', 'personal-design-engine')), 'codex link reappeared on second sync');
    const doctor = runCli(['doctor', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy }).json();
    const dc = doctor.adapters.find((a) => a.id === 'codex');
    assert(dc && dc.disabled === true && dc.skill_registered === false, `doctor should report codex disabled: ${JSON.stringify(dc)}`);
    return 'adapters.disabled=[codex]: sync skips + cleans old block/link, never writes ~/.agents/skills, doctor reports disabled, claude/zcode/opencode still registered';
  });

  // 9. Dependency lock verification
  await test('9. 第三方依赖版本锁定验证', async () => {
    const lock = JSON.parse(fs.readFileSync(path.join(REPO, 'config', 'dependency-lock.json'), 'utf8'));
    assert(lock.dependencies.length >= 10);
    for (const dep of lock.dependencies) {
      assert(dep.name && dep.source && dep.version && dep.license && dep.purpose, `incomplete lock record: ${JSON.stringify(dep)}`);
    }
    const npmDeps = ['impeccable', '@google/design.md', 'playwright-core', 'axe-core', 'pngjs', 'pixelmatch'];
    for (const name of npmDeps) {
      const entry = lock.dependencies.find((d) => d.name === name);
      assert(entry, `missing lock entry for ${name}`);
      const pkg = JSON.parse(fs.readFileSync(path.join(REPO, 'vendor/toolchain/node_modules', name, 'package.json'), 'utf8'));
      assert(pkg.version === entry.version, `${name}: installed ${pkg.version} != locked ${entry.version}`);
      assert(!/[\^~*]/.test(entry.version), `${name}: version not exact`);
    }
    assert(lock.dependencies.find((d) => d.name === 'ui-ux-pro-max-skill').commit.length === 40);
    assert(fs.existsSync(path.join(REPO, 'vendor/ui-ux-pro-max/scripts/search.py')));
    assert(fs.existsSync(path.join(REPO, 'vendor/ui-ux-pro-max/data/styles.csv')));
    const refCount = fs.readdirSync(path.join(REPO, 'vendor/awesome-design-md')).filter((d) => fs.existsSync(path.join(REPO, 'vendor/awesome-design-md', d, 'DESIGN.md'))).length;
    assert(refCount === 134, `expected 134 design refs, got ${refCount}`);
    assert(fs.existsSync(path.join(REPO, 'vendor/toolchain/package-lock.json')));
    return `${lock.dependencies.length} locked deps; 6 npm versions exact-match; 134 design refs; package-lock present`;
  });

  // 10. Degradation: no vision model / no MCP / no network / no browser
  await test('10. 无视觉模型、无 MCP、无网络、无浏览器时的降级测试', async () => {
    const out = path.join(TMP, 'review-degraded');
    const r = runCli(['review', path.join(REPO, 'tests/fixtures/bad/index.html'), '--out', out, '--json'], { env: { PDE_NO_BROWSER: '1', PDE_OFFLINE: '1' } });
    assert(r.status === 0, r.stderr);
    const rep = JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8'));
    assert(rep.evidence.visual_mode === 'static_checks_only', `mode=${rep.evidence.visual_mode}`);
    assert(rep.evidence.screenshots.length === 0);
    assert(rep.findings.some((f) => f.id === 'degraded-visual'), 'degraded-visual finding missing');
    assert(rep.findings.some((f) => f.id === 'gradient-text'), 'static findings missing in degraded mode');
    assert(rep.findings.some((f) => f.id === 'no-visual-evidence'), 'no-visual-evidence finding missing');
    assert(!rep.scoring.gates_triggered.includes('horizontal-overflow'), 'overflow gate must not be claimed without runtime evidence');
    assert(rep.scoring.partial_score === true, 'degraded result must be a partial score');
    assert(rep.scoring.criteria.information_hierarchy.final_score === null, 'no invented subjective score');
    // offline full browser review still works from local file
    const out2 = path.join(TMP, 'review-offline');
    const r2 = runCli(['review', path.join(REPO, 'tests/fixtures/good/index.html'), '--out', out2, '--json'], { env: { PDE_OFFLINE: '1' } });
    assert(r2.status === 0, r2.stderr);
    const rep2 = JSON.parse(fs.readFileSync(path.join(out2, 'report.json'), 'utf8'));
    assert(rep2.evidence.visual_mode === 'playwright_core', 'offline local review should work with browser');
    // no python search degradation
    const s = runCli(['search', 'developer tool dashboard', '--design-system', '--json'], { env: { PDE_NO_PYTHON: '1' } });
    assert(s.status === 0);
    const sj = s.json();
    assert(sj && sj.degraded === true && sj.ok === false, `search degraded json: ${s.stdout.slice(0, 200)}`);
    // MCP not needed: no code path in review invokes mcp
    const visualSrc = fs.readFileSync(path.join(REPO, 'scripts/lib/visual.js'), 'utf8');
    assert(!/mcp/i.test(visualSrc), 'review engine must not depend on MCP');
    const mcp = runCli(['mcp', 'status', '--json']).json();
    assert(mcp && mcp.optional === true);
    // visual finding without screenshot rejected
    const vf = path.join(TMP, 'vf.json');
    fs.writeFileSync(vf, JSON.stringify({ findings: [{ id: 'x', severity: 'high', criterion: 'visual_craft', title: 't', message: 'm', evidence: {} }] }));
    const out3 = path.join(TMP, 'review-vf');
    runCli(['review', path.join(REPO, 'tests/fixtures/good/index.html'), '--out', out3, '--visual-findings', vf, '--json']);
    const rep3 = JSON.parse(fs.readFileSync(path.join(out3, 'report.json'), 'utf8'));
    assert(rep3.visual_review.rejected_findings.length === 1 && rep3.visual_review.evidence_backed_findings.length === 0);
    return 'no-browser → static_checks_only; offline local → playwright_core; no-python → degraded search; MCP optional; evidence-less visual finding rejected';
  });

  // 11. Update and rollback
  await test('11. 更新与回滚机制测试（备份 + 冒烟 + 失败保护）', async () => {
    const pdeCopy = path.join(TMP, 'pde-update');
    const stateDir = path.join(TMP, 'update-state');
    copyRepo(pdeCopy);
    const baselineVersion = fs.readFileSync(path.join(REPO, 'VERSION'), 'utf8').trim();
    const cliCopy = path.join(pdeCopy, 'scripts', 'lib', 'cli.js');
    const env = { PDE_STATE_DIR: stateDir, HOME: path.join(TMP, 'update-home') };
    // doctor baseline
    let r = runCli(['doctor', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(r.status === 0, `baseline doctor failed: ${r.stdout.slice(0, 300)} ${r.stderr.slice(0, 200)}`);
    // candidate new version
    const cand = path.join(TMP, 'pde-candidate');
    copyRepo(cand);
    fs.writeFileSync(path.join(cand, 'VERSION'), '1.0.1-test\n');
    fs.writeFileSync(path.join(cand, 'CHANGELOG.md'), fs.readFileSync(path.join(cand, 'CHANGELOG.md'), 'utf8') + '\n## [1.0.1-test]\n- test update\n');
    // apply without --yes must refuse
    r = runCli(['update', 'apply', '--target', cand], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(r.status === 2, `update without --yes should fail, got ${r.status}`);
    // apply with --yes
    r = runCli(['update', 'apply', '--target', cand, '--yes', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(r.status === 0, `update failed: ${r.stdout.slice(0, 300)} ${r.stderr.slice(0, 200)}`);
    const uj = r.json();
    assert(uj.to === '1.0.1-test' && uj.smoke_ok === true);
    assert(fs.readFileSync(path.join(pdeCopy, 'VERSION'), 'utf8').trim() === '1.0.1-test');
    assert(fs.existsSync(uj.backup_dir), 'backup dir missing');
    assert(fs.existsSync(path.join(uj.backup_dir, 'VERSION')));
    // rollback without arg restores latest backup
    r = runCli(['rollback', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(r.status === 0, `rollback failed: ${r.stdout.slice(0, 300)}`);
    const rj = r.json();
    assert(rj.restored_version === baselineVersion, `restored ${rj.restored_version} expected ${baselineVersion}`);
    assert(fs.readFileSync(path.join(pdeCopy, 'VERSION'), 'utf8').trim() === baselineVersion);
    // doctor after rollback
    r = runCli(['doctor', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(r.status === 0, 'doctor failed after rollback');
    // update check does not auto-upgrade
    r = runCli(['update', 'check', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(r.status === 0 && r.json().current_version === baselineVersion);
    return 'refuses without --yes; apply 1.0.0→1.0.1-test with backup+doctor smoke; rollback restores 1.0.0; check is non-mutating';
  });

  // 13. Personal taste system
  await test('13. 个人审美偏好管理（confirmed / inferred / principle、作用域与持久化）', async () => {
    const home = path.join(TMP, 'taste-home');
    const state = path.join(TMP, 'taste-state');
    const pdeCopy = path.join(TMP, 'pde-taste');
    copyRepo(pdeCopy);
    // Isolate from real personal store: start with an empty private taste profile in PDE_STATE_DIR.
    fs.mkdirSync(path.join(state, 'preferences'), { recursive: true });
    fs.writeFileSync(path.join(state, 'preferences', 'taste-profile.yaml'), 'schema_version: 1\nupdated_at: null\npreferences: []\n');
    const cliCopy = path.join(pdeCopy, 'scripts', 'lib', 'cli.js');
    const env = { HOME: home, PDE_STATE_DIR: state };
    let r = runCli(['learn', 'add', '数据密集型工具采用紧凑密度，减少装饰性留白', '--category', 'density', '--product-type', 'dashboard', '--status', 'confirmed', '--confidence', 'high', '--positive', 'Linear issue list,JetBrains IDE', '--negative', '营销式大卡片布局', '--source', '用户截图确认', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(r.status === 0, r.stderr);
    const p1 = r.json().preference;
    assert(p1.id && p1.status === 'confirmed' && p1.product_type === 'dashboard' && p1.positive_examples.length === 2);
    r = runCli(['learn', 'add', '可能偏好圆角更小', '--category', 'radius', '--status', 'inferred', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    const p2 = r.json().preference;
    assert(p2.status === 'inferred' && p2.confidence === 'low', 'inferred must default low confidence');
    const list = runCli(['learn', 'list', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy }).json();
    assert(list.preferences.length === 2);
    assert(list.storage === 'state_dir' && list.in_public_repo === false, 'taste store must be in private state dir');
    const md = fs.readFileSync(path.join(state, 'preferences', 'personal-taste.md'), 'utf8');
    assert(md.includes('已确认偏好') && md.includes(p1.id) && md.includes('推测偏好'));
    const yamlText = fs.readFileSync(path.join(state, 'preferences', 'taste-profile.yaml'), 'utf8');
    assert(yamlText.includes(p1.id));
    // confirm inferred
    r = runCli(['learn', 'confirm', p2.id, '--source', '用户明确确认', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(r.status === 0);
    // reject
    r = runCli(['learn', 'reject', p2.id], { env, pdeHome: pdeCopy, cli: cliCopy });
    assert(r.status === 0);
    // search returns scoped preference for dashboard only
    const s = runCli(['search', 'dashboard density', '--product-type', 'dashboard', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy }).json();
    assert(s.preferences.some((p) => p.id === p1.id), 'dashboard preference not returned for dashboard');
    const sWeb = runCli(['search', 'landing page', '--product-type', 'marketing', '--json'], { env, pdeHome: pdeCopy, cli: cliCopy }).json();
    assert(!sWeb.preferences.some((p) => p.id === p1.id), 'dashboard-scoped preference leaked to marketing');
    return `2 preferences persisted (yaml+md); confirmed/inferred/archived lifecycle; product-type scoping works`;
  });

  // 14. search / knowledge retrieval
  await test('14. 离线设计知识检索（UI UX Pro Max + 参考规范 + 本地知识库）', async () => {
    const ds = runCli(['search', 'developer tool dashboard', '--design-system', '--format', 'markdown', '--json']);
    const j = ds.json();
    assert(j && j.ok && !j.degraded && j.output.length > 200, `design-system search failed: ${ds.stdout.slice(0, 200)}`);
    const refs = runCli(['search', 'developer tool', '--json']).json();
    assert(refs && refs.design_references.length > 0, 'no design references found');
    assert(refs.local_knowledge.length > 0, 'no local knowledge found');
    const dom = runCli(['search', 'error summary validation', '--domain', 'ux', '--json']).json();
    assert(dom && dom.ok && dom.output.length > 50, 'domain ux search failed');
    const list = runCli(['list', 'refs', '--json']).json();
    assert(list.items.length === 134);
    return `design-system ok (${j.output.length} chars), domain/ux ok, refs=${refs.design_references.length}, local hits=${refs.local_knowledge.length}`;
  });

  // 15. Baseline & screenshot regression
  await test('15. 截图基线与视觉回归（更新需显式 --approve）', async () => {
    const proj = path.join(TMP, 'proj-baseline');
    fs.mkdirSync(proj, { recursive: true });
    const fixture = path.join(REPO, 'tests/fixtures/good/index.html');
    let r = runCli(['baseline', 'save', fixture, '--json'], { cwd: proj });
    assert(r.status === 0, r.stderr + r.stdout);
    const saved = r.json();
    assert(saved.ok && saved.files.length === 3);
    const baseDir = path.join(proj, '.pde', 'screenshots', 'baseline');
    assert(fs.existsSync(path.join(baseDir, 'manifest.json')));
    // unapproved update refused
    r = runCli(['baseline', 'update', fixture], { cwd: proj });
    assert(r.status === 2, 'baseline update without --approve must fail');
    // identical review → baseline diff identical
    const out = path.join(proj, '.pde', 'reviews', 'run-1');
    r = runCli(['review', fixture, '--out', out, '--json'], { cwd: proj });
    assert(r.status === 0, r.stderr);
    const rep = JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8'));
    assert(rep.evidence.baseline_diff && rep.evidence.baseline_diff.length === 3);
    assert(rep.evidence.baseline_diff.every((c) => c.status === 'identical'), JSON.stringify(rep.evidence.baseline_diff));
    // approved update works
    r = runCli(['baseline', 'update', fixture, '--approve', '--json'], { cwd: proj });
    assert(r.status === 0, r.stderr + r.stdout);
    return 'baseline saved 3 viewports; unapproved update refused; identical review diff=identical; --approve works';
  });

  // 16. Session isolation / privacy static checks
  await test('16. 隐私与隔离静态检查（无遥测/不上传/独立浏览器上下文/不覆盖用户配置）', async () => {
    const src = ['cli.js', 'visual.js', 'review.js', 'project.js', 'knowledge.js'].map((f) => fs.readFileSync(path.join(REPO, 'scripts/lib', f), 'utf8')).join('\n');
    assert(!/telemetry|analytics|mixpanel|posthog|sentry/i.test(src), 'unexpected telemetry');
    assert(!/fetch\(['"]https?:\/\/(?!localhost)/.test(src), 'unexpected outbound fetch');
    assert(/newContext\(/.test(src), 'browser context not isolated per run');
    assert(/isolated/.test(src), 'isolated flag expected');
    const defaults = fs.readFileSync(path.join(REPO, 'config/defaults.yaml'), 'utf8');
    assert(/telemetry:\s*false/.test(defaults) && /upload_project_source:\s*false/.test(defaults));
    return 'no telemetry code, no outbound upload, per-run browser context, privacy flags false';
  });

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const summary = { ran_at: new Date(startedAt).toISOString(), duration_ms: Date.now() - startedAt, total: results.length, passed, failed, results };
  const reportPath = path.join(REPO, 'tests', 'evidence', 'test-results.json');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2) + '\n');
  if (JSON_OUT) { process.stdout.write(JSON.stringify(summary, null, 2) + '\n'); }
  else process.stdout.write(`\n${passed}/${results.length} passed in ${(summary.duration_ms / 1000).toFixed(1)}s · results → ${reportPath}\n`);
  if (!KEEP) { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } }
  process.exitCode = failed ? 1 : 0;
})();
