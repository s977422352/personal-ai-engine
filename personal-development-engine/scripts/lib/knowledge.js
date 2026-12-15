'use strict';

/**
 * Cross-project engineering knowledge store.
 * Entries distinguish verified general lessons (global), project-specific lessons (project), and unverified guesses.
 * Only verified general entries are returned for use in other projects.
 */

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');

const CATEGORIES = ['verified-technique', 'architecture-pitfall', 'security-pitfall', 'valuable-opensource', 'effective-process', 'testing-strategy', 'deployment-lesson', 'failure-case', 'reusable-template', 'user-engineering-preference'];

function addKnowledge({ category, title, summary, evidence, project, scope = 'project', status = 'proposed', tags = [] }) {
  if (!CATEGORIES.includes(category)) throw new Error(`category must be one of: ${CATEGORIES.join(', ')}`);
  if (!['project', 'global'].includes(scope)) throw new Error('scope must be project|global');
  if (!['verified', 'unverified', 'rejected'].includes(status)) throw new Error('status must be verified|unverified|rejected');
  if (scope === 'global' && status === 'verified' && !evidence) {
    throw new Error('global verified knowledge requires --evidence (how it was validated and where it applies)');
  }
  const store = cfg.loadKnowledgeStore();
  const id = `K-${String(store.entries.length + 1).padStart(3, '0')}`;
  const entry = {
    id, category, title, summary: summary || '', tags: Array.isArray(tags) ? tags : String(tags || '').split(',').map((s) => s.trim()).filter(Boolean),
    scope, status, evidence: evidence || null, project: project || null,
    created_at: u.isoNow(), updated_at: u.isoNow(),
  };
  store.entries.push(entry);
  cfg.saveKnowledgeStore(store);
  return entry;
}

function verifyKnowledge(id, evidence) {
  if (!evidence) throw new Error('verify requires --evidence');
  const store = cfg.loadKnowledgeStore();
  const e = store.entries.find((x) => x.id === id);
  if (!e) throw new Error(`knowledge not found: ${id}`);
  e.status = 'verified'; e.evidence = evidence; e.updated_at = u.isoNow();
  cfg.saveKnowledgeStore(store);
  return e;
}

function promoteKnowledge(id) {
  const store = cfg.loadKnowledgeStore();
  const e = store.entries.find((x) => x.id === id);
  if (!e) throw new Error(`knowledge not found: ${id}`);
  if (e.status !== 'verified') throw new Error('only verified entries can be promoted to global');
  if (!e.evidence) throw new Error('global promotion requires evidence');
  e.scope = 'global'; e.updated_at = u.isoNow();
  cfg.saveKnowledgeStore(store);
  return e;
}

function rejectKnowledge(id, reason) {
  const store = cfg.loadKnowledgeStore();
  const e = store.entries.find((x) => x.id === id);
  if (!e) throw new Error(`knowledge not found: ${id}`);
  e.status = 'rejected'; e.rejection_reason = reason || ''; e.updated_at = u.isoNow();
  cfg.saveKnowledgeStore(store);
  return e;
}

function listKnowledge({ scope, category, status, query } = {}) {
  const store = cfg.loadKnowledgeStore();
  let list = store.entries || [];
  if (scope) list = list.filter((e) => e.scope === scope);
  if (category) list = list.filter((e) => e.category === category);
  if (status) list = list.filter((e) => e.status === status);
  if (query) {
    const t = String(query).toLowerCase();
    list = list.filter((e) => `${e.title} ${e.summary} ${(e.tags || []).join(' ')} ${e.category}`.toLowerCase().includes(t));
  }
  return list;
}

function applicableKnowledge({ excludeProject = null, query = '' } = {}) {
  return listKnowledge({ scope: 'global', status: 'verified', query }).filter((e) => !excludeProject || e.project !== excludeProject);
}

function addPreference({ description, category = 'general', scope = 'all', source, confidence = 'medium', status = 'confirmed' }) {
  if (!description) throw new Error('preference description required');
  if (status === 'confirmed' && !source) throw new Error('confirmed engineering preference requires --source');
  const prefs = cfg.loadPrefs();
  const p = { id: `EP-${String(prefs.preferences.length + 1).padStart(3, '0')}`, category, scope, description, source: source || 'cli', confidence, status, created_at: u.isoNow(), updated_at: u.isoNow() };
  prefs.preferences.push(p);
  cfg.savePrefs(prefs);
  return p;
}
function listPreferences() { return cfg.loadPrefs().preferences || []; }
function archivePreference(id) {
  const prefs = cfg.loadPrefs();
  const p = prefs.preferences.find((x) => x.id === id);
  if (!p) throw new Error(`preference not found: ${id}`);
  p.status = 'archived'; p.updated_at = u.isoNow(); cfg.savePrefs(prefs); return p;
}

module.exports = { CATEGORIES, addKnowledge, verifyKnowledge, promoteKnowledge, rejectKnowledge, listKnowledge, applicableKnowledge, addPreference, listPreferences, archivePreference };
