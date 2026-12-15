'use strict';

/**
 * Scope control & change requests.
 * Unified pool: version buckets (must / optional / next / explore / rejected) + change request impact analysis.
 * New requests never enter the current version without explicit authorisation (--approve).
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');

const BUCKETS = ['must', 'optional', 'next', 'explore', 'rejected'];

function addBacklog(root, item) {
  const b = cfg.loadBacklog(root);
  const nextNum = b.items.reduce((m, i) => Math.max(m, Number(String(i.id).replace(/\D/g, '')) || 0), 0) + 1;
  const entry = {
    id: item.id || `B-${String(nextNum).padStart(3, '0')}`,
    title: item.title,
    bucket: BUCKETS.includes(item.bucket) ? item.bucket : 'next',
    status: item.status || 'open',
    created_at: u.isoNow(),
    updated_at: u.isoNow(),
    source: item.source || 'user',
    note: item.note || '',
  };
  b.items.push(entry);
  cfg.saveBacklog(root, b);
  return { item: entry, backlog: b };
}

function setBucket(root, id, bucket) {
  if (!BUCKETS.includes(bucket)) throw new Error(`invalid bucket: ${bucket} (use ${BUCKETS.join('|')})`);
  const b = cfg.loadBacklog(root);
  const it = b.items.find((x) => x.id === id);
  if (!it) throw new Error(`backlog item not found: ${id}`);
  const prev = it.bucket;
  it.bucket = bucket; it.updated_at = u.isoNow();
  cfg.saveBacklog(root, b);
  return { id, previous: prev, bucket };
}

const IMPACT_DIMENSIONS = [
  ['product_goal', '产品目标', ['目标', '定位', '价值', '商业化']],
  ['version_scope', '当前版本范围', ['范围', 'mvp', '功能', '页面', '模块']],
  ['ui_ux', 'UI/UX', ['界面', '页面', 'ui', 'ux', '设计', '交互', '按钮', '样式', '颜色', '布局', '表单']],
  ['architecture', '技术架构', ['架构', '并发', '队列', '缓存', '服务', '迁移', '框架', '微服务']],
  ['data_model', '数据模型', ['表', '字段', '数据模型', '数据库', 'schema', '迁移']],
  ['api_contract', 'API 契约', ['api', '接口', '契约', '协议', 'webhook', 'sdk']],
  ['compatibility', '兼容性', ['兼容', '版本', '旧版', '已有用户', 'breaking']],
  ['security', '安全性', ['权限', '认证', '授权', '安全', '加密', '密钥', '登录', '支付']],
  ['time_cost', '时间成本', ['大', '复杂', '重构', '全部', '所有']],
  ['test_cost', '测试成本', ['测试', '验证', 'e2e', '集成']],
];

function analyzeImpact(text) {
  const t = String(text || '').toLowerCase();
  const impacts = {};
  for (const [key, label, words] of IMPACT_DIMENSIONS) {
    const hits = words.filter((w) => t.includes(w));
    if (key === 'time_cost' || key === 'test_cost') {
      // always estimate qualitatively; flag only when explicit signals exist
      impacts[key] = { label, level: hits.length ? 'likely' : 'unknown', hits };
    } else {
      impacts[key] = { label, level: hits.length ? 'likely' : 'unlikely', hits };
    }
  }
  const likely = Object.values(impacts).filter((x) => x.level === 'likely').length;
  const level = likely >= 4 ? 'high' : likely >= 2 ? 'medium' : 'low';
  return { overall: level, dimensions: impacts };
}

function addChangeRequest(root, { title, description, requester = 'user' }) {
  const state = cfg.loadState(root);
  const n = (state.change_requests || []).length + 1;
  const id = `CR-${String(n).padStart(3, '0')}`;
  const impact = analyzeImpact(`${title} ${description || ''}`);
  const cr = {
    id, title, description: description || '', requester, created_at: u.isoNow(),
    status: 'proposed', impact, approved: false, approved_at: null, version_at_request: state.current_version ? state.current_version.name : null,
  };
  state.change_requests = state.change_requests || [];
  state.change_requests.push(cr);
  cfg.saveState(root, state);
  const b = addBacklog(root, { title, bucket: 'next', source: `change-request:${id}`, note: description || '' });
  cr.backlog_item = b.item.id;
  cfg.saveState(root, state);
  return cr;
}

function decideChangeRequest(root, id, decision, opts = {}) {
  if (!['approve', 'reject', 'defer'].includes(decision)) throw new Error('decision must be approve|reject|defer');
  const state = cfg.loadState(root);
  const cr = (state.change_requests || []).find((x) => x.id === id);
  if (!cr) throw new Error(`change request not found: ${id}`);
  if (decision === 'approve') {
    cr.status = 'approved'; cr.approved = true; cr.approved_at = u.isoNow();
    if (opts.bucket) {
      const b = cfg.loadBacklog(root);
      const it = b.items.find((x) => x.id === cr.backlog_item);
      if (it) { it.bucket = opts.bucket; it.updated_at = u.isoNow(); cfg.saveBacklog(root, b); }
    }
  } else if (decision === 'reject') {
    cr.status = 'rejected';
  } else {
    cr.status = 'deferred';
  }
  cfg.saveState(root, state);
  return cr;
}

function definitionOfDone(defaults) {
  const d = defaults || {};
  const base = ['All must-have items for the version implemented and verified', 'Acceptance criteria met with real test/screenshot evidence', 'No critical/high quality findings open', 'Known issues and deferred items recorded', 'State/next action updated for handoff'];
  return [...new Set([...(d.definition_of_done || []), ...base])];
}

module.exports = { BUCKETS, addBacklog, setBucket, analyzeImpact, addChangeRequest, decideChangeRequest, definitionOfDone };
