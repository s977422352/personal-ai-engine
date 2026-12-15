#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');
const skillLib = require('./skill');
const adapters = require('./adapters');
const knowledge = require('./knowledge');
const projectLib = require('./project');
const visualLib = require('./visual');
const reviewLib = require('./review');

const VERSION = u.readText(path.join(u.pdeHome(), 'VERSION'), '0.0.0').trim();

function cmdHelp() {
  const lines = [
    `${u.paint('bold', 'Personal Design Engine (PDE)')} v${VERSION}`,
    '',
    'Usage: pde <command> [options]',
    '',
    'Commands:',
    '  init [dir]          初始化项目级 PDE 配置与设计资产（不复制全局知识库）',
    '  doctor              检查引擎健康度、依赖、Agent 适配器与浏览器能力',
    '  status [dir]        显示全局引擎状态与当前项目状态',
    '  list [knowledge|refs|skills|workflows|preferences|adapters]  列出资产',
    '  sync                将 Skill 同步到已安装/已注册 Agent 的全局发现路径（config/local.yaml adapters.disabled 可机器级停用）',
    '  parse               解析需求并给出工作流模式/产品类型/阈值建议',
    '  search <query>      检索本地设计知识（UI UX Pro Max / 参考规范 / 本地知识库）',
    '  review [target]     对 URL/HTML 文件执行截图、axe、Impeccable、DESIGN.md 校验并输出评分报告',
    '  baseline            保存/列出/更新项目 UI 截图基线（更新需 --approve）',
    '  learn ...           个人审美偏好多维护（add/list/confirm/reject/remove/export/preferences）',
    '  update ...          更新检查/应用/回滚（默认不自动升级）',
    '  rollback            回滚到指定或上一个版本备份',
    '  uninstall           卸载全局 Agent 注册与适配器（需 --yes，不删除引擎仓库）',
    '  validate-skill      校验 Skill 格式（快速自检）',
    '  workflow <name>     输出指定工作流说明',
    '  help                显示此帮助',
    '  version             显示版本',
    '',
    'Global flags: --json  machine readable output; --no-color',
  ];
  u.print(lines.join('\n'));
}

function requireOpts() { return u.parseArgs(process.argv.slice(2)); }

function cmdVersion() { u.print(VERSION); }

// ---------- init ----------
function cmdInit(opts) {
  const root = path.resolve(opts._[1] || process.cwd());
  const productType = opts.flags['product-type'] || 'auto';
  const stackFlag = opts.flags.stack || '';
  const frameworkFlag = opts.flags.framework || '';
  const styleFlag = opts.flags.style || '';
  const reviewMode = opts.flags['review-mode'] || 'standard';
  const runCmd = opts.flags['run-command'] || '';
  const testCmd = opts.flags['test-entry'] || '';
  const screenshotsDir = opts.flags['screenshots-dir'] || '.pde/screenshots';
  const template = opts.flags.template || '';
  const force = !!opts.flags.force;
  u.ensureDir(root);

  const pdeDir = path.join(root, '.pde');
  const configPath = path.join(pdeDir, 'config.yaml');
  if (fs.existsSync(configPath) && !force) {
    u.warn(`项目已初始化：${configPath}（如需覆盖请加 --force）`);
  }
  const scan = projectLib.scanProject(root, { productType });
  const inferredType = typeof productType === 'string' && productType !== 'auto' ? productType : projectLib.inferProductType(scan);
  const existing = cfg.loadProjectConfig(root) || {};
  const next = {
    pde_version: VERSION,
    initialized_at: existing.initialized_at || u.isoNow(),
    updated_at: u.isoNow(),
    product_type: productType !== 'auto' ? productType : (existing.product_type || 'auto'),
    resolved_product_type: inferredType,
    stack: {
      type: scan.stack.type,
      framework: frameworkFlag ? String(frameworkFlag).split(',').map((s) => s.trim()) : (existing.stack && existing.stack.framework) || scan.stack.framework,
      ui_library: scan.stack.ui_library,
      styling: scan.stack.styling,
      desktop: scan.stack.desktop,
      package_manager: scan.stack.package_manager,
    },
    design_spec: existing.design_spec || (fs.existsSync(path.join(root, 'DESIGN.md')) ? 'DESIGN.md' : '.pde/DESIGN.md'),
    design_reference: template || existing.design_reference || 'vercel',
    design_style: styleFlag || existing.design_style || 'match-project',
    review: {
      mode: reviewMode,
      quality_target: 85,
      ...(existing.review || {}),
    },
    run_command: runCmd || existing.run_command || (scan.stack.run_commands[0] ? scan.stack.run_commands[0].command : ''),
    test_entries: testCmd ? String(testCmd).split(',').map((s) => s.trim()) : existing.test_entries || scan.test_entries,
    screenshots_dir: screenshotsDir,
    preference_overrides: 'preferences.yaml',
    preference_overrides_ready: false,
  };
  cfg.saveProjectConfig(root, next);

  // Preferences template (project-level overrides; no personal data copied in)
  const prefPath = path.join(pdeDir, 'preferences.yaml');
  if (!fs.existsSync(prefPath)) {
    u.writeYaml(prefPath, {
      schema_version: 1,
      note: '项目级偏好覆盖；仅覆盖全局审美偏好的子集，不修改全局档案。',
      overrides: [],
    });
  }
  // DESIGN.md from template or referenced design-pack (structure only, provenance retained)
  const designMd = path.join(root, 'DESIGN.md');
  if (!fs.existsSync(designMd)) {
    let content = '';
    if (opts.flags['from-file']) {
      content = u.readText(path.resolve(String(opts.flags['from-file'])), '');
    } else if (template && template !== 'none') {
      const ref = knowledge.resolveDesignReference(template);
      if (ref) content = u.readText(ref.path, '');
    }
    if (!content) {
      content = u.renderTemplate(u.readText(path.join(u.pdeHome(), 'templates', 'DESIGN.md'), ''), { ...u.templateVars(), PROJECT_NAME: path.basename(root), PRODUCT_TYPE: inferredType, STACK_SUMMARY: scan.stack.framework.join(', ') || scan.stack.type });
    }
    u.atomicWrite(designMd, content);
  }
  // quick decisions / reviews / screenshots
  u.ensureDir(path.join(pdeDir, 'reviews'));
  u.ensureDir(path.join(pdeDir, 'decisions'));
  u.ensureDir(path.join(root, screenshotsDir));
  // Initial decision record
  u.writeJson(path.join(pdeDir, 'decisions', '0001-init.json'), {
    at: u.isoNow(), type: 'init', pde_version: VERSION, product_type: inferredType, stack: next.stack, template: template || null,
  });

  if (opts.flags.json) {
    process.stdout.write(JSON.stringify({ ok: true, root, config: configPath, design_md: designMd, scan: projectLib.safeProjectScanText({ ...scan, product_type: inferredType }) }, null, 2) + '\n');
    return;
  }
  u.ok(`项目已初始化：${root}`);
  u.print(`  配置：${path.relative(root, configPath)}`);
  u.print(`  设计规范：${path.relative(root, designMd)}`);
  u.print(`  识别产品类型：${inferredType}`);
  u.print(`  技术栈：${next.stack.framework.join(', ') || next.stack.type}`);
  u.print('提示：未初始化的项目也能被全局 Agent 发现；init 仅用于沉淀项目特有设计资产与可复现配置。');
}

// ---------- doctor ----------
function checksResult() {
  const checks = [];
  const add = (name, status, detail) => checks.push({ name, status, detail });
  // 1 skill validation
  const sv = skillLib.validateSkill(adapters.skillSourceDir());
  add('skill-frontmatter', sv.valid ? 'pass' : 'fail', `${sv.findings.filter((f) => f.severity === 'error').length} error(s), ${sv.findings.filter((f) => f.severity === 'warning').length} warning(s)`);
  // 2 required files
  const required = ['VERSION', 'CHANGELOG.md', 'README.md', 'AGENTS.md', 'config/defaults.yaml', 'skills/personal-design-engine/SKILL.md', 'vendor/ui-ux-pro-max/scripts/search.py', 'vendor/toolchain/node_modules/impeccable/cli/bin/cli.js', 'vendor/toolchain/node_modules/@google/design.md/dist/index.js', 'vendor/toolchain/node_modules/playwright-core/package.json'];
  const missing = required.filter((r) => !fs.existsSync(path.join(u.pdeHome(), r)));
  add('core-files', missing.length ? 'fail' : 'pass', missing.length ? `missing: ${missing.join(', ')}` : `${required.length} required files present`);
  // 3 dependency lock
  const lockPath = path.join(u.pdeHome(), 'config', 'dependency-lock.json');
  const lock = u.readJson(lockPath, null);
  const lockOk = !!(lock && Array.isArray(lock.dependencies) && lock.dependencies.length > 0);
  add('dependency-lock', lockOk ? 'pass' : 'warn', lockOk ? `${lock.dependencies.length} dependencies locked` : 'config/dependency-lock.json missing or empty');
  // 4 offline knowledge
  const py = u.commandExists('python3') || u.commandExists('python') || u.commandExists('py');
  add('knowledge-ui-ux-pro-max', fs.existsSync(knowledge.vendorSearchScript()) ? (py ? 'pass' : 'warn') : 'fail', fs.existsSync(knowledge.vendorSearchScript()) ? `vendored v2.15.0${py ? '' : ' (python3 missing: search degraded)'}` : 'vendor/ui-ux-pro-max missing');
  add('knowledge-design-refs', knowledge.listDesignReferences().length > 0 ? 'pass' : 'warn', `${knowledge.listDesignReferences().length} DESIGN.md references`);
  // 5 node version
  const major = Number(process.versions.node.split('.')[0]);
  add('node', major >= 18 ? 'pass' : 'fail', `node ${process.version} (require >=18)`);
  // 6 visual capabilities
  const caps = visualLib.detectCapabilities();
  add('visual-playwright-core', caps.playwright_core ? 'pass' : 'warn', caps.playwright_core ? 'vendored playwright-core 1.66.0' : 'playwright-core missing (degrades)');
  add('visual-browser', caps.browser_executable ? 'pass' : 'warn', caps.browser_executable || 'no Chrome/Chromium found (install Chrome or run npx playwright install chromium)');
  add('visual-axe-core', caps.axe_core ? 'pass' : 'warn', caps.axe_core ? 'vendored axe-core 4.14.1' : 'axe-core missing');
  // 7 toolchain binaries
  const impCli = path.join(u.pdeHome(), 'vendor', 'toolchain', 'node_modules', 'impeccable', 'cli', 'bin', 'cli.js');
  let impVer = 'missing';
  if (fs.existsSync(impCli)) { const r = u.run(process.execPath, [impCli, '--version'], { timeout: 15000 }); impVer = (r.stdout || r.stderr || '').trim().slice(0, 40) || 'unknown'; }
  add('tool-impeccable', impVer === 'missing' ? 'fail' : 'pass', impVer);
  // 8 agent adapters
  const adapterList = adapters.listAdapterDefinitions().map((a) => {
    const det = adapters.detectInstalled(a);
    const disabled = adapters.isAdapterDisabled(a._id);
    const target = adapters.skillTargetDir(a);
    let link = 'absent';
    try { const st = fs.lstatSync(target); link = st.isSymbolicLink() ? 'symlink' : 'dir'; } catch { link = 'absent'; }
    let valid = false;
    try { valid = fs.existsSync(path.join(target, 'SKILL.md')); } catch { valid = false; }
    return { id: a._id, name: a.name, detected: det.detected, discovered: det.detected, link, skill_registered: valid && !disabled, disabled, evidence: det.evidence, note: a.note || '' };
  });
  return { checks, adapters: adapterList, capabilities: caps };
}

function cmdDoctor(opts) {
  const res = checksResult();
  const failing = res.checks.filter((c) => c.status === 'fail');
  if (opts.flags.json) {
    process.stdout.write(JSON.stringify({ ok: failing.length === 0, version: VERSION, engine_home: u.pdeHome(), state_dir: u.stateDir(), checked_at: u.isoNow(), ...res }, null, 2) + '\n');
    process.exitCode = failing.length ? 1 : 0;
    return;
  }
  u.print(`${u.paint('bold', 'PDE Doctor')} v${VERSION} · ${u.pdeHome()}`);
  for (const c of res.checks) {
    const icon = c.status === 'pass' ? u.paint('green', '✔') : c.status === 'warn' ? u.paint('yellow', '!') : u.paint('red', '✘');
    u.print(`  ${icon} ${c.name}: ${c.detail}`);
  }
  u.print('');
  u.print(u.paint('bold', 'Agent 适配器状态：'));
  for (const a of res.adapters) {
    const tag = a.disabled ? u.paint('dim', 'disabled') : (a.detected ? u.paint('green', 'detected') : u.paint('dim', 'not installed'));
    const skillText = a.disabled ? '已停用（config/local.yaml adapters.disabled）' : (a.skill_registered ? a.link : '未注册');
    u.print(`  - ${a.id}: ${tag} · skill=${skillText}${a.note ? ` (${a.note})` : ''}`);
  }
  u.print('');
  u.print(failing.length ? u.paint('red', `${failing.length} 项失败`) : u.paint('green', '核心检查全部通过（警告项为可选/降级能力）'));
  process.exitCode = failing.length ? 1 : 0;
}

// ---------- status ----------
function cmdStatus(opts) {
  const pr = cfg.findProjectRoot();
  const scan = projectLib.scanProject(pr.root);
  const data = {
    version: VERSION,
    home: u.pdeHome(),
    state_dir: u.stateDir(),
    initialized: pr.configured,
    project: pr.root,
    product_type: projectLib.inferProductType(scan),
    stack: scan.stack,
    design_spec: scan.design_spec,
    tests: scan.test_entries,
    preferences: (cfg.loadTasteStore().preferences || []).length,
    adapters: adapters.listAdapterDefinitions().map((a) => {
      const det = adapters.detectInstalled(a);
      const disabled = adapters.isAdapterDisabled(a._id);
      const target = adapters.skillTargetDir(a);
      let installed = false; try { installed = fs.existsSync(path.join(target, 'SKILL.md')); } catch { /* ignore */ }
      return { id: a._id, detected: det.detected, disabled, skill_registered: installed && !disabled, target };
    }),
  };
  if (opts.flags.json) { process.stdout.write(JSON.stringify(data, null, 2) + '\n'); return; }
  u.print(`${u.paint('bold', 'PDE')} v${VERSION}`);
  u.print(`全局仓库：${data.home}`);
  u.print(`当前项目：${data.project}${data.initialized ? ' （已初始化）' : ' （未初始化，可随时 pde init）'}`);
  u.print(`产品类型：${data.product_type} · 技术栈：${data.stack.framework.join(', ') || data.stack.type}`);
  u.print(`设计规范：${data.design_spec || '未找到（可使用 pde init 创建 DESIGN.md）'}`);
  const reg = data.adapters.filter((a) => a.skill_registered).map((a) => a.id);
  const det = data.adapters.filter((a) => a.detected).map((a) => a.id);
  u.print(`已注册 Skill 的客户端：${reg.join(', ') || '无'}`);
  u.print(`检测到的客户端：${det.join(', ') || '无'}`);
  u.print(`个人偏好条目：${data.preferences}`);
}

// ---------- list ----------
function cmdList(opts) {
  const what = opts._[1] || 'overview';
  let items = [];
  if (what === 'knowledge') {
    const root = path.join(u.pdeHome(), 'knowledge');
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else items.push(path.relative(u.pdeHome(), p)); });
    walk(root);
  } else if (what === 'refs') items = knowledge.listDesignReferences();
  else if (what === 'skills') items = adapters.listAdapterDefinitions().map((a) => ({ id: a._id, target: adapters.skillTargetDir(a), detected: adapters.detectInstalled(a).detected, disabled: adapters.isAdapterDisabled(a._id) }));
  else if (what === 'workflows') items = fs.readdirSync(path.join(u.pdeHome(), 'workflows')).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
  else if (what === 'preferences') items = cfg.loadTasteStore().preferences || [];
  else if (what === 'adapters') items = adapters.listAdapterDefinitions().map((a) => ({ id: a._id, name: a.name, target: a.skill_target, instructions: a.global_instructions || null, detected: adapters.detectInstalled(a).detected, disabled: adapters.isAdapterDisabled(a._id) }));
  else if (what === 'templates') items = fs.readdirSync(path.join(u.pdeHome(), 'templates'));
  else if (what === 'overview') items = { knowledge: 'knowledge', refs: 'references (134)', skills: 'agent adapters', workflows: 'workflows', preferences: 'personal taste', adapters: 'adapters', templates: 'templates' };
  if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, type: what, items }, null, 2) + '\n'); return; }
  if (typeof items === 'object' && !Array.isArray(items)) {
    for (const [k, v] of Object.entries(items)) u.print(`  ${k}: pde list ${k === 'refs' ? 'refs' : k === 'skills' || k === 'adapters' ? 'adapters' : k}`);
    return;
  }
  if (!Array.isArray(items) || !items.length) { u.warn(`没有找到 ${what} 条目`); return; }
  for (const it of items) {
    if (typeof it === 'string') u.print(it);
    else if (it.id && it.target) u.print(`${it.id}${it.detected ? ' [detected]' : ''} → ${it.target}`);
    else if (it.name && it.target) u.print(`${it.id || it.name} → ${it.target}`);
    else if (it.id && it.category) u.print(`${it.id} · ${it.category} · ${it.status} · ${it.description}`);
    else u.print(JSON.stringify(it));
  }
}

// ---------- parse ----------
const UI_KEYWORDS = [
  'ui', 'ux', '界面', '用户界面', '页面', '前端', '美化', '美化页面', '重构界面', '界面重构', '交互', '组件', 'dashboard', '仪表盘', '设计系统', 'design system',
  '视觉', '视觉审查', 'ui bug', '响应式', '布局', '样式', '配色', '排版', '字体', '图标', 'landing page', 'landing', 'web app', 'frontend', 'visual review',
  'interface', 'redesign', 'css', 'tailwind', '组件库', '弹窗', '表单', '导航栏', '侧边栏', '卡片', '主题', '暗色模式', '深色模式', 'mobile ui', '桌面软件界面',
  '移动端界面', '屏幕', '原型', 'prototype', '移动端', 'h5', 'app 界面', '网页设计', '网页',
];
const NON_UI_KEYWORDS = [
  '算法', '后端', '数据库', 'sql', 'api', '运维', '部署', 'docker', 'kubernetes', 'k8s', 'ci/cd', 'pipeline', 'etl', '数据清洗', '爬虫', '性能优化', '缓存',
  '索引', '服务器', 'shell', 'bash', '脚本', '机器学习', '模型训练', '模型推理', 'prompt', 'token', '日志', '监控', '网络', 'git', '单元测试', '数据结构', '命令行工具',
];
const PRODUCT_HINTS = [
  ['dashboard', ['dashboard', '仪表盘', '后台', 'admin', '管理面板', '数据看板', 'console', '控制台', 'crm', 'erp']],
  ['marketing', ['landing', '官网', '落地页', '营销', '产品页', 'pricing', '定价页', '活动页', '推广']],
  ['desktop', ['桌面', 'electron', 'tauri', 'pywebview', 'pyqt', 'pyside', '桌面软件', '桌面应用', '客户端']],
  ['mobile', ['移动端', 'iphone', 'android', '小程序', 'flutter', 'react native', 'ios', '手机端', 'app']],
  ['developer-tool', ['ide', '编辑器', 'developer tool', '开发者工具', 'cli', '终端', 'terminal']],
  ['docs', ['文档', 'docs', '知识库', 'wiki']],
  ['e-commerce', ['电商', '商城', '购物车', '商品', 'checkout', '结算']],
];

function parseTask(text) {
  const t = String(text || '').toLowerCase();
  const uiHits = UI_KEYWORDS.filter((k) => t.includes(k));
  const nonUiHits = NON_UI_KEYWORDS.filter((k) => t.includes(k));
  let productType = 'web';
  for (const [pt, hints] of PRODUCT_HINTS) if (hints.some((h) => t.includes(h))) { productType = pt; break; }
  const isUi = uiHits.length > 0 && !(nonUiHits.length > 0 && uiHits.length === 0);
  let mode = 'skip';
  if (isUi) {
    const fullHints = ['新项目', '新产品', '整套', '全站', '从零', '重新设计', 'redesign', '整站改版', '重构整个', '全部页面', '设计系统', 'design system', '完整重构', '视觉升级', ' overhaul'];
    const quickHints = ['修复', '调整', '修改', '间距', '颜色', '文字', '字号', '对齐', 'bug', '小改', '微调', '单个组件', '单组件', '按钮', '改一下', 'fix', 'tweak', 'spacing', 'color', 'font'];
    const standardHints = ['新增', '新页面', '页面', '组件库', '表单', '重构', 'dashboard', '仪表盘', '功能界面', '重设计', '改造'];
    if (fullHints.some((k) => t.includes(k))) mode = 'full';
    else if (quickHints.some((k) => t.includes(k)) && !t.includes('新增页面') && !t.includes('新页面')) mode = 'quick';
    else if (standardHints.some((k) => t.includes(k))) mode = 'standard';
    else mode = 'standard';
  }
  const warnings = [];
  if (!isUi && uiHits.length === 0 && nonUiHits.length > 0) warnings.push('非 UI 任务：仅加载最小规则，不加载设计知识库');
  if (isUi && nonUiHits.length > 0) warnings.push('任务同时包含非 UI 内容：仅对 UI 相关部分应用 PDE 流程，不修改业务逻辑与接口契约');
  return { input: text, is_ui_task: isUi, mode, product_type: productType, ui_keywords: uiHits, non_ui_keywords: nonUiHits, warnings };
}

function cmdParse(opts) {
  const text = opts._.slice(1).join(' ') || String(opts.flags.task || '');
  if (!text) { u.fail('请提供需求文本：pde parse "需求描述"'); process.exitCode = 2; return; }
  const res = parseTask(text);
  if (opts.flags.json) { process.stdout.write(JSON.stringify(res, null, 2) + '\n'); return; }
  u.print(`是否 UI 任务：${res.is_ui_task ? '是' : '否'}`);
  u.print(`建议模式：${res.mode}`);
  u.print(`产品类型：${res.product_type}`);
  if (res.ui_keywords.length) u.print(`UI 触发词：${res.ui_keywords.join(', ')}`);
  if (res.non_ui_keywords.length) u.print(`非 UI 关键词：${res.non_ui_keywords.join(', ')}`);
  for (const w of res.warnings) u.warn(w);
}

// ---------- search ----------
function cmdSearch(opts) {
  const args = opts._.slice(1);
  const query = args.join(' ') || String(opts.flags.query || '');
  if (!query) { u.fail('请提供检索词：pde search "developer dashboard"'); process.exitCode = 2; return; }
  const domain = opts.flags.domain || null;
  const stack = opts.flags.stack || null;
  const designSystem = !!opts.flags['design-system'];
  const isJson = !!opts.flags.json;
  if (designSystem || domain || stack) {
    const res = knowledge.searchUIUX(query, { domain, stack, designSystem, projectName: opts.flags['project-name'], format: opts.flags.format || (designSystem ? 'markdown' : undefined), maxResults: opts.flags['max-results'] });
    if (isJson) { process.stdout.write(JSON.stringify({ ok: res.ok, query, domain, stack, design_system: designSystem, degraded: res.degraded, output: res.stdout, error: res.degraded ? res.reason : (res.ok ? null : res.stderr.slice(0, 400)) }, null, 2) + '\n'); return; }
    if (res.degraded) { u.warn(`知识检索降级：${res.reason}`); process.exitCode = 0; return; }
    process.stdout.write(res.stdout);
    if (!res.ok) { u.warn(`ui-ux-pro-max 返回非零：${res.stderr.slice(0, 200)}`); process.exitCode = 1; }
    return;
  }
  const refs = knowledge.searchDesignReferences(query, { maxResults: 5 });
  const local = knowledge.searchLocalKnowledge(query, { limit: 5 });
  const prefs = knowledge.preferencesFor(opts.flags['product-type'] || 'web').slice(0, 10);
  if (isJson) { process.stdout.write(JSON.stringify({ ok: true, query, product_type: opts.flags['product-type'] || 'web', design_references: refs, local_knowledge: local, preferences: prefs.map((p) => ({ id: p.id, category: p.category, status: p.status, description: p.description, confidence: p.confidence })) }, null, 2) + '\n'); return; }
  u.print(u.paint('bold', `参考设计规范（${refs.length}）：`));
  for (const r of refs) u.print(`  - ${r.name}: ${r.description.slice(0, 110)} → ${path.relative(u.pdeHome(), r.path)}`);
  if (!refs.length) u.print('  （无匹配；可尝试 pde list refs）');
  u.print('');
  u.print(u.paint('bold', `本地知识库（${local.length}）：`));
  for (const l of local) u.print(`  - ${l.path} (score ${l.score})`);
  if (!local.length) u.print('  （无匹配）');
  u.print('');
  u.print(u.paint('bold', '适用个人偏好：'));
  if (!prefs.length) u.print('  （暂无；运行 pde learn add 或在对话中确认偏好后写入）');
  for (const p of prefs) u.print(`  - [${p.status}] ${p.id} (${p.category}): ${p.description.slice(0, 100)}`);
}

// ---------- sync ----------
function cmdSync(opts) {
  const state = cfg.loadAdapterState();
  const filter = opts.flags.adapter ? String(opts.flags.adapter).split(',').map((s) => s.trim()) : null;
  const includeUndetected = !!opts.flags.all || !!opts.flags['include-undetected'];
  const methodPref = opts.flags.method || 'auto';
  const ensureInstructions = opts.flags.instructions !== 'false';
  let defs = adapters.listAdapterDefinitions().filter((a) => !filter || filter.includes(a._id));
  const actions = [];
  for (const a of defs) {
    if (adapters.isAdapterDisabled(a._id)) {
      // Machine-local opt-out: actively clean any previously managed registration for this adapter,
      // then report as skipped so later syncs never write back into a disabled client.
      const cleaned = { skill: adapters.uninstallSkillTarget(a, state), instruction_cleaned: false };
      const gi = adapters.globalInstructionsPath(a);
      if (gi && fs.existsSync(gi)) {
        const existing = u.readText(gi, '');
        const next = adapters.removeManagedBlock(existing);
        if (next !== existing) {
          const backup = adapters.backupFile(gi, 'instructions');
          if (next.trim()) u.atomicWrite(gi, next); else u.removePath(gi);
          cleaned.instruction_cleaned = true; cleaned.backup = backup;
        }
      }
      delete state.adapter_targets[a._id]; delete state.instruction_files[a._id];
      actions.push({ adapter: a._id, skipped: true, reason: 'disabled by config/local.yaml adapters.disabled', disabled: true, cleaned });
      continue;
    }
    const det = adapters.detectInstalled(a);
    const isLibraryAdapter = a._id === 'generic';
    if (!det.detected && !includeUndetected) {
      actions.push({ adapter: a._id, skipped: true, reason: 'client not detected (use --include-undetected to force)' });
      continue;
    }
    if (isLibraryAdapter) {
      // generic adapter only provides files in repo; no install outside repo
      actions.push({ adapter: a._id, skipped: true, reason: 'generic adapter lives in repo; reference from project via AGENTS.md' });
      continue;
    }
    const link = adapters.installSkillLink(a, { mode: methodPref });
    if (link.method !== 'skipped') state.adapter_targets[a._id] = { managed: true, method: link.method, target: link.target, updated_at: u.isoNow() };
    let instruction = null;
    const gi = adapters.globalInstructionsPath(a);
    if (ensureInstructions && gi) {
      const existing = u.readText(gi, '');
      let backup = null;
      const next = adapters.replaceManagedBlock(existing, adapters.managedBlock(u.templateVars()));
      if (next !== existing) {
        backup = adapters.backupFile(gi, 'instructions');
        u.atomicWrite(gi, next);
      }
      state.instruction_files[a._id] = { path: gi, managed: true, updated_at: u.isoNow() };
      instruction = { path: gi, changed: next !== existing, backup };
    }
    actions.push({ adapter: a._id, skipped: link.method === 'skipped', reason: link.reason || null, detected: det.detected, skill: link, instruction });
  }
  state.version = state.version || 1;
  state.last_sync = u.isoNow();
  cfg.saveAdapterState(state);
  if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, actions }, null, 2) + '\n'); return; }
  for (const act of actions) {
    if (act.disabled) {
      const cleaned = [];
      if (act.cleaned && act.cleaned.skill && act.cleaned.skill.removed) cleaned.push('skill');
      if (act.cleaned && act.cleaned.instruction_cleaned) cleaned.push('managed block');
      u.print(`- ${act.adapter}: 跳过（${act.reason}）${cleaned.length ? `，已清理 ${cleaned.join(' + ')}` : ''}`);
      continue;
    }
    if (act.skipped && !act.instruction) { u.print(`- ${act.adapter}: 跳过（${act.reason}）`); continue; }
    if (act.skill && act.skill.method === 'skipped') u.warn(`${act.adapter}: skill 未安装（${act.reason}）——未覆盖已有目录`);
    else u.ok(`${act.adapter}: skill → ${act.skill.target} [${act.skill.method}${act.skill.changed ? ', updated' : ', unchanged'}]`);
    if (act.instruction) u.print(`  全局指令：${act.instruction.path}${act.instruction.changed ? ' (已更新托管区块)' : ' (无变化)'}`);
  }
}

// ---------- review ----------
async function runReview(target, opts) {
  const pr = cfg.findProjectRoot();
  const scan = projectLib.scanProject(pr.root);
  const projectConfig = scan.project_config;
  const productType = opts.flags['product-type'] || projectLib.inferProductType(scan);
  const outDir = path.resolve(opts.flags.out || path.join(pr.root, '.pde', 'reviews', `run-${u.timestamp()}`));
  u.ensureDir(outDir);
  const viewports = opts.flags.viewports ? String(opts.flags.viewports).split(',').map((v) => { const [w, h] = v.split('x').map(Number); return { name: `vp-${w}`, width: w || 1280, height: h || 800 }; }) : undefined;
  const shots = await visualLib.screenshotTarget(target, { outDir, viewports, fullPage: opts.flags['full-page'] !== 'false' });
  let impeccable = { ok: false, findings: [], degraded: true, reason: 'skipped' };
  if (!opts.flags['no-impeccable'] && shots.ok && !shots.degraded) {
    impeccable = reviewLib.runImpeccableDetect(shots.target.startsWith('file://') ? require('node:url').fileURLToPath(shots.target) : shots.target);
  } else if (!opts.flags['no-impeccable'] && (shots.static_findings || []).length === 0 && target && fs.existsSync(path.resolve(String(target)))) {
    impeccable = reviewLib.runImpeccableDetect(path.resolve(String(target)));
  }
  const designLint = reviewLib.runDesignMdLint(scan.design_spec);
  let baselineDiff = null;
  if (opts.flags.baseline !== 'false' && shots.screenshots && shots.screenshots.length) {
    const baseDir = path.join(pr.root, '.pde', 'screenshots', 'baseline');
    if (fs.existsSync(baseDir)) {
      baselineDiff = await visualLib.compareScreenshots(outDir, baseDir, path.join(outDir, 'diff'));
      baselineDiff.baseline_dir = baseDir;
    }
  }
  let visualFindings = [];
  let userScores = null;
  if (opts.flags['visual-findings']) {
    const p = path.resolve(String(opts.flags['visual-findings']));
    const data = u.readJson(p, null);
    if (Array.isArray(data)) visualFindings = data;
    else if (data) { visualFindings = data.findings || []; userScores = data.user_scores || null; }
  }
  const weightsInfo = reviewLib.weightsFor(productType, projectConfig);
  const runId = `run-${u.timestamp()}`;
  const report = reviewLib.buildReport({
    runId, reviewedAt: u.isoNow(), project: path.basename(pr.root), target: shots.target || target, mode: projectConfig && projectConfig.review ? projectConfig.review.mode : 'standard', result: shots, impeccable, designLint, baselineDiff, productType, projectConfig, weightsInfo, visualFindings, userScores, notes: opts.flags.notes || '',
  });
  u.writeJson(path.join(outDir, 'report.json'), report);
  u.atomicWrite(path.join(outDir, 'report.md'), reviewLib.renderMarkdown(report));
  return { report, outDir };
}

async function cmdReview(opts) {
  const target = opts._[1] || opts.flags.url || opts.flags.file;
  if (!target) { u.fail('请提供 URL 或 HTML 文件：pde review <url|file>'); process.exitCode = 2; return; }
  const { report, outDir } = await runReview(String(target), opts);
  if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, out_dir: outDir, report: { ...report, markdown: undefined } }, null, 2) + '\n'); return; }
  u.print(u.paint('bold', `审查完成：${report.scoring.verdict} · ${report.scoring.total_score === null ? 'N/A' : `${report.scoring.total_score}/100`}`));
  u.print(`视觉模式：${report.evidence.visual_mode} · 截图：${report.evidence.screenshots.length} 张`);
  u.print(`问题：critical ${report.scoring.severity_counts.critical || 0} / high ${report.scoring.severity_counts.high || 0} / medium ${report.scoring.severity_counts.medium || 0} / low ${report.scoring.severity_counts.low || 0}`);
  if (report.scoring.gates_triggered.length) u.warn(`门禁触发：${report.scoring.gates_triggered.join(', ')}`);
  u.ok(`报告：${path.join(outDir, 'report.md')}`);
}

// ---------- baseline ----------
async function cmdBaseline(opts) {
  const pr = cfg.findProjectRoot();
  const sub = opts._[1] || 'show';
  const baseDir = path.join(pr.root, '.pde', 'screenshots', 'baseline');
  if (sub === 'show') {
    const manifest = u.readJson(path.join(baseDir, 'manifest.json'), null);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: !!manifest, baseline_dir: baseDir, manifest }, null, 2) + '\n'); return; }
    if (!manifest) { u.warn('尚无基线。使用 pde baseline save <url|file> 捕获，或 pde baseline save --from <dir> 导入已有截图。'); return; }
    u.print(`基线目录：${baseDir}`);
    u.print(`保存时间：${manifest.saved_at} · 来源：${manifest.source_target || 'n/a'}`);
    u.print(`文件：${(manifest.files || []).join(', ')}`);
    return;
  }
  const target = opts._[1] === 'update' ? opts._[2] : opts._[2];
  if (sub === 'update') {
    if (!opts.flags.approve) { u.fail('基线更新必须显式确认：pde baseline update [target] --approve'); process.exitCode = 2; return; }
  }
  if (opts.flags.from) {
    const src = path.resolve(String(opts.flags.from));
    if (!fs.existsSync(src)) { u.fail(`目录不存在：${src}`); process.exitCode = 1; return; }
    u.ensureDir(baseDir);
    const files = [];
    for (const f of fs.readdirSync(src).filter((n) => n.endsWith('.png'))) { fs.copyFileSync(path.join(src, f), path.join(baseDir, f)); files.push(f); }
    u.writeJson(path.join(baseDir, 'manifest.json'), { label: 'baseline', saved_at: u.isoNow(), source_target: src, files, mode: 'imported', approved: sub === 'update' ? true : undefined });
    u.ok(`基线已保存（导入）：${baseDir}（${files.length} 张）`);
    return;
  }
  if (!target) { u.fail('用法：pde baseline save <url|file> 或 pde baseline save --from <dir>'); process.exitCode = 2; return; }
  const tmpOut = path.join(u.stateDir(), 'reviews', `baseline-${u.timestamp()}`);
  const res = await visualLib.screenshotTarget(String(target), { outDir: tmpOut, fullPage: opts.flags['full-page'] !== 'false' });
  if (!res.screenshots || !res.screenshots.length) { u.fail(`截图失败：${res.reason || res.error || '无可用浏览器'}`); process.exitCode = 1; return; }
  const saved = visualLib.saveBaseline(res, pr.root, 'baseline');
  u.writeJson(path.join(baseDir, 'manifest.json'), { ...(u.readJson(path.join(baseDir, 'manifest.json'), {}) || {}), approved: true, approved_at: u.isoNow(), mode: res.mode });
  if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, ...saved }, null, 2) + '\n'); return; }
  u.ok(`基线已保存：${saved.dir}（${saved.files.length} 张；mode=${res.mode}）`);
}

// ---------- learn ----------
function cmdLearn(opts) {
  const sub = opts._[1] || 'list';
  const store = cfg.loadTasteStore();
  if (sub === 'list' || sub === 'preferences') {
    const active = store.preferences.filter((p) => p.status !== 'archived');
    if (opts.flags.json) { const info = cfg.tasteStorageInfo(); process.stdout.write(JSON.stringify({ ok: true, updated_at: store.updated_at, preferences: active, ...info }, null, 2) + '\n'); return; }
    if (!active.length) { u.print('尚无偏好记录。使用 pde learn add "描述" --category <类别> --product-type <类型> --status inferred|confirmed|principle'); return; }
    for (const p of active) u.print(`${p.id} · ${p.category} · ${p.status} · ${p.product_type} · confidence=${p.confidence} · ${p.description}`);
    return;
  }
  if (sub === 'add') {
    const description = opts._.slice(2).join(' ').trim();
    if (!description) { u.fail('用法：pde learn add "偏好描述" --category <类别> --product-type <all|dashboard|...> [--status inferred|confirmed|principle] [--confidence low|medium|high] [--positive a,b] [--negative c,d] [--source <来源>]'); process.exitCode = 2; return; }
    const category = String(opts.flags.category || 'general');
    const status = String(opts.flags.status || 'inferred');
    if (!['inferred', 'confirmed', 'principle'].includes(status)) { u.fail('status 必须为 inferred|confirmed|principle'); process.exitCode = 2; return; }
    if (status === 'confirmed' && !opts.flags.source) u.warn('未提供 --source；已确认偏好应记录来源（用户原话/截图/已验收项目）');
    let confidence = opts.flags.confidence || (status === 'confirmed' ? 'high' : status === 'principle' ? 'medium' : 'low');
    if (!['low', 'medium', 'high'].includes(confidence)) confidence = 'low';
    const p = {
      id: `pref-${String(store.preferences.length + 1).padStart(3, '0')}-${u.slugify(category)}`,
      category,
      product_type: String(opts.flags['product-type'] || 'all'),
      description,
      positive_examples: opts.flags.positive ? String(opts.flags.positive).split(',').map((s) => s.trim()).filter(Boolean) : [],
      negative_examples: opts.flags.negative ? String(opts.flags.negative).split(',').map((s) => s.trim()).filter(Boolean) : [],
      status, confidence,
      source: opts.flags.source ? String(opts.flags.source) : 'cli',
      created_at: u.isoNow(),
      updated_at: u.isoNow(),
    };
    store.preferences.push(p);
    cfg.saveTasteStore(store);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, preference: p }, null, 2) + '\n'); return; }
    u.ok(`已记录 ${p.id}（${p.status}，${p.product_type}）`);
    if (p.status === 'inferred') u.print('  提示：推测偏好不会作为全局规则；请通过 pde learn confirm <id> 明确确认。');
    return;
  }
  const id = opts._[2];
  if (!id) { u.fail(`用法：pde learn ${sub} <id>`); process.exitCode = 2; return; }
  const pref = store.preferences.find((p) => p.id === id);
  if (!pref) { u.fail(`找不到偏好：${id}`); process.exitCode = 1; return; }
  if (sub === 'confirm') {
    pref.status = 'confirmed'; pref.confidence = String(opts.flags.confidence || 'high'); pref.updated_at = u.isoNow();
    if (opts.flags.source) pref.source = String(opts.flags.source);
    cfg.saveTasteStore(store); u.ok(`已确认 ${id}`);
  } else if (sub === 'reject' || sub === 'archive' || sub === 'remove') {
    pref.status = 'archived'; pref.updated_at = u.isoNow();
    cfg.saveTasteStore(store); u.ok(`已归档 ${id}`);
  } else if (sub === 'show') {
    if (opts.flags.json) process.stdout.write(JSON.stringify(pref, null, 2) + '\n'); else u.print(JSON.stringify(pref, null, 2));
  } else { u.fail(`未知子命令：learn ${sub}`); process.exitCode = 2; }
}

// ---------- workflow ----------
function cmdWorkflow(opts) {
  const name = opts._[1];
  const dir = path.join(u.pdeHome(), 'workflows');
  if (!name) {
    u.print('可用工作流：');
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md')).sort()) u.print(`  - ${f.replace(/\.md$/, '')}`);
    return;
  }
  const candidates = [path.join(dir, `${name}.md`), path.join(dir, name)];
  const file = candidates.find((c) => fs.existsSync(c));
  if (!file) { u.fail(`未知工作流：${name}`); process.exitCode = 1; return; }
  process.stdout.write(u.readText(file, ''));
}

// ---------- update / rollback / uninstall ----------
function cmdUpdate(opts) {
  const sub = opts._[1] || 'check';
  const backupRoot = path.join(u.stateDir(), 'versions');
  u.ensureDir(backupRoot);
  const current = VERSION;
  const releaseInfoPath = path.join(u.stateDir(), 'update-candidate.json');
  if (sub === 'check') {
    const upstream = opts.flags['from-release'] ? u.readJson(path.resolve(String(opts.flags['from-release'])), null) : null;
    const result = {
      ok: true, current_version: current, mode: upstream ? 'release-manifest' : 'manual-newer-version',
      instructions: '默认不自动升级。请使用 pde update apply --target <version-or-dir>，或 git -C <PDE_HOME> pull 后运行 pde update apply --local --version <x.y.z>。',
      candidate: upstream || null,
      changelog: fs.existsSync(path.join(u.pdeHome(), 'CHANGELOG.md')) ? u.readText(path.join(u.pdeHome(), 'CHANGELOG.md'), '').split('\n').slice(0, 12).join('\n') : '',
    };
    if (opts.flags.json) { process.stdout.write(JSON.stringify(result, null, 2) + '\n'); return; }
    u.print(`当前版本：${current}`);
    if (upstream) u.print(`候选版本：${upstream.version || 'unknown'}${upstream.license ? ` · license=${upstream.license}` : ''}`);
    u.print(result.instructions);
    return;
  }
  if (sub === 'apply') {
    if (!opts.flags.yes && !opts.flags.confirm) { u.fail('更新必须确认：pde update apply --target <dir|version> --yes'); process.exitCode = 2; return; }
    const backupDir = path.join(backupRoot, `${current}-${u.timestamp()}`);
    u.ensureDir(backupDir);
    // backup managed/personal files + version file + skill + adapters + config/lock
    const toBackup = ['VERSION', 'CHANGELOG.md', 'skills/personal-design-engine', 'adapters', 'config/dependency-lock.json', 'config/defaults.yaml'];
    for (const rel of toBackup) {
      const src = path.join(u.pdeHome(), rel);
      if (fs.existsSync(src)) u.copyRecursive(src, path.join(backupDir, rel));
    }
    const source = opts.flags.target ? path.resolve(String(opts.flags.target)) : null;
    if (!source || !fs.existsSync(source)) { u.fail('需要有效的 --target <新版本目录>（测试/离线更新包）'); process.exitCode = 1; return; }
    // copy candidate tree into PDE_HOME (preserve vendor/toolchain node_modules and preferences)
    const skipRel = new Set(['.git', 'vendor/toolchain/node_modules', 'preferences/approved-designs', 'preferences/rejected-designs', 'preferences/decision-history']);
    u.copyRecursive(source, u.pdeHome(), { filter: (src) => {
      const rel = path.relative(source, src).split(path.sep).join('/');
      if (skipRel.has(rel)) return false;
      if (rel.includes('node_modules')) return false;
      return true;
    } });
    const nextVersion = fs.existsSync(path.join(u.pdeHome(), 'VERSION')) ? u.readText(path.join(u.pdeHome(), 'VERSION'), '').trim() : current;
    // smoke test
    const smoke = u.run(process.execPath, [path.join(u.pdeHome(), 'scripts', 'lib', 'cli.js'), 'doctor', '--json'], { timeout: 60000 });
    const meta = { from: current, to: nextVersion, at: u.isoNow(), backup_dir: backupDir, smoke_exit: smoke.status, smoke_ok: smoke.status === 0 };
    u.writeJson(path.join(backupRoot, 'last-update.json'), meta);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: smoke.status === 0, ...meta }, null, 2) + '\n'); process.exitCode = smoke.status === 0 ? 0 : 1; return; }
    if (smoke.status === 0) u.ok(`已更新 ${current} → ${nextVersion}；备份位于 ${backupDir}；冒烟测试通过`);
    else { u.fail(`更新后冒烟测试失败（exit ${smoke.status}）。执行 pde rollback ${current} 恢复。`); process.exitCode = 1; }
    return;
  }
  if (sub === 'list') {
    const dirs = fs.readdirSync(backupRoot).filter((d) => fs.statSync(path.join(backupRoot, d)).isDirectory()).sort();
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, current_version: current, backups: dirs }, null, 2) + '\n'); return; }
    u.print(`当前版本：${current}`);
    for (const d of dirs) u.print(`  - ${d}`);
    return;
  }
  if (sub === 'rollback') { opts._ = ['rollback', ...opts._.slice(2)]; return cmdRollback(opts); }
  u.fail(`未知 update 子命令：${sub}`); process.exitCode = 2;
}

function cmdRollback(opts) {
  const backupRoot = path.join(u.stateDir(), 'versions');
  if (!fs.existsSync(backupRoot)) { u.fail('没有可用备份目录'); process.exitCode = 1; return; }
  const all = fs.readdirSync(backupRoot).filter((d) => fs.statSync(path.join(backupRoot, d)).isDirectory()).sort();
  if (!all.length) { u.fail('没有可用备份'); process.exitCode = 1; return; }
  const requested = opts._[1] || opts.flags.to || opts.flags.version;
  let target;
  if (requested) target = all.find((d) => d === requested || d.startsWith(String(requested))) || all.filter((d) => d.includes(String(requested))).pop();
  else target = all[all.length - 1];
  if (!target) { u.fail(`未找到备份版本：${requested}`); process.exitCode = 1; return; }
  const backupDir = path.join(backupRoot, target);
  for (const rel of ['VERSION', 'CHANGELOG.md', 'skills/personal-design-engine', 'adapters', 'config/dependency-lock.json', 'config/defaults.yaml']) {
    const src = path.join(backupDir, rel);
    const dest = path.join(u.pdeHome(), rel);
    if (fs.existsSync(src)) {
      u.removePath(dest);
      u.copyRecursive(src, dest);
    }
  }
  const restored = u.readText(path.join(u.pdeHome(), 'VERSION'), '').trim();
  const smoke = u.run(process.execPath, [path.join(u.pdeHome(), 'scripts', 'lib', 'cli.js'), 'doctor', '--json'], { timeout: 60000 });
  const meta = { ok: smoke.status === 0, restored_version: restored, backup_used: target, at: u.isoNow(), smoke_exit: smoke.status };
  if (opts.flags.json) { process.stdout.write(JSON.stringify(meta, null, 2) + '\n'); process.exitCode = smoke.status === 0 ? 0 : 1; return; }
  if (smoke.status === 0) u.ok(`已回滚到 ${restored}（备份：${target}）`);
  else { u.fail(`回滚后冒烟测试失败（exit ${smoke.status}）`); process.exitCode = 1; }
}

function cmdUninstall(opts) {
  if (!opts.flags.yes) { u.fail('卸载会移除 PDE 注册的 Skill 链接与全局指令托管区块（保留引擎仓库和偏好）。确认请加 --yes'); process.exitCode = 2; return; }
  const state = cfg.loadAdapterState();
  const actions = [];
  for (const a of adapters.listAdapterDefinitions()) {
    if (a._id === 'generic') continue;
    if (opts.flags.adapter && !String(opts.flags.adapter).split(',').includes(a._id)) continue;
    const rem = adapters.uninstallSkillTarget(a, state);
    if (rem.removed) actions.push({ adapter: a._id, removed: rem });
    const gi = adapters.globalInstructionsPath(a);
    if (gi && fs.existsSync(gi)) {
      const existing = u.readText(gi, '');
      const next = adapters.removeManagedBlock(existing);
      if (next !== existing) {
        const backup = adapters.backupFile(gi, 'instructions');
        if (next.trim()) u.atomicWrite(gi, next); else u.removePath(gi);
        actions.push({ adapter: a._id, instruction_cleaned: gi, backup });
      }
    }
    // Optional MCP removal if PDE ever registered one
    const mcpCfg = adapters.getMCPConfig(a);
    if (mcpCfg && opts.flags['remove-mcp']) {
      const file = adapters.expandHome(mcpCfg.path);
      if (mcpCfg.format === 'toml') actions.push({ adapter: a._id, mcp: adapters.removeTomlManagedBlock(file, 'pde-playwright') });
      else actions.push({ adapter: a._id, mcp: adapters.removeJsonMcp(file, 'pde-playwright') });
    }
  }
  state.adapter_targets = {}; state.instruction_files = {};
  cfg.saveAdapterState(state);
  if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, actions, repo_preserved: u.pdeHome() }, null, 2) + '\n'); return; }
  if (!actions.length) { u.warn('未发现由 PDE 管理的全局注册项'); return; }
  for (const a of actions) u.ok(`${a.adapter}: 已清理 ${a.removed ? a.removed.target : a.instruction_cleaned || 'mcp'}`);
  u.print(`引擎仓库保留在 ${u.pdeHome()}；个人偏好保留；如需彻底删除请手动确认后移除该目录。`);
}

// ---------- validate-skill ----------
function cmdValidateSkill(opts) {
  const dir = opts._[1] ? path.resolve(opts._[1]) : adapters.skillSourceDir();
  const res = skillLib.validateSkill(dir);
  if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: res.valid, ...res, body: undefined }, null, 2) + '\n'); process.exitCode = res.valid ? 0 : 1; return; }
  if (res.valid) u.ok(`Skill 校验通过：${res.file}（name=${res.data.name}，description ${res.data.description.length}/1024 字符）`);
  else u.fail(`Skill 校验失败：${res.file}`);
  for (const f of res.findings) u.print(`  [${f.severity}] ${f.rule}: ${f.message}`);
  process.exitCode = res.valid ? 0 : 1;
}

// ---------- action verbs ----------
const ADAPTER_ACTIONS = {
  install: 'sync',
  mcp: 'mcp',
  adapters: 'adapters',
  workflow: 'workflow',
};

function cmdMcp(opts) {
  const sub = opts._[1] || 'status';
  if (sub === 'status') {
    const list = adapters.listAdapterDefinitions().filter((a) => a.mcp).map((a) => {
      const file = adapters.expandHome(a.mcp.path);
      let configured = false;
      if (a.mcp.format === 'toml') configured = /PDE:BEGIN mcp pde-playwright/.test(u.readText(file, ''));
      else { const d = u.readJson(file, null); configured = !!(d && d.mcpServers && d.mcpServers['pde-playwright']); }
      return { adapter: a._id, path: file, format: a.mcp.format, configured, disabled: adapters.isAdapterDisabled(a._id) };
    });
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, optional: true, note: 'Playwright MCP 是可选增强；PDE 默认使用本地 playwright-core + Chrome，不需要 MCP。', servers: list }, null, 2) + '\n'); return; }
    u.print('Playwright MCP 为可选增强（默认不安装；PDE 截图不依赖 MCP）。');
    for (const l of list) u.print(`  - ${l.adapter}: ${l.path} [${l.configured ? '已配置' : '未配置'}]`);
    return;
  }
  if (sub === 'install') {
    if (!opts.flags.yes) { u.fail('安装 MCP 会写客户端配置（先备份）。确认请加 --yes'); process.exitCode = 2; return; }
    const server = adapters.mcpServerConfig();
    const acts = [];
    for (const a of adapters.listAdapterDefinitions()) {
      if (!a.mcp) continue;
      if (adapters.isAdapterDisabled(a._id)) { acts.push({ adapter: a._id, skipped: 'disabled by config/local.yaml adapters.disabled', disabled: true }); continue; }
      if (opts.flags.adapter && !String(opts.flags.adapter).split(',').includes(a._id)) continue;
      const det = adapters.detectInstalled(a);
      if (!det.detected && !opts.flags.all) { acts.push({ adapter: a._id, skipped: 'not detected' }); continue; }
      const file = adapters.expandHome(a.mcp.path);
      if (a.mcp.format === 'toml') {
        acts.push({ adapter: a._id, ...adapters.upsertTomlManagedBlock(file, 'pde-playwright', `[mcp_servers.pde-playwright]\ncommand = "npx"\nargs = ["-y", "@playwright/mcp@0.0.87", "--headless", "--isolated"]`) });
      } else {
        acts.push({ adapter: a._id, ...adapters.upsertJsonMcp(file, 'pde-playwright', server.config) });
      }
    }
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, actions: acts }, null, 2) + '\n'); return; }
    for (const x of acts) u.print(x.skipped ? `- ${x.adapter}: 跳过（${x.skipped}）` : `- ${x.adapter}: ${x.file} ${x.changed ? '已写入' : '无变化'}`);
    return;
  }
  if (sub === 'remove') {
    if (!opts.flags.yes) { u.fail('移除 MCP 配置需 --yes'); process.exitCode = 2; return; }
    const acts = [];
    for (const a of adapters.listAdapterDefinitions()) {
      if (!a.mcp) continue;
      const file = adapters.expandHome(a.mcp.path);
      if (a.mcp.format === 'toml') acts.push({ adapter: a._id, ...adapters.removeTomlManagedBlock(file, 'pde-playwright') });
      else acts.push({ adapter: a._id, ...adapters.removeJsonMcp(file, 'pde-playwright') });
    }
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, actions: acts }, null, 2) + '\n'); return; }
    for (const x of acts) u.print(`- ${x.adapter}: ${x.changed ? '已移除' : '无配置'}`);
    return;
  }
  u.fail(`未知 mcp 子命令：${sub}`); process.exitCode = 2;
}

async function main() {
  const opts = requireOpts();
  const cmd = opts._[0];
  if (opts.flags['no-color']) process.env.NO_COLOR = '1';
  if (opts.flags.version && !cmd) return cmdVersion();
  switch (cmd) {
    case undefined: case 'help': case '--help': case '-h': return cmdHelp();
    case 'version': return cmdVersion();
    case 'init': return cmdInit(opts);
    case 'doctor': return cmdDoctor(opts);
    case 'status': return cmdStatus(opts);
    case 'list': return cmdList(opts);
    case 'sync': return cmdSync(opts);
    case 'parse': return cmdParse(opts);
    case 'search': return cmdSearch(opts);
    case 'review': return await cmdReview(opts);
    case 'baseline': return await cmdBaseline(opts);
    case 'learn': return cmdLearn(opts);
    case 'workflow': return cmdWorkflow(opts);
    case 'update': return cmdUpdate(opts);
    case 'rollback': return cmdRollback(opts);
    case 'uninstall': return cmdUninstall(opts);
    case 'validate-skill': return cmdValidateSkill(opts);
    case 'mcp': return cmdMcp(opts);
    default:
      u.fail(`未知命令：${cmd}（运行 pde help 查看可用命令）`);
      process.exitCode = 2;
  }
}

if (require.main === module) {
  main().catch((e) => { u.fail(e && e.stack ? e.stack : String(e)); process.exitCode = 1; });
}

module.exports = { parseTask, runReview };
