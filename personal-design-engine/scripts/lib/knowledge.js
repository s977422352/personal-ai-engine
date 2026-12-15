'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');
const cfg = require('./config');

function vendorSearchScript() {
  return path.join(u.pdeHome(), 'vendor', 'ui-ux-pro-max', 'scripts', 'search.py');
}

function pythonBin() {
  for (const c of [process.env.PDE_PYTHON, 'python3', 'python', 'py']) {
    if (c && u.commandExists(c)) return c;
  }
  return 'python3';
}

function searchUIUX(query, { domain, stack, designSystem, projectName, maxResults, format } = {}) {
  if (process.env.PDE_NO_PYTHON === '1') {
    return { ok: false, degraded: true, reason: 'python unavailable (PDE_NO_PYTHON=1): UI UX Pro Max search skipped; local markdown knowledge still available', stdout: '', stderr: '' };
  }
  const script = vendorSearchScript();
  if (!fs.existsSync(script)) {
    return { ok: false, degraded: true, reason: 'ui-ux-pro-max vendor library not found', stdout: '', stderr: '' };
  }
  const args = [script, query];
  if (designSystem) args.push('--design-system');
  if (domain) args.push('--domain', domain);
  if (stack) args.push('--stack', stack);
  if (projectName) args.push('--project-name', projectName);
  if (maxResults) args.push('--max-results', String(maxResults));
  if (format) args.push('--format', format);
  if (u.parseArgs(process.argv.slice(2)).flags.json) args.push('--json');
  const res = u.run(pythonBin(), args, { timeout: 30000 });
  if (!res.ok && res.error && /ENOENT/.test(res.error)) {
    return { ok: false, degraded: true, reason: 'python3 not available for local knowledge search', stdout: res.stdout, stderr: res.stderr };
  }
  return { ok: res.ok, degraded: false, stdout: res.stdout, stderr: res.stderr, exit: res.status };
}

function designReferencePath(name) {
  return path.join(u.pdeHome(), 'vendor', 'awesome-design-md', name, 'DESIGN.md');
}

function listDesignReferences() {
  const dir = path.join(u.pdeHome(), 'vendor', 'awesome-design-md');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, 'DESIGN.md'))).sort();
}

function searchDesignReferences(query, { maxResults = 5 } = {}) {
  const dir = path.join(u.pdeHome(), 'vendor', 'awesome-design-md');
  if (!fs.existsSync(dir)) return [];
  const terms = String(query || '').toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  const scored = [];
  for (const name of listDesignReferences()) {
    const file = path.join(dir, name, 'DESIGN.md');
    const text = u.readText(file, '').toLowerCase();
    let score = 0;
    for (const t of terms) {
      if (name.toLowerCase().includes(t)) score += 6;
      const c = (text.match(new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
      score += Math.min(c, 10);
    }
    if (score > 0) {
      const head = u.readText(file, '').slice(0, 600);
      const nameMatch = /^name:\s*(.+)$/m.exec(head);
      const descMatch = /^description:\s*(.+)$/m.exec(head);
      scored.push({ name, path: file, score, title: nameMatch ? nameMatch[1].trim() : name, description: descMatch ? descMatch[1].trim() : '' });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scored.slice(0, maxResults);
}

function resolveDesignReference(alias) {
  if (!alias) return null;
  const exact = path.join(u.pdeHome(), 'vendor', 'awesome-design-md', alias, 'DESIGN.md');
  if (fs.existsSync(exact)) return { name: alias, path: exact };
  const matches = listDesignReferences().filter((n) => n.toLowerCase().includes(String(alias).toLowerCase()));
  if (matches.length) return { name: matches[0], path: designReferencePath(matches[0]) };
  return null;
}

function listPatterns() {
  const dir = path.join(u.pdeHome(), 'knowledge', 'design-patterns');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
}

function resolvePattern(name) {
  const dir = path.join(u.pdeHome(), 'knowledge', 'design-patterns');
  if (!fs.existsSync(dir)) return null;
  const target = name.endsWith('.md') ? name : `${name}.md`;
  const p = path.join(dir, target);
  return fs.existsSync(p) ? p : null;
}

function searchLocalKnowledge(query, { limit = 5 } = {}) {
  const root = path.join(u.pdeHome(), 'knowledge');
  const terms = String(query || '').toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  const results = [];
  if (!fs.existsSync(root)) return results;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.name.endsWith('.md') || entry.name.endsWith('.yaml')) {
        const text = u.readText(p, '').toLowerCase();
        let score = 0;
        for (const t of terms) score += Math.min((text.split(t).length - 1), 12);
        if (score > 0) results.push({ path: path.relative(u.pdeHome(), p), score });
      }
    }
  };
  walk(root);
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}

function preferencesFor(productType) {
  const store = cfg.loadTasteStore();
  return (store.preferences || []).filter((p) => p.status !== 'archived')
    .map((p) => ({ ...p, applicable: !p.product_type || p.product_type === 'all' || p.product_type === productType }))
    .filter((p) => p.applicable);
}

module.exports = {
  vendorSearchScript, pythonBin, searchUIUX, designReferencePath, listDesignReferences,
  searchDesignReferences, resolveDesignReference, listPatterns, resolvePattern,
  searchLocalKnowledge, preferencesFor,
};
