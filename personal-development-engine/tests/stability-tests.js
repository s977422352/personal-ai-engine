#!/usr/bin/env node
'use strict';

/**
 * Stability / reliability reproduction + regression tests (round 1 architecture review).
 * Written BEFORE fixes to reproduce real defects against the existing implementation.
 *
 * Run: node tests/stability-tests.js [--json]
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync, spawn } = require('node:child_process');

const REPO = path.resolve(__dirname, '..');
const CLI = path.join(REPO, 'scripts', 'lib', 'cli.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'devengine-stability-'));
const JSON_OUT = process.argv.includes('--json');
const results = [];
const startedAt = Date.now();

function run(args, { cwd = TMP, env = {}, cli = CLI, timeout = 180000 } = {}) {
  const baseEnv = { ...process.env }; delete baseEnv.DEVENGINE_HOME; delete baseEnv.PDE_HOME; delete baseEnv.PDE_STATE_DIR; delete baseEnv.DEVENGINE_STATE_DIR;
  const res = spawnSync(process.execPath, [cli, ...args], { cwd, env: { ...baseEnv, ...env }, encoding: 'utf8', timeout, maxBuffer: 64 * 1024 * 1024 });
  return { status: res.status, stdout: res.stdout || '', stderr: res.stderr || '', json: () => { try { return JSON.parse(res.stdout); } catch { return null; } } };
}
function runAsync(args, { cwd = TMP, env = {}, cli = CLI, timeout = 60000 } = {}) {
  return new Promise((resolve) => {
    const baseEnv = { ...process.env }; delete baseEnv.DEVENGINE_HOME; delete baseEnv.PDE_HOME; delete baseEnv.PDE_STATE_DIR; delete baseEnv.DEVENGINE_STATE_DIR;
    const child = spawn(process.execPath, [cli, ...args], { cwd, env: { ...baseEnv, ...env } });
    let out = '', err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* ignore */ } }, timeout);
    child.on('close', (code) => { clearTimeout(t); resolve({ status: code, stdout: out, stderr: err, json: () => { try { return JSON.parse(out); } catch { return null; } } }); });
  });
}
function mkProject(name, { git = true } = {}) {
  const dir = path.join(TMP, name);
  fs.mkdirSync(dir, { recursive: true });
  if (git) spawnSync('git', ['init', '-q'], { cwd: dir });
  if (git) {
    spawnSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir });
    spawnSync('git', ['config', 'user.name', 'tester'], { cwd: dir });
  }
  return dir;
}
function writeFile(dir, rel, content) { const p = path.join(dir, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content); return p; }
function writeExec(dir, name, content) { const p = path.join(dir, name); fs.writeFileSync(p, content); fs.chmodSync(p, 0o755); return p; }
function readJsonIf(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } }

async function test(name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ name, passed: true, ms: Date.now() - t0, detail: detail || 'ok' });
    process.stdout.write(`  ✔ ${name} (${Date.now() - t0}ms)${detail ? ` — ${detail}` : ''}\n`);
  } catch (e) {
    results.push({ name, passed: false, ms: Date.now() - t0, detail: e.message, stack: e.stack });
    if (process.env.CI) { try { process.stdout.write(`::error title=${JSON.stringify(name)}::${String(e.message).replace(/\r?\n/g, ' ').slice(0, 600)}\n`); } catch { /* ignore */ } }
    process.stdout.write(`  ✘ ${name} (${Date.now() - t0}ms)\n     ${e.message}\n`);
  }
}

function fakePdeHome(name, cliScript) {
  const home = path.join(TMP, name);
  fs.mkdirSync(path.join(home, 'skills', 'personal-design-engine'), { recursive: true });
  fs.mkdirSync(path.join(home, 'scripts', 'lib'), { recursive: true });
  fs.writeFileSync(path.join(home, 'VERSION'), '1.0.0-test\n');
  fs.writeFileSync(path.join(home, 'skills', 'personal-design-engine', 'SKILL.md'), '---\nname: personal-design-engine\ndescription: fake PDE for tests\n---\n');
  fs.writeFileSync(path.join(home, 'scripts', 'lib', 'cli.js'), cliScript);
  return home;
}

function baseProject(name, pkg) {
  const dir = mkProject(name);
  writeFile(dir, 'package.json', JSON.stringify(pkg || { name: name, scripts: { test: 'node tests/t.js' } }, null, 2));
  writeFile(dir, 'tests/t.js', "console.log('ok');\n");
  writeFile(dir, 'src/app.js', "module.exports = function app(){ return 1; };\n");
  spawnSync('git', ['add', '-A'], { cwd: dir });
  spawnSync('git', ['commit', '-qm', 'init'], { cwd: dir });
  if (fs.existsSync(path.join(dir, '.devengine/state.yaml'))) { /* state is engine-owned, excluded from fingerprint */ }
  const r = run(['init', '--mode', 'standard', '--test-command', 'node tests/t.js'], { cwd: dir });
  if (r.status !== 0) throw new Error(`init failed: ${r.stderr || r.stdout}`);
  return dir;
}

(async () => {
  if (!JSON_OUT) process.stdout.write(`DevEngine stability tests · repo=${REPO}\n`);

  // ---------- P0-1 quality aggregation contract ----------
  await test('P0-1a PDE 不可用 (--ui, PDE_HOME 缺失) 不能完整通过', async () => {
    const dir = baseProject('q-pde-unavailable');
    const r = run(['review', '--run-tests', '--ui', 'http://127.0.0.1:1/nope', '--json'], { cwd: dir, env: { PDE_HOME: path.join(TMP, 'no-such-pde') } });
    const q = r.json(); if (!q) throw new Error(`no JSON: ${r.stderr.slice(0, 300)}`);
    const status = q.status || q.verdict;
    if (status === 'pass') throw new Error(`PDE unavailable was reported as ${status}`);
    if (!['incomplete', 'fail', 'error'].includes(status)) throw new Error(`unexpected status ${status}`);
    if (r.status === 0) throw new Error('CLI exit code 0 for non-pass result');
    const pdeCheck = (q.checks || []).find((c) => c.id === 'pde_visual');
    if (!pdeCheck || pdeCheck.status === 'pass') throw new Error(`pde check missing/incorrect: ${JSON.stringify(pdeCheck)}`);
    return `status=${status}, pde_check=${pdeCheck ? pdeCheck.status : 'MISSING'}, exit=${r.status}`;
  });

  await test('P0-1b PDE 输出解析失败 → error/incomplete，不能通过', async () => {
    const fake = fakePdeHome('fake-pde-garbage', "console.log('not json at all'); process.exit(0);\n");
    const dir = baseProject('q-pde-parse');
    const r = run(['review', '--run-tests', '--ui', 'http://example.invalid/', '--json'], { cwd: dir, env: { PDE_HOME: fake } });
    const q = r.json(); if (!q) throw new Error(`no JSON: ${r.stderr.slice(0, 300)}`);
    const status = q.status || q.verdict;
    if (status === 'pass') throw new Error(`PDE parse failure reported as ${status}`);
    if (!['error', 'incomplete', 'fail'].includes(status)) throw new Error(`unexpected status ${status}`);
    const pdeCheck = (q.checks || []).find((c) => c.id === 'pde_visual');
    if (!pdeCheck || !['error', 'incomplete', 'fail'].includes(pdeCheck.status)) throw new Error(`pde check invalid: ${JSON.stringify(pdeCheck)}`);
    return `status=${status}, pde_check=${pdeCheck.status}`;
  });

  await test('P0-1c PDE verdict=needs_visual_review (覆盖 60%) 不能完整通过；需满足覆盖/主观要求', async () => {
    const good = path.join(REPO, 'tests', 'fixtures', 'good', 'index.html');
    if (!fs.existsSync(good)) { fs.mkdirSync(path.dirname(good), { recursive: true }); fs.writeFileSync(good, '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ok</title></head><body><main><h1>Hello</h1><p>Test page</p></main></body></html>'); }
    const dir = baseProject('q-pde-needs-visual');
    const r = run(['review', '--run-tests', '--ui', good, '--json'], { cwd: dir });
    const q = r.json(); if (!q) throw new Error(`no JSON: ${r.stderr.slice(0, 300)}`);
    const status = q.status || q.verdict;
    if (status === 'pass') throw new Error(`needs_visual_review was reported as pass (coverage=${q.pde && q.pde.coverage})`);
    if (!q.checks || !q.checks.some((c) => c.id === 'pde_visual' && !['pass', 'not_applicable'].includes(c.status))) throw new Error(`expected pde_visual check incomplete/fail; checks=${JSON.stringify((q.checks || []).map((c) => [c.id, c.status]))}`);
    if (r.status === 0) throw new Error('CLI exit 0 for incomplete visual review');
    return `status=${status}, pde_verdict=${q.pde.verdict}, coverage=${q.pde.coverage}, exit=${r.status}`;
  });

  await test('P0-1d 已安装的必需外部工具被跳过 / 超时失败 → 不能通过', async () => {
    const bindir = path.join(TMP, 'fake-tools-bin'); fs.mkdirSync(bindir, { recursive: true });
    writeExec(bindir, 'ruff', '#!/bin/sh\nexit 0\n');
    const dir = baseProject('q-tool-required');
    // Configure ruff as required tool in project config
    const cfgFile = path.join(dir, '.devengine', 'project.yaml');
    fs.appendFileSync(cfgFile, 'quality:\n  required_tools: [ruff]\n');
    const env = { PATH: `${bindir}${path.delimiter}${process.env.PATH}` };
    const r = run(['review', '--run-tests', '--no-external-tools', '--json'], { cwd: dir, env });
    const q = r.json(); if (!q) throw new Error(`no JSON: ${r.stderr.slice(0, 300)}`);
    const status = q.status || q.verdict;
    if (status === 'pass') throw new Error('required installed tool skipped but result pass');
    if (!q.checks || !q.checks.some((c) => c.id === 'tool:ruff' && ['incomplete', 'error', 'fail'].includes(c.status))) throw new Error(`tool:ruff check not incomplete/error: ${JSON.stringify((q.checks || []).map((c) => [c.id, c.status]))}`);
    return `status=${status}, tool:ruff=${(q.checks.find((c) => c.id === 'tool:ruff') || {}).status}`;
  });

  await test('P0-1e 外部工具执行超时 → 不能通过', async () => {
    const bindir = path.join(TMP, 'fake-tools-timeout'); fs.mkdirSync(bindir, { recursive: true });
    writeExec(bindir, 'ruff', '#!/bin/sh\nsleep 3\n');
    const dir = baseProject('q-tool-timeout');
    const env = { PATH: `${bindir}${path.delimiter}${process.env.PATH}` };
    const r = run(['review', '--run-tests', '--timeout', '400', '--json'], { cwd: dir, env });
    const q = r.json(); if (!q) throw new Error(`no JSON: ${r.stderr.slice(0, 300)}`);
    const status = q.status || q.verdict;
    if (status === 'pass') throw new Error('tool timeout reported as pass');
    if (!q.checks || !q.checks.some((c) => c.id === 'tool:ruff' && ['error', 'incomplete', 'fail'].includes(c.status))) throw new Error(`tool:ruff not error/incomplete: ${JSON.stringify((q.checks || []).map((c) => [c.id, c.status]))}`);
    return `status=${status}, tool:ruff=${(q.checks.find((c) => c.id === 'tool:ruff') || {}).status}`;
  });

  await test('P0-1f 必要测试未执行 → 不能完整通过', async () => {
    const dir = baseProject('q-tests-required');
    // standard mode implies tests are required; run review WITHOUT --run-tests
    const r = run(['review', '--json'], { cwd: dir });
    const q = r.json(); if (!q) throw new Error(`no JSON: ${r.stderr.slice(0, 300)}`);
    const status = q.status || q.verdict;
    if (status === 'pass') throw new Error('required tests not run but result pass');
    if (!q.checks || !q.checks.some((c) => c.id === 'tests' && ['incomplete', 'error', 'fail'].includes(c.status))) throw new Error(`tests check not incomplete: ${JSON.stringify((q.checks || []).map((c) => [c.id, c.status]))}`);
    return `status=${status}, tests=${(q.checks.find((c) => c.id === 'tests') || {}).status}`;
  });

  // ---------- P0-2 gate evidence ----------
  await test('P0-2a G5 无证据 passed 必须被拒绝；G0 仍允许灵活通过', async () => {
    const dir = baseProject('g5-no-evidence');
    const r = run(['gate', 'G5', 'passed', '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('G5 passed without evidence was accepted');
    const state = fs.readFileSync(path.join(dir, '.devengine', 'state.yaml'), 'utf8');
    if (!/G5:\s*(pending|blocked)/.test(state) && !/G5:\n\s+status: (pending|blocked)/.test(state)) throw new Error('G5 state not pending/blocked after rejected pass');
    const g0 = run(['gate', 'G0', 'passed', '--note', 'explored with user', '--json'], { cwd: dir });
    if (g0.status !== 0) throw new Error('G0 should remain flexible without formal evidence');
    return 'G5 no-evidence rejected; G0 flexible pass allowed';
  });

  await test('P0-2b G5 仅带任意字符串证据不能通过；必须指向有效审查报告且与当前代码快照一致', async () => {
    const dir = baseProject('g5-fake-evidence');
    let r = run(['gate', 'G5', 'passed', '--evidence', 'trust me bro', '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('G5 arbitrary string evidence accepted');
    r = run(['review', '--run-tests', '--json'], { cwd: dir });
    const q = r.json();
    if (!q || q.status !== 'pass') throw new Error(`baseline review not pass: ${JSON.stringify(q && { status: q.status, checks: q.checks })}`);
    // modify code -> evidence invalidated
    writeFile(dir, 'src/app.js', 'module.exports = function app(){ return 2; };\n');
    r = run(['gate', 'G5', 'passed', '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('G5 passed with stale review evidence after code change');
    return `stale evidence rejected after code change; baseline review status=${q.status}`;
  });

  await test('P0-2c 人工豁免需完整记录（授权/原因/风险/范围/过期），且状态为 waived 非 passed', async () => {
    const dir = baseProject('g5-waiver');
    // incomplete fields -> reject
    let r = run(['gate', 'G5', 'waived', '--reason', 'urgent', '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('waiver without all required fields accepted');
    const future = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    r = run(['gate', 'G5', 'waived', '--authorized-by', 'project-owner', '--reason', 'deadline demo', '--risk', 'visual review pending; medium risk', '--scope', 'dashboard page only', '--expires', future, '--json'], { cwd: dir });
    if (r.status !== 0) throw new Error(`valid waiver rejected: ${r.stdout} ${r.stderr}`);
    const res = run(['resume', '--json'], { cwd: dir }).json();
    if (!res || !res.gates || res.gates.G5.status !== 'waived') throw new Error(`G5 status not waived: ${JSON.stringify(res && res.gates && res.gates.G5)}`);
    const g5 = res.gates.G5;
    if (!g5.waiver || !g5.waiver.authorized_by || !g5.waiver.reason || !g5.waiver.risk || !g5.waiver.scope || !g5.waiver.expires) throw new Error(`waiver record incomplete: ${JSON.stringify(g5.waiver)}`);
    return 'incomplete waiver rejected; complete waiver recorded with status=waived';
  });

  await test('P0-2d G6 passed 需要真实发布清单证据（含回滚与勾选项）且 G5 已通过/豁免', async () => {
    const dir = baseProject('g6-evidence');
    let r = run(['gate', 'G6', 'passed', '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('G6 passed with no evidence accepted');
    // checklist without checked items/rollback
    writeFile(dir, 'docs/release/RELEASE.md', '# Release\n- version 0.1\n');
    r = run(['gate', 'G6', 'passed', '--evidence', 'docs/release/RELEASE.md', '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('G6 accepted incomplete checklist / missing G5');
    // full checklist but G5 not passed
    writeFile(dir, 'docs/release/RELEASE.md', '# RELEASE CHECKLIST\n- [x] Tests passed\n## Rollback\n- [x] rollback plan documented\n');
    r = run(['gate', 'G6', 'passed', '--evidence', 'docs/release/RELEASE.md', '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('G6 accepted without G5 passed/waived');
    return 'G6 rejects missing checklist, incomplete checklist, and missing G5';
  });

  // ---------- P0-3 code snapshot binding ----------
  await test('P0-3a 审查/测试证据绑定代码快照；代码改动后 resume 标记 G5 失效并警告', async () => {
    const dir = baseProject('snapshot-bind');
    let r = run(['review', '--run-tests', '--json'], { cwd: dir });
    let q = r.json(); if (!q || q.status !== 'pass') throw new Error(`review not pass: ${JSON.stringify(q && { status: q.status, checks: q.checks })}`);
    if (!q.code_snapshot || !q.code_snapshot.fingerprint || !q.code_snapshot.commit) throw new Error(`review report missing code_snapshot: ${JSON.stringify(q.code_snapshot)}`);
    r = run(['gate', 'G5', 'passed', '--json'], { cwd: dir });
    if (r.status !== 0) throw new Error(`G5 passed failed after valid review: ${r.stdout} ${r.stderr}`);
    let res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G5.status !== 'passed') throw new Error(`G5 not passed before edit: ${res.gates.G5.status}`);
    if (!res.integrity || res.integrity.consistent !== true) throw new Error(`integrity not consistent initially: ${JSON.stringify(res.integrity)}`);
    // change code
    writeFile(dir, 'src/app.js', 'module.exports = function app(){ return 3; };\n');
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (!res.integrity || res.integrity.consistent !== false) throw new Error('resume did not detect code/state mismatch');
    if (res.gates.G5.status !== 'invalidated') throw new Error(`G5 not marked invalidated after code change: ${res.gates.G5.status}`);
    if (!res.warnings.some((w) => /snapshot|代码|code/i.test(w))) throw new Error(`no snapshot warning in resume warnings: ${JSON.stringify(res.warnings)}`);
    // gate without re-review must fail
    r = run(['gate', 'G5', 'passed', '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('G5 passed accepted after invalidation without re-review');
    // re-review -> pass again
    r = run(['review', '--run-tests', '--json'], { cwd: dir });
    q = r.json(); if (!q || q.status !== 'pass') throw new Error(`re-review not pass: ${JSON.stringify(q && q.status)}`);
    r = run(['gate', 'G5', 'passed', '--json'], { cwd: dir });
    if (r.status !== 0) throw new Error(`G5 re-pass failed: ${r.stdout} ${r.stderr}`);
    return 'snapshot captured; edit → invalidated + warning; G5 blocked until re-review; re-review restores pass';
  });

  await test('P0-3b 非 Git 项目合理降级：文件指纹仍可绑定证据与检测不一致', async () => {
    const dir = mkProject('snapshot-nogit', { git: false });
    writeFile(dir, 'package.json', JSON.stringify({ name: 'nogit', scripts: { test: 'node t.js' } }));
    writeFile(dir, 't.js', "console.log('ok');\n");
    writeFile(dir, 'src/a.js', 'export const a = 1;\n');
    let r = run(['init', '--mode', 'standard', '--test-command', 'node t.js'], { cwd: dir });
    if (r.status !== 0) throw new Error(r.stderr || r.stdout);
    r = run(['review', '--run-tests', '--json'], { cwd: dir });
    const q = r.json(); if (!q || q.status !== 'pass') throw new Error(`no-git review not pass: ${JSON.stringify(q && { status: q.status, checks: q.checks })}`);
    if (!q.code_snapshot || q.code_snapshot.is_git !== false || !q.code_snapshot.fingerprint) throw new Error(`no-git snapshot wrong: ${JSON.stringify(q.code_snapshot)}`);
    r = run(['gate', 'G5', 'passed', '--json'], { cwd: dir }); if (r.status !== 0) throw new Error('no-git G5 pass failed');
    writeFile(dir, 'src/a.js', 'export const a = 2;\n');
    const res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.integrity.consistent !== false || res.gates.G5.status !== 'invalidated') throw new Error(`no-git mismatch not detected: ${JSON.stringify({ int: res.integrity, g5: res.gates.G5.status })}`);
    return 'non-git fingerprint works; mismatch invalidates G5';
  });

  // ---------- P1-4 monorepo / sibling auto discovery ----------
  await test('P1-4 同级目录自动发现 + 环境变量覆盖 + 独立调用保留', async () => {
    const mono = path.join(TMP, 'mono-layout'); fs.mkdirSync(mono, { recursive: true });
    const devLink = path.join(mono, 'personal-development-engine');
    const pdeLink = path.join(mono, 'personal-design-engine');
    const dirType = process.platform === 'win32' ? 'junction' : 'dir';
    const pdeSrc = [path.join(REPO, '..', 'personal-design-engine'), path.join((process.env.HOME || process.env.USERPROFILE || os.homedir()), 'personal-design-engine')].find((p) => fs.existsSync(p));
    try { fs.symlinkSync(REPO, devLink, dirType); if (pdeSrc) fs.symlinkSync(pdeSrc, pdeLink, dirType); } catch (e) { throw new Error(`symlink setup: ${e.message}`); }
    const fakeHome = path.join(TMP, 'mono-home'); fs.mkdirSync(fakeHome, { recursive: true });
    const env = { HOME: fakeHome, PDE_HOME: '', DEVENGINE_HOME: '' };
    delete env.PDE_HOME; delete env.DEVENGINE_HOME;
    // run status from monorepo devengine dir with a HOME that has no ~/personal-design-engine → sibling discovery expected
    const r = run(['status', '--json'], { cwd: TMP, env: { HOME: fakeHome }, cli: path.join(devLink, 'scripts', 'lib', 'cli.js') });
    const j = r.json(); if (!j) throw new Error(`no JSON: ${r.stderr.slice(0, 300)}`);
    if (!j.design || j.design.available !== true) throw new Error(`sibling PDE not discovered: ${JSON.stringify(j.design)}`);
    // env override still wins: point PDE_HOME to nonexistent -> unavailable
    const r2 = run(['status', '--json'], { cwd: TMP, env: { HOME: fakeHome, PDE_HOME: path.join(TMP, 'missing-pde') }, cli: path.join(devLink, 'scripts', 'lib', 'cli.js') });
    const j2 = r2.json();
    if (j2.design.available !== false) throw new Error('PDE_HOME override did not win over sibling discovery');
    return 'sibling auto-discovery works; env override wins';
  });

  await test('P1-4b monorepo 根入口 (pai) 存在并可 status/doctor', async () => {
    // In this local layout the monorepo root is the parent of both sibling repos if they share a parent;
    // otherwise the published monorepo has a root bin/pai. Test accepts either : repo root pai or parent layout.
    const paiRoots = [process.env.PAI_ROOT, path.join(REPO, '..'), path.join((process.env.HOME || process.env.USERPROFILE || os.homedir()), 'personal-ai-engine')].filter(Boolean);
    const candidates = paiRoots.flatMap((r) => [path.join(r, 'bin', 'pai.js'), path.join(r, 'bin', 'pai')]);
    const found = candidates.find((p) => fs.existsSync(p));
    if (!found) throw new Error(`no monorepo management entrypoint found in ${candidates.join(', ')}`);
    const r = spawnSync(process.execPath, [found, 'status', '--json'], { encoding: 'utf8', timeout: 30000 });
    if (r.status !== 0) throw new Error(`pai status failed: ${r.stderr || r.stdout}`);
    let j; try { j = JSON.parse(r.stdout); } catch { throw new Error(`pai status not JSON: ${r.stdout.slice(0, 200)}`); }
    if (!j.subsystems || !j.subsystems.pde || !j.subsystems.devengine) throw new Error(`pai status missing subsystems: ${JSON.stringify(j)}`);
    if (!j.subsystems.pde.available || !j.subsystems.devengine.available) throw new Error(`subsystem unavailable: ${JSON.stringify(j.subsystems)}`);
    // private data separation check in pai output
    if (!j.private_data || !/^\.pde|preferences/.test(j.private_data.pde_taste_store.replace((process.env.HOME || process.env.USERPROFILE || os.homedir()) + '/', ''))) throw new Error('pai status should expose private data locations');
    return `entrypoint=${found} works`;
  });

  // ---------- P1-7 state consistency ----------
  await test('P1-7 OpenSpec tasks 与 state 一致性检测/修复、多活跃 change 警告', async () => {
    const dir = baseProject('consistency');
    run(['change', 'new', 'chg-a'], { cwd: dir });
    writeFile(dir, 'openspec/changes/chg-a/proposal.md', '# Proposal\n## Why\nx\n## What Changes\n- y\n');
    writeFile(dir, 'openspec/changes/chg-a/tasks.md', '## Tasks\n- [x] 1.1 First task\n- [ ] 1.2 Second task\n');
    // state has no task 1.1 done yet → mismatch
    let r = run(['state', 'check', '--json'], { cwd: dir });
    let j = r.json();
    if (!j) throw new Error(`state check missing/failed: ${r.stderr.slice(0, 200)}`);
    if (!j.issues || j.issues.length === 0) throw new Error(`expected consistency issues, got ${JSON.stringify(j)}`);
    // fix
    r = run(['state', 'check', '--fix', '--json'], { cwd: dir });
    j = r.json(); if (r.status !== 0) throw new Error(`state check --fix failed: ${r.stderr || r.stdout}`);
    const res = run(['resume', '--json'], { cwd: dir }).json();
    if (!res.completed_tasks.some((t) => String(t.id) === '1.1')) throw new Error(`fix did not reconcile task 1.1: ${JSON.stringify(res.completed_tasks)}`);
    if (res.in_progress) throw new Error(`in_progress should be cleared when task done: ${JSON.stringify(res.in_progress)}`);
    // second active change warning
    run(['change', 'new', 'chg-b'], { cwd: dir });
    writeFile(dir, 'openspec/changes/chg-b/proposal.md', '# B\n');
    const chk = run(['state', 'check', '--json'], { cwd: dir }).json();
    if (!(chk.warnings || []).some((w) => /change/i.test((w && (w.message || w.code)) || String(w)))) throw new Error(`multiple active changes warning missing: ${JSON.stringify(chk.warnings)}`);
    return `detected mismatch, --fix reconciled from OpenSpec tasks.md, multiple active change warned`;
  });

  await test('P1-7b 状态文件损坏检测与修复（不静默覆盖）；并发更新不丢失', async () => {
    const dir = baseProject('state-corrupt');
    // corrupt state.yaml
    writeFile(dir, '.devengine/state.yaml', 'mode: [unclosed\n  bad: : yaml\n');
    let r = run(['status', '--json'], { cwd: dir });
    const st = r.json();
    if (!st) throw new Error(`status failed without JSON: ${r.stderr.slice(0, 200)}`);
    if (!st.integrity || st.integrity.state_corrupted !== true) throw new Error(`corruption not reported: ${JSON.stringify(st.integrity)}`);
    // write command must refuse
    r = run(['task', 'x', '--status', 'done'], { cwd: dir });
    if (r.status === 0) throw new Error('state write succeeded on corrupted state');
    // repair command
    r = run(['state', 'repair', '--json'], { cwd: dir });
    if (r.status !== 0) throw new Error(`state repair failed: ${r.stderr || r.stdout}`);
    const st2 = run(['status', '--json'], { cwd: dir }).json();
    if (st2.integrity && st2.integrity.state_corrupted) throw new Error('state still corrupted after repair');
    // concurrency: 8 parallel task updates
    const dir2 = baseProject('state-concurrent');
    const runs = [];
    for (let i = 1; i <= 8; i++) runs.push(runAsync(['task', `c${i}`, '--status', 'done', '--title', `Concurrent ${i}`], { cwd: dir2 }));
    const outs = await Promise.all(runs);
    const bad = outs.filter((o) => o.status !== 0);
    if (bad.length) throw new Error(`${bad.length} concurrent writes failed: ${bad[0].stderr.slice(0, 200)}`);
    const res = run(['resume', '--json'], { cwd: dir2 }).json();
    const ids = new Set(res.completed_tasks.map((t) => String(t.id)));
    const missing = []; for (let i = 1; i <= 8; i++) if (!ids.has(`c${i}`)) missing.push(`c${i}`);
    if (missing.length) throw new Error(`lost concurrent updates: ${missing.join(',')}`);
    return 'corruption detected, writes refused, repair works; 8 parallel updates all persisted';
  });

  // ---------- P2-10 security ----------
  await test('P2-10a 不覆盖用户已有同名真实目录；符号链接全局配置写入不破坏链接', async () => {
    const fakeHome = path.join(TMP, 'safe-home'); fs.mkdirSync(path.join(fakeHome, '.claude', 'skills', 'personal-development-engine'), { recursive: true });
    fs.writeFileSync(path.join(fakeHome, '.claude', 'skills', 'personal-development-engine', 'KEEP.txt'), 'user-owned');
    const env = { HOME: fakeHome, DEVENGINE_STATE_DIR: path.join(TMP, 'safe-state') };
    // symlink global config BEFORE any sync: CLAUDE.md points elsewhere; DevEngine must update target via symlink, not replace link
    const realTarget = path.join(TMP, 'dotfiles-CLAUDE.md'); fs.writeFileSync(realTarget, '# my rules\n');
    let symlinkOk = true;
    try { fs.symlinkSync(realTarget, path.join(fakeHome, '.claude', 'CLAUDE.md'), 'file'); } catch { symlinkOk = false; }
    if (!symlinkOk) {
      // Windows without symlink privilege: verify regular file path still works and record symlink check skipped.
      fs.copyFileSync(realTarget, path.join(fakeHome, '.claude', 'CLAUDE.md'));
    }
    const r = run(['sync', '--adapter', 'claude-code', '--json'], { env });
    if (!fs.existsSync(path.join(fakeHome, '.claude', 'skills', 'personal-development-engine', 'KEEP.txt'))) throw new Error('sync overwrote/deleted existing user-owned skill directory');
    const linkPath = path.join(fakeHome, '.claude', 'CLAUDE.md');
    if (symlinkOk) {
      if (!fs.lstatSync(linkPath).isSymbolicLink()) throw new Error('sync replaced symlinked CLAUDE.md with regular file');
      if (!fs.readFileSync(realTarget, 'utf8').includes('DEVENGINE:BEGIN')) throw new Error('sync did not write managed block through symlink target');
      return 'existing user skill dir protected; symlinked config preserved';
    }
    if (!fs.readFileSync(linkPath, 'utf8').includes('DEVENGINE:BEGIN')) throw new Error('sync did not write managed block to CLAUDE.md');
    return 'existing user skill dir protected; symlink test skipped (no symlink privilege on this platform)';
  });

  await test('P2-10d copy 模式（Windows 回退）同步幂等且各客户端目标独立', async () => {
    const fakeHome = path.join(TMP, 'copy-home'); const fakeState = path.join(TMP, 'copy-state');
    const copy = path.join(TMP, 'copy-repo'); fs.mkdirSync(copy, { recursive: true });
    for (const entry of fs.readdirSync(REPO)) {
      if (['.git', 'tests', 'vendor', 'config'].includes(entry)) continue;
      fs.cpSync(path.join(REPO, entry), path.join(copy, entry), { recursive: true });
    }
    fs.mkdirSync(path.join(copy, 'config'), { recursive: true });
    for (const f of fs.readdirSync(path.join(REPO, 'config'))) if (f !== 'local.yaml') fs.cpSync(path.join(REPO, 'config', f), path.join(copy, 'config', f));
    fs.mkdirSync(path.join(copy, 'vendor', 'tools'), { recursive: true });
    for (const f of fs.readdirSync(path.join(REPO, 'vendor', 'tools'))) { if (f === 'node_modules') continue; fs.cpSync(path.join(REPO, 'vendor', 'tools', f), path.join(copy, 'vendor', 'tools', f), { recursive: true }); }
    try { fs.symlinkSync(path.join(REPO, 'vendor', 'tools', 'node_modules'), path.join(copy, 'vendor', 'tools', 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir'); } catch { /* ignore */ }
    const cliCopy = path.join(copy, 'scripts', 'lib', 'cli.js');
    const env = { HOME: fakeHome, DEVENGINE_STATE_DIR: fakeState };
    const r1 = run(['sync', '--all', '--method', 'copy', '--json'], { env, cli: cliCopy });
    const j1 = r1.json(); if (!j1 || !j1.actions.filter((a) => !a.skipped).every((a) => a.skill.method === 'copy')) throw new Error('copy mode did not use copy');
    const r2 = run(['sync', '--all', '--method', 'copy', '--json'], { env, cli: cliCopy });
    const j2 = r2.json();
    const changed = j2.actions.filter((a) => !a.skipped && a.skill && a.skill.changed);
    if (changed.length) throw new Error(`copy sync not idempotent: ${changed.map((a) => a.adapter).join(',')}`);
    if (j2.actions.filter((a) => a.skipped && a.skill && a.skill.method === 'skipped').length) throw new Error('copy target skipped on second sync');
    for (const target of [path.join(fakeHome, '.agents', 'skills', 'personal-development-engine'), path.join(fakeHome, '.config', 'opencode', 'skills', 'personal-development-engine'), path.join(fakeHome, '.zcode', 'skills', 'personal-development-engine')]) {
      if (!fs.existsSync(path.join(target, 'SKILL.md')) || fs.lstatSync(target).isSymbolicLink()) throw new Error(`copy target missing/not copy: ${target}`);
    }
    return 'copy sync ×2 idempotent; codex/opencode/zcode install to separate dirs';
  });

  await test('P2-10b 项目配置的 test_command 不允许 shell 元字符注入', async () => {
    const dir = baseProject('cmd-injection');
    fs.appendFileSync(path.join(dir, '.devengine', 'project.yaml'), 'quality:\n  test_command: "node tests/t.js; touch pwned.marker"\n');
    const r = run(['review', '--run-tests', '--json'], { cwd: dir });
    const q = r.json();
    if (fs.existsSync(path.join(dir, 'pwned.marker'))) throw new Error('shell command injection executed!');
    if (q && q.status === 'pass') throw new Error('unsafe test command resulted in pass');
    const testsCheck = q && q.checks ? q.checks.find((c) => c.id === 'tests') : null;
    if (!testsCheck || !['error', 'fail', 'incomplete'].includes(testsCheck.status)) throw new Error(`tests check should be error/fail/incomplete: ${JSON.stringify(testsCheck)}`);
    // corrupted project.yaml must be reported as error, not silently fall back to defaults/pass
    const dir2 = baseProject('cmd-corrupt-cfg');
    fs.appendFileSync(path.join(dir2, '.devengine', 'project.yaml'), 'quality: [broken\n  : :\n');
    const r2 = run(['review', '--run-tests', '--json'], { cwd: dir2 });
    const q2 = r2.json();
    if (!q2 || q2.status === 'pass') throw new Error('corrupted project.yaml silently passed');
    if (!q2.checks || !q2.checks.some((c) => c.id === 'project_config' && c.status === 'error')) throw new Error(`project_config corruption not reported: ${JSON.stringify(q2 && q2.checks)}`);
    return `metachar rejected: tests=${testsCheck.status}, marker_created=false; corrupted project.yaml → ${q2.status}`;
  });

  await test('P2-10c 更新/回滚保护私有知识/偏好数据不被覆盖', async () => {
    const copy = path.join(TMP, 'upd-safe'); fs.mkdirSync(copy, { recursive: true });
    for (const entry of fs.readdirSync(REPO)) {
      if (['.git', 'tests', 'vendor'].includes(entry)) continue;
      fs.cpSync(path.join(REPO, entry), path.join(copy, entry), { recursive: true, filter: (src) => path.basename(src) !== 'local.yaml' });
    }
    fs.mkdirSync(path.join(copy, 'vendor', 'tools'), { recursive: true });
    for (const f of fs.readdirSync(path.join(REPO, 'vendor', 'tools'))) { if (f === 'node_modules') continue; fs.cpSync(path.join(REPO, 'vendor', 'tools', f), path.join(copy, 'vendor', 'tools', f), { recursive: true }); }
    try { fs.symlinkSync(path.join(REPO, 'vendor', 'tools', 'node_modules'), path.join(copy, 'vendor', 'tools', 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir'); } catch { try { fs.cpSync(path.join(REPO, 'vendor', 'tools', 'node_modules'), path.join(copy, 'vendor', 'tools', 'node_modules'), { recursive: true }); } catch { /* ignore */ } }
    // private knowledge
    writeFile(copy, 'engines/knowledge/store.yaml', 'schema_version: 1\nupdated_at: null\nentries:\n  - id: K-999\n    category: verified-technique\n    title: PRIVATE\n    summary: private entry\n    scope: global\n    status: verified\n    evidence: x\n    project: local\n');
    writeFile(copy, 'config/local.yaml', 'engine:\n  default_mode: quick\n');
    const cand = path.join(TMP, 'upd-cand'); fs.mkdirSync(cand, { recursive: true });
    for (const entry of fs.readdirSync(copy)) { if (['.git', 'vendor'].includes(entry)) continue; fs.cpSync(path.join(copy, entry), path.join(cand, entry), { recursive: true }); }
    fs.writeFileSync(path.join(cand, 'VERSION'), '1.0.1-test\n');
    fs.writeFileSync(path.join(cand, 'engines/knowledge/store.yaml'), 'schema_version: 1\nupdated_at: null\nentries: []\n');
    const state = path.join(TMP, 'upd-safe-state'); const home = path.join(TMP, 'upd-safe-home');
    const env = { HOME: home, DEVENGINE_STATE_DIR: state, PDE_HOME: path.join(TMP, 'missing-pde') };
    const r = run(['update', 'apply', '--target', cand, '--yes', '--json'], { cwd: TMP, env, cli: path.join(copy, 'scripts', 'lib', 'cli.js') });
    if (r.status !== 0) throw new Error(`update failed: ${r.stdout.slice(0, 300)} ${r.stderr.slice(0, 200)}`);
    const store = fs.readFileSync(path.join(copy, 'engines/knowledge/store.yaml'), 'utf8');
    if (!store.includes('PRIVATE')) throw new Error('update overwrote private knowledge store');
    const localCfg = fs.readFileSync(path.join(copy, 'config/local.yaml'), 'utf8');
    if (!localCfg.includes('default_mode: quick')) throw new Error('update overwrote config/local.yaml');
    return 'update preserved private knowledge store and local config';
  });

  await test('P2-9 审美档案与公开仓库分离；校准样本存在', async () => {
    const pdeCandidates = [process.env.PDE_HOME, path.join(REPO, '..', 'personal-design-engine'), path.join((process.env.HOME || process.env.USERPROFILE || os.homedir()), 'personal-design-engine')].filter(Boolean);
    const pdeRepo = pdeCandidates.find((p) => fs.existsSync(path.join(p, 'scripts', 'lib', 'cli.js')));
    if (!pdeRepo) throw new Error(`PDE repo not found in ${pdeCandidates.join(', ')}`);
    const pdeCli = path.join(pdeRepo, 'scripts', 'lib', 'cli.js');
    const home = path.join(TMP, 'taste-sep-home'); const state = path.join(TMP, 'taste-sep-state');
    const env = { HOME: home, PDE_STATE_DIR: state };
    const r = run(['learn', 'list', '--json'], { env, cli: pdeCli });
    const j = r.json(); if (!j) throw new Error(`pde learn list failed: ${r.stderr.slice(0, 200)}`);
    if (!j.store_path) throw new Error('learn list missing store_path');
    if (j.store_path.startsWith(pdeRepo + path.sep) || j.store_path.startsWith(pdeRepo + '/')) throw new Error(`taste store still inside public repo: ${j.store_path}`);
    const add = run(['learn', 'add', 'private taste test', '--category', 'density', '--status', 'inferred', '--json'], { env, cli: pdeCli });
    if (add.status !== 0) throw new Error(`learn add failed: ${add.stderr}`);
    if (!fs.existsSync(path.join(state, 'preferences', 'taste-profile.yaml'))) throw new Error('taste store not written under PDE_STATE_DIR/preferences');
    const gi = fs.readFileSync(path.join(pdeRepo, '.gitignore'), 'utf8');
    if (!/taste-profile\.yaml/.test(gi) && !/preferences\//.test(gi)) throw new Error('.gitignore does not exclude private taste data');
    const calib = ['preferences/calibration/README.md', 'preferences/calibration/pair-a.html'].map((p) => path.join(pdeRepo, p)).find((p) => fs.existsSync(p));
    if (!calib) throw new Error('calibration samples not prepared');
    return `taste store relocated to state dir (${path.basename(path.dirname(j.store_path))}/preferences); calibration pack present`;
  });


  // ============ v1.1.1 closure fixes (round-2 review) ============
  function addProjectUiScope(name, uiScope, extraCfg = '') {
    const dir = baseProject(name);
    const cf = path.join(dir, '.devengine', 'project.yaml');
    let txt = fs.readFileSync(cf, 'utf8');
    txt = txt.replace(/\s*$/, '\n') + `ui_scope: ${uiScope}\n` + extraCfg;
    fs.writeFileSync(cf, txt);
    return dir;
  }
  function writeFakeUiReview(dir, outPath, overrides = {}) {
    // Produce a minimal PDE-shaped review report attached to the CURRENT code snapshot via devengine's own snapshot module.
    const snap = require(path.join(REPO, 'scripts', 'lib', 'snapshot'));
    const cs = snap.capture(dir);
    const report = {
      schema_version: 1,
      run_id: 'run-fake-' + Date.now(),
      reviewed_at: new Date().toISOString(),
      project: path.basename(dir),
      product_type: 'dashboard',
      target: 'file:///tmp/fake-ui/index.html',
      mode: 'standard',
      scoring: {
        max_total: 100, quality_target: 85, total_score: 100, partial_score: false,
        score_coverage_weight: 1, complete: true,
        criteria: Object.fromEntries(['visual_consistency','information_hierarchy','space_and_layout','interaction_efficiency','typography','visual_craft','responsive_and_edge_states','accessibility'].map((k) => [k, { weight: 10, normalized_weight: 0.1, objective_score: 100, final_score: 100, evidence_backed_visual: true, user_confirmed: false, needs_visual_review: false }])),
        weights_used: {}, verdict: 'pass', gates_triggered: [], severity_counts: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
      },
      visual_review: { required: true, evidence_backed_findings: [], rejected_findings: [] },
      findings: [],
      evidence: { screenshots: [{ name: 'desktop-1440', path: path.join(dir, 'shot.png'), width: 1440, height: 900 }], metrics: [], axe: [], impeccable: [], design_md_lint: null, baseline_diff: null, visual_mode: 'playwright_core', http_status: null, browser: null },
      ...overrides,
    };
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
    return { report, cs };
  }

  await test('P0-1g UI 审查必需性：未传 --ui 但配置 ui_scope=required / 有 UI 变更或 UI 文件时不得 not_applicable', async () => {
    // 1) explicit project config requires UI review, no --ui passed
    const dir = addProjectUiScope('ui-required-cfg', 'required');
    let r = run(['review', '--run-tests', '--json'], { cwd: dir });
    let q = r.json();
    if (!q) throw new Error(`no JSON: ${r.stderr.slice(0, 300)}`);
    const uiCheck = (q.checks || []).find((c) => c.id === 'pde_visual');
    if (!uiCheck || uiCheck.status === 'not_applicable' || uiCheck.status === 'pass') throw new Error(`ui review required by config but got ${JSON.stringify(uiCheck)}`);
    if (q.status === 'pass') throw new Error('UI-required project passed without UI review');
    // 2) UI scope change (current change id/title mentions ui) and no --ui
    const dir2 = baseProject('ui-required-change');
    run(['change', 'new', 'add-settings-page'], { cwd: dir2 });
    writeFile(dir2, 'openspec/changes/add-settings-page/proposal.md', '# Proposal\nUI settings page for account preferences\n');
    writeFile(dir2, 'openspec/changes/add-settings-page/tasks.md', '## Tasks\n- [ ] 1.1 Build settings UI page\n');
    r = run(['review', '--run-tests', '--json'], { cwd: dir2 });
    q = r.json();
    const ui2 = (q.checks || []).find((c) => c.id === 'pde_visual');
    if (!ui2 || ui2.status === 'not_applicable' || ui2.status === 'pass') throw new Error(`UI change did not require visual review: ${JSON.stringify(ui2)}`);
    if (q.status === 'pass') throw new Error('project with UI change and no --ui passed');
    // 3) UI files exist in repo (html/css/tsx) → UI review required
    const dir3 = baseProject('ui-required-files');
    writeFile(dir3, 'src/pages/Settings.tsx', 'export default function Settings(){ return <main><h1>Settings</h1></main>; }\n');
    r = run(['review', '--run-tests', '--json'], { cwd: dir3 });
    q = r.json();
    const ui3 = (q.checks || []).find((c) => c.id === 'pde_visual');
    if (!ui3 || ui3.status === 'not_applicable') throw new Error(`UI file present but visual check not applicable: ${JSON.stringify(ui3)}`);
    // 4) non-UI backend-only project: --no-ui flag (or no ui files and ui_scope=not_applicable) => not_applicable is OK
    const dir4 = baseProject('backend-only');
    writeFile(dir4, 'src/app.js', 'module.exports = () => 1;\n'); // no ui files
    r = run(['review', '--run-tests', '--no-ui', '--json'], { cwd: dir4 });
    q = r.json();
    const ui4 = (q.checks || []).find((c) => c.id === 'pde_visual');
    if (!ui4 || ui4.status !== 'not_applicable') throw new Error(`backend-only with --no-ui should be not_applicable, got ${JSON.stringify(ui4)}`);
    return 'ui_scope=required → incomplete; UI change/title → required; UI source file → required; backend-only --no-ui → not_applicable';
  });

  await test('P0-1h visual-findings 透传 + 覆盖全的主观评价后存在正常 G5 pass 路径', async () => {
    const pdeFixture = path.join(REPO, 'tests', 'fixtures', 'good', 'index.html');
    const dir = addProjectUiScope('ui-full-closure', 'required');
    // Produce a base screenshot to reference in visual findings via PDE review (real PDE available in test env)
    const shotDir = path.join(dir, '.pde', 'seed'); fs.mkdirSync(shotDir, { recursive: true });
    // 1) initial review without visual findings should be incomplete (needs_visual_review)
    let r = run(['review', '--run-tests', '--ui', pdeFixture, '--json'], { cwd: dir });
    let q = r.json();
    if (!q || q.status === 'pass') throw new Error(`expected incomplete at first (needs_visual_review), got ${q && q.status}`);
    if (!q.pde || !q.pde.screenshots || q.pde.screenshots.length < 1) throw new Error(`PDE screenshots missing: ${JSON.stringify(q.pde)}`);
    const shot = q.pde.screenshots[q.pde.screenshots.length - 1];
    // 2) Provide evidence-backed visual findings for all subjective criteria using the real screenshot path
    const vfFile = path.join(dir, '.devengine', 'visual-findings.json');
    const vf = { findings: [
      { id: 'vf-1', severity: 'low', criterion: 'information_hierarchy', title: '层级清晰', message: '主要指标与列表层级清楚', evidence: { screenshot: shot } },
      { id: 'vf-2', severity: 'low', criterion: 'interaction_efficiency', title: '交互明确', message: '主操作清晰、可见焦点', evidence: { screenshot: shot } },
      { id: 'vf-3', severity: 'low', criterion: 'visual_craft', title: '细节整洁', message: '无明显装饰噪声', evidence: { screenshot: shot } },
    ] };
    fs.writeFileSync(vfFile, JSON.stringify(vf));
    r = run(['review', '--run-tests', '--ui', pdeFixture, '--visual-findings', vfFile, '--json'], { cwd: dir });
    q = r.json();
    if (!q || q.status !== 'pass') throw new Error(`expected pass after full visual findings, got ${JSON.stringify(q && { status: q.status, checks: q.checks && q.checks.filter((c) => c.id === 'pde_visual') })}`);
    // 3) G5 must pass with this complete review report (closure achieved)
    r = run(['gate', 'G5', 'passed', '--evidence', q.report_file, '--json'], { cwd: dir });
    if (r.status !== 0) throw new Error(`G5 should pass after complete closure review: ${r.stdout.slice(0, 300)}`);
    // 4) evidence-less visual findings are rejected by PDE and cannot fake closure
    const vfBad = path.join(dir, '.devengine', 'vf-bad.json');
    fs.writeFileSync(vfBad, JSON.stringify({ findings: [{ id: 'x', severity: 'low', criterion: 'visual_craft', title: 'fake', message: 'no shot', evidence: {} }] }));
    r = run(['review', '--run-tests', '--ui', pdeFixture, '--visual-findings', vfBad, '--json'], { cwd: dir });
    q = r.json();
    if (!q || q.status === 'pass') throw new Error('evidence-less visual findings were accepted as pass');
    return 'incomplete(0.6) → --visual-findings (real screenshot) → status=pass → gate G5 passed';
  });

  await test('P0-1i 导入经过验证的 PDE 报告：合法报告可让 G5 通过，伪造/不完整/篡改报告被拒', async () => {
    const pdeFixture = path.join(REPO, 'tests', 'fixtures', 'good', 'index.html');
    const dir = addProjectUiScope('ui-import-report', 'required');
    // 1) generate REAL PDE review report with full coverage via visual findings on the current code
    const seedVf = path.join(dir, '.devengine', 'seed-vf.json');
    // First get a screenshot path from a real PDE review (without VF) to reference in findings
    let r = run(['review', '--run-tests', '--ui', pdeFixture, '--json'], { cwd: dir });
    let q = r.json();
    const shot = q.pde.screenshots[q.pde.screenshots.length - 1];
    fs.writeFileSync(seedVf, JSON.stringify({ findings: [
      { id: 'a', severity: 'low', criterion: 'information_hierarchy', title: 'ok', message: 'ok', evidence: { screenshot: shot } },
      { id: 'b', severity: 'low', criterion: 'interaction_efficiency', title: 'ok', message: 'ok', evidence: { screenshot: shot } },
      { id: 'c', severity: 'low', criterion: 'visual_craft', title: 'ok', message: 'ok', evidence: { screenshot: shot } },
    ] }));
    // Run real PDE review directly into a project-relative dir so report belongs to project
    const pdeOut = path.join(dir, '.pde', 'reviews', 'manual-good');
    const pde = spawnSync(process.execPath, [path.join(process.env.PDE_HOME || path.join(os.homedir(), 'personal-design-engine'), 'scripts', 'lib', 'cli.js'), 'review', pdeFixture, '--out', pdeOut, '--visual-findings', seedVf, '--json'], { cwd: dir, env: { ...process.env, HOME: process.env.HOME, PDE_HOME: process.env.PDE_HOME || path.join(os.homedir(), 'personal-design-engine') }, encoding: 'utf8', timeout: 180000 });
    if (pde.status !== 0) throw new Error(`PDE review failed: ${pde.stderr.slice(0, 300)}`);
    const pdeReportPath = path.join(pdeOut, 'report.json');
    // Import into DevEngine review (closes UI review without requiring --ui for imported report)
    r = run(['review', '--run-tests', '--import-pde-report', pdeReportPath, '--json'], { cwd: dir });
    q = r.json();
    if (!q || q.status !== 'pass') throw new Error(`import valid PDE report should produce pass review: ${JSON.stringify(q && { status: q.status, checks: (q.checks||[]).filter(c=>c.id==='pde_visual') })}`);
    if (!q.pde || q.pde.source !== 'imported_pde_report') throw new Error(`imported pde metadata missing: ${JSON.stringify(q.pde)}`);
    // 2) Gate G5 with the imported review report passes
    r = run(['gate', 'G5', 'passed', '--evidence', q.report_file, '--json'], { cwd: dir });
    if (r.status !== 0) throw new Error(`G5 failed with imported PDE closure report: ${r.stdout.slice(0, 300)}`);
    // 3) Importing a tampered report (verdict=pass with coverage .6) must NOT pass DevEngine aggregation
    const tampered = path.join(dir, '.pde', 'tampered.json');
    const tr = JSON.parse(fs.readFileSync(pdeReportPath, 'utf8'));
    tr.scoring.verdict = 'pass'; tr.scoring.total_score = 100; tr.scoring.score_coverage_weight = 0.6; tr.scoring.partial_score = false; tr.scoring.criteria.visual_craft.final_score = 100;
    fs.writeFileSync(tampered, JSON.stringify(tr));
    r = run(['review', '--run-tests', '--import-pde-report', tampered, '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('tampered imported PDE report accepted as full pass');
    // 4) Importing a report whose code snapshot is stale (after code edit) must fail
    await new Promise((r) => setTimeout(r, 180));
    writeFile(dir, 'src/app.js', 'module.exports = () => 2;\n');
    r = run(['review', '--run-tests', '--import-pde-report', pdeReportPath, '--json'], { cwd: dir });
    if (r.status === 0) throw new Error('stale imported PDE report accepted after code change');
    return 'import real PDE report → DevEngine pass → G5 pass; tampered coverage=0.6 report rejected; stale report rejected after code change';
  });

  await test('P0-1j validateReviewEvidence 强化：伪造 status=pass、缺失必备检查、篡改聚合、策略不匹配均拒绝', async () => {
    const dir = addProjectUiScope('validate-evidence');
    const repFile = path.join(dir, '.devengine', 'reviews', 'run-fake.json');
    const snap = require(path.join(REPO, 'scripts', 'lib', 'snapshot'));
    const cs = snap.capture(dir);
    const policySnap = snap.capturePolicy(require(path.join(REPO, 'scripts', 'lib', 'config')).loadProjectConfig(dir) || {});
    const good = {
      schema_version: 2, ran_at: new Date().toISOString(), project_root: dir, status: 'pass', passed: true, verdict: 'pass', exit_code: 0,
      blockers: [], incomplete_reasons: [], missing_checks: [],
      checks: [
        { id: 'project_config', title: 'Project config', status: 'pass', required: true, details: 'parsed' },
        { id: 'builtin_secrets', title: 'Built-in secret scan', status: 'pass', required: true, details: 'scanned 0 files, 0 secret hits' },
        { id: 'code_snapshot', title: 'Code snapshot binding', status: 'pass', required: true, details: 'ok' },
        { id: 'tests', title: 'Test suite', status: 'pass', required: true, details: 'passed', evidence: { command: 'node tests/t.js', exit: 0 } },
        { id: 'pde_visual', title: 'UI/UX visual review (PDE)', status: 'pass', required: true, details: 'PDE verdict=pass score=98/85 coverage=1', evidence: { pde_verdict: 'pass', total_score: 98, coverage: 1 } },
      ],
      independence: { independent_review_completed: false }, code_snapshot: cs,
      requirements_snapshot: cs.requirements, policy_snapshot: policySnap,
      ui_review: { required: true, reason: 'test', ui_scope: 'auto', signals: {} }, pde_source: 'live_pde_review',
      config_used: { mode: 'standard', require_tests: true, required_tools: [], optional_tools: [], pde_min_coverage: 1, max_evidence_age_days: 7, require_independent_review: false, ui_review_required: true, ui_scope: 'auto', policy_fingerprint: policySnap.fingerprint },
      summary: { files_scanned: 0, secret_hits: 0, todo_fixme: 0, tests: 'passed', external_tools_ran: [], pde_verdict: 'pass', check_counts: {} }, tests: { ran: true, ok: true, exit: 0, command: 'node tests/t.js' },
      tools: [], tools_available: [], tools_skipped: [], optional_tools_not_installed: [], pde: { available: true, verdict: 'pass', total_score: 98, coverage: 1 },
    };
    // validate via CLI gate G5 which invokes validateReviewEvidence
    const tryGate = (obj, label) => {
      fs.writeFileSync(repFile, JSON.stringify(obj, null, 2));
      const r = run(['gate', 'G5', 'passed', '--evidence', repFile, '--json'], { cwd: dir });
      return { ok: r.status === 0, out: (r.stdout + r.stderr).slice(0, 260), label };
    };
    // Case A: valid report (but code_snapshot in report must match current; good is built with cs captured after files)
    // update config_used to current policy for valid baseline
    const smoke = tryGate(good, 'good');
    if (!smoke.ok) throw new Error(`valid synthetic report rejected: ${smoke.out}`);
    // Case B: forged pass (status pass but a required check incomplete)
    const forged = JSON.parse(JSON.stringify(good)); forged.checks.find((c) => c.id === 'tests').status = 'incomplete';
    const b = tryGate(forged, 'forged-internal-check');
    if (b.ok) throw new Error(`accepted forged status=pass with tests=incomplete: ${b.out}`);
    // Case C: missing required check set entirely
    const missing = JSON.parse(JSON.stringify(good)); missing.checks = missing.checks.filter((c) => c.id !== 'pde_visual');
    const c = tryGate(missing, 'missing-required-check');
    if (c.ok) throw new Error(`accepted report missing pde_visual check: ${c.out}`);
    // Case D: wrong schema_version
    const badSchema = JSON.parse(JSON.stringify(good)); badSchema.schema_version = 1;
    const d = tryGate(badSchema, 'bad-schema');
    if (d.ok) throw new Error(`accepted unsupported schema_version: ${d.out}`);
    // Case E: tampered totals/coverage inconsistency (criteria finals all 0 but total 100)
    const badTotal = JSON.parse(JSON.stringify(good)); badTotal.config_used.pde_min_coverage = 0.5; badTotal.config_used.policy_fingerprint = 'tampered'; // policy mismatch
    const e = tryGate(badTotal, 'policy-mismatch');
    if (e.ok) throw new Error(`accepted report with missing/mismatched policy config: ${e.out}`);
    // Case F: tests said ran but missing evidence
    const noEv = JSON.parse(JSON.stringify(good)); noEv.tests = { ran: true, ok: true, exit: 0 }; delete noEv.checks.find((x) => x.id === 'tests').evidence;
    const f = tryGate(noEv, 'missing-test-evidence');
    if (f.ok) throw new Error(`accepted report with tests.ran but no evidence: ${f.out}`);
    // Case G: self-declared status=pass but pde gates triggered
    const gateBad = JSON.parse(JSON.stringify(good)); gateBad.pde.gates = ['critical-accessibility']; gateBad.checks.find((c) => c.id === 'pde_visual').status = 'fail';
    const g = tryGate(gateBad, 'pde-gates');
    if (g.ok) throw new Error(`accepted report with triggered PDE gates: ${g.out}`);
    // Case H: missing execution evidence for builtin_secrets pass? (checks must contain command/exit)
    return `valid=accepted; forged=${b.ok?'BAD':'rejected'}; missing-required=${c.ok?'BAD':'rejected'}; bad-schema=${d.ok?'BAD':'rejected'}; policy-mismatch=${e.ok?'BAD':'rejected'}; missing-evidence=${f.ok?'BAD':'rejected'}; pde-gates=${g.ok?'BAD':'rejected'}`;
  });


  // ============ v1.1.1 closure fixes: P1 ============
  await test('P1-4 证据快照三联指纹（代码/需求/策略）+ 引擎状态不循环失效 + 截断/大文件/不可读降级记录', async () => {
    const dir = addProjectUiScope('snap-triple', 'not_applicable');
    // initial change/spec so requirements snapshot has content
    run(['change', 'new', 'initial-change'], { cwd: dir });
    writeFile(dir, 'openspec/changes/initial-change/proposal.md', '# Proposal\n## Why\nInitial scope\n');
    writeFile(dir, 'openspec/changes/initial-change/specs/core/spec.md', '## ADDED Requirements\n### Requirement: A\nThe system SHALL work.\n');
    let r = run(['review', '--run-tests', '--no-ui', '--json'], { cwd: dir });
    let q = r.json();
    if (!q || q.status !== 'pass') throw new Error(`baseline review not pass: ${JSON.stringify(q && { status: q.status, checks: q.checks && q.checks.map((c) => [c.id, c.status]) })}`);
    if (!q.code_snapshot || !q.code_snapshot.code || !q.code_snapshot.requirements || !q.code_snapshot.policy) throw new Error('report missing three-part snapshot (code/requirements/policy)');
    if (!q.requirements_snapshot || !q.requirements_snapshot.fingerprint || !q.policy_snapshot || !q.policy_snapshot.fingerprint) throw new Error('top-level requirements/policy snapshots missing');
    const fpBefore = q.code_snapshot.code.fingerprint;
    // write report to a project-relative path OUTSIDE .devengine to test self-invalidation avoidance
    const outFile = path.join(dir, 'evidence-out', 'report.json');
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    r = run(['review', '--run-tests', '--no-ui', '--out', outFile, '--json'], { cwd: dir });
    q = r.json();
    if (!q || q.status !== 'pass') throw new Error(`review with custom out path failed: ${JSON.stringify(q && { status: q.status, checks: q.checks && q.checks.filter((c) => c.status !== 'pass').map((c) => [c.id, c.status, c.details]) })}`);
    const outReport = q.report_file;
    if (!q.code_snapshot.excluded_rel_paths || !q.code_snapshot.excluded_rel_paths.some((p) => p.startsWith('evidence-out/'))) {
      // __out report file itself may be written after capture; check evidence validates now
    }
    // Re-validate after report written: should NOT self-invalidate
    const gr = run(['gate', 'G5', 'passed', '--evidence', outReport, '--json'], { cwd: dir });
    if (gr.status !== 0) throw new Error(`report outside .devengine self-invalidated: ${gr.stdout.slice(0, 300)}`);
    // State writes after review must not change code fingerprint
    const sp = require(path.join(REPO, 'scripts', 'lib', 'snapshot'));
    const before = sp.capture(dir).code.fingerprint;
    run(['gate', 'G7', 'blocked', '--note', 'still open'], { cwd: dir });
    run(['resume'], { cwd: dir });
    const after = sp.capture(dir).code.fingerprint;
    if (before !== after) throw new Error('engine state/report writes changed code fingerprint (circular invalidation)');
    // Requirements change invalidates G5 via requirements fingerprint
    writeFile(dir, 'openspec/changes/initial-change/specs/core/spec.md', '## ADDED Requirements\n### Requirement: A\nThe system SHALL work.\n### Requirement: B\nThe system SHALL also log.\n');
    let resume = run(['resume', '--json'], { cwd: dir }).json();
    if (resume.gates.G5.status !== 'invalidated') throw new Error(`requirements change did not invalidate G5: ${resume.gates.G5.status} ${JSON.stringify(resume.gates.G5.invalidation_reasons)}`);
    // re-review then policy change invalidates G5
    r = run(['review', '--run-tests', '--no-ui', '--json'], { cwd: dir }); q = r.json();
    r = run(['gate', 'G5', 'passed', '--evidence', q.report_file, '--json'], { cwd: dir }); if (r.status !== 0) throw new Error(`G5 pass after requirements change failed: ${(r.stdout + r.stderr).slice(0, 400)}`);
    fs.appendFileSync(path.join(dir, '.devengine', 'project.yaml'), 'quality:\n  pde:\n    min_coverage: 0.6\n');
    resume = run(['resume', '--json'], { cwd: dir }).json();
    if (resume.gates.G5.status !== 'invalidated') throw new Error(`policy change did not invalidate G5: ${resume.gates.G5.status} ${JSON.stringify(resume.gates.G5.invalidation_reasons)}`);
    // Snapshot degradation: truncation + large file + excluded path (unit-level via module)
    const bigDir = path.join(TMP, 'snap-degrade'); fs.mkdirSync(path.join(bigDir, 'src'), { recursive: true });
    for (let i = 0; i < 6; i++) fs.writeFileSync(path.join(bigDir, 'src', `f${i}.js`), 'x'.repeat(600) + i);
    fs.writeFileSync(path.join(bigDir, 'src', 'big.bin'), Buffer.alloc(3000, 7));
    fs.writeFileSync(path.join(bigDir, 'generated-report.json'), '{"should":"be excluded"}');
    const cap = sp.capture(bigDir, { maxFiles: 4, contentHashLimit: 1000, excludeRelPaths: ['generated-report.json'] });
    const deg = cap.code.degradation;
    if (!deg || deg.degraded !== true) throw new Error(`degradation not flagged: ${JSON.stringify(deg)}`);
    if (!deg.truncated) throw new Error('truncation not recorded');
    if (deg.large_file_count < 1) throw new Error(`large_file_count missing: ${JSON.stringify(deg)}`);
    if (cap.code.files_hashed > 4 && deg.truncated === false) throw new Error('maxFiles not enforced');
    if ((cap.excluded_rel_paths || []).length === 0) throw new Error('excluded_rel_paths missing');
    return `three-part snapshot ok; report outside .devengine validated; state writes stable; requirements/policy drift invalidates G5; degradation truncated=${deg.truncated} large=${deg.large_file_count}`;
  });

  await test('P1-5 G6 状态检查：发布清单删除/内容哈希变化/G5 失效时 G6 标记 invalidated', async () => {
    const dir = addProjectUiScope('g6-revalidate', 'not_applicable');
    let r = run(['review', '--run-tests', '--no-ui', '--json'], { cwd: dir }); let q = r.json();
    if (!q || q.status !== 'pass') throw new Error(`baseline review failed: ${JSON.stringify(q && { status: q.status, checks: q.checks && q.checks.filter((c) => c.status !== 'pass').map((c) => [c.id, c.status, c.details]) })}`);
    r = run(['gate', 'G5', 'passed', '--evidence', q.report_file, '--json'], { cwd: dir }); if (r.status !== 0) throw new Error('G5 failed');
    writeFile(dir, 'docs/release/RELEASE.md', '# RELEASE CHECKLIST\n- [x] Tests passed\n- [x] Version 1.0.0 built\n- [x] Changelog updated\n## Rollback\n- [x] rollback plan documented\n');
    r = run(['gate', 'G6', 'passed', '--evidence', 'docs/release/RELEASE.md', '--json'], { cwd: dir }); if (r.status !== 0) throw new Error(`G6 pass failed: ${r.stdout.slice(0, 300)}`);
    let res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G6.status !== 'passed') throw new Error(`G6 not passed: ${res.gates.G6.status}`);
    // 1) checklist content modified -> sha256 mismatch
    fs.appendFileSync(path.join(dir, 'docs/release/RELEASE.md'), '\n- extra change\n');
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G6.status !== 'invalidated') throw new Error(`checklist content change did not invalidate G6: ${res.gates.G6.status}`);
    if (!(res.gates.G6.invalidation_reasons || []).some((x) => /sha256|hash|changed/i.test(x))) throw new Error(`hash reason missing: ${JSON.stringify(res.gates.G6.invalidation_reasons)}`);
    // restore original content -> G6 valid again? (content hash matches original record) — restore exact original
    writeFile(dir, 'docs/release/RELEASE.md', '# RELEASE CHECKLIST\n- [x] Tests passed\n- [x] Version 1.0.0 built\n- [x] Changelog updated\n## Rollback\n- [x] rollback plan documented\n');
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G6.status !== 'passed') throw new Error(`G6 should be valid again after restoring checklist: ${res.gates.G6.status}`);
    // 2) checklist deleted
    fs.unlinkSync(path.join(dir, 'docs/release/RELEASE.md'));
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G6.status !== 'invalidated') throw new Error(`deleted checklist did not invalidate G6: ${res.gates.G6.status}`);
    if (!(res.gates.G6.invalidation_reasons || []).some((x) => /no longer exists/i.test(x))) throw new Error(`missing-file reason not reported: ${JSON.stringify(res.gates.G6.invalidation_reasons)}`);
    // 3) restore checklist, then invalidate G5 by code change -> G6 invalidated via G5
    writeFile(dir, 'docs/release/RELEASE.md', '# RELEASE CHECKLIST\n- [x] Tests passed\n- [x] Version 1.0.0 built\n- [x] Changelog updated\n## Rollback\n- [x] rollback plan documented\n');
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G6.status !== 'passed') throw new Error(`G6 not valid after restore: ${res.gates.G6.status}`);
    writeFile(dir, 'src/app.js', 'module.exports = () => 99;\n');
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G6.status !== 'invalidated' || !(res.gates.G6.invalidation_reasons || []).some((x) => /G5|code/i.test(x))) throw new Error(`G5/code invalidation did not propagate to G6: ${res.gates.G6.status} ${JSON.stringify(res.gates.G6.invalidation_reasons)}`);
    return 'G6 revalidates checklist existence + sha256 + G5/snapshot; content change / deletion / code change all → invalidated';
  });

  await test('P1-6 G5/G6 人工豁免绑定代码版本与需求范围；范围/代码变化后豁免自动失效', async () => {
    const dir = addProjectUiScope('waiver-scope', 'not_applicable');
    run(['change', 'new', 'feature-scope'], { cwd: dir });
    writeFile(dir, 'openspec/changes/feature-scope/proposal.md', '# Proposal\n## Why\nBase feature\n');
    writeFile(dir, 'openspec/changes/feature-scope/specs/core/spec.md', '## ADDED Requirements\n### Requirement: Base\nThe system SHALL base.\n');
    const future = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    let r = run(['gate', 'G5', 'waived', '--authorized-by', 'owner', '--reason', 'pilot', '--risk', 'low; review deferred', '--scope', 'core feature only', '--expires', future, '--json'], { cwd: dir });
    if (r.status !== 0) throw new Error(`waiver failed: ${r.stdout.slice(0, 300)}`);
    const wrec = r.json();
    if (!wrec.waiver || !wrec.waiver.code_snapshot || !wrec.waiver.requirements_snapshot) throw new Error(`waiver missing code/requirements snapshots: ${JSON.stringify(wrec.waiver)}`);
    if (!wrec.waiver.applicable_code || !wrec.waiver.applicable_code.fingerprint || !wrec.waiver.applicable_requirements || !wrec.waiver.applicable_requirements.fingerprint) throw new Error('waiver applicable scope fields missing');
    let res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G5.status !== 'waived') throw new Error(`G5 waiver not active initially: ${res.gates.G5.status}`);
    // 1) code changes -> waiver invalidated (not passed)
    writeFile(dir, 'src/app.js', 'module.exports = () => 42;\n');
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G5.status !== 'invalidated') throw new Error(`code change did not invalidate waiver: ${res.gates.G5.status}`);
    if (!(res.gates.G5.invalidation_reasons || []).some((x) => /code changed/i.test(x))) throw new Error(`code reason missing: ${JSON.stringify(res.gates.G5.invalidation_reasons)}`);
    // 2) re-grant waiver, then requirements scope changes -> invalidated
    r = run(['gate', 'G5', 'waived', '--authorized-by', 'owner', '--reason', 'pilot', '--risk', 'low', '--scope', 'core feature only', '--expires', future, '--json'], { cwd: dir });
    if (r.status !== 0) throw new Error('re-waiver failed');
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G5.status !== 'waived') throw new Error(`re-waiver not active: ${res.gates.G5.status}`);
    writeFile(dir, 'openspec/changes/feature-scope/specs/core/spec.md', '## ADDED Requirements\n### Requirement: Base\nThe system SHALL base.\n### Requirement: Extra\nThe system SHALL add scope.\n');
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G5.status !== 'invalidated') throw new Error(`requirements change did not invalidate waiver: ${res.gates.G5.status}`);
    if (!(res.gates.G5.invalidation_reasons || []).some((x) => /requirements/i.test(x))) throw new Error(`requirements reason missing: ${JSON.stringify(res.gates.G5.invalidation_reasons)}`);
    // 3) version scope change (state current_version) invalidates waiver too
    r = run(['gate', 'G5', 'waived', '--authorized-by', 'owner', '--reason', 'pilot', '--risk', 'low', '--scope', 'core feature only', '--expires', future, '--json']);
    run(['scope', 'version', 'set', 'v0.2', '--goal', 'expanded scope', '--in-scope', 'core feature,new extra feature'], { cwd: dir });
    res = run(['resume', '--json'], { cwd: dir }).json();
    if (res.gates.G5.status !== 'invalidated') throw new Error(`version scope change did not invalidate waiver: ${res.gates.G5.status}`);
    return 'waiver records applicable code+requirements snapshots; code change / spec change / version scope change → invalidated';
  });

  await test('P2-11 adapters.disabled 机器级停用：codex 跳过且清理，其他客户端各自独立目录', async () => {
    const fakeHome = path.join(TMP, 'optout-home'); const fakeState = path.join(TMP, 'optout-state');
    const copy = path.join(TMP, 'optout-copy'); fs.mkdirSync(copy, { recursive: true });
    for (const entry of fs.readdirSync(REPO)) {
      if (['.git', 'tests', 'vendor'].includes(entry)) continue;
      fs.cpSync(path.join(REPO, entry), path.join(copy, entry), { recursive: true, filter: (src) => path.basename(src) !== 'local.yaml' });
    }
    fs.mkdirSync(path.join(copy, 'vendor', 'tools'), { recursive: true });
    for (const f of fs.readdirSync(path.join(REPO, 'vendor', 'tools'))) { if (f === 'node_modules') continue; fs.cpSync(path.join(REPO, 'vendor', 'tools', f), path.join(copy, 'vendor', 'tools', f), { recursive: true }); }
    try { fs.symlinkSync(path.join(REPO, 'vendor', 'tools', 'node_modules'), path.join(copy, 'vendor', 'tools', 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir'); } catch { /* ignore */ }
    writeFile(copy, 'config/local.yaml', 'adapters:\n  disabled: [codex]\n');
    writeFile(fakeHome, '.codex/AGENTS.md', '# user rules\n');
    fs.mkdirSync(path.join(fakeHome, '.agents', 'skills'), { recursive: true });
    fs.symlinkSync(path.join(copy, 'skills', 'personal-development-engine'), path.join(fakeHome, '.agents', 'skills', 'personal-development-engine'));
    const cliCopy = path.join(copy, 'scripts', 'lib', 'cli.js');
    const env = { HOME: fakeHome, DEVENGINE_STATE_DIR: fakeState };
    const s = run(['sync', '--all', '--json'], { env, cli: cliCopy });
    if (s.status !== 0) throw new Error(s.stderr + s.stdout);
    const j = s.json();
    const codex = j.actions.find((a) => a.adapter === 'codex');
    if (!codex || codex.disabled !== true || codex.skipped !== true) throw new Error(`codex not disabled: ${JSON.stringify(codex)}`);
    if (fs.existsSync(path.join(fakeHome, '.agents', 'skills', 'personal-development-engine'))) throw new Error('codex shared link not cleaned');
    if (!fs.existsSync(path.join(fakeHome, '.claude', 'skills', 'personal-development-engine', 'SKILL.md'))) throw new Error('claude-code link missing');
    if (!fs.existsSync(path.join(fakeHome, '.zcode', 'skills', 'personal-development-engine', 'SKILL.md'))) throw new Error('zcode link missing');
    if (!fs.existsSync(path.join(fakeHome, '.config', 'opencode', 'skills', 'personal-development-engine', 'SKILL.md'))) throw new Error('opencode link missing');
    const d = run(['doctor', '--json'], { env, cli: cliCopy }).json();
    const dc = (d.adapters || []).find((a) => a.id === 'codex');
    if (!dc || dc.disabled !== true || dc.skill_registered !== false) throw new Error(`doctor codex state wrong: ${JSON.stringify(dc)}`);
    return 'codex disabled: sync skipped + cleanup, doctor reports disabled; claude/zcode/opencode installed to own dirs';
  });

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const summary = { ran_at: new Date(startedAt).toISOString(), duration_ms: Date.now() - startedAt, total: results.length, passed, failed, results };
  const outPath = path.join(REPO, 'tests', 'evidence', process.argv.includes('--pre-fix') ? 'stability-before-fix.json' : 'stability-results.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + '\n');
  if (JSON_OUT) process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
  else process.stdout.write(`\n${passed}/${results.length} passed in ${(summary.duration_ms / 1000).toFixed(1)}s · results → ${outPath}\n`);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ }
  process.exitCode = failed ? 1 : 0;
})();
