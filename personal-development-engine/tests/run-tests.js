#!/usr/bin/env node
'use strict';

/**
 * DevEngine acceptance tests: scenarios A–J + system integrity (doctor/sync/PDE coexistence/update/rollback/uninstall).
 * Runs real CLI/OpenSpec/PDE invocations; temp projects under os.tmpdir(); no network required.
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..');
const CLI = path.join(REPO, 'scripts', 'lib', 'cli.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'devengine-tests-'));
const results = [];
const startedAt = Date.now();

function run(args, { cwd = TMP, env = {}, timeout = 180000 } = {}) {
  const t0 = Date.now();
  // Start from a clean env: parent DEVENGINE_HOME/PDE_HOME must not redirect copied-repo tests to the real installation.
  const baseEnv = { ...process.env }; delete baseEnv.DEVENGINE_HOME; delete baseEnv.PDE_HOME; delete baseEnv.PDE_STATE_DIR; delete baseEnv.DEVENGINE_STATE_DIR;
  const res = spawnSync(process.execPath, [CLI, ...args], { cwd, env: { ...baseEnv, ...env }, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 });
  return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '', ms: Date.now() - t0, json: () => { try { return JSON.parse(res.stdout); } catch { return null; } } };
}

function mkProject(name, { git = true } = {}) {
  const dir = path.join(TMP, name);
  fs.mkdirSync(dir, { recursive: true });
  if (git) spawnSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}
function writeFile(dir, rel, content) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), content); }
function readYamlSafe(file) { return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null; }

async function test(name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ name, passed: true, ms: Date.now() - t0, detail: detail || 'ok' });
    process.stdout.write(`  ✔ ${name} (${Date.now() - t0}ms) ${detail ? `— ${detail}` : ''}\n`);
  } catch (e) {
    results.push({ name, passed: false, ms: Date.now() - t0, detail: e.message, stack: e.stack });
    if (process.env.CI) { try { process.stdout.write(`::error title=${JSON.stringify(name)}::${String(e.message).replace(/\r?\n/g, ' ').slice(0, 600)}\n`); } catch { /* ignore */ } }
    process.stdout.write(`  ✘ ${name} (${Date.now() - t0}ms)\n     ${e.message}\n`);
  }
}

(async () => {
  process.stdout.write(`DevEngine acceptance tests · repo=${REPO}\n`);

  // Scenario A
  await test('A. 新软件想法 → 进入探索流程而非立即正式编码', async () => {
    const r = run(['route', '我有个想法，想做一个帮助独立开发者管理订阅和续费提醒的服务，先评估一下可行性', '--json']);
    const j = r.json();
    if (!j || j.mode !== 'explore') throw new Error(`expected explore, got ${r.stdout.slice(0, 200)}`);
    if (!/Phase 0 Idea/.test(j.pipeline.join(' ')) || !/G0/.test(j.gates.join(' '))) throw new Error(`explore pipeline/gate wrong: ${JSON.stringify(j.pipeline)} ${JSON.stringify(j.gates)}`);
    if (!/不自动|Do not start formal/.test(j.process_notes || '')) throw new Error('explore note missing no-auto-dev rule');
    // In a project initialized in explore mode, G0 is pending and no product code exists
    const dir = mkProject('scenario-a');
    const init = run(['init', '--mode', 'explore', '--product-type', 'commercial', '--goal', 'Subscription reminder idea'], { cwd: dir });
    if (init.status !== 0) throw new Error(init.stderr + init.stdout);
    const st = run(['status', '--json'], { cwd: dir }).json();
    if (st.lifecycle.mode !== 'explore' || st.lifecycle.phase !== 'idea' || st.lifecycle.gates.G0 !== 'pending') throw new Error(`state wrong: ${JSON.stringify(st.lifecycle)}`);
    const counts = fs.readdirSync(dir).filter((f) => !['.git', '.devengine', 'docs', 'openspec', 'AGENTS.md'].includes(f));
    if (counts.length) throw new Error(`explore init should not create product code: ${counts.join(',')}`);
    return `mode=explore, gates=${j.gates.join(',')}, init phase=idea, G0=pending, no product code created`;
  });

  // Scenario B
  await test('B. 完整新项目：定义 → 设计(PDE) → 架构 → 任务 → 实现 → 审查 → 验收', async () => {
    const dir = mkProject('scenario-b');
    writeFile(dir, 'package.json', JSON.stringify({ name: 'ledger-demo', scripts: { test: 'node tests/calc.test.js' } }, null, 2));
    writeFile(dir, 'tests/calc.test.js', "const assert=require('assert');const {balance}=require('../src/ledger.js');assert.strictEqual(balance([{amount:100},{amount:-30}]),70);console.log('calc test passed');\n");
    let r = run(['init', '--mode', 'full', '--product-type', 'commercial', '--goal', 'v0.1 personal ledger ledger core', '--description', 'Personal finance ledger for freelancers'], { cwd: dir });
    if (r.status !== 0) throw new Error(r.stderr + r.stdout);
    // Phase 0/1 artifacts
    writeFile(dir, 'docs/product/IDEA.md', '# IDEA\n- 用户：自由职业者\n- 问题：收支分散\n- 止损：2 周内未完成核心记账则暂停\n');
    writeFile(dir, 'docs/product/RESEARCH.md', '# RESEARCH\n- 竞品：表格软件\n- 可行性：SQLite 本地存储足够\n- G0: proceed\n');
    if (run(['phase', 'discovery', '--next', 'Define MVP scope'], { cwd: dir }).status !== 0) throw new Error('phase discovery failed');
    if (run(['gate', 'G0', 'passed', '--evidence', 'RESEARCH.md', '--note', 'proceed'], { cwd: dir }).status !== 0) throw new Error('G0 failed');
    if (run(['scope', 'version', 'set', 'v0.1', '--goal', 'MVP personal ledger', '--in-scope', 'add transaction,monthly summary', '--out-of-scope', 'bank sync,multi-user'], { cwd: dir }).status !== 0) throw new Error('scope version failed');
    // OpenSpec change = requirements spec
    r = run(['change', 'new', 'v01-ledger-core', '--description', 'Ledger core'], { cwd: dir });
    if (r.status !== 0) throw new Error(r.stderr + r.stdout);
    writeFile(dir, 'openspec/changes/v01-ledger-core/proposal.md', '# Proposal\n## Why\nTrack spending reliably.\n## What Changes\n- record transactions\n## Out of Scope\n- bank sync\n');
    writeFile(dir, 'openspec/changes/v01-ledger-core/specs/ledger/spec.md', '## ADDED Requirements\n\n### Requirement: Record transaction\nThe system SHALL record an income or expense transaction.\n\n#### Scenario: Add expense\n- **WHEN** the user submits a valid expense\n- **THEN** it is stored and the balance updates\n');
    writeFile(dir, 'openspec/changes/v01-ledger-core/design.md', '# Design\nSQLite append-only ledger; see ADR-0001.\n');
    writeFile(dir, 'openspec/changes/v01-ledger-core/tasks.md', '## Tasks\n- [x] 1.1 Ledger data model\n- [ ] 1.2 Implement balance calculation\n- [ ] 1.3 Monthly summary\n');
    // phase 3 business flow + phase 4 design via PDE
    if (run(['phase', 'business-flow', '--next', 'Define flows'], { cwd: dir }).status !== 0) throw new Error('phase flow failed');
    writeFile(dir, 'docs/design/USER-FLOWS.md', '# USER-FLOWS\n```mermaid\nflowchart LR\n  A[Add expense] --> B[Balance updates]\n```\n');
    if (run(['gate', 'G2', 'passed', '--evidence', 'docs/design/USER-FLOWS.md'], { cwd: dir }).status !== 0) throw new Error('G2 failed');
    const st0 = run(['status', '--json'], { cwd: dir }).json();
    if (!st0.design.available) throw new Error('PDE should be available for design phase');
    if (!fs.existsSync(path.join(dir, 'docs/design/DESIGN.md'))) throw new Error('init should have referenced PDE DESIGN.md template for design phase');
    // architecture + ADR
    if (run(['adr', 'new', 'Use SQLite with append-only ledger', '--status', 'accepted', '--context', 'Single-user personal app', '--options', 'A: SQLite; B: JSON file; C: Postgres', '--decision', 'SQLite append-only', '--consequences', 'No server; backup simple', '--revisit', 'multi-user sync'], { cwd: dir }).status !== 0) throw new Error('adr failed');
    writeFile(dir, 'docs/architecture/ARCHITECTURE.md', '# ARCHITECTURE\n- SQLite local DB\n- Module: src/ledger.js\n- API: none (CLI/module)\n');
    if (run(['phase', 'architecture', '--next', 'Split tasks'], { cwd: dir }).status !== 0) throw new Error('phase arch failed');
    if (run(['gate', 'G3', 'passed', '--evidence', 'ADR-0001 + ARCHITECTURE.md'], { cwd: dir }).status !== 0) throw new Error('G3 failed');
    // planning + tasks
    if (run(['change', 'validate', '--json'], { cwd: dir }).status !== 0) throw new Error('openspec validate failed');
    if (run(['gate', 'G4', 'passed', '--evidence', 'openspec validate + tasks.md'], { cwd: dir }).status !== 0) throw new Error('G4 failed');
    if (run(['change', 'use', 'v01-ledger-core'], { cwd: dir }).status !== 0) throw new Error('change use failed');
    // implementation: task tracking + code + real test
    if (run(['phase', 'implementation', '--next', 'Implement 1.2'], { cwd: dir }).status !== 0) throw new Error('phase impl failed');
    if (run(['task', '1.1', '--status', 'done', '--title', 'Ledger data model'], { cwd: dir }).status !== 0) throw new Error('task 1.1 failed');
    if (run(['task', '1.2', '--status', 'in_progress', '--title', 'Implement balance calculation'], { cwd: dir }).status !== 0) throw new Error('task 1.2 failed');
    writeFile(dir, 'src/ledger.js', "function balance(entries){return entries.reduce((a,e)=>a+e.amount,0);}\nmodule.exports={balance};\n");
    const tr = spawnSync('node', [path.join(dir, 'tests/calc.test.js')], { cwd: dir, encoding: 'utf8' });
    if (tr.status !== 0) throw new Error('implementation test failed');
    if (run(['task', '1.2', '--status', 'done'], { cwd: dir }).status !== 0) throw new Error('task 1.2 done failed');
    // quality: devengine review runs configured test command
    if (run(['phase', 'quality', '--next', 'Run quality review'], { cwd: dir }).status !== 0) throw new Error('phase quality failed');
    const rv = run(['review', '--run-tests', '--json'], { cwd: dir });
    const q = rv.json();
    if (!q || q.status !== 'pass') throw new Error(`review did not pass: ${JSON.stringify(q && { status: q.status, checks: q.checks })}`);
    if (!q.tests || !q.tests.ran || !q.tests.ok) throw new Error(`tests not run/passed in review: ${JSON.stringify(q && q.tests)}`);
    if (q.independence.independent_review_completed !== false) throw new Error('independence must be explicit false when same session');
    if (!q.code_snapshot || !q.code_snapshot.fingerprint) throw new Error('review missing code_snapshot');
    // G5 gate with validated report evidence (free-text evidence is rejected by contract)
    const freeTextG5 = run(['gate', 'G5', 'passed', '--evidence', 'review report + tests passed'], { cwd: dir });
    if (freeTextG5.status === 0) throw new Error('G5 accepted free-text non-JSON evidence');
    if (run(['gate', 'G5', 'passed', '--evidence', q.report_file, '--note', 'core capability verified'], { cwd: dir }).status !== 0) throw new Error('G5 failed with valid review report');
    // release gate intentionally skipped (non-production personal tool; must use explicit flag, not silent skip)
    if (run(['gate', 'G6', 'skipped', '--note', 'local personal tool; no production release'], { cwd: dir }).status === 0) throw new Error('G6 silent skip must be rejected');
    if (run(['gate', 'G6', 'intentionally_skipped', '--note', 'local personal tool; no production release'], { cwd: dir }).status !== 0) throw new Error('G6 intentionally_skipped failed');
    if (run(['gate', 'G7', 'blocked', '--note', 'awaiting real user feedback'], { cwd: dir }).status !== 0) throw new Error('G7 failed');
    const stateText = readYamlSafe(path.join(dir, '.devengine/state.yaml'));
    const resume = run(['resume', '--json'], { cwd: dir }).json();
    if (!resume || resume.phase.current !== 'quality' || !resume.confirmed_requirements.current_change) throw new Error(`resume wrong: ${JSON.stringify(resume && { phase: resume.phase, change: resume.confirmed_requirements.current_change })}`);
    if (resume.gates.G5.status !== 'passed' || resume.gates.G6.status !== 'intentionally_skipped' || resume.gates.G7.status !== 'blocked') throw new Error(`gates not persisted correctly: ${JSON.stringify(Object.fromEntries(Object.entries(resume.gates).map(([k,v])=>[k,v.status])))}`);
    if (!fs.existsSync(path.join(dir, 'docs/architecture/adr/0001-use-sqlite-with-append-only-ledger.md'))) throw new Error('ADR file missing');
    if (!fs.existsSync(path.join(dir, 'docs/design/DESIGN.md'))) throw new Error('DESIGN.md missing');
    return `OpenSpec change validated; tasks tracked; review status=pass with code snapshot; G0,G2,G3,G4,G5 passed, G6 intentionally_skipped, G7 blocked; ADR + DESIGN.md + resume present`;
  });

  // Scenario C
  await test('C. 已有项目修小 Bug → Quick，不强制生成大量文档', async () => {
    const dir = mkProject('scenario-c');
    writeFile(dir, 'package.json', JSON.stringify({ name: 'bugfix-app', scripts: { test: 'node test.js' } }));
    writeFile(dir, 'app.js', 'function add(a,b){return a-b;}\nmodule.exports={add};\n');
    writeFile(dir, 'test.js', "console.log('existing test placeholder');\n");
    const route = run(['route', '修复 app.js 里 add 函数的 bug，结果算错了', '--json']).json();
    if (route.mode !== 'quick') throw new Error(`expected quick, got ${route.mode}`);
    if (!route.gates.some((g) => g.startsWith('G5'))) throw new Error('quick should only require lightweight G5');
    const init = run(['init', '--mode', 'quick'], { cwd: dir });
    if (init.status !== 0) throw new Error(init.stderr + init.stdout);
    const before = fs.existsSync(path.join(dir, 'docs/product/PRD.md')) || fs.existsSync(path.join(dir, 'docs/architecture/ARCHITECTURE.md'));
    if (before) throw new Error('quick init must not pre-create heavy docs');
    // state no docs required
    const st = run(['status', '--json'], { cwd: dir }).json();
    if (st.lifecycle.mode !== 'quick') throw new Error('mode not quick');
    if (!st.classification.has_spec) { /* openspec exists as backend but no docs forced; that's fine */ }
    const resume = run(['resume', '--json'], { cwd: dir }).json();
    if (!resume || resume.phase.current !== 'idea') throw new Error(`unexpected phase ${resume && resume.phase.current}`);
    return `mode=quick, gates=${route.gates.join(',')}, no PRD/ARCHITECTURE created, state+resume available`;
  });

  // Scenario D
  await test('D. 现有软件 UI 重构 → 自动路由并调用 Personal Design Engine', async () => {
    const dir = mkProject('scenario-d');
    writeFile(dir, 'package.json', JSON.stringify({ name: 'ui-app', dependencies: { react: '^19.0.0', vite: '^6.0.0' } }));
    writeFile(dir, 'DESIGN.md', '---\nname: UiApp\ncolors:\n  canvas: "#ffffff"\n  text: "#111111"\n  accent: "#1f5ae0"\n---\n# UiApp\nProject design spec.\n');
    writeFile(dir, 'index.html', '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Demo</title></head><body><main><h1>Orders</h1><p>Hello</p><button type="button">New order</button></main></body></html>');
    const route = run(['route', '对现有软件进行 UI 重构，优化界面视觉和交互', '--json']).json();
    if (!route.is_ui || !route.delegate_design_to_pde) throw new Error(`UI routing failed: ${JSON.stringify({ is_ui: route.is_ui, delegate: route.delegate_design_to_pde, ui: route.ui_detection })}`);
    if (!/PDE/.test(route.pipeline.join(' '))) throw new Error(`pipeline missing PDE: ${route.pipeline.join(' → ')}`);
    // DevEngine init + review --ui delegates to PDE and embeds verdict
    const init = run(['init', '--mode', 'standard'], { cwd: dir });
    if (init.status !== 0) throw new Error(init.stderr + init.stdout);
    const rv = run(['review', '--ui', path.join(dir, 'index.html'), '--json'], { cwd: dir });
    const q = rv.json();
    if (!q || !q.pde || q.pde.available !== true) throw new Error(`PDE delegation failed: ${JSON.stringify(q && q.pde)}`);
    if (!['needs_visual_review', 'pass', 'needs_work', 'pass_with_notes'].includes(q.pde.verdict)) throw new Error(`unexpected PDE verdict: ${q.pde.verdict}`);
    if (!q.pde.screenshots || q.pde.screenshots.length < 3) throw new Error('PDE screenshots missing');
    if (q.pde.coverage === undefined) throw new Error('PDE coverage missing');
    // state updated last_review
    const st = run(['status', '--json'], { cwd: dir }).json();
    const stateTxt = readYamlSafe(path.join(dir, '.devengine/state.yaml'));
    if (!/last_review:/.test(stateTxt)) throw new Error('last_review not recorded');
    // PDE does not have copied knowledge in DevEngine
    if (fs.existsSync(path.join(REPO, 'engines/design/knowledge'))) throw new Error('design knowledge must not be copied into DevEngine');
    return `is_ui=true, delegate_design_to_pde=true, pde verdict=${q.pde.verdict} score=${q.pde.total_score} coverage=${q.pde.coverage}, screenshots=${q.pde.screenshots.length}`;
  });

  // Scenario E
  await test('E. 接管缺少文档的历史项目 → Rescue，不默认推倒重来', async () => {
    const dir = mkProject('scenario-e');
    writeFile(dir, 'package.json', JSON.stringify({ name: 'legacy-tool', dependencies: { express: '^4.18.0' } }));
    writeFile(dir, 'server.js', "const express=require('express');const app=express();app.get('/health',(q,r)=>r.send('ok'));module.exports=app;\n");
    writeFile(dir, 'lib/old.js', '// TODO: refactor\nfunction legacyCalc(x){return x*2}\nmodule.exports=legacyCalc;\n');
    const scan = run(['status', '--json'], { cwd: dir }).json();
    if (scan.classification.project_state !== 'brownfield-undocumented') throw new Error(`expected brownfield-undocumented, got ${scan.classification.project_state}`);
    const route = run(['route', '接手这个缺少文档、代码混乱的老项目，继续维护开发', '--json']).json();
    if (route.mode !== 'rescue') throw new Error(`expected rescue, got ${route.mode}`);
    if (!/禁止默认推倒重来|Never rewrite/.test(route.process_notes)) throw new Error('rescue anti-rewrite rule missing');
    const init = run(['init', '--mode', 'rescue', '--product-type', 'legacy'], { cwd: dir });
    if (init.status !== 0) throw new Error(init.stderr + init.stdout);
    const cfgTxt = readYamlSafe(path.join(dir, '.devengine/project.yaml'));
    if (!/default_mode: rescue/.test(cfgTxt)) throw new Error('rescue mode not persisted');
    // existing code untouched
    if (!fs.existsSync(path.join(dir, 'server.js')) || !fs.existsSync(path.join(dir, 'lib/old.js'))) throw new Error('existing code must not be removed');
    const st = run(['status', '--json'], { cwd: dir }).json();
    if (st.lifecycle.mode !== 'rescue') throw new Error('status mode wrong');
    return `classification=brownfield-undocumented, mode=rescue, existing code preserved, state initialized`;
  });

  // Scenario F
  await test('F. 开发中途切换模型 → 新 Agent 通过持久化状态准确恢复', async () => {
    const dir = mkProject('scenario-f');
    writeFile(dir, 'package.json', JSON.stringify({ name: 'handoff-app', scripts: { test: 'node t.js' } }));
    writeFile(dir, 't.js', "console.log('ok')\n");
    run(['init', '--mode', 'standard'], { cwd: dir });
    run(['scope', 'version', 'set', 'v0.2', '--goal', 'CSV export', '--in-scope', 'export tasks to csv', '--out-of-scope', 'pdf export'], { cwd: dir });
    run(['change', 'new', 'add-csv-export', '--description', 'CSV export'], { cwd: dir });
    writeFile(dir, 'openspec/changes/add-csv-export/tasks.md', '## Tasks\n- [x] 1.1 Add CSV serializer\n- [ ] 1.2 Wire export button\n- [ ] 1.3 Add tests\n');
    run(['phase', 'implementation', '--next', 'Wire export button (task 1.2)'], { cwd: dir });
    run(['task', '1.1', '--status', 'done', '--title', 'Add CSV serializer'], { cwd: dir });
    run(['task', '1.2', '--status', 'in_progress', '--title', 'Wire export button'], { cwd: dir });
    run(['adr', 'new', 'Use streaming CSV serializer', '--status', 'accepted', '--decision', 'Node stream'], { cwd: dir });
    run(['gate', 'G4', 'passed', '--evidence', 'tasks.md + spec'], { cwd: dir });
    run(['issue', 'known_issues', 'Export button lacks loading state', '--severity', 'medium'], { cwd: dir });
    // Snapshot files "model switch": wipe in-memory nothing; launch fresh process from a different cwd using JSON
    const r = run(['resume', '--json'], { cwd: path.join(dir) });
    const res = r.json();
    if (!res || res.mode.current !== 'standard' || res.phase.current !== 'implementation') throw new Error(`mode/phase lost: ${JSON.stringify(res && { mode: res.mode, phase: res.phase })}`);
    if (!res.in_progress || res.in_progress.id !== '1.2') throw new Error(`in_progress lost: ${JSON.stringify(res.in_progress)}`);
    if (!res.completed_tasks.some((t) => t.id === '1.1')) throw new Error('completed task 1.1 missing');
    if (!res.current_version.in_scope.includes('export tasks to csv')) throw new Error('version scope lost');
    if (!res.confirmed_requirements.current_change || res.confirmed_requirements.current_change !== 'add-csv-export') throw new Error('change lost');
    if (!res.confirmed_requirements.change_tasks || res.confirmed_requirements.change_tasks.checked !== 1 || res.confirmed_requirements.change_tasks.unchecked !== 2) throw new Error(`task checklist lost: ${JSON.stringify(res.confirmed_requirements.change_tasks)}`);
    if (res.next_action !== 'Wire export button (task 1.2)') throw new Error(`next_action wrong: ${res.next_action}`);
    if (res.known_issues.length !== 1) throw new Error('known issues lost');
    if (res.architecture.adr_count !== 1) throw new Error('ADR count lost');
    if (!res.gates.G4 || res.gates.G4.status !== 'passed') throw new Error('gate status lost');
    // Handoff files exist with markers
    if (!fs.existsSync(path.join(dir, '.devengine/handoff.yaml'))) throw new Error('handoff.yaml missing');
    const agents = fs.readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
    if (!agents.includes('DEVENGINE:HANDOFF:BEGIN') || !agents.includes('Wire export button')) throw new Error('AGENTS.md snapshot missing/incomplete');
    // Fresh resume from a subdirectory discovers project root
    fs.mkdirSync(path.join(dir, 'src/sub'), { recursive: true });
    const sub = run(['resume', '--json'], { cwd: path.join(dir, 'src/sub') }).json();
    if (sub.project.root !== path.join(dir) && fs.realpathSync(sub.project.root) !== fs.realpathSync(dir)) throw new Error(`subdir root wrong: ${sub.project.root}`);
    // stale warning check: empty next_action detected
    run(['phase', 'implementation'], { cwd: dir });
    const stateTxt = fs.readFileSync(path.join(dir, '.devengine/state.yaml'), 'utf8');
    if (!/next_action:/.test(stateTxt)) throw new Error('state missing next_action');
    return `restored mode=standard, phase=implementation, in_progress=1.2, completed=1.1, change=add-csv-export (1 checked/2 unchecked), G4=passed, ADRs=1, issues=1, next_action ok`;
  });

  // Scenario G
  await test('G. 开发中提出新拓展想法 → 识别范围变更并记录，未授权不进入当前版本', async () => {
    const dir = mkProject('scenario-g');
    writeFile(dir, 'package.json', JSON.stringify({ name: 'scope-app' }));
    run(['init', '--mode', 'standard'], { cwd: dir });
    run(['scope', 'version', 'set', 'v0.1', '--goal', 'Task export', '--in-scope', 'CSV export'], { cwd: dir });
    const route = run(['route', '我们顺便加一个 AI 自动生成周报的功能吧，顺便支持团队协作和权限', '--json']).json();
    // Should be standard/full route; but the scope mechanism must record it without auto-inclusion
    const cr = run(['scope', 'change', 'add', 'AI 周报生成', '--desc', '新增 LLM 生成周报功能，涉及 API、界面和权限', '--json'], { cwd: dir }).json();
    if (!cr || !cr.change_request || cr.change_request.id !== 'CR-001') throw new Error(`change request not created: ${JSON.stringify(cr)}`);
    if (cr.change_request.status !== 'proposed' || cr.change_request.approved !== false) throw new Error('new change request must default proposed/unapproved');
    if (cr.change_request.impact.overall === 'low' || cr.change_request.impact.dimensions.ui_ux.level !== 'likely' || cr.change_request.impact.dimensions.api_contract.level !== 'likely' || cr.change_request.impact.dimensions.security.level !== 'likely') throw new Error(`impact analysis weak: ${JSON.stringify(cr.change_request.impact)}`);
    const stateBefore = run(['resume', '--json'], { cwd: dir }).json();
    if (stateBefore.current_version.in_scope.includes('AI 周报生成')) throw new Error('unapproved CR leaked into current version scope!');
    if (!stateBefore.scope.open_change_requests.some((c) => c.id === 'CR-001')) throw new Error('open CR missing in resume');
    // Approve explicitly → only now enters scope
    const ap = run(['scope', 'change', 'approve', 'CR-001', '--bucket', 'must', '--json'], { cwd: dir }).json();
    if (!ap || ap.change_request.status !== 'approved') throw new Error('approve failed');
    const stateAfter = run(['resume', '--json'], { cwd: dir }).json();
    if (!stateAfter.current_version.in_scope.includes('AI 周报生成')) throw new Error('approved CR not added to scope');
    // defer/reject path
    run(['scope', 'change', 'add', '暗黑模式主题', '--desc', '新增主题切换 UI'], { cwd: dir });
    run(['scope', 'change', 'reject', 'CR-002'], { cwd: dir });
    const r2 = run(['resume', '--json'], { cwd: dir }).json();
    if (r2.scope.open_change_requests.some((c) => c.id === 'CR-002')) throw new Error('rejected CR still open');
    // backlog buckets
    const b = run(['scope', 'add', '导出 PDF', '--bucket', 'next', '--json'], { cwd: dir }).json();
    if (!b.item || b.item.bucket !== 'next') throw new Error('backlog add failed');
    return `CR-001 proposed→impact medium (UI/UX,API,security likely) not in scope until approve; rejected CR-002 closed; backlog bucket=next`;
  });

  // Scenario H
  await test('H. 测试失败或关键质量问题 → 不宣布完成（review blocked）', async () => {
    const dir = mkProject('scenario-h');
    writeFile(dir, 'package.json', JSON.stringify({ name: 'failing-app', scripts: { test: 'node tests/fail.test.js' } }));
    writeFile(dir, 'tests/fail.test.js', "console.error('assertion failed: expected 70 got 50'); process.exit(1);\n");
    writeFile(dir, 'src/secret.js', "const key = 'sk-abcdefghijklmnopqrstuvwxyz1234567890';\n");
    run(['init', '--mode', 'standard'], { cwd: dir });
    const rv = run(['review', '--run-tests', '--json'], { cwd: dir });
    const q = rv.json();
    if (!q || q.status !== 'fail') throw new Error(`expected fail, got ${q && q.status}`);
    if (rv.status === 0) throw new Error('review should exit non-zero when fail');
    if (!q.checks.some((c) => c.id === 'tests' && c.status === 'fail')) throw new Error(`test failure check not fail: ${JSON.stringify(q.checks.map((c) => [c.id, c.status]))}`);
    if (!q.checks.some((c) => c.id === 'builtin_secrets' && c.status === 'fail')) throw new Error(`secret check not fail: ${JSON.stringify(q.checks.map((c) => [c.id, c.status]))}`);
    if (!q.tests || q.tests.ok !== false) throw new Error('tests not marked failed');
    if (q.builtin.secret_hits.length < 1) throw new Error('builtin secret scan missed key');
    const state = readYamlSafe(path.join(dir, '.devengine/state.yaml'));
    if (!/ok: false/.test(state)) throw new Error('state.last_test should record ok:false');
    writeFile(dir, 'src/secret.js', "const key = process.env.API_KEY;\n");
    writeFile(dir, 'tests/fail.test.js', "const assert=require('assert'); assert.strictEqual(1,1); console.log('passed');\n");
    const rv2 = run(['review', '--run-tests', '--json'], { cwd: dir });
    const q2 = rv2.json();
    if (!q2 || q2.status !== 'pass') throw new Error(`after fix expected pass, got ${JSON.stringify(q2 && { status: q2.status, checks: q2.checks })}`);
    if (q2.tests.ok !== true) throw new Error('tests should pass after fix');
    const optNotInstalled = q2.checks.filter((c) => c.status === 'not_applicable' && /tool:/.test(c.id));
    if (!optNotInstalled.length) throw new Error('optional tools missing should be not_applicable (not pass/fail)');
    if (!q2.optional_tools_not_installed || !q2.optional_tools_not_installed.length) throw new Error('optional tools not reported');
    return `fail initially (test fail + secret sk- key) exit=1; optional tools not installed = not_applicable (non-blocking); after fix status=${q2.status}, tests passed=true, independence=${q2.independence.independent_review_completed}`;
  });

  // Scenario I
  await test('I. 全局系统不可用 → 按项目本地规范降级', async () => {
    const dir = mkProject('scenario-i');
    writeFile(dir, 'DESIGN.md', '# Local design spec\nUse blue accent, 8px spacing.\n');
    writeFile(dir, 'README.md', '# Local project\nRun with npm start.\n');
    // Point PDE_HOME to missing dir → DevEngine must degrade explicitly
    const r = run(['review', '--ui', path.join(dir, 'DESIGN.md'), '--json'], { cwd: dir, env: { PDE_HOME: path.join(TMP, 'no-such-pde') } });
    const q = r.json();
    if (!q || !q.pde || q.pde.available !== false) throw new Error(`expected degraded pde unavailable, got ${JSON.stringify(q && q.pde)}`);
    if (!q.pde.recommendation || !/DESIGN\.md|manual/i.test(q.pde.recommendation)) throw new Error('degradation must point to project DESIGN.md/conventions');
    if (q.pde.verdict) throw new Error('must not fabricate PDE verdict when unavailable');
    // status reports unavailable
    const st = run(['status', '--json'], { cwd: dir, env: { PDE_HOME: path.join(TMP, 'no-such-pde') } }).json();
    if (!st || st.design.available !== false) throw new Error('status should show PDE unavailable');
    const route = run(['route', '对界面进行 UI 重构', '--json'], { cwd: dir, env: { PDE_HOME: path.join(TMP, 'no-such-pde') } }).json();
    if (!route.is_ui || !route.delegate_design_to_pde) throw new Error('UI fallback detection failed when PDE unavailable');
    if (route.ui_detection.via !== 'fallback') throw new Error(`expected fallback detection, got ${route.ui_detection.via}`);
    // Simulate DevEngine CLI itself missing: docs must exist recommending local files; check skill content mentions degradation
    const skill = fs.readFileSync(path.join(REPO, 'skills/personal-development-engine/SKILL.md'), 'utf8');
    if (!/If DevEngine is unavailable, say so explicitly and use the project's local/.test(skill)) throw new Error('SKILL.md missing explicit unavailable fallback');
    return `PDE_HOME missing → pde.available=false, explicit recommendation to project DESIGN.md, no fabricated verdict; fallback UI routing via=${route.ui_detection.via}`;
  });

  // Scenario J
  await test('J. 纯算法/普通知识咨询 → 不加载研发流程', async () => {
    const cases = [
      '解释一下什么是 B+ 树以及和 B 树的区别',
      '什么是 CAP 定理？举个例子说明',
      'Python 里列表和元组的区别是什么',
    ];
    for (const c of cases) {
      const r = run(['route', c, '--json']);
      const j = r.json();
      if (!j || j.mode !== 'skip' || j.is_ui) throw new Error(`expected skip for "${c}", got ${JSON.stringify(j && { mode: j.mode, is_ui: j.is_ui })}`);
      if (j.pipeline.join(' ').includes('Phase')) throw new Error('skip must not include lifecycle phases');
    }
    // knowledge question with code word still skip when phrased as question
    const ex = run(['route', '给我一个快速排序的代码示例', '--json']).json();
    if (ex.mode !== 'skip' && ex.mode !== 'quick') throw new Error(`algorithm example should not require lifecycle: got ${ex.mode}`);
    // non-UI dev task must route to standard/full but delegate_design_to_pde=false
    const back = run(['route', '给后端新增一个订单导出 API 接口', '--json']).json();
    if (back.mode !== 'standard' || back.delegate_design_to_pde) throw new Error(`backend task wrong: ${JSON.stringify({ mode: back.mode, ui: back.delegate_design_to_pde })}`);
    return `3 knowledge questions → skip (no phases, no ui); backend API → standard & delegate_design_to_pde=false`;
  });

  // Integrity tests
  await test('K. 系统完整性：doctor / skill 校验 / 依赖锁 / PDE 未被复制或迁移', async () => {
    const d = run(['doctor', '--json']);
    const j = d.json();
    if (!j || j.ok !== true) throw new Error(`doctor failed: ${d.stdout.slice(0, 600)} ${d.stderr.slice(0, 300)}`);
    const v = run(['validate-skill', '--json']).json();
    if (!v || v.ok !== true) throw new Error('validate-skill failed');
    const lock = JSON.parse(fs.readFileSync(path.join(REPO, 'config/dependency-lock.json'), 'utf8'));
    const osEntry = lock.dependencies.find((x) => x.name === '@fission-ai/openspec');
    if (!osEntry || osEntry.version !== '2.4.1' || osEntry.commit.length !== 40) throw new Error('openspec lock incomplete');
    const installed = JSON.parse(fs.readFileSync(path.join(REPO, 'vendor/tools/node_modules/@fission-ai/openspec/package.json'), 'utf8')).version;
    if (installed !== osEntry.version) throw new Error(`openspec version mismatch ${installed} vs ${osEntry.version}`);
    if (fs.existsSync(path.join(REPO, 'vendor/tools/node_modules/@fission-ai/openspec') && path.join(REPO, 'engines/design/knowledge'))) throw new Error('PDE knowledge copied!');
    if (fs.existsSync(path.join(REPO, 'engines/design/preferences'))) throw new Error('PDE preferences copied!');
    const adapter = fs.readFileSync(path.join(REPO, 'engines/design/adapter.yaml'), 'utf8');
    if (!/target_repo: ~\/personal-design-engine/.test(adapter)) throw new Error('design adapter not referencing PDE');
    // PDE itself still healthy (support standalone home layout and monorepo sibling layout)
    const pdeCandidates = [path.join(REPO, '..', 'personal-design-engine'), path.join((process.env.HOME || process.env.USERPROFILE || os.homedir()), 'personal-design-engine')];
    const pdeDir = pdeCandidates.find((p) => fs.existsSync(path.join(p, 'scripts', 'lib', 'cli.js')));
    if (pdeDir) {
      const pr = spawnSync(process.execPath, [path.join(pdeDir, 'scripts', 'lib', 'cli.js'), 'doctor', '--json'], { encoding: 'utf8', timeout: 60000 });
      const pj = JSON.parse(pr.stdout || '{}');
      if (!pj.ok) throw new Error('PDE doctor failed after DevEngine install!');
    }
    return `doctor ok (${j.checks.length} checks), skill valid, openspec locked ${osEntry.version}, PDE referenced externally only`;
  });

  await test('L. 幂等同步 + 已有用户配置/PDE 区块保护 + 托管区块卸载恢复', async () => {
    const fakeHome = path.join(TMP, 'fake-home-l');
    const fakeState = path.join(TMP, 'fake-state-l');
    const copy = path.join(TMP, 'devengine-copy-l');
    fs.cpSync(REPO, copy, { recursive: true, filter: (src) => { const rel = path.relative(REPO, src).split(path.sep).join('/'); if (rel === '.git' || rel === 'vendor/tools/node_modules' || rel === 'config/local.yaml') return false; return true; } });
    try { fs.symlinkSync(path.join(REPO, 'vendor/tools/node_modules'), path.join(copy, 'vendor/tools/node_modules'), 'dir'); } catch { /* ignore */ }
    const cliCopy = path.join(copy, 'scripts/lib/cli.js');
    fs.mkdirSync(path.join(fakeHome, '.codex'), { recursive: true });
    fs.mkdirSync(path.join(fakeHome, '.claude'), { recursive: true });
    const userPrefix = '# My existing rules\n\nKeep this.\n\n';
    const pdeBlock = '<!-- PDE:BEGIN managed by personal-design-engine -->\n## PDE rules\nkeep me\n<!-- PDE:END -->\n';
    const original = `${userPrefix}${pdeBlock}`;
    fs.writeFileSync(path.join(fakeHome, '.codex/AGENTS.md'), original);
    const settings = JSON.stringify({ model: 'keep' });
    fs.writeFileSync(path.join(fakeHome, '.claude/settings.json'), settings);
    const env = { HOME: fakeHome, DEVENGINE_STATE_DIR: fakeState };
    const baselineVersion = fs.readFileSync(path.join(REPO, 'VERSION'), 'utf8').trim();
    const baseEnv = { ...process.env }; delete baseEnv.DEVENGINE_HOME; delete baseEnv.PDE_HOME; delete baseEnv.PDE_STATE_DIR; delete baseEnv.DEVENGINE_STATE_DIR;
    const call = (args) => spawnSync(process.execPath, [cliCopy, ...args], { cwd: TMP, env: { ...baseEnv, ...env }, encoding: 'utf8' });
    const s1 = call(['sync', '--json']); let j = JSON.parse(s1.stdout);
    if (!j.ok) throw new Error(s1.stderr);
    const codexPath = path.join(fakeHome, '.codex/AGENTS.md');
    const after1 = fs.readFileSync(codexPath, 'utf8');
    if (!after1.startsWith(userPrefix)) throw new Error('user prefix moved');
    if (!after1.includes(pdeBlock)) throw new Error('PDE block modified!');
    if ((after1.match(/DEVENGINE:BEGIN/g) || []).length !== 1) throw new Error('DEVENGINE block count wrong');
    if (fs.readFileSync(path.join(fakeHome, '.claude/settings.json'), 'utf8') !== settings) throw new Error('settings.json modified');
    // backups exist with path-qualified names
    const baks = fs.readdirSync(path.join(fakeState, 'backups/instructions'));
    if (!baks.some((b) => b.includes('.codex_AGENTS.md'))) throw new Error(`backups not path-qualified: ${baks.join(',')}`);
    const backupContent = fs.readFileSync(path.join(fakeState, 'backups/instructions', baks.find((b) => b.includes('.codex_AGENTS.md'))), 'utf8');
    if (backupContent !== original) throw new Error('backup content mismatch');
    // second sync idempotent
    const s2 = JSON.parse(call(['sync', '--json']).stdout);
    if (!s2.actions.filter((a) => !a.skipped).every((a) => a.skill.changed === false && (!a.instruction || a.instruction.changed === false))) throw new Error('sync not idempotent');
    if (fs.readFileSync(codexPath, 'utf8') !== after1) throw new Error('content changed on 2nd sync');
    // uninstall removes DEVENGINE only, preserves PDE block and user prefix
    const un = call(['uninstall', '--yes', '--json']);
    if (un.status !== 0) throw new Error(un.stderr);
    const afterUn = fs.readFileSync(codexPath, 'utf8');
    if (afterUn !== original) throw new Error(`uninstall did not restore exact original. got:\n${afterUn}`);
    if (fs.existsSync(path.join(fakeHome, '.agents/skills/personal-development-engine'))) throw new Error('devengine skill link not removed');
    if (!fs.existsSync(path.join(fakeHome, '.claude/CLAUDE.md')) && !fs.existsSync(path.join(fakeHome, '.claude/CLAUDE.md'))) { /* created CLAUDE.md should be removed if emptied */ } else { const c = fs.readFileSync(path.join(fakeHome, '.claude/CLAUDE.md'), 'utf8'); if (c.includes('DEVENGINE')) throw new Error('CLAUDE.md DEVENGINE block not removed'); }
    // copy mode fallback (Windows)
    const s3 = JSON.parse(call(['sync', '--all', '--method', 'copy', '--json']).stdout);
    const target = path.join(fakeHome, '.agents/skills/personal-development-engine');
    if (!fs.existsSync(path.join(target, 'SKILL.md')) || fs.lstatSync(target).isSymbolicLink()) throw new Error('copy fallback failed');
    return `sync×2 idempotent, path-qualified backups verified, PDE block + user prefix preserved, settings untouched, uninstall restored byte-identical original, copy fallback works`;
  });

  await test('M. 更新 / 回滚 / 备份冒烟（隔离副本）', async () => {
    const copy = path.join(TMP, 'devengine-update');
    fs.cpSync(REPO, copy, { recursive: true, filter: (src) => { const rel = path.relative(REPO, src).split(path.sep).join('/'); if (rel === '.git' || rel === 'vendor/tools/node_modules' || rel === 'config/local.yaml') return false; return true; } });
    try { fs.symlinkSync(path.join(REPO, 'vendor/tools/node_modules'), path.join(copy, 'vendor/tools/node_modules'), 'dir'); } catch { /* ignore */ }
    const cliCopy = path.join(copy, 'scripts/lib/cli.js');
    const state = path.join(TMP, 'update-state');
    const env = { DEVENGINE_STATE_DIR: state, HOME: path.join(TMP, 'update-home') };
    const baselineVersion = fs.readFileSync(path.join(REPO, 'VERSION'), 'utf8').trim();
    const baseEnv = { ...process.env }; delete baseEnv.DEVENGINE_HOME; delete baseEnv.PDE_HOME; delete baseEnv.PDE_STATE_DIR; delete baseEnv.DEVENGINE_STATE_DIR;
    const call = (args) => spawnSync(process.execPath, [cliCopy, ...args], { cwd: TMP, env: { ...baseEnv, ...env }, encoding: 'utf8' });
    const base = call(['doctor', '--json']); if (base.status !== 0) throw new Error(`baseline doctor failed ${base.stdout.slice(0, 300)}`);
    // candidate
    const cand = path.join(TMP, 'devengine-cand');
    fs.cpSync(copy, cand, { recursive: true });
    fs.writeFileSync(path.join(cand, 'VERSION'), '1.0.1-test\n');
    // refuse without --yes
    const no = call(['update', 'apply', '--target', cand]); if (no.status !== 2) throw new Error(`update without --yes should fail, got ${no.status}`);
    const ap = call(['update', 'apply', '--target', cand, '--yes', '--json']); if (ap.status !== 0) throw new Error(`update apply failed: ${ap.stdout} ${ap.stderr}`);
    const aj = JSON.parse(ap.stdout); if (aj.to !== '1.0.1-test' || aj.smoke_ok !== true) throw new Error('update result wrong');
    if (fs.readFileSync(path.join(copy, 'VERSION'), 'utf8').trim() !== '1.0.1-test') throw new Error('version not updated');
    const rb = call(['rollback', '--json']); if (rb.status !== 0) throw new Error(`rollback failed ${rb.stdout}`);
    const rj = JSON.parse(rb.stdout); if (rj.restored_version !== baselineVersion || rj.smoke_exit !== 0) throw new Error(`rollback wrong ${JSON.stringify(rj)} expected ${baselineVersion}`);
    if (fs.readFileSync(path.join(copy, 'VERSION'), 'utf8').trim() !== baselineVersion) throw new Error('version not restored');
    return `refused without --yes; applied ${baselineVersion}→1.0.1-test w/ backup+doctor; rolled back to ${baselineVersion} w/ smoke pass`;
  });

  await test('N. 知识沉淀边界（project/global、verified/unverified、证据门槛、PDE 偏好分离）', async () => {
    const copy = path.join(TMP, 'devengine-knowledge');
    fs.cpSync(REPO, copy, { recursive: true, filter: (src) => { const rel = path.relative(REPO, src).split(path.sep).join('/'); if (rel === '.git' || rel === 'vendor/tools/node_modules' || rel === 'config/local.yaml') return false; return true; } });
    try { fs.symlinkSync(path.join(REPO, 'vendor/tools/node_modules'), path.join(copy, 'vendor/tools/node_modules'), 'dir'); } catch { /* ignore */ }
    fs.writeFileSync(path.join(copy, 'engines/knowledge/store.yaml'), 'schema_version: 1\nupdated_at: null\nentries: []\n');
    fs.writeFileSync(path.join(copy, 'engines/knowledge/preferences.yaml'), 'schema_version: 1\nupdated_at: null\npreferences: []\n');
    const cliCopy = path.join(copy, 'scripts/lib/cli.js');
    const env = { DEVENGINE_STATE_DIR: path.join(TMP, 'kn-state'), HOME: path.join(TMP, 'kn-home'), PDE_HOME: path.join(TMP, 'no-pde') };
    const baselineVersion = fs.readFileSync(path.join(REPO, 'VERSION'), 'utf8').trim();
    const baseEnv = { ...process.env }; delete baseEnv.DEVENGINE_HOME; delete baseEnv.PDE_HOME; delete baseEnv.PDE_STATE_DIR; delete baseEnv.DEVENGINE_STATE_DIR;
    const call = (args) => spawnSync(process.execPath, [cliCopy, ...args], { cwd: TMP, env: { ...baseEnv, ...env }, encoding: 'utf8' });
    // global verified without evidence must fail
    const bad = call(['learn', 'add', 'No evidence claim', '--category', 'verified-technique', '--scope', 'global', '--status', 'verified']);
    if (bad.status === 0) throw new Error('global verified without evidence must be rejected');
    // default project/unverified
    const a = JSON.parse(call(['learn', 'add', 'SQLite WAL helps concurrent reads', '--category', 'verified-technique', '--summary', 'observed in project', '--json']).stdout).entry;
    if (a.scope !== 'project' || a.status !== 'unverified') throw new Error('defaults wrong');
    // promote unverified should fail
    const pr1 = call(['learn', 'promote', a.id]); if (pr1.status === 0) throw new Error('promote unverified must fail');
    // verify with evidence, promote
    call(['learn', 'verify', a.id, '--evidence', 'bench re-run 2026-12: SQLite WAL vs journal read latency']);
    const pr2 = JSON.parse(call(['learn', 'promote', a.id, '--json']).stdout).entry;
    if (pr2.scope !== 'global' || pr2.status !== 'verified') throw new Error('promote failed');
    const list = JSON.parse(call(['learn', 'list', '--scope', 'global', '--status', 'verified', '--json']).stdout);
    if (list.entries.length !== 1) throw new Error('global list wrong');
    // preference add
    const pref = JSON.parse(call(['learn', 'pref', 'add', '优先为关键路径写集成测试', '--category', 'testing', '--source', '用户确认', '--json']).stdout).preference;
    if (pref.id !== 'EP-001' || pref.status !== 'confirmed') throw new Error('pref add failed');
    // ensure PDE taste profile untouched
    const pdeTasteCandidates = [path.join(REPO, '..', 'personal-design-engine/preferences/taste-profile.yaml'), path.join((process.env.HOME || process.env.USERPROFILE || os.homedir()), 'personal-design-engine/preferences/taste-profile.yaml'), path.join((process.env.HOME || process.env.USERPROFILE || os.homedir()), '.pde/preferences/taste-profile.yaml')];
    const pdeTaste = pdeTasteCandidates.find((p) => fs.existsSync(p)) || pdeTasteCandidates[0];
    if (fs.existsSync(pdeTaste) && fs.readFileSync(pdeTaste, 'utf8').includes('优先为关键路径写集成测试')) throw new Error('engineering preference leaked into PDE taste!');
    return `global verified requires evidence; default project/unverified; verify→promote global; EP-001 recorded separately from PDE taste`;
  });

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const summary = { ran_at: new Date(startedAt).toISOString(), duration_ms: Date.now() - startedAt, total: results.length, passed, failed, results };
  const outPath = path.join(REPO, 'tests', 'evidence', 'test-results.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + '\n');
  process.stdout.write(`\n${passed}/${results.length} passed in ${(summary.duration_ms / 1000).toFixed(1)}s · results → ${outPath}\n`);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ }
  process.exitCode = failed ? 1 : 0;
})();
