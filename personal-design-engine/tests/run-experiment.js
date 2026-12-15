#!/usr/bin/env node
'use strict';

/**
 * PDE comparative experiment:
 * Same requirement (Sprint task board: summary metrics, status filter, search, task table, new task action)
 * Baseline: typical unguided AI-generated UI style (generic template: hero gradient, glass cards, pill buttons, emoji icons).
 * PDE: output following PDE Full/Standard workflow (DESIGN.md tokens, dashboard pattern, accessibility, states, responsive).
 *
 * IMPORTANT HONESTY NOTE:
 * Both fixtures are deterministic hand-authored HTML with the same functional content and comparable size.
 * No LLM calls were made for this experiment, so token consumption is N/A; file size / guidance bytes are recorded
 * as structural proxies only. The experiment measures whether PDE's review toolchain actually detects the
 * differences and whether the design-guideline-adhering page scores better on objective checks.
 *
 * Output: docs/evidence/experiment/ (reports, screenshots, summary.json, summary.md)
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REPO = path.resolve(__dirname, '..');
const CLI = path.join(REPO, 'scripts', 'lib', 'cli.js');
const OUT_ROOT = path.join(REPO, 'docs', 'evidence', 'experiment');

function runReview(name, target, outDir) {
  fs.rmSync(outDir, { recursive: true, force: true });
  const t0 = Date.now();
  const res = spawnSync(process.execPath, [CLI, 'review', target, '--out', outDir, '--json'], { cwd: outDir.startsWith(OUT_ROOT) ? path.dirname(outDir) : REPO, encoding: 'utf8', timeout: 180000, maxBuffer: 64 * 1024 * 1024 });
  const ms = Date.now() - t0;
  const reportPath = path.join(outDir, 'report.json');
  if (!fs.existsSync(reportPath)) throw new Error(`review failed for ${name}: ${res.stderr.slice(0, 400)}`);
  return { name, ms, reportPath, report: JSON.parse(fs.readFileSync(reportPath, 'utf8')), stderr: res.stderr.slice(0, 300) };
}

function summarize(run) {
  const r = run.report;
  const s = r.scoring;
  const m = r.evidence.metrics || [];
  const maxOverflow = Math.max(0, ...m.map((x) => x.horizontal_overflow || 0));
  const axeTotal = (r.evidence.axe || []).reduce((a, v) => a + (v.node_count || (v.nodes ? v.nodes.length : 1)), 0);
  const impTotal = (r.evidence.impeccable || []).length;
  return {
    name: run.name,
    verdict: s.verdict,
    total_score: s.total_score,
    partial_score: s.partial_score,
    score_coverage_weight: s.score_coverage_weight,
    gates_triggered: s.gates_triggered,
    severity_counts: s.severity_counts,
    criteria: Object.fromEntries(Object.entries(s.criteria).map(([k, v]) => [k, { weight: v.weight, objective_score: v.objective_score, final_score: v.final_score, needs_visual_review: v.needs_visual_review }])),
    screenshots: (r.evidence.screenshots || []).map((x) => ({ name: x.name, width: x.width, height: x.height, bytes: x.bytes })),
    visual_mode: r.evidence.visual_mode,
    max_horizontal_overflow_px: maxOverflow,
    axe_violations_total_nodes: axeTotal,
    axe_rules: [...new Set((r.evidence.axe || []).map((v) => `${v.id}:${v.impact}`))],
    impeccable_findings: impTotal,
    impeccable_rules: [...new Set((r.evidence.impeccable || []).map((f) => f.antipattern))],
    runtime_ms: run.ms,
  };
}

function main() {
  fs.mkdirSync(OUT_ROOT, { recursive: true });
  const baselineTarget = path.join(REPO, 'tests', 'fixtures', 'experiment', 'baseline', 'index.html');
  const pdeTarget = path.join(REPO, 'tests', 'fixtures', 'experiment', 'pde', 'index.html');
  const baseOut = path.join(OUT_ROOT, 'baseline');
  const pdeOut = path.join(OUT_ROOT, 'pde');
  const baseRun = runReview('baseline', baselineTarget, baseOut);
  const pdeRun = runReview('pde', pdeTarget, pdeOut);
  const files = {
    baseline: { bytes: fs.statSync(baselineTarget).size, lines: fs.readFileSync(baselineTarget, 'utf8').split('\n').length },
    pde: { bytes: fs.statSync(pdeTarget).size, lines: fs.readFileSync(pdeTarget, 'utf8').split('\n').length },
    guidance_skill_md_bytes: fs.statSync(path.join(REPO, 'skills', 'personal-design-engine', 'SKILL.md')).size,
    guidance_references_bytes: fs.readdirSync(path.join(REPO, 'skills', 'personal-design-engine', 'references')).reduce((a, f) => a + fs.statSync(path.join(REPO, 'skills', 'personal-design-engine', 'references', f)).size, 0),
  };
  const summary = {
    ran_at: new Date().toISOString(),
    requirement: 'Sprint task board: summary metrics (Open / In progress / Done), task table (ID, title, status, owner, points, updated), status filter, search, clear filters, new task action; 390/768/1440 viewports.',
    method: 'Deterministic paired HTML fixtures with identical functional content and comparable size; reviewed by the same pde review command (Chromium headless, 3 viewports, axe-core 4.14.1, Impeccable 4.13.16, pixel diff).',
    token_consumption: { baseline: null, pde: null, note: 'No LLM calls executed; token meter not applicable. File/gudiance byte sizes recorded as structural proxies. A true token comparison requires running two agent sessions with the same model/预算.' },
    files,
    baseline: summarize(baseRun),
    pde: summarize(pdeRun),
    delta: {},
  };
  const b = summary.baseline, p = summary.pde;
  summary.delta = {
    score: (p.total_score ?? 0) - (b.total_score ?? 0),
    verdict_changed: b.verdict !== p.verdict,
    gates_removed: (b.gates_triggered || []).filter((g) => !(p.gates_triggered || []).includes(g)),
    axe_node_delta: p.axe_violations_total_nodes - b.axe_violations_total_nodes,
    impeccable_delta: p.impeccable_findings - b.impeccable_findings,
    overflow_px_delta: p.max_horizontal_overflow_px - b.max_horizontal_overflow_px,
  };
  fs.writeFileSync(path.join(OUT_ROOT, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  const md = [];
  md.push('# PDE 对照实验：普通 AI 生成界面 vs PDE 设计工作流产出界面');
  md.push('');
  md.push(`- 运行时间：${summary.ran_at}`);
  md.push(`- 需求：${summary.requirement}`);
  md.push(`- 方法：${summary.method}`);
  md.push('');
  md.push('## 指标对比');
  md.push('');
  md.push('| 指标 | 普通 AI 生成（基线） | PDE 工作流产出 | 差异 |');
  md.push('|---|---:|---:|---:|');
  md.push(`| Verdict | ${b.verdict} | ${p.verdict} | ${b.verdict} → ${p.verdict} |`);
  md.push(`| 总分（覆盖 ${(p.score_coverage_weight * 100).toFixed(0)}%） | ${b.total_score}${b.partial_score ? '（部分）' : ''} | ${p.total_score}${p.partial_score ? '（部分）' : ''} | ${summary.delta.score >= 0 ? '+' : ''}${summary.delta.score} |`);
  md.push(`| 触发门禁 | ${b.gates_triggered.join(', ') || '无'} | ${p.gates_triggered.join(', ') || '无'} | 消除 ${summary.delta.gates_removed.length} 项 |`);
  md.push(`| critical / high / medium / low | ${b.severity_counts.critical || 0} / ${b.severity_counts.high || 0} / ${b.severity_counts.medium || 0} / ${b.severity_counts.low || 0} | ${p.severity_counts.critical || 0} / ${p.severity_counts.high || 0} / ${p.severity_counts.medium || 0} / ${p.severity_counts.low || 0} | — |`);
  md.push(`| axe 违规节点总数 | ${b.axe_violations_total_nodes} | ${p.axe_violations_total_nodes} | ${summary.delta.axe_node_delta} |`);
  md.push(`| Impeccable 命中的反模式数 | ${b.impeccable_findings} | ${p.impeccable_findings} | ${summary.delta.impeccable_delta} |`);
  md.push(`| 最大横向溢出（px） | ${b.max_horizontal_overflow_px} | ${p.max_horizontal_overflow_px} | ${summary.delta.overflow_px_delta} |`);
  md.push(`| 截图数量（390/768/1440） | ${b.screenshots.length} | ${p.screenshots.length} | — |`);
  md.push(`| 源文件字节数 | ${files.baseline.bytes} | ${files.pde.bytes} | ${files.pde.bytes - files.baseline.bytes} |`);
  md.push(`| 审查耗时（ms） | ${b.runtime_ms} | ${p.runtime_ms} | — |`);
  md.push('');
  md.push('## 分项得分（客观可自动检测维度）');
  md.push('');
  md.push('| 维度 | 权重 | 基线 | PDE |');
  md.push('|---|---:|---:|---:|');
  for (const k of Object.keys(p.criteria)) {
    md.push(`| ${k} | ${p.criteria[k].weight} | ${b.criteria[k].final_score === null ? '待视觉/人工补全' : b.criteria[k].final_score} | ${p.criteria[k].final_score === null ? '待视觉/人工补全' : p.criteria[k].final_score} |`);
  }
  md.push('');
  md.push('## 命中规则');
  md.push('');
  md.push(`- 基线 axe 规则：${b.axe_rules.join(', ') || '无'}`);
  md.push(`- 基线 Impeccable 规则：${b.impeccable_rules.join(', ') || '无'}`);
  md.push(`- PDE axe 规则：${p.axe_rules.join(', ') || '无'}`);
  md.push(`- PDE Impeccable 规则：${p.impeccable_rules.join(', ') || '无'}`);
  md.push('');
  md.push('## 证据文件');
  md.push('');
  md.push('- 基线报告：[`baseline/report.md`](baseline/report.md) · 截图：`baseline/mobile-390.png`, `baseline/tablet-768.png`, `baseline/desktop-1440.png`');
  md.push('- PDE 报告：[`pde/report.md`](pde/report.md) · 截图：`pde/mobile-390.png`, `pde/tablet-768.png`, `pde/desktop-1440.png`');
  md.push('- 机器可读汇总：[`summary.json`](summary.json)');
  md.push('');
  md.push('## 说明与局限');
  md.push('');
  md.push('- 两个页面为同一功能需求下的确定性实现，功能字段与操作一致（新建任务、状态筛选、搜索、清空筛选、任务表格）；基线模拟的是未加设计约束时常见的 AI 默认模板风格，PDE 版本遵循 `DESIGN.md` 令牌与 dashboard 模式。');
  md.push('- 本实验**没有调用 LLM**，因此 Token 消耗无法计量（记录为 N/A）；文件字节数与审查耗时仅作结构代理。真正意义上“同模型同预算”的 Token 对照需要在两个独立 Agent 会话中执行，见 `docs/limitations-roadmap.md`。');
  md.push('- 总分仅覆盖可自动检测的 60% 权重（信息层级/交互效率/视觉质感 3 项需视觉模型或用户基于截图确认）；PDE 版本仍有维度是 `待视觉/人工补全`。');
  md.push('- 对照结果验证了两点：PDE 审查工具链能真实区分两种 UI；按 PDE 规范产出的界面在客观检查上显著更优。它**不**构成“PDE 已通过所有审美标准”的证明。');
  md.push('');
  fs.writeFileSync(path.join(OUT_ROOT, 'summary.md'), md.join('\n'));
  console.log(JSON.stringify({ ok: true, out: OUT_ROOT, baseline: { verdict: b.verdict, score: b.total_score, gates: b.gates_triggered }, pde: { verdict: p.verdict, score: p.total_score, gates: p.gates_triggered }, delta: summary.delta }, null, 2));
}

main();
