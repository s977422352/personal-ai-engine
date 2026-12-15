'use strict';

/**
 * Project persistent memory, evidence-driven stage gates, consistency checks and cross-model handoff.
 *
 * Sources of truth:
 *   - .devengine/state.yaml       project state (single authoritative status file)
 *   - openspec/specs + changes    requirements & task checklists (OpenSpec)
 *   - .devengine/handoff.yaml     generated snapshot for handoff
 *   - AGENTS.md (managed block)   generated handoff snapshot for AGENTS.md-reading clients
 *
 * Gates G0–G4 stay flexible (passed allowed with a note/evidence string).
 * Gate G5 requires a validated review report bound to the CURRENT code snapshot.
 * Gate G6 requires a valid release checklist AND G5 passed/waived (with current snapshot).
 * Manual waivers are recorded explicitly (authorizer/reason/risk/scope/expiry) with status `waived`,
 * never disguised as `passed`. Code changes invalidate snapshot-bound gates automatically.
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');
const pde = require('./pde');
const openspec = require('./openspec');
const scanner = require('./scanner');
const snapshot = require('./snapshot');
const quality = require('./quality');

const PHASES = ['idea', 'discovery', 'definition', 'business-flow', 'design', 'architecture', 'planning', 'implementation', 'quality', 'release', 'feedback'];
const PHASE_LABELS = {
  idea: 'Phase 0 Idea 想法', discovery: 'Phase 1 Discovery 产品探索', definition: 'Phase 2 Definition 产品定义',
  'business-flow': 'Phase 3 Business Flow 业务流程', design: 'Phase 4 Design (PDE)', architecture: 'Phase 5 Architecture',
  planning: 'Phase 6 Planning', implementation: 'Phase 7 Implementation', quality: 'Phase 8 Quality',
  release: 'Phase 9 Release', feedback: 'Phase 10 Feedback',
};

const GATES = {
  G0: { name: '价值与需求验证', required: ['problem', 'target_users', 'value_hypothesis', 'alternatives', 'exit_criteria'], scope: ['explore', 'full'], evidence_driven: false },
  G1: { name: '产品范围和 MVP 确认', required: ['mvp_in_scope', 'out_of_scope', 'success_metrics'], scope: ['standard', 'full'], evidence_driven: false },
  G2: { name: '核心业务流程和交互方案确认', required: ['user_flows', 'interaction_plan'], scope: ['full'], evidence_driven: false },
  G3: { name: '关键技术风险和架构确认', required: ['architecture_decision', 'key_risks', 'poc_or_rationale'], scope: ['full', 'rescue'], evidence_driven: false },
  G4: { name: '研发任务与验收标准准备完成', required: ['tasks', 'acceptance_criteria'], scope: ['standard', 'full', 'rescue'], evidence_driven: false },
  G5: { name: '功能及工程质量验收', required: ['valid_review_report', 'tests_or_checks', 'no_blocking_issues'], scope: ['quick', 'standard', 'full', 'rescue'], evidence_driven: true },
  G6: { name: '发布准备完成', required: ['release_checklist', 'g5_passed_or_waived', 'version_and_changelog', 'rollback_plan'], scope: ['full'], evidence_driven: true },
  G7: { name: '实际反馈与复盘', required: ['actual_feedback', 'metrics', 'lessons'], scope: ['full'], evidence_driven: false },
};

const WAIVER_REQUIRED = ['authorized_by', 'reason', 'risk', 'scope', 'expires'];

function gateStatus(root) {
  const state = cfg.inspectState(root).state;
  const projectCfg = cfg.loadProjectConfig(root) || {};
  const out = {};
  for (const [id, def] of Object.entries(GATES)) {
    const raw = state.stage_gates ? state.stage_gates[id] : null;
    const rec = raw && typeof raw === 'object' ? raw : { status: raw || 'pending' };
    const status = rec.status || 'pending';
    out[id] = {
      id, name: def.name, status, scope: def.scope, evidence_driven: def.evidence_driven,
      required_evidence: def.required, evidence: rec.evidence || [], note: rec.note || '',
      waiver: rec.waiver || null, evidence_valid: rec.evidence_valid === undefined ? null : rec.evidence_valid,
      code_snapshot: rec.code_snapshot ? snapshot.shortSummary(rec.code_snapshot) : null,
      requirements_fingerprint: rec.requirements_snapshot && rec.requirements_snapshot.fingerprint ? rec.requirements_snapshot.fingerprint : null,
      decided_at: rec.decided_at || null,
    };
  }

  // G5 effective status: validate linked evidence against CURRENT code + requirements + policy.
  const g5 = state.stage_gates && state.stage_gates.G5;
  if (g5 && typeof g5 === 'object' && g5.status === 'passed') {
    const reportPath = g5.evidence && g5.evidence[0] ? path.resolve(root, String(g5.evidence[0])) : (g5.report ? path.resolve(root, String(g5.report)) : null);
    const v = reportPath ? quality.validateReviewEvidence(reportPath, root, projectCfg) : { valid: false, reasons: ['G5 passed record has no linked review report evidence'] };
    if (!v.valid) {
      out.G5.recorded_status = 'passed';
      out.G5.status = 'invalidated';
      out.G5.invalidation_reasons = v.reasons;
    }
  }

  // Human waivers: validate expiry AND applicability to current code/requirements.
  for (const [id, g] of Object.entries(out)) {
    if (g.status === 'waived' && g.waiver) {
      const w = g.waiver;
      const reasons = [];
      if (w.expires) {
        const exp = Date.parse(w.expires + (String(w.expires).length <= 10 ? 'T23:59:59Z' : ''));
        if (Number.isFinite(exp) && Date.now() > exp) reasons.push(`waiver expired at ${w.expires}`);
      }
      if (w.code_snapshot && w.code_snapshot.fingerprint) {
        try {
          const cmpCode = snapshot.compare(root, w.code_snapshot);
          if (!cmpCode.same) reasons.push(`code changed since waiver was granted (${cmpCode.reasons.join('; ')})`);
        } catch (e) { reasons.push(`code snapshot comparison failed: ${e.message}`); }
      }
      if (w.requirements_snapshot && w.requirements_snapshot.fingerprint) {
        try {
          const cmpReq = snapshot.compareRequirements(root, w.requirements_snapshot);
          if (!cmpReq.same) reasons.push(`requirements scope changed since waiver was granted (${cmpReq.reasons.join('; ')})`);
        } catch (e) { reasons.push(`requirements snapshot comparison failed: ${e.message}`); }
      }
      if (reasons.length) {
        const expiredOnly = reasons.every((r) => /expired/.test(r));
        out[id].recorded_status = 'waived';
        out[id].status = expiredOnly ? 'expired' : 'invalidated';
        out[id].invalidation_reasons = reasons;
        out[id].expired_reason = expiredOnly ? reasons[0] : undefined;
      }
    }
  }

  // G6 = release readiness: checklist must still exist with matching sha256, snapshots must match, and G5 must be valid.
  const g6 = state.stage_gates && state.stage_gates.G6;
  if (g6 && typeof g6 === 'object' && g6.status === 'passed') {
    const reasons = [];
    if (!['passed', 'waived'].includes(out.G5.status)) reasons.push(`G5 is ${out.G5.status}; release preparation cannot remain valid without accepted quality gate`);
    const rc = g6.release_checklist || null;
    if (!rc || !rc.path) reasons.push('G6 record has no release_checklist reference');
    else {
      const absChecklist = path.resolve(root, String(rc.path));
      if (!fs.existsSync(absChecklist)) reasons.push(`release checklist file no longer exists: ${rc.path}`);
      else {
        const currentHash = u.sha256Text(u.readText(absChecklist, ''));
        if (!rc.sha256 || rc.sha256 !== currentHash) reasons.push('release checklist content changed since G6 approval (sha256 mismatch)');
        const relNow = quality.validateReleaseEvidence(absChecklist);
        if (!relNow.valid) reasons.push(`release checklist no longer valid: ${relNow.reasons.join('; ')}`);
      }
    }
    if (g6.requirements_snapshot && g6.requirements_snapshot.fingerprint) {
      const cmpReq = snapshot.compareRequirements(root, g6.requirements_snapshot);
      if (!cmpReq.same) reasons.push(`requirements scope changed after G6 approval (${cmpReq.reasons.join('; ')})`);
    }
    if (g6.code_snapshot && g6.code_snapshot.fingerprint) {
      const cmpCode = snapshot.compare(root, g6.code_snapshot.code && g6.code_snapshot.code.fingerprint ? g6.code_snapshot.code : g6.code_snapshot);
      if (!cmpCode.same) reasons.push(`code changed after release gate snapshot (${cmpCode.reasons.join('; ')})`);
    }
    if (reasons.length) {
      const firstInvalid = reasons.some((r) => /G5/.test(r));
      out.G6.recorded_status = 'passed';
      out.G6.status = firstInvalid ? 'invalidated' : 'invalidated';
      out.G6.invalidation_reasons = reasons;
    }
  }
  // G6 intentionally_skipped / waived validity handled by waiver loop above (waived) and as-is (intentionally_skipped).
  return out;
}

function validateWaiver(opts) {
  const missing = WAIVER_REQUIRED.filter((k) => !opts[k] || String(opts[k]).trim() === '');
  if (missing.length) return { ok: false, reason: `waiver requires ${WAIVER_REQUIRED.join(', ')} (missing: ${missing.join(', ')})` };
  const exp = String(opts.expires);
  const expTs = Date.parse(exp + (exp.length <= 10 ? 'T23:59:59Z' : ''));
  if (!Number.isFinite(expTs)) return { ok: false, reason: 'waiver expires must be an ISO date (YYYY-MM-DD) or timestamp' };
  if (expTs <= Date.now()) return { ok: false, reason: 'waiver expires must be in the future' };
  return { ok: true };
}

function setGate(root, id, status, opts = {}) {
  if (!GATES[id]) throw new Error(`unknown gate: ${id} (use ${Object.keys(GATES).join(', ')})`);
  if (status === 'skipped') {
    // G5/G6 can never be skipped silently.
    if (id === 'G5' || id === 'G6') {
      if (!opts.intentionallySkipped) throw new Error(`${id} cannot be skipped silently; use status "waived" with --authorized-by --reason --risk --scope --expires, or "intentionally_skipped" for non-applicable delivery`);
    }
    if (!['pending', 'passed', 'blocked', 'skipped', 'waived', 'intentionally_skipped'].includes(status)) throw new Error('invalid gate status');
  }
  if (!['pending', 'passed', 'blocked', 'skipped', 'waived', 'intentionally_skipped'].includes(status)) throw new Error('gate status must be pending|passed|blocked|skipped|waived|intentionally_skipped');

  const evidence = Array.isArray(opts.evidence) ? opts.evidence.map(String) : (opts.evidence ? [String(opts.evidence)] : []);
  const note = opts.note || '';
  const projectCfg = cfg.loadProjectConfig(root) || {};
  const projectQuality = projectCfg.quality || {};
  let gateRecord = null;

  if (id === 'G5' && status === 'passed') {
    let reportPath = evidence[0] ? path.resolve(root, String(evidence[0])) : null;
    if (!reportPath) {
      const st = cfg.inspectState(root).state;
      if (st.last_review && st.last_review.report) reportPath = path.resolve(root, String(st.last_review.report));
    }
    if (!reportPath) throw new Error('G5 passed requires a validated review report: run `devengine review ...` first or pass --evidence <report.json>');
    if (path.extname(reportPath) !== '.json') throw new Error(`G5 evidence must be a review report JSON path (got ${path.basename(reportPath)}); free-text claims are not accepted`);
    const v = quality.validateReviewEvidence(reportPath, root, projectCfg);
    if (!v.valid) throw new Error(`G5 evidence invalid: ${v.reasons.join('; ')}`);
    const rep = v.report;
    if (projectQuality.require_independent_review && !(rep.independence && rep.independence.independent_review_completed)) {
      throw new Error('G5 evidence invalid: project requires independent review but report has independent_review_completed=false');
    }
    gateRecord = {
      evidence: [path.relative(root, reportPath)], evidence_valid: true, code_snapshot: rep.code_snapshot,
      requirements_snapshot: rep.requirements_snapshot || null, policy_snapshot: rep.policy_snapshot || null,
      report_status: rep.status, report_ran_at: rep.ran_at,
      independence: rep.independence ? rep.independence.independent_review_completed : false,
    };
  }

  if (id === 'G6' && status === 'passed') {
    const checklistPath = evidence[0] ? path.resolve(root, String(evidence[0])) : null;
    if (!checklistPath) throw new Error('G6 passed requires a release checklist file: --evidence docs/release/RELEASE.md');
    const rel = quality.validateReleaseEvidence(checklistPath);
    if (!rel.valid) throw new Error(`G6 release evidence invalid: ${rel.reasons.join('; ')}`);
    const gates = gateStatus(root);
    if (!['passed', 'waived'].includes(gates.G5.status)) throw new Error(`G6 passed requires G5 passed or waived (current G5: ${gates.G5.status}${gates.G5.invalidation_reasons ? ' — ' + gates.G5.invalidation_reasons.join('; ') : ''})`);
    gateRecord = {
      evidence: [path.relative(root, checklistPath)], evidence_valid: true, code_snapshot: snapshot.capture(root),
      requirements_snapshot: snapshot.captureRequirements(root),
      release_checklist: { path: path.relative(root, checklistPath), checked_items: rel.checked, sha256: u.sha256Text(u.readText(checklistPath, '')) },
      g5_at_release: gates.G5.status,
    };
  }

  if (status === 'waived') {
    const w = validateWaiver({ authorized_by: opts.authorizedBy, reason: opts.reason, risk: opts.risk, scope: opts.scope, expires: opts.expires });
    if (!w.ok) throw new Error(w.reason);
    gateRecord = {
      evidence: evidence.length ? evidence : [`waiver: ${opts.reason}`], evidence_valid: null,
      waiver: {
        authorized_by: String(opts.authorizedBy), authorized_at: u.isoNow(), reason: String(opts.reason), risk: String(opts.risk), scope: String(opts.scope), expires: String(opts.expires),
        // Explicit applicability: which code version and requirement scope this waiver covers.
        code_snapshot: snapshot.captureCode(root),
        requirements_snapshot: snapshot.captureRequirements(root),
        applicable_code: { commit: (snapshot.captureCode(root).commit || null), fingerprint: snapshot.captureCode(root).fingerprint },
        applicable_requirements: { fingerprint: snapshot.captureRequirements(root).fingerprint, scope: snapshot.captureRequirements(root).scope },
        re_evaluate_if_changed: 'code or requirements scope changes invalidate this waiver (status becomes invalidated); re-run review or grant a new waiver',
      },
      code_snapshot: snapshot.capture(root),
      requirements_snapshot: snapshot.captureRequirements(root),
    };
  }

  if (status === 'intentionally_skipped' && id !== 'G6') throw new Error('intentionally_skipped is only valid for G6 (non-applicable delivery); other gates use pending/blocked/passed');

  return cfg.mutateState(root, (state) => {
    state.stage_gates = state.stage_gates || {};
    const prev = state.stage_gates[id];
    const prevObj = prev && typeof prev === 'object' ? prev : { status: prev || 'pending' };
    const rec = {
      status, evidence: evidence.length ? evidence : (gateRecord ? gateRecord.evidence : (prevObj.evidence || [])), note,
      decided_at: u.isoNow(), previous_status: prevObj.status || 'pending', ...(gateRecord || {}),
    };
    if (status === 'passed' && !GATES[id].evidence_driven) rec.code_snapshot = snapshot.capture(root);
    state.stage_gates[id] = rec;
    if (status === 'blocked') {
      state.blockers = state.blockers || [];
      if (!state.blockers.some((x) => x.gate === id)) state.blockers.push({ gate: id, note: note || 'gate blocked', since: u.isoNow(), status: 'open' });
    } else if (['passed', 'waived', 'intentionally_skipped'].includes(status)) {
      state.blockers = (state.blockers || []).filter((x) => x.gate !== id);
    }
    if (['waived', 'intentionally_skipped'].includes(status)) {
      state.decisions = state.decisions || [];
      state.decisions.push({ at: u.isoNow(), type: 'gate-waiver', gate: id, status, waiver: rec.waiver || null, note });
    }
    return rec;
  });
}

function setPhase(root, phase, opts = {}) {
  if (!PHASES.includes(phase)) throw new Error(`unknown phase: ${phase} (use ${PHASES.join('|')})`);
  const { next_action, note, force } = opts;
  if (phase === 'release' && !force) {
    const g5 = gateStatus(root).G5;
    if (!['passed', 'waived'].includes(g5.status)) throw new Error(`cannot enter release phase: G5 is ${g5.status} (needs passed or waived). Run quality review and \`devengine gate G5 passed\`, or record a waiver, or pass --force.`);
  }
  if (phase === 'feedback' && !force) {
    const g6 = gateStatus(root).G6;
    if (!['passed', 'waived', 'intentionally_skipped'].includes(g6.status)) throw new Error(`cannot enter feedback phase: G6 is ${g6.status} (needs passed, waived or intentionally_skipped), or pass --force.`);
  }
  return cfg.mutateState(root, (state) => {
    state.phase = phase;
    if (next_action !== undefined) state.next_action = next_action;
    if (note) { state.decisions = state.decisions || []; state.decisions.push({ at: u.isoNow(), type: 'phase-note', phase, note }); }
    return state;
  });
}

function addIssue(root, kind, text, opts = {}) {
  if (!['known_issues', 'risks', 'blockers'].includes(kind)) throw new Error('kind must be known_issues|risks|blockers');
  return cfg.mutateState(root, (state) => {
    state[kind] = state[kind] || [];
    const id = `${kind[0].toUpperCase()}${(state[kind].length + 1).toString().padStart(3, '0')}`;
    const entry = { id, text, severity: opts.severity || 'medium', gate: opts.gate || null, created_at: u.isoNow(), status: 'open' };
    state[kind].push(entry);
    return entry;
  });
}

function recordTask(root, { id, title, status, note }) {
  if (!id || !['done', 'in_progress', 'blocked', 'todo'].includes(status)) throw new Error('usage: task <id> --status done|in_progress|blocked|todo [--title ..] [--note ..]');
  return cfg.mutateState(root, (state) => {
    state.completed_tasks = state.completed_tasks || [];
    state.in_progress = state.in_progress || null;
    const idx = state.completed_tasks.findIndex((t) => String(t.id) === String(id));
    const entry = { id: String(id), title: title || (idx >= 0 ? state.completed_tasks[idx].title : String(id)), status, note: note || '', updated_at: u.isoNow() };
    if (status === 'done') {
      if (idx >= 0) state.completed_tasks[idx] = entry; else state.completed_tasks.push(entry);
      if (state.in_progress && String(state.in_progress.id) === String(id)) state.in_progress = null;
    } else if (status === 'in_progress') {
      state.in_progress = entry;
      if (idx < 0) state.completed_tasks.push({ ...entry }); else state.completed_tasks[idx] = { ...entry };
    } else {
      if (idx >= 0) state.completed_tasks[idx] = entry; else state.completed_tasks.push(entry);
    }
    return entry;
  });
}

function updateState(root, patch) {
  return cfg.mutateState(root, (state) => {
    const allowed = ['mode', 'phase', 'current_version', 'next_action', 'current_change', 'last_review', 'last_test', 'mode_reason'];
    for (const k of allowed) if (patch[k] !== undefined) state[k] = patch[k];
    if (patch.blind_spots) state.blind_spots = patch.blind_spots;
    return state;
  });
}

function checkStaleness(root, state) {
  const out = [];
  const projectCfg = cfg.loadProjectConfig(root) || {};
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
    const maxAge = (projectCfg.quality && projectCfg.quality.max_evidence_age_days) || 7;
    if (days > maxAge) out.push(`last_review is ${days.toFixed(1)} days old (max ${maxAge})`);
  }
  if (Array.isArray(state.blind_spots) && state.blind_spots.length) out.push('state has blind_spots recorded (missing commands/tools) — verify manually');
  return out;
}

// ---------- consistency between OpenSpec tasks.md, state.yaml, handoff.yaml and AGENTS.md ----------
function inspectConsistency(root, { fix = false } = {}) {
  const state = cfg.inspectState(root).state;
  const projectCfg = cfg.loadProjectConfig(root) || {};
  const issues = []; const warnings = []; const fixed = [];
  const changeId = state.current_change || projectCfg.active_change || null;

  if (changeId) {
    const dir = openspec.changeDir(root, changeId);
    if (!fs.existsSync(dir)) {
      issues.push({ code: 'current_change_missing', message: `state references current_change "${changeId}" but openspec/changes/${changeId} does not exist` });
    } else {
      const tasksFile = path.join(dir, 'tasks.md');
      if (fs.existsSync(tasksFile)) {
        const lines = u.readText(tasksFile, '').split('\n');
        const checked = []; const unchecked = [];
        for (const line of lines) {
          const m = /^\s*[-*]\s*\[(x|X| )\]\s*([^\s]+)\s*(.*)$/.exec(line);
          if (!m) continue;
          const id = m[2].replace(/[.:：]$/, '');
          if (m[1].toLowerCase() === 'x') checked.push({ id, title: m[3].trim() }); else unchecked.push({ id, title: m[3].trim() });
        }
        const stateDone = new Set((state.completed_tasks || []).filter((t) => t.status === 'done').map((t) => String(t.id)));
        const stateAll = new Map((state.completed_tasks || []).map((t) => [String(t.id), t]));
        for (const t of checked) {
          if (!stateDone.has(t.id)) {
            issues.push({ code: 'openspec_task_checked_not_in_state', task: t.id, message: `OpenSpec tasks.md marks ${t.id} done but state.yaml does not` });
            if (fix) {
              const prev = stateAll.get(t.id);
              const entry = { id: t.id, title: (prev && prev.title) || t.title || t.id, status: 'done', note: 'reconciled from openspec tasks.md', updated_at: u.isoNow() };
              const idx = (state.completed_tasks || []).findIndex((x) => String(x.id) === t.id);
              state.completed_tasks = state.completed_tasks || [];
              if (idx >= 0) state.completed_tasks[idx] = entry; else state.completed_tasks.push(entry);
              if (state.in_progress && String(state.in_progress.id) === t.id) state.in_progress = null;
              fixed.push(`marked task ${t.id} done in state.yaml (from OpenSpec tasks.md)`);
            }
          }
        }
        for (const t of unchecked) if (stateDone.has(t.id)) issues.push({ code: 'state_task_done_not_in_openspec', task: t.id, message: `state.yaml marks ${t.id} done but OpenSpec tasks.md is unchecked` });
        if (state.in_progress) {
          const ip = String(state.in_progress.id);
          if (checked.some((t) => t.id === ip)) {
            issues.push({ code: 'in_progress_task_already_done', task: ip, message: `in_progress task ${ip} is already checked in OpenSpec tasks.md` });
            if (fix) { state.in_progress = null; fixed.push(`cleared in_progress task ${ip} (already checked in OpenSpec)`); }
          } else if (!unchecked.some((t) => t.id === ip) && unchecked.length > 0) warnings.push({ code: 'in_progress_not_in_openspec', message: `in_progress task ${ip} is not listed in OpenSpec tasks.md` });
        }
      }
    }
  }

  const chDir = path.join(root, 'openspec', 'changes');
  if (fs.existsSync(chDir)) {
    const active = fs.readdirSync(chDir, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== 'archive').map((e) => e.name);
    if (active.length > 1) warnings.push({ code: 'multiple_active_changes', message: `multiple active OpenSpec changes (${active.join(', ')}); only "${changeId || 'none'}" is tracked in state.current_change` });
    if (changeId && active.length > 0 && !active.includes(changeId)) warnings.push({ code: 'current_change_not_active', message: `current_change "${changeId}" is not among active changes (${active.join(', ')})` });
  }

  const handoffFile = path.join(root, '.devengine', 'handoff.yaml');
  if (fs.existsSync(handoffFile)) {
    const h = u.readYaml(handoffFile, null);
    if (h && h.generated_at && state.updated_at && Date.parse(h.generated_at) + 1000 < Date.parse(state.updated_at)) warnings.push({ code: 'handoff_snapshot_stale', message: 'handoff.yaml is older than state.yaml; run `devengine resume` to refresh' });
  }
  const agentsFile = path.join(root, 'AGENTS.md');
  if (fs.existsSync(agentsFile)) {
    const text = u.readText(agentsFile, '');
    if (!text.includes('DEVENGINE:HANDOFF:BEGIN')) warnings.push({ code: 'agents_handoff_block_missing', message: 'AGENTS.md has no DevEngine handoff snapshot block; run `devengine resume`' });
    else if (state.next_action && !text.includes(state.next_action.slice(0, 20))) warnings.push({ code: 'agents_handoff_block_stale', message: 'AGENTS.md handoff snapshot does not match current next_action; run `devengine resume`' });
  }

  if (fix) {
    // Only write back when state file was not corrupted.
    if (!cfg.inspectState(root).corrupted) {
      state.updated_at = u.isoNow();
      cfg.saveState(root, state);
    }
    try { const r = buildResume(root); writeHandoffFile(root, r); upsertHandoffBlock(root, r); fixed.push('refreshed handoff.yaml and AGENTS.md snapshot'); } catch { /* ignore */ }
    const after = inspectConsistency(root, { fix: false });
    return { ok: after.issues.length === 0, issues: after.issues, warnings: after.warnings, fixed, fixed_original_issues: issues, current_change: changeId };
  }
  return { ok: issues.length === 0 && warnings.length === 0, issues, warnings, fixed, current_change: changeId };
}

/** Recover from corrupted state.yaml: backup corrupt file and rebuild minimal state from project config/OpenSpec. */
function repairState(root) {
  const p = cfg.statePath(root);
  const inspected = cfg.readStateFile(root);
  const backup = `${p}.corrupt-${u.timestamp()}`;
  if (inspected.exists && inspected.corrupted) { fs.copyFileSync(p, backup); }
  const projectCfg = cfg.loadProjectConfig(root) || {};
  const st = cfg.defaultState();
  st.mode = projectCfg.default_mode || 'standard';
  st.current_change = projectCfg.active_change || null;
  st.next_action = 'State repaired from project.yaml/OpenSpec; verify phase/tasks before continuing.';
  st.decisions = [{ at: u.isoNow(), type: 'state-repair', backup: inspected.corrupted ? backup : null, note: inspected.error || 'rebuilt' }];
  u.writeYaml(p, st);
  const res = inspectConsistency(root, { fix: true });
  return { repaired: true, backup: inspected.corrupted ? backup : null, state: cfg.loadState(root), reconciled: res };
}

function buildResume(root) {
  const inspected = cfg.inspectState(root);
  const state = inspected.state;
  const projectCfg = cfg.loadProjectConfig(root) || {};
  const scan = scanner.scanRepo(root);
  const cls = scanner.classifyProject(scan);
  const gates = gateStatus(root);
  const osVersion = openspec.version();
  const changeId = state.current_change || projectCfg.active_change || null;
  const change = changeId ? openspec.readChangeSummary(root, changeId) : null;
  let openspecStatus = null;
  if (openspec.available() && openspec.projectHasOpenspec(root) && changeId) {
    const r = openspec.status(root, changeId);
    if (r.ok && r.parsed) openspecStatus = r.parsed;
  }
  const stale = checkStaleness(root, state);
  if (inspected.corrupted) stale.unshift(`state.yaml is corrupted: ${inspected.error} — run \`devengine state repair\``);

  let currentSnapshot = null; const integrityIssues = [];
  try { currentSnapshot = snapshot.capture(root); } catch (e) { integrityIssues.push(`snapshot error: ${e.message}`); }
  const g5Rec = state.stage_gates && state.stage_gates.G5;
  const snapshotRef = (state.last_review && state.last_review.code_snapshot) || (g5Rec && typeof g5Rec === 'object' && g5Rec.status === 'passed' && g5Rec.code_snapshot) || null;
  let codeMismatch = false;
  if (snapshotRef && currentSnapshot) {
    const cmp = snapshot.compare(root, snapshotRef);
    if (!cmp.same) { codeMismatch = true; integrityIssues.push(`code snapshot changed since last review/gate: ${cmp.reasons.join('; ')}`); }
  }
  // Requirements/policy drift warnings (non-fatal but surfaced in integrity)
  if (state.last_review && state.last_review.requirements_snapshot) {
    const cmpR = snapshot.compareRequirements(root, state.last_review.requirements_snapshot);
    if (!cmpR.same) { integrityIssues.push(`requirements changed since last review: ${cmpR.reasons.join('; ')}`); }
  }
  if (state.last_review && state.last_review.policy_snapshot) {
    let pcfgNow = {}; try { pcfgNow = cfg.loadProjectConfig(root) || {}; } catch { pcfgNow = {}; }
    const cmpP = snapshot.comparePolicy(pcfgNow, state.last_review.policy_snapshot);
    if (!cmpP.same) integrityIssues.push(`quality policy changed since last review: ${cmpP.reasons.join('; ')}`);
  }
  for (const [id, g] of Object.entries(gates)) {
    if (g.status === 'invalidated') { integrityIssues.push(`${id} invalidated: ${(g.invalidation_reasons || []).join('; ')}`); stale.push(`${id} invalidated — re-run review/gate before relying on it`); }
    if (g.status === 'expired') { integrityIssues.push(`${id} waiver expired: ${g.expired_reason}`); stale.push(`${id} waiver expired`); }
  }
  if (codeMismatch && !stale.some((w) => /code|snapshot|代码|fingerprint/i.test(w))) stale.push('code changed since last review; previous review/G5 evidence may be invalid');

  let consistency = { issues: [], warnings: [] };
  try { consistency = inspectConsistency(root, { fix: false }); } catch { /* ignore */ }
  for (const w of consistency.issues) stale.push(`consistency: ${w.message}`);
  for (const w of consistency.warnings) stale.push(`consistency: ${w.message}`);
  for (const i of integrityIssues) if (!stale.includes(i)) stale.push(i);

  const done = (state.completed_tasks || []).filter((t) => t.status === 'done');
  const remaining = (state.completed_tasks || []).filter((t) => t.status !== 'done');

  return {
    schema_version: 2,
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
    gates: Object.fromEntries(Object.entries(gates).map(([k, g]) => [k, { name: g.name, status: g.status, note: g.note, evidence: g.evidence, waiver: g.waiver || null, invalidation_reasons: g.invalidation_reasons || [], code_snapshot: g.code_snapshot || null }])),
    confirmed_requirements: {
      backend: 'openspec', backend_available: openspec.available(), backend_version: osVersion,
      specs: scan.openspec_specs || [], current_change: changeId, change_summary: change,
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
    last_review: state.last_review ? { verdict: state.last_review.verdict, status: state.last_review.status || state.last_review.verdict, total_score: state.last_review.total_score, coverage: state.last_review.coverage, ran_at: state.last_review.ran_at, report: state.last_review.report || null, triggers: state.last_review.triggers || [], code_snapshot: state.last_review.code_snapshot ? snapshot.shortSummary(state.last_review.code_snapshot) : null, stale: !!(state.last_review.code_snapshot && codeMismatch) } : null,
    scope: {
      backlog_counts: (cfg.loadBacklog(root).items || []).reduce((acc, it) => { acc[it.bucket] = (acc[it.bucket] || 0) + 1; return acc; }, {}),
      open_change_requests: (state.change_requests || []).filter((c) => c.status === 'proposed' || c.status === 'deferred').map((c) => ({ id: c.id, title: c.title, status: c.status, impact: c.impact ? c.impact.overall : null })),
    },
    code_snapshot: currentSnapshot ? snapshot.shortSummary(currentSnapshot) : null,
    integrity: {
      consistent: integrityIssues.length === 0 && !inspected.corrupted && consistency.issues.length === 0,
      state_corrupted: inspected.corrupted, state_error: inspected.error || null,
      code_matches_last_review: !codeMismatch,
      issues: integrityIssues,
      consistency_issues: consistency.issues,
      consistency_warnings: consistency.warnings,
      invalidated_gates: Object.entries(gates).filter(([, g]) => ['invalidated', 'expired'].includes(g.status)).map(([k]) => k),
    },
    next_action: state.next_action || '',
    warnings: [...new Set(stale)],
  };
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
    `- 代码快照：${resume.code_snapshot ? `${resume.code_snapshot.commit ? resume.code_snapshot.commit.slice(0, 12) + '@' + (resume.code_snapshot.branch || '?') : 'non-git'} fp=${resume.code_snapshot.fingerprint}` : 'n/a'}`,
    `- 一致性：${resume.integrity && resume.integrity.consistent ? 'ok' : 'issues present (see warnings)'}`,
    `- 下一步：${resume.next_action || '未设置（请先确认）'}`,
    resume.warnings.length ? `- 注意：${resume.warnings.join('；')}` : null,
    '详细交接：`.devengine/handoff.yaml`；权威状态：`.devengine/state.yaml`；需求/任务：OpenSpec 管理。',
    HANDOFF_END,
  ].filter(Boolean);
  return lines.join('\n');
}

function upsertHandoffBlock(root, resume) {
  const file = path.join(root, 'AGENTS.md');
  const existing = u.readText(file, '');
  const block = renderHandoffBlock(resume);
  const s = existing.indexOf(HANDOFF_BEGIN);
  const e = existing.indexOf(HANDOFF_END);
  let next;
  if (s !== -1 && e !== -1 && e > s) next = `${existing.slice(0, s)}${block}${existing.slice(e + HANDOFF_END.length)}`;
  else next = `${existing ? `${existing.replace(/\s+$/, '')}\n\n` : ''}${block}\n`;
  if (next !== existing) u.atomicWrite(file, next);
  return { file, changed: next !== existing };
}

/** Record a review result into state.yaml under a lock. Invalidates snapshot-bound gates when code moved. */
function recordReview(root, report, outFile) {
  return cfg.mutateState(root, (state) => {
    const now = u.isoNow();
    state.last_review = {
      ran_at: report.ran_at || now, status: report.status, verdict: report.status, passed: !!report.passed,
      total_score: report.pde ? report.pde.total_score : null, coverage: report.pde ? report.pde.coverage : null,
      triggers: report.pde ? (report.pde.gates || []) : [], report: path.relative(root, outFile), report_file: path.relative(root, outFile),
      code_snapshot: report.code_snapshot || null,
      checks_summary: report.summary ? report.summary.check_counts : null,
    };
    if (report.tests && report.tests.ran) {
      state.last_test = { ran_at: now, command: report.tests.command, ok: report.tests.ok, exit: report.tests.exit, summary: report.tests.ok ? 'passed' : (report.tests.timed_out ? 'timeout' : 'FAILED'), code_snapshot: report.code_snapshot || null };
    }
    state.last_review.requirements_snapshot = report.requirements_snapshot || null;
    state.last_review.policy_snapshot = report.policy_snapshot || null;
    const g5 = state.stage_gates && state.stage_gates.G5;
    if (g5 && typeof g5 === 'object' && g5.status === 'passed' && g5.code_snapshot && report.code_snapshot) {
      const oldCode = g5.code_snapshot.code && g5.code_snapshot.code.fingerprint ? g5.code_snapshot.code.fingerprint : g5.code_snapshot.fingerprint;
      const newCode = report.code_snapshot.code && report.code_snapshot.code.fingerprint ? report.code_snapshot.code.fingerprint : report.code_snapshot.fingerprint;
      if (oldCode && newCode && oldCode !== newCode) {
        state.stage_gates.G5 = { ...g5, status: 'invalidated', invalidated_at: now, invalidation_reasons: ['code changed after previous G5 approval; awaiting new G5'] };
      } else if (g5.requirements_snapshot && report.requirements_snapshot && g5.requirements_snapshot.fingerprint !== report.requirements_snapshot.fingerprint) {
        state.stage_gates.G5 = { ...g5, status: 'invalidated', invalidated_at: now, invalidation_reasons: ['requirements changed after previous G5 approval; awaiting new G5'] };
      }
    }
    return state.last_review;
  });
}

function quickScan(root) {
  const scan = scanner.scanRepo(root);
  return { root, name: scan.name, framework: scan.framework, docs: Object.keys(scan.docs), openspec: !!scan.docs.openspec_config, has_git: scan.has_git, design: scan.design.available };
}

module.exports = {
  PHASES, PHASE_LABELS, GATES, WAIVER_REQUIRED, gateStatus, setGate, setPhase, addIssue, recordTask, updateState,
  buildResume, writeHandoffFile, upsertHandoffBlock, renderHandoffBlock, checkStaleness, quickScan,
  inspectConsistency, repairState, recordReview,
};
