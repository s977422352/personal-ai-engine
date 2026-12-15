'use strict';

const fs = require('node:fs');
const path = require('node:path');
const u = require('./util');

const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_STANDARD = new Set(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);

function parseFrontmatter(text) {
  // Normalize CRLF/CR line endings so Windows checkouts (git autocrlf) parse identically.
  text = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.startsWith('---')) return { error: 'SKILL.md must start with YAML frontmatter delimiter --- on the first line', data: null, body: text };
  const rest = text.slice(3);
  const nl = rest.indexOf('\n');
  if (nl === -1) return { error: 'unterminated frontmatter', data: null, body: text };
  const closeIdx = rest.indexOf('\n---', nl);
  if (closeIdx === -1) return { error: 'missing closing frontmatter delimiter', data: null, body: text };
  const yamlText = rest.slice(nl + 1, closeIdx);
  const afterClose = rest.slice(closeIdx + 4);
  const body = afterClose.startsWith('\n') ? afterClose.slice(1) : afterClose;
  const YAML = (() => {
    try { return require('yaml'); } catch { return null; }
  })();
  let data;
  try {
    const mod = YAML || require(path.join(u.pdeHome(), 'vendor', 'toolchain', 'node_modules', 'yaml'));
    data = mod.parse(yamlText);
  } catch (e) {
    return { error: `invalid YAML frontmatter: ${e.message}`, data: null, body };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'frontmatter must be a YAML mapping', data: null, body };
  }
  return { error: null, data, body };
}

function validateSkill(skillDir) {
  const dirName = path.basename(skillDir);
  const file = path.join(skillDir, 'SKILL.md');
  const findings = [];
  if (!fs.existsSync(file)) {
    return { skillDir, dirName, file, valid: false, findings: [{ severity: 'error', rule: 'missing-skill-md', message: 'SKILL.md not found' }], data: null, body: '' };
  }
  const text = fs.readFileSync(file, 'utf8');
  const parsed = parseFrontmatter(text);
  if (parsed.error) {
    findings.push({ severity: 'error', rule: 'frontmatter', message: parsed.error });
    return { skillDir, dirName, file, valid: false, findings, data: null, body: text };
  }
  const fm = parsed.data;
  for (const key of Object.keys(fm)) {
    if (!ALLOWED_STANDARD.has(key)) {
      // Claude Code tolerates unknown keys; warn only for max compatibility.
      findings.push({ severity: 'warning', rule: 'unknown-frontmatter-field', message: `Non-standard frontmatter field "${key}" (allowed by Agent Skills: ${[...ALLOWED_STANDARD].join(', ')})` });
    }
  }
  if (fm.name === undefined || typeof fm.name !== 'string' || !fm.name.trim()) {
    findings.push({ severity: 'error', rule: 'name-required', message: 'frontmatter.name is required and must be a string' });
  } else {
    if (fm.name.length > 64) findings.push({ severity: 'error', rule: 'name-length', message: `name exceeds 64 chars (${fm.name.length})` });
    if (!NAME_RE.test(fm.name)) findings.push({ severity: 'error', rule: 'name-format', message: `name "${fm.name}" must be lowercase alphanumeric with single hyphens, no leading/trailing hyphen` });
    if (fm.name !== dirName) findings.push({ severity: 'error', rule: 'name-directory-mismatch', message: `name "${fm.name}" must match parent directory "${dirName}"` });
  }
  if (fm.description === undefined || typeof fm.description !== 'string' || !fm.description.trim()) {
    findings.push({ severity: 'error', rule: 'description-required', message: 'frontmatter.description is required and must be a string' });
  } else if (fm.description.length > 1024) {
    findings.push({ severity: 'error', rule: 'description-length', message: `description exceeds 1024 chars (${fm.description.length})` });
  }
  if (fm.compatibility !== undefined && (typeof fm.compatibility !== 'string' || fm.compatibility.length > 500)) {
    findings.push({ severity: 'error', rule: 'compatibility', message: 'compatibility must be a string <= 500 chars' });
  }
  if (fm.metadata !== undefined) {
    if (typeof fm.metadata !== 'object' || fm.metadata === null || Array.isArray(fm.metadata)) {
      findings.push({ severity: 'error', rule: 'metadata-type', message: 'metadata must be a mapping' });
    } else {
      for (const [k, v] of Object.entries(fm.metadata)) {
        if (typeof v !== 'string') findings.push({ severity: 'warning', rule: 'metadata-value-type', message: `metadata.${k} should be a string per spec (got ${typeof v})` });
      }
    }
  }
  if (parsed.body.trim().length < 40) {
    findings.push({ severity: 'warning', rule: 'body-too-short', message: 'SKILL.md body is suspiciously short' });
  }
  const errors = findings.filter((f) => f.severity === 'error');
  return {
    skillDir, dirName, file,
    valid: errors.length === 0,
    findings,
    data: fm,
    body: parsed.body,
    wordCount: parsed.body.split(/\s+/).filter(Boolean).length,
    byteLength: Buffer.byteLength(text, 'utf8'),
  };
}

module.exports = { parseFrontmatter, validateSkill, ALLOWED_STANDARD };
