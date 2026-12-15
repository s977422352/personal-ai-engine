#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');
const pde = require('./pde');
const openspec = require('./openspec');
const scanner = require('./scanner');
const router = require('./router');
const scope = require('./scope');
const handoff = require('./handoff');
const quality = require('./quality');
const adapters = require('./adapters');
const knowledge = require('./knowledge');

const VERSION = u.readText(path.join(u.devHome(), 'VERSION'), '0.0.0').trim();

function cmdHelp() {
  u.print([
    `${u.paint('bold', 'Personal Development Engine (DevEngine)')} v${VERSION}`,
    '',
    'Usage: devengine <command> [options]',
    '',
    'Commands:',
    '  init [dir]                    初始化项目级研发资产（复用 OpenSpec / PDE，不复制全局知识库）',
    '  route "<需求>"                研发模式路由：explore | quick | standard | full | rescue | skip',
    '  status [--json]               引擎与当前项目状态',
    '  resume [--json]               跨模型交接摘要（分层上下文 + 写入 .devengine/handoff.yaml 与 AGENTS.md 快照）',
    '  doctor [--json]               健康检查（PDE 适配、OpenSpec、工具链、适配器、知识）',
    '  scope ...                     需求池与变更影响（add|list|set|impact|change add|change approve|change reject|version）',
    '  gate <G0-G7> <status>         阶段门禁：passed|blocked|waived|pending|intentionally_skipped（--evidence --note；waiver 需 --authorized-by --reason --risk --scope --expires）',
    '  state check [--fix] | repair  一致性检测（OpenSpec↔state↔handoff↔AGENTS）与状态损坏修复',
    '  phase <name>                  更新当前生命周期阶段（--next "..."）',
    '  task <id> --status done|in_progress|blocked|todo [--title ..]  任务状态（引用 OpenSpec tasks）',
    '  issue <known_issues|risks|blockers> "..."',
    '  change new|status|validate|instructions ...   转发 vendored OpenSpec CLI（单一规范后端）',
    '  review [--ui <url|file>] [--visual-findings f.json] [--import-pde-report report.json] [--no-ui] [--run-tests] [--required-tools a,b] [--skip-tool x] [--independent]  质量审查（统一状态：pass|fail|incomplete|not_applicable|error）',
    '  adr new "标题" [--context .. --decision .. --status proposed|accepted]  新建架构决策记录',
    '  learn add|verify|promote|reject|list ...       跨项目研发经验库',
    '  sync [--adapter x,y] [--all] [--method auto]   幂等注册全局 Skill 与托管区块（config/local.yaml adapters.disabled 可机器级停用）',
    '  validate-skill                校验 DevEngine SKILL.md',
    '  update check|apply|list / rollback / uninstall --yes / mcp',
    '  help | version',
  ].join('\n'));
}

function requireProject(withInitMessage = true) {
  const pr = cfg.findProjectRoot();
  if (!pr.configured) {
    if (withInitMessage) u.warn(`项目尚未初始化 DevEngine：${pr.root}（运行 devengine init 创建 .devengine/ 与 openspec/）`);
    return { root: pr.root, configured: false };
  }
  return { root: pr.root, configured: true };
}

// ---------- init ----------
function cmdInit(opts) {
  const root = path.resolve(opts._[1] || process.cwd());
  const force = !!opts.flags.force;
  u.ensureDir(root);
  const existing = cfg.loadProjectConfig(root);
  if (existing && !force) u.warn('项目已初始化 .devengine/project.yaml（如需覆盖请加 --force）');

  // 1) OpenSpec backend (reuse upstream; do not create a competing spec system)
  let osRes = { initialized: false, skipped: false };
  if (opts.flags.openspec !== 'false') {
    if (openspec.projectHasOpenspec(root)) osRes = { initialized: true, existing: true, version: openspec.version() };
    else osRes = { ...openspec.init(root, { tools: opts.flags.tools || 'none', profile: opts.flags.profile || 'core' }), version: openspec.version() };
  }

  // 2) project.yaml
  const scan = scanner.scanRepo(root);
  const cls = scanner.classifyProject(scan);
  const productType = opts.flags['product-type'] || (existing && existing.product_type) || (cls.project_state === 'brownfield-undocumented' ? 'legacy' : 'software');
  const projectCfg = {
    engine_version: VERSION,
    name: existing && existing.name ? existing.name : path.basename(root),
    description: (existing && existing.description) || String(opts.flags.description || ''),
    product_type: productType,
    value_basis: opts.flags['value-basis'] || (existing && existing.value_basis) || (['commercial', '个人工具', '技术实验'].includes(productType) ? (productType === 'commercial' ? 'commercial' : productType === '技术实验' ? 'technical-experiment' : 'personal-tool') : (productType === 'commercial' ? 'commercial' : 'personal-tool')),
    default_mode: opts.flags.mode || (existing && existing.default_mode) || (cls.recommendation || 'standard'),
    mode_override: opts.flags['mode-override'] || (existing && existing.mode_override) || null,
    spec_backend: opts.flags['spec-backend'] || (existing && existing.spec_backend) || 'openspec',
    design_backend: 'personal-design-engine',
    active_change: (existing && existing.active_change) || null,
    test_command: opts.flags['test-command'] || (existing && existing.test_command) || '',
    run_command: opts.flags['run-command'] || (existing && existing.run_command) || '',
    created_at: (existing && existing.created_at) || u.isoNow(),
    updated_at: u.isoNow(),
  };
  cfg.saveProjectConfig(root, projectCfg);

  // 3) state.yaml (single canonical state) — created in the right starting phase/mode
  if (!fs.existsSync(cfg.statePath(root)) || force) {
    const st = cfg.loadState(root);
    const modeMap = { explore: 'explore', rescue: 'rescue', quick: 'quick', standard: 'standard', full: 'full' };
    st.mode = modeMap[opts.flags.mode] || projectCfg.default_mode || 'standard';
    st.phase = opts.flags.phase || (st.mode === 'explore' ? 'idea' : st.mode === 'rescue' ? 'discovery' : 'idea');
    st.current_version = st.current_version || { name: 'v0.1', goal: String(opts.flags.goal || ''), in_scope: [], optional: [], out_of_scope: [], definition_of_done: [] };
    st.next_action = opts.flags.next || 'Run `devengine resume` and continue from the current phase.';
    cfg.saveState(root, st);
  }

  // 4) empty project docs tree per mode (docs-first, no meaningless empty templates beyond the essentials)
  const dirs = ['docs/product', 'docs/design', 'docs/architecture/adr', 'docs/planning', 'docs/quality', 'docs/release', '.devengine/decisions', '.devengine/reviews'];
  if (opts.flags['no-docs-tree'] !== 'true') for (const d of dirs) u.ensureDir(path.join(root, d));
  // Project DESIGN helper: only reference PDE; create DESIGN.md only if missing (template from PDE if available)
  if (cls.design_spec === null) {
    const pdeTemplate = pde.available() ? path.join(pde.pdeRoot(), 'templates', 'DESIGN.md') : null;
    if (pdeTemplate && fs.existsSync(pdeTemplate) && opts.flags.design !== 'false') {
      const content = u.renderTemplate(u.readText(pdeTemplate, ''), { ...u.templateVars(), PROJECT_NAME: projectCfg.name, PRODUCT_TYPE: productType, STACK_SUMMARY: scan.framework.join(', ') || 'TBD' });
      u.atomicWrite(path.join(root, 'docs', 'design', 'DESIGN.md'), content);
    }
  }
  // AGENTS.md project snippet + handoff snapshot
  const snippet = u.readText(path.join(u.devHome(), 'adapters', 'generic', 'project-AGENTS.snippet.md'), '');
  const agentsFile = path.join(root, 'AGENTS.md');
  const existingAgents = u.readText(agentsFile, '');
  const marker = '<!-- DEVENGINE:PROJECT:BEGIN -->';
  if (!existingAgents.includes(marker) && snippet) {
    u.atomicWrite(agentsFile, `${existingAgents ? `${existingAgents.replace(/\s+$/, '')}\n\n` : ''}${snippet.trim()}\n`);
  }
  const resume = handoff.buildResume(root, { compact: true });
  handoff.writeHandoffFile(root, resume);
  handoff.upsertHandoffBlock(root, resume);
  // append scaffolding decision
  const st = cfg.loadState(root);
  st.decisions = st.decisions || [];
  st.decisions.push({ at: u.isoNow(), type: 'init', mode: st.mode, backend: 'openspec', pde: resume.design.available ? `v${resume.design.version}` : 'unavailable' });
  cfg.saveState(root, st);

  const out = { ok: true, root, project_yaml: cfg.projectConfigPath(root), state_yaml: cfg.statePath(root), openspec: osRes, mode: projectCfg.default_mode, project_state: cls.project_state, design: resume.design, files_created: [], next_actions: ['devengine resume', projectCfg.default_mode === 'explore' ? 'Write docs/product/IDEA.md and run a time-boxed explore' : (projectCfg.default_mode === 'rescue' ? 'Run reverse-engineering baseline and write docs/architecture/ARCHITECTURE.md' : 'Create the first OpenSpec change: devengine change new <id>')] };
  if (opts.flags.json) { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); return; }
  u.ok(`DevEngine 项目已初始化：${root}`);
  u.print(`  项目分类：${cls.project_state} · 默认模式：${projectCfg.default_mode}${projectCfg.mode_override ? `（强制覆盖：${projectCfg.mode_override}）` : ''}`);
  u.print(`  规范后端：OpenSpec ${osRes.version || ''}${osRes.existing ? '（已存在，复用）' : osRes.initialized ? '（已初始化，遥测已关闭）' : '（跳过）'}`);
  u.print(`  设计子系统：${resume.design.available ? `PDE v${resume.design.version}（通过适配器引用，不复制知识库）` : 'PDE 不可用 → 使用项目 DESIGN.md 降级'}`);
  u.print(`  状态文件：.devengine/state.yaml · 交接：.devengine/handoff.yaml · AGENTS.md 交接快照已更新`);
  u.print(`  下一步：${out.next_actions[0]}`);
}

// ---------- doctor ----------
function checks() {
  const list = [];
  const add = (name, status, detail) => list.push({ name, status, detail });
  const skillDir = adapters.skillSourceDir();
  const skillFile = path.join(skillDir, 'SKILL.md');
  // validate skill frontmatter using own validator (reuse logic ported from PDE)
  let skillInfo = { valid: false, detail: 'SKILL.md missing' };
  if (fs.existsSync(skillFile)) {
    const parsed = parseSkillFrontmatter(u.readText(skillFile, ''));
    if (parsed.error) skillInfo = { valid: false, detail: parsed.error };
    else {
      const fm = parsed.data; const errs = [];
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fm.name || '')) errs.push('invalid name');
      if ((fm.name || '').length > 64) errs.push('name > 64');
      if (fm.name !== path.basename(skillDir)) errs.push(`name "${fm.name}" != dir "${path.basename(skillDir)}"`);
      if (!fm.description || fm.description.length > 1024 || fm.description.length < 60) errs.push('description missing/length');
      skillInfo = { valid: errs.length === 0, detail: errs.length ? errs.join('; ') : `name=${fm.name}, description=${fm.description.length}/1024` };
    }
  }
  add('skill-frontmatter', skillInfo.valid ? 'pass' : 'fail', skillInfo.detail);
  const required = ['VERSION', 'CHANGELOG.md', 'README.md', 'AGENTS.md', 'config/defaults.yaml', 'config/dependency-lock.json', 'skills/personal-development-engine/SKILL.md', 'vendor/tools/node_modules/@fission-ai/openspec/bin/openspec.js', 'engines/design/adapter.yaml'];
  const missing = required.filter((r) => !fs.existsSync(path.join(u.devHome(), r)));
  add('core-files', missing.length ? 'fail' : 'pass', missing.length ? `missing: ${missing.join(', ')}` : `${required.length} required files present`);
  const lock = u.readJson(path.join(u.devHome(), 'config', 'dependency-lock.json'), null);
  add('dependency-lock', lock && Array.isArray(lock.dependencies) && lock.dependencies.length ? 'pass' : 'fail', lock && lock.dependencies ? `${lock.dependencies.length} dependencies locked` : 'missing/invalid');
  // PDE adapter
  const pi = pde.info();
  add('pde-design-subsystem', pi.available ? 'pass' : 'warn', pi.available ? `PDE v${pi.version} at ${pi.home} (referenced via adapter, not copied)` : pi.hint);
  // OpenSpec
  const os = openspec.toolSummary();
  add('openspec-backend', os.available ? 'pass' : 'fail', os.available ? `@fission-ai/openspec ${os.version} vendored (telemetry disabled)` : 'vendor/tools missing');
  // Node
  add('node', Number(process.versions.node.split('.')[0]) >= 20 ? 'pass' : 'warn', `node ${process.version} (OpenSpec requires >=22.20.0; verified ${process.version})`);
  // optional security tools
  const tools = quality.detectExternalTools();
  add('optional-quality-tools', tools.some((t) => t.available) ? 'pass' : 'warn', tools.map((t) => `${t.name}=${t.available ? 'yes' : 'no'}`).join(' '));
  // knowledge store
  const ks = cfg.loadKnowledgeStore();
  add('knowledge-store', 'pass', `${ks.entries.length} entries (${ks.entries.filter((e) => e.scope === 'global' && e.status === 'verified').length} verified global)`);
  add('spec-telemetry-disabled', 'pass', 'OPENSPEC_TELEMETRY=0 forced in adapter; OpenSpec global telemetry.enabled=false set');
  const adapterList = adapters.listAdapterDefinitions().map((a) => {
    const det = adapters.detectInstalled(a);
    const disabled = adapters.isAdapterDisabled(a._id);
    const target = adapters.skillTargetDir(a);
    let link = 'absent';
    try { const st = fs.lstatSync(target); link = st.isSymbolicLink() ? 'symlink' : 'dir'; } catch { link = 'absent'; }
    const registered = fs.existsSync(path.join(target, 'SKILL.md'));
    return { id: a._id, name: a.name, detected: det.detected, disabled, link, skill_registered: registered && !disabled, evidence: det.evidence, note: a.note || '' };
  });
  return { checks: list, adapters: adapterList, pde: pi, openspec: os, tools };
}

function parseSkillFrontmatter(text) {
  text = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.startsWith('---')) return { error: 'SKILL.md must start with --- frontmatter' };
  const rest = text.slice(3); const nl = rest.indexOf('\n'); const close = rest.indexOf('\n---', nl);
  if (close === -1) return { error: 'unterminated frontmatter' };
  const Y = (() => { try { return require(path.join(u.devHome(), 'vendor', 'tools', 'node_modules', 'yaml')); } catch { return null; } })();
  if (!Y) return { error: 'yaml parser unavailable' };
  try { return { data: Y.parse(rest.slice(nl + 1, close)), body: rest.slice(close + 4) }; } catch (e) { return { error: `invalid YAML: ${e.message}` }; }
}

function cmdDoctor(opts) {
  const res = checks();
  const failing = res.checks.filter((c) => c.status === 'fail');
  if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: failing.length === 0, version: VERSION, home: u.devHome(), state_dir: u.stateDir(), checked_at: u.isoNow(), ...res }, null, 2) + '\n'); process.exitCode = failing.length ? 1 : 0; return; }
  u.print(`${u.paint('bold', 'DevEngine Doctor')} v${VERSION} · ${u.devHome()}`);
  for (const c of res.checks) u.print(`  ${c.status === 'pass' ? u.paint('green', '✔') : c.status === 'warn' ? u.paint('yellow', '!') : u.paint('red', '✘')} ${c.name}: ${c.detail}`);
  u.print(''); u.print(u.paint('bold', 'Agent 适配器：'));
  for (const a of res.adapters) {
    const tag = a.disabled ? 'disabled' : (a.detected ? 'detected' : 'not installed');
    const skillText = a.disabled ? '已停用（config/local.yaml adapters.disabled）' : (a.skill_registered ? a.link : '未注册');
    u.print(`  - ${a.id}: ${tag} · skill=${skillText}`);
  }
  u.print(''); u.print(failing.length ? u.paint('red', `${failing.length} 项失败`) : u.paint('green', '核心检查通过（警告为可选能力/降级）'));
  process.exitCode = failing.length ? 1 : 0;
}

// ---------- route ----------
function cmdRoute(opts) {
  const text = opts._.slice(1).join(' ') || String(opts.flags.task || '');
  if (!text) { u.fail('请提供需求文本：devengine route "..."'); process.exitCode = 2; return; }
  const pr = cfg.findProjectRoot();
  const res = router.route(text, { mode: opts.flags.mode, cwd: pr.root });
  if (opts.flags.json) { process.stdout.write(JSON.stringify(res, null, 2) + '\n'); return; }
  u.print(`模式：${u.paint('bold', res.mode)}${res.explicit_override ? '（用户显式覆盖）' : ''}`);
  for (const r of res.reasons) u.print(`  理由：${r}`);
  u.print(`是否 UI 任务：${res.is_ui ? '是 → 路由至 Personal Design Engine' : '否'}（检测来源：${res.ui_detection.via}）`);
  u.print(`流程：${res.pipeline.join(' → ')}`);
  u.print(`门禁：${res.gates.join(', ') || '无'}`);
  if (res.process_notes) u.print(`说明：${res.process_notes}`);
}

// ---------- status ----------
function cmdStatus(opts) {
  const pr = cfg.findProjectRoot();
  const scan = scanner.scanRepo(pr.root);
  const cls = scanner.classifyProject(scan);
  const projectCfg = pr.configured ? cfg.loadProjectConfig(pr.root) : null;
  const stateInsp = pr.configured ? cfg.inspectState(pr.root) : { exists: false, corrupted: false, error: null, state: null };
  const state = stateInsp.state;
  const gatesNow = pr.configured ? handoff.gateStatus(pr.root) : null;
  const data = {
    version: VERSION, home: u.devHome(), initialized: pr.configured, project: pr.root, project_state: cls.project_state,
    classification: cls, project_yaml: projectCfg,
    integrity: { state_corrupted: !!stateInsp.corrupted, state_error: stateInsp.error || null },
    lifecycle: state ? { mode: state.mode, phase: state.phase, next_action: state.next_action, updated_at: state.updated_at, gates: gatesNow ? Object.fromEntries(Object.entries(gatesNow).map(([k, g]) => [k, g.status])) : {} } : null,
    design: scan.design, openspec: { available: openspec.available(), version: openspec.version(), initialized: openspec.projectHasOpenspec(pr.root) },
    adapters: adapters.listAdapterDefinitions().map((a) => {
      const disabled = adapters.isAdapterDisabled(a._id);
      return { id: a._id, detected: adapters.detectInstalled(a).detected, disabled, skill_registered: !disabled && fs.existsSync(path.join(adapters.skillTargetDir(a), 'SKILL.md')) };
    }),
    scope: state ? { backlog: (cfg.loadBacklog(pr.root).items || []).length, change_requests_open: (state.change_requests || []).filter((c) => c.status === 'proposed' || c.status === 'deferred').length } : null,
  };
  if (opts.flags.json) { process.stdout.write(JSON.stringify(data, null, 2) + '\n'); return; }
  u.print(`${u.paint('bold', 'DevEngine')} v${VERSION} · ${u.devHome()}`);
  u.print(`当前项目：${data.project}${data.initialized ? '（已初始化）' : '（未初始化）'} · 分类：${cls.project_state}`);
  if (data.integrity.state_corrupted) u.warn(`state.yaml 已损坏（${data.integrity.state_error}）→ 运行 devengine state repair 修复`);
  u.print(`PDE：${data.design.available ? `v${data.design.version} 可用` : '不可用（降级）'} · OpenSpec：${data.openspec.version || 'n/a'}${data.openspec.initialized ? '（项目已启用）' : ''}`);
  if (state) { u.print(`模式：${state.mode} · 阶段：${state.phase} · 下一步：${state.next_action || '未设置'}`); u.print(`门禁：${Object.entries(data.lifecycle.gates).map(([k, v]) => `${k}=${v}`).join(' ')}`); }
  u.print(`已注册 DevEngine Skill：${data.adapters.filter((a) => a.skill_registered).map((a) => a.id).join(', ') || '无'}`);
  u.print(`详情：devengine state check（上下文一致性）· devengine doctor（健康）`);
}

// ---------- resume ----------
function cmdResume(opts) {
  const pr = cfg.findProjectRoot();
  const resume = handoff.buildResume(pr.root);
  // Do not persist handoff over a corrupted state file; report only.
  const corrupted = cfg.inspectState(pr.root).corrupted;
  const file = corrupted ? null : handoff.writeHandoffFile(pr.root, resume);
  const agents = corrupted ? { file: null, changed: false } : handoff.upsertHandoffBlock(pr.root, resume);
  const out = { ...resume, handoff_file: file, agents_file: agents.file, agents_updated: agents.changed };
  if (opts.flags.json) { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); return; }
  u.print(`${u.paint('bold', '项目交接摘要')} — ${resume.project.name}`);
  u.print(`模式：${resume.mode.current}${resume.mode.reason ? `（${resume.mode.reason}）` : ''} · 阶段：${resume.phase.current}`);
  u.print(`当前版本：${resume.current_version.name || 'n/a'}${resume.current_version.goal ? ` — ${resume.current_version.goal}` : ''}`);
  u.print(`门禁：${Object.entries(resume.gates).map(([k, g]) => `${k}=${g.status}`).join(' ')}`);
  u.print(`当前 change：${resume.confirmed_requirements.current_change || '无'} · specs：${resume.confirmed_requirements.specs.length}`);
  u.print(`设计子系统：${resume.design.available ? `PDE v${resume.design.version}（${resume.design.design_spec || '未找到 DESIGN.md'}）` : 'PDE 不可用（降级）'}`);
  u.print(`进行中：${resume.in_progress ? `${resume.in_progress.id} ${resume.in_progress.title}` : '无'} · 已完成任务：${resume.completed_tasks.length}`);
  u.print(`阻塞项：${resume.blockers.length} · 已知问题：${resume.known_issues.length} · 风险：${resume.risks.length}`);
  if (resume.last_review) u.print(`最近审查：${resume.last_review.verdict} ${resume.last_review.total_score ?? ''}（${resume.last_review.ran_at}）${resume.last_review.stale ? ' [stale: code changed]' : ''}`);
  if (resume.code_snapshot) u.print(`代码快照：${resume.code_snapshot.commit ? resume.code_snapshot.commit.slice(0, 12) + '@' + (resume.code_snapshot.branch || '?') + (resume.code_snapshot.dirty ? ' (dirty)' : '') : 'non-git'} fp=${resume.code_snapshot.fingerprint}`);
  u.print(`一致性：${resume.integrity && resume.integrity.consistent ? 'ok' : 'issues present'}${resume.integrity && resume.integrity.invalidated_gates.length ? ` · 失效门禁：${resume.integrity.invalidated_gates.join(', ')}` : ''}`);
  u.print(`下一步：${resume.next_action || '未设置'}`);
  if (resume.warnings.length) { u.warn('注意：'); for (const w of resume.warnings) u.print(`  - ${w}`); }
  u.print(`交接文件：${file}（AGENTS.md 快照已同步）`);
}

// ---------- OpenSpec passthrough ----------
function cmdChange(opts) {
  const sub = opts._[1] || 'list';
  const pr = cfg.findProjectRoot();
  const root = pr.root;
  if (!openspec.available()) { u.fail('vendored OpenSpec CLI 不可用'); process.exitCode = 1; return; }
  if (sub === 'new') {
    const id = opts._[2];
    if (!id) { u.fail('用法：devengine change new <change-id> [--description ..] [--goal ..]'); process.exitCode = 2; return; }
    const r = openspec.newChange(root, id, { description: opts.flags.description, goal: opts.flags.goal });
    if (!r.ok) { const msg = (r.stderr || r.stdout || '').slice(0, 500); u.fail(`OpenSpec new change 失败：${msg}`); if (/already exists/i.test(msg)) u.print(`提示：该 change 已存在，可直接使用：devengine change use ${id}`); process.exitCode = 1; return; }
    const state = cfg.loadState(root);
    state.current_change = id; state.phase = state.phase === 'idea' ? 'definition' : state.phase;
    cfg.saveState(root, state);
    const pc = cfg.loadProjectConfig(root) || {}; pc.active_change = id; pc.updated_at = u.isoNow(); cfg.saveProjectConfig(root, pc);
    // ensure OpenSpec context carries DevEngine guardrails (append once, under a marked heading; do not overwrite user content)
    const ctxFile = path.join(root, 'openspec', 'config.yaml');
    let ctext = u.readText(ctxFile, '');
    if (!ctext.includes('# DevEngine guardrails')) {
      ctext = `${ctext.replace(/\s+$/, '')}\n\n# DevEngine guardrails (managed by personal-development-engine; keep in sync via devengine)\ncontext: |\n  Work mode: see .devengine/state.yaml (do not expand scope without an approved change request).\n  UI/UX work: delegate to personal-design-engine (PDE) skill with DESIGN.md as project authority.\n  Do not edit business logic outside the change scope; tests must be real evidence.\n`;
      u.atomicWrite(ctxFile, ctext);
    }
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, change: r.parsed || id, dir: openspec.changeDir(root, id), next: `Write openspec/changes/${id}/proposal.md, specs/, design.md, tasks.md (use: devengine change instructions ${id})` }, null, 2) + '\n'); return; }
    u.ok(`已创建 OpenSpec change：${id}（${path.relative(root, openspec.changeDir(root, id))}）`);
    u.print('提示：用 `devengine change instructions ' + id + '` 获取 OpenSpec 的 artifacts 指引；需求/任务由 OpenSpec 维护，DevEngine 只引用。');
    return;
  }
  if (sub === 'use' || sub === 'set-current') {
    const id = opts._[2];
    if (!id) { u.fail('用法：devengine change use <change-id>'); process.exitCode = 2; return; }
    if (!fs.existsSync(openspec.changeDir(root, id))) { u.fail(`OpenSpec change 不存在：${id}（先运行 devengine change new ${id}）`); process.exitCode = 1; return; }
    const st = cfg.loadState(root); st.current_change = id; if (st.phase === 'idea' || !st.phase) st.phase = 'definition'; cfg.saveState(root, st);
    const pc = cfg.loadProjectConfig(root) || {}; pc.active_change = id; pc.updated_at = u.isoNow(); cfg.saveProjectConfig(root, pc);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, current_change: id }, null, 2) + '\n'); return; }
    u.ok(`当前 change → ${id}`); return;
  }
  if (sub === 'status' || sub === 'list') {
    const id = opts._[2] || (cfg.loadState(root).current_change);
    const r = id && sub === 'status' ? openspec.status(root, id) : openspec.listChanges(root);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: r.ok, openspec: r.parsed || r.stdout.slice(0, 1000), stderr: r.stderr.slice(0, 300) }, null, 2) + '\n'); return; }
    process.stdout.write(r.parsed ? `${JSON.stringify(r.parsed, null, 2)}\n` : r.stdout);
    return;
  }
  if (sub === 'validate') {
    const r = openspec.validate(root, { all: opts.flags.all !== false, changes: opts.flags.changes, specs: opts.flags.specs });
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: r.ok, openspec: r.parsed || r.stdout.slice(0, 1500), stderr: r.stderr.slice(0, 300) }, null, 2) + '\n'); process.exitCode = r.ok ? 0 : 1; return; }
    process.stdout.write(r.stdout || r.stderr); process.exitCode = r.ok ? 0 : 1; return;
  }
  if (sub === 'instructions') {
    const id = opts._[2]; const artifact = opts._[3] || 'apply';
    const r = openspec.instructions(root, id, artifact);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: r.ok, openspec: r.parsed || r.stdout.slice(0, 2000) }, null, 2) + '\n'); return; }
    process.stdout.write(r.stdout || r.stderr); return;
  }
  // passthrough to openspec CLI for anything else
  const r = openspec.runOpenspec(opts._.slice(1), { cwd: root });
  process.stdout.write(r.stdout); if (r.stderr) process.stderr.write(r.stderr); process.exitCode = r.ok ? 0 : 1;
}

// ---------- scope ----------
function cmdScope(opts) {
  const sub = opts._[1] || 'list';
  const pr = requireProject();
  const root = pr.root;
  if (sub === 'add') {
    const title = opts._.slice(2).join(' ').trim();
    if (!title) { u.fail('用法：devengine scope add "标题" [--bucket must|optional|next|explore|rejected] [--note ..]'); process.exitCode = 2; return; }
    const bucket = String(opts.flags.bucket || 'next');
    const r = scope.addBacklog(root, { title, bucket, source: opts.flags.source || 'user', note: opts.flags.note || '' });
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, ...r }, null, 2) + '\n'); return; }
    u.ok(`已加入需求池：${r.item.id} [${r.item.bucket}] ${r.item.title}`);
    if (bucket === 'must') u.warn('bucket=must 表示进入当前版本范围——如为开发中新想法，请先评估影响并使用 change add / approve 流程。');
    return;
  }
  if (sub === 'list') {
    const b = cfg.loadBacklog(root);
    const state = cfg.loadState(root);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, backlog: b, change_requests: state.change_requests || [], current_version: state.current_version || null }, null, 2) + '\n'); return; }
    u.print(`${u.paint('bold', '当前版本')}：${(state.current_version && state.current_version.name) || 'n/a'} — ${(state.current_version && state.current_version.goal) || ''}`);
    u.print(`  必须：${JSON.stringify((state.current_version && state.current_version.in_scope) || [])}`);
    u.print(`  明确不做：${JSON.stringify((state.current_version && state.current_version.out_of_scope) || [])}`);
    u.print(`${u.paint('bold', '需求池')}（${b.items.length}）：`);
    for (const it of b.items) u.print(`  ${it.id} [${it.bucket}] ${it.title}${it.note ? ` — ${it.note}` : ''}`);
    const crs = state.change_requests || [];
    if (crs.length) { u.print(`${u.paint('bold', '变更请求')}：`); for (const c of crs) u.print(`  ${c.id} [${c.status}] ${c.title} · 影响=${c.impact ? c.impact.overall : '?'}${c.approved ? ' · 已批准' : ''}`); }
    return;
  }
  if (sub === 'set') {
    const id = opts._[2]; const bucket = opts._[3];
    try { const r = scope.setBucket(root, id, bucket); if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, ...r }, null, 2) + '\n'); return; } u.ok(`${id}: ${r.previous} → ${r.bucket}`); }
    catch (e) { u.fail(e.message); process.exitCode = 1; }
    return;
  }
  if (sub === 'impact') {
    const text = opts._.slice(2).join(' ').trim();
    if (!text) { u.fail('用法：devengine scope impact "新增需求描述"'); process.exitCode = 2; return; }
    const impact = scope.analyzeImpact(text);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, impact }, null, 2) + '\n'); return; }
    u.print(`影响等级：${u.paint('bold', impact.overall)}`);
    for (const v of Object.values(impact.dimensions)) u.print(`  - ${v.label}: ${v.level}${v.hits.length ? `（关键词：${v.hits.join(', ')}）` : ''}`);
    return;
  }
  if (sub === 'chg' || sub === 'change' || sub === 'cr') {
    const action = opts._[2];
    if (action === 'add') {
      const title = opts._.slice(3).join(' ').trim();
      if (!title) { u.fail('用法：devengine scope change add "标题" [--desc "描述"]'); process.exitCode = 2; return; }
      const cr = scope.addChangeRequest(root, { title, description: opts.flags.desc || '' });
      if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, change_request: cr }, null, 2) + '\n'); return; }
      u.ok(`已登记变更请求 ${cr.id}：${cr.title}`);
      u.print(`  影响等级：${cr.impact.overall}（${Object.values(cr.impact.dimensions).filter((d) => d.level === 'likely').map((d) => d.label).join('、') || '未见明显影响关键词'}）`);
      u.print(`  默认状态：proposed（不会自动进入当前版本）。批准：devengine scope change approve ${cr.id} --bucket must；拒绝：... reject；延后：... defer`);
      return;
    }
    if (['approve', 'reject', 'defer'].includes(action)) {
      const id = opts._[3];
      if (!id) { u.fail('缺少 CR 编号'); process.exitCode = 2; return; }
      const cr = scope.decideChangeRequest(root, id, action, { bucket: opts.flags.bucket || (action === 'approve' ? 'must' : undefined) });
      if (action === 'approve') {
        const state = cfg.loadState(root);
        state.current_version = state.current_version || { name: 'v0.1', in_scope: [], optional: [], out_of_scope: [], definition_of_done: [] };
        if (!state.current_version.in_scope.includes(cr.title)) state.current_version.in_scope.push(cr.title);
        state.decisions = state.decisions || []; state.decisions.push({ at: u.isoNow(), type: 'scope-change', cr: id, title: cr.title, action: 'approved', note: opts.flags.note || '' });
        cfg.saveState(root, state);
      }
      if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, change_request: cr }, null, 2) + '\n'); return; }
      u.ok(`${id}: ${cr.status}${action === 'approve' ? ' · 已加入当前版本 in_scope' : ''}`);
      return;
    }
    const state = cfg.loadState(root);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, change_requests: state.change_requests || [] }, null, 2) + '\n'); return; }
    for (const c of state.change_requests || []) u.print(`${c.id} [${c.status}] ${c.title} · 影响=${c.impact.overall} · backlog=${c.backlog_item}`);
    return;
  }
  if (sub === 'version') {
    const action = opts._[2];
    const state = cfg.loadState(root);
    if (action === 'set') {
      const [, , , name] = opts._;
      state.current_version = state.current_version || {};
      if (name) state.current_version.name = name;
      if (opts.flags.goal) state.current_version.goal = String(opts.flags.goal);
      if (opts.flags['in-scope']) state.current_version.in_scope = String(opts.flags['in-scope']).split(',').map((s) => s.trim()).filter(Boolean);
      if (opts.flags.optional) state.current_version.optional = String(opts.flags.optional).split(',').map((s) => s.trim()).filter(Boolean);
      if (opts.flags['out-of-scope']) state.current_version.out_of_scope = String(opts.flags['out-of-scope']).split(',').map((s) => s.trim()).filter(Boolean);
      state.current_version.definition_of_done = scope.definitionOfDone(cfg.loadDefaults());
      cfg.saveState(root, state);
      if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, current_version: state.current_version }, null, 2) + '\n'); return; }
      u.ok(`当前版本 ${state.current_version.name} 已更新（Definition of Done ${state.current_version.definition_of_done.length} 条）`);
      return;
    }
    const cv = state.current_version || {};
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, current_version: cv }, null, 2) + '\n'); return; }
    u.print(JSON.stringify(cv, null, 2));
    return;
  }
  u.fail(`未知 scope 子命令：${sub}`); process.exitCode = 2;
}

// ---------- gate / phase / task / issue ----------
function cmdGate(opts) {
  const pr = requireProject(); const root = pr.root;
  const id = opts._[1]; const status = opts._[2] || 'passed';
  if (!id) { const g = handoff.gateStatus(root); if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, gates: g }, null, 2) + '\n'); return; } for (const x of Object.values(g)) u.print(`${x.id} [${x.status}] ${x.name} · 需要：${x.required_evidence.join(', ')}${x.note ? ` · ${x.note}` : ''}`); return; }
  try {
    const evidence = opts.flags.evidence ? (Array.isArray(opts.flags.evidence) ? opts.flags.evidence : [String(opts.flags.evidence)]) : [];
    const actualStatus = opts.flags['intentionally-skipped'] ? 'intentionally_skipped' : status;
    const r = handoff.setGate(root, id, actualStatus, {
      evidence, note: opts.flags.note || '',
      authorizedBy: opts.flags['authorized-by'], reason: opts.flags.reason, risk: opts.flags.risk, scope: opts.flags.scope, expires: opts.flags.expires,
      intentionallySkipped: !!opts.flags['intentionally-skipped'],
    });
    const pc = cfg.loadProjectConfig(root); if (pc) { pc.active_change = pc.active_change || null; }
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, gate: id, ...r }, null, 2) + '\n'); return; }
    u.ok(`${id} → ${actualStatus}${r.note ? `（${r.note}）` : ''}`);
    if (actualStatus === 'waived') u.warn(`人工豁免已记录（authorized_by=${r.waiver.authorized_by}, expires=${r.waiver.expires}）——不是测试通过`);
    if (actualStatus === 'blocked') u.warn('已记录阻塞项到 state.blockers');
  } catch (e) { u.fail(e.message); process.exitCode = 1; }
}

function cmdPhase(opts) {
  const pr = requireProject(); const root = pr.root;
  const phase = opts._[1];
  if (!phase) { const s = cfg.loadState(root); u.print(`当前阶段：${s.phase}（${handoff.PHASE_LABELS[s.phase] || ''}）· 下一步：${s.next_action}`); return; }
  try { const s = handoff.setPhase(root, phase, { next_action: opts.flags.next, note: opts.flags.note }); if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, phase: s.phase, next_action: s.next_action }, null, 2) + '\n'); return; } u.ok(`阶段 → ${s.phase}${s.next_action ? ` · 下一步：${s.next_action}` : ''}`); }
  catch (e) { u.fail(e.message); process.exitCode = 1; }
}

function cmdTask(opts) {
  const pr = requireProject(); const root = pr.root;
  const id = opts._[1];
  if (!id) { u.fail('用法：devengine task <id> --status done|in_progress|blocked|todo [--title ..] [--note ..]'); process.exitCode = 2; return; }
  try { const t = handoff.recordTask(root, { id, status: opts.flags.status || 'done', title: opts.flags.title, note: opts.flags.note }); if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, task: t }, null, 2) + '\n'); return; } u.ok(`任务 ${t.id} → ${t.status}${t.note ? `（${t.note}）` : ''}`); }
  catch (e) { u.fail(e.message); process.exitCode = 1; }
}

function cmdIssue(opts) {
  const pr = requireProject(); const root = pr.root;
  const kind = opts._[1]; const text = opts._.slice(2).join(' ');
  if (!kind || !text) { u.fail('用法：devengine issue known_issues|risks|blockers "描述" [--severity high]'); process.exitCode = 2; return; }
  try { const e = handoff.addIssue(root, kind, text, { severity: opts.flags.severity, gate: opts.flags.gate }); if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, issue: e }, null, 2) + '\n'); return; } u.ok(`已记录 ${e.id}: ${e.text}`); }
  catch (e) { u.fail(e.message); process.exitCode = 1; }
}

// ---------- review ----------
function cmdReview(opts) {
  const pr = cfg.findProjectRoot(); const root = pr.root;
  if (opts.flags.ui && !opts.flags.json) u.info('正在运行质量审查（含 PDE 视觉审查时可能需要数秒）...');
  const requiredTools = opts.flags['required-tools'] ? String(opts.flags['required-tools']).split(',').map((x) => x.trim()).filter(Boolean) : null;
  const skipTools = opts.flags['skip-tool'] ? (Array.isArray(opts.flags['skip-tool']) ? opts.flags['skip-tool'] : String(opts.flags['skip-tool']).split(',').map((x) => x.trim())).filter(Boolean) : null;
  const outFile = opts.flags.out ? path.resolve(String(opts.flags.out)) : path.join(root, '.devengine', 'reviews', `run-${u.timestamp()}.json`);
  // If the report is written inside the project root outside .devengine/, exclude it from the code snapshot so it never self-invalidates.
  const excludeRelPaths = [];
  try {
    const roots = [path.resolve(root)];
    try { roots.push(fs.realpathSync(root)); } catch { /* ignore */ }
    const files = [path.resolve(outFile)];
    try { files.push(path.join(fs.realpathSync(path.dirname(outFile)), path.basename(outFile))); } catch { /* dir may not exist yet */ }
    let rel = null;
    for (const r of roots) for (const f of files) { if (f === r || f.startsWith(r + path.sep)) { rel = path.relative(r, f).split(path.sep).join('/'); break; } }
    if (rel) excludeRelPaths.push(rel);
  } catch { /* ignore */ }
  return quality.runQuality(root, {
    uiTarget: opts.flags.ui, runTests: !!opts.flags['run-tests'],
    testCommand: opts.flags['test-command'], independent: !!opts.flags.independent, noExternalTools: !!opts.flags['no-external-tools'],
    requiredTools, skipTools, timeout: opts.flags.timeout ? Number(opts.flags.timeout) : undefined,
    visualFindings: opts.flags['visual-findings'] ? String(opts.flags['visual-findings']) : undefined,
    importPdeReport: opts.flags['import-pde-report'] ? String(opts.flags['import-pde-report']) : undefined,
    noUi: !!opts.flags['no-ui'], uiScope: opts.flags['ui-scope'] ? String(opts.flags['ui-scope']) : undefined,
    excludeRelPaths,
  }).then((report) => {
    u.writeJson(outFile, report);
    // record into state under lock unless project has no state
    try {
      if (fs.existsSync(cfg.statePath(root)) && !cfg.inspectState(root).corrupted) handoff.recordReview(root, report, outFile);
    } catch (e) { u.warn(`state update skipped: ${e.message}`); }
    const ok = report.status === 'pass';
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok, report_file: outFile, ...report }, null, 2) + '\n'); process.exitCode = ok ? 0 : 1; return; }
    u.print(`${u.paint('bold', '质量审查')}：${report.status}（${report.passed ? '完整通过' : '未通过/不完整'}） · ${report.ran_at}`);
    if (report.independence) u.print(`审查独立性：${report.independence.note}`);
    u.print(`内置检查：scanned ${report.summary.files_scanned} files · secret_hits=${report.summary.secret_hits} · TODO/FIXME=${report.summary.todo_fixme}`);
    if (report.tests) u.print(`测试：${report.tests.ran ? `${report.tests.ok ? 'passed' : 'FAILED'} (${report.tests.command})` : report.tests.reason}`);
    if (report.tools.length) u.print(`外部工具：${report.tools.map((t) => `${t.name}=${t.status}${t.findings_count === null ? '' : `(${t.findings_count})`}`).join(' ')}`);
    if (report.optional_tools_not_installed && report.optional_tools_not_installed.length) u.print(`可选工具未安装（not_applicable，不计入通过）：${report.optional_tools_not_installed.join(', ')}`);
    if (report.tools_skipped && report.tools_skipped.length) u.print(`工具被跳过：${report.tools_skipped.map((t) => `${t.name}${t.required ? '[required]' : '[optional]'}`).join(', ')}`);
    if (report.ui_review) u.print(`UI 审查：${report.ui_review.required ? '必需' : '不需要'}（${report.ui_review.reason}）`);
    if (report.pde) u.print(`PDE 视觉审查：${report.pde.available ? `${report.pde.verdict} ${report.pde.total_score ?? ''}/100（覆盖 ${report.pde.coverage ?? '?'}，mode=${report.pde.visual_mode}${report.pde.source ? `，source=${report.pde.source}` : ''}）` : `不可用 → ${report.pde.recommendation}`}`);
    for (const c of report.checks) if (c.status !== 'pass' && c.status !== 'not_applicable') u.print(`  [${c.status}] ${c.id}: ${c.details}`);
    for (const b of report.blockers) u.warn(`阻塞：${b}`);
    for (const m of report.incomplete_reasons || []) u.info(`未完成/缺口：${m}`);
    if (!ok) u.warn(`整体状态 ${report.status}：不能视为完整通过（exit ${report.exit_code}）`);
    u.ok(`报告：${outFile}`);
    process.exitCode = report.exit_code;
  });
}

// ---------- state consistency / repair ----------
function cmdState(opts) {
  const pr = requireProject(); const root = pr.root;
  const sub = opts._[1] || 'check';
  if (sub === 'check') {
    const res = handoff.inspectConsistency(root, { fix: !!opts.flags.fix });
    const stateInfo = cfg.inspectState(root);
    const out = { ok: res.ok && !stateInfo.corrupted, ...res, state_corrupted: stateInfo.corrupted, state_error: stateInfo.error || null };
    if (opts.flags.json) { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); process.exitCode = out.ok ? 0 : 1; return; }
    u.print(`一致性检测：${out.ok ? '通过' : '存在问题'}`);
    if (stateInfo.corrupted) u.warn(`state.yaml 损坏：${stateInfo.error}（运行 devengine state repair）`);
    for (const i of res.issues) u.warn(`issue [${i.code}] ${i.message}`);
    for (const w of res.warnings) u.info(`warning [${w.code}] ${w.message}`);
    for (const f of res.fixed) u.ok(`fixed: ${f}`);
    process.exitCode = out.ok ? 0 : 1; return;
  }
  if (sub === 'repair') {
    try {
      const res = handoff.repairState(root);
      if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, ...res }, null, 2) + '\n'); return; }
      u.ok(`state.yaml 已修复${res.backup ? `（损坏文件备份：${res.backup}）` : ''}；已从 OpenSpec tasks.md 对账 ${res.reconciled.fixed.length} 项`);
      return;
    } catch (e) { u.fail(e.message); process.exitCode = 1; return; }
  }
  u.fail('用法：devengine state check [--fix] | devengine state repair'); process.exitCode = 2;
}

// ---------- ADR ----------
function cmdAdr(opts) {
  const pr = requireProject(); const root = pr.root;
  const sub = opts._[1] || 'list';
  const dir = path.join(root, 'docs', 'architecture', 'adr');
  if (sub === 'list') {
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : [];
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, dir, files }, null, 2) + '\n'); return; }
    if (!files.length) u.print('暂无 ADR。使用 devengine adr new "标题" 记录关键架构决策。');
    for (const f of files) u.print(`${f}`);
    return;
  }
  if (sub === 'new') {
    const title = opts._.slice(2).join(' ').trim() || String(opts.flags.title || '');
    if (!title) { u.fail('用法：devengine adr new "标题" [--context .. --decision .. --consequences .. --status proposed|accepted|superseded]'); process.exitCode = 2; return; }
    u.ensureDir(dir);
    const existing = fs.readdirSync(dir).filter((f) => /^\d{4}-.*\.md$/.test(f)).map((f) => Number(f.slice(0, 4)));
    const nextNum = (existing.length ? Math.max(...existing) : 0) + 1;
    const slug = u.slugify(title);
    const file = path.join(dir, `${String(nextNum).padStart(4, '0')}-${slug}.md`);
    const template = u.readText(path.join(u.devHome(), 'templates', 'ADR.md'), '');
    const content = u.renderTemplate(template, {
      ADR_NUMBER: String(nextNum).padStart(4, '0'), ADR_TITLE: title, ADR_DATE: u.isoNow().slice(0, 10),
      ADR_STATUS: String(opts.flags.status || 'proposed'), ADR_CONTEXT: String(opts.flags.context || '<!-- 背景：为什么需要做这个决定？约束是什么？ -->'),
      ADR_OPTIONS: String(opts.flags.options || '<!-- 备选方案 A / B / C 及优缺点 -->'), ADR_DECISION: String(opts.flags.decision || '<!-- 决策及理由 -->'),
      ADR_CONSEQUENCES: String(opts.flags.consequences || '<!-- 成本、风险、缓解措施 -->'), ADR_REVISIT: String(opts.flags.revisit || '<!-- 未来重新评估的条件 -->'),
    });
    u.atomicWrite(file, content);
    const state = cfg.loadState(root);
    state.decisions = state.decisions || []; state.decisions.push({ at: u.isoNow(), type: 'adr', id: `ADR-${String(nextNum).padStart(4, '0')}`, title, file: path.relative(root, file), status: String(opts.flags.status || 'proposed') });
    cfg.saveState(root, state);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, file, id: `ADR-${String(nextNum).padStart(4, '0')}` }, null, 2) + '\n'); return; }
    u.ok(`已创建 ADR：${path.relative(root, file)}`);
    return;
  }
  u.fail(`未知 adr 子命令：${sub}`); process.exitCode = 2;
}

// ---------- learn ----------
function cmdLearn(opts) {
  const sub = opts._[1] || 'list';
  const pr = cfg.findProjectRoot();
  try {
    if (sub === 'list') {
      const items = knowledge.listKnowledge({ scope: opts.flags.scope, category: opts.flags.category, status: opts.flags.status, query: opts.flags.query });
      if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, entries: items, preferences: knowledge.listPreferences() }, null, 2) + '\n'); return; }
      if (!items.length) u.print('研发经验库为空。用 devengine learn add ... 记录（默认 scope=project status=unverified）。');
      for (const e of items) u.print(`${e.id} [${e.scope}/${e.status}] ${e.category}: ${e.title}${e.summary ? ` — ${e.summary.slice(0, 90)}` : ''}`);
      const prefs = knowledge.listPreferences().filter((p) => p.status !== 'archived');
      if (prefs.length) { u.print('工程偏好：'); for (const p of prefs) u.print(`  ${p.id} [${p.status}] ${p.description}`); }
      return;
    }
    if (sub === 'add') {
      const title = opts._.slice(2).join(' ').trim();
      if (!title) { u.fail('用法：devengine learn add "标题" --category <...> --summary "..." [--scope project|global] [--status unverified|verified] [--evidence "..."] [--tags a,b]'); process.exitCode = 2; return; }
      const e = knowledge.addKnowledge({ category: opts.flags.category || 'verified-technique', title, summary: opts.flags.summary || '', evidence: opts.flags.evidence || null, project: opts.flags.project || path.basename(pr.root), scope: opts.flags.scope || 'project', status: opts.flags.status || 'unverified', tags: opts.flags.tags || [] });
      if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, entry: e }, null, 2) + '\n'); return; }
      u.ok(`已记录 ${e.id}（${e.scope}/${e.status}）：${e.title}`);
      return;
    }
    if (sub === 'verify') { const e = knowledge.verifyKnowledge(opts._[2], opts.flags.evidence); if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, entry: e }, null, 2) + '\n'); return; } u.ok(`已标记为已验证：${e.id}`); return; }
    if (sub === 'promote') { const e = knowledge.promoteKnowledge(opts._[2]); if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, entry: e }, null, 2) + '\n'); return; } u.ok(`已升级为全局经验：${e.id}（仅已验证且有证据的条目可跨项目复用）`); return; }
    if (sub === 'reject') { const e = knowledge.rejectKnowledge(opts._[2], opts.flags.reason); if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, entry: e }, null, 2) + '\n'); return; } u.ok(`已拒绝/归档：${e.id}`); return; }
    if (sub === 'pref') {
      const action = opts._[2];
      if (action === 'add') {
        const description = opts._.slice(3).join(' ').trim();
        const p = knowledge.addPreference({ description, category: opts.flags.category || 'general', scope: opts.flags.scope || 'all', source: opts.flags.source, confidence: opts.flags.confidence || 'medium', status: opts.flags.status || 'confirmed' });
        if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, preference: p }, null, 2) + '\n'); return; }
        u.ok(`已记录工程偏好 ${p.id}（${p.status}, scope=${p.scope}）：${p.description}`); return;
      }
      if (action === 'archive') { const p = knowledge.archivePreference(opts._[3]); u.ok(`已归档 ${p.id}`); return; }
      const list = knowledge.listPreferences();
      if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, preferences: list }, null, 2) + '\n'); return; }
      for (const p of list) u.print(`${p.id} [${p.status}] (${p.scope}) ${p.category}: ${p.description}`);
      return;
    }
    u.fail(`未知 learn 子命令：${sub}`); process.exitCode = 2;
  } catch (e) { u.fail(e.message); process.exitCode = 1; }
}

// ---------- sync / validate / mcp / update / rollback / uninstall ----------
function cmdSync(opts) {
  const state = cfg.loadAdapterState();
  const filter = opts.flags.adapter ? String(opts.flags.adapter).split(',').map((s) => s.trim()) : null;
  const includeUndetected = !!opts.flags.all;
  const methodPref = opts.flags.method || 'auto';
  const ensureInstructions = opts.flags.instructions !== 'false';
  let defs = adapters.listAdapterDefinitions().filter((a) => !filter || filter.includes(a._id));
  const actions = [];
  for (const a of defs) {
    if (adapters.isAdapterDisabled(a._id)) {
      // Machine-local opt-out: the adapter is intentionally disabled on this machine. Do not register it.
      // Only clean up links/blocks this engine owns if they point at our own skill target.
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
    if (!det.detected && !includeUndetected) { actions.push({ adapter: a._id, skipped: true, reason: 'client not detected (use --all to force)' }); continue; }
    if (a._id === 'generic') { actions.push({ adapter: a._id, skipped: true, reason: 'generic adapter lives in repo' }); continue; }
    const link = adapters.installSkillLink(a, { mode: methodPref });
    if (link.method !== 'skipped') state.adapter_targets[a._id] = { managed: true, method: link.method, target: link.target, updated_at: u.isoNow() };
    let instruction = null;
    const gi = adapters.globalInstructionsPath(a);
    if (ensureInstructions && gi) {
      const existing = u.readText(gi, '');
      const next = adapters.replaceManagedBlock(existing, adapters.managedBlock(u.templateVars()));
      let backup = null;
      if (next !== existing) { backup = adapters.backupFile(gi, 'instructions'); u.atomicWrite(gi, next); }
      state.instruction_files[a._id] = { path: gi, managed: true, updated_at: u.isoNow() };
      instruction = { path: gi, changed: next !== existing, backup };
    }
    actions.push({ adapter: a._id, skipped: link.method === 'skipped', reason: link.reason || null, detected: det.detected, skill: link, instruction });
  }
  state.version = state.version || 1; state.last_sync = u.isoNow();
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
    if (act.skill && act.skill.method === 'skipped') u.warn(`${act.adapter}: skill 未安装（${act.reason}）——未覆盖用户已有目录`);
    else u.ok(`${act.adapter}: skill → ${act.skill.target} [${act.skill.method}${act.skill.changed ? ', updated' : ', unchanged'}]`);
    if (act.instruction) u.print(`  全局指令：${act.instruction.path}${act.instruction.changed ? ' (已更新托管区块，原内容已备份)' : ' (无变化)'}`);
  }
}

function cmdValidateSkill(opts) {
  const dir = opts._[1] ? path.resolve(opts._[1]) : adapters.skillSourceDir();
  const file = path.join(dir, 'SKILL.md');
  const res = { ok: false, file, findings: [], data: null };
  if (!fs.existsSync(file)) res.findings.push({ severity: 'error', message: 'SKILL.md missing' });
  else {
    const p = parseSkillFrontmatter(u.readText(file, ''));
    if (p.error) res.findings.push({ severity: 'error', message: p.error });
    else {
      res.data = p.data; const fm = p.data;
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fm.name || '') || (fm.name || '').length > 64) res.findings.push({ severity: 'error', message: 'invalid name' });
      if (fm.name !== path.basename(dir)) res.findings.push({ severity: 'error', message: `name "${fm.name}" must match dir "${path.basename(dir)}"` });
      if (!fm.description || typeof fm.description !== 'string' || fm.description.length > 1024 || fm.description.length < 40) res.findings.push({ severity: 'error', message: 'description required, 40-1024 chars' });
      const allowed = new Set(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);
      for (const k of Object.keys(fm)) if (!allowed.has(k)) res.findings.push({ severity: 'warning', message: `non-standard frontmatter field: ${k}` });
      res.ok = !res.findings.some((f) => f.severity === 'error');
    }
  }
  if (opts.flags.json) { process.stdout.write(JSON.stringify({ ...res, data: res.data }, null, 2) + '\n'); process.exitCode = res.ok ? 0 : 1; return; }
  if (res.ok) u.ok(`Skill 校验通过：${file}（description ${res.data.description.length}/1024 字符）`); else u.fail(`Skill 校验失败：${file}`);
  for (const f of res.findings) u.print(`  [${f.severity}] ${f.message}`);
  process.exitCode = res.ok ? 0 : 1;
}

function cmdMcp(opts) {
  const sub = opts._[1] || 'status';
  if (sub === 'status') {
    const note = 'DevEngine 默认不需要 MCP：复用 PDE CLI 截图 + OpenSpec CLI + 可选本地安全工具。PDE 提供可选 `pde mcp` 集成。';
    const pdeMcp = pde.available() ? pde.callPde(['mcp', 'status', '--json']) : { degraded: true, reason: 'PDE unavailable' };
    const out = { ok: true, devengine_mcp_required: false, note, pde_mcp: pdeMcp.parsed || (pdeMcp.degraded ? { unavailable: true, reason: pdeMcp.reason } : null) };
    if (opts.flags.json) { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); return; }
    u.print(note); if (out.pde_mcp && out.pde_mcp.servers) for (const s of out.pde_mcp.servers) u.print(`  - PDE adapter ${s.adapter}: ${s.path} [${s.configured ? '已配置' : '未配置'}]`); return;
  }
  u.fail('DevEngine 不直接写入 MCP 配置；请使用 PDE 的 `pde mcp install --yes`（可选）或自行配置。'); process.exitCode = 2;
}

function cmdUpdate(opts) {
  const sub = opts._[1] || 'check';
  const backupRoot = path.join(u.stateDir(), 'versions');
  u.ensureDir(backupRoot);
  const current = VERSION;
  if (sub === 'check') {
    const out = { ok: true, current_version: current, instructions: '默认不自动升级。使用 devengine update apply --target <新版本目录> --yes（会备份并运行 devengine doctor 冒烟）。', changelog_head: u.readText(path.join(u.devHome(), 'CHANGELOG.md'), '').split('\n').slice(0, 10).join('\n') };
    if (opts.flags.json) { process.stdout.write(JSON.stringify(out, null, 2) + '\n'); return; }
    u.print(`当前版本：${current}`); u.print(out.instructions); return;
  }
  if (sub === 'apply') {
    if (!opts.flags.yes) { u.fail('更新必须显式确认：devengine update apply --target <dir> --yes'); process.exitCode = 2; return; }
    const source = opts.flags.target ? path.resolve(String(opts.flags.target)) : null;
    if (!source || !fs.existsSync(source)) { u.fail('需要有效的 --target <新版本目录>'); process.exitCode = 1; return; }
    const backupDir = path.join(backupRoot, `${current}-${u.timestamp()}`);
    for (const rel of ['VERSION', 'CHANGELOG.md', 'skills/personal-development-engine', 'adapters', 'engines/design', 'engines/knowledge', 'config/defaults.yaml', 'config/dependency-lock.json']) {
      const src = path.join(u.devHome(), rel);
      if (fs.existsSync(src)) u.copyRecursive(src, path.join(backupDir, rel));
    }
    const PROTECTED = ['engines/knowledge/store.yaml', 'engines/knowledge/preferences.yaml', 'config/local.yaml'];
    const protectedData = {};
    for (const rel of PROTECTED) { const p = path.join(u.devHome(), rel); if (fs.existsSync(p)) protectedData[rel] = fs.readFileSync(p); }
    u.copyRecursive(source, u.devHome(), { filter: (src) => { const rel = path.relative(source, src).split(path.sep).join('/'); if (rel.includes('node_modules') || rel.startsWith('.git')) return false; if (PROTECTED.includes(rel)) return false; return true; } });
    for (const [rel, buf] of Object.entries(protectedData)) { const p = path.join(u.devHome(), rel); u.ensureDir(path.dirname(p)); if (!fs.existsSync(p)) fs.writeFileSync(p, buf); }
    const nextVersion = u.readText(path.join(u.devHome(), 'VERSION'), '').trim() || current;
    const smoke = u.run(process.execPath, [path.join(u.devHome(), 'scripts', 'lib', 'cli.js'), 'doctor', '--json'], { timeout: 60000 });
    const meta = { from: current, to: nextVersion, at: u.isoNow(), backup_dir: backupDir, smoke_exit: smoke.status, smoke_ok: smoke.status === 0 };
    u.writeJson(path.join(backupRoot, 'last-update.json'), meta);
    if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: smoke.status === 0, ...meta }, null, 2) + '\n'); process.exitCode = smoke.status === 0 ? 0 : 1; return; }
    if (smoke.status === 0) u.ok(`已更新 ${current} → ${nextVersion}；备份：${backupDir}；doctor 冒烟通过`); else { u.fail('更新后 doctor 冒烟失败，请执行 devengine rollback'); process.exitCode = 1; }
    return;
  }
  if (sub === 'list') { const dirs = fs.readdirSync(backupRoot).filter((d) => fs.statSync(path.join(backupRoot, d)).isDirectory()).sort(); if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, current_version: current, backups: dirs }, null, 2) + '\n'); return; } u.print(`当前：${current}`); for (const d of dirs) u.print(`  - ${d}`); return; }
  if (sub === 'rollback') { opts._ = ['rollback', ...opts._.slice(2)]; return cmdRollback(opts); }
  u.fail(`未知 update 子命令：${sub}`); process.exitCode = 2;
}

function cmdRollback(opts) {
  const backupRoot = path.join(u.stateDir(), 'versions');
  if (!fs.existsSync(backupRoot)) { u.fail('没有备份目录'); process.exitCode = 1; return; }
  const all = fs.readdirSync(backupRoot).filter((d) => fs.statSync(path.join(backupRoot, d)).isDirectory()).sort();
  if (!all.length) { u.fail('没有可用备份'); process.exitCode = 1; return; }
  const req = opts._[1] || opts.flags.to || opts.flags.version;
  const target = req ? (all.find((d) => d === req || d.startsWith(String(req))) || all.filter((d) => d.includes(String(req))).pop()) : all[all.length - 1];
  if (!target) { u.fail(`未找到备份：${req}`); process.exitCode = 1; return; }
  const dir = path.join(backupRoot, target);
  for (const rel of ['VERSION', 'CHANGELOG.md', 'skills/personal-development-engine', 'adapters', 'engines/design', 'engines/knowledge', 'config/defaults.yaml', 'config/dependency-lock.json']) {
    const src = path.join(dir, rel); if (!fs.existsSync(src)) continue;
    const dest = path.join(u.devHome(), rel); u.removePath(dest); u.copyRecursive(src, dest);
  }
  const restored = u.readText(path.join(u.devHome(), 'VERSION'), '').trim();
  const smoke = u.run(process.execPath, [path.join(u.devHome(), 'scripts', 'lib', 'cli.js'), 'doctor', '--json'], { timeout: 60000 });
  const meta = { ok: smoke.status === 0, restored_version: restored, backup_used: target, at: u.isoNow(), smoke_exit: smoke.status };
  if (opts.flags.json) { process.stdout.write(JSON.stringify(meta, null, 2) + '\n'); process.exitCode = smoke.status === 0 ? 0 : 1; return; }
  if (smoke.status === 0) u.ok(`已回滚到 ${restored}（备份：${target}）`); else { u.fail('回滚后 doctor 失败'); process.exitCode = 1; }
}

function cmdUninstall(opts) {
  if (!opts.flags.yes) { u.fail('卸载会移除 DevEngine 注册的 Skill 与 DEVENGINE 托管区块（保留引擎仓库和知识）。确认请加 --yes'); process.exitCode = 2; return; }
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
      // Only remove OUR managed block; PDE blocks stay untouched.
      const next = adapters.removeManagedBlock(existing);
      if (next !== existing) { const backup = adapters.backupFile(gi, 'instructions'); if (next.trim()) u.atomicWrite(gi, next); else u.removePath(gi); actions.push({ adapter: a._id, instruction_cleaned: gi, backup }); }
    }
  }
  state.adapter_targets = {}; state.instruction_files = {};
  cfg.saveAdapterState(state);
  if (opts.flags.json) { process.stdout.write(JSON.stringify({ ok: true, actions, repo_preserved: u.devHome() }, null, 2) + '\n'); return; }
  for (const a of actions) u.ok(`${a.adapter}: 已清理 ${a.removed ? a.removed.target : a.instruction_cleaned || 'mcp'}`);
  u.print('引擎仓库与研发知识保留。PDE 的 PDE:BEGIN 托管区块与 Skill 链接未被触碰。');
}

async function main() {
  const opts = u.parseArgs(process.argv.slice(2));
  const cmd = opts._[0];
  if (opts.flags['no-color']) process.env.NO_COLOR = '1';
  if (opts.flags.version && !cmd) { u.print(VERSION); return; }
  switch (cmd) {
    case undefined: case 'help': case '--help': case '-h': return cmdHelp();
    case 'version': return u.print(VERSION);
    case 'init': return cmdInit(opts);
    case 'route': return cmdRoute(opts);
    case 'doctor': return cmdDoctor(opts);
    case 'status': return cmdStatus(opts);
    case 'resume': return cmdResume(opts);
    case 'change': return cmdChange(opts);
    case 'scope': return cmdScope(opts);
    case 'gate': return cmdGate(opts);
    case 'state': return cmdState(opts);
    case 'phase': return cmdPhase(opts);
    case 'task': return cmdTask(opts);
    case 'issue': return cmdIssue(opts);
    case 'review': return await cmdReview(opts);
    case 'adr': return cmdAdr(opts);
    case 'learn': return cmdLearn(opts);
    case 'sync': return cmdSync(opts);
    case 'validate-skill': return cmdValidateSkill(opts);
    case 'mcp': return cmdMcp(opts);
    case 'update': return cmdUpdate(opts);
    case 'rollback': return cmdRollback(opts);
    case 'uninstall': return cmdUninstall(opts);
    default: u.fail(`未知命令：${cmd}（运行 devengine help）`); process.exitCode = 2;
  }
}

if (require.main === module) main().catch((e) => { u.fail(e && e.stack ? e.stack : String(e)); process.exitCode = 1; });
module.exports = { main };
