'use strict';

/**
 * DevEngine mode router: explore | quick | standard | full | rescue | skip.
 * Design is delegated to PDE; this router decides software-development process depth only.
 */

const pde = require('./pde');

const UI_WORDS = ['ui', 'ux', '界面', '页面', '前端', '样式', '色彩', '配色', '排版', '字体', '间距', '组件', 'dashboard', '仪表盘', '设计系统', 'design system', '视觉', '视觉审查', '响应式', '布局', '美化', '交互', '交互设计', '导航', '弹窗', '表单', '按钮', '卡片', '主题', '暗色模式', '主题色', 'wireframe', 'prototype', '原型', 'figma', 'landing page', '官网', '落地页', '移动端界面', '桌面软件界面', 'frontend design', 'visual review', 'redesign', '界面重构'];
const CODE_WORDS = ['实现', '开发', '写一个', '编写', '修复', 'bug', '报错', '异常', '重构', '新增', '添加功能', '支持', '功能', '接口', 'api', '后端', '前端', '脚本', '测试', '部署', '发布', '上线', '架构', '设计数据库', '建表', '迁移', '优化性能', 'implement', 'build', 'fix', 'refactor', 'feature', 'develop', 'deploy', 'release', 'add ', 'create'];
const EXPLORE_WORDS = ['有个想法', '有一个想法', '新想法', '想法', '点子', 'idea', '可行性', '值不值得', '值得做吗', '要不要做', '能不能做', '可以做吗', '调研', '研究一下', '探索', 'explore', 'poc', '概念验证', '评估一下这个', '先不写代码', '别写代码', '不要编码', '只是聊聊'];
const RESCUE_WORDS = ['接手', '遗留', '历史项目', '老项目', '缺少文档', '没有文档', '无文档', '代码混乱', '维护不动', '看不懂', '改不动', '长期停滞', '停滞', 'legacy', 'take over', 'rescue', '接手一个'];
const FULL_WORDS = ['新项目', '新产品', '从零', '全新产品', '完整系统', '整套', '整站', '重构整个', '重新设计整个', '大规模重构', '核心业务系统', '创业产品', 'mvp 产品', 'mvp产品', 'new product', 'from scratch', 'greenfield'];
const QUICK_WORDS = ['修复', '修一下', '小bug', '小 bug', 'bug', '报错', '小改', '微调', '调整一下', '改一下', '改个', '单个', '局部', '错别字', 'typo', '改文案', '颜色', '样式', '间距', '小功能', '加个字段', 'hotfix', 'quick fix', 'small change', 'one-line'];
const SKIP_WORDS = ['什么是', '是什么', '解释一下', '区别是什么', '有什么区别', '怎么写一个示例', '给我一个示例', '举个例子', '科普', '原理', '怎么理解', '如何理解', '对比一下', '技术咨询', '知识问答', 'what is', 'explain ', 'example of', 'difference between', 'how does', 'quiz', '面试题'];

function hasAny(text, words) { return words.filter((w) => text.includes(w)); }

function detectUi(text, cwd) {
  // Combine PDE's parser (authoritative when available) with DevEngine's own UI vocabulary,
  // because PDE's keyword list is tuned for design requests and can miss small UI-fix wording
  // such as "登录页/按钮/颜色". Union keeps UI delegation reliable without touching PDE.
  const hits = hasAny(text.toLowerCase(), UI_WORDS);
  const p = pde.available() ? pde.parseTask(text, cwd) : null;
  if (p && p.ok && p.parsed) {
    return {
      is_ui: !!p.parsed.is_ui_task || hits.length > 0,
      via: hits.length > 0 && !p.parsed.is_ui_task ? 'pde+fallback-union' : 'pde',
      hits, pde_mode: p.parsed.mode || null, pde_product_type: p.parsed.product_type || null,
    };
  }
  return { is_ui: hits.length > 0, via: 'fallback', hits, pde_mode: null };
}

function route(text, opts = {}) {
  const input = String(text || '');
  const t = input.toLowerCase();
  const explicit = opts.mode || opts.explicitMode || null;
  const validModes = ['explore', 'quick', 'standard', 'full', 'rescue', 'skip'];
  if (explicit && !validModes.includes(explicit)) throw new Error(`invalid mode: ${explicit}`);

  const ui = detectUi(t, opts.cwd);
  const exploreHits = hasAny(t, EXPLORE_WORDS);
  const rescueHits = hasAny(t, RESCUE_WORDS);
  const fullHits = hasAny(t, FULL_WORDS);
  const quickHits = hasAny(t, QUICK_WORDS);
  const codeHits = hasAny(t, CODE_WORDS);
  const skipHits = hasAny(t, SKIP_WORDS);

  let mode; const reasons = [];
  if (explicit) {
    mode = explicit; reasons.push(`user explicitly requested ${explicit} mode`);
  } else if (exploreHits.length) {
    mode = 'explore'; reasons.push(`idea/exploration signals: ${exploreHits.slice(0, 3).join(', ')}`);
  } else if (rescueHits.length) {
    mode = 'rescue'; reasons.push(`takeover/legacy signals: ${rescueHits.slice(0, 3).join(', ')}`);
  } else if (skipHits.length && !fullHits.length && !rescueHits.length && codeHits.length <= 1) {
    mode = 'skip'; reasons.push(`pure knowledge/consultation question: ${skipHits.slice(0, 2).join(', ')}`);
  } else if (fullHits.length) {
    mode = 'full'; reasons.push(`new product / whole-system signals: ${fullHits.slice(0, 3).join(', ')}`);
  } else if (ui.is_ui && quickHits.length && !fullHits.length) {
    mode = 'quick'; reasons.push('localized UI change (short path, delegated to PDE Quick)');
  } else if (quickHits.length && !fullHits.length) {
    mode = 'quick'; reasons.push(`small localized change signals: ${quickHits.slice(0, 3).join(', ')}`);
  } else if (codeHits.length || ui.is_ui) {
    mode = 'standard'; reasons.push(ui.is_ui ? 'UI/feature work → Standard (PDE handles design subsystem)' : `feature/change work: ${codeHits.slice(0, 3).join(', ')}`);
  } else {
    mode = 'skip'; reasons.push('no development or UI task signals; answer directly without process');
  }

  const pipeline = modePipeline(mode, ui.is_ui);
  const gates = modeGates(mode);
  return {
    input, mode, reasons,
    explicit_override: explicit || null,
    is_ui: ui.is_ui, ui_detection: ui,
    delegate_design_to_pde: ui.is_ui && mode !== 'skip',
    pipeline, gates,
    process_notes: processNotes(mode),
    code_signals: codeHits, explore_signals: exploreHits, rescue_signals: rescueHits, full_signals: fullHits, quick_signals: quickHits, skip_signals: skipHits,
  };
}

function modePipeline(mode, isUi) {
  const design = isUi ? ['Design (PDE: Quick|Standard|Full)'] : [];
  switch (mode) {
    case 'skip': return ['Answer directly (no process, no docs)'];
    case 'explore': return ['Phase 0 Idea', 'Phase 1 Discovery (time-boxed PoC, exit condition)'];
    case 'quick': return ['Scope check (修改范围)', 'Implementation', 'Necessary test', 'Update state', ...design];
    case 'standard': return ['Light Definition (需求规范)', 'PDE design if UI', 'Architecture/design note', 'Planning (tasks)', 'Implementation (tests first)', 'Quality review', 'Acceptance', ...design];
    case 'rescue': return ['Reverse-engineer existing code & capabilities', 'Assess tech debt & risks', 'Restore runnable baseline', 'Rebuild minimal specs/ADR', 'Pick deliverable goal', 'Incremental improvement plan', ...design];
    case 'full': return ['Phase 0 Idea', 'Phase 1 Discovery', 'Phase 2 Definition', 'Phase 3 Business Flow', 'Phase 4 Design (PDE)', 'Phase 5 Architecture + ADR', 'Phase 6 Planning', 'Phase 7 Implementation', 'Phase 8 Quality', 'Phase 9 Release', 'Phase 10 Feedback', ...(isUi ? [] : [])];
    default: return [];
  }
}

function modeGates(mode) {
  if (mode === 'quick') return ['G5 (scope + necessary verification)'];
  if (mode === 'standard') return ['G1 (scope)', 'G4 (acceptance ready)', 'G5 (quality acceptance)'];
  if (mode === 'full') return ['G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7'];
  if (mode === 'rescue') return ['G3 (baseline architecture assessed)', 'G4 (delivery goal + acceptance)', 'G5 (incremental quality acceptance)'];
  if (mode === 'explore') return ['G0 (go / clarify / stop decision)'];
  return [];
}

function processNotes(mode) {
  switch (mode) {
    case 'skip': return 'Do not load workflows or write docs; only answer the question.';
    case 'explore': return 'Time-box exploration and record exit criteria; PoC code is isolated and never assumed to be production code. Do not start formal development until the user decides to proceed.';
    case 'quick': return 'State the exact modification scope, make the minimal change, run necessary tests; no PRD/architecture docs required.';
    case 'standard': return 'Write a concise change spec (OpenSpec change), technical note, task list, implement with tests, review and verify. Do not expand scope.';
    case 'rescue': return 'Never rewrite from scratch by default. Reverse-engineer, restore a runnable baseline, capture minimal specs/decisions, then deliver incrementally.';
    case 'full': return 'Run the 11-phase lifecycle with stage gates; require user confirmation for major direction/scope/irreversible/production/permission decisions only.';
    default: return '';
  }
}

module.exports = { route, detectUi, validModes: ['explore', 'quick', 'standard', 'full', 'rescue', 'skip'] };
