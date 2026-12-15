#!/usr/bin/env node
'use strict';

/**
 * A/B Experiment session runner (framework).
 *
 * Creates isolated run directories and (optionally) invokes a real agent client non-interactively.
 * It does NOT fake results: if a client fails or model quota is exhausted, the run is recorded as
 * status "failed"/"blocked" with the real error, and no metrics are invented.
 *
 * Usage:
 *   node run-session.js list
 *   node run-session.js prepare --task E1-admin-tasks --group A|B [--run 1]
 *   node run-session.js execute --task E1-admin-tasks --group A|B --client claude|codex [--run 1] [--timeout 1800]
 *   node run-session.js status --task E1-admin-tasks
 *
 * Group A = plain agent (no PDE/DevEngine skill loaded). Group B = with PDE/DevEngine skills.
 * For group A the runner passes a sanitized environment/instructions; it never weakens the prompt.
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const HERE = __dirname;
const TASKS = JSON.parse(fs.readFileSync(path.join(HERE, 'tasks.json'), 'utf8'));
const RUNS = path.join(HERE, 'runs');

function parseArgs(argv) {
  const out = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const n = argv[i + 1]; if (n !== undefined && !n.startsWith('-')) { out.flags[k] = n; i++; } else out.flags[k] = true; }
    else out._.push(a);
  }
  return out;
}
function ensureDir(d) { fs.mkdirSync(d, { recursive: true }); return d; }
function writeJson(p, d) { ensureDir(path.dirname(p)); fs.writeFileSync(p, JSON.stringify(d, null, 2) + '\n'); }
function readJson(p, fb = null) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fb; } }
function now() { return new Date().toISOString(); }
function ts() { return new Date().toISOString().replace(/[:.]/g, '-'); }

function getTask(id) { const t = TASKS.tasks.find((x) => x.id === id); if (!t) throw new Error(`unknown task: ${id} (available: ${TASKS.tasks.map((x) => x.id).join(', ')})`); return t; }
function runDir(taskId, group, runNo = 1) { return path.join(RUNS, `${taskId}__${group}__run${runNo}`); }

function cmdList() {
  console.log('A/B experiment tasks:');
  for (const t of TASKS.tasks) console.log(`  - ${t.id} [${t.product_type}] ${t.title} (budget: ${(t.budget && t.budget.max_minutes) || '?'} min / ${(t.budget && t.budget.max_turns) || '?'} turns)`);
  console.log('\nExisting runs:');
  if (!fs.existsSync(RUNS)) { console.log('  (none)'); return; }
  for (const d of fs.readdirSync(RUNS).sort()) { const m = readJson(path.join(RUNS, d, 'run.json')); if (m) console.log(`  - ${d}: status=${m.status} client=${m.client || '-'} started=${m.started_at || '-'}`); }
}

function prepare(taskId, group, runNo) {
  const task = getTask(taskId);
  const dir = runDir(taskId, group, runNo);
  if (fs.existsSync(path.join(dir, 'run.json'))) throw new Error(`run already prepared: ${dir}`);
  ensureDir(dir);
  const project = ensureDir(path.join(dir, 'project'));
  // Starter file from shared template (identical for both groups)
  const starter = path.join(HERE, 'templates', `${taskId.split('-')[0].toLowerCase()}.html`);
  fs.writeFileSync(path.join(project, 'index.html'), fs.existsSync(starter) ? fs.readFileSync(starter) : '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Starter</title></head><body><p>Starter</p></body></html>\n');
  const meta = {
    schema_version: 1, experiment: TASKS.experiment, task_id: task.id, product_type: task.product_type, title: task.title,
    group, run: runNo, status: 'prepared', prepared_at: now(), started_at: null, ended_at: null, elapsed_seconds: null,
    client: null, model: null, model_reasoning: null, prompt: task.prompt, stack: task.stack, budget: task.budget || {},
    usage: { input_tokens: null, output_tokens: null, cache_read_tokens: null, total_cost_usd: null, source: null },
    turns: null, tool_calls: null, repair_rounds: null, error: null, notes: '',
    prompt_for_group: group === 'A'
      ? task.prompt
      : `${task.prompt}\n\n请加载并使用可用的 personal-development-engine / personal-design-engine Skill，按其中规定的工作流完成，并留下必要的规范/审查证据。`,
    files: { project_dir: 'project', output_log: 'client-output.log', client_json: 'client-output.json' },
  };
  writeJson(path.join(dir, 'run.json'), meta);
  console.log(`prepared ${dir}`);
  console.log(`group=${group} task=${task.id} prompt_chars=${meta.prompt_for_group.length}`);
}

function parseClaudeUsage(stdout) {
  // stream-json: final {"type":"result", ...,"usage":{...},"total_cost_usd":...,"num_turns":...}
  let usage = null; let turns = null; let cost = null; let last = null;
  for (const line of String(stdout).split('\n')) {
    const t = line.trim(); if (!t.startsWith('{')) continue;
    let e; try { e = JSON.parse(t); } catch { continue; }
    last = e;
    if (e.type === 'result') { usage = e.usage || null; turns = e.num_turns ?? null; cost = e.total_cost_usd ?? null; }
  }
  return { usage, turns, cost, last };
}
function parseCodexUsage(stdout) {
  // codex --json JSONL: look for turn.completed / usage fields
  let usage = null; let error = null; let turns = 0; const items = [];
  for (const line of String(stdout).split('\n')) {
    const t = line.trim(); if (!t.startsWith('{')) continue;
    let e; try { e = JSON.parse(t); } catch { continue; }
    items.push(e);
    if (e.type === 'turn.started') turns++;
    if (e.type === 'turn.completed' && e.usage) usage = e.usage;
    if (e.error && e.error.message) error = e.error.message;
    if (e.type === 'error' && e.message) error = e.message;
    if (e.type === 'item.completed' && e.item && e.item.type === 'error' && e.item.message) error = e.item.message;
  }
  return { usage, turns, error, items };
}

function execute(taskId, group, client, runNo, timeoutSec) {
  const task = getTask(taskId);
  const dir = runDir(taskId, group, runNo);
  if (!fs.existsSync(path.join(dir, 'run.json'))) prepare(taskId, group, runNo);
  const meta = readJson(path.join(dir, 'run.json'));
  if (meta.status === 'completed') throw new Error(`run already completed: ${dir}`);
  const project = path.join(dir, 'project');
  const started = Date.now();
  meta.client = client; meta.started_at = now(); meta.status = 'running';
  writeJson(path.join(dir, 'run.json'), meta);

  const env = { ...process.env, NO_COLOR: '1' };
  // Group A must not load PDE/DevEngine skills. Non-destructive: only hide skill discovery via isolated HOME
  // (we do not modify the user's real HOME). For B, use the real HOME so globally registered skills are discoverable.
  if (group === 'A') {
    const isoHome = ensureDir(path.join(dir, '.isolated-home'));
    env.HOME = isoHome; env.PDE_HOME = path.join(isoHome, 'no-pde'); env.DEVENGINE_HOME = path.join(isoHome, 'no-devengine');
    delete env.PDE_STATE_DIR; delete env.DEVENGINE_STATE_DIR;
  }

  let res;
  if (client === 'claude') {
    const args = ['-p', meta.prompt_for_group, '--output-format', 'stream-json', '--verbose', '--max-turns', String((task.budget && task.budget.max_turns) || 12), '--permission-mode', 'bypassPermissions'];
    res = spawnSync('claude', args, { cwd: project, env, encoding: 'utf8', timeout: timeoutSec * 1000, maxBuffer: 64 * 1024 * 1024 });
    fs.writeFileSync(path.join(dir, 'client-output.json'), res.stdout || '');
    fs.writeFileSync(path.join(dir, 'client-output.log'), (res.stderr || ''));
    const parsed = parseClaudeUsage(res.stdout || '');
    meta.turns = parsed.turns; meta.model = parsed.last && parsed.last.model ? parsed.last.model : null;
    if (parsed.usage) { meta.usage = { input_tokens: parsed.usage.input_tokens ?? null, output_tokens: parsed.usage.output_tokens ?? null, cache_read_tokens: parsed.usage.cache_read_input_tokens ?? null, total_cost_usd: parsed.cost, source: 'claude-stream-json-result.usage' }; }
    if (res.status !== 0 || !parsed.last || parsed.last.is_error) {
      meta.status = 'failed'; meta.error = `claude exit=${res.status} ${parsed.last && parsed.last.is_error ? JSON.stringify(parsed.last.errors || parsed.last.subtype || '').slice(0, 500) : (res.stderr || '').slice(0, 500)}`;
    } else meta.status = 'completed';
  } else if (client === 'codex') {
    const codexBin = findCodex();
    if (!codexBin) throw new Error('codex executable not found (install to ~/.local/pai-tools or PATH)');
    const args = ['exec', '--ephemeral', '--skip-git-repo-check', '--sandbox', 'workspace-write', '-C', project, '--json', '-o', path.join(dir, 'last-message.md'), meta.prompt_for_group];
    res = spawnSync(codexBin, args, { cwd: project, env, encoding: 'utf8', timeout: timeoutSec * 1000, maxBuffer: 64 * 1024 * 1024 });
    fs.writeFileSync(path.join(dir, 'client-output.json'), res.stdout || '');
    fs.writeFileSync(path.join(dir, 'client-output.log'), (res.stderr || ''));
    const parsed = parseCodexUsage(res.stdout || '');
    meta.turns = parsed.turns; if (parsed.usage) meta.usage = { input_tokens: parsed.usage.input_tokens ?? null, output_tokens: parsed.usage.output_tokens ?? null, cache_read_tokens: parsed.usage.cached_input_tokens ?? null, total_cost_usd: null, source: 'codex-jsonl-usage' };
    if (res.status !== 0 || parsed.error) { meta.status = 'failed'; meta.error = parsed.error || `codex exit=${res.status} ${(res.stderr || '').slice(0, 500)}`; }
    else meta.status = 'completed';
  } else throw new Error(`unsupported client: ${client} (use claude|codex)`);

  meta.ended_at = now(); meta.elapsed_seconds = Math.round((Date.now() - started) / 1000);
  writeJson(path.join(dir, 'run.json'), meta);
  console.log(`run ${dir}: status=${meta.status} elapsed=${meta.elapsed_seconds}s turns=${meta.turns ?? '?'}${meta.error ? ` error=${meta.error.slice(0, 180)}` : ''}`);
  return meta.status === 'completed' ? 0 : 1;
}

function findCodex() {
  const candidates = [path.join(os.homedir(), '.local', 'pai-tools', 'node_modules', '.bin', 'codex'), path.join(os.homedir(), '.local', 'pai-tools', 'node_modules', '@openai', 'codex', 'bin', 'codex.js')];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

function cmdStatus(taskId) {
  for (const d of fs.readdirSync(RUNS).sort()) {
    if (taskId && !d.startsWith(taskId)) continue;
    const m = readJson(path.join(RUNS, d, 'run.json')); if (!m) continue;
    console.log(`${d}: status=${m.status} group=${m.group} client=${m.client || '-'} elapsed=${m.elapsed_seconds ?? '-'}s tokens=${m.usage ? `${m.usage.input_tokens ?? '?'}/${m.usage.output_tokens ?? '?'}` : 'n/a'}${m.error ? ` error=${String(m.error).slice(0, 100)}` : ''}`);
  }
}

function main() {
  const { _, flags } = parseArgs(process.argv.slice(2));
  const cmd = _[0] || 'list';
  ensureDir(RUNS);
  if (cmd === 'list') return cmdList();
  if (cmd === 'prepare') return prepare(flags.task, flags.group || 'A', Number(flags.run || 1));
  if (cmd === 'execute') return void execute(flags.task, flags.group || 'A', flags.client || 'claude', Number(flags.run || 1), Number(flags.timeout || 1200));
  if (cmd === 'status') return cmdStatus(flags.task || null);
  console.error('usage: node run-session.js list|prepare|execute|status [--task .. --group A|B --client claude|codex --run 1 --timeout 1200]');
  process.exitCode = 2;
}
if (require.main === module) { try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; } }
module.exports = { prepare, execute, findCodex };
