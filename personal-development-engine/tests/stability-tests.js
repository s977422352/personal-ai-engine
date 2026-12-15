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

  await test('P2-10d copy 模式（Windows 回退）同步幂等且共享目标（codex/opencode）不冲突', async () => {
    const fakeHome = path.join(TMP, 'copy-home'); const fakeState = path.join(TMP, 'copy-state');
    const env = { HOME: fakeHome, DEVENGINE_STATE_DIR: fakeState };
    const r1 = run(['sync', '--all', '--method', 'copy', '--json'], { env });
    const j1 = r1.json(); if (!j1 || !j1.actions.filter((a) => !a.skipped).every((a) => a.skill.method === 'copy')) throw new Error('copy mode did not use copy');
    const r2 = run(['sync', '--all', '--method', 'copy', '--json'], { env });
    const j2 = r2.json();
    const changed = j2.actions.filter((a) => !a.skipped && a.skill && a.skill.changed);
    if (changed.length) throw new Error(`copy sync not idempotent: ${changed.map((a) => a.adapter).join(',')}`);
    if (j2.actions.filter((a) => a.skipped && a.skill && a.skill.method === 'skipped').length) throw new Error('shared copy target skipped on second sync');
    const target = path.join(fakeHome, '.agents', 'skills', 'personal-development-engine');
    if (!fs.existsSync(path.join(target, 'SKILL.md')) || fs.lstatSync(target).isSymbolicLink()) throw new Error('copy target missing/not copy');
    return 'copy sync ×2 idempotent; shared codex/opencode target handled without conflict';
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
      fs.cpSync(path.join(REPO, entry), path.join(copy, entry), { recursive: true });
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
