'use strict';

/**
 * Project persistent memory, stage gates, and cross-model handoff.
 * Authoritative project state: <project>/.devengine/state.yaml (single file, avoids conflicting status copies).
 * OpenSpec owns openspec/specs + openspec/changes. PDE owns DESIGN.md + .pde/.
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');
const pde = require('./pde');
const openspec = require('./openspec');
const scanner = require('./scanner');

const PHASES = ['idea', 'discovery', 'definition', 'business-flow', 'design', 'architecture', 'planning', 'implementation', 'quality', 'release', 'feedback'];
const PHASE_LABELS = {
  idea: 'Phase 0 Idea 想法', discovery: 'Phase 1 Discovery 产品探索', definition: 'Phase 2 Definition 产品定义',
  'business-flow': 'Phase 3 Business Flow 业务流程', design: 'Phase 4 Design (PDE)', architecture: 'Phase 5 Architecture',
  planning: 'Phase 6 Planning', implementation: 'Phase 7 Implementation', quality: 'Phase 8 Quality',
  release: 'Phase 9 Release', feedback: 'Phase 10 Feedback',
};

const GATES = {
  G0: { name: '价值与需求验证', required: ['problem', 'target_users', 'value_hypothesis', 'alternatives', 'exit_criteria'], scope: ['explore', 'full'] },
  G1: { name: '产品范围和 MVP 确认', required: ['mvp_in_scope', 'out_of_scope', 'success_metrics'], scope: ['standard', 'full'] },
  G2: { name: '核心业务流程和交互方案确认', required: ['user_flows', 'interaction_plan'], scope: ['full'] },
  G3: { name: '关键技术风险和架构确认', required: ['architecture_decision', 'key_risks', 'poc_or_rationale'], scope: ['full', 'rescue'] },
  G4: { name: '研发任务与验收标准准备完成', required: ['tasks', 'acceptance_criteria'], scope: ['standard', 'full', 'rescue'] },
  G5: { name: '功能及工程质量验收', required: ['tests_or_checks', 'review_result', 'no_blocking_issues'], scope: ['quick', 'standard', 'full', 'rescue'] },
  G6: { name: '发布准备完成', required: ['release_checklist', 'version_and_changelog', 'rollback_plan'], scope: ['full'] },
  G7: { name: '实际反馈与复盘', required: ['actual_feedback', 'metrics', 'lessons'], scope: ['full'] },
};

function gateStatus(root) {
  const state = cfg.loadState(root);
  const out = {};
  for (const [id, def] of Object.entries(GATES)) {
    const record = state.stage_gates ? state.stage_gates[id] : null;
    let status = record && typeof record === 'object' ? record.status : (record || 'pending');
    out[id] = { id, name: def.name, status, scope: def.scope, required_evidence: def.required, evidence: record && record.evidence ? record.evidence : [], note: record && record.note ? record.note : '' };
  }
  return out;
}

function setGate(root, id, status, { evidence, note } = {}) {
  if (!GATES[id]) throw new Error(`unknown gate: ${id} (use ${Object.keys(GATES).join(', ')})`);
  if (!['pending', 'passed', 'blocked', 'skipped'].includes(status)) throw new Error('gate status must be pending|passed|blocked|skipped');
  const state = cfg.loadState(root);
  state.stage_gates = state.stage_gates || {};
  const prev = state.stage_gates[id];
  state.stage_gates[id] = {
    status,
    evidence: Array.isArray(evidence) ? evidence : (evidence ? [evidence] : (prev && prev.evidence) || []),
    note: note || '',
    decided_at: u.isoNow(),
    previous_status: prev && typeof prev === 'object' ? prev.status : prev || 'pending',
  };
  if (status === 'blocked') {
    state.blockers = state.blockers || [];
    const b = { gate: id, note: note || 'gate blocked', since: u.isoNow() };
    if (!state.blockers.some((x) => x.gate === id)) state.blockers.push(b);
  } else if (status === 'passed' || status === 'skipped') {
    state.blockers = (state.blockers || []).filter((x) => x.gate !== id);
  }
  cfg.saveState(root, state);
  return state.stage_gates[id];
}

function setPhase(root, phase, { next_action, note } = {}) {
  if (!PHASES.includes(phase)) throw new Error(`unknown phase: ${phase} (use ${PHASES.join('|')})`);
  const state = cfg.loadState(root);
  state.phase = phase;
  if (next_action !== undefined) state.next_action = next_action;
  if (note) { state.decisions = state.decisions || []; state.decisions.push({ at: u.isoNow(), type: 'phase-note', phase, note }); }
  cfg.saveState(root, state);
  return state;
}

function addIssue(root, kind, text, opts = {}) {
  if (!['known_issues', 'risks', 'blockers'].includes(kind)) throw new Error('kind must be known_issues|risks|blockers');
  const state = cfg.loadState(root);
  state[kind] = state[kind] || [];
  const id = `${kind[0].toUpperCase()}${(state[kind].length + 1).toString().padStart(3, '0')}`;
  const entry = { id, text, severity: opts.severity || 'medium', gate: opts.gate || null, created_at: u.isoNow(), status: 'open' };
  state[kind].push(entry);
  cfg.saveState(root, state);
  return entry;
}

function recordTask(root, { id, title, status, note }) {
  if (!id || !['done', 'in_progress', 'todo', 'blocked'].includes(status)) throw new Error('usage: task <id> --status done|in_progress|todo|blocked [--title ..] [--note ..]');
  const state = cfg.loadState(root);
  state.completed_tasks = state.completed_tasks || [];
  state.in_progress = state.in_progress || null;
  const idx = state.completed_tasks.findIndex((t) => t.id === id);
  const entry = { id, title: title || (idx >= 0 ? state.completed_tasks[idx].title : id), status, note: note || '', updated_at: u.isoNow() };
  if (status === 'done') {
    if (idx >= 0) state.completed_tasks[idx] = entry; else state.completed_tasks.push(entry);
    if (state.in_progress && state.in_progress.id === id) state.in_progress = null;
  } else if (status === 'in_progress') {
    state.in_progress = entry;
    if (idx < 0) state.completed_tasks.push({ ...entry, status: 'in_progress' });
  } else {
    if (idx >= 0) state.completed_tasks[idx] = entry; else state.completed_tasks.push(entry);
  }
  cfg.saveState(root, state);
  return entry;
}

function updateState(root, patch) {
  const state = cfg.loadState(root);
  const allowed = ['mode', 'phase', 'current_version', 'next_action', 'current_change', 'last_review', 'last_test', 'mode_reason'];
  for (const k of allowed) if (patch[k] !== undefined) state[k] = patch[k];
  if (patch.blind_spots) state.blind_spots = patch.blind_spots;
  cfg.saveState(root, state);
  return state;
}

function checkStaleness(root, state) {
  const out = [];
  if (!state.updated_at) out.push('state.yaml has never been updated');
  else {
    const days = (Date.now() - new Date(state.updated_at).getTime()) / 86400000;
    if (days > 14) out.push(`state.yaml not updated for ${days.toFixed(0)} days`);
  }
  if (!state.next_action) out.push('next_action is empty');
  if (state.mode === 'standard' || state.mode === 'full') {
    if (state.phase === 'implementation' && !state.in_progress) out.push('phase=implementation but no in_progress task recorded');
    if (state.phase === 'quality' && !state.last_review) out.push('phase=quality but no last_review recorded');
  }
  const review = state.last_review;
  if (review && review.ran_at) {
    const days = (Date.now() - new Date(review.ran_at).getTime()) / 86400000;
    if (days > 7) out.push(`last_review is ${days.toFixed(0)} days old`);
  }
  if (Array.isArray(state.blind_spots) && state.blind_spots.length) out.push('state has blind_spots recorded (missing commands/tools) — verify manually');
  return out;
}

function buildResume(root, opts = {}) {
  const state = cfg.loadState(root);
  const projectCfg = cfg.loadProjectConfig(root) || {};
  const scan = scanner.scanRepo(root);
  const cls = scanner.classifyProject(scan);
  const gates = gateStatus(root);
  const backlog = cfg.loadBacklog(root);
  const osVersion = openspec.version();
  const changeId = state.current_change || projectCfg.active_change || null;
  let change = changeId ? openspec.readChangeSummary(root, changeId) : null;
  let openspecStatus = null;
  if (openspec.available() && openspec.projectHasOpenspec(root) && changeId) {
    const r = openspec.status(root, changeId);
    if (r.ok && r.parsed) openspecStatus = r.parsed;
  }
  const stale = checkStaleness(root, state);
  const done = (state.completed_tasks || []).filter((t) => t.status === 'done');
  const remaining = (state.completed_tasks || []).filter((t) => t.status !== 'done');

  // Tiered context (progressive loading): level 0/1 overview, then detail sections on demand.
  const resume = {
    schema_version: 1,
    generated_at: u.isoNow(),
    project: { name: projectCfg.name || scan.name, root, state_classification: cls.project_state, stack: scan.framework, description: projectCfg.description || '' },
    context_tiers: {
      tier1_global_rules: path.join(u.devHome(), 'skills', 'personal-development-engine', 'SKILL.md'),
      tier2_project_overview: 'this file: project, mode, phase, version scope, gates summary',
      tier3_current_stage_task: 'phase, in_progress, next_action, current change/tasks',
      tier4_task_tech_detail: 'architecture.md, relevant ADR, change design.md, code files (load on demand)',
      tier5_history: '.devengine/decisions/, openspec/changes/archive/, docs/planning/BACKLOG.md (load only if needed)',
    },
    mode: { current: state.mode || projectCfg.default_mode || 'standard', reason: state.mode_reason || '', user_override: projectCfg.mode_override || null },
    phase: { current: state.phase || 'idea', label: PHASE_LABELS[state.phase] || state.phase },
    current_version: state.current_version || { name: 'v0.1', goal: '', in_scope: [], optional: [], out_of_scope: [], definition_of_done: [] },
    gates: Object.fromEntries(Object.entries(gates).map(([k, g]) => [k, { name: g.name, status: g.status, note: g.note, evidence: g.evidence }])),
    confirmed_requirements: {
      backend: 'openspec',
      backend_available: openspec.available(),
      backend_version: osVersion,
      specs: scan.openspec_specs || [],
      current_change: changeId,
      change_summary: change,
      change_tasks: change && change.present['tasks.md'] ? { checked: change.present['tasks.md'].checked, unchecked: change.present['tasks.md'].unchecked } : null,
      openspec_status: openspecStatus,
    },
    architecture: {
      source: 'docs/architecture/ARCHITECTURE.md + .devengine/decisions/ (ADR)',
      architecture_doc: scan.docs['docs/architecture/ARCHITECTURE.md'] || null,
      adr_count: fs.existsSync(path.join(root, 'docs', 'architecture', 'adr')) ? fs.readdirSync(path.join(root, 'docs', 'architecture', 'adr')).filter((f) => f.endsWith('.md')).length : 0,
      recent_decisions: (state.decisions || []).slice(-5),
    },
    design: pde.routeView(root),
    completed_tasks: done.slice(-20),
    remaining_tasks: remaining,
    in_progress: state.in_progress || null,
    known_issues: (state.known_issues || []).filter((i) => i.status !== 'closed'),
    risks: (state.risks || []).filter((r) => r.status !== 'closed'),
    blockers: (state.blockers || []).filter((b) => b.status !== 'closed'),
    recent_test: state.last_test || null,
    last_review: state.last_review ? { verdict: state.last_review.verdict, total_score: state.last_review.total_score, coverage: state.last_review.coverage, ran_at: state.last_review.ran_at, report: state.last_review.report || null, triggers: state.last_review.triggers || [] } : null,
    scope: {
      backlog_counts: (cfg.loadBacklog(root).items || []).reduce((acc, it) => { acc[it.bucket] = (acc[it.bucket] || 0) + 1; return acc; }, {}),
      open_change_requests: (state.change_requests || []).filter((c) => c.status === 'proposed' || c.status === 'deferred').map((c) => ({ id: c.id, title: c.title, status: c.status, impact: c.impact ? c.impact.overall : null })),
    },
    next_action: state.next_action || '',
    warnings: stale,
  };
  return resume;
}

function writeHandoffFile(root, resume) {
  const file = path.join(root, '.devengine', 'handoff.yaml');
  u.writeYaml(file, resume);
  return file;
}

const HANDOFF_BEGIN = '<!-- DEVENGINE:HANDOFF:BEGIN -->';
const HANDOFF_END = '<!-- DEVENGINE:HANDOFF:END -->';

function renderHandoffBlock(resume) {
  const lines = [
    HANDOFF_BEGIN,
    `## DevEngine 交接快照（自动生成于 ${resume.generated_at}，勿手工编辑）`,
    `- 项目：${resume.project.name} · 当前模式：${resume.mode.current}${resume.mode.reason ? `（${resume.mode.reason}）` : ''}`,
    `- 当前阶段：${resume.phase.current}${resume.phase.label ? ` · ${resume.phase.label}` : ''}`,
    `- 当前版本：${resume.current_version.name || 'n/a'}${resume.current_version.goal ? ` — ${resume.current_version.goal}` : ''}`,
    `- 版本必须项：${(resume.current_version.in_scope || []).length} · 可选：${(resume.current_version.optional || []).length} · 明确不做：${(resume.current_version.out_of_scope || []).length}`,
    `- 阶段门禁：${Object.entries(resume.gates).map(([k, g]) => `${k}=${g.status}`).join(' ')}`,
    `- 规范后端：${resume.confirmed_requirements.backend}${resume.confirmed_requirements.backend_version ? ` v${resume.confirmed_requirements.backend_version}` : ''} · 当前 change：${resume.confirmed_requirements.current_change || '无'}`,
    `- 设计子系统：${resume.design.available ? `PDE v${resume.design.version}（设计规范：${resume.design.design_spec || '未找到'}）` : 'PDE 不可用 → 使用项目 DESIGN.md 降级'}`,
    `- 进行中任务：${resume.in_progress ? `${resume.in_progress.id} ${resume.in_progress.title}` : '无'}`,
    `- 阻塞项：${resume.blockers.length ? resume.blockers.map((b) => (b.text || b.note || b.gate)).join('; ') : '无'} · 已知问题：${resume.known_issues.length}`,
    `- 最近测试/审查：${resume.last_review ? `${resume.last_review.verdict} ${resume.last_review.total_score ?? ''}（覆盖 ${resume.last_review.coverage ?? '?'}）` : (resume.recent_test ? resume.recent_test.summary || 'recorded' : '无记录')}`,
    `- 下一步：${resume.next_action || '未设置（请先确认）'}`,
    resume.warnings.length ? `- 注意：${resume.warnings.join('；')}` : null,
    '详细交接：`.devengine/handoff.yaml`；权威状态：`.devengine/state.yaml`；需求/任务：OpenSpec 管理。',
    HANDOFF_END,
  ].filter(Boolean);
  return lines.join('\n');
}

function upsertHandoffBlock(root, resume) {
  const file = path.join(root, 'AGENTS.md');
  let existing = u.readText(file, '');
  const block = renderHandoffBlock(resume);
  const s = existing.indexOf(HANDOFF_BEGIN);
  const e = existing.indexOf(HANDOFF_END);
  let next;
  if (s !== -1 && e !== -1 && e > s) next = `${existing.slice(0, s)}${block}${existing.slice(e + HANDOFF_END.length)}`;
  else next = `${existing ? `${existing.replace(/\s+$/, '')}\n\n` : ''}${block}\n`;
  if (next !== existing) u.atomicWrite(file, next);
  return { file, changed: next !== existing };
}

function quickScan(root) {
  const scan = scanner.scanRepo(root);
  return { root, name: scan.name, framework: scan.framework, docs: Object.keys(scan.docs), openspec: !!scan.docs.openspec_config, has_git: scan.has_git, design: scan.design.available };
}

module.exports = { PHASES, PHASE_LABELS, GATES, gateStatus, setGate, setPhase, addIssue, recordTask, updateState, buildResume, writeHandoffFile, upsertHandoffBlock, renderHandoffBlock, checkStaleness, quickScan };
