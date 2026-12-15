'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');

const CRITERIA = [
  'visual_consistency', 'information_hierarchy', 'space_and_layout', 'interaction_efficiency',
  'typography', 'visual_craft', 'responsive_and_edge_states', 'accessibility',
];

const CRITERIA_LABELS = {
  visual_consistency: '视觉一致性',
  information_hierarchy: '信息层级',
  space_and_layout: '空间与布局',
  interaction_efficiency: '交互效率',
  typography: '字体与排版',
  visual_craft: '视觉质感',
  responsive_and_edge_states: '响应式及边界状态',
  accessibility: '可访问性',
};

function runImpeccableDetect(target) {
  const cli = path.join(u.pdeHome(), 'vendor', 'toolchain', 'node_modules', 'impeccable', 'cli', 'bin', 'cli.js');
  if (!fs.existsSync(cli)) return { ok: false, degraded: true, findings: [], reason: 'impeccable cli missing' };
  const res = u.run(process.execPath, [cli, 'detect', target, '--json'], { timeout: 60000 });
  let findings = [];
  try {
    const parsed = JSON.parse(res.stdout || '[]');
    if (Array.isArray(parsed)) findings = parsed;
  } catch { /* fall through */ }
  return { ok: res.ok || res.status === 2, degraded: false, findings, exit: res.status, stderr: (res.stderr || '').slice(0, 400) };
}

function runDesignMdLint(file) {
  const cli = path.join(u.pdeHome(), 'vendor', 'toolchain', 'node_modules', '@google', 'design.md', 'dist', 'index.js');
  if (!fs.existsSync(cli)) return { ok: false, degraded: true, reason: 'design.md cli missing' };
  if (!file || !fs.existsSync(file)) return { ok: false, degraded: true, reason: `DESIGN.md not found: ${file}` };
  const res = u.run(process.execPath, [cli, 'lint', file], { timeout: 30000 });
  let data = null;
  try { data = JSON.parse(res.stdout || 'null'); } catch { data = null; }
  return { ok: res.ok, degraded: false, file, summary: data && data.summary ? data.summary : null, findings: data && data.findings ? data.findings : [], stdout: res.stdout, stderr: (res.stderr || '').slice(0, 400) };
}

function weightsFor(productType, projectConfig) {
  const defaults = cfg.loadDefaults();
  const base = { ...(defaults.review.weights || {}) };
  const inferred = (defaults.review.inferred_weights_by_product_type || {})[productType];
  const merged = inferred ? { ...base, ...inferred } : base;
  const override = projectConfig && projectConfig.review && projectConfig.review.weights;
  const final = override ? { ...merged, ...override } : merged;
  const sum = Object.values(final).reduce((a, b) => a + b, 0) || 1;
  return { weights: final, normalized: Object.fromEntries(Object.entries(final).map(([k, v]) => [k, Number((v / sum).toFixed(4))])) };
}

const SEVERITY_PENALTY = { critical: 35, high: 22, medium: 10, low: 4, info: 0 };
const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

// Criteria that can be scored from deterministic checks alone.
// Subjective-only criteria (information_hierarchy, interaction_efficiency, visual_craft)
// have no entry and stay null until a vision model or user supplies evidence-backed review.
const OBJECTIVE_CRITERION_CHECKS = {
  visual_consistency: [
    'gradient-text', 'purple-gradient', 'glassmorphism', 'pill-radius', 'emoji-as-icon',
    'overused-font', 'side-tab', 'border-accent-on-rounded', 'flat-type-hierarchy',
    'ai-color-palette', 'marketing-buzzword', 'cramped-padding', 'gradient-text-overuse',
  ],
  typography: [
    'tiny-text', 'undersized-ui-text', 'heading-skip', 'skipped-heading',
    'flat-type-hierarchy', 'overused-font', 'marketing-buzzword',
  ],
  space_and_layout: [
    'horizontal-overflow', 'cramped-padding', 'overflow-clipped', 'overlapping-elements',
  ],
  responsive_and_edge_states: [
    'horizontal-overflow', 'console-errors', 'page-errors', 'missing-viewport-meta', 'images-without-dimensions',
  ],
  accessibility: [
    'axe-critical', 'axe-serious', 'axe-moderate', 'axe-minor',
    'images-missing-alt', 'image-alt', 'controls-without-accessible-name', 'button-name',
    'inputs-without-label', 'tiny-targets', 'tiny-text', 'heading-skip', 'heading-order',
  ],
};

function scoreFromFindings(objectiveFindings, visualFindings, userScores) {
  // Deduplicate by finding id, keeping the most severe occurrence (viewport repeats don't stack).
  const byId = new Map();
  for (const f of objectiveFindings) {
    const key = f.id || f.check;
    if (!key || f.severity === 'info') continue;
    const prev = byId.get(key);
    if (!prev || (SEVERITY_ORDER[f.severity] ?? 9) < (SEVERITY_ORDER[prev.severity] ?? 9)) byId.set(key, f);
  }
  const visual = [];
  const vSeen = new Set();
  for (const f of visualFindings || []) {
    if (f.rejected || !f.evidence || !f.evidence.screenshot) continue;
    const key = `${f.criterion || 'general'}:${f.id || f.title}`;
    if (vSeen.has(key)) continue;
    vSeen.add(key);
    visual.push(f);
  }
  const objective = {};
  for (const [criterion, ids] of Object.entries(OBJECTIVE_CRITERION_CHECKS)) {
    let penalty = 0;
    let matched = false;
    for (const f of byId.values()) {
      const id = f.id || f.check;
      if (!ids.includes(id)) continue;
      matched = true;
      penalty += SEVERITY_PENALTY[f.severity] || 0;
    }
    objective[criterion] = Math.max(0, 100 - penalty);
    if (!matched) objective[criterion] = 100;
  }
  return { objective, visual, user: userScores || null };
}

function buildReport({ runId, reviewedAt, project, target, mode, result, impeccable, designLint, baselineDiff, productType, projectConfig, weightsInfo, visualFindings, userScores, notes }) {
  const objective = [];
  const add = (f) => objective.push(f);
  const sel = (id, severity, category, title, message, evidence) => add({ id, severity, category, title, message, evidence: evidence || null, source: 'objective' });

  if (!result || result.degraded) {
    sel('degraded-visual', 'high', 'process', '真实浏览器截图不可用', (result && result.reason) || '视觉测试能力不可用，已执行静态降级检查', null);
  }
  if (result && typeof result.http_status === 'number' && (result.http_status < 200 || result.http_status >= 400)) {
    sel('http-error-status', 'high', 'runtime', `目标返回 HTTP ${result.http_status}`, `页面加载返回非成功状态码 ${result.http_status}，审查对象可能是错误页而非目标 UI`, { http_status: result.http_status, target: result.target });
  }
  if (result && result.console_errors && result.console_errors.length) sel('console-errors', 'medium', 'runtime', '控制台错误', `${result.console_errors.length} console error(s)`, result.console_errors.slice(0, 5));
  if (result && result.page_errors && result.page_errors.length) sel('page-errors', 'high', 'runtime', '页面运行时异常', `${result.page_errors.length} page error(s)`, result.page_errors.slice(0, 5));

  const axeViolationIds = new Set();
  for (const v of (result && result.axe) || []) {
    const id = `axe-${v.impact || 'minor'}`;
    if (axeViolationIds.has(`${v.id}-${v.viewport}`)) continue;
    axeViolationIds.add(`${v.id}-${v.viewport}`);
    const sev = v.impact === 'critical' ? 'critical' : v.impact === 'serious' ? 'high' : v.impact === 'moderate' ? 'medium' : 'low';
    sel(id, sev, 'accessibility', `axe: ${v.help}`, `${v.id} @ ${v.viewport} (${v.node_count || (v.nodes ? v.nodes.length : 0)} node(s))`, { rule: v.id, viewport: v.viewport, nodes: v.nodes || [], helpUrl: v.helpUrl });
  }
  for (const m of (result && result.metrics) || []) {
    if (m.horizontal_overflow > 1) sel('horizontal-overflow', 'high', 'layout', `横向溢出 @ ${m.viewport}`, `页面宽度 ${m.document.width}px，超出视口 ${m.horizontal_overflow}px`, m.overflowing_elements);
    if (m.heading_skips !== -1) sel('heading-skip', 'medium', 'accessibility', `标题层级跳跃 @ ${m.viewport}`, '存在 hN → hN+2 及以上的跳级', m.headings);
    if (m.images_total > 0 && m.images_missing_alt > 0) sel('images-missing-alt', 'medium', 'accessibility', `图片缺少 alt @ ${m.viewport}`, `${m.images_missing_alt}/${m.images_total} 张图片缺少 alt`, null);
    if (m.controls_without_accessible_name && m.controls_without_accessible_name.length) sel('controls-without-accessible-name', 'high', 'accessibility', `交互控件缺少可访问名称 @ ${m.viewport}`, `${m.controls_without_accessible_name.length} 个控件无文本/aria-label/title`, m.controls_without_accessible_name.slice(0, 5));
    if (m.inputs_without_label > 0) sel('inputs-without-label', 'high', 'accessibility', `表单控件缺少标签 @ ${m.viewport}`, `${m.inputs_without_label} 个输入控件没有关联 label/aria-label`, null);
    if (m.tiny_targets && m.tiny_targets.length) sel('tiny-targets', 'medium', 'interaction', `触控目标过小 @ ${m.viewport}`, `${m.tiny_targets.length} 个可交互元素小于 32x32 CSS px`, m.tiny_targets.slice(0, 8));
    if (m.images_without_dimensions > 0) sel('images-without-dimensions', 'low', 'performance', `图片未声明宽高 @ ${m.viewport}`, `${m.images_without_dimensions} 张图片缺 width/height，存在 CLS 风险`, null);
    if (m.tiny_text_count > 0) sel('tiny-text', 'low', 'typography', `过小文字 @ ${m.viewport}`, `${m.tiny_text_count} 个文本叶节点 font-size < 11px`, null);
  }
  for (const f of (impeccable && impeccable.findings) || []) {
    const sev = f.severity === 'error' ? 'high' : f.severity === 'warning' ? 'medium' : 'low';
    sel(f.antipattern, sev, 'ai-antipattern', f.name || f.antipattern, f.description || '', { file: f.file, line: f.line, snippet: f.snippet });
  }
  for (const f of (result && result.static_findings) || []) {
    if (objective.some((o) => o.id === f.check)) continue;
    sel(f.check, f.severity === 'high' ? 'high' : f.severity === 'medium' ? 'medium' : 'low', 'static', f.message, f.detail || '', null);
  }
  if (result && result.degraded && !(result.screenshots || []).length) {
    add({ id: 'no-visual-evidence', severity: 'medium', category: 'process', title: '无真实截图证据（已静态降级）', message: `未产生运行时截图：${(result && result.reason) || '浏览器不可用'}。已将 HTML 静态检查作为降级证据，视觉相关维度待人工/视觉模型确认。`, evidence: { mode: result.mode || 'static_checks_only' }, source: 'objective' });
  }

  // Visual findings require evidence (screenshots)
  const vf = [];
  for (const f of visualFindings || []) {
    if (!f.evidence || !f.evidence.screenshot) { vf.push({ ...f, rejected: true, reject_reason: 'visual finding without screenshot evidence' }); continue; }
    vf.push({ ...f, source: f.source || 'visual_model' });
  }
  if (baselineDiff && baselineDiff.ok) {
    for (const c of baselineDiff.comparisons || []) {
      if (c.status === 'changed' || c.status === 'size-changed') {
        vf.push({ id: `visual-diff-${c.file}`, severity: 'info', category: 'visual_regression', title: `截图与基线存在差异：${c.file}`, message: `diff ratio ${c.diff_ratio}`, evidence: { diff_path: c.diff_path, baseline_dir: baselineDiff.baseline_dir }, source: 'pixel_diff' });
      }
    }
  }

  const objectiveScores = scoreFromFindings(objective, vf, userScores);
  const weights = weightsInfo.weights;
  const normalized = weightsInfo.normalized;
  // Score each criterion: objective sub-score when derivable; evidence-backed visual
  // findings can reduce it further; user scores override; otherwise null (pending).
  const criterionScores = {};
  for (const c of CRITERIA) {
    const objRaw = objectiveScores.objective[c];
    const obj = objRaw !== undefined ? objRaw : null;
    const visualForCrit = objectiveScores.visual.filter((f) => f.criterion === c);
    const hasVisual = visualForCrit.length > 0;
    const hasUser = !!(userScores && typeof userScores[c] === 'number');
    let score = obj;
    if (hasVisual) {
      const vPenalty = visualForCrit.reduce((a, f) => a + (SEVERITY_PENALTY[f.severity] || 0), 0);
      score = Math.max(0, (score === null ? 100 : score) - vPenalty);
    }
    if (hasUser) score = userScores[c];
    criterionScores[c] = {
      weight: weights[c],
      normalized_weight: normalized[c],
      objective_score: obj !== null ? Number(obj.toFixed(1)) : null,
      final_score: score !== null ? Number(score.toFixed(1)) : null,
      evidence_backed_visual: hasVisual,
      user_confirmed: hasUser,
      needs_visual_review: !hasVisual && !hasUser,
    };
  }
  const scoredCriteria = CRITERIA.filter((c) => criterionScores[c].final_score !== null);
  const coveredWeight = scoredCriteria.reduce((a, c) => a + normalized[c], 0);
  const total = coveredWeight > 0
    ? Math.round(scoredCriteria.reduce((a, c) => a + criterionScores[c].final_score * normalized[c], 0) / coveredWeight)
    : null;

  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of [...objective.filter((x) => x.severity !== 'info'), ...vf.filter((x) => !x.rejected)]) counts[f.severity] = (counts[f.severity] || 0) + 1;

  const defaults = cfg.loadDefaults();
  const gatesTriggered = [];
  const gateCfg = (defaults.review && defaults.review.gates) || {};
  if (gateCfg.fail_on_critical_accessibility && objective.some((f) => f.category === 'accessibility' && f.severity === 'critical')) gatesTriggered.push('critical-accessibility');
  if (objective.some((f) => f.id === 'horizontal-overflow' && f.severity === 'high')) gatesTriggered.push('horizontal-overflow');
  if (gateCfg.fail_on_console_errors && objective.some((f) => f.id === 'console-errors')) gatesTriggered.push('console-errors');
  if (gateCfg.fail_on_screenshot_baseline_mismatch && baselineDiff && baselineDiff.ok && (baselineDiff.comparisons || []).some((c) => c.status === 'changed' || c.status === 'size-changed')) gatesTriggered.push('screenshot-baseline-mismatch');

  const qualityTarget = (defaults.engine && defaults.engine.quality_target) || 85;
  const coverage = Number(coveredWeight.toFixed(3));
  let verdict;
  if (total === null) verdict = 'incomplete';
  else if (gatesTriggered.length || counts.critical > 0) verdict = 'fail';
  else if (counts.high > 0 || total < qualityTarget) verdict = 'needs_work';
  else if (coverage < 0.999) verdict = 'needs_visual_review';
  else if (counts.medium > 0) verdict = 'pass_with_notes';
  else verdict = 'pass';

  const actionable = [...objective, ...vf.filter((x) => !x.rejected)]
    .filter((f) => ['critical', 'high', 'medium', 'low'].includes(f.severity))
    .sort((a, b) => ({ critical: 0, high: 1, medium: 2, low: 3 }[a.severity] - { critical: 0, high: 1, medium: 2, low: 3 }[b.severity]));

  return {
    schema_version: 1,
    run_id: runId || `run-${u.timestamp()}`,
    reviewed_at: reviewedAt || u.isoNow(),
    project: project || null,
    product_type: productType || 'unknown',
    target: target || null,
    mode: mode || 'auto',
    scoring: {
      max_total: 100,
      quality_target: qualityTarget,
      total_score: total,
      partial_score: coveredWeight < 0.999,
      score_coverage_weight: coverage,
      complete: coveredWeight >= 0.999,
      criteria: criterionScores,
      weights_used: weights,
      verdict,
      gates_triggered: gatesTriggered,
      severity_counts: counts,
      disclaimer: '总分是基于可验证证据的启发式建议值，不是客观设计认证；未覆盖的视觉主观项必须由具备视觉能力的模型或用户基于截图确认。',
    },
    visual_review: { required: true, evidence_backed_findings: vf.filter((x) => !x.rejected), rejected_findings: vf.filter((x) => x.rejected) },
    findings: actionable,
    evidence: {
      screenshots: (result && result.screenshots) || [],
      metrics: (result && result.metrics) || [],
      axe: (result && result.axe) || [],
      impeccable: (impeccable && impeccable.findings) || [],
      design_md_lint: designLint && designLint.summary ? { file: designLint.file, ...designLint.summary, findings: (designLint.findings || []).slice(0, 20) } : null,
      baseline_diff: baselineDiff && baselineDiff.ok ? baselineDiff.comparisons : null,
      visual_mode: result ? result.mode : 'none',
      http_status: result && typeof result.http_status === 'number' ? result.http_status : null,
      browser: result ? result.browser || null : null,
    },
    notes: notes || '',
  };
}

function renderMarkdown(report) {
  const s = report.scoring;
  const lines = [];
  lines.push(`# 设计质量审查报告 — ${report.project || report.target || 'unknown'}`);
  lines.push('');
  lines.push(`- 运行 ID：\`${report.run_id}\``);
  lines.push(`- 审查时间：${report.reviewed_at}`);
  lines.push(`- 产品类型：${report.product_type}`);
  lines.push(`- 目标：${report.target || 'n/a'}`);
  lines.push(`- 视觉采集方式：\`${report.evidence.visual_mode}\``);
  lines.push(`- 质量目标：${s.quality_target} / 100（建议目标，非设计认证）`);
  lines.push('');
  lines.push(`## 结论：**${s.verdict}**（${s.total_score === null ? 'N/A' : `${s.total_score} / 100${s.partial_score ? '，部分评分' : ''}`}，覆盖 ${(s.score_coverage_weight * 100).toFixed(1)}%）`);
  lines.push('');
  if (s.verdict === 'needs_visual_review') lines.push('> 客观检查未发现阻断问题，但仍有主观维度待视觉模型或用户基于截图确认；请补充 `--visual-findings` 或人工结论后再判定 pass。');
  lines.push('');
  if (s.gates_triggered.length) lines.push(`> ⛔ 触发非补偿性门禁：${s.gates_triggered.join(', ')}（总分不能抵消）`);
  lines.push(`> ${s.disclaimer}`);
  lines.push('');
  lines.push('## 评分明细');
  lines.push('');
  lines.push('| 维度 | 权重 | 客观分 | 最终分 | 需视觉审查 |');
  lines.push('|---|---:|---:|---:|---|');
  for (const [k, v] of Object.entries(s.criteria)) {
    lines.push(`| ${CRITERIA_LABELS[k] || k} | ${v.weight} | ${v.objective_score === null ? '—' : v.objective_score} | ${v.final_score === null ? '待视觉/人工补全' : v.final_score} | ${v.needs_visual_review ? '是' : '否'} |`);
  }
  lines.push('');
  lines.push(`评分覆盖权重：${(s.score_coverage_weight * 100).toFixed(1)}%；问题计数：critical ${s.severity_counts.critical || 0} / high ${s.severity_counts.high || 0} / medium ${s.severity_counts.medium || 0} / low ${s.severity_counts.low || 0}`);
  lines.push('');
  lines.push('## 问题清单（按严重程度）');
  lines.push('');
  if (!report.findings.length) lines.push('_未发现可操作问题。_');
  for (const f of report.findings) {
    lines.push(`### [${f.severity.toUpperCase()}] ${f.title}`);
    lines.push('');
    lines.push(`- 类别：${f.category} · 检查项：\`${f.id}\` · 来源：${f.source}`);
    if (f.message) lines.push(`- 说明：${f.message}`);
    if (f.evidence) lines.push(`- 证据：\`\`\`json\n${JSON.stringify(f.evidence, null, 2).slice(0, 800)}\n\`\`\``);
    lines.push('');
  }
  if (report.evidence.screenshots.length) {
    lines.push('## 截图证据');
    lines.push('');
    for (const sh of report.evidence.screenshots) lines.push(`- [${sh.name}](${sh.path}) (${sh.width}x${sh.height}, ${sh.bytes} bytes)`);
    lines.push('');
  }
  if (report.evidence.axe && report.evidence.axe.length) {
    lines.push('## 可访问性（axe-core）摘要');
    lines.push('');
    const grouped = {};
    for (const v of report.evidence.axe) { grouped[v.id] = grouped[v.id] || { id: v.id, impact: v.impact, help: v.help, count: 0 }; grouped[v.id].count += (v.node_count || (v.nodes ? v.nodes.length : 1)); }
    for (const g of Object.values(grouped)) lines.push(`- **${g.impact}** · ${g.id} — ${g.help}（${g.count} 个节点）`);
    lines.push('');
  }
  if (report.evidence.design_md_lint) {
    lines.push('## DESIGN.md 规范校验');
    lines.push('');
    lines.push(`- 文件：\`${report.evidence.design_md_lint.file}\``);
    lines.push(`- errors: ${report.evidence.design_md_lint.errors} · warnings: ${report.evidence.design_md_lint.warnings} · infos: ${report.evidence.design_md_lint.infos}`);
    lines.push('');
  }
  if (report.visual_review.rejected_findings.length) {
    lines.push('## 被拒绝的主观发现（缺少截图证据）');
    lines.push('');
    for (const r of report.visual_review.rejected_findings) lines.push(`- ${r.title || r.id}: ${r.reject_reason}`);
    lines.push('');
  }
  lines.push('## 修复轮次');
  lines.push('');
  lines.push('- [ ] 第 1 轮：修复 critical/high → 重新截图 → 重新验收');
  lines.push('- [ ] 第 2 轮（如需要）');
  lines.push('- [ ] 第 3 轮（默认上限）');
  lines.push('');
  return lines.join('\n');
}

module.exports = { CRITERIA, CRITERIA_LABELS, runImpeccableDetect, runDesignMdLint, weightsFor, scoreFromFindings, buildReport, renderMarkdown };
