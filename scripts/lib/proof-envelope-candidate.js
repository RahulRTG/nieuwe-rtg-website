'use strict';

// Kandidaatbinding van de bestaande Envelope. Dit controleert inspectie en
// verantwoording, niet de inhoudelijke waarheid van een reparatieclaim.
const cp = require('node:child_process');
const { boom } = require('./ci-beleidsgrens');
const Cure = require('./proof-envelope-cure');
const REPORT = 'docs/proof-envelope.json';
const FORMAT = 'rtg-proof-envelope-candidate-v1';
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const regular = entry => entry && entry.type === 'blob' && ['100644', '100755'].includes(entry.mode);
const git = (root, args) => cp.execFileSync('git', ['--no-replace-objects', ...args], {
  cwd: root, encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024,
  env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
  stdio: ['ignore', 'pipe', 'pipe']
}).trim();
const headCommit = root => git(root, ['rev-parse', 'HEAD']);

function basis(root, explicit) {
  if (explicit) {
    if (!sha(explicit)) throw new Error('CURE vereist een volledige basis-SHA.');
    return explicit;
  }
  const head = headCommit(root);
  const main = git(root, ['rev-parse', 'refs/remotes/origin/main']);
  // Op de hoofdlijn kwalificeert een herhaling de laatste integratie opnieuw.
  // Op een PR-tak is de lokaal opgehaalde hoofdlijn het vergelijkingspunt.
  return main === head ? git(root, ['rev-parse', 'HEAD^1']) : main;
}

function candidateChanges(root, base, head) {
  if (!sha(base) || !sha(head) || base === head) throw new Error('CURE-basis en kandidaat moeten verschillende volledige commits zijn.');
  git(root, ['merge-base', '--is-ancestor', base, head]);
  const before = boom(root, base), after = boom(root, head);
  const paths = [...new Set([...before.keys(), ...after.keys()])].filter(name => name !== REPORT).sort();
  const changes = paths.filter(name => JSON.stringify(before.get(name)) !== JSON.stringify(after.get(name)))
    .map(name => ({ path: name, before: before.get(name) || null, after: after.get(name) || null }));
  if (changes.length > 2000) throw new Error('CURE-kandidaat overschrijdt het inspectiebudget van 2000 gewijzigde paden.');
  if (changes.some(change => [change.before, change.after].some(entry => entry && !regular(entry))))
    throw new Error('CURE kan gewijzigde niet-reguliere Git-objecten niet kwalificeren.');
  return { changes, after };
}

function validateCandidate(root, base, head) {
  const { changes, after } = candidateChanges(root, base, head);
  if (!regular(after.get(REPORT))) throw new Error('CURE-kandidaat mist een regulier Proof Envelope-beoordelingsbestand.');
  const bytes = git(root, ['cat-file', '-s', head + ':' + REPORT]);
  if (!/^\d+$/.test(bytes) || Number(bytes) > 1024 * 1024) throw new Error('CURE-kandidaatrapport overschrijdt 1 MiB.');
  const report = JSON.parse(git(root, ['show', head + ':' + REPORT]));
  const errors = [];
  if (!report || report.format !== FORMAT) throw new Error('Onbekend CURE-kandidaatformaat.');
  if (report.baseCommit !== base) errors.push('candidate.base');
  // Alleen het rapport zelf is uitgezonderd om zelfrefererende hashes te
  // vermijden. Geen generieke uitzondering voor tests, documenten of registers.
  if (!Array.isArray(report.changes) || report.changes.length !== changes.length ||
      changes.some((change, i) => {
        const row = report.changes[i];
        return !row || row.path !== change.path || ['before', 'after'].some(side => {
          const actual = change[side], claimed = row[side];
          return actual === null ? claimed !== null : !claimed ||
            ['mode', 'type', 'sha'].some(key => actual[key] !== claimed[key]);
        });
      })) errors.push('candidate.changes');
  if (!Array.isArray(report.tasks) || !report.tasks.length || report.tasks.length > 100)
    throw new Error('CURE-kandidaat vereist 1 tot 100 taakbeoordelingen.');
  const paths = new Set(changes.map(row => row.path)), covered = new Set(), ids = new Set();
  for (const task of report.tasks) {
    if (!task || !/^[A-Za-z0-9][A-Za-z0-9._:-]{2,79}$/.test(task.taskId || '') || ids.has(task.taskId)) {
      errors.push('candidate.task'); continue;
    }
    ids.add(task.taskId);
    const scope = Array.isArray(task.scope) ? task.scope : [];
    if (scope.some(name => !paths.has(name))) errors.push('candidate.scope:' + task.taskId);
    scope.forEach(name => covered.add(name));
    errors.push(...Cure.validateReview(task, { root, head: base, taskId: task.taskId, allowedFiles: scope }));
    errors.push(...validateInspection(root, task, base, head, scope));
    for (const kind of Cure.KINDS) {
      const result = task.results && task.results[kind];
      if (!result || !['improved', 'unchanged', 'deferred'].includes(result.outcome) ||
          !text(result.summary) || !text(result.remaining) || !text(result.verification) ||
          !Array.isArray(result.sources) || !result.sources.length || result.sources.length > 200) {
        errors.push('candidate.result:' + task.taskId + ':' + kind); continue;
      }
      for (const source of result.sources) {
        const actual = source && after.get(source.path);
        if (!source || source.path === REPORT || !regular(actual) || source.blob !== actual.sha)
          errors.push('candidate.result-source:' + task.taskId + ':' + kind);
      }
    }
  }
  for (const name of paths) if (!covered.has(name)) errors.push('candidate.uninspected:' + name);
  return { format: FORMAT, baseCommit: base, candidateCommit: head, changedFiles: changes.length,
    tasks: report.tasks.length, valid: errors.length === 0, errors,
    qualification: 'INSPECTION_AND_SOURCE_BINDING_ONLY', independentApproval: false };
}

function validateInspection(root, task, base, head, scope) {
  if (!Object.hasOwn(task, 'inspectionCommit') && !Object.hasOwn(task, 'inspectionSources')) return [];
  const prefix = 'candidate.inspection:' + task.taskId + ':';
  if (!sha(task.inspectionCommit) || !Array.isArray(task.inspectionSources)) return [prefix + 'binding'];
  try {
    git(root, ['merge-base', '--is-ancestor', base, task.inspectionCommit]);
    git(root, ['merge-base', '--is-ancestor', task.inspectionCommit, head]);
  } catch (_) { return [prefix + 'ancestry']; }
  // Dezelfde scope-, bron- en budgetregels; geen bewijs van een eerder
  // uitvoeringstijdstip of onafhankelijke inhoudelijke beoordeling.
  return Cure.validateReview({ ...task, baseCommit: task.inspectionCommit, sources: task.inspectionSources }, {
    root, head: task.inspectionCommit, taskId: task.taskId, allowedFiles: scope
  }).map(error => prefix + error);
}

module.exports = { REPORT, FORMAT, basis, headCommit, candidateChanges, validateCandidate };
