'use strict';

// Onderdeel van de bestaande Proof Envelope, geen schuldregister of bewijsengine.
// De inhoudelijke beoordeling blijft een reviewclaim; bronbinding bewijst alleen
// welke code is onderzocht, nooit dat de gekozen reparatie veilig is.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const KINDS = Object.freeze(['debtReduction', 'consolidation', 'retirement']);
const DECISIONS = new Set(['planned', 'none', 'deferred']);
const text = value => typeof value === 'string' && value.trim().length > 0;
const file = value => text(value) && !value.includes('\0') && !value.includes('\\') &&
  !path.posix.isAbsolute(value) && value.split('/').every(part => part && part !== '.' && part !== '..');

function readReview(root, name) {
  const target = path.resolve(root, String(name));
  const relative = path.relative(fs.realpathSync(root), fs.realpathSync(target));
  if (!file(relative.split(path.sep).join('/'))) throw new Error('CURE-beoordeling moet binnen de repository liggen.');
  if (!fs.statSync(target).isFile() || fs.statSync(target).size > 256 * 1024)
    throw new Error('CURE-beoordeling is geen begrensd JSON-bestand.');
  return JSON.parse(fs.readFileSync(target, 'utf8'));
}

function sourceBlob(root, head, name) {
  if (!/^[a-f0-9]{40}$/.test(head || '') || !file(name)) return null;
  const raw = cp.execFileSync('git', ['--no-replace-objects', 'ls-tree', '-z', head, '--', ':(literal)' + name],
    { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024, timeout: 10000,
      env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))) });
  const records = raw.split('\0').filter(Boolean);
  if (records.length !== 1) return null;
  const match = /^(100644|100755) blob ([a-f0-9]{40})\t([\s\S]+)$/.exec(records[0]);
  return match && match[3] === name ? match[2] : null;
}

function validateReview(review, { root, head, taskId, allowedFiles }) {
  const errors = [];
  if (!review || typeof review !== 'object' || Array.isArray(review)) return ['cure.missing'];
  if (review.version !== 1) errors.push('cure.version');
  if (review.baseCommit !== head) errors.push('cure.stale-base');
  if (review.taskId !== taskId) errors.push('cure.task');
  const scope = Array.isArray(review.scope) ? review.scope : [];
  if (scope.length > 200) return ['cure.scope-too-large'];
  if (!scope.length || scope.some(p => !file(p)) || new Set(scope).size !== scope.length ||
      JSON.stringify([...scope].sort()) !== JSON.stringify([...(allowedFiles || [])].sort())) errors.push('cure.scope');
  const sources = Array.isArray(review.sources) ? review.sources : [];
  if (sources.length > 200) return ['cure.sources-too-large'];
  const known = new Set();
  for (const source of sources) {
    if (!source || !file(source.path) || !/^[a-f0-9]{40}$/.test(source.blob || '') || known.has(source.path)) {
      errors.push('cure.source'); continue;
    }
    known.add(source.path);
    try {
      if (sourceBlob(root, head, source.path) !== source.blob) errors.push('cure.source-stale:' + source.path);
    } catch (_) { errors.push('cure.source-unavailable:' + source.path); }
  }
  if (!known.size) errors.push('cure.sources-missing');
  // Elk bestaand scopebestand moet daadwerkelijk in de inspectie voorkomen.
  for (const name of scope) {
    try {
      if (sourceBlob(root, head, name) && !known.has(name)) errors.push('cure.scope-uninspected:' + name);
    } catch (_) { errors.push('cure.scope-unavailable:' + name); }
  }
  for (const kind of KINDS) {
    const assessment = review.assessments && review.assessments[kind];
    if (!assessment || !DECISIONS.has(assessment.decision) || !text(assessment.finding) ||
        !text(assessment.rationale) || !text(assessment.validationPlan) ||
        !Array.isArray(assessment.sources) || !assessment.sources.length ||
        assessment.sources.some(name => !known.has(name))) errors.push('cure.assessment:' + kind);
  }
  return errors;
}

module.exports = { KINDS, readReview, sourceBlob, validateReview };
