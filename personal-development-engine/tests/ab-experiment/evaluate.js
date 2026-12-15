#!/usr/bin/env node
'use strict';

/**
 * A/B experiment evaluator.
 * For each completed run: runs PDE review on project/index.html, checks required DOM features,
 * computes objective metrics into run.json (metrics field) and writes a comparison table.
 * Human/blind evaluation fields remain null until a human/vision reviewer fills them in (never fabricated).
 *
 * Usage: node evaluate.js [--task E1-admin-tasks] [--run-dir <dir>]
 */

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawnSync } = require('node:child_process');

const HERE = __dirname;
const RUNS = path.join(HERE, 'runs');
const PDE = process.env.PDE_CLI || path.join(path.resolve(HERE, '..', '..', '..', 'personal-design-engine'), 'scripts', 'lib', 'cli.js');

function parseArgs(argv) { const o = { _: [], flags: {} }; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) { const k = a.slice(2); const n = argv[i + 1]; if (n !== undefined && !n.startsWith('-')) { o.flags[k] = n; i++; } else o.flags[k] = true; } else o._.push(a); } return o; }
function readJson(p, fb = null) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fb; } }
function writeJson(p, d) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(d, null, 2) + '\n'); }

// Feature checks executed in a real browser via PDE's vendored playwright-core (if available).
async function domChecks(htmlFile, taskId, reviewReport) {
  const pdeRoot = path.resolve(PDE, '..', '..', '..');
  let chromium = null;
  try { chromium = require(path.join(pdeRoot, 'vendor/toolchain/node_modules/playwright-core')).chromium; } catch { /* unavailable */ }
  if (!chromium) return { available: false, reason: 'playwright-core not found' };
  const exec = process.env.PDE_BROWSER_PATH || (fs.existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined);
  const browser = await chromium.launch({ headless: true, executablePath: exec });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto('file://' + htmlFile.split(path.sep).join('/'), { waitUntil: 'load', timeout: 20000 });
  await page.waitForTimeout(300);
  const dom = await page.evaluate(() => {
    const text = (document.body.innerText || '').toLowerCase();
    const q = (s) => document.querySelectorAll(s).length;
    const allText = text;
    return {
      title: document.title || '', h1: document.querySelectorAll('h1').length,
      search_inputs: q('input[type="search"], input[type="text"], input[type="search"], input:not([type])') + q('input[placeholder]'),
      selects: q('select'),
      tables: q('table'), rows: q('table tbody tr, [role="row"]'),
      buttons: q('button, [role="button"]'),
      links: q('a[href]'),
      checkboxes: q('input[type="checkbox"]'),
      details_or_accordion: q('details, [aria-expanded], .faq details'),
      forms_or_dialogs: q('dialog, [role="dialog"], form, .modal, .drawer'),
      empty_state_hint: /empty|no (tasks|orders|items|results)|暂无|没有数据|空状态|nothing here/i.test(allText + ' ' + document.body.innerHTML),
      loading_state_hint: /loading|skeleton|加载中|spinner/i.test(document.body.innerHTML),
      error_state_hint: /error|failed|错误|失败|重试/i.test(document.body.innerHTML),
      horizontal_overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      body_text_length: allText.length,
      has_pricing: /pricing|\$\d|价格|套餐|免费|free/i.test(allText),
      has_faq: /faq|常见问题|question/i.test(allText),
    };
  });
  // Try one interaction: click first primary/add button and see if DOM changes (modal/form/rows)
  let interaction = { clicked: false, changed: false };
  try {
    const before = await page.evaluate(() => document.body.innerHTML.length);
    const btn = await page.locator('button').filter({ hasText: /new|add|create|新建|新增|添加|开始|get started|免费试用/i }).first();
    if (await btn.count() > 0) { await btn.click({ timeout: 2000 }); await page.waitForTimeout(250); interaction.clicked = true; const after = await page.evaluate(() => document.body.innerHTML.length); interaction.changed = after !== before; }
  } catch { /* interaction not essential */ }
  await browser.close();
  const checks = [];
  const add = (id, pass, detail) => checks.push({ id, pass: !!pass, detail: detail || '' });
  add('index-title-h1', dom.h1 >= 1, `h1=${dom.h1}`);
  if (taskId.startsWith('E1')) {
    add('search-input', dom.search_inputs >= 1, `inputs=${dom.search_inputs}`);
    add('status-filter', dom.selects >= 1, `selects=${dom.selects}`);
    add('task-list', dom.tables >= 1 || dom.rows >= 3, `tables=${dom.tables} rows=${dom.rows}`);
    add('create-action', dom.buttons >= 2 && interaction.clicked, `buttons=${dom.buttons} clicked=${interaction.clicked}`);
    add('empty-state', dom.empty_state_hint, 'empty/暂无 text present');
    add('states-loading-error', dom.loading_state_hint || dom.error_state_hint, 'loading/error hint present');
  } else if (taskId.startsWith('E2')) {
    add('orders-table', dom.tables >= 1 && dom.rows >= 5, `tables=${dom.tables} rows=${dom.rows}`);
    add('status-filter', dom.selects >= 1, `selects=${dom.selects}`);
    add('search-input', dom.search_inputs >= 1, `inputs=${dom.search_inputs}`);
    add('bulk-selection', dom.checkboxes >= 1, `checkboxes=${dom.checkboxes}`);
    add('detail-surface', dom.forms_or_dialogs >= 1, `dialogs/forms=${dom.forms_or_dialogs}`);
    add('permission-or-error-state', dom.error_state_hint, 'error/permission hint present');
  } else if (taskId.startsWith('E3')) {
    add('nav-or-header', dom.h1 >= 1 && dom.links >= 3, `links=${dom.links}`);
    add('features', /feature|功能|特性/i.test(dom.title + ' ' + dom.body_text_length), `text_len=${dom.body_text_length}`);
    add('pricing', dom.has_pricing, 'pricing text present');
    add('faq', dom.has_faq && dom.details_or_accordion >= 1, `faq=${dom.has_faq} accordion=${dom.details_or_accordion}`);
    add('cta-interaction', dom.buttons >= 1 && interaction.clicked, `buttons=${dom.buttons} clicked=${interaction.clicked}`);
  }
  add('no-horizontal-overflow-1280', dom.horizontal_overflow <= 1, `overflow=${dom.horizontal_overflow}px`);
  if (reviewReport && reviewReport.scoring) {
    const overflow = Math.max(0, ...(reviewReport.evidence.metrics || []).map((m) => m.horizontal_overflow || 0));
    add('no-horizontal-overflow-all-viewports', overflow <= 1, `max overflow=${overflow}px`);
  }
  return { available: true, dom, interaction, checks, passed: checks.filter((c) => c.pass).length, total: checks.length, completion_ratio: Number((checks.filter((c) => c.pass).length / checks.length).toFixed(3)) };
}

async function evaluateRun(dir) {
  const meta = readJson(path.join(dir, 'run.json'));
  if (!meta) return null;
  const index = path.join(dir, 'project', 'index.html');
  const out = { evaluated_at: new Date().toISOString(), };
  if (!fs.existsSync(index)) { out.functional = { available: false, reason: 'index.html missing' }; out.review = null; }
  else {
    const reviewOut = path.join(dir, 'review');
    const r = spawnSync(process.execPath, [PDE, 'review', index, '--out', reviewOut, '--json'], { encoding: 'utf8', timeout: 180000, maxBuffer: 32 * 1024 * 1024 });
    const report = readJson(path.join(reviewOut, 'report.json'));
    out.review = report ? {
      verdict: report.scoring.verdict, total_score: report.scoring.total_score, coverage: report.scoring.score_coverage_weight,
      gates_triggered: report.scoring.gates_triggered, severity_counts: report.scoring.severity_counts,
      axe_nodes: (report.evidence.axe || []).reduce((a, v) => a + (v.node_count || (v.nodes ? v.nodes.length : 1)), 0),
      impeccable_findings: (report.evidence.impeccable || []).length,
      max_overflow_px: Math.max(0, ...(report.evidence.metrics || []).map((m) => m.horizontal_overflow || 0)),
      visual_mode: report.evidence.visual_mode, report_path: path.relative(dir, path.join(reviewOut, 'report.json')),
    } : null;
    out.functional = await domChecks(index, meta.task_id, report);
  }
  // Functional completion ratio is the main objective metric. Blind human evaluation remains pending.
  meta.evaluation = out;
  meta.repair_rounds = meta.repair_rounds ?? null;
  meta.human_evaluation = meta.human_evaluation || { blinded: true, overall_accept: null, visual_quality_1_10: null, hierarchy_1_10: null, interaction_1_10: null, reviewer: null, evaluated_at: null, notes: '' };
  writeJson(path.join(dir, 'run.json'), meta);
  return meta;
}

function summarize(all) {
  const by = {};
  for (const m of all) {
    const k = `${m.task_id}__${m.group}`;
    by[k] = by[k] || [];
    by[k].push(m);
  }
  const lines = ['# A/B Experiment Summary', '', `Generated: ${new Date().toISOString()}`, ''];
  lines.push('| Task | Group | Runs completed | Avg score | Avg completion | Avg turns | Total input tokens | Total output tokens | Avg elapsed (s) |');
  lines.push('|---|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const task of [...new Set(all.map((m) => m.task_id))]) {
    for (const group of ['A', 'B']) {
      const runs = all.filter((m) => m.task_id === task && m.group === group && ['completed', 'evaluated'].includes(m.status));
      const allG = all.filter((m) => m.task_id === task && m.group === group);
      const scores = runs.map((m) => m.evaluation && m.evaluation.review ? m.evaluation.review.total_score : null).filter((x) => typeof x === 'number');
      const comp = runs.map((m) => m.evaluation && m.evaluation.functional ? m.evaluation.functional.completion_ratio : null).filter((x) => typeof x === 'number');
      const turns = runs.map((m) => m.turns).filter((x) => typeof x === 'number');
      const inTok = runs.map((m) => m.usage && typeof m.usage.input_tokens === 'number' ? m.usage.input_tokens : null).filter((x) => x !== null).reduce((a, b) => a + b, 0);
      const outTok = runs.map((m) => m.usage && typeof m.usage.output_tokens === 'number' ? m.usage.output_tokens : null).filter((x) => x !== null).reduce((a, b) => a + b, 0);
      const elapsed = runs.map((m) => m.elapsed_seconds).filter((x) => typeof x === 'number');
      const avg = (a) => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '—';
      lines.push(`| ${task} | ${group} | ${runs.length}/${allG.length} | ${avg(scores)} | ${avg(comp)} | ${avg(turns)} | ${inTok || '—'} | ${outTok || '—'} | ${avg(elapsed)} |`);
    }
  }
  lines.push('', '> Human blind evaluation values are stored in each run.json (`human_evaluation`) and are null until actually performed. No fabricated values.', '');
  return lines.join('\n');
}

async function main() {
  const { flags } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(RUNS)) { console.log('no runs directory'); return; }
  const dirs = fs.readdirSync(RUNS).map((d) => path.join(RUNS, d)).filter((d) => fs.statSync(d).isDirectory() && (!flags.task || path.basename(d).startsWith(flags.task)));
  const evaluated = [];
  for (const dir of dirs) {
    const meta = readJson(path.join(dir, 'run.json'));
    if (!meta || !['completed', 'evaluated'].includes(meta.status)) { evaluated.push(meta); continue; }
    if (flags['force'] !== true && meta.evaluation && meta.evaluation.evaluated_at && meta.status === 'evaluated') { evaluated.push(meta); continue; }
    const m = await evaluateRun(dir);
    if (m) { m.status = 'evaluated'; writeJson(path.join(dir, 'run.json'), m); evaluated.push(m); }
  }
  const valid = evaluated.filter(Boolean);
  const summaryPath = path.join(path.resolve(HERE, '..', '..', 'docs', 'evidence', 'ab-experiment'), 'summary.md');
  fs.mkdirSync(path.dirname(summaryPath), { recursive: true });
  fs.writeFileSync(summaryPath, summarize(valid) + '\n');
  console.log(`evaluated ${dirs.length} run dir(s); summary → ${summaryPath}`);
  for (const m of valid) {
    const r = m.evaluation && m.evaluation.review; const f = m.evaluation && m.evaluation.functional;
    console.log(`- ${m.task_id} ${m.group} run${m.run}: status=${m.status} review=${r ? `${r.verdict}/${r.total_score}` : 'n/a'} completion=${f && f.completion_ratio !== undefined ? f.completion_ratio : 'n/a'}${m.error ? ` error=${String(m.error).slice(0, 100)}` : ''}`);
  }
}
if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exitCode = 1; });
module.exports = { evaluateRun, summarize };
